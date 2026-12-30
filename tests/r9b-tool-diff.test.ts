import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { DiffStat } from '../frontend/src/features/diff/DiffStat';
import {
  filesFromApplyPatchText,
  parsePartialArguments,
  summarizeDiffFiles,
} from '../frontend/src/features/conversation/DiffToolCard';
import {
  diffStatsFromText,
  resolveFileChangeCounts,
} from '../frontend/src/features/conversation/FileChangesTool';
import type { ConversationMessage } from '../frontend/src/features/conversation/types';

const ROOT = fileURLToPath(new URL('..', import.meta.url));

function readSource(relativePath: string): string {
  return readFileSync(join(ROOT, relativePath), 'utf8').replace(/\r\n/g, '\n');
}

function addFilePatch(path: string, lineCount: number): string {
  const lines = Array.from({ length: lineCount }, (_, index) => `+line ${index + 1}`);
  return ['*** Begin Patch', `*** Add File: ${path}`, ...lines, '*** End Patch'].join('\n');
}

function toolMessage(partial: Partial<ConversationMessage>): ConversationMessage {
  return {
    id: 'msg-tool',
    role: 'tool',
    content: '',
    kind: 'tool_call',
    status: 'completed',
    ...partial,
  };
}

describe('DiffStat rendering', () => {
  it('renders only +N for create-style stats', () => {
    const html = renderToStaticMarkup(createElement(DiffStat, { insertions: 93, deletions: 0, size: 'ui' }));
    expect(html).toContain('+93');
    expect(html).not.toContain('diff-stat-deletions');
    expect(html).toContain('text-success');
    expect(html).toContain('text-body-ui');
    expect(html).not.toContain('text-danger');
    expect(html).toContain('data-testid="diff-stat"');
  });

  it('renders both +insertions and -deletions for edits', () => {
    const html = renderToStaticMarkup(createElement(DiffStat, { insertions: 12, deletions: 3 }));
    expect(html).toContain('+12');
    expect(html).toContain('-3');
    expect(html).toContain('text-success');
    expect(html).toContain('text-danger');
    expect(html).toContain('text-body-small');
  });

  it('renders nothing when both counts are zero', () => {
    expect(renderToStaticMarkup(createElement(DiffStat, { insertions: 0, deletions: 0 }))).toBe('');
  });

  it('keeps backward-compatible props while accepting added/removed aliases', () => {
    const legacy = renderToStaticMarkup(
      createElement(DiffStat, { insertions: 5, deletions: 1, size: 'ui', className: 'shrink-0' }),
    );
    const aliased = renderToStaticMarkup(createElement(DiffStat, { added: 5, removed: 1, size: 'ui', className: 'shrink-0' }));
    expect(aliased).toBe(legacy);
    expect(legacy).toContain('shrink-0');
  });
});

describe('diff stats for tool diff cards', () => {
  it('reports Create +93 for a 93-line Add File patch', () => {
    const files = filesFromApplyPatchText(addFilePatch('index.html', 93));
    expect(files).toHaveLength(1);
    expect(files[0]).toMatchObject({ path: 'index.html', status: 'added', verb: 'Create', additions: 93, deletions: 0 });
    expect(summarizeDiffFiles(files)).toEqual({ insertions: 93, deletions: 0 });
  });

  it('sums additions and deletions across updated files', () => {
    const patch = [
      '*** Begin Patch',
      '*** Update File: src/app.ts',
      '@@',
      '-const a = 1;',
      '+const a = 2;',
      '+const b = 3;',
      '*** End Patch',
    ].join('\n');
    const files = filesFromApplyPatchText(patch);
    expect(files[0]).toMatchObject({ verb: 'Edit', additions: 2, deletions: 1 });
    expect(summarizeDiffFiles(files)).toEqual({ insertions: 2, deletions: 1 });
  });

  it('counts stats from unified diff, overview text and JSON results', () => {
    const unified = ['--- a/src/a.ts', '+++ b/src/a.ts', '@@ -1,2 +1,3 @@', ' const a = 1;', '-const b = 2;', '+const b = 20;', '+const c = 3;'].join('\n');
    expect(diffStatsFromText(unified)).toEqual({ insertions: 2, deletions: 1 });

    const overview = ['changed_files_total: 2', 'commit_log:', 'abc123 fix', 'diff_stat:', 'a.ts | 10 ++++++', 'b.ts | 3 ---'].join(
      '\n',
    );
    expect(diffStatsFromText(overview)).toEqual({ insertions: 10, deletions: 3 });

    const summary = '2 files changed, 7 insertions(+), 4 deletions(-)';
    expect(diffStatsFromText(summary)).toEqual({ insertions: 7, deletions: 4 });

    const jsonCounts = resolveFileChangeCounts(
      toolMessage({ result: JSON.stringify({ insertions: 8, deletions: 2, changed_files: ['a.ts', 'b.ts'] }) }),
    );
    expect(jsonCounts).toEqual({ commits: 0, files: 2, insertions: 8, deletions: 2 });

    const entries = resolveFileChangeCounts(
      toolMessage({ result: { changed_files: [{ path: 'a.ts', additions: 5, deletions: 1 }], commits: [] } }),
    );
    expect(entries).toEqual({ commits: 0, files: 1, insertions: 5, deletions: 1 });
  });

  it('resolves +93 from a patch result for FileChangesTool', () => {
    const counts = resolveFileChangeCounts(
      toolMessage({ toolName: 'file_changes', result: { output: addFilePatch('index.html', 93) } }),
    );
    expect(counts).toEqual({ commits: 0, files: 1, insertions: 93, deletions: 0 });
  });

  it('parses streamed partial apply_patch arguments', () => {
    const partial = '{"input":"*** Begin Patch\\n*** Add File: index.html\\n+<div>\\n+</div>\\n*** End Patch"';
    const args = parsePartialArguments(partial);
    expect(args?.input).toBe('*** Begin Patch\n*** Add File: index.html\n+<div>\n+</div>\n*** End Patch');
    const files = filesFromApplyPatchText(String(args?.input ?? ''));
    expect(summarizeDiffFiles(files)).toEqual({ insertions: 2, deletions: 0 });
  });
});

describe('diff card header structure', () => {
  const diffCard = readSource('frontend/src/features/conversation/DiffToolCard.tsx');
  const fileChanges = readSource('frontend/src/features/conversation/FileChangesTool.tsx');

  it('renders DiffStat in the DiffToolCard header and not in the inner file header', () => {
    const headerStart = diffCard.indexOf('data-testid="diff-tool-header"');
    expect(headerStart).toBeGreaterThan(-1);
    const headerEnd = diffCard.indexOf('</button>', headerStart);
    const header = diffCard.slice(headerStart, headerEnd);
    expect(header).toContain('data-disclosure-row-button=""');
    expect(header).toContain('<DiffStat');
    expect(header).toContain('totalAdditions');
    expect(header).toContain('totalDeletions');
    expect(header).toContain('aria-expanded={open}');

    const fileHeaderStart = diffCard.indexOf('data-testid="diff-tool-file-header"');
    expect(fileHeaderStart).toBeGreaterThan(-1);
    const fileHeader = diffCard.slice(fileHeaderStart, diffCard.indexOf('</div>', fileHeaderStart));
    expect(fileHeader).not.toContain('DiffStat');
  });

  it('keeps a single disclosure control in the DiffToolCard header with no duplicate copy button', () => {
    expect(diffCard).not.toContain('CopyIcon');
    expect(diffCard).not.toContain('write-copy-button');
    expect(diffCard).not.toContain('tool-card-copy');
    const disclosureCount = diffCard.match(/data-disclosure-row-button=""/g)?.length ?? 0;
    expect(disclosureCount).toBe(2);
    expect(diffCard).toContain('parsePartialArguments');
    expect(diffCard).toContain('readDiffArguments');
  });

  it('renders DiffStat in the FileChangesTool header without an extra copy control', () => {
    const headerStart = fileChanges.indexOf('data-testid="file-changes-header"');
    expect(headerStart).toBeGreaterThan(-1);
    const header = fileChanges.slice(headerStart);
    expect(header).toContain('<DiffStat');
    expect(header).toContain('insertions={counts.insertions}');
    expect(header).toContain('deletions={counts.deletions}');
    expect(fileChanges).not.toContain('CopyIcon');
    expect(fileChanges).not.toContain('write-copy-button');
    expect(fileChanges).not.toContain('tool-card-copy');
    expect(fileChanges).not.toMatch(/<button/);
  });

  it('keeps the R8 streaming diff cards intact', () => {
    const writePath = 'frontend/src/features/conversation/WriteFileTool.tsx';
    const editPath = 'frontend/src/features/conversation/EditFileTool.tsx';
    expect(existsSync(join(ROOT, writePath))).toBe(true);
    expect(existsSync(join(ROOT, editPath))).toBe(true);
    const write = readSource(writePath);
    const edit = readSource(editPath);
    expect(write).toContain('partialArguments');
    expect(write).toMatch(/streaming/i);
    expect(edit).toContain('partialArguments');
    expect(edit).toMatch(/streaming/i);
    expect(edit).toContain('DiffLines');
  });
});
