import { useEffect, useState } from 'react';
import { ChevronRightIcon, SearchIcon, ToolIcon } from './icons';
import { formatTimestamp } from './format';
import type { ToolCardProps } from './types';

const TRIGGER_CLASS =
  'flex w-full cursor-pointer items-center gap-2 text-left text-body-ui leading-body-ui text-muted hover:text-default focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-focus-default';

const MAX_RESULT_LINES = 18;
const NO_MATCH_TEXTS = new Set(['No files found', 'No matches found.']);
const LISTING_TOOLS = new Set(['glob', 'find', 'find_files', 'list_dir', 'list_files', 'ls']);

function parseRecord(value: unknown): Record<string, unknown> | null {
  if (value && typeof value === 'object' && !Array.isArray(value)) return value as Record<string, unknown>;
  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (!trimmed.startsWith('{')) return null;
    try {
      const parsed: unknown = JSON.parse(trimmed);
      return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? (parsed as Record<string, unknown>) : null;
    } catch {
      return null;
    }
  }
  return null;
}

function readString(record: Record<string, unknown> | null, keys: string[]): string {
  if (!record) return '';
  for (const key of keys) {
    const value = record[key];
    if (typeof value === 'string' && value.trim().length > 0) return value.trim();
  }
  return '';
}

function extractResultText(value: unknown, depth = 0): { output: string; error: string } {
  if (value === null || value === undefined) return { output: '', error: '' };
  if (typeof value === 'string') return { output: value, error: '' };
  if (typeof value === 'number' || typeof value === 'boolean') return { output: String(value), error: '' };
  if (typeof value === 'object' && !Array.isArray(value) && depth < 2) {
    const record = value as Record<string, unknown>;
    const error = typeof record.error === 'string' ? record.error : '';
    for (const key of ['output', 'content', 'text', 'result']) {
      if (typeof record[key] === 'string' && (record[key] as string).length > 0) {
        return { output: record[key] as string, error };
      }
    }
    if (record.result !== undefined) {
      const nested = extractResultText(record.result, depth + 1);
      return { output: nested.output, error: error || nested.error };
    }
    if (error) return { output: '', error };
  }
  try {
    return { output: JSON.stringify(value, null, 2), error: '' };
  } catch {
    return { output: '', error: '' };
  }
}

function statusLabelOf(status: string | undefined, success: boolean | undefined, running: boolean): string {
  if (running) return 'Running';
  if (status === 'failed' || status === 'error' || success === false) return 'Failed';
  if (status === 'cancelled' || status === 'interrupted') return 'Cancelled';
  return 'Completed';
}

function StatusChip({ label, tone }: { label: string; tone: 'running' | 'failed' | 'muted' }) {
  const toneClass = tone === 'failed' ? 'text-danger' : 'text-muted';
  return (
    <span
      data-testid="tool-call-status"
      className={`inline-flex shrink-0 items-center gap-1 text-caption tabular-nums ${toneClass}`}
    >
      {tone === 'running' ? (
        <svg className="size-3 shrink-0 animate-spin" viewBox="0 0 16 16" fill="none" aria-hidden="true">
          <circle cx="8" cy="8" r="6" stroke="currentColor" strokeOpacity="0.25" strokeWidth="2" />
          <path d="M14 8a6 6 0 0 0-6-6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
        </svg>
      ) : null}
      <span>{label}</span>
    </span>
  );
}

interface ResultLine {
  lineNumber: number;
  text: string;
  isMatch: boolean;
}

interface ResultGroup {
  file: string;
  rawFile: string;
  hunks: ResultLine[][];
}

const FILE_LINE_RE = /^(.+?):(\d+):/;

function normalizeFile(file: string): string {
  return file.replace(/\\/g, '/').replace(/^\.\//, '');
}

function parseMatchLine(line: string, knownFile: string): ResultLine | null {
  if (!line.startsWith(knownFile)) return null;
  const separator = line[knownFile.length];
  if (separator !== ':' && separator !== '-') return null;
  let cursor = knownFile.length + 1;
  let digits = '';
  while (cursor < line.length && line[cursor] >= '0' && line[cursor] <= '9') {
    digits += line[cursor];
    cursor += 1;
  }
  if (digits.length === 0 || line[cursor] !== separator) return null;
  return { lineNumber: Number(digits), text: line.slice(cursor + 1), isMatch: separator === ':' };
}

function looksLikeFileLine(line: string): boolean {
  const trimmed = line.trim();
  return (trimmed.includes('/') || trimmed.includes('\\')) && !/\s/.test(trimmed);
}

function parseSearchOutput(content: string): ResultGroup[] {
  const lines = content.split(/\r?\n/);
  if (lines.length > 0 && lines[lines.length - 1] === '') lines.pop();
  const knownFiles = new Set<string>();
  for (const line of lines) {
    const match = FILE_LINE_RE.exec(line);
    if (match) knownFiles.add(match[1]);
  }
  const candidates = [...knownFiles].sort((a, b) => b.length - a.length);
  const matchLine = (line: string): ResultLine | null => {
    for (const candidate of candidates) {
      const parsed = parseMatchLine(line, candidate);
      if (parsed) return parsed;
    }
    return null;
  };
  const groups: ResultGroup[] = [];
  let currentGroup: ResultGroup | null = null;
  let currentHunk: ResultLine[] | null = null;
  for (const line of lines) {
    if (line.trim() === '--') {
      currentHunk = null;
      continue;
    }
    const parsed = matchLine(line);
    if (parsed) {
      if (!currentGroup || currentGroup.rawFile !== [...candidates].find((f) => line.startsWith(f))) {
        const rawFile = [...candidates].find((f) => line.startsWith(f)) ?? '';
        currentGroup = { file: normalizeFile(rawFile), rawFile, hunks: [] };
        groups.push(currentGroup);
        currentHunk = null;
      }
      if (!currentHunk) {
        currentHunk = [];
        currentGroup.hunks.push(currentHunk);
      }
      currentHunk.push(parsed);
      continue;
    }
    if (line.trim().length === 0) continue;
    const file = looksLikeFileLine(line) ? normalizeFile(line) : line;
    groups.push({ file, rawFile: line, hunks: [] });
    currentGroup = null;
    currentHunk = null;
  }
  return groups;
}

function groupLineCount(group: ResultGroup): number {
  if (group.hunks.length === 0) return 1;
  return group.hunks.reduce((count, hunk) => count + hunk.length, 0);
}

function truncateGroups(groups: ResultGroup[], maxLines: number): { groups: ResultGroup[]; hiddenLineCount: number } {
  const total = groups.reduce((count, group) => count + groupLineCount(group), 0);
  let remaining = maxLines;
  const kept: ResultGroup[] = [];
  for (const group of groups) {
    if (remaining <= 0) break;
    if (group.hunks.length === 0) {
      kept.push(group);
      remaining -= 1;
      continue;
    }
    const keptHunks: ResultLine[][] = [];
    for (const hunk of group.hunks) {
      if (remaining <= 0) break;
      const visible = hunk.slice(0, remaining);
      remaining -= visible.length;
      if (visible.length > 0) keptHunks.push(visible);
    }
    if (keptHunks.length > 0) kept.push({ ...group, hunks: keptHunks });
  }
  const visibleCount = kept.reduce((count, group) => count + groupLineCount(group), 0);
  return { groups: kept, hiddenLineCount: Math.max(0, total - visibleCount) };
}

function ResultGroupView({ group }: { group: ResultGroup }) {
  return (
    <div className="min-w-0">
      <div className="truncate pr-20 text-body-small text-muted">{group.file}</div>
      {group.hunks.map((hunk, hunkIndex) => (
        <div key={hunkIndex} className={hunkIndex > 0 ? 'mt-2' : 'mt-1'}>
          {hunk.map((line) => (
            <div key={line.lineNumber} className="flex gap-3 whitespace-pre">
              <span className="shrink-0 select-none text-right tabular-nums text-disabled">
                {line.lineNumber}
              </span>
              <span className={`min-w-0 ${line.isMatch ? 'text-default' : 'text-muted'}`}>
                {line.text || ' '}
              </span>
            </div>
          ))}
        </div>
      ))}
    </div>
  );
}

export function SearchTool({ message, className }: ToolCardProps) {
  const [open, setOpen] = useState(false);
  const [showRaw, setShowRaw] = useState(false);

  const toolKey = (message.toolName ?? '').trim().toLowerCase();
  const listingMode = LISTING_TOOLS.has(toolKey);
  const args = parseRecord(message.arguments);
  const pattern = readString(args, ['pattern']);
  const query = readString(args, ['query']);
  const rawPath = readString(args, ['path']);
  const glob = readString(args, ['glob']);
  const path = rawPath.replace(/\\/g, '/').replace(/^\.\//, '').replace(/^\//, '');
  const searchTerm = pattern || query;
  const headerTerm = searchTerm || 'pattern missing';

  const running = message.status === 'running' || message.status === 'streaming';
  const failed = message.status === 'failed' || message.status === 'error' || message.success === false;
  const cancelled = message.status === 'cancelled' || message.status === 'interrupted';

  useEffect(() => {
    if (failed) setOpen(true);
  }, [failed]);

  const extracted = extractResultText(message.result);
  const errorText = failed ? extracted.error || extracted.output : '';
  const rawContent = failed ? errorText : extracted.output;
  const trimmedRaw = rawContent.trim();
  const content = NO_MATCH_TEXTS.has(trimmedRaw) ? '' : rawContent;
  const emptyMessage = running
    ? 'Searching...'
    : failed
      ? 'No error details'
      : listingMode
        ? 'No matches'
        : 'No results';
  const rawTitle = listingMode ? 'Raw glob output' : 'Raw search output';
  const statusLabel = statusLabelOf(message.status, message.success, running);
  const statusTone = running ? 'running' : failed || cancelled ? 'failed' : 'muted';

  const fields: Array<{ label: string; value: string; monospace: boolean; regexp?: boolean }> = [];
  if (searchTerm) {
    fields.push({
      label: pattern ? 'Pattern' : 'Query',
      value: pattern || query,
      monospace: !(pattern && !listingMode),
      regexp: Boolean(pattern) && !listingMode,
    });
  } else {
    fields.push({ label: 'Pattern', value: 'pattern missing', monospace: true });
  }
  if (path && path !== '.') fields.push({ label: 'Path', value: path, monospace: true });
  if (glob) fields.push({ label: 'Glob', value: glob, monospace: true });

  const hasContent = content.trim().length > 0;
  const groups = hasContent ? parseSearchOutput(content) : [];
  const truncated = truncateGroups(groups, MAX_RESULT_LINES);
  const rawText = rawContent.trim();

  return (
    <div
      data-testid="search-tool-call"
      data-a11y-chat-announcement={failed ? 'tool-call' : 'code-search'}
      className={className}
    >
      <button
        type="button"
        data-disclosure-row-button=""
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
        className={TRIGGER_CLASS}
      >
        <span className={`shrink-0 ${failed ? 'text-danger' : 'text-muted'}`}>
          {failed ? <ToolIcon size={12} className="shrink-0" /> : <SearchIcon size={12} className="shrink-0" />}
        </span>
        <span className="flex min-w-0 items-center gap-1">
          <span className="shrink-0">Searched</span>
          <span
            className="min-w-0 max-w-[250px] truncate"
            title={searchTerm || undefined}
          >
            {headerTerm}
          </span>
        </span>
        {running ? <span className="shrink-0 text-disabled">…</span> : null}
        <span className="ml-auto flex shrink-0 items-center gap-2">
          <StatusChip label={statusLabel} tone={statusTone} />
          {message.createdAt ? (
            <span className="shrink-0 text-caption text-muted tabular-nums">
              {formatTimestamp(message.createdAt)}
            </span>
          ) : null}
          <ChevronRightIcon size={12} className={`shrink-0 transition-transform ${open ? 'rotate-90' : ''}`} />
        </span>
      </button>
      {failed && errorText && !open ? (
        <p className="mt-0.5 truncate pl-6 text-caption text-danger" data-testid="tool-call-error-preview">
          {errorText}
        </p>
      ) : null}
      {open ? (
        <div
          className="mb-2 mt-1 w-full overflow-hidden rounded-medium border border-muted bg-default"
          data-testid="tool-call-output"
        >
          <div className="border-b border-muted px-3 py-2">
            <div className="flex justify-between gap-3">
              <dl className="min-w-0 flex-1 space-y-2">
                {fields.map((field) => (
                  <div key={field.label} className="min-w-0">
                    <dt className="mb-1 text-body-small text-muted">{field.label}</dt>
                    <dd className="min-w-0">
                      {field.regexp ? (
                        <code
                          className="block whitespace-pre-wrap break-all font-mono text-code-block leading-code-block text-default"
                          data-selectable="true"
                          title={field.value}
                        >
                          {field.value}
                        </code>
                      ) : (
                        <span
                          className={`block break-all ${field.monospace ? 'font-mono text-code-block leading-code-block' : 'text-body-ui leading-body-ui'} text-default`}
                          title={field.value}
                        >
                          {field.value}
                        </span>
                      )}
                    </dd>
                  </div>
                ))}
              </dl>
              {rawText ? (
                <div className="flex shrink-0 items-start">
                  <button
                    type="button"
                    className="cursor-pointer rounded-small text-caption text-muted hover:text-default focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-focus-default"
                    aria-label={rawTitle}
                    title={rawTitle}
                    aria-pressed={showRaw}
                    onClick={() => setShowRaw((value) => !value)}
                  >
                    {rawTitle}
                  </button>
                </div>
              ) : null}
            </div>
          </div>
          <div className="relative w-full">
            {hasContent && showRaw ? (
              <div className="px-3 py-2" data-selectable="true">
                <pre
                  className={`min-w-0 whitespace-pre-wrap break-all font-mono text-code-block leading-code-block ${failed ? 'text-danger' : 'text-default'}`}
                >
                  {rawContent}
                </pre>
              </div>
            ) : hasContent && groups.length > 0 ? (
              <div className="max-h-72 overflow-auto px-3 py-2 font-mono text-code-block leading-code-block">
                <div className="min-w-0 space-y-2">
                  {truncated.groups.map((group, index) => (
                    <ResultGroupView key={`${group.rawFile}-${index}`} group={group} />
                  ))}
                </div>
                {truncated.hiddenLineCount > 0 ? (
                  <div className="mt-2 text-body-small text-disabled">
                    +{truncated.hiddenLineCount} more {truncated.hiddenLineCount === 1 ? 'line' : 'lines'}
                  </div>
                ) : null}
              </div>
            ) : hasContent ? (
              <div className="px-3 py-2" data-selectable="true">
                <pre
                  className={`min-w-0 whitespace-pre-wrap break-all font-mono text-code-block leading-code-block ${failed ? 'text-danger' : 'text-default'}`}
                >
                  {content}
                </pre>
              </div>
            ) : (
              <div className="px-3 py-2 text-body-ui leading-body-ui text-muted">{emptyMessage}</div>
            )}
          </div>
        </div>
      ) : null}
    </div>
  );
}

export default SearchTool;
