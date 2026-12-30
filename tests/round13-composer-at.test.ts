import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { applyTriggerSelection, filterMentionItems, findComposerTrigger } from '../frontend/src/features/composer/mentions';
import type { ComposerMentionItem } from '../frontend/src/features/composer/types';

const COMPOSER_DIR = fileURLToPath(new URL('../frontend/src/features/composer/', import.meta.url));
const composer = readFileSync(join(COMPOSER_DIR, 'MessageComposer.tsx'), 'utf8').replace(/\r\n/g, '\n');

function sliceBetween(source: string, startMarker: string, endMarker: string): string {
  const start = source.indexOf(startMarker);
  expect(start, `missing marker ${startMarker}`).toBeGreaterThanOrEqual(0);
  const end = source.indexOf(endMarker, start);
  expect(end, `missing marker ${endMarker}`).toBeGreaterThan(start);
  return source.slice(start, end);
}

describe('R13-03 removes the preset @ button from box-start', () => {
  it('no longer renders the mention button or its label anywhere in the composer', () => {
    expect(composer).not.toContain('composer-mention-button');
    expect(composer).not.toContain('MENTION_FILE_BUTTON_LABEL');
    expect(composer).not.toMatch(/>\s*@\s*<\/span>/);
    expect(composer).not.toContain('toggleLibraryMenu');
    expect(composer).not.toContain('libraryOpen');
    expect(composer).not.toContain('libraryQuery');
    expect(composer).not.toContain('replaceQueryTokenAtCaret');
  });

  it('keeps only the + menu trigger in box-start', () => {
    const boxStart = sliceBetween(composer, 'data-box-start=""', 'data-prompt-composer-trailing-actions=""');
    expect(boxStart).toContain('aria-label={ADD_CONTEXT_LABEL}');
    expect(boxStart).toContain('<PlusIcon size={16} />');
    expect(boxStart).toContain('ADD_MENU_FILES');
    expect(boxStart).toContain('ADD_MENU_FOLDER');
    expect(boxStart).not.toContain('composer-mention-button');
    expect(boxStart).not.toContain('MENTION_FILE_BUTTON_LABEL');
    expect(boxStart).not.toContain('@');
  });

  it('keeps the surrounding composer controls untouched', () => {
    expect(composer).toContain('data-testid="composer-placeholder"');
    expect(composer).toContain('data-testid="composer-voice-button"');
    expect(composer).toContain('aria-label={stopping ? STOP_LABEL : SEND_LABEL}');
    expect(composer).toContain('aria-label={placeholderText}');
  });
});

describe('R13-03 manual @ typing still opens Library with filtering and @path insertion', () => {
  it('drives Library activation purely from the typed trigger', () => {
    expect(composer).toContain('const libraryTrigger = trigger?.kind === \'mention\' && trigger.trigger === \'@\' ? trigger : null;');
    expect(composer).toContain('const libraryActive = Boolean(libraryTrigger);');
    expect(composer).toContain('setTrigger(findComposerTrigger(element.value, caret));');
    expect(composer).toMatch(/filterMentionItems\(mentionCandidates, libraryTrigger \? libraryTrigger\.query : ''\)/);
  });

  it('opens Library when @ is typed and filters items by the typed query', () => {
    expect(findComposerTrigger('@', 1)).toMatchObject({ kind: 'mention', trigger: '@', query: '', start: 0, end: 1 });
    const trigger = findComposerTrigger('read @sr', 8);
    expect(trigger).toMatchObject({ kind: 'mention', trigger: '@', query: 'sr', start: 5, end: 8 });
    const items: ComposerMentionItem[] = [
      { id: 'file:src/app.ts', label: 'app.ts', description: 'src/app.ts', kind: 'file' },
      { id: 'folder:src', label: 'src', description: 'src', kind: 'folder' },
      { id: 'file:README.md', label: 'README.md', description: 'README.md', kind: 'file' },
    ];
    expect(filterMentionItems(items, trigger!.query).map((item) => item.id)).toEqual(['file:src/app.ts', 'folder:src']);
  });

  it('inserts @path with a trailing space when a Library item is picked', () => {
    const trigger = findComposerTrigger('read @sr', 8)!;
    const selected = applyTriggerSelection('read @sr', trigger, '@src/app.ts ');
    expect(selected).toEqual({ text: 'read @src/app.ts ', caret: 17 });

    const start = composer.indexOf('const selectLibraryItem = useCallback(');
    expect(start).toBeGreaterThanOrEqual(0);
    const body = composer.slice(start, composer.indexOf('\n  );', start));
    expect(body).toContain('if (!libraryTrigger) return;');
    expect(body).toContain('applyTriggerSelection(source, libraryTrigger, `@${target} `)');
    expect(body).toContain('setTrigger(null)');
  });

  it('keeps LibraryMenu integration, outside-click dismissal and the empty state without a workspace', () => {
    expect(composer).toContain('SharedLibraryMenu');
    expect(composer).toMatch(/<SharedLibraryMenu[\s\S]*?items=\{libraryItems\}/);
    expect(composer).toContain('onClose={closeLibrary}');
    expect(composer).toContain('document.addEventListener(\'pointerdown\', handlePointerDown, true)');
    expect(composer).toContain('const libraryActive = Boolean(libraryTrigger);');
    expect(composer).toMatch(/workspaceId:\s*activeWorkspaceId\s*\?\?\s*undefined,\s*enabled:\s*mentionMenuActive/);
    expect(composer).toContain('libraryItems.length === 0 ? (');
    expect(composer).toContain('<MenuNote>{LIBRARY_EMPTY}</MenuNote>');
    expect(composer).toContain('data-testid="library-menu"');
  });
});
