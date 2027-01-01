import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('../backend/src/db', () => ({
  DEFAULT_DB_PATH: '',
  openDatabase: () => {
    throw new Error('openDatabase is stubbed in this suite');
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

const shared = await import('../shared/src/domain/llm');
const { streamChat: clientStreamChat, fetchProviderModels } = await import('../backend/src/llm/client');
const { streamChat: engineStreamChat } = await import('../backend/src/engine/llmClient');

interface CapturedCall {
  url: string;
  headers: Record<string, string>;
}

function mockFetchOk(calls: CapturedCall[]): void {
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: string | URL | Request, init?: RequestInit) => {
      const headers: Record<string, string> = {};
      new Headers(init?.headers as HeadersInit | undefined).forEach((value, key) => {
        headers[key.toLowerCase()] = value;
      });
      calls.push({ url: String(input), headers });
      if (String(input).endsWith('/models')) {
        return new Response(JSON.stringify({ data: [{ id: 'm1' }] }), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        });
      }
      return new Response(JSON.stringify({ choices: [{ message: { content: 'ok' }, finish_reason: 'stop' }] }), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      });
    }),
  );
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('OpenCode session header helpers', () => {
  it('detects opencode.ai hosts and ignores other providers', () => {
    expect(shared.isOpenCodeBaseUrl('https://opencode.ai/inference/go/v1')).toBe(true);
    expect(shared.isOpenCodeBaseUrl('https://opencode.ai/zen/go/v1')).toBe(true);
    expect(shared.isOpenCodeBaseUrl('https://api.opencode.ai/v1')).toBe(true);
    expect(shared.isOpenCodeBaseUrl('https://api.openai.com/v1')).toBe(false);
    expect(shared.isOpenCodeBaseUrl('https://opencode.ai.evil.test/v1')).toBe(false);
    expect(shared.isOpenCodeBaseUrl('https://example.test/opencode.ai')).toBe(false);
    expect(shared.isOpenCodeBaseUrl('')).toBe(false);
    expect(shared.isOpenCodeBaseUrl(undefined)).toBe(false);
  });

  it('builds a stable ses_ token from the conversation id and falls back safely', () => {
    expect(shared.openCodeSessionId('sess_123')).toBe('ses_sess_123');
    expect(shared.openCodeSessionId('a b/c')).toBe('ses_a_b_c');
    expect(shared.openCodeSessionId('', 'run-7')).toBe('ses_run-7');
    const first = shared.openCodeSessionId();
    const second = shared.openCodeSessionId();
    expect(first).toMatch(/^ses_/);
    expect(first).toBe(second);
    expect(shared.openCodeSessionId('  ', '  ')).toBe(first);
  });

  it('returns the header only for opencode.ai base urls', () => {
    expect(shared.openCodeSessionHeaders('https://opencode.ai/zen/go/v1', 'sess_1')).toEqual({
      'x-opencode-session': 'ses_sess_1',
    });
    expect(shared.openCodeSessionHeaders('https://api.openai.com/v1', 'sess_1')).toEqual({});
    expect(shared.openCodeSessionHeaders(undefined, 'sess_1')).toEqual({});
  });
});

describe('OpenCode header injection on LLM requests', () => {
  it('fetchProviderModels sends x-opencode-session for opencode.ai only', async () => {
    const calls: CapturedCall[] = [];
    mockFetchOk(calls);

    await fetchProviderModels({ kind: 'openai', baseUrl: 'https://opencode.ai/zen/go/v1', apiKey: 'sk-oc' });
    expect(calls[0].headers['x-opencode-session']).toMatch(/^ses_/);
    expect(calls[0].headers.authorization).toBe('Bearer sk-oc');

    await fetchProviderModels({ kind: 'openai', baseUrl: 'https://api.openai.com/v1', apiKey: 'sk-oa' });
    expect(calls[1].headers['x-opencode-session']).toBeUndefined();

    await fetchProviderModels({ kind: 'anthropic', baseUrl: 'https://opencode.ai/inference/go', apiKey: 'sk-oc-ant' });
    expect(calls[2].headers['x-opencode-session']).toMatch(/^ses_/);
    expect(calls[2].headers['x-api-key']).toBe('sk-oc-ant');
    expect(calls[2].headers['anthropic-version']).toBe('2023-06-01');
  });

  it('llm client streamChat forwards sessionId as x-opencode-session for OpenAI and Anthropic', async () => {
    const calls: CapturedCall[] = [];
    mockFetchOk(calls);

    await clientStreamChat({
      provider: { id: 'oc', name: 'OpenCode Go', kind: 'openai', baseUrl: 'https://opencode.ai/zen/go/v1', apiKey: 'sk-oc' },
      model: 'kimi-k3',
      messages: [{ role: 'user', content: 'hi' }],
      sessionId: 'sess_chat_1',
    });
    expect(calls[0].url).toBe('https://opencode.ai/zen/go/v1/chat/completions');
    expect(calls[0].headers['x-opencode-session']).toBe('ses_sess_chat_1');

    await clientStreamChat({
      provider: { id: 'oc-ant', name: 'OpenCode Go', kind: 'anthropic', baseUrl: 'https://opencode.ai/inference/go', apiKey: 'sk-oc' },
      model: 'claude-sonnet-4-5',
      messages: [{ role: 'user', content: 'hi' }],
      sessionId: 'sess_chat_1',
    });
    expect(calls[1].headers['x-opencode-session']).toBe('ses_sess_chat_1');
  });

  it('engine llmClient injects x-opencode-session from sessionId and leaves other providers untouched', async () => {
    const calls: CapturedCall[] = [];
    mockFetchOk(calls);

    await engineStreamChat({
      provider: { id: 'oc', name: 'OpenCode Go', kind: 'openai', baseUrl: 'https://opencode.ai/zen/go/v1', apiKey: 'sk-oc', models: [], enabled: true },
      model: 'kimi-k3',
      messages: [{ role: 'user', content: 'hi' }],
      sessionId: 'sess_engine_1',
    });
    expect(calls[0].headers['x-opencode-session']).toBe('ses_sess_engine_1');

    await engineStreamChat({
      provider: { id: 'oa', name: 'OpenAI', kind: 'openai', baseUrl: 'https://api.openai.com/v1', apiKey: 'sk-oa', models: [], enabled: true },
      model: 'gpt-4o',
      messages: [{ role: 'user', content: 'hi' }],
      sessionId: 'sess_engine_1',
    });
    expect(calls[1].headers['x-opencode-session']).toBeUndefined();
  });
});
