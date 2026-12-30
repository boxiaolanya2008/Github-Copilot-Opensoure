import { createServer, type IncomingHttpHeaders, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import { describe, expect, it, vi } from 'vitest';

// Vite 6 (vitest 2) cannot resolve node:sqlite, so backend db access is stubbed with an in-memory store.
const store = vi.hoisted(() => ({
  records: new Map<string, unknown>(),
  kv: new Map<string, unknown>(),
}));

vi.mock('../backend/src/db', () => ({
  DEFAULT_DB_PATH: '',
  openDatabase: () => {
    throw new Error('openDatabase is stubbed in this suite');
  },
  readKv: <T>(_db: unknown, key: string, fallback: T): T => (store.kv.has(key) ? (store.kv.get(key) as T) : fallback),
  writeKv: (_db: unknown, key: string, value: unknown) => {
    store.kv.set(key, value);
  },
  deleteKv: (_db: unknown, key: string) => store.kv.delete(key),
  listRecords: <T>(_db: unknown, collection: string): T[] =>
    [...store.records.entries()].filter(([key]) => key.startsWith(`${collection}\u0000`)).map(([, value]) => value as T),
  getRecord: <T>(_db: unknown, collection: string, id: string): T | undefined =>
    store.records.get(`${collection}\u0000${id}`) as T | undefined,
  upsertRecord: (_db: unknown, collection: string, id: string, data: unknown) => {
    store.records.set(`${collection}\u0000${id}`, data);
  },
  deleteRecord: (_db: unknown, collection: string, id: string) => store.records.delete(`${collection}\u0000${id}`),
  countRecords: () => 0,
  listCollections: () => [],
}));

import {
  BLOCKED_CUSTOM_HEADER_NAMES,
  MODEL_PROVIDER_COMMANDS,
  RESERVED_CUSTOM_HEADER_NAMES,
  mergeRequestHeaders,
  normalizeProviderHeaders,
  parseCustomHeadersInput,
  type ModelProviderRecord,
  type ProviderHeaders,
} from '../shared/src/domain/llm';
import { CommandRegistry, type CommandContext } from '../backend/src/registry';
import { registerCommands } from '../backend/src/commands/providers';
import { fetchProviderModels, streamChat } from '../backend/src/llm/client';
import { getModelProvider, listModelProviders, normalizeRecord, saveModelProvider, toModelProviderSummary } from '../backend/src/llm/storage';
import { normalizeProviderRecord, streamChat as engineStreamChat } from '../backend/src/engine/llmClient';

interface CaptureServer {
  url: string;
  headers: IncomingHttpHeaders[];
  close: () => Promise<void>;
}

async function startCaptureServer(status: number, contentType: string, body: string): Promise<CaptureServer> {
  const headers: IncomingHttpHeaders[] = [];
  const server = createServer((req, res: ServerResponse) => {
    headers.push(req.headers);
    req.resume();
    req.on('end', () => {
      res.writeHead(status, { 'content-type': contentType });
      res.end(body);
    });
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const port = (server.address() as AddressInfo).port;
  return {
    url: `http://127.0.0.1:${port}`,
    headers,
    close: () =>
      new Promise((resolve) => {
        server.closeAllConnections?.();
        server.close(() => resolve());
      }),
  };
}

function createProviderCommands() {
  store.records.clear();
  store.kv.clear();
  const db = {} as Parameters<typeof listModelProviders>[0];
  const registry = new CommandRegistry();
  const events: unknown[] = [];
  const broadcast = (payload: unknown) => {
    events.push(payload);
  };
  registerCommands(registry, { db, broadcast });
  const invoke = (type: string, params: Record<string, unknown> = {}) =>
    registry.dispatch(type, params, { clientId: 'test', send: (payload) => events.push(payload), broadcast } as CommandContext);
  return { db, invoke, events };
}

describe('R18-16 provider custom header parsing and merging', () => {
  it('accepts object, array and JSON string forms and keeps original name casing', () => {
    expect(parseCustomHeadersInput({ 'X-Session-Id': 'abc', 'x-tenant': ' team-1 ' })).toEqual({
      'X-Session-Id': 'abc',
      'x-tenant': 'team-1',
    });
    expect(
      parseCustomHeadersInput([
        { name: 'X-Trace', value: 'first' },
        { name: 'x-trace', value: 'second' },
        { name: 'HTTP-Referer', value: 'https://example.test' },
      ]),
    ).toEqual({ 'x-trace': 'second', 'HTTP-Referer': 'https://example.test' });
    expect(parseCustomHeadersInput('{"X-Api-Version":"2"}')).toEqual({ 'X-Api-Version': '2' });
    expect(parseCustomHeadersInput(undefined)).toEqual({});
    expect(parseCustomHeadersInput(null)).toEqual({});
  });

  it('rejects invalid names, empty or non-string values and CRLF injection', () => {
    expect(() => parseCustomHeadersInput({ 'bad name': 'x' })).toThrow(/Invalid header name/);
    expect(() => parseCustomHeadersInput({ 'ok:colon': 'y' })).toThrow(/Invalid header name/);
    expect(() => parseCustomHeadersInput({ '': 'x' })).toThrow(/Header name cannot be empty/);
    expect(() => parseCustomHeadersInput({ 'x-empty': '   ' })).toThrow(/Header value cannot be empty/);
    expect(() => parseCustomHeadersInput({ 'x-control': 'a\r\nb' })).toThrow(/invalid characters/);
    expect(() => parseCustomHeadersInput({ 'x-number': 1 })).toThrow(/must be a string/);
    expect(() => parseCustomHeadersInput('not-json')).toThrow(/valid JSON/);
    expect(() => parseCustomHeadersInput(12)).toThrow(/object or a list/);
  });

  it('rejects transport/framing headers and client-managed headers', () => {
    for (const name of ['Host', 'Content-Length', 'Connection', 'Transfer-Encoding']) {
      expect(BLOCKED_CUSTOM_HEADER_NAMES).toContain(name.toLowerCase());
      expect(() => parseCustomHeadersInput({ [name]: 'value' })).toThrow(/not allowed/);
    }
    for (const name of ['Content-Type', 'Authorization', 'x-api-key', 'Anthropic-Version', 'Accept']) {
      expect(RESERVED_CUSTOM_HEADER_NAMES).toContain(name.toLowerCase());
      expect(() => parseCustomHeadersInput({ [name]: 'value' })).toThrow(/managed automatically/);
    }
  });

  it('lenient read normalizer drops invalid entries and keeps valid ones', () => {
    expect(
      normalizeProviderHeaders({
        'X-Ok': 'yes',
        Host: 'evil.test',
        Authorization: 'Bearer stolen',
        'Content-Type': 'text/plain',
        'Bad Name': 'x',
        'x-empty': '',
      }),
    ).toEqual({ 'X-Ok': 'yes' });
    expect(normalizeProviderHeaders('nonsense')).toEqual({});
  });

  it('merges custom headers by appending: built-in headers always win on collision', () => {
    const defaults: ProviderHeaders = {
      'content-type': 'application/json',
      authorization: 'Bearer sk-default',
      accept: 'text/event-stream',
    };
    const merged = mergeRequestHeaders(defaults, {
      Authorization: 'Bearer custom',
      'x-session-id': 's-1',
      'Content-Type': 'text/plain',
      host: 'evil.test',
    });
    expect(merged).toEqual({
      'content-type': 'application/json',
      authorization: 'Bearer sk-default',
      accept: 'text/event-stream',
      'x-session-id': 's-1',
    });
    expect(mergeRequestHeaders(defaults, undefined)).toEqual(defaults);
  });
});

describe('R18-16 provider header storage and commands', () => {
  it('persists headers on create, returns them from summary, preserves on edit and clears with null', async () => {
    const { db, invoke } = createProviderCommands();
    const created = (await invoke(MODEL_PROVIDER_COMMANDS.upsertProvider, {
      name: 'Custom',
      kind: 'openai',
      baseUrl: 'https://api.example.test/v1',
      apiKey: 'sk-test',
      models: ['m1'],
      headers: { 'X-Session-Id': 'abc', 'X-Tenant': 'team' },
    })) as { provider: { id: string; headers?: ProviderHeaders } };
    expect(created.provider.headers).toEqual({ 'X-Session-Id': 'abc', 'X-Tenant': 'team' });
    expect(getModelProvider(db, created.provider.id)?.headers).toEqual({ 'X-Session-Id': 'abc', 'X-Tenant': 'team' });

    const listed = (await invoke(MODEL_PROVIDER_COMMANDS.listProviders, {})) as {
      providers: Array<{ headers?: ProviderHeaders }>;
    };
    expect(listed.providers[0].headers).toEqual({ 'X-Session-Id': 'abc', 'X-Tenant': 'team' });

    await invoke(MODEL_PROVIDER_COMMANDS.upsertProvider, { id: created.provider.id, name: 'Renamed' });
    expect(getModelProvider(db, created.provider.id)?.headers).toEqual({ 'X-Session-Id': 'abc', 'X-Tenant': 'team' });

    const arrayForm = (await invoke(MODEL_PROVIDER_COMMANDS.upsertProvider, {
      id: created.provider.id,
      headers: [{ name: 'X-New', value: 'v' }],
    })) as { provider: { headers?: ProviderHeaders } };
    expect(arrayForm.provider.headers).toEqual({ 'X-New': 'v' });

    const cleared = (await invoke(MODEL_PROVIDER_COMMANDS.upsertProvider, { id: created.provider.id, headers: null })) as {
      provider: { headers?: ProviderHeaders };
    };
    expect(cleared.provider.headers).toBeUndefined();
    expect(getModelProvider(db, created.provider.id)?.headers).toBeUndefined();
  });

  it('rejects invalid headers with bad_request', async () => {
    const { invoke } = createProviderCommands();
    await expect(
      invoke(MODEL_PROVIDER_COMMANDS.upsertProvider, { name: 'Bad', kind: 'openai', headers: { 'bad header': 'v' } }),
    ).rejects.toMatchObject({ code: 'bad_request' });
    await expect(
      invoke(MODEL_PROVIDER_COMMANDS.upsertProvider, { name: 'Bad', kind: 'openai', headers: { 'x-empty': '' } }),
    ).rejects.toMatchObject({ code: 'bad_request' });
    await expect(
      invoke(MODEL_PROVIDER_COMMANDS.upsertProvider, { name: 'Bad', kind: 'openai', headers: { 'content-type': 'text/plain' } }),
    ).rejects.toMatchObject({ code: 'bad_request' });
  });

  it('keeps legacy records without headers readable and omits headers from their summary', () => {
    const legacy = {
      id: 'legacy',
      name: 'Legacy',
      kind: 'openai',
      baseUrl: 'https://api.example.test/v1',
      apiKey: '',
      models: [],
      enabled: true,
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
    } satisfies ModelProviderRecord;
    store.records.clear();
    const db = {} as Parameters<typeof listModelProviders>[0];
    saveModelProvider(db, legacy);
    const stored = getModelProvider(db, 'legacy');
    expect(stored?.headers).toBeUndefined();
    expect(toModelProviderSummary(stored!).headers).toBeUndefined();
    expect(normalizeRecord({ ...legacy, headers: { 'X-Ok': '1', Host: 'evil.test' } }).headers).toEqual({ 'X-Ok': '1' });
  });

  it('list_provider_models sends stored and override headers to the model catalog endpoint', async () => {
    const server = await startCaptureServer(200, 'application/json', JSON.stringify({ data: [{ id: 'm1' }, { id: 'm2' }] }));
    try {
      const { invoke } = createProviderCommands();
      const created = (await invoke(MODEL_PROVIDER_COMMANDS.upsertProvider, {
        name: 'Catalog',
        kind: 'openai',
        baseUrl: server.url,
        apiKey: 'sk-catalog',
        headers: { 'X-Session-Id': 'stored' },
      })) as { provider: { id: string } };

      const fromStored = (await invoke(MODEL_PROVIDER_COMMANDS.listProviderModels, { id: created.provider.id })) as {
        models: string[];
        source: string;
      };
      expect(fromStored).toMatchObject({ models: ['m1', 'm2'], source: 'remote' });
      expect(server.headers[0]['x-session-id']).toBe('stored');
      expect(server.headers[0].authorization).toBe('Bearer sk-catalog');

      await invoke(MODEL_PROVIDER_COMMANDS.listProviderModels, {
        id: created.provider.id,
        headers: { 'X-Session-Id': 'override' },
      });
      expect(server.headers[1]['x-session-id']).toBe('override');

      await expect(
        invoke(MODEL_PROVIDER_COMMANDS.listProviderModels, {
          id: created.provider.id,
          headers: { 'bad name': 'x' },
        }),
      ).rejects.toMatchObject({ code: 'bad_request' });
    } finally {
      await server.close();
    }
  });
});

describe('R18-16 request header merging on catalog and chat calls', () => {
  const jsonCompletion = JSON.stringify({ choices: [{ message: { content: 'ok' }, finish_reason: 'stop' }] });
  const anthropicJson = JSON.stringify({ content: [{ type: 'text', text: 'ok' }], stop_reason: 'end_turn' });

  it('fetchProviderModels sends custom headers while built-ins stay in place', async () => {
    const server = await startCaptureServer(200, 'application/json', JSON.stringify({ data: [{ id: 'm1' }] }));
    try {
      await fetchProviderModels({
        kind: 'openai',
        baseUrl: server.url,
        apiKey: 'sk-1',
        headers: { 'x-session-id': 'cat', authorization: 'Bearer cat', 'content-type': 'text/plain', host: 'evil.test' },
      });
      expect(server.headers[0]['x-session-id']).toBe('cat');
      expect(server.headers[0].authorization).toBe('Bearer sk-1');
      expect(server.headers[0].host).not.toBe('evil.test');

      await fetchProviderModels({
        kind: 'anthropic',
        baseUrl: server.url,
        apiKey: 'sk-ant',
        headers: { 'x-session-id': 'ant', 'x-api-key': 'sk-custom' },
      });
      expect(server.headers[1]['x-session-id']).toBe('ant');
      expect(server.headers[1]['x-api-key']).toBe('sk-ant');
      expect(server.headers[1]['anthropic-version']).toBe('2023-06-01');
    } finally {
      await server.close();
    }
  });

  it('llm client streamChat merges headers for OpenAI-compatible and Anthropic chat requests', async () => {
    const server = await startCaptureServer(200, 'application/json', jsonCompletion);
    try {
      await streamChat({
        provider: {
          id: 'p1',
          name: 'Custom',
          kind: 'openai',
          baseUrl: `${server.url}/v1`,
          apiKey: 'sk-default',
          headers: { 'x-session-id': 'chat-openai', authorization: 'Bearer chat-override' },
        },
        model: 'gpt-4o',
        messages: [{ role: 'user', content: 'hi' }],
      });
      expect(server.headers[0]['x-session-id']).toBe('chat-openai');
      expect(server.headers[0].authorization).toBe('Bearer sk-default');
      expect(server.headers[0]['content-type']).toBe('application/json');
    } finally {
      await server.close();
    }

    const anthropicServer = await startCaptureServer(200, 'application/json', anthropicJson);
    try {
      await streamChat({
        provider: {
          id: 'p2',
          name: 'Custom Anthropic',
          kind: 'anthropic',
          baseUrl: anthropicServer.url,
          apiKey: 'sk-ant-default',
          headers: { 'x-session-id': 'chat-anthropic', 'x-api-key': 'sk-ant-override' },
        },
        model: 'claude-sonnet-4-5',
        messages: [{ role: 'user', content: 'hi' }],
      });
      expect(anthropicServer.headers[0]['x-session-id']).toBe('chat-anthropic');
      expect(anthropicServer.headers[0]['x-api-key']).toBe('sk-ant-default');
      expect(anthropicServer.headers[0]['anthropic-version']).toBe('2023-06-01');
    } finally {
      await anthropicServer.close();
    }
  });

  it('engine llmClient normalizes stored headers and merges them on OpenAI-compatible and Anthropic streams', async () => {
    const raw = {
      id: 'eng1',
      name: 'Engine',
      kind: 'openai',
      baseUrl: 'https://api.example.test/v1',
      apiKey: 'sk-eng',
      models: ['gpt-4o'],
      enabled: true,
      headers: { 'X-Session-Id': 'engine', Authorization: 'Bearer engine', 'Content-Type': 'text/plain', Host: 'evil.test' },
    };
    const normalized = normalizeProviderRecord(raw);
    expect(normalized?.headers).toEqual({ 'X-Session-Id': 'engine' });

    const server = await startCaptureServer(200, 'application/json', jsonCompletion);
    try {
      await engineStreamChat({
        provider: { ...normalized!, headers: { 'X-Session-Id': 'engine', Authorization: 'Bearer engine' }, baseUrl: `${server.url}/v1` },
        model: 'gpt-4o',
        messages: [{ role: 'user', content: 'hi' }],
      });
      expect(server.headers[0]['x-session-id']).toBe('engine');
      expect(server.headers[0].authorization).toBe('Bearer sk-eng');
      expect(server.headers[0]['content-type']).toBe('application/json');
      expect(server.headers[0].host).not.toBe('evil.test');
    } finally {
      await server.close();
    }

    const anthropicServer = await startCaptureServer(200, 'application/json', anthropicJson);
    try {
      await engineStreamChat({
        provider: {
          ...normalized!,
          kind: 'anthropic',
          baseUrl: anthropicServer.url,
          headers: { 'X-Session-Id': 'engine-anthropic', 'x-api-key': 'sk-ant-eng' },
        },
        model: 'claude-sonnet-4-5',
        messages: [{ role: 'user', content: 'hi' }],
      });
      expect(anthropicServer.headers[0]['x-session-id']).toBe('engine-anthropic');
      expect(anthropicServer.headers[0]['x-api-key']).toBe('sk-eng');
      expect(anthropicServer.headers[0]['anthropic-version']).toBe('2023-06-01');
    } finally {
      await anthropicServer.close();
    }
  });
});
