import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { findComposerTrigger } from '../frontend/src/features/composer/mentions';
import { resolveComposerPlaceholder } from '../frontend/src/features/composer/composerStrings';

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

describe('R10-05 composer @ Library via manual typing (preset @ button removed in R13-03)', () => {
  it('has no preset @ button and no Library toggle callback left in the composer', () => {
    expect(composer).not.toContain('data-testid="composer-mention-button"');
    expect(composer).not.toContain('toggleLibraryMenu');
    expect(composer).not.toContain('libraryOpen');
    expect(composer).not.toContain('insertMentionTrigger');
  });

  it('inserts @path by replacing the typed @query when a Library item is picked', () => {
    const body = functionBody(composer, 'selectLibraryItem');
    expect(body).toContain('if (!libraryTrigger) return;');
    expect(body).toContain('const target = item.path ?? item.label;');
    expect(body).toContain('const next = applyTriggerSelection(source, libraryTrigger, `@${target} `);');
    expect(body).toContain('targetElement.setSelectionRange(next.caret, next.caret)');
    expect(body).toContain('setTrigger(null)');
  });

  it('keeps manual @ typing as a mention trigger with query filtering', () => {
    const body = blockAfter(composer, 'const handleValueChange =');
    expect(body).toContain('setTrigger(findComposerTrigger(element.value, caret));');
    expect(findComposerTrigger('read @sr', 8)).toMatchObject({ kind: 'mention', trigger: '@', query: 'sr' });
    expect(composer).toMatch(
      /const libraryItems = useMemo<MentionCandidate\[\]>\([\s\S]*?filterMentionItems\(mentionCandidates, libraryTrigger \? libraryTrigger\.query : ''\)/,
    );
  });

  it('closes the Library on Escape and outside pointerdown and returns focus to the textarea', () => {
    const closeBody = functionBody(composer, 'closeLibrary');
    expect(closeBody).toContain('setTrigger(null)');
    expect(closeBody).toContain('textareaRef.current?.focus()');
    expect(composer).toContain('document.addEventListener(\'pointerdown\', handlePointerDown, true)');
    expect(composer).toContain('<SharedLibraryMenu');
    expect(composer).toContain('onClose={closeLibrary}');
  });

  it('shows the empty Library state without a workspace and keeps the mention hook gated on the Library', () => {
    expect(composer).toContain('const libraryActive = Boolean(libraryTrigger);');
    expect(composer).toMatch(/workspaceId:\s*activeWorkspaceId\s*\?\?\s*undefined,\s*enabled:\s*mentionMenuActive/);
    expect(composer).toContain('libraryItems.length === 0 ? (');
    expect(composer).toContain('<MenuNote>{LIBRARY_EMPTY}</MenuNote>');
  });

  it('keeps the placeholder and Steer copy without a mention button label', () => {
    expect(composer).not.toContain('MENTION_FILE_BUTTON_LABEL');
    expect(composer).toContain('aria-label={placeholderText}');
    expect(composer).toContain('resolveComposerPlaceholder(activeMode, surface, placeholder)');
    expect(resolveComposerPlaceholder('interactive', 'chat', undefined, true)).toBe('Steer this session…');
  });

  it('keeps the shared Library integration contract and does not reintroduce synthesized trigger text', () => {
    expect(composer).toMatch(/<SharedLibraryMenu[\s\S]*?items=\{libraryItems\}/);
    expect(composer).toContain('data-testid="library-menu"');
    expect(composer).toMatch(/insertText:\s*`\$\{trigger\.trigger\}\$\{target\} `/);
    expect(composer).not.toMatch(/setTrigger\(\{\s*kind:\s*'mention',\s*trigger:\s*'@',\s*query:\s*''/);
  });
});
