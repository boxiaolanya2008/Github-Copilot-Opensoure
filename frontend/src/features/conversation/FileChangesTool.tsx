import { DiffStat } from '../diff';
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

export interface ChangeCounts {
  commits: number;
  files: number;
  insertions: number;
  deletions: number;
}

interface DiffStats {
  insertions: number;
  deletions: number;
}

function toCount(value: unknown): number | null {
  if (typeof value === 'number' && Number.isFinite(value) && value >= 0) return Math.floor(value);
  if (typeof value === 'string' && /^\d+$/.test(value.trim())) return Number.parseInt(value, 10);
  return null;
}

function listLength(value: unknown): number | null {
  return Array.isArray(value) ? value.length : null;
}

function readCount(record: Record<string, unknown>, keys: string[]): number | null {
  for (const key of keys) {
    const count = toCount(record[key]);
    if (count !== null) return count;
  }
  return null;
}

function readArgString(record: Record<string, unknown>, keys: string[]): string {
  for (const key of keys) {
    const value = record[key];
    if (typeof value === 'string' && value.length > 0) return value;
  }
  return '';
}

function countTextLines(text: string): number {
  if (text.length === 0) return 0;
  const lines = text.replace(/\r\n?/g, '\n').split('\n');
  if (lines[lines.length - 1] === '') lines.pop();
  return lines.length;
}

function statsFromPatch(text: string): ChangeCounts {
  const applied = filesFromApplyPatchText(text);
  const files = applied.length > 0 ? applied : filesFromUnifiedDiff(text, 'unknown file');
  let insertions = 0;
  let deletions = 0;
  for (const file of files) {
    insertions += file.additions;
    deletions += file.deletions;
  }
  return { commits: 0, files: files.length, insertions, deletions };
}

function statsFromEntries(entries: unknown[]): DiffStats {
  let insertions = 0;
  let deletions = 0;
  for (const entry of entries) {
    if (!entry || typeof entry !== 'object' || Array.isArray(entry)) continue;
    const record = entry as Record<string, unknown>;
    insertions += readCount(record, ['additions', 'insertions', 'linesAdded', 'added']) ?? 0;
    deletions += readCount(record, ['deletions', 'removed', 'linesRemoved', 'deleted']) ?? 0;
  }
  return { insertions, deletions };
}

function statsFromRecord(record: Record<string, unknown>): DiffStats | null {
  const insertions = readCount(record, ['insertions', 'additions', 'linesAdded', 'added']);
  const deletions = readCount(record, ['deletions', 'removed', 'linesRemoved', 'deleted']);
  if (insertions !== null || deletions !== null) {
    return { insertions: insertions ?? 0, deletions: deletions ?? 0 };
  }
  for (const key of ['changed_files', 'changedFiles', 'files', 'changes', 'entries']) {
    const list = record[key];
    if (!Array.isArray(list)) continue;
    const stats = statsFromEntries(list);
    if (stats.insertions > 0 || stats.deletions > 0) return stats;
  }
  return null;
}

export function diffStatsFromText(text: string): DiffStats {
  const trimmed = text.trim();
  if (!trimmed) return { insertions: 0, deletions: 0 };
  if (looksLikePatch(trimmed)) {
    const patch = statsFromPatch(trimmed);
    return { insertions: patch.insertions, deletions: patch.deletions };
  }
  const insertMatch = /(\d+)\s+insertions?\(\+\)/i.exec(trimmed);
  const deleteMatch = /(\d+)\s+deletions?\(-\)/i.exec(trimmed);
  if (insertMatch || deleteMatch) {
    return {
      insertions: insertMatch ? Number.parseInt(insertMatch[1]!, 10) : 0,
      deletions: deleteMatch ? Number.parseInt(deleteMatch[1]!, 10) : 0,
    };
  }
  let insertions = 0;
  let deletions = 0;
  let found = false;
  const lines = trimmed.split(/\r?\n/);
  const start = lines.findIndex((line) => line.trim().toLowerCase().startsWith('diff_stat:'));
  if (start !== -1) {
    for (let index = start + 1; index < lines.length; index += 1) {
      const line = lines[index] ?? '';
      if (/^\s*commit_log:/i.test(line)) break;
      const match = /^\s*.+?\s*\|\s*(\d+)\s*([+-]+)\s*$/.exec(line);
      if (!match) continue;
      found = true;
      const total = Number.parseInt(match[1]!, 10);
      const signs = match[2]!;
      const plus = (signs.match(/\+/g) ?? []).length;
      const minus = (signs.match(/-/g) ?? []).length;
      if (plus > 0 && minus === 0) insertions += total;
      else if (minus > 0 && plus === 0) deletions += total;
      else {
        insertions += plus;
        deletions += minus;
      }
    }
  }
  return found ? { insertions, deletions } : { insertions: 0, deletions: 0 };
}

function countsFromJson(value: unknown): ChangeCounts | null {
  if (Array.isArray(value)) {
    return { commits: 0, files: value.length, ...statsFromEntries(value) };
  }
  if (!value || typeof value !== 'object') return null;
  const record = value as Record<string, unknown>;
  const commits =
    listLength(record.commits) ??
    listLength(record.commit_log) ??
    listLength(record.commitLog) ??
    toCount(record.commits_total);
  let files =
    listLength(record.changed_files) ??
    listLength(record.changedFiles) ??
    listLength(record.files) ??
    listLength(record.changes) ??
    listLength(record.entries) ??
    toCount(record.changed_files_total);
  let stats = statsFromRecord(record);
  if (!stats) {
    for (const key of ['diff', 'patch', 'unified_diff', 'diff_stat']) {
      const text = record[key];
      if (typeof text !== 'string' || text.trim().length === 0) continue;
      if (looksLikePatch(text)) {
        const patch = statsFromPatch(text);
        stats = { insertions: patch.insertions, deletions: patch.deletions };
        if (files === null && patch.files > 0) files = patch.files;
        if (patch.insertions > 0 || patch.deletions > 0 || patch.files > 0) break;
        stats = null;
        continue;
      }
      const parsed = diffStatsFromText(text);
      if (parsed.insertions > 0 || parsed.deletions > 0) {
        stats = parsed;
        break;
      }
    }
  }
  if (!stats) {
    for (const key of ['output', 'content', 'text']) {
      const text = record[key];
      if (typeof text !== 'string' || !looksLikePatch(text)) continue;
      const patch = statsFromPatch(text);
      stats = { insertions: patch.insertions, deletions: patch.deletions };
      if (files === null && patch.files > 0) files = patch.files;
      break;
    }
  }
  if (commits === null && files === null && !stats) return null;
  return { commits: commits ?? 0, files: files ?? 0, insertions: stats?.insertions ?? 0, deletions: stats?.deletions ?? 0 };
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

function countsFromText(text: string): ChangeCounts | null {
  const trimmed = text.trim();
  if (!trimmed) return null;
  if (looksLikePatch(trimmed)) {
    const patch = statsFromPatch(trimmed);
    return patch.files > 0 ? patch : null;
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
  const statLines = countDiffStatLines(trimmed);
  const stats = diffStatsFromText(trimmed);
  if (isOverview) {
    const files = totalMatch ? Number.parseInt(totalMatch[1]!, 10) : statLines;
    return { commits: commits ?? 0, files, ...stats };
  }
  if (statLines > 0) return { commits: 0, files: statLines, ...stats };
  if (stats.insertions > 0 || stats.deletions > 0) return { commits: 0, files: 0, ...stats };
  return null;
}

function countsFromArguments(args: Record<string, unknown> | null, rawArguments: unknown): ChangeCounts | null {
  if (args) {
    for (const key of ['patch', 'input', 'diff', 'unified_diff']) {
      const value = args[key];
      if (typeof value === 'string' && value.trim().length > 0) {
        const patch = statsFromPatch(value);
        if (patch.files > 0 && (patch.insertions > 0 || patch.deletions > 0 || looksLikePatch(value))) return patch;
      }
    }
    for (const key of ['files', 'changed_files', 'changedFiles', 'paths', 'changes']) {
      const value = args[key];
      if (Array.isArray(value)) return { commits: 0, files: value.length, ...statsFromEntries(value) };
    }
    if (typeof args.file_path === 'string' || typeof args.path === 'string') {
      const oldString = readArgString(args, ['old_string', 'old_str', 'oldString', 'oldText', 'old_content']);
      const newString = readArgString(args, [
        'new_string',
        'new_str',
        'newString',
        'newText',
        'new_content',
        'content',
        'file_text',
      ]);
      return {
        commits: 0,
        files: 1,
        insertions: countTextLines(newString),
        deletions: countTextLines(oldString),
      };
    }
  }
  if (typeof rawArguments === 'string' && !isJsonText(rawArguments)) {
    const patch = statsFromPatch(rawArguments);
    if (patch.files > 0 && looksLikePatch(rawArguments)) return patch;
  }
  return null;
}

export function resolveFileChangeCounts(message: ToolCardProps['message']): ChangeCounts | null {
  const args = parseToolArguments(message.content, message.arguments);
  const result = readToolResult(message.result);
  let counts = result.value ? countsFromJson(result.value) : null;
  if (!counts && result.text) counts = countsFromText(result.text);
  if (!counts) counts = countsFromArguments(args, message.arguments);
  return counts;
}

export function FileChangesTool({ message, className }: ToolCardProps) {
  const toolKey = normalizeToolName(message.toolName ?? '');
  const status = (message.status ?? '').trim().toLowerCase();
  const running = status === 'running' || status === 'streaming';
  const failed = status === 'failed' || status === 'error' || message.success === false;

  const counts = resolveFileChangeCounts(message);

  const summaryParts: string[] = [];
  if (counts && counts.commits > 0) {
    summaryParts.push(`${counts.commits} ${counts.commits === 1 ? 'commit' : 'commits'}`);
  }
  if (counts && counts.files > 0) {
    summaryParts.push(`${counts.files} ${counts.files === 1 ? 'file' : 'files'}`);
  }
  const summaryText = !running && !failed ? summaryParts.join(', ') : '';
  const showStats = !running && !failed && counts !== null && (counts.insertions > 0 || counts.deletions > 0);
  const label = toolKey === 'get_pr_overview' ? 'Read pull request' : 'Read changes';

  return (
    <div
      className={className}
      data-testid="file-changes-tool-call"
      data-a11y-chat-announcement="tool-call"
      data-tool-name={message.toolName ?? ''}
      data-tool-status={running ? 'running' : failed ? 'failed' : 'completed'}
    >
      <div
        data-testid="file-changes-header"
        className="flex w-full min-w-0 items-center gap-2 text-body-ui leading-body-ui text-muted"
      >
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
        {showStats && counts ? (
          <DiffStat insertions={counts.insertions} deletions={counts.deletions} size="ui" />
        ) : null}
      </div>
    </div>
  );
}

export default FileChangesTool;
