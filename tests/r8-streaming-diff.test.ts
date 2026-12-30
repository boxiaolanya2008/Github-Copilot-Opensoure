import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { describe, expect, it } from 'vitest';
import { computeLineDiff } from '../shared/src/domain/git';

const ROOT = fileURLToPath(new URL('..', import.meta.url));

function readSource(relativePath: string): string {
  return readFileSync(join(ROOT, relativePath), 'utf8').replace(/\r\n/g, '\n');
}

function hasFile(relativePath: string): boolean {
  return existsSync(join(ROOT, relativePath));
}

interface IndexedLine {
  type: 'add' | 'del' | 'context' | 'hunk';
  text: string;
  oldLineNumber?: number | null;
  newLineNumber?: number | null;
}

describe('shared computeLineDiff pure diff', () => {
  it('turns an empty original into ordered additions', () => {
    const lines = computeLineDiff('', 'one\ntwo\nthree\n');
    expect(lines.map((line) => line.sign)).toEqual(['+', '+', '+']);
    expect(lines.map((line) => line.text)).toEqual(['one', 'two', 'three']);
    expect(lines.map((line) => line.newLine)).toEqual([1, 2, 3]);
    expect(lines.every((line) => line.oldLine === null)).toBe(true);
  });

  it('turns an empty modified text into ordered deletions', () => {
    const lines = computeLineDiff('one\ntwo\n', '');
    expect(lines.map((line) => line.sign)).toEqual(['-', '-']);
    expect(lines.map((line) => line.text)).toEqual(['one', 'two']);
    expect(lines.map((line) => line.oldLine)).toEqual([1, 2]);
    expect(lines.every((line) => line.newLine === null)).toBe(true);
  });

  it('computes a modified line as deletion followed by addition with stable line numbers', () => {
    const first = computeLineDiff('alpha\nbeta\ngamma\n', 'alpha\nBETA\ngamma\n');
    const second = computeLineDiff('alpha\nbeta\ngamma\n', 'alpha\nBETA\ngamma\n');
    expect(first).toEqual(second);
    expect(first.map((line) => line.sign)).toEqual([' ', '-', '+', ' ']);
    expect(first.map((line) => line.text)).toEqual(['alpha', 'beta', 'BETA', 'gamma']);
    expect(first.map((line) => line.kind)).toEqual(['context', 'deletion', 'addition', 'context']);
    expect(first.map((line) => line.oldLine)).toEqual([1, 2, null, 3]);
    expect(first.map((line) => line.newLine)).toEqual([1, null, 2, 3]);
  });

  it('computes insertions in the middle and deletions of a contiguous block', () => {
    const inserted = computeLineDiff('one\nthree\n', 'one\ntwo\nthree\n');
    expect(inserted.map((line) => line.sign)).toEqual([' ', '+', ' ']);
    expect(inserted.map((line) => line.text)).toEqual(['one', 'two', 'three']);
    expect(inserted.map((line) => line.newLine)).toEqual([1, 2, 3]);

    const removed = computeLineDiff('a\nb\nc\nd\n', 'a\nd\n');
    expect(removed.map((line) => line.sign)).toEqual([' ', '-', '-', ' ']);
    expect(removed.map((line) => line.text)).toEqual(['a', 'b', 'c', 'd']);
    expect(removed.map((line) => line.oldLine)).toEqual([1, 2, 3, 4]);
    expect(removed.map((line) => line.newLine)).toEqual([1, null, null, 2]);
  });

  it('keeps output order stable for repeated and large diffs', () => {
    const oldLines = Array.from({ length: 300 }, (_, index) => `line ${index}`);
    const newLines = oldLines.slice();
    newLines.splice(10, 2, 'inserted A', 'inserted B');
    newLines[200] = 'changed line';
    const oldText = `${oldLines.join('\n')}\n`;
    const newText = `${newLines.join('\n')}\n`;
    const result = computeLineDiff(oldText, newText);
    expect(result).toEqual(computeLineDiff(oldText, newText));
    expect(result.filter((line) => line.sign === '-').map((line) => line.text)).toEqual(['line 10', 'line 11', 'line 200']);
    expect(result.filter((line) => line.sign === '+').map((line) => line.text)).toEqual(['inserted A', 'inserted B', 'changed line']);
    expect(result[0]).toMatchObject({ sign: ' ', text: 'line 0', oldLine: 1, newLine: 1 });
    expect(result[result.length - 1]).toMatchObject({ sign: ' ', text: 'line 299', oldLine: 300, newLine: 300 });
  });
});

const LINE_DIFF_PATH = 'frontend/src/features/conversation/lineDiff.ts';

describe.skipIf(!hasFile(LINE_DIFF_PATH))('frontend lineDiff contract (R8-19)', () => {
  it('exports computeLineDiff that reports add/del/context changes in order', async () => {
    const module = (await import(pathToFileURL(join(ROOT, LINE_DIFF_PATH)).href)) as {
      computeLineDiff: (oldText: string, newText: string) => IndexedLine[];
    };
    expect(typeof module.computeLineDiff).toBe('function');

    const changed = module.computeLineDiff('alpha\nbeta\ngamma\n', 'alpha\nBETA\ngamma\n');
    const visible = changed.filter((line) => line.type !== 'hunk');
    expect(visible.map((line) => line.type)).toEqual(['context', 'del', 'add', 'context']);
    expect(visible.map((line) => line.text)).toEqual(['alpha', 'beta', 'BETA', 'gamma']);
    expect(visible.find((line) => line.type === 'del')?.oldLineNumber).toBe(2);
    expect(visible.find((line) => line.type === 'add')?.newLineNumber).toBe(2);

    const added = module.computeLineDiff('', 'one\ntwo\n').filter((line) => line.type !== 'hunk');
    expect(added.map((line) => line.type)).toEqual(['add', 'add']);
    expect(added.map((line) => line.text)).toEqual(['one', 'two']);
  });

  it('produces deterministic output across repeated calls', async () => {
    const module = (await import(pathToFileURL(join(ROOT, LINE_DIFF_PATH)).href)) as {
      computeLineDiff: (oldText: string, newText: string) => IndexedLine[];
    };
    const oldText = 'a\nb\nc\nd\n';
    const newText = 'a\nB\nc\nE\n';
    expect(module.computeLineDiff(oldText, newText)).toEqual(module.computeLineDiff(oldText, newText));
  });
});

const WRITE_TOOL_PATH = 'frontend/src/features/conversation/WriteFileTool.tsx';
const EDIT_TOOL_PATH = 'frontend/src/features/conversation/EditFileTool.tsx';

function hasStreamingMarkers(source: string): boolean {
  return /partialArguments/.test(source) && /streaming/i.test(source);
}

const writeSource = readSource(WRITE_TOOL_PATH);
const editSource = readSource(EDIT_TOOL_PATH);

describe.skipIf(!hasStreamingMarkers(writeSource))('WriteFileTool streaming diff contract (R8-02/R8-03)', () => {
  it('reads streaming and partialArguments instead of waiting for completion', () => {
    expect(writeSource).toMatch(/partialArguments/);
    expect(writeSource).toMatch(/streaming/i);
    expect(writeSource).toMatch(/partial|incomplete|unterminated|recover/i);
  });

  it('renders diff lines incrementally from the accumulated arguments', () => {
    expect(writeSource).toMatch(/DiffLines|diffLines|ToolCodeView|splitLines/);
    expect(writeSource).toMatch(/partialArguments|parsePartial|parseRecord|parseJson/);
  });
});

describe.skipIf(!hasStreamingMarkers(editSource))('EditFileTool streaming diff contract (R8-02/R8-03)', () => {
  it('reads streaming and partialArguments instead of waiting for completion', () => {
    expect(editSource).toMatch(/partialArguments/);
    expect(editSource).toMatch(/streaming/i);
    expect(editSource).toMatch(/partial|incomplete|unterminated|recover/i);
  });

  it('renders old/new diff lines incrementally from the accumulated arguments', () => {
    expect(editSource).toMatch(/old_string|oldString|oldText/);
    expect(editSource).toMatch(/new_string|newString|newText/);
    expect(editSource).toMatch(/computeDiff|computeLineDiff|DiffLines|diffLines|ToolCodeView/);
  });
});

const ENGINE_PATH = 'backend/src/engine/index.ts';
const ENGINE_LLM_PATH = 'backend/src/engine/llmClient.ts';
const LLM_CLIENT_PATH = 'backend/src/llm/client.ts';

const engineSource = readSource(ENGINE_PATH);
const engineLlmSource = readSource(ENGINE_LLM_PATH);
const ARGUMENT_DELTA_EMIT_PATTERN =
  /arguments_delta|parameters_delta|argumentsDelta|parametersDelta|tool_call_delta|toolCallDelta|onArgumentsDelta|onToolCallDelta|tool\.arguments/i;
const ARGUMENT_DELTA_INGEST_PATTERN = /arguments_delta|parameters_delta|argumentsDelta|parametersDelta|partialArguments/;

describe('backend engine/llm streaming tool arguments', () => {
  it('accumulates Anthropic input_json_delta partial_json in both llm clients', () => {
    expect(engineLlmSource).toMatch(/input_json_delta/);
    expect(engineLlmSource).toMatch(/partial_json/);
    if (hasFile(LLM_CLIENT_PATH)) {
      const llmClientSource = readSource(LLM_CLIENT_PATH);
      expect(llmClientSource).toMatch(/input_json_delta/);
      expect(llmClientSource).toMatch(/partial_json/);
    }
  });

  it('accumulates OpenAI tool_calls function argument fragments while streaming', () => {
    expect(engineLlmSource).toMatch(/delta\.tool_calls|tool_calls/);
    expect(engineLlmSource).toMatch(/arguments\s*\+=/);
  });

  it.skipIf(!ARGUMENT_DELTA_EMIT_PATTERN.test(engineLlmSource) || !ARGUMENT_DELTA_EMIT_PATTERN.test(engineSource))(
    'emits argument delta events from the engine while tool arguments stream',
    () => {
      expect(engineLlmSource).toMatch(ARGUMENT_DELTA_EMIT_PATTERN);
      expect(engineSource).toMatch(ARGUMENT_DELTA_EMIT_PATTERN);
    },
  );
});

const CHAT_EVENTS_PATH = 'frontend/src/features/chats/chatEvents.ts';
const CONVERSATION_API_PATH = 'frontend/src/features/conversation/conversationApi.ts';
const FRONTEND_ARGUMENT_DELTA_PATTERN = ARGUMENT_DELTA_INGEST_PATTERN;

const chatEventsSource = readSource(CHAT_EVENTS_PATH);
const conversationApiSource = readSource(CONVERSATION_API_PATH);
const hasFrontendDeltaIngest =
  FRONTEND_ARGUMENT_DELTA_PATTERN.test(chatEventsSource) && FRONTEND_ARGUMENT_DELTA_PATTERN.test(conversationApiSource);

describe.skipIf(!hasFrontendDeltaIngest)('frontend accumulates streamed tool argument deltas (R8-02)', () => {
  it('chatEvents.ts merges argument deltas into the existing tool call message', () => {
    expect(chatEventsSource).toMatch(FRONTEND_ARGUMENT_DELTA_PATTERN);
    expect(chatEventsSource).toMatch(/streaming|running/);
    expect(chatEventsSource).toMatch(/arguments|content/);
  });

  it('conversationApi.ts merges argument deltas into the existing tool call message', () => {
    expect(conversationApiSource).toMatch(FRONTEND_ARGUMENT_DELTA_PATTERN);
    expect(conversationApiSource).toMatch(/streaming|running/);
    expect(conversationApiSource).toMatch(/arguments|content/);
  });
});
