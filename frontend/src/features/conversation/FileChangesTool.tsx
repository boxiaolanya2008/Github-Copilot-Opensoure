import { useEffect, useState } from 'react';
import { DiffStat } from '../diff';
import { ChevronRightIcon, FileIcon, ToolIcon } from './icons';
import {
  DiffHunkBlocks,
  filesFromApplyPatchText,
  filesFromUnifiedDiff,
  looksLikePatch,
  normalizeToolName,
  parseToolArguments,
  readToolResult,
  type DiffFileModel,
  type DiffFileStatus,
  type DiffFileVerb,
  type DiffHunkBlock,
} from './DiffToolCard';
import type { ToolCardProps } from './types';

const TRIGGER_CLASS =
  'flex w-full cursor-pointer items-center gap-2 text-left text-body-ui leading-body-ui text-muted hover:text-default focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-focus-default';

const FLOW_ROW_CLASS =
  'flex w-full min-w-0 cursor-pointer items-center gap-2 rounded-small py-1 text-left text-body-ui leading-body-ui text-default hover:text-default focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-focus-default';

const STATUS_BADGE: Record<DiffFileStatus, string> = {
  added: 'A',
  deleted: 'D',
  modified: 'M',
  renamed: 'R',
};

const STATUS_LABEL: Record<DiffFileStatus, string> = {
  added: 'Added',
  deleted: 'Deleted',
  modified: 'Modified',
  renamed: 'Renamed',
};

const STATUS_TONE: Record<DiffFileStatus, string> = {
  added: 'text-success',
  deleted: 'text-danger',
  modified: 'text-attention-emphasis',
  renamed: 'text-muted',
};

const VERB_BY_STATUS: Record<DiffFileStatus, DiffFileVerb> = {
  added: 'Create',
  deleted: 'Delete',
  modified: 'Edit',
  renamed: 'Move',
};

interface ParsedChanges {
  files: DiffFileModel[];
  commits: number | null;
  filesTotal: number | null;
}

interface FileChangeEntry extends DiffFileModel {
  oldPath?: string;
}

function readString(record: Record<string, unknown>, keys: string[]): string {
  for (const key of keys) {
    const value = record[key];
    if (typeof value === 'string' && value.trim().length > 0) return value.trim();
  }
  return '';
}

function toCount(value: unknown): number {
  if (typeof value === 'number' && Number.isFinite(value) && value >= 0) return Math.floor(value);
  if (typeof value === 'string') {
    const parsed = Number.parseInt(value, 10);
    if (Number.isFinite(parsed) && parsed >= 0) return parsed;
  }
  return 0;
}

function normalizeStatus(value: unknown): DiffFileStatus {
  if (typeof value === 'string') {
    const normalized = value.trim().toLowerCase();
    if (['a', 'add', 'added', 'create', 'created', 'new', 'untracked', '??'].includes(normalized)) return 'added';
    if (['d', 'delete', 'deleted', 'remove', 'removed'].includes(normalized)) return 'deleted';
    if (['r', 'rename', 'renamed', 'move', 'moved'].includes(normalized)) return 'renamed';
  }
  return 'modified';
}

function makeModel(
  path: string,
  status: DiffFileStatus,
  additions: number,
  deletions: number,
  hunks: DiffHunkBlock[] = [],
  oldPath?: string,
  tooLarge?: boolean,
): FileChangeEntry {
  return {
    path,
    oldPath,
    status,
    verb: VERB_BY_STATUS[status],
    additions,
    deletions,
    hunks,
    tooLarge,
  };
}

function entryToModel(entry: Record<string, unknown>): FileChangeEntry | null {
  const path = readString(entry, ['path', 'file_path', 'filePath', 'file', 'filename', 'name']);
  if (!path) return null;
  const status = normalizeStatus(entry.status ?? entry.state ?? entry.change ?? entry.kind ?? entry.type);
  const oldPathRaw = readString(entry, ['oldPath', 'old_path', 'previousPath', 'from']);
  const oldPath = status === 'renamed' && oldPathRaw && oldPathRaw !== path ? oldPathRaw : undefined;
  let additions = toCount(entry.additions ?? entry.insertions ?? entry.added ?? entry.plus);
  let deletions = toCount(entry.deletions ?? entry.removed ?? entry.minus);
  let hunks: DiffHunkBlock[] = [];
  let tooLarge: boolean | undefined;
  const diffText = readStringForDiff(entry);
  if (diffText) {
    const parsed = filesFromUnifiedDiff(diffText, path)[0];
    if (parsed) {
      hunks = parsed.hunks;
      tooLarge = parsed.tooLarge;
      if (additions === 0 && deletions === 0) {
        additions = parsed.additions;
        deletions = parsed.deletions;
      }
    }
  }
  return makeModel(path, status, additions, deletions, hunks, oldPath, tooLarge);
}

function readStringForDiff(entry: Record<string, unknown>): string {
  for (const key of ['diff', 'patch', 'unified_diff', 'diffText']) {
    const value = entry[key];
    if (typeof value === 'string' && value.trim().length > 0) return value;
  }
  return '';
}

function modelsFromJson(value: unknown): FileChangeEntry[] | null {
  if (Array.isArray(value)) {
    const models: FileChangeEntry[] = [];
    for (const item of value) {
      if (typeof item === 'string' && item.trim().length > 0) {
        models.push(makeModel(item.trim(), 'modified', 0, 0));
      } else if (item && typeof item === 'object' && !Array.isArray(item)) {
        const model = entryToModel(item as Record<string, unknown>);
        if (model) models.push(model);
      }
    }
    return models;
  }
  if (value && typeof value === 'object') {
    const record = value as Record<string, unknown>;
    for (const key of ['files', 'changed_files', 'changedFiles', 'changes', 'entries', 'items']) {
      const list = record[key];
      if (Array.isArray(list)) return modelsFromJson(list);
    }
  }
  return null;
}

function parseDiffStatLine(line: string): FileChangeEntry | null {
  const match = /^\s*(.+?)\s*\|\s*(\d+)\s*([+-]*)\s*$/.exec(line);
  if (!match) return null;
  const path = match[1]!.trim();
  if (!path) return null;
  const signs = match[3] ?? '';
  const additions = (signs.match(/\+/g) ?? []).length;
  const deletions = (signs.match(/-/g) ?? []).length;
  return makeModel(path, 'modified', additions, deletions);
}

function parsePorcelainStatus(text: string): FileChangeEntry[] {
  const files: FileChangeEntry[] = [];
  for (const line of text.replace(/\r\n?/g, '\n').split('\n')) {
    if (!line || line.startsWith('#') || line.startsWith('##')) continue;
    if (line.length < 4 || line[2] !== ' ') continue;
    const code = line.slice(0, 2);
    let rest = line.slice(3).trim();
    if (!rest) continue;
    let status: DiffFileStatus = 'modified';
    if (code === '??' || code.includes('A')) status = 'added';
    else if (code.includes('D')) status = 'deleted';
    else if (code.includes('R') || code.includes('C')) status = 'renamed';
    let oldPath: string | undefined;
    const arrow = rest.indexOf(' -> ');
    if (arrow > 0) {
      oldPath = rest.slice(0, arrow).trim();
      rest = rest.slice(arrow + 4).trim();
      if (status === 'modified') status = 'renamed';
    }
    files.push(makeModel(rest, status, 0, 0, [], oldPath));
  }
  return files;
}

function countCommits(text: string): number | null {
  const lines = text.split(/\r?\n/);
  const start = lines.findIndex((line) => line.trim().toLowerCase().startsWith('commit_log:'));
  if (start === -1) return null;
  let count = 0;
  for (let i = start + 1; i < lines.length; i += 1) {
    const line = (lines[i] ?? '').trim();
    if (line.toLowerCase().startsWith('diff_stat:')) break;
    if (line.startsWith('(unavailable from cloud RPC')) return null;
    if (line !== '(no commits in range)' && line.length > 0) count += 1;
  }
  return count;
}

function modelsFromText(text: string): ParsedChanges {
  const trimmed = text.trim();
  if (!trimmed) return { files: [], commits: null, filesTotal: null };

  if (looksLikePatch(trimmed)) {
    const applied = filesFromApplyPatchText(trimmed);
    if (applied.length > 0) return { files: applied, commits: null, filesTotal: null };
    const unified = filesFromUnifiedDiff(trimmed, 'unknown file');
    if (unified.length > 0) return { files: unified, commits: null, filesTotal: null };
  }

  if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
    try {
      const models = modelsFromJson(JSON.parse(trimmed));
      if (models && models.length > 0) return { files: models, commits: null, filesTotal: null };
    } catch {
      // Not JSON; fall through to the text formats below.
    }
  }

  const totalMatch = /changed_files_total:\s*(\d+)/i.exec(trimmed);
  const filesTotal = totalMatch ? Number.parseInt(totalMatch[1]!, 10) : null;
  const commits = countCommits(trimmed);
  const isOverview = filesTotal !== null || commits !== null || /diff_stat:/i.test(trimmed);

  const statFiles: FileChangeEntry[] = [];
  for (const line of trimmed.split(/\r?\n/)) {
    const model = parseDiffStatLine(line);
    if (model) statFiles.push(model);
  }

  if (isOverview) {
    return { files: statFiles, commits, filesTotal: filesTotal ?? (statFiles.length > 0 ? statFiles.length : null) };
  }

  const porcelain = parsePorcelainStatus(trimmed);
  if (porcelain.length > 0) return { files: porcelain, commits: null, filesTotal: porcelain.length };

  if (statFiles.length > 0) return { files: statFiles, commits: null, filesTotal: statFiles.length };

  return { files: [], commits: null, filesTotal: null };
}

function modelsFromArguments(args: Record<string, unknown> | null, rawArguments: unknown): FileChangeEntry[] {
  if (args) {
    for (const key of ['patch', 'input', 'diff', 'unified_diff']) {
      const value = args[key];
      if (typeof value === 'string' && value.trim().length > 0) {
        const applied = filesFromApplyPatchText(value);
        if (applied.length > 0) return applied;
        const unified = filesFromUnifiedDiff(value, readString(args, ['file_path', 'path', 'file']) || 'unknown file');
        if (unified.length > 0) return unified;
      }
    }
    const listed = modelsFromJson(args);
    if (listed && listed.length > 0) return listed;
    for (const key of ['files', 'paths', 'changed_files']) {
      const list = args[key];
      if (Array.isArray(list)) {
        const models = modelsFromJson(list);
        if (models && models.length > 0) return models;
      }
    }
    const path = readString(args, ['file_path', 'filePath', 'path', 'file', 'filename']);
    if (path) {
      const status = normalizeStatus(args.status ?? args.change ?? args.kind);
      return [makeModel(path, status, toCount(args.additions ?? args.insertions), toCount(args.deletions), [], undefined)];
    }
  }
  if (typeof rawArguments === 'string' && looksLikePatch(rawArguments)) {
    const applied = filesFromApplyPatchText(rawArguments);
    if (applied.length > 0) return applied;
    return filesFromUnifiedDiff(rawArguments, 'unknown file');
  }
  return [];
}

function openConversationFile(path: string, messageId: string) {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent('conversation:file-open', { detail: { path, messageId } }));
}

function FileChangeRow({ file, messageId }: { file: FileChangeEntry; messageId: string }) {
  const [open, setOpen] = useState(false);
  const title = file.oldPath ? `${file.oldPath} → ${file.path}` : file.path;
  const hasDiff = file.hunks.length > 0 || Boolean(file.tooLarge);
  const summary =
    file.additions > 0 || file.deletions > 0 ? `+${file.additions} -${file.deletions}` : 'No diff';

  return (
    <div
      className="min-w-0"
      data-testid="file-changes-file"
      data-file-path={file.path}
      data-status={file.status}
    >
      <div className="group flex min-w-0 items-center gap-1 px-3">
        <button
          type="button"
          data-disclosure-row-button=""
          aria-expanded={open}
          onClick={() => setOpen((value) => !value)}
          className={`${FLOW_ROW_CLASS} flex-1`}
        >
          <span
            data-testid="file-changes-status"
            aria-label={STATUS_LABEL[file.status]}
            title={STATUS_LABEL[file.status]}
            className={`inline-flex size-4 shrink-0 items-center justify-center rounded-small bg-muted font-mono text-[10px] font-semibold leading-none ${STATUS_TONE[file.status]}`}
          >
            {STATUS_BADGE[file.status]}
          </span>
          <span className="min-w-0 flex-1 truncate font-mono text-code-inline text-default" title={title}>
            {file.oldPath ? (
              <>
                <span className="text-muted">{file.oldPath}</span>
                <span className="text-muted"> → </span>
                {file.path}
              </>
            ) : (
              file.path
            )}
          </span>
          <DiffStat insertions={file.additions} deletions={file.deletions} size="small" />
          <ChevronRightIcon
            size={12}
            className={`ml-auto shrink-0 transition-transform ${open ? 'rotate-90' : ''}`}
          />
        </button>
        <button
          type="button"
          data-testid="file-changes-open-file"
          aria-label={`Open file ${file.path}`}
          onClick={() => openConversationFile(file.path, messageId)}
          className="shrink-0 rounded-small px-1 py-0.5 text-caption text-muted opacity-0 hover:bg-button-invisible-hover hover:text-default focus-visible:opacity-100 group-hover:opacity-100 group-focus-within:opacity-100"
        >
          Open file
        </button>
      </div>
      {open ? (
        <div className="border-t border-muted" data-testid="file-changes-diff">
          {hasDiff ? (
            <DiffHunkBlocks hunks={file.hunks} filePath={file.path} emptyMessage="No diff" />
          ) : (
            <p
              className="px-3 py-2 font-mono text-code-inline text-muted"
              data-testid="file-changes-summary"
            >
              {summary}
            </p>
          )}
        </div>
      ) : null}
    </div>
  );
}

export function FileChangesTool({ message, className }: ToolCardProps) {
  const [open, setOpen] = useState(false);
  const toolKey = normalizeToolName(message.toolName ?? '');
  const running = message.status === 'running' || message.status === 'streaming';
  const failed = message.status === 'failed' || message.status === 'error' || message.success === false;

  const args = parseToolArguments(message.content, message.arguments);
  const result = readToolResult(message.result);

  useEffect(() => {
    if (failed) setOpen(true);
  }, [failed]);

  let files: FileChangeEntry[] = [];
  let commits: number | null = null;
  let filesTotal: number | null = null;

  if (result.value) {
    const models = modelsFromJson(result.value);
    if (models && models.length > 0) files = models;
  }
  if (files.length === 0 && result.text) {
    const parsed = modelsFromText(result.text);
    files = parsed.files;
    commits = parsed.commits;
    filesTotal = parsed.filesTotal;
  }
  if (files.length === 0) {
    files = modelsFromArguments(args, message.arguments);
  }

  let totalAdditions = 0;
  let totalDeletions = 0;
  for (const file of files) {
    totalAdditions += file.additions;
    totalDeletions += file.deletions;
  }

  const fileCount = filesTotal ?? files.length;
  const summaryParts: string[] = [];
  if (commits !== null && commits > 0) summaryParts.push(`${commits} ${commits === 1 ? 'commit' : 'commits'}`);
  if (fileCount > 0) summaryParts.push(`${fileCount} ${fileCount === 1 ? 'file' : 'files'}`);
  const summaryText = summaryParts.join(', ');

  let errorText = '';
  if (failed) {
    if (result.error) errorText = result.error;
    else if (result.text) errorText = result.text;
    else if (typeof message.content === 'string' && message.content.trim().length > 0 && !looksLikePatch(message.content)) errorText = message.content;
    else errorText = 'No error details';
  }

  const label = toolKey === 'get_pr_overview' ? 'Read pull request' : 'Read changes';

  return (
    <div
      className={className}
      data-testid="file-changes-tool-call"
      data-a11y-chat-announcement="tool-call"
      data-tool-name={message.toolName ?? ''}
      data-tool-status={running ? 'running' : failed ? 'failed' : 'completed'}
    >
      <button
        type="button"
        data-disclosure-row-button=""
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
        className={`${TRIGGER_CLASS} group`}
      >
        <span className={`shrink-0 ${failed ? 'text-danger' : 'text-muted'}`}>
          {failed ? <ToolIcon size={12} /> : <FileIcon size={12} />}
        </span>
        <span className="min-w-0 truncate">{label}</span>
        {!failed && summaryText ? (
          <span className="shrink-0 text-caption text-muted tabular-nums">{summaryText}</span>
        ) : null}
        {!failed && !running && (totalAdditions > 0 || totalDeletions > 0) ? (
          <DiffStat insertions={totalAdditions} deletions={totalDeletions} size="small" />
        ) : null}
        {running ? <span className="shrink-0 text-disabled">…</span> : null}
        {!open && files.length > 0 ? (
          <span className="ml-auto hidden shrink-0 text-body-small text-muted group-hover:inline group-focus:inline">
            View changes
          </span>
        ) : null}
        <ChevronRightIcon
          size={12}
          className={`${!open && files.length > 0 ? '' : 'ml-auto'} shrink-0 transition-transform ${open ? 'rotate-90' : ''}`}
        />
      </button>
      {errorText && !open ? (
        <p className="mt-0.5 truncate pl-6 text-caption text-danger" data-testid="tool-call-error-preview">
          {errorText}
        </p>
      ) : null}
      {open ? (
        <div
          className="mt-1 w-full overflow-hidden rounded-medium border border-muted bg-default"
          data-testid="tool-call-output"
        >
          {errorText ? (
            <pre
              data-testid="tool-call-error"
              className="select-text whitespace-pre-wrap break-all px-3 py-2 font-mono text-code-block leading-code-block text-danger"
              data-selectable="true"
            >
              {errorText}
            </pre>
          ) : null}
          {!errorText && running && files.length === 0 ? (
            <p className="px-3 py-2 text-body-ui leading-body-ui text-muted" data-testid="file-changes-running">
              Checking changes
            </p>
          ) : null}
          {!errorText && files.length === 0 && !running ? (
            <p className="px-3 py-2 text-body-ui leading-body-ui text-muted" data-testid="file-changes-empty">
              No files changed
            </p>
          ) : null}
          {!errorText && files.length > 0 ? (
            <div className="py-1" data-testid="file-changes-list">
              {files.map((file, index) => (
                <FileChangeRow key={`${index}:${file.oldPath ?? ''}:${file.path}`} file={file} messageId={message.id} />
              ))}
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

export default FileChangesTool;
