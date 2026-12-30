import { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronRightIcon, CreateFileIcon, FileIcon, ToolIcon } from './icons';
import type { ToolCardProps } from './types';
import {
  DIFF_ROW_HEIGHT,
  DiffLines,
  MAX_VISIBLE_DIFF_LINES,
  ToolMetaFooter,
  baseName,
  computeDiffRows,
  extractToolError,
  isMessageStreaming,
  readArgumentPath,
  readArgumentString,
  readToolArguments,
  type WriteDiffLine,
} from './WriteFileTool';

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
const SHOW_FULL_DIFF_CLASS =
  'w-full cursor-pointer border-muted border-t bg-[color-mix(in_srgb,var(--background-color-muted)_55%,var(--background-color-default))] px-3 py-2 text-center text-caption leading-caption text-muted hover:bg-muted hover:text-default focus-visible:bg-muted focus-visible:text-default focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-focus-default';

interface StreamingEditFields {
  streaming?: unknown;
  partialArguments?: unknown;
  argumentsDelta?: unknown;
}

interface PatchFile {
  kind: 'update' | 'add' | 'delete';
  path: string;
  insertions: number;
  deletions: number;
}

function readEditArguments(message: ToolCardProps['message']): ReturnType<typeof readToolArguments> {
  const fields = message as unknown as StreamingEditFields;
  if (fields.partialArguments !== undefined && fields.partialArguments !== null && fields.partialArguments !== '') {
    const parsed = readToolArguments(message);
    if (parsed.args) return parsed;
  }
  return readToolArguments(message);
}

function patchText(args: Record<string, unknown> | null, rawArguments: unknown, content: string): string {
  if (args) {
    const input = readArgumentString(args, ['patch', 'input', 'diff']);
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

function patchDiffLines(patch: string): WriteDiffLine[] {
  const rows: WriteDiffLine[] = [];
  let oldLine = 1;
  let newLine = 1;
  for (const rawLine of patch.replace(/\r\n/g, '\n').split('\n')) {
    if (rawLine.startsWith('***') || rawLine.startsWith('@@') || rawLine.startsWith('diff --git')) continue;
    if (rawLine.startsWith('+++') || rawLine.startsWith('---')) continue;
    if (rawLine.startsWith('+')) {
      rows.push({ type: 'add', text: rawLine.slice(1), newLineNumber: newLine });
      newLine += 1;
    } else if (rawLine.startsWith('-')) {
      rows.push({ type: 'del', text: rawLine.slice(1), oldLineNumber: oldLine });
      oldLine += 1;
    } else {
      rows.push({
        type: 'context',
        text: rawLine.startsWith(' ') ? rawLine.slice(1) : rawLine,
        oldLineNumber: oldLine,
        newLineNumber: newLine,
      });
      oldLine += 1;
      newLine += 1;
    }
  }
  return rows;
}

export function EditFileTool({ message, className }: ToolCardProps) {
  const parsed = readEditArguments(message);
  const args = parsed.args;
  const toolKey = (message.toolName ?? '').trim().toLowerCase().replace(/-/g, '_');
  const status = message.status;
  const running = status === 'running' || status === 'streaming';
  const streaming = isMessageStreaming(message);
  const failed = status === 'failed' || status === 'error' || message.success === false || message.isError === true;
  const [open, setOpen] = useState(false);
  const [showAll, setShowAll] = useState(false);
  const userToggled = useRef(false);
  const scrollRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (failed) setOpen(true);
  }, [failed]);

  const isPatch = toolKey === 'apply_patch' || toolKey === 'patch';
  const patch = isPatch ? patchText(args, message.arguments, message.content) : '';
  const patchFiles = useMemo(() => (patch ? parsePatch(patch) : []), [patch]);
  const patchLines = useMemo(() => (patch ? patchDiffLines(patch) : []), [patch]);
  const path =
    readArgumentPath(args) || (patchFiles.length === 1 ? patchFiles[0].path : '');
  const oldString = readArgumentString(args, ['old_string', 'old_str', 'oldString', 'oldText', 'old_content']);
  const newString = readArgumentString(args, ['new_string', 'new_str', 'newString', 'newText', 'new_content']);
  const hasStrings = oldString.length > 0 || newString.length > 0;
  const computed = useMemo(
    () => (isPatch ? { rows: [] as WriteDiffLine[], stats: { insertions: 0, deletions: 0 } } : computeDiffRows(oldString, newString, path)),
    [isPatch, oldString, newString, path],
  );
  const patchInsertions = patchFiles.reduce((total, file) => total + file.insertions, 0);
  const patchDeletions = patchFiles.reduce((total, file) => total + file.deletions, 0);
  const insertions = isPatch && patchFiles.length > 0 ? patchInsertions : computed.stats.insertions;
  const deletions = isPatch && patchFiles.length > 0 ? patchDeletions : computed.stats.deletions;
  const error = extractToolError(message.result, failed, message);
  const allLines: WriteDiffLine[] = isPatch ? patchLines : computed.rows;
  const hasContent = isPatch ? patch.length > 0 : hasStrings;
  const showDiff = hasContent && !failed;

  useEffect(() => {
    if (streaming && hasContent && !userToggled.current) setOpen(true);
  }, [streaming, hasContent]);

  useEffect(() => {
    if (!open || !streaming) return;
    const element = scrollRef.current;
    if (element) element.scrollTop = element.scrollHeight;
  }, [open, streaming, allLines.length]);

  const visibleLines = showAll ? allLines : allLines.slice(0, MAX_VISIBLE_DIFF_LINES);
  const truncated = visibleLines.length < allLines.length;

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
  const outputText = isPatch ? patch : `${oldString}\n${newString}`;

  return (
    <div
      className={className}
      data-testid="edit-tool-call"
      data-a11y-chat-announcement={announcement}
      data-status={running ? 'running' : failed ? 'failed' : 'completed'}
      data-streaming={streaming ? 'true' : undefined}
    >
      <button
        type="button"
        data-disclosure-row-button=""
        aria-expanded={open}
        aria-label={path ? `Edit ${path}` : 'Edit file'}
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
        {hasContent && !failed && !running && (insertions > 0 || deletions > 0) ? (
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
                      <span className="flex min-w-0 max-w-full items-center gap-1.5 text-muted text-body-ui leading-body-ui">
                        <span aria-hidden="true" className="inline-flex shrink-0">
                          <FileIcon size={12} />
                        </span>
                        <span className="block min-w-0 truncate" title={title.path || undefined}>
                          {title.name}
                        </span>
                      </span>
                    </div>
                    {!running && (insertions > 0 || deletions > 0) ? (
                      <span className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap text-body-ui leading-body-ui">
                        {deletions > 0 ? <span className="text-danger">-{deletions}</span> : null}
                        {insertions > 0 ? <span className="text-success">+{insertions}</span> : null}
                      </span>
                    ) : null}
                  </div>
                </div>
                <div className="relative w-full" data-testid="tool-call-output">
                  <div className="min-w-0" data-selectable="true">
                    <div className="flex h-full flex-col bg-default">
                      <div
                        ref={scrollRef}
                        className="isolate overflow-x-hidden overflow-y-auto"
                        style={truncated ? { maxHeight: MAX_VISIBLE_DIFF_LINES * DIFF_ROW_HEIGHT } : undefined}
                      >
                        <DiffLines rows={visibleLines} />
                      </div>
                      {truncated ? (
                        <button type="button" onClick={() => setShowAll(true)} className={SHOW_FULL_DIFF_CLASS}>
                          Show full diff
                        </button>
                      ) : null}
                    </div>
                  </div>
                </div>
                <ToolMetaFooter message={message} lines={allLines.length} outputText={outputText} />
              </div>
            ) : null}
          </div>
        </div>
      ) : null}
    </div>
  );
}

export default EditFileTool;
