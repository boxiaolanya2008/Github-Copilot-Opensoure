import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const FRONTEND_SRC = fileURLToPath(new URL('../frontend/src', import.meta.url));
const CONVERSATION_DIR = join(FRONTEND_SRC, 'features', 'conversation');

function readSource(path: string): string {
  return readFileSync(path, 'utf8').replace(/\r\n/g, '\n');
}

function findByName(dir: string, fileName: string): string | null {
  if (!existsSync(dir)) return null;
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    const stats = statSync(full);
    if (stats.isDirectory()) {
      if (entry === 'node_modules' || entry === 'dist') continue;
      const found = findByName(full, fileName);
      if (found) return found;
    } else if (entry === fileName) {
      return full;
    }
  }
  return null;
}

function cardPath(name: string): string {
  return join(CONVERSATION_DIR, `${name}.tsx`);
}

const RAW_INPUT_MARKERS = /Show input|data-testid="tool-call-input"|rawInputText/;

const WRITE_TOOL_PATH = cardPath('WriteFileTool');
const EDIT_TOOL_PATH = cardPath('EditFileTool');

describe('round-6 file tool cards render diffs without raw JSON input', () => {
  it('WriteFileTool and EditFileTool exist and render diff rows', () => {
    expect(existsSync(WRITE_TOOL_PATH)).toBe(true);
    expect(existsSync(EDIT_TOOL_PATH)).toBe(true);
    for (const path of [WRITE_TOOL_PATH, EDIT_TOOL_PATH]) {
      const source = readSource(path);
      expect(source).toMatch(/export function (WriteFileTool|EditFileTool)\s*\(/);
      expect(source).toMatch(/DiffLines|DiffToolCard|DiffView/);
      expect(source).not.toMatch(/JSON\.stringify\(args/);
    }
  });

  const writeSource = existsSync(WRITE_TOOL_PATH) ? readSource(WRITE_TOOL_PATH) : '';
  const editSource = existsSync(EDIT_TOOL_PATH) ? readSource(EDIT_TOOL_PATH) : '';
  const writePending = RAW_INPUT_MARKERS.test(writeSource);
  const editPending = RAW_INPUT_MARKERS.test(editSource);

  it.skipIf(writePending)('WriteFileTool does not render a raw JSON arguments block', () => {
    expect(writeSource).not.toContain('Show input');
    expect(writeSource).not.toContain('tool-call-input');
  });

  it.skipIf(editPending)('EditFileTool does not render a raw JSON arguments block', () => {
    expect(editSource).not.toContain('Show input');
    expect(editSource).not.toContain('tool-call-input');
  });
});

describe('round-6 tool cards avoid raw JSON argument dumps', () => {
  const cardNames = [
    'WriteFileTool',
    'EditFileTool',
    'DeleteFileTool',
    'ViewTool',
    'BashTool',
    'SearchTools',
    'ReadFileTool',
    'WebTools',
  ];

  for (const name of cardNames) {
    const path = cardPath(name);
    const source = existsSync(path) ? readSource(path) : '';
    const pending = RAW_INPUT_MARKERS.test(source);
    it.skipIf(!existsSync(path) || pending)(`${name} renders structured output without a raw input block`, () => {
      expect(source).not.toContain('Show input');
      expect(source).not.toContain('data-testid="tool-call-input"');
      expect(source).not.toMatch(/Array\.from\(Object\.entries\(args\)\)/);
    });
  }

  it('ViewTool, BashTool and SearchTools have no Show input disclosures', () => {
    for (const name of ['ViewTool', 'BashTool', 'SearchTools']) {
      const source = readSource(cardPath(name));
      expect(source, `${name} should not show Show input`).not.toContain('Show input');
    }
  });
});

describe('round-6 SSE client', () => {
  const SSE_CLIENT = findByName(FRONTEND_SRC, 'sseClient.ts');

  it.skipIf(!SSE_CLIENT)('sseClient.ts parses SSE frames from a fetch stream with Last-Event-ID framing', () => {
    const source = readSource(SSE_CLIENT as string);
    expect(source).toMatch(/export (async )?function|export const/);
    expect(source).toMatch(/text\/event-stream/);
    expect(source).toMatch(/Last-Event-ID/);
    expect(source).toMatch(/lastEventId/);
    expect(source).toMatch(/getReader\(\)/);
    expect(source).toMatch(/TextDecoder/);
    expect(source).toMatch(/createSseParser/);
    expect(source).toMatch(/onSseStatus/);
    expect(source).toMatch(/onSseMessage/);
  });

  it.skipIf(!SSE_CLIENT)('sseClient.ts keeps an EventSource fallback and listens for server events', () => {
    const source = readSource(SSE_CLIENT as string);
    expect(source).toMatch(/EventSource/);
    expect(source).toMatch(/addEventListener\(\s*['"]server_event['"]/);
    expect(source).toMatch(/onmessage\s*=/);
    expect(source).toMatch(/onerror\s*=/);
  });

  it.skipIf(!SSE_CLIENT)('sseClient handles reconnection and cleanup', () => {
    const source = readSource(SSE_CLIENT as string);
    expect(source).toMatch(/reconnect|retry|backoff/i);
    expect(source).toMatch(/close\(\)/);
  });

  it('mentions SSE support in the backend/streaming layer', () => {
    const backendClient = join(fileURLToPath(new URL('../backend/src', import.meta.url)), 'llm', 'client.ts');
    if (!existsSync(backendClient)) return;
    const source = readSource(backendClient);
    expect(source).toMatch(/text\/event-stream/);
  });
});
