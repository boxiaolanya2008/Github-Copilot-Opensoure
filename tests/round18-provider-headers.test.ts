import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it, vi } from 'vitest';

vi.mock('../backend/src/db', () => ({
  DEFAULT_DB_PATH: '',
  openDatabase: () => {
    throw new Error('openDatabase is not used by the provider header tests');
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
  BLOCKED_CUSTOM_HEADER_NAMES,
  RESERVED_CUSTOM_HEADER_NAMES,
  customHeaderEntriesOf,
  mergeRequestHeaders,
  normalizeProviderHeaders,
  parseCustomHeadersInput,
} from '../shared/src/domain/llm';
import { fetchProviderModels, streamChat as clientStreamChat } from '../backend/src/llm/client';
import { streamChat as engineStreamChat } from '../backend/src/engine/llmClient';
import { normalizeProviderRecord } from '../backend/src/engine/llmClient';
import { normalizeRecord, toModelProviderSummary } from '../backend/src/llm/storage';

const ROOT = path.resolve(__dirname, '..');

function read(rel: string): string {
  return fs.readFileSync(path.join(ROOT, rel), 'utf8');
}

interface CaptureServer {
  url: string;
  requests: Array<{ method: string; headers: IncomingMessage['headers']; body: string }>;
  close: () => Promise<void>;
}

async function startCaptureServer(respond: (req: IncomingMessage, res: ServerResponse) => void): Promise<CaptureServer> {
  const requests: CaptureServer['requests'] = [];
  const server = createServer((req, res) => {
    const chunks: Buffer[] = [];
    req.on('data', (chunk: Buffer) => chunks.push(chunk));
    req.on('end', () => {
      requests.push({ method: req.method ?? '', headers: req.headers, body: Buffer.concat(chunks).toString('utf8') });
      respond(req, res);
    });
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const address = server.address();
  const port = typeof address === 'object' && address ? address.port : 0;
  return {
    url: `http://127.0.0.1:${port}`,
    requests,
    close: () =>
      new Promise((resolve) => {
        server.closeAllConnections?.();
        server.close(() => resolve());
      }),
  };
}

function jsonResponder(res: ServerResponse): void {
  res.writeHead(200, { 'content-type': 'application/json' });
  res.end(JSON.stringify({ choices: [{ message: { content: 'ok' }, finish_reason: 'stop' }] }));
}

describe('custom header parsing and validation', () => {
  it('accepts an object map and an array of name/value entries', () => {
    expect(parseCustomHeadersInput({ 'X-Tenant': 'acme', 'x-trace': '1' })).toEqual({ 'X-Tenant': 'acme', 'x-trace': '1' });
    expect(
      parseCustomHeadersInput([
        { name: 'X-Tenant', value: 'acme' },
        { name: 'HTTP-Referer', value: 'https://example.test' },
      ]),
    ).toEqual({ 'X-Tenant': 'acme', 'HTTP-Referer': 'https://example.test' });
    expect(parseCustomHeadersInput('{"X-Api-Version":"2"}')).toEqual({ 'X-Api-Version': '2' });
    expect(parseCustomHeadersInput([])).toEqual({});
    expect(parseCustomHeadersInput(undefined)).toEqual({});
  });

  it('trims names and values, rejects duplicates by replacing earlier casing', () => {
    expect(parseCustomHeadersInput([{ name: ' X-Env ', value: ' prod ' }])).toEqual({ 'X-Env': 'prod' });
    expect(parseCustomHeadersInput([{ name: 'X-Env', value: 'a' }, { name: 'x-env', value: 'b' }])).toEqual({ 'x-env': 'b' });
  });

  it('rejects invalid names, empty or non-string values, malformed JSON and CRLF injection', () => {
    expect(() => parseCustomHeadersInput([{ name: '', value: 'x' }])).toThrow(/Header name cannot be empty/);
    expect(() => parseCustomHeadersInput([{ name: 'Bad Header', value: 'x' }])).toThrow(/Invalid header name/);
    expect(() => parseCustomHeadersInput([{ name: 'X-Ok', value: '' }])).toThrow(/Header value cannot be empty/);
    expect(() => parseCustomHeadersInput({ 'X-Ok': 42 })).toThrow(/Every header value must be a string/);
    expect(() => parseCustomHeadersInput([{ name: 'X-Ok', value: 'a\r\nX-Evil: 1' }])).toThrow(/invalid characters/);
    expect(() => parseCustomHeadersInput('{not json')).toThrow(/Headers must be valid JSON/);
    expect(() => parseCustomHeadersInput(123)).toThrow(/object or a list/);
  });

  it('blocks transport headers and reserved request headers', () => {
    for (const name of ['Host', 'Content-Length', 'Connection', 'Transfer-Encoding', 'Proxy-Authorization']) {
      expect(() => parseCustomHeadersInput({ [name]: 'x' })).toThrow(/not allowed/);
    }
    for (const name of ['Content-Type', 'Authorization', 'x-api-key', 'Anthropic-Version', 'Accept']) {
      expect(() => parseCustomHeadersInput({ [name]: 'x' })).toThrow(/managed automatically/);
    }
    expect(BLOCKED_CUSTOM_HEADER_NAMES).toContain('host');
    expect(RESERVED_CUSTOM_HEADER_NAMES).toContain('authorization');
  });

  it('lenient read normalizer drops invalid entries and keeps valid ones', () => {
    expect(
      normalizeProviderHeaders({
        'X-Ok': 'yes',
        Host: 'evil.test',
        Authorization: 'Bearer stolen',
        'X-Bad': 7,
        'Bad Name': 'x',
      }),
    ).toEqual({ 'X-Ok': 'yes' });
    expect(normalizeProviderHeaders('nonsense')).toEqual({});
    expect(customHeaderEntriesOf({ A: '1', B: '2' })).toEqual([
      { name: 'A', value: '1' },
      { name: 'B', value: '2' },
    ]);
  });

  it('merges built-in headers with custom ones without letting custom override them', () => {
    const merged = mergeRequestHeaders(
      { 'content-type': 'application/json', authorization: 'Bearer key' },
      { 'X-Tenant': 'acme', Authorization: 'Bearer evil', 'Content-Type': 'text/plain', Host: 'evil.test' },
    );
    expect(merged).toEqual({
      'content-type': 'application/json',
      authorization: 'Bearer key',
      'X-Tenant': 'acme',
    });
  });
});

describe('provider persistence of headers', () => {
  it('normalizes stored records and returns headers in summaries', () => {
    const record = normalizeRecord({
      id: 'prov-1',
      name: 'Custom',
      kind: 'openai',
      baseUrl: 'https://gateway.test/v1',
      apiKey: 'sk-secret',
      models: ['m1'],
      enabled: true,
      headers: { 'X-Tenant': 'acme', 'Content-Type': 'text/plain' },
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
    });
    expect(record.headers).toEqual({ 'X-Tenant': 'acme' });
    const summary = toModelProviderSummary(record);
    expect(summary.headers).toEqual({ 'X-Tenant': 'acme' });
    expect('apiKey' in summary).toBe(false);
  });

  it('omits headers on records without any and on engine provider records', () => {
    const record = normalizeRecord({
      id: 'prov-2',
      name: 'Plain',
      kind: 'openai',
      baseUrl: '',
      apiKey: '',
      models: [],
      enabled: true,
      createdAt: '',
      updatedAt: '',
    });
    expect('headers' in record).toBe(false);
    expect('headers' in toModelProviderSummary(record)).toBe(false);
    const engineRecord = normalizeProviderRecord({ id: 'p', kind: 'openai', headers: [{ name: 'X-A', value: '1' }] });
    expect(engineRecord?.headers).toEqual({ 'X-A': '1' });
    const enginePlain = normalizeProviderRecord({ id: 'p', kind: 'openai' });
    expect('headers' in (enginePlain ?? {})).toBe(false);
  });
});

describe('request header merge on provider requests', () => {
  it('client streamChat sends provider headers for OpenAI-compatible and Anthropic requests', async () => {
    const server = await startCaptureServer((_req, res) => jsonResponder(res));
    try {
      await clientStreamChat({
        provider: {
          id: 'p1',
          name: 'Gateway',
          kind: 'openai',
          baseUrl: `${server.url}/v1`,
          apiKey: 'sk-test',
          headers: { 'X-Tenant': 'acme', Authorization: 'Bearer evil' },
        },
        model: 'gpt-test',
        messages: [{ role: 'user', content: 'hi' }],
      });
      await clientStreamChat({
        provider: {
          id: 'p2',
          name: 'Claude gateway',
          kind: 'anthropic',
          baseUrl: server.url,
          apiKey: 'sk-ant',
          headers: { 'X-Tenant': 'acme', 'x-api-key': 'stolen' },
        },
        model: 'claude-sonnet-4-6',
        messages: [{ role: 'user', content: 'hi' }],
      });
      expect(server.requests).toHaveLength(2);
      const [openai, anthropic] = server.requests;
      expect(openai.headers['x-tenant']).toBe('acme');
      expect(openai.headers.authorization).toBe('Bearer sk-test');
      expect(openai.headers['content-type']).toContain('application/json');
      expect(anthropic.headers['x-tenant']).toBe('acme');
      expect(anthropic.headers['x-api-key']).toBe('sk-ant');
      expect(anthropic.headers['anthropic-version']).toBe('2023-06-01');
    } finally {
      await server.close();
    }
  });

  it('engine streamChat sends provider headers for OpenAI-compatible and Anthropic requests', async () => {
    const server = await startCaptureServer((_req, res) => jsonResponder(res));
    try {
      const baseProvider = { id: 'p', name: 'Gateway', baseUrl: `${server.url}/v1`, apiKey: 'sk-test', models: ['m'], enabled: true };
      await engineStreamChat({
        provider: { ...baseProvider, kind: 'openai', headers: { 'X-Tenant': 'acme', 'content-type': 'text/plain' } },
        model: 'm',
        messages: [{ role: 'user', content: 'hi' }],
      });
      await engineStreamChat({
        provider: { ...baseProvider, kind: 'anthropic', headers: { 'X-Tenant': 'acme' } },
        model: 'claude-sonnet-4-6',
        messages: [{ role: 'user', content: 'hi' }],
      });
      expect(server.requests).toHaveLength(2);
      const [openai, anthropic] = server.requests;
      expect(openai.headers['x-tenant']).toBe('acme');
      expect(openai.headers['content-type']).toContain('application/json');
      expect(openai.headers.authorization).toBe('Bearer sk-test');
      expect(anthropic.headers['x-tenant']).toBe('acme');
      expect(anthropic.headers['x-api-key']).toBe('sk-test');
    } finally {
      await server.close();
    }
  });

  it('model catalog fetch carries custom headers', async () => {
    const server = await startCaptureServer((_req, res) => {
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ data: [{ id: 'gpt-test' }] }));
    });
    try {
      const models = await fetchProviderModels({
        kind: 'openai',
        baseUrl: `${server.url}/v1`,
        apiKey: 'sk-test',
        headers: { 'X-Tenant': 'acme' },
      });
      expect(models).toEqual(['gpt-test']);
      expect(server.requests[0].headers['x-tenant']).toBe('acme');
    } finally {
      await server.close();
    }
  });
});

describe('provider command wiring and form contract', () => {
  it('upsert command parses, validates and forwards headers to the model list request', () => {
    const providersSource = read('backend/src/commands/providers.ts');
    expect(providersSource).toContain('parseCustomHeadersInput');
    expect(providersSource).toContain('input.customHeaders');
    expect(providersSource).toContain('input.custom_headers');
    expect(providersSource).toContain('record.headers = headers');
    expect(providersSource).toContain('const config = { kind, baseUrl, apiKey, ...(headers ? { headers } : {}) }');
    expect(providersSource).toContain('params.customHeaders');
  });

  it('form renders a Custom headers editor with add/remove rows and round-trips edit values', () => {
    const indexSource = read('frontend/src/features/modelProviders/index.tsx');
    expect(indexSource).toContain('data-testid="model-provider-field-headers"');
    expect(indexSource).toContain('Custom headers');
    expect(indexSource).toContain('data-testid="model-provider-header-row"');
    expect(indexSource).toContain('data-testid="model-provider-header-name"');
    expect(indexSource).toContain('data-testid="model-provider-header-value"');
    expect(indexSource).toContain('data-testid="model-provider-add-header"');
    expect(indexSource).toContain('Add header');
    expect(indexSource).toContain('placeholder="Name"');
    expect(indexSource).toContain('placeholder="Value"');
    expect(indexSource).toContain('headerRowsFrom(customHeaderEntriesOf(provider.headers))');
    expect(indexSource).toContain('removeHeaderRow');
    expect(indexSource).toContain('headers,');
    expect(indexSource).toContain('params.headers = form.headers');
    expect(indexSource).toContain('parseCustomHeadersInput');
  });

  it('registers research and subsystem documentation', () => {
    expect(read('docs/research/100-provider-headers.md')).toContain('Custom headers');
    expect(read('docs/subsystems/100-provider-headers.md')).toContain('provider-headers');
  });
});
