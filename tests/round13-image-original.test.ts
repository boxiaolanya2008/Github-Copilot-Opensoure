import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { afterAll, afterEach, describe, expect, it, vi } from 'vitest';
import {
  collectModelAttachments,
  parseImageDataUrl,
  type LlmChatMessage,
} from '../shared/src/domain/llm';
import { attachmentFromFile, attachmentsFromFileList } from '../frontend/src/features/composer/attachments';

vi.mock('../backend/src/db', () => ({
  DEFAULT_DB_PATH: '',
  openDatabase: () => {
    throw new Error('openDatabase is not used by the image passthrough tests');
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

const { buildTurnMessages } = await import('../backend/src/engine/index');
const { streamChat: streamEngineChat } = await import('../backend/src/engine/llmClient');
const { buildOpenAiChatBody, buildAnthropicChatBody } = await import('../backend/src/llm/client');

const ORIGINAL_PNG_BYTES = new Uint8Array([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52, 0xff, 0x7f, 0x01,
]);
const ORIGINAL_BASE64 = Buffer.from(ORIGINAL_PNG_BYTES).toString('base64');
const ORIGINAL_DATA_URL = `data:image/png;base64,${ORIGINAL_BASE64}`;

class NodeFileReader {
  result: string | ArrayBuffer | null = null;
  onload: (() => void) | null = null;
  onerror: (() => void) | null = null;

  readAsDataURL(blob: Blob): void {
    void blob.arrayBuffer().then(
      (buffer) => {
        const base64 = Buffer.from(new Uint8Array(buffer)).toString('base64');
        this.result = `data:${blob.type};base64,${base64}`;
        this.onload?.();
      },
      () => this.onerror?.(),
    );
  }
}

vi.stubGlobal('FileReader', NodeFileReader);

afterAll(() => {
  vi.unstubAllGlobals();
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('R13-05 frontend attachment staging keeps original bytes and mime', () => {
  it('reads an attached image as an unmodified base64 data URL with its original mime type', async () => {
    const file = new File([ORIGINAL_PNG_BYTES], 'original.png', { type: 'image/png' });
    const attachment = await attachmentFromFile(file);
    expect(attachment).not.toBeNull();
    expect(attachment?.kind).toBe('image');
    expect(attachment?.mimeType).toBe('image/png');
    expect(attachment?.size).toBe(ORIGINAL_PNG_BYTES.length);
    expect(attachment?.dataUrl).toBe(ORIGINAL_DATA_URL);
    const parsed = parseImageDataUrl(attachment?.dataUrl);
    expect(parsed?.mimeType).toBe('image/png');
    expect(Buffer.from(parsed?.base64 ?? '', 'base64')).toEqual(Buffer.from(ORIGINAL_PNG_BYTES));
  });

  it('keeps jpeg mime and bytes untouched for pasted images', async () => {
    const jpegBytes = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46]);
    const expectedBase64 = Buffer.from(jpegBytes).toString('base64');
    const file = new File([jpegBytes], 'pasted-image.jpeg', { type: 'image/jpeg' });
    const attachments = await attachmentsFromFileList([file]);
    expect(attachments).toHaveLength(1);
    expect(attachments[0].mimeType).toBe('image/jpeg');
    expect(attachments[0].dataUrl).toBe(`data:image/jpeg;base64,${expectedBase64}`);
  });

  it('does not load non-image files as data URLs', async () => {
    const file = new File(['hello'], 'notes.txt', { type: 'text/plain' });
    const attachment = await attachmentFromFile(file);
    expect(attachment?.kind).toBe('file');
    expect(attachment?.dataUrl).toBeUndefined();
  });

  it('fails closed instead of letting non-image files masquerade as image payloads', () => {
    const source = readFileSync(
      fileURLToPath(new URL('../frontend/src/features/composer/attachments.ts', import.meta.url)),
      'utf8',
    );
    expect(source).not.toMatch(/createImageBitmap|drawImage|toBlob|OffscreenCanvas|HTMLCanvasElement/);
  });
});

describe('R13-05 shared attachment normalization', () => {
  it('accepts composer and wire attachment shapes without rewriting the data URL or mime', () => {
    const fromComposer = collectModelAttachments([
      { id: 'attachment-1', kind: 'image', name: 'shot.png', mimeType: 'image/png', dataUrl: ORIGINAL_DATA_URL },
    ]);
    const fromWire = collectModelAttachments([
      { type: 'image', name: 'shot.png', mime_type: 'image/png', data_url: ORIGINAL_DATA_URL },
      { type: 'image', name: 'shot.jpg', mime_type: 'image/jpeg', data: ORIGINAL_DATA_URL.replace('image/png', 'image/jpeg') },
    ]);
    expect(fromComposer.images).toEqual([{ dataUrl: ORIGINAL_DATA_URL, mimeType: 'image/png', name: 'shot.png' }]);
    expect(fromComposer.fallbackText).toBe('');
    expect(fromWire.images).toHaveLength(2);
    expect(fromWire.images[0].dataUrl).toBe(ORIGINAL_DATA_URL);
    expect(fromWire.images[0].mimeType).toBe('image/png');
    expect(fromWire.images[1].mimeType).toBe('image/jpeg');
  });

  it('degrades non-image attachments to a text note and never converts them to images', () => {
    const result = collectModelAttachments([
      { type: 'file', name: 'notes.txt', mime_type: 'text/plain', data_url: ORIGINAL_DATA_URL },
      { type: 'file', name: 'looks-like.png', mime_type: 'image/png', data_url: ORIGINAL_DATA_URL },
      { type: 'folder', name: 'src' },
    ]);
    expect(result.images).toEqual([]);
    expect(result.fallbackText).toBe(
      ['Attached file: notes.txt', 'Attached file: looks-like.png', 'Attached folder: src'].join('\n'),
    );
  });

  it('reports image attachments without usable base64 data as a fallback note', () => {
    const result = collectModelAttachments([{ type: 'image', name: 'broken.png', mime_type: 'image/png' }]);
    expect(result.images).toEqual([]);
    expect(result.fallbackText).toBe('Attached image: broken.png (image data unavailable)');
  });
});

describe('R13-05 LLM request body multimodal content', () => {
  const messages: LlmChatMessage[] = [
    { role: 'user', content: 'What is in this screenshot?', images: [{ dataUrl: ORIGINAL_DATA_URL, mimeType: 'image/png' }] },
  ];

  it('builds OpenAI-compatible content parts with the original data URL', () => {
    const body = buildOpenAiChatBody({ model: 'gpt-4o', messages });
    expect(body.messages).toEqual([
      {
        role: 'user',
        content: [
          { type: 'text', text: 'What is in this screenshot?' },
          { type: 'image_url', image_url: { url: ORIGINAL_DATA_URL } },
        ],
      },
    ]);
  });

  it('builds Anthropic image blocks with the original media type and base64 payload', () => {
    const body = buildAnthropicChatBody({ model: 'claude-sonnet-4-5', messages });
    expect(body.messages).toEqual([
      {
        role: 'user',
        content: [
          { type: 'text', text: 'What is in this screenshot?' },
          { type: 'image', source: { type: 'base64', media_type: 'image/png', data: ORIGINAL_BASE64 } },
        ],
      },
    ]);
  });

  it('keeps plain string content unchanged when a message has no images', () => {
    const plain: LlmChatMessage[] = [{ role: 'user', content: 'hello' }];
    expect(buildOpenAiChatBody({ model: 'gpt-4o', messages: plain }).messages).toEqual([
      { role: 'user', content: 'hello' },
    ]);
    expect(buildAnthropicChatBody({ model: 'claude-sonnet-4-5', messages: plain }).messages).toEqual([
      { role: 'user', content: [{ type: 'text', text: 'hello' }] },
    ]);
  });
});

describe('R13-05 engine history and stream request body', () => {
  it('replays stored user attachments as images while keeping non-image notes as text', () => {
    const history = [
      {
        id: 'm1',
        sessionId: 's1',
        role: 'user' as const,
        kind: 'text' as const,
        content: 'compare these',
        attachments: [
          { type: 'image', name: 'first.png', mime_type: 'image/png', data_url: ORIGINAL_DATA_URL },
          { type: 'image', name: 'second.png', mime_type: 'image/png', data_url: ORIGINAL_DATA_URL },
          { type: 'file', name: 'notes.txt', mime_type: 'text/plain' },
        ],
        createdAt: '2026-12-30T10:00:00.000Z',
      },
      {
        id: 'm2',
        sessionId: 's1',
        role: 'assistant' as const,
        kind: 'text' as const,
        content: 'I see two images.',
        createdAt: '2026-12-30T10:00:01.000Z',
      },
    ];
    const turns = buildTurnMessages(history, 'system prompt');
    expect(turns[0]).toEqual({ role: 'system', content: 'system prompt' });
    expect(turns[1].role).toBe('user');
    expect(turns[1].content).toBe('compare these\n\nAttached file: notes.txt');
    expect(turns[1].images).toEqual([
      { dataUrl: ORIGINAL_DATA_URL, mimeType: 'image/png', name: 'first.png' },
      { dataUrl: ORIGINAL_DATA_URL, mimeType: 'image/png', name: 'second.png' },
    ]);
    expect(turns[2]).toEqual({ role: 'assistant', content: 'I see two images.' });
  });

  it('omits images for history messages without attachments', () => {
    const turns = buildTurnMessages(
      [
        {
          id: 'm1',
          sessionId: 's1',
          role: 'user',
          kind: 'text',
          content: 'plain question',
          createdAt: '2026-12-30T10:00:00.000Z',
        },
      ],
      'system',
    );
    expect(turns[1]).toEqual({ role: 'user', content: 'plain question' });
    expect('images' in turns[1]).toBe(false);
  });

  it('sends image content in engine streamChat requests for OpenAI and Anthropic providers', async () => {
    const fetchMock = vi.fn(async (_url: string, _init: RequestInit) => {
      return new Response(JSON.stringify({ choices: [{ message: { content: 'ok' }, finish_reason: 'stop' }] }), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      });
    });
    vi.stubGlobal('fetch', fetchMock);
    const messages = [
      { role: 'user' as const, content: 'describe', images: [{ dataUrl: ORIGINAL_DATA_URL, mimeType: 'image/png' }] },
    ];

    await streamEngineChat({
      provider: { id: 'p1', name: 'OpenAI', kind: 'openai', baseUrl: 'https://llm.test/v1', apiKey: 'k', models: ['gpt-4o'], enabled: true },
      model: 'gpt-4o',
      messages,
    });
    const openAiBody = JSON.parse(String((fetchMock.mock.calls[0][1] as RequestInit).body));
    expect(openAiBody.messages).toEqual([
      {
        role: 'user',
        content: [
          { type: 'text', text: 'describe' },
          { type: 'image_url', image_url: { url: ORIGINAL_DATA_URL } },
        ],
      },
    ]);

    await streamEngineChat({
      provider: { id: 'p2', name: 'Anthropic', kind: 'anthropic', baseUrl: 'https://llm.test', apiKey: 'k', models: ['claude-sonnet-4-5'], enabled: true },
      model: 'claude-sonnet-4-5',
      messages,
    });
    const anthropicBody = JSON.parse(String((fetchMock.mock.calls[1][1] as RequestInit).body));
    expect(anthropicBody.messages).toEqual([
      {
        role: 'user',
        content: [
          { type: 'text', text: 'describe' },
          { type: 'image', source: { type: 'base64', media_type: 'image/png', data: ORIGINAL_BASE64 } },
        ],
      },
    ]);
    vi.unstubAllGlobals();
  });
});
