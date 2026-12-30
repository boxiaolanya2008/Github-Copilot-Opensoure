import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import {
  ARTIFACTS_CHIP_LABEL,
  BACKGROUND_CHIP_LABEL,
  COMPOSER_CHIP_COUNT_CLASS,
  COMPOSER_CHIP_PILL_CLASS,
  COMPOSER_CHIP_SHELL_CLASS,
  LIBRARY_EMPTY,
  LIBRARY_LOADING,
  LIBRARY_RETRY,
  LIBRARY_TITLE,
  MENTION_FILE_BUTTON_LABEL,
  MODE_LABELS,
  VOICE_BUTTON_LABEL,
  resolveComposerPlaceholder,
  shouldShowComposerChip,
} from '../frontend/src/features/composer/composerStrings';
import { applyTriggerSelection, filterMentionItems, findComposerTrigger } from '../frontend/src/features/composer/mentions';
import type { ComposerMentionItem } from '../frontend/src/features/composer/types';

const COMPOSER_DIR = fileURLToPath(new URL('../frontend/src/features/composer/', import.meta.url));
const MESSAGE_COMPOSER_PATH = join(COMPOSER_DIR, 'MessageComposer.tsx');
const COMPOSER_FOOTER_PATH = join(COMPOSER_DIR, 'ComposerFooter.tsx');
const COMPOSER_MODE_MENU_PATH = join(COMPOSER_DIR, 'ComposerModeMenu.tsx');

function readSource(path: string): string {
  return readFileSync(path, 'utf8').replace(/\r\n/g, '\n');
}

const composer = readSource(MESSAGE_COMPOSER_PATH);

describe('R9-B-06 composer copy from the bundle', () => {
  it('keeps the original chip, library, mention and voice strings verbatim', () => {
    expect(LIBRARY_TITLE).toBe('Library');
    expect(LIBRARY_LOADING).toBe('Loading Library…');
    expect(LIBRARY_EMPTY).toBe('No results found.');
    expect(LIBRARY_RETRY).toBe('Try again.');
    expect(BACKGROUND_CHIP_LABEL).toBe('Background');
    expect(ARTIFACTS_CHIP_LABEL).toBe('Artifacts');
    expect(MENTION_FILE_BUTTON_LABEL).toBe('Repository file or folder…');
    expect(VOICE_BUTTON_LABEL).toBe('Start voice recording');
    expect(resolveComposerPlaceholder('interactive', 'chat', undefined, true)).toBe('Steer this session…');
    expect(MODE_LABELS).toEqual({ interactive: 'Interactive', plan: 'Plan', autopilot: 'Autopilot' });
  });
});

describe('@ Library selection', () => {
  it('activates the mention trigger for @ and replaces it with @path ', () => {
    expect(findComposerTrigger('@', 1)).toMatchObject({ kind: 'mention', trigger: '@', query: '', start: 0, end: 1 });
    const trigger = findComposerTrigger('read @sr', 8);
    expect(trigger).toMatchObject({ kind: 'mention', trigger: '@', query: 'sr', start: 5, end: 8 });
    const selected = applyTriggerSelection('read @sr', trigger!, '@src/app.ts ');
    expect(selected.text).toBe('read @src/app.ts ');
    expect(selected.caret).toBe(17);
  });

  it('filters file and folder candidates by label, description or path', () => {
    const items: ComposerMentionItem[] = [
      { id: 'file:src/app.ts', label: 'app.ts', description: 'src/app.ts', kind: 'file' },
      { id: 'folder:src', label: 'src', description: 'src', kind: 'folder' },
    ];
    expect(filterMentionItems(items, 'app').map((item) => item.id)).toEqual(['file:src/app.ts']);
    expect(filterMentionItems(items, 'src').map((item) => item.id)).toEqual(['file:src/app.ts', 'folder:src']);
  });

  it('integrates the shared useMentionItems hook and LibraryMenu, with a fallback while absent', () => {
    expect(composer).toContain("import.meta.glob<MentionItemsModule>('./useMentionItems.{ts,tsx}'");
    expect(composer).toContain("import.meta.glob<LibraryMenuModule>('./LibraryMenu.{ts,tsx}'");
    expect(composer).toMatch(/sharedUseMentionItems\s*\?\s*sharedUseMentionItems\(/);
    expect(composer).toContain('SharedLibraryMenu');
    expect(composer).toMatch(/<SharedLibraryMenu[\s\S]*?items=\{libraryItems\}/);
    expect(composer).toContain('useFallbackMentionItems');
    expect(composer).toContain('listWorkspaceDirectory');
    expect(composer).toContain("data-testid=\"library-menu\"");
    expect(composer).toMatch(/insertText:\s*`\$\{trigger\.trigger\}\$\{target\} `/);
  });

  it('omits the preset @ button from box-start while keeping the + menu', () => {
    expect(composer).not.toContain('data-testid="composer-mention-button"');
    expect(composer).not.toContain('MENTION_FILE_BUTTON_LABEL');
    expect(composer).not.toContain('toggleLibraryMenu');
    expect(composer).not.toContain('libraryOpen');
    expect(composer).toContain('aria-label={ADD_CONTEXT_LABEL}');
    expect(composer).toContain('ADD_MENU_FILES');
    expect(composer).toContain('ADD_MENU_FOLDER');
    expect(composer).not.toMatch(/const inserted = `\$\{needsSpace \? ' ' : ''\}@`/);
  });
});

describe('Background and Artifacts chips', () => {
  it('only shows each chip when its count is present and positive', () => {
    expect(shouldShowComposerChip(undefined)).toBe(false);
    expect(shouldShowComposerChip(0)).toBe(false);
    expect(shouldShowComposerChip(1)).toBe(true);
    expect(shouldShowComposerChip(3)).toBe(true);
  });

  it('uses the original pill classes and test ids', () => {
    expect(COMPOSER_CHIP_PILL_CLASS).toContain('rounded-full');
    expect(COMPOSER_CHIP_PILL_CLASS).toContain('px-3 py-1');
    expect(COMPOSER_CHIP_PILL_CLASS).toContain('text-body-ui leading-body-ui');
    expect(COMPOSER_CHIP_COUNT_CLASS).toBe('text-caption tabular-nums text-muted');
    expect(COMPOSER_CHIP_SHELL_CLASS).toContain('rounded-full border border-muted bg-default');
    expect(composer).toContain('data-testid="composer-chips"');
    expect(composer).toContain('data-testid="background-activity-pill"');
    expect(composer).toContain('data-testid="artifact-files-pill"');
    expect(composer).toContain('shouldShowComposerChip(backgroundCount)');
    expect(composer).toContain('shouldShowComposerChip(artifactCount)');
    expect(composer).toContain('{BACKGROUND_CHIP_LABEL}');
    expect(composer).toContain('{ARTIFACTS_CHIP_LABEL}');
  });
});

describe('placeholder and trailing actions', () => {
  it('renders the placeholder only while the value is empty and keeps it clear of the actions', () => {
    expect(composer).toContain('{value.length === 0 ? (');
    expect(composer).toContain('data-testid="composer-placeholder"');
    expect(composer).toMatch(/data-testid="composer-placeholder"[\s\S]*?right-14 left-1 truncate/);
    const placeholderIndex = composer.indexOf('data-testid="composer-placeholder"');
    const trailingIndex = composer.indexOf('<div data-prompt-composer-trailing-actions=""');
    expect(placeholderIndex).toBeGreaterThan(0);
    expect(placeholderIndex).toBeLessThan(trailingIndex);
    expect(composer).toMatch(/aria-label=\{placeholderText\}/);
  });

  it('shows the microphone button with the original aria-label before the send button', () => {
    const voiceIndex = composer.indexOf('data-testid="composer-voice-button"');
    const sendIndex = composer.indexOf('aria-label={stopping ? STOP_LABEL : SEND_LABEL}');
    expect(voiceIndex).toBeGreaterThan(0);
    expect(sendIndex).toBeGreaterThan(voiceIndex);
    expect(composer).toContain('aria-label={VOICE_BUTTON_LABEL}');
    expect(composer).toContain('<MicIcon size={16} />');
  });

  it('keeps the black circular send button contract with disabled opacity and stop square', () => {
    expect(composer).toContain('size-7 bg-transparent');
    expect(composer).toContain('size-6');
    expect(composer).toContain('bg-emphasis');
    expect(composer).toContain('disabled:opacity-50');
    expect(composer).toContain('aria-disabled:opacity-50');
    expect(composer).toContain('<ArrowUpIcon size={16} />');
    expect(composer).toContain('size-2 rounded-[1.5px] bg-current');
  });
});

describe('ComposerFooter model and mode labels', () => {
  it('formats the model trigger as model · reasoning and keeps the mode labels with status dot', () => {
    const footer = readSource(COMPOSER_FOOTER_PATH);
    expect(footer).toMatch(/reasoningLabel \? `\$\{modelLabel\} · \$\{reasoningLabel\}` : modelLabel/);
    expect(footer).toContain('data-testid="composer-status-dot"');
    expect(footer).toContain('size-[7px] shrink-0 rounded-full');
    expect(composer).toContain('reasoningLabel={reasoningLabel}');
    expect(composer).toMatch(/const footerModelLabel = reasoningLabel \? `\$\{selectedModelLabel\} · \$\{reasoningLabel\}` : selectedModelLabel/);
    const modeMenu = readSource(COMPOSER_MODE_MENU_PATH);
    expect(modeMenu).toContain('MODE_LABELS[mode]');
    expect(modeMenu).toContain('MODE_LABELS[modeOption]');
  });
});
