import { useEffect, useState } from 'react';
import { ChevronRightIcon, FileIcon, ToolIcon } from './icons';
import { formatFullTimestamp } from './format';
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

const TRIGGER_CLASS =
  'flex w-full cursor-pointer items-center gap-2 text-left text-body-ui leading-body-ui text-muted hover:text-default focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-focus-default';

function parseRecord(value: unknown): Record<string, unknown> | null {
  if (value && typeof value === 'object' && !Array.isArray(value)) return value as Record<string, unknown>;
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  if (!trimmed.startsWith('{')) return null;
  try {
    const parsed: unknown = JSON.parse(trimmed);
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? (parsed as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

function parseArguments(message: ToolCardProps['message']): Record<string, unknown> | null {
  return parseRecord(message.arguments) ?? (message.arguments === undefined ? parseRecord(message.content) : null);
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

interface DiffLine {
  type: 'same' | 'add' | 'remove';
  text: string;
}

interface DiffResult {
  lines: DiffLine[];
  insertions: number;
  deletions: number;
}

const MAX_DIFF_LINES = 600;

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
  if (result === null || result === undefined) return { output: '', error: failed ? 'No error details' : '' };
  if (typeof result === 'string') return failed ? { output: '', error: result } : { output: result, error: '' };
  if (typeof result === 'number' || typeof result === 'boolean') return { output: String(result), error: '' };
  if (typeof result === 'object' && !Array.isArray(result)) {
    const record = result as Record<string, unknown>;
    const error = typeof record.error === 'string' ? record.error : '';
    for (const key of ['output', 'content', 'text']) {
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

export function EditFileTool({ message, className }: ToolCardProps) {
  const args = parseArguments(message);
  const toolKey = (message.toolName ?? '').trim().toLowerCase().replace(/-/g, '_');
  const status = message.status;
  const running = status === 'running' || status === 'streaming';
  const failed = status === 'failed' || status === 'error' || message.success === false;
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (failed) setOpen(true);
  }, [failed]);

  const isPatch = toolKey === 'apply_patch' || toolKey === 'patch';
  const patch = isPatch ? patchText(args, message.arguments, message.content) : '';
  const patchFiles = patch ? parsePatch(patch) : [];
  const path = readString(args, ['file_path', 'filePath', 'path', 'file', 'filename']) || (patchFiles.length === 1 ? patchFiles[0].path : '');
  const oldString = readString(args, ['old_string', 'old_str', 'oldString', 'oldText']);
  const newString = readString(args, ['new_string', 'new_str', 'newString', 'newText']);
  const hasStrings = oldString.length > 0 || newString.length > 0;
  const diff = computeDiff(oldString, newString);
  const patchInsertions = patchFiles.reduce((total, file) => total + file.insertions, 0);
  const patchDeletions = patchFiles.reduce((total, file) => total + file.deletions, 0);
  const insertions = isPatch && patchFiles.length > 0 ? patchInsertions : diff.insertions;
  const deletions = isPatch && patchFiles.length > 0 ? patchDeletions : diff.deletions;
  const { output, error } = extractOutput(message.result, failed, message);

  const title = (() => {
    if (isPatch) {
      if (patchFiles.length === 1) {
        const file = patchFiles[0];
        const verb = file.kind === 'add' ? 'Create' : file.kind === 'delete' ? 'Delete' : 'Edit';
        return { verb, name: baseName(file.path), path: file.path };
      }
      if (patchFiles.length > 1) return { verb: 'Edit', name: `${patchFiles.length} files`, path: '' };
      if (path) return { verb: 'Edit', name: baseName(path), path };
      return { verb: 'Editing', name: 'file', path: '' };
    }
    if (path) return { verb: 'Edit', name: baseName(path), path };
    return { verb: 'Editing', name: 'file', path: '' };
  })();

  const showDiff = (hasStrings || (isPatch && patch.length > 0)) && !failed;
  const meta: string[] = [];
  if (message.startedAt ?? message.createdAt) meta.push(`Started ${formatFullTimestamp(message.startedAt ?? message.createdAt)}`);
  if (message.durationMs !== undefined && Number.isFinite(message.durationMs) && message.durationMs > 0) {
    meta.push(`Duration ${Math.max(1, Math.round(message.durationMs / 1000))}s`);
  }
  if (output) meta.push(`Output ${output.length} chars`);

  return (
    <div className={className} data-testid="edit-tool-call" data-a11y-chat-announcement="file-edit" data-status={running ? 'running' : failed ? 'failed' : 'completed'}>
      <button
        type="button"
        data-disclosure-row-button=""
        aria-expanded={open}
        aria-label={path ? `Edit ${path}` : 'Edit file'}
        onClick={() => setOpen((value) => !value)}
        className={TRIGGER_CLASS}
      >
        <span className={`shrink-0 ${failed ? 'text-danger' : 'text-muted'}`}>
          {failed ? <ToolIcon size={12} /> : <FileIcon size={12} />}
        </span>
        <span className="min-w-0 truncate" title={title.path || undefined}>
          {title.verb} {title.name}
        </span>
        {showDiff && deletions > 0 ? (
          <span className="shrink-0 font-mono text-caption tabular-nums text-danger">-{deletions}</span>
        ) : null}
        {showDiff && insertions > 0 ? (
          <span className="shrink-0 font-mono text-caption tabular-nums text-success">+{insertions}</span>
        ) : null}
        {running ? <span className="shrink-0 text-disabled">…</span> : null}
        <ChevronRightIcon size={12} className={`ml-auto shrink-0 transition-transform ${open ? 'rotate-90' : ''}`} />
      </button>
      {open ? (
        <div className="mt-1 w-full overflow-hidden rounded-medium border border-muted bg-default">
          <div className="flex items-center justify-between gap-2 border-b border-muted px-3 py-1.5 text-body-small text-muted">
            <span className="min-w-0 truncate font-mono" title={title.path || undefined}>
              {title.path || message.toolName || 'Edit file'}
            </span>
            {showDiff ? (
              <span className="shrink-0 tabular-nums">
                <span className="text-success">+{insertions}</span> <span className="text-danger">-{deletions}</span>
              </span>
            ) : null}
          </div>
          {error ? (
            <pre
              data-testid="tool-call-error"
              className="select-text whitespace-pre-wrap break-all px-3 py-2 font-mono text-code-block leading-code-block text-danger"
              data-selectable="true"
            >
              {error}
            </pre>
          ) : null}
          {isPatch && patch && !failed ? (
            <div className="max-h-80 overflow-auto py-1" data-testid="tool-call-arguments" data-selectable="true">
              {patch.split(/\r?\n/).map((line, index) => {
                const tone = line.startsWith('+') && !line.startsWith('+++')
                  ? 'text-success'
                  : line.startsWith('-') && !line.startsWith('---')
                    ? 'text-danger'
                    : 'text-muted';
                return (
                  <pre key={index} className={`whitespace-pre-wrap break-all px-3 font-mono text-code-block leading-code-block ${tone}`}>
                    {line || ' '}
                  </pre>
                );
              })}
            </div>
          ) : null}
          {!isPatch && showDiff ? (
            <div className="max-h-80 overflow-auto py-1" data-testid="tool-call-arguments" data-selectable="true">
              {diff.lines.map((line, index) => (
                <pre
                  key={index}
                  className={`flex min-w-0 whitespace-pre-wrap break-all px-3 font-mono text-code-block leading-code-block ${
                    line.type === 'add' ? 'text-success' : line.type === 'remove' ? 'text-danger' : 'text-muted'
                  }`}
                >
                  <span className="shrink-0 select-none pr-2">
                    {line.type === 'add' ? '+' : line.type === 'remove' ? '-' : ' '}
                  </span>
                  <span className="min-w-0">{line.text || ' '}</span>
                </pre>
              ))}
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
      ) : null}
    </div>
  );
}

export default EditFileTool;
