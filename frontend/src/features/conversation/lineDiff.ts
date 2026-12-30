export interface DiffLine {
  type: 'add' | 'del' | 'context' | 'hunk';
  text: string;
  oldLineNumber?: number;
  newLineNumber?: number;
}

export interface LineDiffOptions {
  /** Number of unchanged lines kept around each change group. When set, unchanged gaps are dropped and `@@` hunk headers are emitted. */
  contextLines?: number;
  oldStartLine?: number;
  newStartLine?: number;
  /** Maximum Myers edit distance before falling back to whole-file replacement. */
  maxEditDistance?: number;
}

export interface DiffStats {
  added: number;
  removed: number;
}

export interface StreamingDiffResult {
  lines: DiffLine[];
  stats: DiffStats;
}

const MAX_DIFF_CHARS = 1_000_000;
const DEFAULT_MAX_EDIT_DISTANCE = 1000;
const HUNK_HEADER_PREFIX = '@@ ';

type EditType = 'equal' | 'del' | 'add';

interface Edit {
  type: EditType;
  text: string;
}

export function splitDiffLines(text: string): string[] {
  if (text.length === 0) return [];
  const normalized = text.replace(/\r\n?/g, '\n');
  const lines = normalized.split('\n');
  if (lines.length > 0 && lines[lines.length - 1] === '') lines.pop();
  return lines;
}

function myersDiff(a: string[], b: string[], maxEditDistance: number): Edit[] | null {
  const n = a.length;
  const m = b.length;
  if (n === 0) return b.map((text) => ({ type: 'add', text }));
  if (m === 0) return a.map((text) => ({ type: 'del', text }));

  const limit = Math.min(n + m, maxEditDistance);
  const offset = limit + 1;
  const v = new Int32Array(2 * limit + 3);
  const trace: Int32Array[] = [];
  let foundAt = -1;

  for (let d = 0; d <= limit; d += 1) {
    trace.push(v.slice());
    for (let k = -d; k <= d; k += 2) {
      const fromDown = k === -d || (k !== d && v[offset + k - 1] < v[offset + k + 1]);
      let x = fromDown ? v[offset + k + 1] : v[offset + k - 1] + 1;
      let y = x - k;
      while (x < n && y < m && a[x] === b[y]) {
        x += 1;
        y += 1;
      }
      v[offset + k] = x;
      if (x >= n && y >= m) {
        foundAt = d;
        break;
      }
    }
    if (foundAt >= 0) break;
  }

  if (foundAt < 0) return null;

  const reversed: Edit[] = [];
  let x = n;
  let y = m;
  for (let d = foundAt; d > 0; d -= 1) {
    const previous = trace[d];
    const k = x - y;
    const fromDown = k === -d || (k !== d && previous[offset + k - 1] < previous[offset + k + 1]);
    const prevK = fromDown ? k + 1 : k - 1;
    const prevX = previous[offset + prevK];
    const prevY = prevX - prevK;
    while (x > prevX && y > prevY) {
      x -= 1;
      y -= 1;
      reversed.push({ type: 'equal', text: a[x] });
    }
    if (x === prevX) {
      y -= 1;
      reversed.push({ type: 'add', text: b[y] });
    } else {
      x -= 1;
      reversed.push({ type: 'del', text: a[x] });
    }
  }
  while (x > 0 && y > 0) {
    x -= 1;
    y -= 1;
    reversed.push({ type: 'equal', text: a[x] });
  }
  while (x > 0) {
    x -= 1;
    reversed.push({ type: 'del', text: a[x] });
  }
  while (y > 0) {
    y -= 1;
    reversed.push({ type: 'add', text: b[y] });
  }
  reversed.reverse();
  return reversed;
}

function replacementEdits(a: string[], b: string[]): Edit[] {
  const edits: Edit[] = [];
  for (const text of a) edits.push({ type: 'del', text });
  for (const text of b) edits.push({ type: 'add', text });
  return edits;
}

function numberedLines(edits: Edit[], oldStart: number, newStart: number): DiffLine[] {
  let oldLine = oldStart;
  let newLine = newStart;
  return edits.map((edit) => {
    if (edit.type === 'equal') {
      const line: DiffLine = { type: 'context', text: edit.text, oldLineNumber: oldLine, newLineNumber: newLine };
      oldLine += 1;
      newLine += 1;
      return line;
    }
    if (edit.type === 'del') {
      const line: DiffLine = { type: 'del', text: edit.text, oldLineNumber: oldLine };
      oldLine += 1;
      return line;
    }
    const line: DiffLine = { type: 'add', text: edit.text, newLineNumber: newLine };
    newLine += 1;
    return line;
  });
}

function formatRange(start: number, count: number): string {
  return count === 1 ? String(start) : `${start},${count}`;
}

function buildHunkedLines(lines: DiffLine[], contextLines: number): DiffLine[] {
  const changed: number[] = [];
  lines.forEach((line, index) => {
    if (line.type === 'add' || line.type === 'del') changed.push(index);
  });
  if (changed.length === 0) return [];

  const context = Math.max(0, Math.floor(contextLines));
  const groups: Array<{ first: number; last: number }> = [];
  for (const index of changed) {
    const last = groups[groups.length - 1];
    if (last && index - last.last <= context * 2 + 1) last.last = index;
    else groups.push({ first: index, last: index });
  }

  const result: DiffLine[] = [];
  for (const group of groups) {
    const start = Math.max(0, group.first - context);
    const end = Math.min(lines.length, group.last + context + 1);
    const slice = lines.slice(start, end);
    const oldCount = slice.filter((line) => line.oldLineNumber !== undefined).length;
    const newCount = slice.filter((line) => line.newLineNumber !== undefined).length;
    const firstOld = slice.find((line) => line.oldLineNumber !== undefined);
    const firstNew = slice.find((line) => line.newLineNumber !== undefined);
    const oldBefore = lines.slice(0, start).filter((line) => line.oldLineNumber !== undefined).length;
    const newBefore = lines.slice(0, start).filter((line) => line.newLineNumber !== undefined).length;
    const oldStart = firstOld?.oldLineNumber ?? oldBefore;
    const newStart = firstNew?.newLineNumber ?? newBefore;
    result.push({
      type: 'hunk',
      text: `${HUNK_HEADER_PREFIX}-${formatRange(oldStart, oldCount)} +${formatRange(newStart, newCount)} @@`,
    });
    for (const line of slice) result.push(line);
  }
  return result;
}

export function computeLineDiff(oldText: string, newText: string, options: LineDiffOptions = {}): DiffLine[] {
  const oldStart = options.oldStartLine ?? 1;
  const newStart = options.newStartLine ?? 1;

  if (oldText.length > MAX_DIFF_CHARS || newText.length > MAX_DIFF_CHARS) {
    const fallback: DiffLine[] = [
      { type: 'context', text: 'Diff too large; showing new content only' },
      ...splitDiffLines(newText).map((text, index) => ({
        type: 'context' as const,
        text,
        newLineNumber: newStart + index,
      })),
    ];
    return fallback;
  }

  const a = splitDiffLines(oldText);
  const b = splitDiffLines(newText);
  if (a.length === 0 && b.length === 0) return [];

  const maxEditDistance = options.maxEditDistance ?? DEFAULT_MAX_EDIT_DISTANCE;
  const edits = myersDiff(a, b, maxEditDistance) ?? replacementEdits(a, b);
  const lines = numberedLines(edits, oldStart, newStart);

  if (options.contextLines === undefined) return lines;
  return buildHunkedLines(lines, options.contextLines);
}

export function countDiffStats(lines: DiffLine[]): DiffStats {
  let added = 0;
  let removed = 0;
  for (const line of lines) {
    if (line.type === 'add') added += 1;
    else if (line.type === 'del') removed += 1;
  }
  return { added, removed };
}

export function computeStreamingDiff(previousLines: string[], partialNewText: string): StreamingDiffResult {
  const currentLines = splitDiffLines(partialNewText);
  const lines: DiffLine[] = [];
  for (let index = 0; index < previousLines.length; index += 1) {
    lines.push({ type: 'add', text: previousLines[index], newLineNumber: index + 1 });
  }
  for (let index = previousLines.length; index < currentLines.length; index += 1) {
    lines.push({ type: 'add', text: currentLines[index], newLineNumber: index + 1 });
  }
  return { lines, stats: { added: lines.length, removed: 0 } };
}
