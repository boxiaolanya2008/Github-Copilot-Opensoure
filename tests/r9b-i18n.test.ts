import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { catalog, catalogSources, catalogStrings, type CatalogKey } from '../frontend/src/i18n/catalog';
import { enMessages } from '../frontend/src/i18n/locales/en';
import { zhCNMessages } from '../frontend/src/i18n/locales/zh-CN';
import {
  ADD_CONTEXT_LABEL,
  ATTACHMENT_DROP_LABEL,
  HINT_TEXT,
  MENTION_SECTION_TITLES,
  resolveComposerPlaceholder,
} from '../frontend/src/features/composer/composerStrings';
import { formatDurationMs, formatThoughtDuration } from '../frontend/src/features/conversation/format';

const ROOT = path.resolve(__dirname, '..');

function read(rel: string): string {
  return fs.readFileSync(path.join(ROOT, rel), 'utf8');
}

const catalogValues = Object.values(catalogStrings);

interface StringCheck {
  name: string;
  expected: string;
  prefix?: boolean;
  sources: Array<[file: string, token: string]>;
}

const STRING_CHECKS: StringCheck[] = [
  {
    name: 'Steer this session…',
    expected: 'Steer this session…',
    sources: [
      ['frontend/src/features/composer/composerStrings.ts', "'Steer this session…'"],
      ['frontend/src/pages/ChatDetailPage.tsx', "'Steer this session…'"],
    ],
  },
  {
    name: 'Copy assistant message',
    expected: 'Copy assistant message',
    sources: [
      ['frontend/src/features/conversation/MessageBubble.tsx', 'label="Copy assistant message"'],
      ['frontend/src/features/conversation/MessageActions.tsx', "'Copy assistant message'"],
    ],
  },
  {
    name: 'Copy user message',
    expected: 'Copy user message',
    sources: [
      ['frontend/src/features/conversation/MessageBubble.tsx', 'label="Copy user message"'],
      ['frontend/src/features/conversation/MessageActions.tsx', "'Copy user message'"],
    ],
  },
  {
    name: 'Copy response',
    expected: 'Copy response',
    sources: [
      ['frontend/src/features/conversation/MessageBubble.tsx', 'description="Copy response"'],
      ['frontend/src/features/conversation/MessageActions.tsx', "'Copy response'"],
    ],
  },
  {
    name: 'Show more',
    expected: 'Show more',
    sources: [
      ['frontend/src/features/conversation/MarkdownLite.tsx', "'Show more'"],
      ['frontend/src/features/conversation/ViewTool.tsx', "'Show more'"],
      ['frontend/src/features/conversation/WebTools.tsx', "'Show more'"],
    ],
  },
  {
    name: 'Show less',
    expected: 'Show less',
    sources: [
      ['frontend/src/features/conversation/MarkdownLite.tsx', "'Show less'"],
      ['frontend/src/features/conversation/ViewTool.tsx', "'Show less'"],
      ['frontend/src/features/conversation/WebTools.tsx', "'Show less'"],
      ['frontend/src/features/conversation/ToolCallRow.tsx', "'Show less'"],
    ],
  },
  {
    name: 'Scroll to bottom',
    expected: 'Scroll to bottom',
    sources: [
      ['frontend/src/pages/ChatDetailPage.tsx', 'aria-label="Scroll to bottom"'],
      ['frontend/src/pages/ChatDetailPage.tsx', 'title="Scroll to bottom"'],
    ],
  },
  {
    name: 'Create',
    expected: 'Create',
    sources: [
      ['frontend/src/features/conversation/DiffToolCard.tsx', "'Create'"],
      ['frontend/src/features/conversation/EditFileTool.tsx', "'Create'"],
    ],
  },
  {
    name: 'List dir:',
    expected: 'List dir:',
    prefix: true,
    sources: [['frontend/src/features/conversation/ToolCallGroup.tsx', '`List dir: ${dir}`']],
  },
  {
    name: 'Thought for {seconds}s',
    expected: 'Thought for {seconds}s',
    sources: [
      ['frontend/src/features/conversation/format.ts', '`Thought for ${seconds}s`'],
      ['frontend/src/features/conversation/format.ts', '`Thought for ${Math.max(1, Math.floor(durationMs / 1000))}s`'],
    ],
  },
  {
    name: 'Library',
    expected: 'Library',
    sources: [
      ['shared/src/domain/workspaces.ts', "label: 'Library'"],
      ['shared/src/domain/workspaces.ts', "library: 'Library'"],
    ],
  },
  {
    name: 'Artifacts',
    expected: 'Artifacts',
    sources: [['shared/src/domain/workspaces.ts', "artifacts: 'Artifacts'"]],
  },
  {
    name: 'Background',
    expected: 'Background',
    sources: [],
  },
  {
    name: 'Enter to send · Shift+Enter for new line',
    expected: HINT_TEXT,
    sources: [['frontend/src/features/composer/composerStrings.ts', `'${HINT_TEXT}'`]],
  },
  {
    name: 'Add context & more',
    expected: ADD_CONTEXT_LABEL,
    sources: [['frontend/src/features/composer/composerStrings.ts', `'${ADD_CONTEXT_LABEL}'`]],
  },
  {
    name: 'Drop files to attach',
    expected: ATTACHMENT_DROP_LABEL,
    sources: [['frontend/src/features/composer/composerStrings.ts', `'${ATTACHMENT_DROP_LABEL}'`]],
  },
];

describe('R9-B i18n: catalog entries match B-domain UI source verbatim', () => {
  it.each(STRING_CHECKS)('$name appears verbatim in its source files', ({ sources }) => {
    if (sources.length === 0) return;
    const found = sources.some(([file, token]) => {
      const full = path.join(ROOT, file);
      return fs.existsSync(full) && fs.readFileSync(full, 'utf8').includes(token);
    });
    expect(
      found,
      `expected one of ${sources.map(([file, token]) => `${file} :: ${token}`).join(' | ')}`,
    ).toBe(true);
  });

  it.each(STRING_CHECKS)('$name is searchable in the catalog', ({ expected, prefix }) => {
    const found = prefix
      ? catalogValues.some((value) => value.startsWith(expected))
      : catalogValues.includes(expected);
    expect(found, `catalog is missing "${expected}"`).toBe(true);
  });

  it('places new B-domain copy in the composer and conversation groups', () => {
    expect(catalog.composer.library).toBe('Library');
    expect(catalog.composer.background).toBe('Background');
    expect(catalog.composer.artifacts).toBe('Artifacts');
    expect(catalog.composer.enterToSendHint).toBe(HINT_TEXT);
    expect(catalog.composer.addContextAndMore).toBe(ADD_CONTEXT_LABEL);
    expect(catalog.composer.dropFilesToAttach).toBe(ATTACHMENT_DROP_LABEL);
    expect(catalog.composer.placeholderSteer).toBe('Steer this session…');
    expect(catalog.conversation.listDir).toBe('List dir: {dir}');
    expect(catalog.conversation.copyAssistantMessage).toBe('Copy assistant message');
    expect(catalog.conversation.thoughtFor).toBe('Thought for {seconds}s');
    expect(catalog.conversation.toolCreate).toBe('Create');
    expect(catalog.conversation.stopEscTitle).toBe('Stop (Esc)');
    expect(catalog.conversation.elapsedTitle).toBe('Elapsed {elapsed}');
    expect(catalog.composer.loadingLibrary).toBe('Loading Library…');
    expect(catalog.composer.libraryEmpty).toBe('No results found.');
    expect(catalog.composer.libraryRetry).toBe('Try again.');
    expect(catalog.composer.libraryLoadError).toBe("Couldn't load Library files. Retry.");
    expect(catalog.composer.workspaceFilesLoadError).toBe('Could not load workspace files.');
    expect(catalog.composer.startVoiceRecording).toBe('Start voice recording');
    expect(catalog.composer.repositoryFileOrFolder).toBe('Repository file or folder…');
    expect(catalog.conversation.emptyNoFilesFound).toBe('No files found');
    expect(catalog.toolCard.showBackgroundTasks).toBe('Show background tasks');
    expect(catalog.toolCard.hideBackgroundTasks).toBe('Hide background tasks');
    expect(catalog.toolCard.showArtifactFiles).toBe('Show artifact files');
    expect(catalog.workspace.noFilesFound).toBe('No files found');
  });

  it('keeps merged B-domain source files aligned with the catalog when present', () => {
    const optional: Array<[string, string]> = [
      ['frontend/src/features/composer/LibraryMenu.tsx', 'Library'],
      ['frontend/src/features/composer/LibraryMenu.tsx', 'Loading Library…'],
      ['frontend/src/features/conversation/DirectoryTree.tsx', 'Show more'],
      ['frontend/src/features/conversation/DirectoryTree.tsx', 'Show less'],
    ];
    for (const [file, token] of optional) {
      const full = path.join(ROOT, file);
      if (!fs.existsSync(full)) continue;
      expect(fs.readFileSync(full, 'utf8'), `${file} should contain ${token}`).toContain(token);
      expect(catalogValues).toContain(token);
    }

    const composerStringsPath = path.join(ROOT, 'frontend/src/features/composer/composerStrings.ts');
    const composerStrings = fs.readFileSync(composerStringsPath, 'utf8');
    if (composerStrings.includes('LIBRARY_LOADING')) {
      for (const token of [
        'Library',
        'Loading Library…',
        'No results found.',
        'Try again.',
        "Couldn't load Library files. Retry.",
        'Background',
        'Artifacts',
        'Repository file or folder…',
        'Show background tasks',
        'Hide background tasks',
        'Show artifact files',
        'Start voice recording',
      ]) {
        expect(composerStrings, `composerStrings.ts should contain ${token}`).toContain(token);
        expect(catalogValues).toContain(token);
      }
    }

    const mentionItemsPath = path.join(ROOT, 'frontend/src/features/composer/useMentionItems.ts');
    if (fs.existsSync(mentionItemsPath)) {
      const mentionItems = fs.readFileSync(mentionItemsPath, 'utf8');
      if (mentionItems.includes('Could not load workspace files.')) {
        expect(catalogValues).toContain('Could not load workspace files.');
      }
    }
  });
});

describe('R9-B i18n: runtime copy matches catalog values', () => {
  it('steer placeholder matches catalog.composer.placeholderSteer', () => {
    expect(resolveComposerPlaceholder('interactive', 'chat', undefined, true)).toBe(
      catalog.composer.placeholderSteer,
    );
  });

  it('default placeholders match the composer catalog entries', () => {
    expect(resolveComposerPlaceholder('interactive', 'chat')).toBe(catalog.composer.placeholderChatInteractive);
    expect(resolveComposerPlaceholder('plan', 'home')).toBe(catalog.composer.placeholderHomePlan);
    expect(resolveComposerPlaceholder('autopilot', 'workspace')).toBe(catalog.composer.placeholderWorkspaceAutopilot);
  });

  it('mention section titles match the composer catalog entries', () => {
    expect(MENTION_SECTION_TITLES['@']).toBe(catalog.composer.repositoryFileOrFolder);
    expect(MENTION_SECTION_TITLES['#']).toBe(catalog.composer.issueOrPullRequest);
    expect(MENTION_SECTION_TITLES['&']).toBe(catalog.composer.sessionLink);
  });

  it('Thought for duration output is produced from the catalog template', () => {
    const template = catalog.conversation.thoughtFor;
    expect(template).toBe(catalog.toolStream.thoughtFor);
    expect(formatThoughtDuration('2026-01-01T00:00:00.000Z', '2026-01-01T00:00:05.000Z')).toBe(
      template.replace('{seconds}', '5'),
    );
    expect(formatDurationMs(2500)).toBe(template.replace('{seconds}', '2'));
    expect(formatDurationMs(500)).toBe(template.replace('{seconds}', '1'));
  });
});

describe('R9-B i18n: locale coverage', () => {
  const catalogKeys = Object.keys(catalogStrings) as CatalogKey[];

  it('catalog keys are unique domain.key pairs with non-empty verbatim strings', () => {
    const seen = new Set<string>();
    for (const domain of Object.keys(catalog) as Array<keyof typeof catalog>) {
      for (const [key, value] of Object.entries(catalog[domain])) {
        const full = `${domain}.${key}`;
        expect(seen.has(full), `duplicate catalog key ${full}`).toBe(false);
        seen.add(full);
        expect(typeof value).toBe('string');
        expect(value.trim().length).toBeGreaterThan(0);
      }
    }
    expect(seen.size).toBe(catalogKeys.length);
  });

  it('enMessages covers every catalog key with the identical value', () => {
    expect(Object.keys(enMessages).sort()).toEqual([...catalogKeys].sort());
    for (const key of catalogKeys) {
      expect(enMessages[key]).toBe(catalogStrings[key]);
    }
  });

  it('zhCNMessages only overlays valid catalog keys with non-empty strings', () => {
    for (const [key, value] of Object.entries(zhCNMessages)) {
      expect(catalogKeys, `zh-CN overlay key ${key} is not in the catalog`).toContain(key as CatalogKey);
      expect(typeof value).toBe('string');
      expect(String(value).trim().length).toBeGreaterThan(0);
    }
  });

  it('registers the B-domain conversation and composer groups in catalogSources', () => {
    expect(catalogSources.conversation.length).toBeGreaterThan(0);
    expect(catalogSources.composer.length).toBeGreaterThan(0);
  });
});
