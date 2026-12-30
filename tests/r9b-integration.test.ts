import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { applyTriggerSelection, findComposerTrigger } from '../frontend/src/features/composer/mentions';
import { computeLineDiff, computeStreamingDiff } from '../frontend/src/features/conversation/lineDiff';

const ROOT = path.resolve(__dirname, '..');

function read(rel: string): string {
  return fs.readFileSync(path.join(ROOT, rel), 'utf8');
}

function requireSources(owner: string, files: string[]): Record<string, string> {
  const missing = files.filter((rel) => !fs.existsSync(path.join(ROOT, rel)));
  expect(missing, `${owner} not merged yet: missing ${missing.join(', ')}`).toEqual([]);
  return Object.fromEntries(files.map((rel) => [rel, read(rel)]));
}

function conversationTsx(): Record<string, string> {
  const dir = path.join(ROOT, 'frontend/src/features/conversation');
  const entries: Record<string, string> = {};
  for (const name of fs.readdirSync(dir)) {
    if (name.endsWith('.tsx') || name.endsWith('.ts')) entries[name] = read(`frontend/src/features/conversation/${name}`);
  }
  return entries;
}

function countMatches(text: string, pattern: RegExp): number {
  return (text.match(pattern) ?? []).length;
}

describe('R9-B integration: requirement 1 (wheel scroll stays put, no reset to top)', () => {
  it('ships useConversationScroll with threshold, auto-follow guard and wheel tracking (R9-B-01)', () => {
    const sources = requireSources('R9-B-01 (worker-r9b-scroll)', [
      'frontend/src/features/conversation/useConversationScroll.ts',
    ]);
    const hook = sources['frontend/src/features/conversation/useConversationScroll.ts'];
    expect(hook).toMatch(/export function computeConversationScrollState/);
    expect(hook).toMatch(/export function canAutoFollow/);
    expect(hook).toMatch(/export function useConversationScroll/);
    expect(hook).toMatch(/SCROLL_BOTTOM_THRESHOLD\s*=\s*48/);
    expect(hook).toMatch(/distanceFromBottom\s*<=\s*SCROLL_BOTTOM_THRESHOLD/);
    expect(hook).toMatch(/atBottom\s*&&\s*!userScrolledAway|atBottom\s*&&\s*!.*ScrolledAway/);
    expect(hook).toMatch(/deltaY\s*<\s*0/);
    expect(hook).toMatch(/ResizeObserver/);
  });

  it('wires ChatDetailPage to the hook instead of assigning scrollTop on every render (R9-B-01)', () => {
    const { 'frontend/src/pages/ChatDetailPage.tsx': page } = requireSources('R9-B-01 (worker-r9b-scroll)', [
      'frontend/src/features/conversation/useConversationScroll.ts',
      'frontend/src/pages/ChatDetailPage.tsx',
    ]);
    expect(page).toMatch(/from '@\/features\/conversation\/useConversationScroll'|from '\.\.\/features\/conversation\/useConversationScroll'/);
    expect(page).toMatch(/useConversationScroll\s*\(/);
    expect(page).toMatch(/handleWheel/);
    expect(page).toMatch(/showScrollToBottom/);
    expect(page).toMatch(/aria-label="Scroll to bottom"/);
    expect(page).toMatch(/overflowAnchor:\s*'none'/);
    expect(page).toMatch(/data-viewport-at-bottom/);
    expect(page).not.toMatch(/\.scrollTop\s*=\s*[A-Za-z_$][\w$]*\.scrollHeight/);
  });
});

describe('R9-B integration: requirement 2 (single copy control, clean line breaks, icon sizes)', () => {
  it('renders exactly one assistant copy control across conversation rows (R9-B-02)', () => {
    const files = conversationTsx();
    const all = Object.values(files).join('\n');
    expect(countMatches(all, /Copy assistant message/g)).toBe(1);
    expect(countMatches(files['MessageBubble.tsx'] ?? '', /<CopyButton/g)).toBeLessThanOrEqual(2);
    expect(files['ConversationTimeline.tsx'] ?? '').not.toMatch(/Copy assistant message|<CopyButton/);
    expect(files['ConversationTimeline.tsx'] ?? '').not.toMatch(/MessageActions/);
  });

  it('keeps single newlines as <br> without &nbsp; padding (R9-B-02)', () => {
    const markdown = read('frontend/src/features/conversation/MarkdownLite.tsx');
    expect(markdown).toMatch(/<br/);
    expect(markdown).not.toMatch(/&nbsp;/);
  });

  it('uses Thought for wording and icon defaults of at least 14px (R9-B-02)', () => {
    const thought = read('frontend/src/features/conversation/ThoughtRow.tsx');
    const format = read('frontend/src/features/conversation/format.ts');
    const combined = `${thought}\n${format}`;
    expect(combined).toMatch(/Thought for/);
    expect(combined).toMatch(/Thought for \$\{/);
    const icons = read('frontend/src/features/conversation/icons.tsx');
    const defaults = [
      ...Array.from(icons.matchAll(/\b(?:thought|tool|action)\s*:\s*(\d+)/g), (match) => Number(match[1])),
      ...Array.from(icons.matchAll(/size\s*=\s*(\d+)/g), (match) => Number(match[1])),
    ];
    expect(defaults.length).toBeGreaterThan(0);
    for (const value of defaults) expect(value).toBeGreaterThanOrEqual(14);
  });
});

describe('R9-B integration: requirement 3 (directory tree listing)', () => {
  it('ships DirectoryTree and routes listings through it (R9-B-03)', () => {
    const sources = requireSources('R9-B-03 (worker-r9b-dirtree)', [
      'frontend/src/features/conversation/DirectoryTree.tsx',
    ]);
    const tree = sources['frontend/src/features/conversation/DirectoryTree.tsx'];
    expect(tree).toMatch(/export function buildDirectoryTree/);
    expect(tree).toMatch(/export function DirectoryTree/);
    expect(tree).toMatch(/data-testid="directory-listing"/);
    expect(tree).toMatch(/data-testid="directory-tree"/);
    expect(tree).toMatch(/FolderIcon|ChevronRightIcon|ChevronDownIcon/);
    expect(tree).toMatch(/fileTypeIcons|FileIcon/);

    const view = read('frontend/src/features/conversation/ViewTool.tsx');
    expect(view).toMatch(/DirectoryTree/);
    const row = read('frontend/src/features/conversation/ToolCallRow.tsx');
    expect(row).toMatch(/DirectoryTree|directory-tree|directory-listing/);
    const titles = read('frontend/src/features/conversation/toolTitles.ts');
    expect(`${view}\n${row}\n${titles}`).toMatch(/List dir/);
  });
});

describe('R9-B integration: requirement 4 (@ file picker, Library menu, file type icons)', () => {
  it('ships fileTypeIcons covering the bundle language/type set (R9-B-05)', () => {
    const sources = requireSources('R9-B-05 (worker-r9b-mentions)', [
      'frontend/src/features/composer/fileTypeIcons.tsx',
      'frontend/src/features/composer/useMentionItems.ts',
      'frontend/src/features/composer/LibraryMenu.tsx',
    ]);
    const icons = sources['frontend/src/features/composer/fileTypeIcons.tsx'];
    expect(icons).toMatch(/export function resolveFileTypeIcon/);
    for (const kind of [
      'image',
      'json',
      'html',
      'css',
      'js',
      'ts',
      'md',
      'py',
      'rs',
      'go',
      'java',
      'kt',
      'cpp',
      'cs',
      'rb',
      'php',
      'sh',
      'yml',
      'toml',
      'xml',
      'sql',
      'txt',
      'csv',
      'lock',
      'env',
      'dat',
      'exe',
      'zip',
      'pdf',
      'folder',
      'default',
    ]) {
      expect(icons, `fileTypeIcons should cover '${kind}'`).toContain(kind);
    }

    const library = sources['frontend/src/features/composer/LibraryMenu.tsx'];
    expect(library).toMatch(/Library/);
    expect(library).toMatch(/role="option"/);
    expect(library).toMatch(/aria-selected/);
    expect(library).toMatch(/data-testid="custom-scrollbar-thumb"/);
    const mentionItems = sources['frontend/src/features/composer/useMentionItems.ts'];
    expect(mentionItems).toMatch(/listWorkspaceDirectory/);
  });

  it('detects @ mentions at line start and after whitespace and replaces the token (R9-B-05)', () => {
    expect(findComposerTrigger('@', 1)).toMatchObject({ kind: 'mention', trigger: '@', query: '', start: 0, end: 1 });
    expect(findComposerTrigger('see @src/app', 12)).toMatchObject({ trigger: '@', query: 'src/app', start: 4, end: 12 });
    expect(findComposerTrigger('line one\n@assets', 16)).toMatchObject({ trigger: '@', query: 'assets' });
    expect(findComposerTrigger('see @src/app', 6)).toMatchObject({ trigger: '@', query: 's' });
    expect(findComposerTrigger('mail@host', 9)).toBeNull();
    const trigger = findComposerTrigger('open @src', 9)!;
    expect(applyTriggerSelection('open @src', trigger, '@src/app.ts ')).toEqual({
      text: 'open @src/app.ts ',
      caret: 17,
    });
  });

  it('integrates LibraryMenu and useMentionItems into MessageComposer (R9-B-06)', () => {
    const { 'frontend/src/features/composer/MessageComposer.tsx': composer } = requireSources(
      'R9-B-05/R9-B-06 (worker-r9b-mentions / worker-r9b-composer-ui)',
      [
        'frontend/src/features/composer/LibraryMenu.tsx',
        'frontend/src/features/composer/useMentionItems.ts',
        'frontend/src/features/composer/MessageComposer.tsx',
      ],
    );
    expect(composer).toMatch(/LibraryMenu/);
    expect(composer).toMatch(/useMentionItems/);
  });
});

describe('R9-B integration: requirement 5 (grid-template-rows collapse animation)', () => {
  it('animates ToolCardShell and ToolCallGroup panels with grid-template-rows (R9-B-04)', () => {
    const shared = read('frontend/src/features/conversation/toolDisclosureStore.ts');
    const panelAndChevron = `${shared}`;
    expect(panelAndChevron, 'disclosure panel should animate grid-template-rows').toMatch(/transition-\[grid-template-rows\]/);
    expect(panelAndChevron, 'disclosure panel should respect reduced motion').toMatch(/motion-reduce:transition-none/);
    expect(panelAndChevron, 'disclosure panel should clip the collapsing body').toMatch(/min-h-0/);
    expect(panelAndChevron, 'disclosure panel should hide overflow').toMatch(/overflow-hidden/);
    expect(panelAndChevron, 'disclosure chevron should transition rotation').toMatch(/transition-transform/);
    expect(shared, 'disclosure panel style should drive gridTemplateRows').toMatch(/gridTemplateRows/);
    expect(shared, 'disclosure panel rows should use 1fr/0fr').toMatch(/'1fr'\s*:\s*'0fr'/);
    expect(shared).toMatch(/export function reduceDisclosurePanel|export function disclosurePanelRows/);
    expect(shared).toMatch(/export function useDisclosurePanel|export function disclosurePanelStyle/);

    for (const rel of [
      'frontend/src/features/conversation/ToolCardShell.tsx',
      'frontend/src/features/conversation/ToolCallGroup.tsx',
    ]) {
      const source = read(rel);
      expect(source, `${rel} should use the shared animated panel class`).toMatch(/DISCLOSURE_PANEL_CLASS|transition-\[grid-template-rows\]/);
      expect(source, `${rel} should drive the grid row size`).toMatch(/disclosurePanelStyle|gridTemplateRows/);
      expect(source, `${rel} should clip the collapsing body`).toMatch(/DISCLOSURE_PANEL_INNER_CLASS|min-h-0/);
      expect(source, `${rel} should transition the chevron`).toMatch(/DISCLOSURE_CHEVRON_CLASS|transition-transform/);
    }
  });
});

describe('R9-B integration: requirement 6 (composer chips, send button, placeholder)', () => {
  const sources = () =>
    requireSources('R9-B-06 (worker-r9b-composer-ui)', [
      'frontend/src/features/composer/MessageComposer.tsx',
      'frontend/src/features/composer/composerStrings.ts',
    ]);

  it('exposes Background / Artifacts chips, Steer placeholder and Library strings (R9-B-06)', () => {
    const { 'frontend/src/features/composer/MessageComposer.tsx': composer, 'frontend/src/features/composer/composerStrings.ts': strings } =
      sources();
    const combined = `${composer}\n${strings}`;
    expect(combined).toMatch(/Background/);
    expect(combined).toMatch(/Artifacts/);
    expect(strings).toMatch(/Steer this session…/);
    expect(composer).toMatch(/LibraryMenu/);
  });

  it('shows the placeholder only when empty and keeps the round emphasis send button (R9-B-06)', () => {
    const { 'frontend/src/features/composer/MessageComposer.tsx': composer } = sources();
    expect(composer).toMatch(/(?:value\.length === 0|!value\b)[\s\S]{0,700}placeholderText/);
    expect(composer).toMatch(/bg-emphasis/);
    expect(composer).toMatch(/size-6/);
    expect(composer).toMatch(/size-7/);
    expect(composer).toMatch(/aria-label=\{stopping \? STOP_LABEL : SEND_LABEL\}/);
    expect(composer).toMatch(/ArrowUpIcon/);
  });

  it('has no preset @ button, keeps manual @ Library trigger and a microphone control (R9-B-06 / R13-03)', () => {
    const { 'frontend/src/features/composer/MessageComposer.tsx': composer, 'frontend/src/features/composer/composerStrings.ts': strings } =
      sources();
    const icons = fs.existsSync(path.join(ROOT, 'frontend/src/features/composer/composerIcons.tsx'))
      ? read('frontend/src/features/composer/composerIcons.tsx')
      : '';
    expect(composer).not.toMatch(/composer-mention-button/);
    expect(composer).not.toMatch(/(?:<button[\s\S]{0,500}@)|(?:@[\s\S]{0,120}<\/button>)/);
    expect(composer).toMatch(/findComposerTrigger\(element\.value, caret\)/);
    expect(composer).toMatch(/trigger\.trigger === '@'/);
    expect(`${composer}\n${strings}\n${icons}`).toMatch(/Mic(rophone)?Icon|Microphone|aria-label="[^"]*(?:Microphone|Voice|Dictate)[^"]*"/i);
  });
});

describe('R9-B integration: requirement 7 (round-8 continuity)', () => {
  it('keeps Started/Duration metadata and the single Create copy control (R8-23 / R8-24)', () => {
    const row = read('frontend/src/features/conversation/ToolCallRow.tsx');
    const shell = read('frontend/src/features/conversation/ToolCardShell.tsx');
    const write = read('frontend/src/features/conversation/WriteFileTool.tsx');
    const format = read('frontend/src/features/conversation/format.ts');
    expect(format).toMatch(/export function formatStartedTimestamp/);
    expect(format).toMatch(/export function formatDurationMs/);
    expect(`${row}\n${shell}\n${write}`).toMatch(/Started/);
    expect(`${row}\n${shell}\n${write}`).toMatch(/Duration/);
    expect(write).toMatch(/data-testid="write-copy-button"/);
    expect(shell).toMatch(/formatStartedTimestamp/);
  });

  it('auto-expands running tool groups and keeps disclosure persistence (R8-23 / R8-87)', () => {
    const group = read('frontend/src/features/conversation/ToolCallGroup.tsx');
    expect(group).toMatch(/disclosureState\.get\(stateKey\)\s*\?\?\s*groupRunning/);
    expect(group).toMatch(/if \(groupRunning && !wasRunning/);
    expect(group).toMatch(/setOpen\(true\)/);
    const store = read('frontend/src/features/conversation/toolDisclosureStore.ts');
    expect(store).toMatch(/export/);
  });

  it('keeps smooth streaming and lineDiff primitives in use by the conversation rows', () => {
    const smooth = read('frontend/src/features/conversation/useSmoothStream.ts');
    expect(smooth).toMatch(/export function useSmoothStream/);
    expect(smooth).toMatch(/advanceSmoothLength/);
    expect(smooth).toMatch(/requestAnimationFrame/);
    const bubble = read('frontend/src/features/conversation/MessageBubble.tsx');
    expect(bubble).toMatch(/useSmoothStream\s*\(/);

    const diff = computeLineDiff('alpha\nbeta\n', 'alpha\ngamma\n');
    expect(diff.some((line) => line.type === 'del' && line.text === 'beta')).toBe(true);
    expect(diff.some((line) => line.type === 'add' && line.text === 'gamma')).toBe(true);
    expect(diff.some((line) => line.type === 'context' && line.text === 'alpha')).toBe(true);
    const streaming = computeStreamingDiff(['alpha'], 'alpha\nbeta\n');
    expect(streaming.lines.length).toBeGreaterThanOrEqual(2);
  });
});
