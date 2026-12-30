import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { findComposerTrigger } from '../frontend/src/features/composer/mentions';
import { MENTION_FILE_BUTTON_LABEL, resolveComposerPlaceholder } from '../frontend/src/features/composer/composerStrings';

const COMPOSER_DIR = fileURLToPath(new URL('../frontend/src/features/composer/', import.meta.url));
const composer = readFileSync(join(COMPOSER_DIR, 'MessageComposer.tsx'), 'utf8').replace(/\r\n/g, '\n');

function blockAfter(source: string, marker: string): string {
  const start = source.indexOf(marker);
  expect(start, `missing marker ${marker}`).toBeGreaterThanOrEqual(0);
  return source.slice(start);
}

function functionBody(source: string, name: string): string {
  const marker = `const ${name} = useCallback(`;
  const start = source.indexOf(marker);
  expect(start, `missing callback ${name}`).toBeGreaterThanOrEqual(0);
  let depth = 0;
  for (let index = start + marker.length - 1; index < source.length; index += 1) {
    if (source[index] === '(') depth += 1;
    else if (source[index] === ')') {
      depth -= 1;
      if (depth === 0) return source.slice(start, index + 1);
    }
  }
  return source.slice(start);
}

describe('R10-05 composer @ button opens Library without pre-filling @', () => {
  it('opens the Library from the @ button without touching the textarea value', () => {
    expect(composer).toContain('onClick={toggleLibraryMenu}');
    expect(composer).not.toContain('insertMentionTrigger');
    const body = functionBody(composer, 'toggleLibraryMenu');
    expect(body).toContain('setLibraryOpen(true)');
    expect(body).toContain('textareaRef.current?.focus()');
    expect(body).not.toContain('setValue(');
    expect(body).not.toMatch(/inserted|@\$\{/);
  });

  it('inserts @path with the leading-space rule only after a file is picked', () => {
    const body = functionBody(composer, 'selectLibraryItem');
    expect(body).toContain('const target = item.path ?? item.label;');
    expect(body).toContain("const needsSpace = before.length > 0 && !/\\s$/.test(before);");
    expect(body).toContain('const inserted = `${needsSpace ? \' \' : \'\'}@${target} `;');
    expect(body).toContain('applyTriggerSelection(source, libraryTrigger, `@${target} `)');
    expect(body).toContain('targetElement.setSelectionRange(next.caret, next.caret)');
    expect(body).toContain('setTrigger(null)');
    expect(body).toContain('setLibraryOpen(false)');
  });

  it('replaces the typed filter token at the caret when a Library item is picked without a typed @', () => {
    const helper = blockAfter(composer, 'function replaceQueryTokenAtCaret(');
    expect(helper.slice(0, helper.indexOf('\n}'))).toContain('if (!query) return null;');
    expect(helper).toContain('const tokenStart = end - query.length;');
    expect(helper).toContain('source.slice(tokenStart, end) !== query');
    expect(helper).toContain('/\\s/.test(source[tokenStart - 1])');
    expect(helper).toContain('return { text: `${before}${inserted}${source.slice(end)}`, caret: tokenStart + inserted.length };');
    const body = functionBody(composer, 'selectLibraryItem');
    expect(body).toContain('const replaced = libraryQuery');
    expect(body).toContain('? replaceQueryTokenAtCaret(source, start, end, libraryQuery, `@${target} `)');
    expect(body).toContain('if (replaced) {');
    expect(body).toMatch(/\[libraryTrigger, libraryQuery, textareaRef, value, resize\]/);
  });

  it('keeps manual @ typing as a mention trigger with query filtering', () => {
    const body = blockAfter(composer, 'const handleValueChange =');
    expect(body).toContain('const nextTrigger = findComposerTrigger(element.value, caret);');
    expect(body).toContain('setTrigger(nextTrigger);');
    expect(body).toContain('setLibraryQuery(token ? token[0] : \'\');');
    expect(findComposerTrigger('read @sr', 8)).toMatchObject({ kind: 'mention', trigger: '@', query: 'sr' });
    expect(composer).toMatch(
      /const libraryItems = useMemo<MentionCandidate\[\]>\([\s\S]*?libraryTrigger \? libraryTrigger\.query : libraryQuery/,
    );
  });

  it('closes the Library on Escape and outside pointerdown and returns focus to the textarea', () => {
    const closeBody = functionBody(composer, 'closeLibrary');
    expect(closeBody).toContain('setTrigger(null)');
    expect(closeBody).toContain('setLibraryOpen(false)');
    expect(closeBody).toContain('setLibraryQuery(\'\')');
    expect(closeBody).toContain('textareaRef.current?.focus()');
    expect(composer).toContain('document.addEventListener(\'pointerdown\', handlePointerDown, true)');
    expect(composer).toContain('<SharedLibraryMenu');
    expect(composer).toContain('onClose={closeLibrary}');
  });

  it('shows the empty Library state without a workspace and keeps the mention hook gated on the Library', () => {
    expect(composer).toContain('const libraryActive = Boolean(libraryTrigger) || (libraryOpen && !trigger);');
    expect(composer).toContain('() => ({ workspaceId: workspaceId ?? undefined, enabled: mentionMenuActive })');
    expect(composer).toContain('libraryItems.length === 0 ? (');
    expect(composer).toContain('<MenuNote>{LIBRARY_EMPTY}</MenuNote>');
  });

  it('keeps the original aria-label, title, placeholder and Steer copy', () => {
    expect(composer).toContain('data-testid="composer-mention-button"');
    expect(composer).toContain('aria-label={MENTION_FILE_BUTTON_LABEL}');
    expect(composer).toContain('aria-expanded={libraryActive}');
    expect(composer).toContain('aria-label={placeholderText}');
    expect(composer).toContain('resolveComposerPlaceholder(activeMode, surface, placeholder)');
    expect(MENTION_FILE_BUTTON_LABEL).toBe('Repository file or folder…');
    expect(resolveComposerPlaceholder('interactive', 'chat', undefined, true)).toBe('Steer this session…');
  });

  it('keeps the shared Library integration contract and does not reintroduce synthesized trigger text', () => {
    expect(composer).toMatch(/<SharedLibraryMenu[\s\S]*?items=\{libraryItems\}/);
    expect(composer).toContain('data-testid="library-menu"');
    expect(composer).toMatch(/insertText:\s*`\$\{trigger\.trigger\}\$\{target\} `/);
    expect(composer).not.toMatch(/setTrigger\(\{\s*kind:\s*'mention',\s*trigger:\s*'@',\s*query:\s*''/);
  });
});
