import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const ROOT = fileURLToPath(new URL('../', import.meta.url));

function read(rel: string): string {
  return readFileSync(join(ROOT, rel), 'utf8').replace(/\r\n/g, '\n');
}

const LIST_VIEW = 'frontend/src/features/pullRequests/PullRequestListView.tsx';
const PULLS_PAGE = 'frontend/src/pages/PullsPage.tsx';
const STYLE_DIR = 'frontend/src/styles/original';

const listView = read(LIST_VIEW);
const pullsPage = read(PULLS_PAGE);
const css = readdirSync(join(ROOT, STYLE_DIR))
  .filter((file) => file.endsWith('.css'))
  .map((file) => read(`${STYLE_DIR}/${file}`))
  .join('\n');

function openingTagWithTestId(source: string, testId: string): string {
  const attrIndex = source.indexOf(`data-testid="${testId}"`);
  expect(attrIndex, `missing data-testid="${testId}"`).toBeGreaterThanOrEqual(0);
  const start = source.lastIndexOf('<', attrIndex);
  const end = source.indexOf('>', attrIndex);
  return source.slice(start, end + 1);
}

function classTokens(tag: string): string[] {
  const match = /className="([^"]+)"/.exec(tag);
  return match ? match[1].split(/\s+/).filter(Boolean) : [];
}

function cssDefinesClass(token: string): boolean {
  const escaped = token.replace(/[^a-zA-Z0-9_-]/g, (char) => `\\${char}`);
  return css.includes(`.${escaped}`);
}

describe('R9-C-01 Pull requests list layout', () => {
  it('partitions header, toolbar, search, state tabs and presets with stable test ids', () => {
    for (const testId of [
      'pr-list-page',
      'pr-list-header',
      'pr-list-header-actions',
      'pr-list-toolbar',
      'pr-list-toolbar-row',
      'pr-list-search-form',
      'pr-list-search-input',
      'pr-list-state-tabs',
      'pr-list-presets',
      'pr-list-content',
    ]) {
      expect(listView, `missing data-testid="${testId}"`).toContain(`data-testid="${testId}"`);
    }
    expect(listView).toContain('data-testid={`pr-state-tab-${tab.value}`}');
    expect(listView).toContain('data-testid={`pr-list-preset-');
  });

  it('keeps the regression markers required by the round-9 contract', () => {
    expect(listView).toContain('role="tablist"');
    expect(listView).toContain('placeholder="Search pull requests…"');
    expect(listView).toContain('aria-label="Search pull requests"');
    expect(listView).toContain('role="tab"');
    expect(listView).toContain('aria-selected=');
  });

  it('renders all four state tabs in order Open / Closed / Merged / All', () => {
    const block = listView.slice(listView.indexOf('const STATE_TABS'), listView.indexOf('];', listView.indexOf('const STATE_TABS')));
    const pairs = [...block.matchAll(/\{ value: '([a-z]+)', label: '([A-Za-z]+)' \}/g)];
    const values = pairs.map((match) => match[1]);
    const labels = pairs.map((match) => match[2]);
    expect(values).toEqual(['open', 'closed', 'merged', 'all']);
    expect(labels).toEqual(['Open', 'Closed', 'Merged', 'All']);
  });

  it('never positions the header, toolbar, search form or tab strip with overlay positioning', () => {
    const layoutIds = [
      'pr-list-header',
      'pr-list-header-actions',
      'pr-list-toolbar',
      'pr-list-toolbar-row',
      'pr-list-search-form',
      'pr-list-state-tabs',
      'pr-list-presets',
      'pr-list-content',
    ];
    for (const testId of layoutIds) {
      const tokens = classTokens(openingTagWithTestId(listView, testId));
      const overlayTokens = tokens.filter((token) =>
        /^(absolute|fixed|sticky|inset|top-|right-|bottom-|left-|-top-|-right-|-bottom-|-left-|-m[tblrxy]?-)/.test(token),
      );
      expect(overlayTokens, `${testId} uses overlay positioning: ${overlayTokens.join(', ')}`).toEqual([]);
    }
  });

  it('lays out search and state tabs as separate wrapping zones instead of one squeezed row', () => {
    const toolbar = classTokens(openingTagWithTestId(listView, 'pr-list-toolbar'));
    expect(toolbar).toEqual(expect.arrayContaining(['flex', 'shrink-0', 'flex-col', 'gap-2']));

    const row = classTokens(openingTagWithTestId(listView, 'pr-list-toolbar-row'));
    expect(row).toEqual(expect.arrayContaining(['flex', 'flex-wrap', 'items-center', 'gap-2']));

    const search = classTokens(openingTagWithTestId(listView, 'pr-list-search-form'));
    expect(search).toEqual(expect.arrayContaining(['relative', 'flex', 'min-w-48', 'flex-1', 'items-center']));
    expect(search).not.toContain('absolute');
    expect(search).not.toContain('min-w-[12rem]');

    const tabs = classTokens(openingTagWithTestId(listView, 'pr-list-state-tabs'));
    expect(tabs).toEqual(expect.arrayContaining(['flex', 'max-w-full', 'shrink-0', 'flex-wrap', 'items-center']));
    expect(tabs).not.toContain('absolute');

    const presets = classTokens(openingTagWithTestId(listView, 'pr-list-presets'));
    expect(presets).toEqual(expect.arrayContaining(['flex', 'flex-wrap', 'items-center']));
  });

  it('uses only utility classes that exist in the precompiled original CSS', () => {
    for (const testId of [
      'pr-list-page',
      'pr-list-header',
      'pr-list-header-actions',
      'pr-list-toolbar',
      'pr-list-toolbar-row',
      'pr-list-search-form',
      'pr-list-state-tabs',
      'pr-list-presets',
      'pr-list-content',
    ]) {
      const tokens = classTokens(openingTagWithTestId(listView, testId));
      const missing = tokens.filter((token) => !cssDefinesClass(token));
      expect(missing, `${testId} has classes absent from original CSS: ${missing.join(', ')}`).toEqual([]);
    }
    expect(cssDefinesClass('min-w-48')).toBe(true);
    expect(cssDefinesClass('min-w-[12rem]')).toBe(false);
  });

  it('reserves Windows caption clearance next to the top action button', () => {
    const actions = openingTagWithTestId(listView, 'pr-list-header-actions');
    expect(actions).toContain('shrink-0');
    expect(listView).toMatch(/<div aria-hidden="true" className="hidden shrink-0" data-window-caption-spacer="" \/>/);
    expect(css).toContain('[data-window-caption-spacer]');
    expect(css).toMatch(/\[data-window-caption-spacer\][^}]*width:\s*calc\(var\(--windows-caption-clearance\)/);
  });

  it('wraps the list view in a full-height flex column from PullsPage', () => {
    expect(pullsPage).toContain('data-testid="pulls-page"');
    expect(pullsPage).toMatch(/className="flex h-full min-h-0 min-w-0 flex-1 flex-col"/);
    expect(pullsPage).toContain('<PullRequestListView />');
  });
});
