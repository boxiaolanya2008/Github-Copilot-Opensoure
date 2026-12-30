import { useEffect, useState } from 'react';
import { ChevronRightIcon, DeleteFileIcon, FileIcon, ToolIcon } from './icons';
import { formatFullTimestamp } from './format';
import type { ToolCardProps } from './types';

export const DELETE_FILE_TOOLS = new Set(['delete', 'delete_file', 'deletefile', 'remove', 'remove_file', 'removefile', 'rm', 'unlink']);

const ROW_CLASS =
  'group flex w-full cursor-pointer items-center gap-2 rounded-small text-left text-body-ui leading-body-ui text-muted hover:text-default focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-focus-default';
const ROW_LINE_CLASS = 'flex h-full min-w-0 w-full items-center font-mono text-[12px] leading-[20px]';
const ROW_STYLE = { height: 20, contentVisibility: 'auto', containIntrinsicSize: 'auto 20px' } as const;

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
  return ['file_path', 'filePath', 'path', 'file', 'filename', 'target'].some((key) => key in record);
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

function readPath(args: Record<string, unknown> | null): string {
  if (!args) return '';
  for (const key of ['file_path', 'filePath', 'path', 'file', 'filename', 'target', 'name']) {
    const value = args[key];
    if (typeof value === 'string' && value.trim().length > 0) return value.trim();
  }
  return '';
}

function readRemovedContent(args: Record<string, unknown> | null): string {
  if (!args) return '';
  for (const key of ['old_content', 'content', 'contents', 'text']) {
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

export function DeleteFileTool({ message, className }: ToolCardProps) {
  const { args, raw } = parseArguments(message);
  const path = readPath(args);
  const displayPath = path || 'unknown file';
  const name = path ? baseName(path) : 'unknown file';
  const status = message.status;
  const running = status === 'running' || status === 'streaming';
  const failed = status === 'failed' || status === 'error' || message.success === false || message.isError === true;
  const removed = readRemovedContent(args);
  const lines = splitLines(removed);
  const { output, error } = extractOutput(message.result, failed, message);
  const inputText = rawInputText(raw);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (failed) setOpen(true);
  }, [failed]);

  const meta: string[] = [];
  if (message.startedAt ?? message.createdAt) meta.push(`Started ${formatFullTimestamp(message.startedAt ?? message.createdAt)}`);
  if (message.durationMs !== undefined && Number.isFinite(message.durationMs) && message.durationMs > 0) {
    meta.push(`Duration ${Math.max(1, Math.round(message.durationMs / 1000))}s`);
  }
  if (output) meta.push(`Output ${output.length} chars`);

  return (
    <div
      className={className}
      data-testid="delete-tool-call"
      data-a11y-chat-announcement="file-delete"
      data-status={running ? 'running' : failed ? 'failed' : 'completed'}
    >
      <button
        type="button"
        data-disclosure-row-button=""
        aria-expanded={open}
        aria-label={path ? `Delete ${displayPath}` : 'Delete file'}
        onClick={() => setOpen((value) => !value)}
        className={ROW_CLASS}
        {...(open ? { 'data-panel-open': '' } : {})}
      >
        <span aria-hidden="true" className="relative flex shrink-0 items-center justify-center size-3.5">
          <span
            data-disclosure-visual="default"
            className={`absolute inset-0 flex items-center justify-center ${failed ? 'text-danger' : 'text-muted'} group-hover:opacity-0 group-focus-visible:opacity-0 group-data-panel-open:opacity-0`}
          >
            {failed ? <ToolIcon size={12} /> : <DeleteFileIcon size={12} />}
          </span>
          <span
            data-disclosure-visual="chevron"
            className="absolute inset-0 flex items-center justify-center text-muted opacity-0 transition-[rotate] duration-150 ease-out motion-reduce:transition-none group-hover:opacity-100 group-focus-visible:opacity-100 group-data-panel-open:opacity-100 group-data-panel-open:rotate-90"
          >
            <ChevronRightIcon size={12} />
          </span>
        </span>
        <span className="min-w-0 truncate" title={displayPath}>
          Delete {name}
        </span>
        {lines.length > 0 && !failed && !running ? (
          <span className="inline-flex items-center gap-1 whitespace-nowrap text-body-ui leading-body-ui shrink-0">
            <span className="text-danger">-{lines.length}</span>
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
            <div className="mb-2 w-full overflow-hidden rounded-medium border border-muted bg-default">
              <div className="px-3 py-1.5 border-b border-muted">
                <div className="flex items-center justify-between gap-3">
                  <div className="min-w-0 flex-1 flex items-center">
                    <span className="flex min-w-0 max-w-full items-center gap-1.5 text-muted">
                      <span aria-hidden="true" className="inline-flex shrink-0">
                        <FileIcon size={12} />
                      </span>
                      <span className="block min-w-0 truncate" title={displayPath}>
                        {running ? `Deleting ${displayPath}` : `Deleted ${displayPath}`}
                      </span>
                    </span>
                  </div>
                  {lines.length > 0 && !failed ? (
                    <div className="flex shrink-0 items-center gap-1">
                      <span className="inline-flex items-center gap-1 whitespace-nowrap text-body-ui leading-body-ui">
                        <span className="text-danger">-{lines.length}</span>
                      </span>
                    </div>
                  ) : null}
                </div>
              </div>
              {removed && !failed ? (
                <div className="relative w-full" data-testid="tool-call-output">
                  <div className="min-w-0" data-selectable="true">
                    <div className="flex h-full flex-col bg-default">
                      <div className="isolate overflow-x-hidden overflow-y-auto max-h-80">
                        <div className="font-mono text-[12px]">
                          {lines.map((line, index) => (
                            <div key={index} className="relative bg-diffBlob-delLine" style={ROW_STYLE}>
                              <span aria-hidden="true" className="pointer-events-none absolute inset-y-0 left-0 z-10 w-[3px] bg-diffBlob-deletionNum" />
                              <div className={ROW_LINE_CLASS}>
                                <div className="flex h-full w-4 shrink-0 items-center justify-center text-center select-none text-diffBlob-delSign">
                                  -
                                </div>
                                <div className="h-full min-w-max flex-1 whitespace-pre text-default cursor-text leading-[20px]">
                                  <span className="inline-block w-max shrink-0" data-selectable="true" data-select-all-text="true">
                                    {line.length > 0 ? line : ' '}
                                  </span>
                                </div>
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              ) : null}
              {!failed && !removed ? (
                <p className="px-3 py-2 text-body-ui leading-body-ui text-muted">{running ? 'Loading…' : 'Deleted file'}</p>
              ) : null}
            </div>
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

export default DeleteFileTool;
