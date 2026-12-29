import { createServer, type IncomingHttpHeaders, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterEach, describe, expect, it } from 'vitest';
import { fetchProviderModels, streamChat, testProviderConnection } from '../src/llm/client';
import type { ModelProviderRecord } from '../../shared/src/domain/llm';

interface RecordedRequest {
  method: string;
  url: string;
  headers: IncomingHttpHeaders;
  body: string;
}

type FakeHandler = (req: RecordedRequest, res: ServerResponse) => void | Promise<void>;

interface FakeServer {
  url: string;
  requests: RecordedRequest[];
  close: () => Promise<void>;
}

const servers: FakeServer[] = [];

async function startFakeServer(handler: FakeHandler): Promise<FakeServer> {
  const requests: RecordedRequest[] = [];
  const server = createServer((req, res) => {
    const chunks: Buffer[] = [];
    req.on('data', (chunk: Buffer) => chunks.push(chunk));
    req.on('end', async () => {
      const recorded: RecordedRequest = {
        method: req.method ?? 'GET',
        url: req.url ?? '/',
        headers: req.headers,
        body: Buffer.concat(chunks).toString('utf8'),
      };
      requests.push(recorded);
      try {
        await handler(recorded, res);
      } catch (err) {
        res.statusCode = 500;
        res.end(String(err));
      }
    });
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const address = server.address() as AddressInfo;
  const handle: FakeServer = {
    url: `http://127.0.0.1:${address.port}`,
    requests,
    close: () =>
      new Promise<void>((resolve) => {
        server.closeAllConnections();
        server.close(() => resolve());
      }),
  };
  servers.push(handle);
  return handle;
}

afterEach(async () => {
  while (servers.length > 0) {
    const server = servers.pop();
    if (server) await server.close();
  }
});

function sseFrame(payload: unknown, event?: string): string {
  const prefix = event ? `event: ${event}\n` : '';
  return `${prefix}data: ${typeof payload === 'string' ? payload : JSON.stringify(payload)}\n\n`;
}

function sseWrite(res: ServerResponse, chunks: string[]): void {
  res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-cache', connection: 'keep-alive' });
  for (const chunk of chunks) res.write(chunk);
  res.end();
}

function openaiProvider(baseUrl: string, overrides: Partial<ModelProviderRecord> = {}): ModelProviderRecord {
  const now = new Date().toISOString();
  return {
    id: 'openai-test',
    name: 'OpenAI Test',
    kind: 'openai',
    baseUrl,
    apiKey: 'sk-test-key',
    models: ['gpt-a', 'gpt-b'],
    enabled: true,
    createdAt: now,
    updatedAt: now,
    ...overrides,
  };
}

function anthropicProvider(baseUrl: string, overrides: Partial<ModelProviderRecord> = {}): ModelProviderRecord {
  const now = new Date().toISOString();
  return {
    id: 'anthropic-test',
    name: 'Anthropic Test',
    kind: 'anthropic',
    baseUrl,
    apiKey: 'sk-ant-test',
    models: ['claude-a'],
    enabled: true,
    createdAt: now,
    updatedAt: now,
    ...overrides,
  };
}

describe('streamChat (OpenAI compatible)', () => {
  it('streams content deltas, assembles fragmented tool calls and parses usage', async () => {
    const server = await startFakeServer((req, res) => {
      expect(req.method).toBe('POST');
      expect(req.url).toBe('/v1/chat/completions');
      const chunks = [
        sseFrame({ choices: [{ delta: { role: 'assistant', content: 'Hel' } }] }),
        sseFrame({ choices: [{ delta: { content: 'lo' } }] }),
        sseFrame({
          choices: [
            {
              delta: {
                tool_calls: [{ index: 0, id: 'call_abc', type: 'function', function: { name: 'read_', arguments: '{"pa' } }],
              },
            },
          ],
        }),
        sseFrame({ choices: [{ delta: { tool_calls: [{ index: 0, function: { name: 'file', arguments: 'th":"a.ts"}' } }] } }] }),
        sseFrame({ choices: [{ delta: {}, finish_reason: 'tool_calls' }] }),
        sseFrame({ choices: [], usage: { prompt_tokens: 10, completion_tokens: 5 } }),
        sseFrame('[DONE]'),
      ];
      // Split SSE frames across TCP chunks to exercise the buffering parser.
      const cut = chunks[2].length - 12;
      res.writeHead(200, { 'content-type': 'text/event-stream' });
      res.write(chunks[0] + chunks[1] + chunks[2].slice(0, cut));
      setTimeout(() => {
        res.write(chunks[2].slice(cut) + chunks[3] + chunks[4] + chunks[5] + chunks[6]);
        res.end();
      }, 5);
    });

    const deltas: string[] = [];
    const toolCalls: Array<{ id: string; name: string; arguments: string }> = [];
    const doneResults: Array<{ text: string; toolCalls: Array<{ id: string; name: string; arguments: string }> }> = [];
    const errors: string[] = [];

    const result = await streamChat({
      provider: openaiProvider(`${server.url}/v1`),
      model: 'gpt-a',
      messages: [
        { role: 'system', content: 'You are helpful.' },
        { role: 'user', content: 'read a.ts' },
        {
          role: 'assistant',
          content: null,
          toolCalls: [{ id: 'call_prev', name: 'list_dir', arguments: '{"path":"."}' }],
        },
        { role: 'tool', toolCallId: 'call_prev', content: '/a.ts' },
      ],
      tools: [{ name: 'read_file', description: 'Read a file', parameters: { type: 'object', properties: { path: { type: 'string' } } } }],
      onDelta: (text) => deltas.push(text),
      onToolCall: (call) => toolCalls.push(call),
      onDone: (value) => doneResults.push({ text: value.text, toolCalls: value.toolCalls }),
      onError: (error) => errors.push(error.message),
    });

    expect(errors).toEqual([]);
    expect(deltas).toEqual(['Hel', 'lo']);
    expect(toolCalls).toEqual([{ id: 'call_abc', name: 'read_file', arguments: '{"path":"a.ts"}' }]);
    expect(result.text).toBe('Hello');
    expect(result.toolCalls).toEqual(toolCalls);
    expect(result.finishReason).toBe('tool_calls');
    expect(result.usage).toEqual({ inputTokens: 10, outputTokens: 5 });
    expect(doneResults).toHaveLength(1);
    expect(doneResults[0].text).toBe('Hello');

    const request = server.requests[0];
    expect(request.headers.authorization).toBe('Bearer sk-test-key');
    const body = JSON.parse(request.body) as Record<string, unknown>;
    expect(body.model).toBe('gpt-a');
    expect(body.stream).toBe(true);
    expect(Array.isArray(body.tools)).toBe(true);
    expect(body.tools).toEqual([
      { type: 'function', function: { name: 'read_file', description: 'Read a file', parameters: { type: 'object', properties: { path: { type: 'string' } } } } },
    ]);
    const messages = body.messages as Array<Record<string, unknown>>;
    expect(messages[0]).toEqual({ role: 'system', content: 'You are helpful.' });
    expect(messages[2]).toMatchObject({ role: 'assistant', tool_calls: [{ id: 'call_prev', type: 'function', function: { name: 'list_dir' } }] });
    expect(messages[3]).toEqual({ role: 'tool', tool_call_id: 'call_prev', content: '/a.ts' });
  });

  it('falls back to non-streaming JSON completions', async () => {
    const server = await startFakeServer((_req, res) => {
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end(
        JSON.stringify({
          choices: [
            {
              message: { content: 'Done', tool_calls: [{ id: 'call_1', type: 'function', function: { name: 'list_dir', arguments: '{"path":"."}' } }] },
              finish_reason: 'stop',
            },
          ],
          usage: { prompt_tokens: 3, completion_tokens: 2 },
        }),
      );
    });
    const result = await streamChat({
      provider: openaiProvider(`${server.url}/v1`),
      model: 'gpt-a',
      messages: [{ role: 'user', content: 'hi' }],
    });
    expect(result.text).toBe('Done');
    expect(result.toolCalls).toEqual([{ id: 'call_1', name: 'list_dir', arguments: '{"path":"."}' }]);
    expect(result.usage).toEqual({ inputTokens: 3, outputTokens: 2 });
  });

  it('reports HTTP errors with readable provider messages', async () => {
    const server = await startFakeServer((_req, res) => {
      res.writeHead(401, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ error: { message: 'Incorrect API key provided' } }));
    });
    const errors: string[] = [];
    await expect(
      streamChat({
        provider: openaiProvider(`${server.url}/v1`),
        model: 'gpt-a',
        messages: [{ role: 'user', content: 'hi' }],
        onError: (error) => errors.push(error.message),
      }),
    ).rejects.toThrow('OpenAI chat request failed (401): Incorrect API key provided');
    expect(errors).toHaveLength(1);
    expect(errors[0]).toContain('Incorrect API key provided');

    const outcome = await testProviderConnection(openaiProvider(`${server.url}/v1`));
    expect(outcome.ok).toBe(false);
    expect(outcome.status).toBe('error');
    expect(outcome.message).toContain('401');
  });

  it('stays silent on abort', async () => {
    const server = await startFakeServer((_req, res) => {
      res.writeHead(200, { 'content-type': 'text/event-stream' });
      res.write('data: {"choices":[{"delta":{"content":"partial"}}]}\n\n');
      // Never end within the test window; the client aborts.
    });
    const controller = new AbortController();
    const errors: string[] = [];
    const promise = streamChat({
      provider: openaiProvider(`${server.url}/v1`),
      model: 'gpt-a',
      messages: [{ role: 'user', content: 'hi' }],
      signal: controller.signal,
      onDelta: () => controller.abort(),
      onError: (error) => errors.push(error.message),
    });
    await expect(promise).rejects.toMatchObject({ code: 'llm_aborted' });
    expect(errors).toEqual([]);
  });
});

describe('streamChat (Anthropic)', () => {
  it('streams text, tool_use input_json_delta blocks and stop reason', async () => {
    const server = await startFakeServer((req, res) => {
      expect(req.method).toBe('POST');
      expect(req.url).toBe('/v1/messages');
      const events = [
        sseFrame({ type: 'message_start', message: { id: 'msg_1', usage: { input_tokens: 12 } } }, 'message_start'),
        sseFrame({ type: 'content_block_start', index: 0, content_block: { type: 'text', text: '' } }, 'content_block_start'),
        sseFrame({ type: 'content_block_delta', index: 0, delta: { type: 'text_delta', text: 'Hi ' } }, 'content_block_delta'),
        sseFrame({ type: 'content_block_stop', index: 0 }, 'content_block_stop'),
        sseFrame(
          { type: 'content_block_start', index: 1, content_block: { type: 'tool_use', id: 'toolu_1', name: 'list_dir', input: {} } },
          'content_block_start',
        ),
        sseFrame({ type: 'content_block_delta', index: 1, delta: { type: 'input_json_delta', partial_json: '{"path":' } }, 'content_block_delta'),
        sseFrame({ type: 'content_block_delta', index: 1, delta: { type: 'input_json_delta', partial_json: '"."}' } }, 'content_block_delta'),
        sseFrame({ type: 'content_block_stop', index: 1 }, 'content_block_stop'),
        sseFrame({ type: 'message_delta', delta: { stop_reason: 'tool_use' }, usage: { output_tokens: 7 } }, 'message_delta'),
        sseFrame({ type: 'message_stop' }, 'message_stop'),
      ];
      res.writeHead(200, { 'content-type': 'text/event-stream' });
      res.write(events.slice(0, 4).join(''));
      setTimeout(() => {
        res.write(events.slice(4).join(''));
        res.end();
      }, 5);
    });

    const deltas: string[] = [];
    const toolCalls: Array<{ id: string; name: string; arguments: string }> = [];
    const result = await streamChat({
      provider: anthropicProvider(`${server.url}/v1`),
      model: 'claude-a',
      messages: [
        { role: 'system', content: 'Be concise.' },
        { role: 'user', content: 'list files' },
        { role: 'assistant', content: null, toolCalls: [{ id: 'toolu_prev', name: 'read_file', arguments: '{"path":"a.ts"}' }] },
        { role: 'tool', toolCallId: 'toolu_prev', content: 'contents' },
      ],
      tools: [{ name: 'list_dir', description: 'List a directory', parameters: { type: 'object', properties: { path: { type: 'string' } } } }],
      onDelta: (text) => deltas.push(text),
      onToolCall: (call) => toolCalls.push(call),
    });

    expect(deltas).toEqual(['Hi ']);
    expect(toolCalls).toEqual([{ id: 'toolu_1', name: 'list_dir', arguments: '{"path":"."}' }]);
    expect(result.text).toBe('Hi ');
    expect(result.toolCalls).toEqual(toolCalls);
    expect(result.finishReason).toBe('tool_use');
    expect(result.usage).toEqual({ inputTokens: 12, outputTokens: 7 });

    const request = server.requests[0];
    expect(request.headers['x-api-key']).toBe('sk-ant-test');
    expect(request.headers['anthropic-version']).toBe('2023-06-01');
    expect(request.headers.authorization).toBeUndefined();
    const body = JSON.parse(request.body) as Record<string, unknown>;
    expect(body.model).toBe('claude-a');
    expect(body.stream).toBe(true);
    expect(body.system).toBe('Be concise.');
    expect(body.max_tokens).toBe(4096);
    expect(body.tools).toEqual([
      { name: 'list_dir', description: 'List a directory', input_schema: { type: 'object', properties: { path: { type: 'string' } } } },
    ]);
    const messages = body.messages as Array<{ role: string; content: Array<Record<string, unknown>> }>;
    expect(messages.map((message) => message.role)).toEqual(['user', 'assistant', 'user']);
    expect(messages[1].content).toEqual([
      { type: 'tool_use', id: 'toolu_prev', name: 'read_file', input: { path: 'a.ts' } },
    ]);
    expect(messages[2].content).toEqual([{ type: 'tool_result', tool_use_id: 'toolu_prev', content: 'contents' }]);
  });

  it('does not duplicate the /v1 segment when baseUrl already ends with /v1', async () => {
    const server = await startFakeServer((req, res) => {
      expect(req.url).toBe('/v1/messages');
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ content: [{ type: 'text', text: 'ok' }], stop_reason: 'end_turn', usage: { input_tokens: 1, output_tokens: 1 } }));
    });
    const result = await streamChat({
      provider: anthropicProvider(`${server.url}/v1`),
      model: 'claude-a',
      messages: [{ role: 'user', content: 'hi' }],
    });
    expect(result.text).toBe('ok');
  });

  it('surfaces stream error events', async () => {
    const server = await startFakeServer((_req, res) => {
      sseWrite(res, [
        sseFrame({ type: 'message_start', message: { id: 'msg_1' } }, 'message_start'),
        sseFrame({ type: 'error', error: { type: 'overloaded_error', message: 'Overloaded' } }, 'error'),
      ]);
    });
    await expect(
      streamChat({
        provider: anthropicProvider(server.url),
        model: 'claude-a',
        messages: [{ role: 'user', content: 'hi' }],
      }),
    ).rejects.toThrow('Anthropic chat request failed: Overloaded');
  });
});

describe('provider model listing', () => {
  it('fetches and sorts OpenAI-compatible models', async () => {
    const server = await startFakeServer((req, res) => {
      expect(req.method).toBe('GET');
      expect(req.url).toBe('/v1/models');
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ data: [{ id: 'gpt-b' }, { id: 'gpt-a' }] }));
    });
    const models = await fetchProviderModels(openaiProvider(`${server.url}/v1`));
    expect(models).toEqual(['gpt-a', 'gpt-b']);
    expect(server.requests[0].headers.authorization).toBe('Bearer sk-test-key');
  });

  it('fetches Anthropic models with versioned endpoint and API headers', async () => {
    const server = await startFakeServer((req, res) => {
      expect(req.method).toBe('GET');
      expect(req.url).toBe('/v1/models?limit=1000');
      expect(req.headers['x-api-key']).toBe('sk-ant-test');
      expect(req.headers['anthropic-version']).toBe('2023-06-01');
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ data: [{ id: 'claude-b', display_name: 'Claude B' }, { id: 'claude-a' }] }));
    });
    const models = await fetchProviderModels(anthropicProvider(server.url));
    expect(models).toEqual(['claude-a', 'claude-b']);
  });
});
