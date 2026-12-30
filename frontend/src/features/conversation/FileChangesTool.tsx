import { FileIcon, ToolIcon } from './icons';
import {
  filesFromApplyPatchText,
  filesFromUnifiedDiff,
  isJsonText,
  looksLikePatch,
  normalizeToolName,
  parseToolArguments,
  readToolResult,
} from './DiffToolCard';
import type { ToolCardProps } from './types';

interface ChangeCounts {
  commits: number;
  files: number;
}

function toCount(value: unknown): number | null {
  if (typeof value === 'number' && Number.isFinite(value) && value >= 0) return Math.floor(value);
  if (typeof value === 'string' && /^\d+$/.test(value.trim())) return Number.parseInt(value, 10);
  return null;
}

function listLength(value: unknown): number | null {
  return Array.isArray(value) ? value.length : null;
}

function countsFromJson(value: unknown): ChangeCounts | null {
  if (Array.isArray(value)) return { commits: 0, files: value.length };
  if (!value || typeof value !== 'object') return null;
  const record = value as Record<string, unknown>;
  const commits =
    listLength(record.commits) ??
    listLength(record.commit_log) ??
    listLength(record.commitLog) ??
    toCount(record.commits_total);
  const files =
    listLength(record.changed_files) ??
    listLength(record.changedFiles) ??
    listLength(record.files) ??
    listLength(record.changes) ??
    listLength(record.entries) ??
    toCount(record.changed_files_total);
  if (commits === null && files === null) return null;
  return { commits: commits ?? 0, files: files ?? 0 };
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

function countDiffStatLines(text: string): number {
  let count = 0;
  for (const line of text.split(/\r?\n/)) {
    if (/^\s*(.+?)\s*\|\s*(\d+)\s*([+-]*)\s*$/.test(line)) count += 1;
  }
  return count;
}

function countPiecesFromPatch(text: string): number {
  if (!looksLikePatch(text)) return 0;
  const applied = filesFromApplyPatchText(text);
  if (applied.length > 0) return applied.length;
  return filesFromUnifiedDiff(text, 'unknown file').length;
}

function countsFromText(text: string): ChangeCounts | null {
  const trimmed = text.trim();
  if (!trimmed || looksLikePatch(trimmed)) {
    const files = countPiecesFromPatch(trimmed);
    return files > 0 ? { commits: 0, files } : null;
  }
  if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
    try {
      const parsed = countsFromJson(JSON.parse(trimmed));
      if (parsed) return parsed;
    } catch {
      // Not JSON; fall through to the overview text formats.
    }
  }
  const totalMatch = /changed_files_total:\s*(\d+)/i.exec(trimmed);
  const commits = countCommits(trimmed);
  const isOverview = totalMatch !== null || commits !== null || /diff_stat:/i.test(trimmed);
  if (isOverview) {
    const files = totalMatch ? Number.parseInt(totalMatch[1]!, 10) : countDiffStatLines(trimmed);
    return { commits: commits ?? 0, files };
  }
  const statLines = countDiffStatLines(trimmed);
  return statLines > 0 ? { commits: 0, files: statLines } : null;
}

function countsFromArguments(args: Record<string, unknown> | null, rawArguments: unknown): ChangeCounts | null {
  if (args) {
    for (const key of ['patch', 'input', 'diff', 'unified_diff']) {
      const value = args[key];
      if (typeof value === 'string' && value.trim().length > 0) {
        const files = countPiecesFromPatch(value);
        if (files > 0) return { commits: 0, files };
      }
    }
    for (const key of ['files', 'changed_files', 'changedFiles', 'paths', 'changes']) {
      const length = listLength(args[key]);
      if (length !== null) return { commits: 0, files: length };
    }
    if (typeof args.file_path === 'string' || typeof args.path === 'string') {
      return { commits: 0, files: 1 };
    }
  }
  if (typeof rawArguments === 'string' && !isJsonText(rawArguments)) {
    const files = countPiecesFromPatch(rawArguments);
    if (files > 0) return { commits: 0, files };
  }
  return null;
}

export function FileChangesTool({ message, className }: ToolCardProps) {
  const toolKey = normalizeToolName(message.toolName ?? '');
  const status = (message.status ?? '').trim().toLowerCase();
  const running = status === 'running' || status === 'streaming';
  const failed = status === 'failed' || status === 'error' || message.success === false;

  const args = parseToolArguments(message.content, message.arguments);
  const result = readToolResult(message.result);
  let counts = result.value ? countsFromJson(result.value) : null;
  if (!counts && result.text) counts = countsFromText(result.text);
  if (!counts) counts = countsFromArguments(args, message.arguments);

  const summaryParts: string[] = [];
  if (counts && counts.commits > 0) {
    summaryParts.push(`${counts.commits} ${counts.commits === 1 ? 'commit' : 'commits'}`);
  }
  if (counts && counts.files > 0) {
    summaryParts.push(`${counts.files} ${counts.files === 1 ? 'file' : 'files'}`);
  }
  const summaryText = !running && !failed ? summaryParts.join(', ') : '';
  const label = toolKey === 'get_pr_overview' ? 'Read pull request' : 'Read changes';

  return (
    <div
      className={className}
      data-testid="file-changes-tool-call"
      data-a11y-chat-announcement="tool-call"
      data-tool-name={message.toolName ?? ''}
      data-tool-status={running ? 'running' : failed ? 'failed' : 'completed'}
    >
      <div className="flex w-full min-w-0 items-center gap-2 text-body-ui leading-body-ui text-muted">
        {failed ? (
          <span className="flex size-3.5 shrink-0 items-center justify-center text-danger" aria-hidden="true">
            <ToolIcon size={12} />
          </span>
        ) : running ? null : (
          <span className="flex size-3.5 shrink-0 items-center justify-center text-muted" aria-hidden="true">
            <FileIcon size={12} />
          </span>
        )}
        <span className="shrink-0">{label}</span>
        {summaryText ? (
          <span className="shrink-0 text-body-ui text-disabled" data-coordinator-event-ancillary="">
            {summaryText}
          </span>
        ) : null}
      </div>
    </div>
  );
}

export default FileChangesTool;
