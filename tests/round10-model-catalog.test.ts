import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import { describe, expect, it, vi } from 'vitest';

vi.mock('../backend/src/db', () => ({
  DEFAULT_DB_PATH: '',
  openDatabase: () => {
    throw new Error('openDatabase is not used by the model catalog tests');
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
import {
  CONTEXT_WINDOW_OPTIONS,
  DEFAULT_MODEL_CONTEXT_WINDOW,
  REASONING_EFFORTS,
  formatContextWindowLabel,
  modelSupportsReasoningEffort,
  normalizeContextWindow,
  normalizeReasoningEffort,
  resolveContextWindowOptions,
  resolveReasoningEffortOptions,
} from '../shared/src/domain/llm';
import {
  DEFAULT_ANTHROPIC_MAX_TOKENS,
  buildAnthropicChatBody,
  buildOpenAiChatBody,
  resolveEffectiveMaxTokens,
  streamChat,
} from '../backend/src/llm/client';
import {
  MODEL_CONTEXT_WINDOW_OPTIONS,
  MODEL_REASONING_EFFORT_OPTIONS,
  describeModelContextWindow,
  describeModelReasoningEffort,
  getModelContextWindowOptions,
  getModelReasoningEffortOptions,
  normalizeModelOption,
  resolveModelContextWindow,
  resolveModelReasoningEffort,
} from '../frontend/src/features/composer/useComposerModels';

const { streamChat: engineStreamChat } = await import('../backend/src/engine/llmClient');

function readJsonBody(req: IncomingMessage): Promise<Record<string, unknown>> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    req.on('data', (chunk: Buffer) => chunks.push(chunk));
    req.on('end', () => {
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString('utf8')) as Record<string, unknown>);
      } catch (error) {
        reject(error);
      }
    });
    req.on('error', reject);
  });
}

async function startCaptureServer(handler: (body: Record<string, unknown>, res: ServerResponse) => void): Promise<{
  url: string;
  bodies: Record<string, unknown>[];
  close: () => Promise<void>;
}> {
  const bodies: Record<string, unknown>[] = [];
  const server = createServer(async (req, res) => {
    const body = await readJsonBody(req);
    bodies.push(body);
    handler(body, res);
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const address = server.address();
  const port = typeof address === 'object' && address ? address.port : 0;
  return {
    url: `http://127.0.0.1:${port}`,
    bodies,
    close: () =>
      new Promise((resolve) => {
        server.closeAllConnections?.();
        server.close(() => resolve());
      }),
  };
}

describe('shared model capability helpers', () => {
  it('normalizes reasoning effort and context window values', () => {
    expect(REASONING_EFFORTS).toEqual(['low', 'high', 'max']);
    expect(normalizeReasoningEffort(' Low ')).toBe('low');
    expect(normalizeReasoningEffort('MAX')).toBe('max');
    expect(normalizeReasoningEffort('medium')).toBeNull();
    expect(normalizeReasoningEffort(null)).toBeNull();
    expect(normalizeContextWindow(128_000)).toBe(128_000);
    expect(normalizeContextWindow('200000')).toBe(200_000);
    expect(normalizeContextWindow(12)).toBeNull();
    expect(normalizeContextWindow(1024)).toBeNull();
    expect(normalizeContextWindow(1025)).toBe(1025);
    expect(normalizeContextWindow('nope')).toBeNull();
  });

  it('formats and resolves context window choices', () => {
    expect(CONTEXT_WINDOW_OPTIONS).toEqual([128_000, 200_000, 1_000_000]);
    expect(DEFAULT_MODEL_CONTEXT_WINDOW).toBe(128_000);
    expect(formatContextWindowLabel(128_000)).toBe('128K');
    expect(formatContextWindowLabel(200_000)).toBe('200K');
    expect(formatContextWindowLabel(1_000_000)).toBe('1M');
    expect(formatContextWindowLabel(32_000)).toBe('32K');
    expect(resolveContextWindowOptions()).toEqual([128_000, 200_000, 1_000_000]);
    expect(resolveContextWindowOptions(256_000)).toEqual([128_000, 200_000, 256_000, 1_000_000]);
  });

  it('exposes effort options only for reasoning-capable models', () => {
    expect(modelSupportsReasoningEffort('openai', 'gpt-4o')).toBe(false);
    expect(modelSupportsReasoningEffort('openai', 'o3-mini')).toBe(true);
    expect(modelSupportsReasoningEffort('openai', 'gpt-5')).toBe(true);
    expect(modelSupportsReasoningEffort('anthropic', 'claude-sonnet-4-5')).toBe(true);
    expect(resolveReasoningEffortOptions('openai', 'gpt-4o')).toEqual([]);
    expect(resolveReasoningEffortOptions('openai', 'o1')).toEqual(['low', 'high', 'max']);
    expect(resolveReasoningEffortOptions(undefined, 'anything')).toEqual(['low', 'high', 'max']);
  });
});

describe('LLM request body construction', () => {
  const messages = [{ role: 'user' as const, content: 'hello' }];

  it('maps reasoningEffort to reasoning_effort for OpenAI-compatible reasoning models', () => {
    const body = buildOpenAiChatBody({ model: 'o3-mini', messages, reasoningEffort: 'max' });
    expect(body.reasoning_effort).toBe('max');
    expect(body.model).toBe('o3-mini');
    expect(body.stream).toBe(true);
  });

  it('safely omits reasoning_effort for non-reasoning OpenAI models and unknown values', () => {
    expect('reasoning_effort' in buildOpenAiChatBody({ model: 'gpt-4o', messages, reasoningEffort: 'high' })).toBe(false);
    expect('reasoning_effort' in buildOpenAiChatBody({ model: 'o3-mini', messages, reasoningEffort: 'medium' })).toBe(false);
  });

  it('maps reasoningEffort to Anthropic output_config.effort for Claude models', () => {
    const body = buildAnthropicChatBody({ model: 'claude-sonnet-4-5', messages, reasoningEffort: 'low' });
    expect(body.output_config).toEqual({ effort: 'low' });
    expect(body.max_tokens).toBe(4096);
    expect('reasoning_effort' in body).toBe(false);
    expect('output_config' in buildAnthropicChatBody({ model: 'claude-sonnet-4-5', messages, reasoningEffort: 'nope' })).toBe(false);
  });

  it('applies contextWindow as an output max_tokens ceiling without sending it on the wire', () => {
    expect(resolveEffectiveMaxTokens('openai', undefined, undefined)).toBeUndefined();
    expect(resolveEffectiveMaxTokens('anthropic', undefined, undefined)).toBe(4096);
    expect(resolveEffectiveMaxTokens('openai', undefined, 128_000)).toBe(4096);
    expect(resolveEffectiveMaxTokens('openai', 8000, 128_000)).toBe(8000);
    expect(resolveEffectiveMaxTokens('openai', 400_000, 128_000)).toBe(128_000);
    expect(resolveEffectiveMaxTokens('anthropic', 100_000, 64_000)).toBe(64_000);
    const openaiBody = buildOpenAiChatBody({ model: 'fake-gpt', messages, maxTokens: 400_000, contextWindow: 128_000 });
    expect(openaiBody.max_tokens).toBe(128_000);
    expect('contextWindow' in openaiBody).toBe(false);
    const anthropicBody = buildAnthropicChatBody({ model: 'claude-sonnet-4-5', messages, contextWindow: 128_000 });
    expect(anthropicBody.max_tokens).toBe(DEFAULT_ANTHROPIC_MAX_TOKENS);
    expect('contextWindow' in anthropicBody).toBe(false);
  });

  it('keeps existing defaults untouched when no effort or context window is passed', () => {
    const openaiBody = buildOpenAiChatBody({ model: 'fake-gpt', messages });
    expect('max_tokens' in openaiBody).toBe(false);
    expect('reasoning_effort' in openaiBody).toBe(false);
    const anthropicBody = buildAnthropicChatBody({ model: 'claude-sonnet-4-5', messages });
    expect(anthropicBody.max_tokens).toBe(4096);
  });

  it('sends the mapped fields on live streamChat requests', async () => {
    const server = await startCaptureServer((_body, res) => {
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ choices: [{ message: { content: 'ok' }, finish_reason: 'stop' }] }));
    });
    try {
      await streamChat({
        provider: { id: 'cap', name: 'Capture', kind: 'openai', baseUrl: `${server.url}/v1`, apiKey: 'sk-test' },
        model: 'gpt-5',
        messages: [{ role: 'user', content: 'hi' }],
        reasoningEffort: 'high',
        maxTokens: 500_000,
        contextWindow: 200_000,
      });
      expect(server.bodies).toHaveLength(1);
      expect(server.bodies[0].reasoning_effort).toBe('high');
      expect(server.bodies[0].max_tokens).toBe(200_000);
      expect(server.bodies[0].contextWindow).toBeUndefined();
    } finally {
      await server.close();
    }
  });
  it('engine client applies effort and context window to OpenAI-compatible requests', async () => {
    const server = await startCaptureServer((_body, res) => {
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ choices: [{ message: { content: 'ok' }, finish_reason: 'stop' }] }));
    });
    try {
      await engineStreamChat({
        provider: { id: 'prov', name: 'Capture', kind: 'openai', baseUrl: `${server.url}/v1`, apiKey: 'sk-test', models: [], enabled: true },
        model: 'gpt-5',
        messages: [{ role: 'user', content: 'hi' }],
        reasoningEffort: 'high',
        contextWindow: 128_000,
      } as Parameters<typeof engineStreamChat>[0]);
      expect(server.bodies[0].reasoning_effort).toBe('high');
      expect(server.bodies[0].max_tokens).toBe(8192);

      await engineStreamChat({
        provider: { id: 'prov', name: 'Capture', kind: 'openai', baseUrl: `${server.url}/v1`, apiKey: 'sk-test', models: [], enabled: true },
        model: 'gpt-4o',
        messages: [{ role: 'user', content: 'hi' }],
        reasoningEffort: 'high',
      } as Parameters<typeof engineStreamChat>[0]);
      expect('reasoning_effort' in server.bodies[1]).toBe(false);
      expect('max_tokens' in server.bodies[1]).toBe(false);
    } finally {
      await server.close();
    }
  });

  it('engine client applies effort and default max_tokens to Anthropic requests', async () => {
    const server = await startCaptureServer((_body, res) => {
      res.writeHead(200, { 'content-type': 'text/event-stream' });
      res.end(
        [
          'event: content_block_delta',
          'data: {"type":"content_block_delta","index":0,"delta":{"type":"text_delta","text":"ok"}}',
          '',
          'event: message_stop',
          'data: {"type":"message_stop"}',
          '',
          '',
        ].join('\n'),
      );
    });
    try {
      await engineStreamChat({
        provider: { id: 'prov', name: 'Capture', kind: 'anthropic', baseUrl: server.url, apiKey: 'sk-test', models: [], enabled: true },
        model: 'claude-sonnet-4-5',
        messages: [{ role: 'user', content: 'hi' }],
        reasoningEffort: 'max',
      } as Parameters<typeof engineStreamChat>[0]);
      expect(server.bodies[0].output_config).toEqual({ effort: 'max' });
      expect(server.bodies[0].max_tokens).toBe(8192);
      expect('reasoning_effort' in server.bodies[0]).toBe(false);
    } finally {
      await server.close();
    }
  });
});

describe('composer model option helpers', () => {
  it('exposes reasoning effort and context window option lists', () => {
    expect(MODEL_REASONING_EFFORT_OPTIONS.map((option) => option.label)).toEqual(['Low', 'High', 'Max']);
    expect(MODEL_CONTEXT_WINDOW_OPTIONS.map((option) => option.label)).toEqual(['128K', '200K', '1M']);
    expect(MODEL_CONTEXT_WINDOW_OPTIONS.map((option) => option.value)).toEqual([128_000, 200_000, 1_000_000]);
  });

  it('derives options from normalized model metadata and provider context window', () => {
    const reasoningModel = normalizeModelOption({
      id: 'prov::gpt-5',
      model: 'gpt-5',
      kind: 'openai',
      displayName: 'gpt-5',
      reasoningEfforts: ['low', 'high', 'max'],
      contextWindow: 256_000,
    });
    expect(reasoningModel).not.toBeNull();
    expect(getModelReasoningEffortOptions(reasoningModel).map((option) => option.value)).toEqual(['low', 'high', 'max']);
    expect(getModelContextWindowOptions(reasoningModel).map((option) => option.label)).toEqual(['128K', '200K', '256K', '1M']);

    const plainModel = normalizeModelOption({ id: 'prov::gpt-4o', model: 'gpt-4o', kind: 'openai', reasoningEfforts: [] });
    expect(getModelReasoningEffortOptions(plainModel)).toEqual([]);
    expect(getModelContextWindowOptions(plainModel).map((option) => option.label)).toEqual(['128K', '200K', '1M']);

    expect(getModelReasoningEffortOptions(null).map((option) => option.value)).toEqual(['low', 'high', 'max']);
    expect(getModelContextWindowOptions(null).map((option) => option.label)).toEqual(['128K', '200K', '1M']);
  });

  it('resolves and describes current effort and context window values', () => {
    expect(resolveModelReasoningEffort('High')).toBe('high');
    expect(resolveModelReasoningEffort('turbo')).toBeNull();
    expect(describeModelReasoningEffort('low')).toBe('Low');
    expect(describeModelReasoningEffort('max')).toBe('Max');
    expect(describeModelReasoningEffort(null)).toBe('');
    expect(resolveModelContextWindow(null)).toBe(128_000);
    expect(resolveModelContextWindow(200_000)).toBe(200_000);
    expect(resolveModelContextWindow('bad', 1_000_000)).toBe(1_000_000);
    expect(describeModelContextWindow(1_000_000)).toBe('1M');
    expect(describeModelContextWindow(undefined)).toBe('');
  });
});
