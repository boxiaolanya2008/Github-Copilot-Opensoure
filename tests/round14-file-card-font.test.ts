import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { DIFF_ROW_HEIGHT, DiffLines, MAX_VISIBLE_DIFF_LINES } from '../frontend/src/features/conversation/WriteFileTool';
import { ToolCodeView, type DiffLine } from '../frontend/src/features/conversation/ToolCodeView';

const ROOT = fileURLToPath(new URL('..', import.meta.url));

function readSource(relativePath: string): string {
  return readFileSync(join(ROOT, relativePath), 'utf8').replace(/\r\n/g, '\n');
}

const writeSource = readSource('frontend/src/features/conversation/WriteFileTool.tsx');
const editSource = readSource('frontend/src/features/conversation/EditFileTool.tsx');
const codeViewSource = readSource('frontend/src/features/conversation/ToolCodeView.tsx');
const diffCardSource = readSource('frontend/src/features/conversation/DiffToolCard.tsx');

describe('R14 file card code font', () => {
  it('renders DiffLines at 12px with an 18px row rhythm and a scaled line number gutter', () => {
    expect(DIFF_ROW_HEIGHT).toBe(18);
    const html = renderToStaticMarkup(
      createElement(DiffLines, {
        rows: [
          { type: 'add', text: '<div>hi</div>', newLineNumber: 1, tokens: [{ type: 'plain', value: '<div>hi</div>' }] },
          { type: 'del', text: 'old line', oldLineNumber: 2, tokens: [{ type: 'plain', value: 'old line' }] },
          { type: 'context', text: 'keep', oldLineNumber: 3, newLineNumber: 2 },
        ],
      }),
    );
    expect(html).toContain('font-mono');
    expect(html).toContain('font-size:12px');
    expect(html).toContain('line-height:18px');
    expect(html).toContain('height:18');
    expect(html).toContain('leading-[18px]');
    expect(html).toContain('w-9');
    expect(html).not.toContain('w-10');
    expect(html).toContain('data-diff-line="add"');
    expect(html).toContain('data-diff-new-line="1"');
    expect(html).toContain('data-diff-old-line="2"');
    expect(html).toContain('&lt;div&gt;hi&lt;/div&gt;');
  });

  it('keeps the Show full diff clamp tied to the compact row height', () => {
    expect(MAX_VISIBLE_DIFF_LINES).toBe(200);
    expect(writeSource).toContain('maxHeight: MAX_VISIBLE_DIFF_LINES * DIFF_ROW_HEIGHT');
    expect(writeSource).not.toContain('MAX_VISIBLE_DIFF_LINES * 20');
    expect(editSource).toContain('maxHeight: MAX_VISIBLE_DIFF_LINES * DIFF_ROW_HEIGHT');
    expect(editSource).not.toContain('MAX_VISIBLE_DIFF_LINES * 20');
  });

  it('sizes WriteFileTool and EditFileTool card headers to 13px and keeps copy/stats controls', () => {
    const headerClass = 'items-center gap-1.5 text-muted text-body-ui leading-body-ui';
    expect(writeSource).toContain(headerClass);
    expect(editSource).toContain(headerClass);
    expect(writeSource).toContain('data-testid="write-copy-button"');
    expect(writeSource).toContain('<CopyIcon size={12}');
    expect(writeSource).toContain('<DiffStat insertions={rows.length} deletions={0}');
    expect(editSource).toContain('text-body-ui leading-body-ui shrink-0');
    expect(writeSource).toContain('Show full diff');
    expect(editSource).toContain('Show full diff');
  });

  it('renders ToolCodeView code and diff rows at 12px/18px with compact gutters', () => {
    const codeHtml = renderToStaticMarkup(createElement(ToolCodeView, { code: 'const a = 1;', language: 'ts', showLineNumbers: true }));
    expect(codeHtml).toContain('font-size:12px');
    expect(codeHtml).toContain('line-height:18px');
    expect(codeHtml).toContain('width:36px');
    expect(codeHtml).toContain('min-height:18px');

    const diffLines: DiffLine[] = [
      { type: 'hunk', text: '@@ -1,1 +1,1 @@' },
      { type: 'del', text: 'old', oldLineNumber: 1 },
      { type: 'add', text: 'new', newLineNumber: 1 },
    ];
    const diffHtml = renderToStaticMarkup(createElement(ToolCodeView, { diffLines }));
    expect(diffHtml).toContain('--diff-gutter-old:36px');
    expect(diffHtml).toContain('--diff-gutter-new:36px');
    expect(diffHtml).toContain('line-height:18px');
    expect(diffHtml).toContain('diff-cell diff-cell-text');
    expect(codeViewSource).not.toContain('lineHeight: \'20px\'');
  });

  it('keeps DiffToolCard headers at 13px and scales its diff gutters through CSS variables', () => {
    expect(diffCardSource).toContain("className=\"diff-content max-h-96 overflow-auto\"");
    expect(diffCardSource).toContain("'--diff-gutter-old': '36px'");
    expect(diffCardSource).toContain("'--diff-gutter-new': '36px'");
    expect(diffCardSource).toContain('style={DIFF_BLOCK_STYLE}');
    expect(diffCardSource).toContain('px-3 py-1.5 text-body-ui leading-body-ui text-muted');
    expect(diffCardSource).toContain('<DiffStat insertions={totalAdditions} deletions={totalDeletions} size="ui"');
  });

  it('keeps streaming diff append and disclosure wiring intact in WriteFileTool and EditFileTool', () => {
    expect(writeSource).toContain('partialArguments');
    expect(writeSource).toMatch(/setOpen\(true\)/);
    expect(writeSource).toContain('scrollTop = element.scrollHeight');
    expect(editSource).toContain('computeDiffRows');
    expect(editSource).toContain('scrollTop = element.scrollHeight');
    expect(writeSource).toContain('transition-[grid-template-rows]');
    expect(editSource).toContain('transition-[grid-template-rows]');
  });
});
