import { useEffect, useState, type CSSProperties } from 'react';
import type { DiffRow } from '@shared/domain/git';
import { buildHunks, computeLineDiff, parseUnifiedDiff } from '@shared/domain/git';
import { DiffHunkView, DiffStat } from '../diff';
import { ChevronRightIcon, FileIcon, ToolIcon } from './icons';
import type { ToolCardProps } from './types';

export type DiffFileStatus = 'added' | 'deleted' | 'modified' | 'renamed';
export type DiffFileVerb = 'Create' | 'Delete' | 'Edit' | 'Move';

export interface DiffLineRow {
  sign: '+' | '-' | ' ';
  text: string;
  oldLine: number | null;
  newLine: number | null;
}

export interface DiffHunkBlock {
  header: string;
  lines: DiffLineRow[];
}

export interface DiffFileModel {
  path: string;
  oldPath?: string;
  status: DiffFileStatus;
  verb: DiffFileVerb;
  additions: number;
  deletions: number;
  hunks: DiffHunkBlock[];
  tooLarge?: boolean;
  emptyMessage?: string;
}

export interface ToolResultParts {
  text: string;
  error: string;
  value: unknown;
}

interface ApplyPatchChange {
  kind: 'add' | 'delete' | 'update';
  path: string;
  movePath?: string;
  oldContent: string;
  newContent: string;
  sections: { oldContent: string; newContent: string }[];
}

const TRIGGER_CLASS =
  'flex w-full cursor-pointer items-center gap-2 text-left text-body-ui leading-body-ui text-muted hover:text-default focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-focus-default';
const DIFF_BLOCK_STYLE = {
  '--diff-gutter-old': '36px',
  '--diff-gutter-new': '36px',
  '--diff-gutter-sign': '20px',
} as CSSProperties;

export const DIFF_TOO_LARGE_MESSAGE = 'Diff too large; showing new content only';
const MAX_DIFF_CHARS = 1_000_000;
const MAX_TOO_LARGE_LINES = 2000;

const PATCH_TOOL_NAMES = new Set(['apply_patch', 'applypatch', 'patch']);
const EDIT_TOOL_NAMES = new Set([
  'edit',
  'edit_file',
  'editfile',
  'str_replace_editor',
  'str_replace',
  'replace',
  'replace_in_file',
  'create',
  'write',
  'write_file',
  'create_file',
]);

export function normalizeToolName(name: string): string {
  return name.trim().toLowerCase().replace(/-/g, '_');
}

export function parseToolArguments(content: string | undefined, rawArguments: unknown): Record<string, unknown> | null {
  if (rawArguments && typeof rawArguments === 'object' && !Array.isArray(rawArguments)) {
    return rawArguments as Record<string, unknown>;
  }
  const text = typeof rawArguments === 'string' ? rawArguments : content;
  if (!text) return null;
  const trimmed = text.trim();
  if (!trimmed.startsWith('{') && !trimmed.startsWith('[')) return null;
  try {
    const parsed: unknown = JSON.parse(trimmed);
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? (parsed as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

function decodePartialString(raw: string, start: number): { value: string; next: number } {
  let value = '';
  let index = start + 1;
  while (index < raw.length) {
    const char = raw[index]!;
    if (char === '"') return { value, next: index + 1 };
    if (char === '\\') {
      const escape = raw[index + 1];
      if (escape === undefined) break;
      if (escape === 'n') value += '\n';
      else if (escape === 'r') value += '\r';
      else if (escape === 't') value += '\t';
      else if (escape === 'b') value += '\b';
      else if (escape === 'f') value += '\f';
      else if (escape === 'u') {
        const hex = raw.slice(index + 2, index + 6);
        if (!/^[0-9a-fA-F]{4}$/.test(hex)) return { value, next: raw.length };
        value += String.fromCharCode(Number.parseInt(hex, 16));
        index += 6;
        continue;
      } else value += escape;
      index += 2;
      continue;
    }
    value += char;
    index += 1;
  }
  return { value, next: raw.length };
}

export function parsePartialArguments(raw: string | undefined): Record<string, unknown> | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed.startsWith('{')) return null;
  const record: Record<string, unknown> = {};
  const keyPattern = /"((?:[^"\\]|\\.)*)"\s*:\s*/g;
  let match: RegExpExecArray | null;
  while ((match = keyPattern.exec(trimmed)) !== null) {
    let key = match[1]!;
    try {
      key = JSON.parse(`"${key}"`) as string;
    } catch {
      key = match[1]!;
    }
    const valueStart = keyPattern.lastIndex;
    const lead = trimmed[valueStart];
    if (lead === '"') {
      const decoded = decodePartialString(trimmed, valueStart);
      record[key] = decoded.value;
      keyPattern.lastIndex = decoded.next;
      continue;
    }
    if (lead === '{' || lead === '[') continue;
    const literal = /^(?:-?\d+(?:\.\d+)?|true|false|null)/.exec(trimmed.slice(valueStart));
    if (literal) record[key] = JSON.parse(literal[0]);
  }
  return Object.keys(record).length > 0 ? record : null;
}

export function readDiffArguments(message: ToolCardProps['message']): Record<string, unknown> | null {
  return (
    parseToolArguments(message.content, message.arguments) ??
    parseToolArguments('', message.partialArguments) ??
    parsePartialArguments(message.partialArguments)
  );
}

function readString(record: Record<string, unknown> | null, keys: string[]): string {
  if (!record) return '';
  for (const key of keys) {
    const value = record[key];
    if (typeof value === 'string' && value.trim().length > 0) return value;
  }
  return '';
}

export function readToolResult(result: unknown, depth = 0): ToolResultParts {
  if (result === null || result === undefined) return { text: '', error: '', value: null };
  if (typeof result === 'string') return { text: result, error: '', value: null };
  if (typeof result === 'number' || typeof result === 'boolean') return { text: String(result), error: '', value: null };
  if (Array.isArray(result)) {
    return { text: '', error: '', value: result };
  }
  if (typeof result === 'object' && depth < 3) {
    const record = result as Record<string, unknown>;
    const error = typeof record.error === 'string' ? record.error : '';
    for (const key of ['output', 'content', 'text']) {
      const value = record[key];
      if (typeof value === 'string' && value.length > 0) return { text: value, error, value: record };
    }
    if (record.result !== undefined && record.result !== result) {
      const nested = readToolResult(record.result, depth + 1);
      return { text: nested.text, error: error || nested.error, value: nested.value ?? record };
    }
    return { text: '', error, value: record };
  }
  return { text: '', error: '', value: result };
}

export function isJsonText(text: string): boolean {
  const trimmed = text.trim();
  return (trimmed.startsWith('{') && trimmed.endsWith('}')) || (trimmed.startsWith('[') && trimmed.endsWith(']'));
}

export function looksLikePatch(text: string): boolean {
  return (
    text.includes('*** Begin Patch') ||
    /^\*\*\* (Add|Delete|Update) File: /m.test(text) ||
    text.includes('diff --git ') ||
    (/^---\s.*$/m.test(text) && /^\+\+\+\s.*$/m.test(text)) ||
    /^@@ -\d+(?:,\d+)? \+\d+(?:,\d+)? @@/m.test(text)
  );
}

function splitContentLines(text: string): string[] {
  if (text.length === 0) return [];
  const normalized = text.replace(/\r\n?/g, '\n');
  const lines = normalized.split('\n');
  if (lines[lines.length - 1] === '') lines.pop();
  return lines;
}

function hunksFromContents(
  oldContent: string,
  newContent: string,
): { hunks: DiffHunkBlock[]; additions: number; deletions: number } {
  const lines = computeLineDiff(oldContent, newContent);
  let additions = 0;
  let deletions = 0;
  for (const line of lines) {
    if (line.kind === 'addition') additions += 1;
    else if (line.kind === 'deletion') deletions += 1;
  }
  const hunks = buildHunks(lines, 3).map((hunk) => ({
    header: hunk.header,
    lines: hunk.lines.map((line) => ({
      sign: line.sign,
      text: line.text,
      oldLine: line.oldLine,
      newLine: line.newLine,
    })),
  }));
  return { hunks, additions, deletions };
}

function tooLargeHunk(newContent: string): DiffHunkBlock {
  const lines = splitContentLines(newContent)
    .slice(0, MAX_TOO_LARGE_LINES)
    .map((text, index) => ({ sign: ' ' as const, text, oldLine: null, newLine: index + 1 }));
  return { header: DIFF_TOO_LARGE_MESSAGE, lines };
}

function verbForStatus(status: DiffFileStatus, patchKind?: ApplyPatchChange['kind']): DiffFileVerb {
  if (status === 'added') return 'Create';
  if (status === 'deleted') return 'Delete';
  if (status === 'renamed') return 'Move';
  if (patchKind === 'add') return 'Create';
  if (patchKind === 'delete') return 'Delete';
  return 'Edit';
}

function modelFromContents(
  path: string,
  oldContent: string,
  newContent: string,
  status: DiffFileStatus,
  oldPath?: string,
  emptyMessage?: string,
): DiffFileModel {
  const verb = verbForStatus(status);
  if (oldContent.length > MAX_DIFF_CHARS || newContent.length > MAX_DIFF_CHARS) {
    return {
      path,
      oldPath,
      status,
      verb,
      additions: 0,
      deletions: 0,
      hunks: [tooLargeHunk(newContent)],
      tooLarge: true,
      emptyMessage,
    };
  }
  const { hunks, additions, deletions } = hunksFromContents(oldContent, newContent);
  return { path, oldPath, status, verb, additions, deletions, hunks, emptyMessage };
}

function normalizePatchLines(patch: string): string[] {
  const normalized = patch.replace(/\r\n?/g, '\n');
  let lines = normalized.split('\n');
  if (lines.length >= 2) {
    const terminator = /^<<-?\s*['"]?([A-Za-z0-9_]+)['"]?\s*$/.exec((lines[0] ?? '').trim());
    if (terminator && (lines[lines.length - 1] ?? '').trim() === terminator[1]) {
      lines = lines.slice(1, -1);
    }
  }
  let begin = -1;
  let end = -1;
  for (let i = 0; i < lines.length; i += 1) {
    const trimmed = (lines[i] ?? '').trim();
    if (trimmed === '*** Begin Patch' && begin === -1) begin = i;
    if (trimmed === '*** End Patch') end = i;
  }
  if (begin !== -1) lines = lines.slice(begin + 1, end > begin ? end : lines.length);
  return lines;
}

function parseApplyPatchText(patch: string): ApplyPatchChange[] {
  const lines = normalizePatchLines(patch);
  const changes: ApplyPatchChange[] = [];
  let index = 0;

  while (index < lines.length) {
    const line = (lines[index] ?? '').trim();
    if (line.startsWith('*** Add File: ')) {
      const path = line.slice('*** Add File: '.length).trim();
      index += 1;
      const content: string[] = [];
      while (index < lines.length) {
        const current = lines[index] ?? '';
        if (current.trim().startsWith('***')) break;
        if (current.startsWith('+')) content.push(current.slice(1));
        else if (current === '') content.push('');
        else break;
        index += 1;
      }
      if (path) changes.push({ kind: 'add', path, oldContent: '', newContent: content.join('\n'), sections: [] });
      continue;
    }
    if (line.startsWith('*** Delete File: ')) {
      const path = line.slice('*** Delete File: '.length).trim();
      if (path) changes.push({ kind: 'delete', path, oldContent: '', newContent: '', sections: [] });
      index += 1;
      continue;
    }
    if (line.startsWith('*** Update File: ')) {
      const path = line.slice('*** Update File: '.length).trim();
      index += 1;
      let movePath: string | undefined;
      if (index < lines.length && (lines[index] ?? '').trim().startsWith('*** Move to: ')) {
        movePath = (lines[index] ?? '').trim().slice('*** Move to: '.length).trim();
        index += 1;
      }
      const oldLines: string[] = [];
      const newLines: string[] = [];
      const sections: { oldLines: string[]; newLines: string[] }[] = [{ oldLines: [], newLines: [] }];
      const currentSection = () => sections[sections.length - 1]!;
      const pushLine = (oldLine: string | undefined, newLine: string | undefined) => {
        const section = currentSection();
        if (oldLine !== undefined) {
          oldLines.push(oldLine);
          section.oldLines.push(oldLine);
        }
        if (newLine !== undefined) {
          newLines.push(newLine);
          section.newLines.push(newLine);
        }
      };
      while (index < lines.length) {
        const current = lines[index] ?? '';
        if (current.trim() === '*** End of File') {
          index += 1;
          break;
        }
        if (current.trim().startsWith('***')) break;
        if (current === '@@' || current.startsWith('@@ ')) {
          const last = currentSection();
          if (last.oldLines.length > 0 || last.newLines.length > 0) sections.push({ oldLines: [], newLines: [] });
          index += 1;
          continue;
        }
        if (current === '') {
          pushLine('', '');
        } else if (current.startsWith('+')) {
          pushLine(undefined, current.slice(1));
        } else if (current.startsWith('-')) {
          pushLine(current.slice(1), undefined);
        } else if (current.startsWith(' ')) {
          pushLine(current.slice(1), current.slice(1));
        } else {
          pushLine(current, current);
        }
        index += 1;
      }
      if (!path) continue;
      const nonEmptySections = sections.filter((section) => section.oldLines.length > 0 || section.newLines.length > 0);
      changes.push({
        kind: 'update',
        path,
        movePath,
        oldContent: oldLines.join('\n'),
        newContent: newLines.join('\n'),
        sections: nonEmptySections.map((section) => ({
          oldContent: section.oldLines.length > 0 ? `${section.oldLines.join('\n')}\n` : '',
          newContent: section.newLines.length > 0 ? `${section.newLines.join('\n')}\n` : '',
        })),
      });
      continue;
    }
    index += 1;
  }

  return changes;
}

function modelFromPatchChange(change: ApplyPatchChange): DiffFileModel {
  const moved = change.kind === 'update' && Boolean(change.movePath) && change.movePath !== change.path;
  const status: DiffFileStatus =
    change.kind === 'add' ? 'added' : change.kind === 'delete' ? 'deleted' : moved ? 'renamed' : 'modified';
  const path = moved && change.movePath ? change.movePath : change.path;
  const oldPath = moved ? change.path : undefined;
  const emptyMessage = moved ? 'File renamed without changes' : undefined;
  const sections = change.sections.filter((section) => section.oldContent.length > 0 || section.newContent.length > 0);

  if (sections.length > 1) {
    const hunks: DiffHunkBlock[] = [];
    let additions = 0;
    let deletions = 0;
    let tooLarge = false;
    sections.forEach((section, index) => {
      if (index > 0) hunks.push({ header: 'Separate diff sections', lines: [] });
      if (section.oldContent.length > MAX_DIFF_CHARS || section.newContent.length > MAX_DIFF_CHARS) {
        tooLarge = true;
        hunks.push(tooLargeHunk(section.newContent));
        return;
      }
      const part = hunksFromContents(section.oldContent, section.newContent);
      additions += part.additions;
      deletions += part.deletions;
      hunks.push(...part.hunks);
    });
    return {
      path,
      oldPath,
      status,
      verb: verbForStatus(status, change.kind),
      additions,
      deletions,
      hunks,
      tooLarge,
      emptyMessage,
    };
  }

  if (sections.length === 1) {
    const section = sections[0]!;
    return modelFromContents(path, section.oldContent, section.newContent, status, oldPath, emptyMessage);
  }

  const model = modelFromContents(path, change.oldContent, change.newContent, status, oldPath, emptyMessage);
  return { ...model, verb: verbForStatus(status, change.kind) };
}

export function filesFromApplyPatchText(patch: string): DiffFileModel[] {
  return parseApplyPatchText(patch).map(modelFromPatchChange);
}

export function filesFromUnifiedDiff(patch: string, fallbackPath = 'unknown file'): DiffFileModel[] {
  if (patch.length > MAX_DIFF_CHARS) {
    return [
      {
        path: fallbackPath,
        status: 'modified',
        verb: 'Edit',
        additions: 0,
        deletions: 0,
        hunks: [tooLargeHunk('')],
        tooLarge: true,
      },
    ];
  }
  return parseUnifiedDiff(patch)
    .filter((file) => file.hunks.length > 0 || file.oldPath.length > 0 || file.newPath.length > 0)
    .map((file) => {
      const oldPath = file.oldPath;
      const newPath = file.newPath;
      let status: DiffFileStatus = 'modified';
      if (!oldPath && newPath) status = 'added';
      else if (oldPath && !newPath) status = 'deleted';
      else if (oldPath && newPath && oldPath !== newPath) status = 'renamed';
      const path = newPath || oldPath || fallbackPath;
      const hunks = file.hunks.map((hunk) => ({
        header: hunk.header,
        lines: hunk.lines.map((line) => ({
          sign: line.sign,
          text: line.text,
          oldLine: line.oldLine,
          newLine: line.newLine,
        })),
      }));
      return {
        path,
        oldPath: status === 'renamed' ? oldPath : undefined,
        status,
        verb: verbForStatus(status),
        additions: file.additions,
        deletions: file.deletions,
        hunks,
      };
    });
}

export function filesFromEditArguments(args: Record<string, unknown> | null): DiffFileModel[] {
  if (!args) return [];
  const path = readString(args, ['file_path', 'filePath', 'path', 'file', 'filename']) || 'unknown file';
  const oldString = readString(args, ['old_string', 'old_str', 'oldString', 'oldText', 'old_content']);
  const newString = readString(args, [
    'new_string',
    'new_str',
    'newString',
    'newText',
    'new_content',
    'content',
    'file_text',
  ]);
  if (oldString.length === 0 && newString.length === 0) return [];
  const status: DiffFileStatus = oldString.length === 0 ? 'added' : 'modified';
  const model = modelFromContents(path, oldString, newString, status);
  return model.hunks.length > 0 ? [model] : [];
}

function fallbackPath(args: Record<string, unknown> | null): string {
  return readString(args, ['file_path', 'filePath', 'path', 'file', 'filename']) || 'unknown file';
}

function patchTextFromArguments(args: Record<string, unknown> | null, message: ToolCardProps['message']): string {
  if (args) {
    for (const key of ['patch', 'input', 'diff', 'unified_diff']) {
      const value = args[key];
      if (typeof value === 'string' && value.trim().length > 0) return value;
    }
  }
  if (typeof message.arguments === 'string' && looksLikePatch(message.arguments)) return message.arguments;
  if (typeof message.content === 'string' && !args && looksLikePatch(message.content)) return message.content;
  return '';
}

function diffTextFromResult(result: unknown, depth = 0): string {
  if (typeof result === 'string') return looksLikePatch(result) ? result : '';
  if (result && typeof result === 'object' && !Array.isArray(result) && depth < 3) {
    const record = result as Record<string, unknown>;
    for (const key of ['diff', 'patch', 'unified_diff']) {
      const value = record[key];
      if (typeof value === 'string' && value.trim().length > 0) return value;
    }
    for (const key of ['output', 'content', 'text']) {
      const value = record[key];
      if (typeof value === 'string' && looksLikePatch(value)) return value;
    }
    if (record.result !== undefined && record.result !== result) return diffTextFromResult(record.result, depth + 1);
  }
  return '';
}

function resolveDiff(message: ToolCardProps['message']): { files: DiffFileModel[]; mode: 'patch' | 'edit' | 'unified' } {
  const args = readDiffArguments(message);
  const toolKey = normalizeToolName(message.toolName ?? '');
  const fallback = fallbackPath(args);

  const patchText = patchTextFromArguments(args, message);
  if (patchText) {
    const applied = filesFromApplyPatchText(patchText);
    if (applied.length > 0) return { files: applied, mode: 'patch' };
    const unified = filesFromUnifiedDiff(patchText, fallback);
    if (unified.length > 0) return { files: unified, mode: 'unified' };
  }

  const editFiles = filesFromEditArguments(args);
  if (editFiles.length > 0) return { files: editFiles, mode: 'edit' };

  let resultText = diffTextFromResult(message.result);
  if (!resultText && typeof message.result === 'string' && message.result.trim().startsWith('{')) {
    try {
      resultText = diffTextFromResult(JSON.parse(message.result));
    } catch {
      resultText = '';
    }
  }
  if (resultText) {
    const applied = filesFromApplyPatchText(resultText);
    if (applied.length > 0) return { files: applied, mode: 'patch' };
    const unified = filesFromUnifiedDiff(resultText, fallback);
    if (unified.length > 0) return { files: unified, mode: 'unified' };
  }

  const mode = PATCH_TOOL_NAMES.has(toolKey) ? 'patch' : EDIT_TOOL_NAMES.has(toolKey) ? 'edit' : 'unified';
  return { files: [], mode };
}

function displayPath(file: DiffFileModel): string {
  return file.oldPath ? `${file.oldPath} → ${file.path}` : file.path;
}

export function summarizeDiffFiles(files: DiffFileModel[]): { insertions: number; deletions: number } {
  let insertions = 0;
  let deletions = 0;
  for (const file of files) {
    insertions += file.additions;
    deletions += file.deletions;
  }
  return { insertions, deletions };
}

export function DiffHunkBlocks({
  hunks,
  filePath,
  emptyMessage = 'No diff',
}: {
  hunks: DiffHunkBlock[];
  filePath?: string;
  emptyMessage?: string;
}) {
  const [collapsed, setCollapsed] = useState<Set<number>>(() => new Set());

  if (hunks.length === 0) {
    return (
      <p className="px-3 py-2 text-body-ui leading-body-ui text-muted" data-testid="diff-no-content">
        {emptyMessage}
      </p>
    );
  }

  const toggle = (index: number) => {
    setCollapsed((previous) => {
      const next = new Set(previous);
      if (next.has(index)) next.delete(index);
      else next.add(index);
      return next;
    });
  };

  let rowIndex = 0;
  return (
    <div
      className="diff-content max-h-96 overflow-auto"
      data-testid="diff-tool-surface"
      data-selectable="true"
      data-wrap="on"
      style={DIFF_BLOCK_STYLE}
    >
      {hunks.map((hunk, hunkIndex) => {
        const headerRowIndex = rowIndex;
        rowIndex += 1;
        const rows: DiffRow[] = hunk.lines.map((line) => {
          const row: DiffRow = {
            row_index: rowIndex,
            kind: 'code_line',
            old_line: line.oldLine,
            new_line: line.newLine,
            sign: line.sign,
            text: line.text,
            file_path: filePath,
          };
          rowIndex += 1;
          return row;
        });
        return (
          <DiffHunkView
            key={`${hunkIndex}:${hunk.header}`}
            header={hunk.header}
            headerRowIndex={headerRowIndex}
            rows={rows}
            filePath={filePath}
            collapsed={collapsed.has(hunkIndex)}
            onToggleCollapse={() => toggle(hunkIndex)}
          />
        );
      })}
    </div>
  );
}

function SingleFileDiff({ file }: { file: DiffFileModel }) {
  return (
    <div data-testid="diff-tool-file" data-file-path={file.path} data-status={file.status}>
      <div
        data-testid="diff-tool-file-header"
        className="flex items-center gap-2 border-b border-muted bg-muted px-3 py-1.5 text-body-ui leading-body-ui text-muted"
      >
        <FileIcon size={12} className="shrink-0" />
        <span className="min-w-0 flex-1 truncate font-mono" title={displayPath(file)}>
          {displayPath(file)}
        </span>
      </div>
      <DiffHunkBlocks hunks={file.hunks} filePath={file.path} emptyMessage={file.emptyMessage} />
    </div>
  );
}

function MultiFileSection({ file }: { file: DiffFileModel }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="min-w-0" data-testid="diff-tool-file" data-file-path={file.path} data-status={file.status}>
      <button
        type="button"
        data-disclosure-row-button=""
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
        className={TRIGGER_CLASS}
      >
        <FileIcon size={12} className="shrink-0" />
        <span className="min-w-0 truncate" title={displayPath(file)}>
          {file.verb} {displayPath(file)}
        </span>
        <DiffStat insertions={file.additions} deletions={file.deletions} size="ui" />
        <ChevronRightIcon size={12} className={`ml-auto shrink-0 transition-transform ${open ? 'rotate-90' : ''}`} />
      </button>
      {open ? (
        <div className="mt-1 overflow-hidden rounded-medium border border-muted bg-default">
          <DiffHunkBlocks hunks={file.hunks} filePath={file.path} emptyMessage={file.emptyMessage} />
        </div>
      ) : null}
    </div>
  );
}

function diffErrorMessage(message: ToolCardProps['message'], result: ToolResultParts): string {
  if (result.error) return result.error;
  if (result.text && !isJsonText(result.text) && !looksLikePatch(result.text)) return result.text;
  if (typeof message.content === 'string') {
    const content = message.content.trim();
    if (content.length > 0 && !isJsonText(content) && !looksLikePatch(content)) return content;
  }
  return 'No error details';
}

export function DiffToolCard({ message, className }: ToolCardProps) {
  const [open, setOpen] = useState(false);
  const toolKey = normalizeToolName(message.toolName ?? '');
  const running = message.status === 'running' || message.status === 'streaming';
  const failed = message.status === 'failed' || message.status === 'error' || message.success === false;
  const { files } = resolveDiff(message);
  const result = readToolResult(message.result);
  const errorText = failed ? diffErrorMessage(message, result) : '';

  useEffect(() => {
    if (failed) setOpen(true);
  }, [failed]);

  const patchTool = PATCH_TOOL_NAMES.has(toolKey);
  const editTool = EDIT_TOOL_NAMES.has(toolKey);
  const testId = patchTool ? 'apply-patch-tool-call' : editTool ? 'edit-tool-call' : 'diff-tool-call';
  const announcement = patchTool || editTool
    ? files.length === 1 && files[0]!.status === 'added'
      ? 'file-create'
      : 'file-edit'
    : 'tool-call';

  let label: string;
  if (patchTool) {
    if (files.length === 1) label = `${files[0]!.verb} ${displayPath(files[0]!)}`;
    else if (files.length > 1) label = `${files.length} files edited`;
    else label = 'Apply patch';
  } else if (editTool) {
    if (files.length >= 1) {
      label = `${files[0]!.verb} ${displayPath(files[0]!)}`;
    } else {
      const args = readDiffArguments(message);
      const path = fallbackPath(args);
      const verb = toolKey === 'create' || toolKey === 'write' || toolKey === 'write_file' || toolKey === 'create_file' ? 'Create' : 'Edit';
      label = `${verb} ${path}`;
    }
  } else {
    label = 'View changes';
  }

  const { insertions: totalAdditions, deletions: totalDeletions } = summarizeDiffFiles(files);
  const showStat = !failed && !running && (totalAdditions > 0 || totalDeletions > 0);

  return (
    <div
      className={className}
      data-testid={testId}
      data-a11y-chat-announcement={announcement}
      data-tool-name={message.toolName ?? ''}
      data-tool-status={running ? 'running' : failed ? 'failed' : 'completed'}
    >
      <button
        type="button"
        data-testid="diff-tool-header"
        data-disclosure-row-button=""
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
        className={TRIGGER_CLASS}
      >
        <span className={`shrink-0 ${failed ? 'text-danger' : 'text-muted'}`}>
          {failed ? <ToolIcon size={12} /> : <FileIcon size={12} />}
        </span>
        <span className="min-w-0 truncate" title={files.length === 1 ? displayPath(files[0]!) : undefined}>
          {label}
        </span>
        {showStat ? <DiffStat insertions={totalAdditions} deletions={totalDeletions} size="ui" /> : null}
        {running ? <span className="shrink-0 text-disabled">…</span> : null}
        <ChevronRightIcon size={12} className={`ml-auto shrink-0 transition-transform ${open ? 'rotate-90' : ''}`} />
      </button>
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
          {!errorText && files.length === 1 ? <SingleFileDiff file={files[0]!} /> : null}
          {!errorText && files.length > 1 ? (
            <div
              className="ml-[6.5px] flex flex-col gap-2 border-l border-muted py-2 pl-4 pr-3"
              data-testid="diff-tool-files"
            >
              {files.map((file, index) => (
                <MultiFileSection key={`${file.oldPath ?? ''}:${file.path}:${index}`} file={file} />
              ))}
            </div>
          ) : null}
          {!errorText && files.length === 0 && running ? (
            <p className="px-3 py-2 text-body-ui leading-body-ui text-muted">Running...</p>
          ) : null}
          {!errorText && files.length === 0 && !running ? (
            <p className="px-3 py-2 text-body-ui leading-body-ui text-muted" data-testid="diff-no-content">
              No diff
            </p>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

export default DiffToolCard;
