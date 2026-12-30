import { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronRightIcon, DeleteFileIcon, FileIcon, ToolIcon } from './icons';
import type { ToolCardProps } from './types';
import {
  DiffLines,
  ToolMetaFooter,
  baseName,
  buildDeleteRows,
  extractToolError,
  isMessageStreaming,
  readArgumentPath,
  readArgumentString,
  readToolArguments,
} from './WriteFileTool';

export const DELETE_FILE_TOOLS = new Set(['delete', 'delete_file', 'deletefile', 'remove', 'remove_file', 'removefile', 'rm', 'unlink']);

const ROW_CLASS =
  'group flex w-full cursor-pointer items-center gap-2 rounded-small text-left text-body-ui leading-body-ui text-muted hover:text-default focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-focus-default';

function readRemovedContent(args: Record<string, unknown> | null): string {
  if (!args) return '';
  const text = readArgumentString(args, ['old_content', 'content', 'contents', 'text']);
  if (text) return text;
  for (const key of ['old_content', 'content', 'contents', 'text']) {
    const value = args[key];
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

export function DeleteFileTool({ message, className }: ToolCardProps) {
  const parsed = readToolArguments(message);
  const args = parsed.args;
  const path = readArgumentPath(args);
  const displayPath = path || 'unknown file';
  const name = path ? baseName(path) : 'unknown file';
  const status = message.status;
  const running = status === 'running' || status === 'streaming';
  const streaming = isMessageStreaming(message);
  const failed = status === 'failed' || status === 'error' || message.success === false || message.isError === true;
  const removed = readRemovedContent(args);
  const rows = useMemo(() => buildDeleteRows(removed, path), [removed, path]);
  const error = extractToolError(message.result, failed, message);
  const [open, setOpen] = useState(false);
  const userToggled = useRef(false);

  useEffect(() => {
    if (failed) setOpen(true);
  }, [failed]);

  useEffect(() => {
    if (streaming && removed.length > 0 && !userToggled.current) setOpen(true);
  }, [streaming, removed.length]);

  return (
    <div
      className={className}
      data-testid="delete-tool-call"
      data-a11y-chat-announcement="file-delete"
      data-status={running ? 'running' : failed ? 'failed' : 'completed'}
      data-streaming={streaming ? 'true' : undefined}
    >
      <button
        type="button"
        data-disclosure-row-button=""
        aria-expanded={open}
        aria-label={path ? `Delete ${displayPath}` : 'Delete file'}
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
        {rows.length > 0 && !failed && !running ? (
          <span className="inline-flex items-center gap-1 whitespace-nowrap text-body-ui leading-body-ui shrink-0">
            <span className="text-danger">-{rows.length}</span>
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
                  {rows.length > 0 && !failed && !running ? (
                    <div className="flex shrink-0 items-center gap-1">
                      <span className="inline-flex items-center gap-1 whitespace-nowrap text-body-ui leading-body-ui">
                        <span className="text-danger">-{rows.length}</span>
                      </span>
                    </div>
                  ) : null}
                </div>
              </div>
              {removed && !failed ? (
                <div className="relative w-full" data-testid="tool-call-output">
                  <div className="min-w-0" data-selectable="true">
                    <div className="flex h-full flex-col bg-default">
                      <div className="isolate overflow-x-hidden overflow-y-auto">
                        <DiffLines rows={rows} />
                      </div>
                    </div>
                  </div>
                </div>
              ) : null}
              {!failed && !removed ? (
                <p className="px-3 py-2 text-body-ui leading-body-ui text-muted">{running ? 'Loading…' : 'Deleted file'}</p>
              ) : null}
              <ToolMetaFooter message={message} lines={rows.length} outputText={removed} />
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}

export default DeleteFileTool;
