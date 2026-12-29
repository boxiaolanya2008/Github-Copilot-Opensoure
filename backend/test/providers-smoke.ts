import assert from 'node:assert/strict';
import { createServer, type IncomingHttpHeaders, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import { registerCommands as registerCoreCommands } from '../src/commands/core';
import { registerCommands } from '../src/commands/providers';
import { openDatabase } from '../src/db';
import {
  getActiveModelId,
  getModelProvider,
  listAllModelInfos,
  resolveActiveModelTarget,
  resolveProviderForModel,
} from '../src/llm/index';
import { CommandError, CommandRegistry } from '../src/registry';

interface RecordedRequest {
  method: string;
  url: string;
  headers: IncomingHttpHeaders;
  body: string;
}

type FakeHandler = (req: RecordedRequest, res: ServerResponse) => void;

function startFakeServer(handler: FakeHandler): Promise<{ url: string; requests: RecordedRequest[]; close: () => Promise<void> }> {
  const requests: RecordedRequest[] = [];
  const server = createServer((req, res) => {
    const chunks: Buffer[] = [];
    req.on('data', (chunk: Buffer) => chunks.push(chunk));
    req.on('end', () => {
      const recorded: RecordedRequest = {
        method: req.method ?? 'GET',
        url: req.url ?? '/',
        headers: req.headers,
        body: Buffer.concat(chunks).toString('utf8'),
      };
      requests.push(recorded);
      handler(recorded, res);
    });
  });
  return new Promise((resolve) => {
    server.listen(0, '127.0.0.1', () => {
      const address = server.address() as AddressInfo;
      resolve({
        url: `http://127.0.0.1:${address.port}`,
        requests,
        close: () =>
          new Promise<void>((done) => {
            server.closeAllConnections();
            server.close(() => done());
          }),
      });
    });
  });
}

async function rejectCode(promise: Promise<unknown>, code: string): Promise<void> {
  let caught: unknown;
  try {
    await promise;
  } catch (err) {
    caught = err;
  }
  assert.ok(caught instanceof Error, `expected rejection with code ${code}`);
  assert.equal((caught as { code?: string }).code, code);
}

function setup() {
  const db = openDatabase(':memory:');
  const registry = new CommandRegistry();
  const events: Array<Record<string, unknown>> = [];
  const broadcast = (payload: unknown) => {
    events.push(payload as Record<string, unknown>);
  };
  registerCoreCommands(registry, { db, broadcast });
  registerCommands(registry, { db, broadcast });
  const invoke = async (type: string, params: Record<string, unknown> = {}) =>
    registry.dispatch(type, params, {
      clientId: 'smoke',
      send: (payload) => events.push(payload as Record<string, unknown>),
      broadcast: (payload) => events.push(payload as Record<string, unknown>),
    });
  return { db, registry, events, invoke };
}

async function main(): Promise<void> {
  // 1. Command surface
  {
    const { registry } = setup();
    for (const name of [
      'list_model_providers',
      'upsert_model_provider',
      'delete_model_provider',
      'test_model_provider',
      'list_provider_models',
      'list_models',
      'list_session_models',
      'list_provider_catalog',
      'set_active_model',
      'get_active_model',
    ]) {
      assert.ok(registry.has(name), `missing command ${name}`);
    }
    assert.ok(registry.has('ping') && registry.has('version') && registry.has('get_server_info'));
    const ping = (await registry.dispatch('ping', {}, { clientId: 'smoke', send: () => {}, broadcast: () => {} })) as { pong: boolean };
    assert.equal(ping.pong, true);
    console.log('ok 1/5 command surface registered (core loaded first, providers take over model commands)');
  }

  // 2. CRUD, masking, preserved key on edit
  {
    const { db, invoke, events } = setup();
    const initial = (await invoke('list_model_providers')) as { providers: unknown[] };
    assert.deepEqual(initial.providers, []);

    const created = (await invoke('upsert_model_provider', {
      name: 'DeepSeek',
      kind: 'openai',
      baseUrl: 'https://api.deepseek.com/v1/',
      apiKey: 'sk-super-secret-9876',
      models: ['deepseek-chat', 'deepseek-reasoner'],
    })) as { provider: Record<string, unknown> };
    assert.equal(created.provider.name, 'DeepSeek');
    assert.equal(created.provider.baseUrl, 'https://api.deepseek.com/v1');
    assert.equal(created.provider.hasApiKey, true);
    assert.equal(created.provider.apiKeyMasked, 'sk-••••9876');
    assert.ok(!JSON.stringify(created.provider).includes('sk-super-secret-9876'));
    assert.ok(!('apiKey' in created.provider));

    const providerId = created.provider.id as string;
    assert.equal(getModelProvider(db, providerId)?.apiKey, 'sk-super-secret-9876');

    const listed = (await invoke('list_model_providers')) as { providers: unknown[] };
    assert.ok(!JSON.stringify(listed).includes('sk-super-secret-9876'));
    assert.ok(events.some((event) => event.type === 'model_provider_upserted'));

    await invoke('upsert_model_provider', { id: providerId, name: 'DeepSeek API', enabled: false });
    const updated = getModelProvider(db, providerId);
    assert.equal(updated?.name, 'DeepSeek API');
    assert.equal(updated?.apiKey, 'sk-super-secret-9876');
    assert.deepEqual(updated?.models, ['deepseek-chat', 'deepseek-reasoner']);
    assert.equal(updated?.baseUrl, 'https://api.deepseek.com/v1');
    assert.equal(updated?.enabled, false);

    const modelsWhileDisabled = (await invoke('list_models')) as { models: unknown[] };
    assert.deepEqual(modelsWhileDisabled.models, []);

    await invoke('upsert_model_provider', { id: providerId, enabled: true });
    const models = (await invoke('list_models')) as { models: Array<Record<string, unknown>> };
    assert.deepEqual(
      models.models.map((model) => model.id),
      [`${providerId}::deepseek-chat`, `${providerId}::deepseek-reasoner`],
    );
    assert.equal(models.models[0].model, 'deepseek-chat');
    assert.equal(models.models[0].providerId, providerId);
    assert.equal(models.models[0].providerName, 'DeepSeek API');

    const sessionModels = (await invoke('list_session_models', { session_id: 'sess-1' })) as { session_id: string; models: unknown[] };
    assert.equal(sessionModels.session_id, 'sess-1');
    assert.equal(sessionModels.models.length, 2);

    const catalog = (await invoke('list_provider_catalog', { provider_id: providerId })) as { models: unknown[] };
    assert.equal(catalog.models.length, 2);

    await rejectCode(invoke('upsert_model_provider', { name: 'Bad', kind: 'gemini', baseUrl: 'https://x.test' }), 'bad_request');
    await rejectCode(invoke('upsert_model_provider', { name: 'Bad', kind: 'openai', baseUrl: 'not a url' }), 'bad_request');
    console.log('ok 2/5 upsert/list/masking/edit-preserves-key');
  }

  // 3. Active model + resolution + delete cleanup
  {
    const { db, invoke } = setup();
    const created = (await invoke('upsert_model_provider', {
      id: 'local',
      name: 'Local',
      kind: 'openai',
      baseUrl: 'http://127.0.0.1:11434/v1',
      models: ['llama3', 'qwen3'],
      apiKey: '',
    })) as { provider: { id: string; hasApiKey: boolean } };
    assert.equal(created.provider.hasApiKey, false);

    assert.equal(resolveProviderForModel(db, 'local::qwen3')?.model, 'qwen3');
    assert.equal(resolveProviderForModel(db, 'missing::x'), null);
    assert.deepEqual(
      listAllModelInfos(db).map((info) => info.id),
      ['local::llama3', 'local::qwen3'],
    );

    assert.deepEqual(await invoke('get_active_model'), { modelId: null, auto: true });
    assert.equal(resolveActiveModelTarget(db)?.modelId, 'local::llama3');

    assert.deepEqual(await invoke('set_active_model', { modelId: 'local::qwen3' }), { modelId: 'local::qwen3', auto: false });
    assert.equal(getActiveModelId(db), 'local::qwen3');
    assert.equal(resolveActiveModelTarget(db)?.modelId, 'local::qwen3');

    await rejectCode(invoke('set_active_model', { modelId: 'ghost::model' }), 'bad_request');
    await rejectCode(invoke('set_active_model', { modelId: 'nope' }), 'bad_request');
    assert.deepEqual(await invoke('set_active_model', { modelId: 'auto' }), { modelId: null, auto: true });
    assert.equal(getActiveModelId(db), null);

    await invoke('set_active_model', { modelId: 'local::qwen3' });
    assert.deepEqual(await invoke('delete_model_provider', { id: 'local' }), { deleted: true, provider_id: 'local' });
    assert.equal(getActiveModelId(db), null);
    assert.equal(getModelProvider(db, 'local'), null);
    await rejectCode(invoke('delete_model_provider', { id: 'local' }), 'not_found');
    try {
      await invoke('set_active_model', { modelId: 'ghost::model' });
      throw new Error('expected CommandError');
    } catch (err) {
      assert.ok(err instanceof CommandError);
    }
    console.log('ok 3/5 active model / resolve / delete cleanup');
  }

  // 4. Remote model listing, saved fallback, test connection
  {
    const server = await startFakeServer((req, res) => {
      if (req.url === '/v1/models' && req.headers.authorization === 'Bearer sk-good') {
        res.writeHead(200, { 'content-type': 'application/json' });
        res.end(JSON.stringify({ data: [{ id: 'm2' }, { id: 'm1' }] }));
        return;
      }
      res.writeHead(401, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ error: { message: 'Invalid API key' } }));
    });
    try {
      const { db, invoke } = setup();
      const good = (await invoke('upsert_model_provider', {
        id: 'good',
        name: 'Good',
        kind: 'openai',
        baseUrl: `${server.url}/v1`,
        apiKey: 'sk-good',
        models: ['saved-model'],
      })) as { provider: { id: string } };
      await invoke('upsert_model_provider', {
        id: 'bad',
        name: 'Bad',
        kind: 'openai',
        baseUrl: `${server.url}/v1`,
        apiKey: 'sk-bad',
        models: ['saved-bad'],
      });

      const remote = (await invoke('list_provider_models', { id: good.provider.id })) as { models: string[]; source: string };
      assert.deepEqual(remote, { provider_id: 'good', models: ['m1', 'm2'], source: 'remote' });

      const fallback = (await invoke('list_provider_models', { id: 'bad' })) as { models: string[]; source: string; error?: string };
      assert.equal(fallback.source, 'saved');
      assert.deepEqual(fallback.models, ['saved-bad']);
      assert.ok(fallback.error?.includes('401'));
      assert.ok(fallback.error?.includes('Invalid API key'));

      const unsaved = (await invoke('list_provider_models', {
        kind: 'openai',
        baseUrl: `${server.url}/v1`,
        apiKey: 'sk-good',
      })) as { models: string[]; source: string };
      assert.deepEqual(unsaved.models, ['m1', 'm2']);

      const testResult = (await invoke('test_model_provider', { id: 'good' })) as { ok: boolean; status: string; message: string; latency_ms: number };
      assert.equal(testResult.ok, true);
      assert.equal(testResult.status, 'ok');
      assert.ok(testResult.message.includes('2 models available'));
      assert.equal(typeof testResult.latency_ms, 'number');

      const failedTest = (await invoke('test_model_provider', { id: 'bad' })) as { ok: boolean; status: string; message: string };
      assert.equal(failedTest.ok, false);
      assert.equal(failedTest.status, 'error');
      assert.ok(failedTest.message.includes('401'));

      await rejectCode(invoke('test_model_provider', { id: 'nope' }), 'not_found');
      assert.deepEqual(getModelProvider(db, 'good')?.models, ['saved-model']);
      console.log('ok 4/5 remote list / saved fallback / connection test');
    } finally {
      await server.close();
    }
  }

  // 5. Anthropic provider round trip
  {
    const { invoke } = setup();
    const created = (await invoke('upsert_model_provider', {
      id: 'claude',
      name: 'Anthropic',
      kind: 'anthropic',
      baseUrl: '',
      apiKey: 'sk-ant-1234567890',
      models: ['claude-sonnet-4-5'],
    })) as { provider: { baseUrl: string; apiKeyMasked: string; kind: string } };
    assert.equal(created.provider.kind, 'anthropic');
    assert.equal(created.provider.baseUrl, 'https://api.anthropic.com');
    assert.equal(created.provider.apiKeyMasked, 'sk-••••7890');
    console.log('ok 5/5 anthropic defaults');
  }
}

main().then(
  () => {
    console.log('providers smoke: ALL PASSED');
  },
  (err) => {
    console.error('providers smoke FAILED:', err);
    process.exit(1);
  },
);
