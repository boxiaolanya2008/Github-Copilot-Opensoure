import { useEffect, useState } from 'react';
import { ChevronRightIcon, CopyIcon, CreateFileIcon, FileIcon, ToolIcon } from './icons';
import { formatFullTimestamp } from './format';
import { useClipboard } from './useClipboard';
import type { ToolCardProps } from './types';

export const EDIT_FILE_TOOLS = new Set([
  'edit',
  'edit_file',
  'editfile',
  'str_replace_editor',
  'str_replace',
  'replace',
  'replace_in_file',
  'apply_patch',
  'patch',
]);

const ROW_CLASS =
  'group flex w-full cursor-pointer items-center gap-2 rounded-small text-left text-body-ui leading-body-ui text-muted hover:text-default focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-focus-default';
const ROW_LINE_CLASS = 'flex h-full min-w-0 w-full items-center font-mono text-[12px] leading-[20px]';
const ROW_STYLE = { height: 20, contentVisibility: 'auto', containIntrinsicSize: 'auto 20px' } as const;
const MAX_DIFF_LINES = 600;
const MAX_VISIBLE_ROWS = 200;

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
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? (parsed as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

function hasFileKeys(record: Record<string, unknown>): boolean {
  return ['file_path', 'filePath', 'path', 'file', 'filename', 'old_string', 'new_string', 'patch'].some((key) => key in record);
}

function unwrapRecord(record: Record<string, unknown>): Record<string, unknown> {
  if (hasFileKeys(record)) return record;
  for (const key of ['arguments', 'args', 'input']) {
    const nested = record[key];
    const unwrapped = typeof nested === 'string' ? parseJsonRecord(nested) : parseRecord(nested);
    if (unwrapped) return unwrapped;
  }
  return record;
}

function parseRecord(value: unknown): Record<string, unknown> | null {
  if (value && typeof value === 'object' && !Array.isArray(value)) return unwrapRecord(value as Record<string, unknown>);
  if (typeof value !== 'string') return null;
  const parsed = parseJsonRecord(value);
  return parsed ? unwrapRecord(parsed) : null;
}

function parseArguments(message: ToolCardProps['message']): { args: Record<string, unknown> | null; raw: unknown } {
  const args = parseRecord(message.arguments) ?? parseRecord(message.content);
  const raw = message.arguments !== undefined ? message.arguments : message.content;
  return { args, raw };
}

function readString(args: Record<string, unknown> | null, keys: string[]): string {
  if (!args) return '';
  for (const key of keys) {
    const value = args[key];
    if (typeof value === 'string') return value;
  }
  return '';
}

function baseName(path: string): string {
  const normalized = path.replace(/\\/g, '/');
  const index = normalized.lastIndexOf('/');
  return index === -1 ? normalized : normalized.slice(index + 1) || normalized;
}

function splitLines(text: string): string[] {
  if (text.length === 0) return [];
  const normalized = text.replace(/\r\n/g, '\n');
  const lines = normalized.split('\n');
  if (lines.length > 0 && lines[lines.length - 1] === '') lines.pop();
  return lines;
}

function rawInputText(raw: unknown): string {
  if (raw === undefined || raw === null) return '';
  if (typeof raw === 'string') return raw;
  try {
    return JSON.stringify(raw, null, 2);
  } catch {
    return '';
  }
}

interface DiffLine {
  type: 'same' | 'add' | 'remove';
  text: string;
}

interface DiffResult {
  lines: DiffLine[];
  insertions: number;
  deletions: number;
}

function computeDiff(oldText: string, newText: string): DiffResult {
  const a = splitLines(oldText).slice(0, MAX_DIFF_LINES);
  const b = splitLines(newText).slice(0, MAX_DIFF_LINES);
  if (a.length === 0) return { lines: b.map((text) => ({ type: 'add', text })), insertions: b.length, deletions: 0 };
  if (b.length === 0) return { lines: a.map((text) => ({ type: 'remove', text })), insertions: 0, deletions: a.length };
  const rows = a.length + 1;
  const cols = b.length + 1;
  const table = new Uint32Array(rows * cols);
  for (let i = a.length - 1; i >= 0; i -= 1) {
    for (let j = b.length - 1; j >= 0; j -= 1) {
      table[i * cols + j] =
        a[i] === b[j] ? table[(i + 1) * cols + j + 1] + 1 : Math.max(table[(i + 1) * cols + j], table[i * cols + j + 1]);
    }
  }
  const lines: DiffLine[] = [];
  let i = 0;
  let j = 0;
  let insertions = 0;
  let deletions = 0;
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) {
      lines.push({ type: 'same', text: a[i] });
      i += 1;
      j += 1;
    } else if (table[(i + 1) * cols + j] >= table[i * cols + j + 1]) {
      lines.push({ type: 'remove', text: a[i] });
      deletions += 1;
      i += 1;
    } else {
      lines.push({ type: 'add', text: b[j] });
      insertions += 1;
      j += 1;
    }
  }
  while (i < a.length) {
    lines.push({ type: 'remove', text: a[i] });
    deletions += 1;
    i += 1;
  }
  while (j < b.length) {
    lines.push({ type: 'add', text: b[j] });
    insertions += 1;
    j += 1;
  }
  return { lines, insertions, deletions };
}

interface PatchFile {
  kind: 'update' | 'add' | 'delete';
  path: string;
  insertions: number;
  deletions: number;
}

function patchText(args: Record<string, unknown> | null, rawArguments: unknown, content: string): string {
  if (args) {
    const input = readString(args, ['patch', 'input', 'diff']);
    if (input) return input;
  }
  if (typeof rawArguments === 'string' && rawArguments.includes('***')) return rawArguments;
  if (content.includes('*** Begin Patch') || content.includes('*** Update File:') || content.includes('*** Add File:')) return content;
  return '';
}

function parsePatch(patch: string): PatchFile[] {
  const files: PatchFile[] = [];
  let current: PatchFile | null = null;
  for (const line of patch.replace(/\r\n/g, '\n').split('\n')) {
    const header = /^\*\*\* (Update|Add|Delete) File: (.+)$/.exec(line.trim());
    if (header) {
      current = { kind: header[1].toLowerCase() as PatchFile['kind'], path: header[2].trim(), insertions: 0, deletions: 0 };
      files.push(current);
      continue;
    }
    if (!current) continue;
    if (line.startsWith('***')) continue;
    if (line.startsWith('+') && !line.startsWith('+++')) current.insertions += 1;
    else if (line.startsWith('-') && !line.startsWith('---')) current.deletions += 1;
  }
  return files;
}

function extractOutput(result: unknown, failed: boolean, message: ToolCardProps['message']): { output: string; error: string } {
  if (failed && typeof message.content === 'string' && message.content.trim().length > 0 && (result === undefined || result === null)) {
    return { output: '', error: message.content };
  }
  if (result === null || result === undefined) return { output: '', error: failed ? (message.error ?? 'No error details') : '' };
  if (typeof result === 'string') return failed ? { output: '', error: result } : { output: result, error: '' };
  if (typeof result === 'number' || typeof result === 'boolean') return { output: String(result), error: '' };
  if (typeof result === 'object' && !Array.isArray(result)) {
    const record = result as Record<string, unknown>;
    const error = typeof record.error === 'string' ? record.error : '';
    for (const key of ['output', 'content', 'text', 'message']) {
      if (typeof record[key] === 'string' && (record[key] as string).length > 0) {
        return { output: record[key] as string, error: failed ? error || (record[key] as string) : error };
      }
    }
    if (record.result !== undefined && record.result !== result) {
      const nested = extractOutput(record.result, failed, message);
      return { output: nested.output, error: error || nested.error };
    }
    if (error) return { output: '', error };
  }
  try {
    return { output: JSON.stringify(result, null, 2), error: '' };
  } catch {
    return { output: '', error: '' };
  }
}

function DiffLines({ lines }: { lines: DiffLine[] }) {
  return (
    <div className="isolate overflow-x-hidden overflow-y-auto">
      <div className="font-mono text-[12px]">
        {lines.map((line, index) => {
          const sign = line.type === 'add' ? '+' : line.type === 'remove' ? '-' : ' ';
          const lineClass = line.type === 'add' ? 'bg-diffBlob-addLine' : line.type === 'remove' ? 'bg-diffBlob-delLine' : 'bg-default';
          const signClass =
            line.type === 'add' ? 'text-diffBlob-addSign' : line.type === 'remove' ? 'text-diffBlob-delSign' : 'text-muted';
          const accentClass =
            line.type === 'add' ? 'bg-diffBlob-additionNum' : line.type === 'remove' ? 'bg-diffBlob-deletionNum' : '';
          return (
            <div key={index} className={`relative ${lineClass}`} style={ROW_STYLE}>
              {accentClass ? (
                <span aria-hidden="true" className={`pointer-events-none absolute inset-y-0 left-0 z-10 w-[3px] ${accentClass}`} />
              ) : null}
              <div className={ROW_LINE_CLASS}>
                <div className={`flex h-full w-4 shrink-0 items-center justify-center text-center select-none ${signClass}`}>
                  {sign}
                </div>
                <div className="h-full min-w-max flex-1 whitespace-pre text-default cursor-text leading-[20px]">
                  <span className="inline-block w-max shrink-0" data-selectable="true" data-select-all-text="true">
                    {line.text.length > 0 ? line.text : ' '}
                  </span>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function EditFileTool({ message, className }: ToolCardProps) {
  const { args, raw } = parseArguments(message);
  const toolKey = (message.toolName ?? '').trim().toLowerCase().replace(/-/g, '_');
  const status = message.status;
  const running = status === 'running' || status === 'streaming';
  const failed = status === 'failed' || status === 'error' || message.success === false || message.isError === true;
  const [open, setOpen] = useState(false);
  const [showAll, setShowAll] = useState(false);
  const { copy, copied } = useClipboard();

  useEffect(() => {
    if (failed) setOpen(true);
  }, [failed]);

  const isPatch = toolKey === 'apply_patch' || toolKey === 'patch';
  const patch = isPatch ? patchText(args, message.arguments, message.content) : '';
  const patchFiles = patch ? parsePatch(patch) : [];
  const path = readString(args, ['file_path', 'filePath', 'path', 'file', 'filename', 'target']) || (patchFiles.length === 1 ? patchFiles[0].path : '');
  const oldString = readString(args, ['old_string', 'old_str', 'oldString', 'oldText', 'old_content']);
  const newString = readString(args, ['new_string', 'new_str', 'newString', 'newText', 'new_content']);
  const hasStrings = oldString.length > 0 || newString.length > 0;
  const diff = computeDiff(oldString, newString);
  const patchInsertions = patchFiles.reduce((total, file) => total + file.insertions, 0);
  const patchDeletions = patchFiles.reduce((total, file) => total + file.deletions, 0);
  const insertions = isPatch && patchFiles.length > 0 ? patchInsertions : diff.insertions;
  const deletions = isPatch && patchFiles.length > 0 ? patchDeletions : diff.deletions;
  const { output, error } = extractOutput(message.result, failed, message);
  const inputText = rawInputText(raw);

  const title = (() => {
    if (isPatch) {
      if (patchFiles.length === 1) {
        const file = patchFiles[0];
        const verb = file.kind === 'add' ? 'Create' : file.kind === 'delete' ? 'Delete' : 'Edit';
        return { verb, name: baseName(file.path), path: file.path, kind: file.kind };
      }
      if (patchFiles.length > 1) return { verb: 'Edit', name: `${patchFiles.length} files`, path: '', kind: 'update' as const };
      if (path) return { verb: 'Edit', name: baseName(path), path, kind: 'update' as const };
      return { verb: 'Editing', name: 'file', path: '', kind: 'update' as const };
    }
    if (path) return { verb: 'Edit', name: baseName(path), path, kind: 'update' as const };
    return { verb: 'Editing', name: 'file', path: '', kind: 'update' as const };
  })();

  const announcement = title.verb === 'Create' ? 'file-create' : 'file-edit';
  const showDiff = (hasStrings || (isPatch && patch.length > 0)) && !failed;

  const patchLines: DiffLine[] = isPatch && patch
    ? patch.split(/\r?\n/).map((line) => ({
        type: line.startsWith('+') && !line.startsWith('+++') ? 'add' : line.startsWith('-') && !line.startsWith('---') ? 'remove' : 'same',
        text: line,
      }))
    : [];
  const allLines: DiffLine[] = isPatch && patch ? patchLines : diff.lines;
  const visibleLines = showAll ? allLines : allLines.slice(0, MAX_VISIBLE_ROWS);
  const truncated = visibleLines.length < allLines.length;
  const copyText = isPatch && patch ? patch : `${oldString}${newString}`;

  const meta: string[] = [];
  if (message.startedAt ?? message.createdAt) meta.push(`Started ${formatFullTimestamp(message.startedAt ?? message.createdAt)}`);
  if (message.durationMs !== undefined && Number.isFinite(message.durationMs) && message.durationMs > 0) {
    meta.push(`Duration ${Math.max(1, Math.round(message.durationMs / 1000))}s`);
  }
  if (output) meta.push(`Output ${output.length} chars`);

  return (
    <div
      className={className}
      data-testid="edit-tool-call"
      data-a11y-chat-announcement={announcement}
      data-status={running ? 'running' : failed ? 'failed' : 'completed'}
    >
      <button
        type="button"
        data-disclosure-row-button=""
        aria-expanded={open}
        aria-label={path ? `Edit ${path}` : 'Edit file'}
        onClick={() => setOpen((value) => !value)}
        className={ROW_CLASS}
        {...(open ? { 'data-panel-open': '' } : {})}
      >
        <span aria-hidden="true" className="relative flex shrink-0 items-center justify-center size-3.5">
          <span
            data-disclosure-visual="default"
            className={`absolute inset-0 flex items-center justify-center ${failed ? 'text-danger' : 'text-muted'} group-hover:opacity-0 group-focus-visible:opacity-0 group-data-panel-open:opacity-0`}
          >
            {failed ? <ToolIcon size={12} /> : title.verb === 'Create' ? <CreateFileIcon size={12} /> : <FileIcon size={12} />}
          </span>
          <span
            data-disclosure-visual="chevron"
            className="absolute inset-0 flex items-center justify-center text-muted opacity-0 transition-[rotate] duration-150 ease-out motion-reduce:transition-none group-hover:opacity-100 group-focus-visible:opacity-100 group-data-panel-open:opacity-100 group-data-panel-open:rotate-90"
          >
            <ChevronRightIcon size={12} />
          </span>
        </span>
        <span className="min-w-0 truncate" title={title.path || undefined}>
          {title.verb} {title.name}
        </span>
        {showDiff && (insertions > 0 || deletions > 0) ? (
          <span className="inline-flex items-center gap-1 whitespace-nowrap text-body-ui leading-body-ui shrink-0">
            {deletions > 0 ? <span className="text-danger">-{deletions}</span> : null}
            {insertions > 0 ? <span className="text-success">+{insertions}</span> : null}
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
            {showDiff ? (
              <div className="mb-2 w-full overflow-hidden rounded-medium border border-muted bg-default">
                <div className="px-3 py-1.5 border-b border-muted">
                  <div className="flex items-center justify-between gap-3">
                    <div className="min-w-0 flex-1 flex items-center">
                      <span className="flex min-w-0 max-w-full items-center gap-1.5 text-muted">
                        <span aria-hidden="true" className="inline-flex shrink-0">
                          <FileIcon size={12} />
                        </span>
                        <span className="block min-w-0 truncate" title={title.path || undefined}>
                          {title.name}
                        </span>
                      </span>
                    </div>
                    <div className="flex shrink-0 items-center gap-1">
                      <button
                        type="button"
                        aria-label={copied ? 'Copied' : 'Copy diff'}
                        title={copied ? 'Copied' : 'Copy'}
                        onClick={() => void copy(copyText)}
                        className="inline-flex items-center justify-center rounded-small p-1 text-muted hover:text-default focus-visible:outline-2 focus-visible:outline-focus-default"
                      >
                        <CopyIcon size={12} />
                      </button>
                    </div>
                  </div>
                </div>
                <div className="relative w-full" data-testid="tool-call-output">
                  <div className="min-w-0" data-selectable="true">
                    <div className="flex h-full flex-col bg-default">
                      <div className="isolate overflow-x-hidden overflow-y-auto max-h-80">
                        <DiffLines lines={visibleLines} />
                      </div>
                      {truncated ? (
                        <button
                          type="button"
                          onClick={() => setShowAll(true)}
                          className="w-full cursor-pointer border-muted border-t bg-[color-mix(in_srgb,var(--background-color-muted)_55%,var(--background-color-default))] px-3 py-2 text-center text-caption leading-caption text-muted hover:bg-muted hover:text-default focus-visible:bg-muted focus-visible:text-default focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-focus-default"
                        >
                          Show full diff
                        </button>
                      ) : null}
                    </div>
                  </div>
                </div>
              </div>
            ) : null}
            {!failed && !showDiff ? (
              <p className="px-3 py-2 text-body-ui leading-body-ui text-muted">{running ? 'Loading…' : 'No content'}</p>
            ) : null}
            {output && !failed ? (
              <div className="border-t border-muted px-3 py-2" data-testid="tool-call-result">
                <div className="mb-1 text-caption text-muted">Output</div>
                <pre className="select-text whitespace-pre-wrap break-all font-mono text-code-block leading-code-block text-muted" data-selectable="true">
                  {output}
                </pre>
              </div>
            ) : null}
            {inputText ? (
              <details className="border-t border-muted px-3 py-1.5 text-caption text-muted" data-testid="tool-call-input">
                <summary className="cursor-pointer select-none hover:text-default">Show input</summary>
                <pre
                  className="mt-1 max-h-60 overflow-auto select-text whitespace-pre-wrap break-all font-mono text-code-block leading-code-block"
                  data-selectable="true"
                >
                  {inputText}
                </pre>
              </details>
            ) : null}
            {meta.length > 0 ? (
              <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-0.5 border-t border-muted px-3 py-1.5 text-caption text-muted" data-testid="tool-call-meta">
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
            ) : null}
          </div>
        </div>
      ) : null}
    </div>
  );
}

export default EditFileTool;
