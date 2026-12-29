import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { FAKE_STREAM_MARKER, createFakeLlmServer } from '../scripts/dev-fakes.mjs';
import {
  LLM_ERROR_CODES,
  LlmRequestError,
  encodeModelId,
  maskApiKey,
  normalizeBaseUrl,
  parseModelId,
} from '../shared/src/domain/llm';

// Vite 6 (vitest 2) strips the node: prefix and cannot resolve node:sqlite, so the backend db module is stubbed.
vi.mock('../backend/src/db', () => ({
  DEFAULT_DB_PATH: '',
  openDatabase: () => {
    throw new Error('openDatabase is not used by the llm client tests');
  },
  readKv: () => null,
  writeKv: () => undefined,
  deleteKv: () => false,
  listRecords: () => [],
  getRecord: () => undefined,
  upsertRecord: () => undefined,
  deleteRecord: () => false,
  countRecords: () => 0,
  listCollections: () => [],
}));

const { fetchProviderModels, streamChat, testProviderConnection } = await import('../backend/src/llm/index');

interface FakeLlmHandle {
  url: string;
  v1Url: string;
  state: { requests: Array<Record<string, unknown>> };
  close: () => Promise<void>;
}

describe('shared llm domain helpers', () => {
  it('encodes and parses provider::model ids', () => {
    const id = encodeModelId('prov-1', 'fake-gpt');
    expect(id).toBe('prov-1::fake-gpt');
    expect(parseModelId(id)).toEqual({ providerId: 'prov-1', model: 'fake-gpt' });
    expect(parseModelId('plain-model')).toBeNull();
    expect(parseModelId('::model')).toBeNull();
  });

  it('masks api keys and normalizes base urls', () => {
    expect(maskApiKey('')).toBe('');
    expect(maskApiKey('short')).toBe('••••');
    expect(maskApiKey('sk-1234567890abcdef')).toBe('sk-••••cdef');
    expect(normalizeBaseUrl('openai', 'http://127.0.0.1:4546/v1/')).toBe('http://127.0.0.1:4546/v1');
    expect(normalizeBaseUrl('anthropic', '')).toBe('https://api.anthropic.com');
    expect(normalizeBaseUrl('openai', null)).toBe('https://api.openai.com/v1');
  });
});

describe('backend llm client against fake LLM', () => {
  let llm: FakeLlmHandle;

  beforeAll(async () => {
    llm = (await createFakeLlmServer({ port: 0 })) as FakeLlmHandle;
  });

  afterAll(async () => {
    await llm.close();
  });

  const openaiProvider = () => ({ id: 'fake-openai', name: 'Fake OpenAI', kind: 'openai' as const, baseUrl: llm.v1Url, apiKey: 'sk-test' });
  const anthropicProvider = () => ({ id: 'fake-anthropic', name: 'Fake Anthropic', kind: 'anthropic' as const, baseUrl: llm.url, apiKey: 'sk-test' });

  it('fetches provider models and tests the connection', async () => {
    const models = await fetchProviderModels(openaiProvider());
    expect(models).toEqual(['fake-claude', 'fake-gpt', 'fake-gpt-mini']);
    const outcome = await testProviderConnection(openaiProvider());
    expect(outcome.ok).toBe(true);
    expect(outcome.status).toBe('ok');
    expect(outcome.message).toContain('3 models');
  });

  it('streams OpenAI-compatible text and forwards deltas', async () => {
    const deltas: string[] = [];
    const result = await streamChat({
      provider: openaiProvider(),
      model: 'fake-gpt',
      messages: [{ role: 'user', content: 'hello streaming' }],
      onDelta: (text) => deltas.push(text),
    });
    expect(result.text).toContain(FAKE_STREAM_MARKER);
    expect(result.text).toContain('hello streaming');
    expect(deltas.join('')).toBe(result.text);
    expect(result.toolCalls).toEqual([]);
    expect(result.finishReason).toBe('stop');
    expect(result.usage?.inputTokens).toBe(12);
  });

  it('streams an OpenAI tool call, then a final text answer after the tool result', async () => {
    const tools = [{ name: 'list_dir', description: 'List a directory', parameters: { type: 'object', properties: { path: { type: 'string' } } } }];
    const first = await streamChat({
      provider: openaiProvider(),
      model: 'fake-gpt',
      messages: [{ role: 'user', content: 'list files' }],
      tools,
    });
    expect(first.toolCalls).toHaveLength(1);
    expect(first.toolCalls[0].name).toBe('list_dir');
    expect(JSON.parse(first.toolCalls[0].arguments)).toEqual({ path: '.' });
    expect(first.finishReason).toBe('tool_calls');

    const second = await streamChat({
      provider: openaiProvider(),
      model: 'fake-gpt',
      messages: [
        { role: 'user', content: 'list files' },
        { role: 'assistant', content: first.text, toolCalls: first.toolCalls },
        { role: 'tool', toolCallId: first.toolCalls[0].id, content: 'README.md' },
      ],
      tools,
    });
    expect(second.toolCalls).toEqual([]);
    expect(second.text).toContain('Tool result received');
    expect(second.text).toContain(FAKE_STREAM_MARKER);
  });

  it('streams Anthropic-compatible text', async () => {
    const result = await streamChat({
      provider: anthropicProvider(),
      model: 'fake-claude',
      messages: [{ role: 'user', content: 'hello anthropic' }],
    });
    expect(result.text).toContain(FAKE_STREAM_MARKER);
    expect(result.text).toContain('hello anthropic');
    expect(result.toolCalls).toEqual([]);
    expect(result.finishReason).toBe('end_turn');
  });

  it('streams an Anthropic tool_use (partial JSON) then text after tool_result', async () => {
    const tools = [{ name: 'write_file', description: 'Write a file', parameters: { type: 'object', properties: { path: { type: 'string' }, content: { type: 'string' } } } }];
    const first = await streamChat({
      provider: anthropicProvider(),
      model: 'fake-claude',
      messages: [{ role: 'user', content: 'write a file' }],
      tools,
    });
    expect(first.toolCalls).toHaveLength(1);
    expect(first.toolCalls[0].name).toBe('write_file');
    expect(first.toolCalls[0].id).toBe('toolu_fake_1');
    expect(JSON.parse(first.toolCalls[0].arguments)).toEqual({ path: 'fake-llm-output.txt', content: 'written by the fake LLM tool call\n' });
    expect(first.finishReason).toBe('tool_use');

    const second = await streamChat({
      provider: anthropicProvider(),
      model: 'fake-claude',
      messages: [
        { role: 'user', content: 'write a file' },
        { role: 'assistant', content: first.text, toolCalls: first.toolCalls },
        { role: 'tool', toolCallId: first.toolCalls[0].id, content: 'ok' },
      ],
      tools,
    });
    expect(second.toolCalls).toEqual([]);
    expect(second.text).toContain('Tool result received');
    expect(second.text).toContain(FAKE_STREAM_MARKER);
  });

  it('handles non-stream JSON responses when the server ignores stream:true', async () => {
    const server = (await createFakeLlmServer({ port: 0, forceJson: true })) as FakeLlmHandle;
    try {
      const openai = await streamChat({
        provider: { id: 'p', name: 'P', kind: 'openai', baseUrl: server.v1Url, apiKey: 'sk-test' },
        model: 'fake-gpt',
        messages: [{ role: 'user', content: 'json please' }],
        maxTokens: 64,
      });
      expect(openai.text).toContain(FAKE_STREAM_MARKER);
      expect(openai.finishReason).toBe('stop');

      const anthropic = await streamChat({
        provider: { id: 'a', name: 'A', kind: 'anthropic', baseUrl: server.url, apiKey: 'sk-test' },
        model: 'fake-claude',
        messages: [{ role: 'user', content: 'json please' }],
      });
      expect(anthropic.text).toContain(FAKE_STREAM_MARKER);
      expect(anthropic.finishReason).toBe('end_turn');
    } finally {
      await server.close();
    }
  });

  it('raises LlmRequestError for an unreachable provider', async () => {
    await expect(
      streamChat({
        provider: { id: 'down', name: 'Down', kind: 'openai', baseUrl: 'http://127.0.0.1:1/v1', apiKey: 'sk-test' },
        model: 'fake-gpt',
        messages: [{ role: 'user', content: 'hi' }],
      }),
    ).rejects.toSatisfy((err: unknown) => err instanceof LlmRequestError && err.code === LLM_ERROR_CODES.requestFailed && /chat request failed/i.test(err.message));
  });
});
