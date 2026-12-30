import { useEffect, useMemo, useRef, useState } from 'react';
import { detectFileLanguage, type FileLanguageId } from '@shared/domain/files';
import { tokenizeLines, type SyntaxToken } from '../viewers/highlight';
import { formatStartedTimestamp } from './format';
import { CheckIcon, ChevronRightIcon, CodeIcon, CopyIcon, FileIcon, ToolIcon } from './icons';
import { useClipboard } from './useClipboard';
import type { ToolCardProps } from './types';

export const WRITE_FILE_TOOLS = new Set([
  'write',
  'write_file',
  'writefile',
  'create',
  'create_file',
  'createfile',
  'write_to_file',
  'save_file',
  'new_file',
]);

const ROW_CLASS =
  'group flex w-full cursor-pointer items-center gap-2 rounded-small text-left text-body-ui leading-body-ui text-muted hover:text-default focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-focus-default';
const ROW_LINE_CLASS = 'flex h-full min-w-0 w-full items-center font-mono text-[12px] leading-[20px]';
const LINE_NUMBER_CLASS =
  'flex h-full w-10 shrink-0 items-center justify-end pr-1 text-right select-none text-[color:var(--text-color-diffBlob-lineNum)]';
const SIGN_CLASS = 'flex h-full w-4 shrink-0 items-center justify-center text-center select-none';
const ROW_STYLE = { height: 20, contentVisibility: 'auto', containIntrinsicSize: 'auto 20px' } as const;
const SHOW_FULL_DIFF_CLASS =
  'w-full cursor-pointer border-muted border-t bg-[color-mix(in_srgb,var(--background-color-muted)_55%,var(--background-color-default))] px-3 py-2 text-center text-caption leading-caption text-muted hover:bg-muted hover:text-default focus-visible:bg-muted focus-visible:text-default focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-focus-default';
export const MAX_VISIBLE_DIFF_LINES = 200;
const MAX_DIFF_LINES = 600;
const MAX_TOKENIZE_LENGTH = 200_000;

export interface WriteDiffLine {
  type: 'add' | 'del' | 'context';
  text: string;
  oldLineNumber?: number;
  newLineNumber?: number;
  tokens?: SyntaxToken[];
}

export interface DiffStats {
  insertions: number;
  deletions: number;
}

interface ParsedArguments {
  args: Record<string, unknown> | null;
  partial: boolean;
  raw: string;
}

interface StreamingFields {
  streaming?: unknown;
  partialArguments?: unknown;
  argumentsDelta?: unknown;
}

function parseJsonRecord(text: string): Record<string, unknown> | null {
  const trimmed = text.trim();
  if (!trimmed) return null;
  const unfenced = trimmed.startsWith('```')
    ? trimmed.replace(/^```[a-zA-Z0-9_-]*\s*\n?/, '').replace(/\n?```$/, '').trim()
    : trimmed;
  if (!unfenced.startsWith('{')) return null;
  try {
    const parsed: unknown = JSON.parse(unfenced);
    if (typeof parsed === 'string') return parseJsonRecord(parsed);
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
      ? unwrapRecord(parsed as Record<string, unknown>)
      : null;
  } catch {
    return null;
  }
}

function hasFileKeys(record: Record<string, unknown>): boolean {
  return [
    'file_path',
    'filePath',
    'path',
    'file',
    'filename',
    'content',
    'file_text',
    'old_string',
    'old_str',
    'new_string',
    'new_str',
  ].some((key) => key in record);
}

function unwrapRecord(record: Record<string, unknown>): Record<string, unknown> {
  if (hasFileKeys(record)) return record;
  for (const key of ['arguments', 'args', 'input']) {
    const nested = record[key];
    const unwrapped = typeof nested === 'string' ? parseRecordString(nested) : parseRecord(nested);
    if (unwrapped) return unwrapped;
  }
  return record;
}

function parseRecordString(text: string): Record<string, unknown> | null {
  const parsed = parseJsonRecord(text);
  if (parsed) return parsed;
  const partial = extractPartialRecord(text);
  return partial ? unwrapRecord(partial) : null;
}

function parseRecord(value: unknown): Record<string, unknown> | null {
  if (value && typeof value === 'object' && !Array.isArray(value)) return unwrapRecord(value as Record<string, unknown>);
  if (typeof value !== 'string') return null;
  return parseRecordString(value);
}

function decodeJsonString(raw: string, start: number): { value: string; next: number; complete: boolean } {
  let out = '';
  let index = start + 1;
  while (index < raw.length) {
    const char = raw[index];
    if (char === '"') return { value: out, next: index + 1, complete: true };
    if (char === '\\') {
      if (index + 1 >= raw.length) return { value: out, next: raw.length, complete: false };
      const escape = raw[index + 1];
      switch (escape) {
        case '"':
          out += '"';
          index += 2;
          break;
        case '\\':
          out += '\\';
          index += 2;
          break;
        case '/':
          out += '/';
          index += 2;
          break;
        case 'b':
          out += '\b';
          index += 2;
          break;
        case 'f':
          out += '\f';
          index += 2;
          break;
        case 'n':
          out += '\n';
          index += 2;
          break;
        case 'r':
          out += '\r';
          index += 2;
          break;
        case 't':
          out += '\t';
          index += 2;
          break;
        case 'u': {
          if (index + 6 > raw.length) return { value: out, next: raw.length, complete: false };
          const hex = raw.slice(index + 2, index + 6);
          if (!/^[0-9a-fA-F]{4}$/.test(hex)) return { value: out, next: raw.length, complete: false };
          out += String.fromCharCode(parseInt(hex, 16));
          index += 6;
          break;
        }
        default:
          out += escape;
          index += 2;
      }
      continue;
    }
    out += char;
    index += 1;
  }
  return { value: out, next: raw.length, complete: false };
}

function extractPartialRecord(raw: string): Record<string, unknown> | null {
  const record: Record<string, unknown> = {};
  let found = false;
  const keyPattern = /"((?:[^"\\]|\\.)*)"\s*:\s*/g;
  let match: RegExpExecArray | null;
  while ((match = keyPattern.exec(raw)) !== null) {
    let key = match[1];
    try {
      key = JSON.parse(`"${match[1]}"`) as string;
    } catch {
      key = match[1];
    }
    const valueStart = keyPattern.lastIndex;
    const lead = raw[valueStart];
    if (lead === '"') {
      const decoded = decodeJsonString(raw, valueStart);
      record[key] = decoded.value;
      found = true;
      keyPattern.lastIndex = decoded.next;
      continue;
    }
    if (lead === '{' || lead === '[') continue;
    const literal = /^(?:-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?|true|false|null)/.exec(raw.slice(valueStart));
    if (literal) {
      try {
        record[key] = JSON.parse(literal[0]);
        found = true;
      } catch {
        record[key] = literal[0];
        found = true;
      }
    }
  }
  return found ? unwrapRecord(record) : null;
}

export function isMessageStreaming(message: ToolCardProps['message']): boolean {
  const fields = message as unknown as StreamingFields;
  return message.status === 'streaming' || message.status === 'running' || fields.streaming === true;
}

export function readToolArguments(message: ToolCardProps['message']): ParsedArguments {
  const fields = message as unknown as StreamingFields;
  const streaming = isMessageStreaming(message);
  const candidateValues: unknown[] = [fields.partialArguments, message.arguments, fields.argumentsDelta, message.content];
  for (const candidate of candidateValues) {
    if (candidate === undefined || candidate === null || candidate === '') continue;
    const parsed = parseRecord(candidate);
    if (parsed) {
      const raw = typeof candidate === 'string' ? candidate : JSON.stringify(candidate);
      return { args: parsed, partial: streaming, raw };
    }
    if (typeof candidate === 'string') {
      const trimmed = candidate.trim();
      if (trimmed.startsWith('{') || trimmed.startsWith('```')) {
        return { args: null, partial: streaming, raw: candidate };
      }
    }
  }
  return { args: null, partial: streaming, raw: '' };
}

export function readArgumentString(args: Record<string, unknown> | null, keys: string[]): string {
  if (!args) return '';
  for (const key of keys) {
    const value = args[key];
    if (typeof value === 'string' && value.length > 0) return value;
  }
  return '';
}

export function readArgumentPath(args: Record<string, unknown> | null): string {
  if (!args) return '';
  for (const key of ['file_path', 'filePath', 'path', 'file', 'filename', 'target', 'name']) {
    const value = args[key];
    if (typeof value === 'string' && value.trim().length > 0) return value.trim();
  }
  return '';
}

export function readArgumentContent(args: Record<string, unknown> | null): string {
  if (!args) return '';
  for (const key of ['content', 'file_text', 'text', 'contents', 'code']) {
    const value = args[key];
    if (typeof value === 'string') return value;
    if (value !== undefined && value !== null && typeof value === 'object') {
      try {
        return JSON.stringify(value, null, 2);
      } catch {
        return '';
      }
    }
  }
  return '';
}

export function baseName(path: string): string {
  const normalized = path.replace(/\\/g, '/');
  const index = normalized.lastIndexOf('/');
  return index === -1 ? normalized : normalized.slice(index + 1) || normalized;
}

export function splitLines(text: string): string[] {
  if (text.length === 0) return [];
  const normalized = text.replace(/\r\n/g, '\n');
  const lines = normalized.split('\n');
  if (lines.length > 0 && lines[lines.length - 1] === '') lines.pop();
  return lines;
}

export function formatOutputBytes(count: number): string {
  if (count < 1024) return `${count} B`;
  if (count < 1024 * 1024) return `${(count / 1024).toFixed(1)} KB`;
  return `${(count / (1024 * 1024)).toFixed(1)} MB`;
}

function plainTokens(text: string): SyntaxToken[] {
  return text.length > 0 ? [{ type: 'plain', value: text }] : [];
}

export function detectLanguage(path: string): FileLanguageId {
  return path ? detectFileLanguage(path) : 'plaintext';
}

function safeTokenizeLines(text: string, language: FileLanguageId): SyntaxToken[][] {
  if (!text || text.length > MAX_TOKENIZE_LENGTH || language === 'plaintext') {
    return text.replace(/\r\n/g, '\n').split('\n').map((line) => plainTokens(line));
  }
  return tokenizeLines(text, language);
}

export function buildCreateRows(content: string, path = ''): WriteDiffLine[] {
  const lines = splitLines(content);
  if (lines.length === 0) return [];
  const tokenLines = safeTokenizeLines(content, detectLanguage(path));
  return lines.map((text, index) => ({
    type: 'add',
    text,
    newLineNumber: index + 1,
    tokens: tokenLines[index] ?? plainTokens(text),
  }));
}

export function buildDeleteRows(content: string, path = ''): WriteDiffLine[] {
  const lines = splitLines(content);
  if (lines.length === 0) return [];
  const tokenLines = safeTokenizeLines(content, detectLanguage(path));
  return lines.map((text, index) => ({
    type: 'del',
    text,
    oldLineNumber: index + 1,
    tokens: tokenLines[index] ?? plainTokens(text),
  }));
}

function diffLineSequences(a: string[], b: string[]): Array<{ type: 'add' | 'del' | 'context'; text: string; oldIndex?: number; newIndex?: number }> {
  const out: Array<{ type: 'add' | 'del' | 'context'; text: string; oldIndex?: number; newIndex?: number }> = [];
  let prefix = 0;
  while (prefix < a.length && prefix < b.length && a[prefix] === b[prefix]) {
    out.push({ type: 'context', text: a[prefix], oldIndex: prefix, newIndex: prefix });
    prefix += 1;
  }
  let suffix = 0;
  while (
    suffix < a.length - prefix &&
    suffix < b.length - prefix &&
    a[a.length - 1 - suffix] === b[b.length - 1 - suffix]
  ) {
    suffix += 1;
  }
  const aMid = a.slice(prefix, a.length - suffix);
  const bMid = b.slice(prefix, b.length - suffix);
  const mid: Array<{ type: 'add' | 'del' | 'context'; text: string; oldIndex?: number; newIndex?: number }> = [];
  if (aMid.length > 0 && bMid.length > 0 && aMid.length * bMid.length <= 4_000_000) {
    const rows = aMid.length + 1;
    const cols = bMid.length + 1;
    const table = new Uint32Array(rows * cols);
    for (let i = aMid.length - 1; i >= 0; i -= 1) {
      for (let j = bMid.length - 1; j >= 0; j -= 1) {
        table[i * cols + j] =
          aMid[i] === bMid[j]
            ? table[(i + 1) * cols + j + 1] + 1
            : Math.max(table[(i + 1) * cols + j], table[i * cols + j + 1]);
      }
    }
    let i = 0;
    let j = 0;
    while (i < aMid.length && j < bMid.length) {
      if (aMid[i] === bMid[j]) {
        mid.push({ type: 'context', text: aMid[i], oldIndex: prefix + i, newIndex: prefix + j });
        i += 1;
        j += 1;
      } else if (table[(i + 1) * cols + j] >= table[i * cols + j + 1]) {
        mid.push({ type: 'del', text: aMid[i], oldIndex: prefix + i });
        i += 1;
      } else {
        mid.push({ type: 'add', text: bMid[j], newIndex: prefix + j });
        j += 1;
      }
    }
    while (i < aMid.length) {
      mid.push({ type: 'del', text: aMid[i], oldIndex: prefix + i });
      i += 1;
    }
    while (j < bMid.length) {
      mid.push({ type: 'add', text: bMid[j], newIndex: prefix + j });
      j += 1;
    }
  } else {
    aMid.forEach((text, index) => mid.push({ type: 'del', text, oldIndex: prefix + index }));
    bMid.forEach((text, index) => mid.push({ type: 'add', text, newIndex: prefix + index }));
  }
  out.push(...mid);
  for (let k = 0; k < suffix; k += 1) {
    const oldIndex = a.length - suffix + k;
    const newIndex = b.length - suffix + k;
    out.push({ type: 'context', text: a[oldIndex], oldIndex, newIndex });
  }
  return out;
}

export function computeDiffRows(oldText: string, newText: string, path = ''): { rows: WriteDiffLine[]; stats: DiffStats } {
  const oldLines = splitLines(oldText);
  const newLines = splitLines(newText);
  if (oldLines.length === 0) {
    const rows = newLines.map((text, index) => ({ type: 'add' as const, text, newLineNumber: index + 1 }));
    const tokenLines = safeTokenizeLines(newText, detectLanguage(path));
    return {
      rows: rows.map((row, index) => ({ ...row, tokens: tokenLines[index] ?? plainTokens(row.text) })),
      stats: { insertions: rows.length, deletions: 0 },
    };
  }
  const a = oldLines.slice(0, MAX_DIFF_LINES);
  const b = newLines.slice(0, MAX_DIFF_LINES);
  const sequence = diffLineSequences(a, b);
  const oldTokens = safeTokenizeLines(oldText, detectLanguage(path));
  const newTokens = safeTokenizeLines(newText, detectLanguage(path));
  let insertions = 0;
  let deletions = 0;
  const rows: WriteDiffLine[] = sequence.map((line) => {
    if (line.type === 'add') {
      insertions += 1;
      const lineNumber = (line.newIndex ?? 0) + 1;
      return {
        type: 'add',
        text: line.text,
        newLineNumber: lineNumber,
        tokens: newTokens[line.newIndex ?? 0] ?? plainTokens(line.text),
      };
    }
    if (line.type === 'del') {
      deletions += 1;
      const lineNumber = (line.oldIndex ?? 0) + 1;
      return {
        type: 'del',
        text: line.text,
        oldLineNumber: lineNumber,
        tokens: oldTokens[line.oldIndex ?? 0] ?? plainTokens(line.text),
      };
    }
    const newLineNumber = (line.newIndex ?? 0) + 1;
    const oldLineNumber = (line.oldIndex ?? 0) + 1;
    return {
      type: 'context',
      text: line.text,
      oldLineNumber,
      newLineNumber,
      tokens: newTokens[line.newIndex ?? 0] ?? oldTokens[line.oldIndex ?? 0] ?? plainTokens(line.text),
    };
  });
  return { rows, stats: { insertions, deletions } };
}

export function extractToolError(result: unknown, failed: boolean, message: ToolCardProps['message']): string {
  if (!failed) return '';
  if (typeof message.error === 'string' && message.error.trim().length > 0) return message.error;
  if (typeof result === 'string' && result.trim().length > 0) return result;
  if (result && typeof result === 'object' && !Array.isArray(result)) {
    const record = result as Record<string, unknown>;
    if (typeof record.error === 'string' && record.error.trim().length > 0) return record.error;
    for (const key of ['output', 'content', 'text', 'message']) {
      if (typeof record[key] === 'string' && (record[key] as string).trim().length > 0) return record[key] as string;
    }
    if (record.result !== undefined && record.result !== result) return extractToolError(record.result, failed, message);
  }
  if (typeof message.content === 'string' && message.content.trim().length > 0) return message.content;
  return '';
}

export function DiffLines({ rows }: { rows: WriteDiffLine[] }) {
  return (
    <div className="font-mono text-[12px]">
      {rows.map((row, index) => {
        const sign = row.type === 'add' ? '+' : row.type === 'del' ? '-' : ' ';
        const isChange = row.type !== 'context';
        const lineClass = row.type === 'add' ? 'bg-diffBlob-addLine' : row.type === 'del' ? 'bg-diffBlob-delLine' : 'bg-default';
        const signClass = row.type === 'add' ? 'text-diffBlob-addSign' : row.type === 'del' ? 'text-diffBlob-delSign' : 'text-muted';
        const accentClass = row.type === 'add' ? 'bg-diffBlob-additionNum' : row.type === 'del' ? 'bg-diffBlob-deletionNum' : '';
        const previous = rows[index - 1]?.type;
        const next = rows[index + 1]?.type;
        const lineNumber = row.type === 'del' ? row.oldLineNumber : row.newLineNumber ?? row.oldLineNumber;
        return (
          <div
            key={index}
            className={`relative ${lineClass}`}
            style={ROW_STYLE}
            data-diff-line={row.type}
            data-diff-old-line={row.oldLineNumber !== undefined ? String(row.oldLineNumber) : undefined}
            data-diff-new-line={row.newLineNumber !== undefined ? String(row.newLineNumber) : undefined}
            data-diff-change-start={isChange && previous !== row.type ? '' : undefined}
            data-diff-change-end={isChange && next !== 'add' && next !== 'del' ? '' : undefined}
          >
            {isChange ? <span aria-hidden="true" className="diff-change-outline" /> : null}
            {accentClass ? (
              <span aria-hidden="true" className={`pointer-events-none absolute inset-y-0 left-0 z-10 w-[3px] ${accentClass}`} />
            ) : null}
            <div className={ROW_LINE_CLASS}>
              <div className={LINE_NUMBER_CLASS} data-line-number="">
                {lineNumber ?? ''}
              </div>
              <div className={`${SIGN_CLASS} ${signClass}`}>{sign}</div>
              <div className="h-full min-w-0 flex-1 overflow-x-clip overflow-y-hidden" data-diff-scroll-clip="">
                <div data-diff-scroll-content="">
                  <div
                    className="h-full min-w-max flex-1 whitespace-pre text-default cursor-text leading-[20px]"
                    data-selectable="true"
                    data-select-all-text="true"
                  >
                    <span className="inline-block w-max shrink-0">
                      {row.tokens && row.tokens.length > 0
                        ? row.tokens.map((token, tokenIndex) => (
                            <span key={tokenIndex} className={`tok-${token.type}`}>
                              {token.value}
                            </span>
                          ))
                        : row.text.length > 0
                          ? row.text
                          : ' '}
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}

export function ToolMetaFooter({
  message,
  lines,
  outputText,
}: {
  message: ToolCardProps['message'];
  lines?: number;
  outputText?: string;
}) {
  const meta: string[] = [];
  const started = formatStartedTimestamp(message.startedAt ?? message.createdAt);
  if (started) meta.push(`Started ${started}`);
  if (message.durationMs !== undefined && Number.isFinite(message.durationMs) && message.durationMs > 0) {
    meta.push(`Duration ${Math.max(1, Math.round(message.durationMs / 1000))}s`);
  }
  if (lines !== undefined && lines > 0) meta.push(`Lines ${lines}`);
  if (outputText) meta.push(`Output ${formatOutputBytes(new TextEncoder().encode(outputText).length)}`);
  if (meta.length === 0) return null;
  return (
    <dl
      className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-0.5 border-t border-muted px-3 py-1.5 text-caption text-muted"
      data-testid="tool-call-meta"
    >
      {meta.map((item) => {
        const split = item.indexOf(' ');
        return (
          <div key={item} className="contents">
            <dt>{item.slice(0, split)}</dt>
            <dd className="min-w-0 truncate tabular-nums">{item.slice(split + 1)}</dd>
          </div>
        );
      })}
    </dl>
  );
}

export function WriteFileTool({ message, className }: ToolCardProps) {
  const parsed = readToolArguments(message);
  const args = parsed.args;
  const path = readArgumentPath(args);
  const displayPath = path || 'unknown file';
  const name = path ? baseName(path) : 'unknown file';
  const status = message.status;
  const running = status === 'running' || status === 'streaming';
  const streaming = isMessageStreaming(message);
  const failed = status === 'failed' || status === 'error' || message.success === false || message.isError === true;
  const content = readArgumentContent(args);
  const rows = useMemo(() => buildCreateRows(content, path), [content, path]);
  const lines = rows.length;
  const hasContent = content.length > 0;
  const error = extractToolError(message.result, failed, message);
  const [open, setOpen] = useState(false);
  const [showAll, setShowAll] = useState(false);
  const userToggled = useRef(false);
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const { copy, copied } = useClipboard();

  useEffect(() => {
    if (failed) setOpen(true);
  }, [failed]);

  useEffect(() => {
    if (streaming && hasContent && !userToggled.current) setOpen(true);
  }, [streaming, hasContent]);

  useEffect(() => {
    if (!open || !streaming) return;
    const element = scrollRef.current;
    if (element) element.scrollTop = element.scrollHeight;
  }, [open, streaming, lines]);

  const visibleRows = showAll ? rows : rows.slice(0, MAX_VISIBLE_DIFF_LINES);
  const truncated = visibleRows.length < rows.length;

  return (
    <div
      className={className}
      data-testid="edit-tool-call"
      data-a11y-chat-announcement="file-create"
      data-status={running ? 'running' : failed ? 'failed' : 'completed'}
      data-streaming={streaming ? 'true' : undefined}
    >
      <button
        type="button"
        data-disclosure-row-button=""
        aria-expanded={open}
        aria-label={path ? `Create ${displayPath}` : 'Create file'}
        onClick={() => {
          userToggled.current = true;
          setOpen((value) => !value);
        }}
        className={ROW_CLASS}
        {...(open ? { 'data-panel-open': '' } : {})}
      >
        <span aria-hidden="true" className="relative flex shrink-0 items-center justify-center size-3.5">
          <span
            data-disclosure-visual="default"
            className={`absolute inset-0 flex items-center justify-center ${failed ? 'text-danger' : 'text-muted'} group-hover:opacity-0 group-focus-visible:opacity-0 group-data-panel-open:opacity-0`}
          >
            {failed ? <ToolIcon size={12} /> : <CodeIcon size={12} />}
          </span>
          <span
            data-disclosure-visual="chevron"
            className="absolute inset-0 flex items-center justify-center text-muted opacity-0 transition-[rotate] duration-150 ease-out motion-reduce:transition-none group-hover:opacity-100 group-focus-visible:opacity-100 group-data-panel-open:opacity-100 group-data-panel-open:rotate-90"
          >
            <ChevronRightIcon size={12} />
          </span>
        </span>
        <span className="min-w-0 truncate" title={displayPath}>
          Create {name}
        </span>
        {hasContent && !failed && !running && lines > 0 ? (
          <span className="inline-flex items-center gap-1 whitespace-nowrap text-body-ui leading-body-ui shrink-0">
            <span className="text-success">+{lines}</span>
          </span>
        ) : null}
        {running ? <span className="shrink-0 text-disabled">…</span> : null}
      </button>
      {open ? (
        <div className="grid transition-[grid-template-rows] ease-[cubic-bezier(0.32,0.72,0,1)] duration-200" style={{ gridTemplateRows: '1fr' }}>
          <div className="min-h-0 overflow-hidden -mx-1 -mb-1 px-1 pb-1 pt-1">
            {error ? (
              <div className="rounded-medium px-3 py-2">
                <div
                  data-testid="tool-call-error"
                  className="whitespace-pre-wrap break-all text-body-ui leading-body-ui text-danger"
                  data-selectable="true"
                >
                  {error}
                </div>
              </div>
            ) : null}
            {hasContent && !failed ? (
              <div className="mb-2 w-full overflow-hidden rounded-medium border border-muted bg-default">
                <div className="px-3 py-1.5 border-b border-muted">
                  <div className="flex items-center justify-between gap-3">
                    <div className="min-w-0 flex-1 flex items-center">
                      <span className="flex min-w-0 max-w-full items-center gap-1.5 text-muted">
                        <span aria-hidden="true" className="inline-flex shrink-0">
                          <FileIcon size={12} />
                        </span>
                        <span className="block min-w-0 truncate" title={displayPath}>
                          {name}
                        </span>
                      </span>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      {!running && rows.length > 0 ? (
                        <span className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap text-body-ui leading-body-ui">
                          <span className="text-success">+{rows.length}</span>
                        </span>
                      ) : null}
                      <button
                        type="button"
                        data-testid="write-copy-button"
                        aria-label={copied ? 'Copied' : 'Copy file contents'}
                        title={copied ? 'Copied' : 'Copy file contents'}
                        onClick={() => void copy(content)}
                        className="inline-flex size-5 shrink-0 items-center justify-center rounded-small text-muted transition-colors hover:bg-control-transparent-hover hover:text-default focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-focus-default disabled:pointer-events-none disabled:opacity-50"
                      >
                        {copied ? <CheckIcon size={12} /> : <CopyIcon size={12} className="shrink-0" />}
                      </button>
                    </div>
                  </div>
                </div>
                <div className="relative w-full" data-testid="tool-call-output">
                  <div className="min-w-0" data-selectable="true">
                    <div className="flex h-full flex-col bg-default">
                      <div
                        ref={scrollRef}
                        className="isolate overflow-x-hidden overflow-y-auto"
                        style={truncated ? { maxHeight: MAX_VISIBLE_DIFF_LINES * 20 } : undefined}
                      >
                        <DiffLines rows={visibleRows} />
                      </div>
                      {truncated ? (
                        <button type="button" onClick={() => setShowAll(true)} className={SHOW_FULL_DIFF_CLASS}>
                          Show full diff
                        </button>
                      ) : null}
                    </div>
                  </div>
                </div>
                <ToolMetaFooter message={message} lines={rows.length} outputText={content} />
              </div>
            ) : null}
          </div>
        </div>
      ) : null}
    </div>
  );
}

export default WriteFileTool;
