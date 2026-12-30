import { describe, expect, it } from 'vitest';
import {
  computeLineDiff,
  computeStreamingDiff,
  countDiffStats,
  type DiffLine,
} from '../frontend/src/features/conversation/lineDiff';

function signs(lines: DiffLine[]): string[] {
  return lines.map((line) => {
    if (line.type === 'add') return `+${line.text}`;
    if (line.type === 'del') return `-${line.text}`;
    if (line.type === 'hunk') return line.text;
    return ` ${line.text}`;
  });
}

describe('computeLineDiff', () => {
  it('returns no lines when both sides are empty', () => {
    expect(computeLineDiff('', '')).toEqual([]);
    expect(countDiffStats([])).toEqual({ added: 0, removed: 0 });
  });

  it('marks every line of a new file as add', () => {
    const lines = computeLineDiff('', 'alpha\nbeta\ngamma\n');
    expect(lines).toEqual([
      { type: 'add', text: 'alpha', newLineNumber: 1 },
      { type: 'add', text: 'beta', newLineNumber: 2 },
      { type: 'add', text: 'gamma', newLineNumber: 3 },
    ]);
    expect(countDiffStats(lines)).toEqual({ added: 3, removed: 0 });
  });

  it('marks every line of a deleted file as del', () => {
    const lines = computeLineDiff('one\ntwo', '');
    expect(lines).toEqual([
      { type: 'del', text: 'one', oldLineNumber: 1 },
      { type: 'del', text: 'two', oldLineNumber: 2 },
    ]);
    expect(countDiffStats(lines)).toEqual({ added: 0, removed: 2 });
  });

  it('keeps unchanged content as context with both line numbers', () => {
    const lines = computeLineDiff('a\nb\nc', 'a\nb\nc');
    expect(signs(lines)).toEqual([' a', ' b', ' c']);
    expect(lines[0]).toEqual({ type: 'context', text: 'a', oldLineNumber: 1, newLineNumber: 1 });
    expect(lines[2]).toEqual({ type: 'context', text: 'c', oldLineNumber: 3, newLineNumber: 3 });
    expect(countDiffStats(lines)).toEqual({ added: 0, removed: 0 });
  });

  it('emits pure additions at the start, middle and end', () => {
    expect(signs(computeLineDiff('b\nc', 'a\nb\nc'))).toEqual(['+a', ' b', ' c']);
    expect(signs(computeLineDiff('a\nc', 'a\nb\nc'))).toEqual([' a', '+b', ' c']);
    expect(signs(computeLineDiff('a\nb', 'a\nb\nc'))).toEqual([' a', ' b', '+c']);
  });

  it('emits deletions', () => {
    expect(signs(computeLineDiff('a\nb\nc', 'a\nc'))).toEqual([' a', '-b', ' c']);
    expect(signs(computeLineDiff('a\nb\nc', 'b\nc'))).toEqual(['-a', ' b', ' c']);
  });

  it('represents modifications as del followed by add', () => {
    const lines = computeLineDiff('a\nold\nc', 'a\nnew\nc');
    expect(signs(lines)).toEqual([' a', '-old', '+new', ' c']);
    expect(lines[1]).toEqual({ type: 'del', text: 'old', oldLineNumber: 2 });
    expect(lines[2]).toEqual({ type: 'add', text: 'new', newLineNumber: 2 });
    expect(countDiffStats(lines)).toEqual({ added: 1, removed: 1 });
  });

  it('handles mixed changes and keeps numbering continuous', () => {
    const oldText = 'line1\nline2\nline3\nline4\nline5\nline6';
    const newText = 'line1\ninserted\nline2\nline4\nchanged\nline6\nappended';
    const lines = computeLineDiff(oldText, newText);
    expect(signs(lines)).toEqual([
      ' line1',
      '+inserted',
      ' line2',
      '-line3',
      ' line4',
      '-line5',
      '+changed',
      ' line6',
      '+appended',
    ]);
    let oldNo = 0;
    let newNo = 0;
    for (const line of lines) {
      if (line.oldLineNumber !== undefined) {
        oldNo += 1;
        expect(line.oldLineNumber).toBe(oldNo);
      }
      if (line.newLineNumber !== undefined) {
        newNo += 1;
        expect(line.newLineNumber).toBe(newNo);
      }
    }
    expect(oldNo).toBe(6);
    expect(newNo).toBe(7);
    expect(countDiffStats(lines)).toEqual({ added: 3, removed: 2 });
  });

  it('normalizes CRLF and ignores a trailing newline', () => {
    expect(signs(computeLineDiff('a\r\nb\r\n', 'a\nb'))).toEqual([' a', ' b']);
  });

  it('supports custom start line numbers', () => {
    const lines = computeLineDiff('a\nb', 'a\nc', { oldStartLine: 10, newStartLine: 20 });
    expect(lines).toEqual([
      { type: 'context', text: 'a', oldLineNumber: 10, newLineNumber: 20 },
      { type: 'del', text: 'b', oldLineNumber: 11 },
      { type: 'add', text: 'c', newLineNumber: 21 },
    ]);
  });

  it('groups changes into hunks with context lines and @@ headers', () => {
    const oldText = Array.from({ length: 20 }, (_, i) => `l${i + 1}`).join('\n');
    const newLines = oldText.split('\n');
    newLines[2] = 'changed-3';
    newLines[16] = 'changed-17';
    const lines = computeLineDiff(oldText, newLines.join('\n'), { contextLines: 1 });
    expect(lines[0]).toEqual({ type: 'hunk', text: '@@ -2,3 +2,3 @@' });
    expect(signs(lines)).toEqual([
      '@@ -2,3 +2,3 @@',
      ' l2',
      '-l3',
      '+changed-3',
      ' l4',
      '@@ -16,3 +16,3 @@',
      ' l16',
      '-l17',
      '+changed-17',
      ' l18',
    ]);
    expect(countDiffStats(lines)).toEqual({ added: 2, removed: 2 });
  });

  it('emits a hunk header for a new file when context grouping is requested', () => {
    const lines = computeLineDiff('', 'a\nb', { contextLines: 3 });
    expect(lines[0]).toEqual({ type: 'hunk', text: '@@ -0,0 +1,2 @@' });
    expect(signs(lines.slice(1))).toEqual(['+a', '+b']);
  });

  it('emits nothing when context grouping finds no changes', () => {
    expect(computeLineDiff('a\nb', 'a\nb', { contextLines: 3 })).toEqual([]);
  });

  it('handles large texts without quadratic blowup', () => {
    const size = 3000;
    const oldLines = Array.from({ length: size }, (_, i) => `old ${i}`);
    const newLines = [...oldLines];
    newLines[1500] = 'changed middle';
    const lines = computeLineDiff(oldLines.join('\n'), newLines.join('\n'));
    expect(countDiffStats(lines)).toEqual({ added: 1, removed: 1 });
    expect(lines.filter((line) => line.type === 'context')).toHaveLength(size - 1);
  });

  it('falls back to whole-file replacement beyond maxEditDistance', () => {
    const oldText = 'a\nb\nc\nd';
    const newText = 'w\nx\ny\nz';
    const lines = computeLineDiff(oldText, newText, { maxEditDistance: 1 });
    expect(countDiffStats(lines)).toEqual({ added: 4, removed: 4 });
    expect(signs(lines)).toEqual(['-a', '-b', '-c', '-d', '+w', '+x', '+y', '+z']);
  });

  it('falls back to new content only when inputs exceed the size guard', () => {
    const huge = `${'x'.repeat(1_000_001)}\nsecond`;
    const lines = computeLineDiff('old', huge);
    expect(lines[0]).toEqual({ type: 'context', text: 'Diff too large; showing new content only' });
    expect(lines.slice(1).every((line) => line.type === 'context')).toBe(true);
    expect(lines[1]?.newLineNumber).toBe(1);
    expect(countDiffStats(lines)).toEqual({ added: 0, removed: 0 });
  });
});

describe('computeStreamingDiff', () => {
  it('returns all lines as additions for an empty previous prefix', () => {
    const result = computeStreamingDiff([], 'a\nb\n');
    expect(result.lines).toEqual([
      { type: 'add', text: 'a', newLineNumber: 1 },
      { type: 'add', text: 'b', newLineNumber: 2 },
    ]);
    expect(result.stats).toEqual({ added: 2, removed: 0 });
  });

  it('keeps previously displayed lines stable and appends new lines in order', () => {
    const first = computeStreamingDiff([], 'alpha\nbeta\n');
    expect(signs(first.lines)).toEqual(['+alpha', '+beta']);

    const second = computeStreamingDiff(['alpha', 'beta'], 'alpha\nbeta\ngamma\n');
    expect(second.lines.slice(0, 2)).toEqual(first.lines);
    expect(second.lines[2]).toEqual({ type: 'add', text: 'gamma', newLineNumber: 3 });
    expect(second.stats).toEqual({ added: 3, removed: 0 });

    const third = computeStreamingDiff(['alpha', 'beta', 'gamma'], 'alpha\nbeta\ngamma\ndelta');
    expect(third.lines.slice(0, 3)).toEqual(second.lines);
    expect(third.stats).toEqual({ added: 4, removed: 0 });
  });

  it('does not drop or reorder frozen lines when the partial text is unchanged', () => {
    const previous = ['one', 'two'];
    const result = computeStreamingDiff(previous, 'one\ntwo\n');
    expect(result.lines.map((line) => line.text)).toEqual(['one', 'two']);
    expect(result.stats.added).toBe(2);
  });
});
