import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { applyTriggerSelection, filterMentionItems, findComposerTrigger } from '../frontend/src/features/composer/mentions';
import {
  collectWorkspaceMentionItems,
  sortMentionItems,
  workspaceEntryToMentionItem,
  type WorkspaceDirectoryLoader,
} from '../frontend/src/features/composer/useMentionItems';
import { resolveFileTypeIcon, type FileTypeIconKind } from '../frontend/src/features/composer/fileTypeIcons';

const ROOT = path.resolve(__dirname, '..');
const COMPOSER_DIR = path.join(ROOT, 'frontend/src/features/composer');

function readComposer(file: string): string {
  return fs.readFileSync(path.join(COMPOSER_DIR, file), 'utf8').replace(/\r\n/g, '\n');
}

describe('findComposerTrigger', () => {
  it('detects @ at the start of the line with an empty query', () => {
    expect(findComposerTrigger('@', 1)).toEqual({ kind: 'mention', trigger: '@', query: '', start: 0, end: 1 });
  });

  it('detects @ after a space and keeps the typed path as the query', () => {
    expect(findComposerTrigger('please @src/App.tsx', 'please @src/App.tsx'.length)).toEqual({
      kind: 'mention',
      trigger: '@',
      query: 'src/App.tsx',
      start: 7,
      end: 19,
    });
  });

  it('detects @ right after a newline', () => {
    const text = 'first line\n@readme';
    expect(findComposerTrigger(text, text.length)).toEqual({
      kind: 'mention',
      trigger: '@',
      query: 'readme',
      start: 11,
      end: 18,
    });
  });

  it('detects @ after CJK text, opening punctuation, and a selection replacement boundary', () => {
    expect(findComposerTrigger('看看@src', 6)).toMatchObject({ trigger: '@', query: 'src', start: 2, end: 6 });
    expect(findComposerTrigger('(@file', 6)).toMatchObject({ trigger: '@', query: 'file', start: 1 });
    expect(findComposerTrigger('看看 @', 4)).toMatchObject({ trigger: '@', query: '', start: 3 });
  });

  it('does not trigger inside plain words such as emails or urls', () => {
    expect(findComposerTrigger('user@example.com', 16)).toBeNull();
    expect(findComposerTrigger('and/or', 7)).toBeNull();
    expect(findComposerTrigger('src/index.ts', 12)).toBeNull();
  });

  it('recognizes #, &, and / triggers', () => {
    expect(findComposerTrigger('#123', 4)).toEqual({ kind: 'mention', trigger: '#', query: '123', start: 0, end: 4 });
    expect(findComposerTrigger('&session', 8)).toEqual({ kind: 'mention', trigger: '&', query: 'session', start: 0, end: 8 });
    expect(findComposerTrigger('/review', 7)).toEqual({ kind: 'command', trigger: '/', query: 'review', start: 0, end: 7 });
    expect(findComposerTrigger('##tag', 5)).toMatchObject({ trigger: '#', query: 'tag', start: 1 });
  });

  it('uses the caret instead of the end of the text and picks the last trigger in a token', () => {
    const text = 'hello @foo world';
    expect(findComposerTrigger(text, 10)).toEqual({ kind: 'mention', trigger: '@', query: 'foo', start: 6, end: 10 });
    const two = '@a @b';
    expect(findComposerTrigger(two, two.length)).toMatchObject({ trigger: '@', query: 'b', start: 3, end: 5 });
  });

  it('returns null for out-of-range carets and whitespace-only tails', () => {
    expect(findComposerTrigger('@foo', -1)).toBeNull();
    expect(findComposerTrigger('@foo', 5)).toBeNull();
    expect(findComposerTrigger('@foo ', 5)).toBeNull();
  });
});

describe('applyTriggerSelection', () => {
  it('replaces [start, end) and returns the caret after the replacement', () => {
    const text = 'see @fi';
    const trigger = findComposerTrigger(text, text.length)!;
    const result = applyTriggerSelection(text, trigger, '@file ');
    expect(result).toEqual({ text: 'see @file ', caret: 10 });
  });

  it('keeps the suffix after the caret and replaces only the active query', () => {
    const text = 'see @fi now';
    const trigger = findComposerTrigger(text, 7)!;
    const result = applyTriggerSelection(text, trigger, '@file');
    expect(result.text).toBe('see @file now');
    expect(result.caret).toBe(9);
  });

  it('replaces a trigger at position zero', () => {
    const trigger = { kind: 'mention' as const, trigger: '@' as const, query: '', start: 0, end: 1 };
    expect(applyTriggerSelection('@', trigger, '@src/index.ts ')).toEqual({ text: '@src/index.ts ', caret: 14 });
  });

  it('clamps out-of-range trigger offsets to the text bounds', () => {
    const trigger = { kind: 'mention' as const, trigger: '@' as const, query: 'x', start: 99, end: 120 };
    expect(applyTriggerSelection('abc', trigger, '@x ')).toEqual({ text: 'abc@x ', caret: 6 });
  });
});

describe('filterMentionItems', () => {
  const items = [
    { id: 'file:src/App.tsx', label: 'App.tsx', description: 'src/App.tsx', path: 'src/App.tsx', kind: 'file' as const },
    { id: 'folder:src', label: 'src', description: 'src', path: 'src', kind: 'folder' as const },
  ];

  it('matches label, description, and path case-insensitively', () => {
    expect(filterMentionItems(items, 'app').map((item) => item.label)).toEqual(['App.tsx']);
    expect(filterMentionItems(items, 'SRC').map((item) => item.label)).toEqual(['App.tsx', 'src']);
    expect(filterMentionItems(items, '')).toBe(items);
  });
});

describe('workspace directory to mention items', () => {
  it('maps files and folders with label, path, and parent path', () => {
    expect(workspaceEntryToMentionItem({ name: 'App.tsx', path: 'src/App.tsx', kind: 'file' })).toEqual({
      id: 'file:src/App.tsx',
      label: 'App.tsx',
      description: 'src/App.tsx',
      kind: 'file',
      path: 'src/App.tsx',
      parentPath: 'src',
    });
    expect(workspaceEntryToMentionItem({ name: 'src', path: 'src', kind: 'directory' })).toEqual({
      id: 'folder:src',
      label: 'src',
      description: 'src',
      kind: 'folder',
      path: 'src',
      parentPath: '',
    });
  });

  it('sorts folders before files and labels alphabetically', () => {
    const sorted = sortMentionItems([
      { id: 'file:b.ts', label: 'b.ts', kind: 'file' },
      { id: 'folder:z', label: 'z', kind: 'folder' },
      { id: 'file:a.ts', label: 'a.ts', kind: 'file' },
      { id: 'folder:a', label: 'a', kind: 'folder' },
    ]);
    expect(sorted.map((item) => item.id)).toEqual(['folder:a', 'folder:z', 'file:a.ts', 'file:b.ts']);
  });

  it('walks directories up to the depth limit and skips failed nested directories', async () => {
    const calls: string[] = [];
    const loader: WorkspaceDirectoryLoader = async (_workspaceId, dirPath = '') => {
      calls.push(dirPath);
      if (dirPath === '') {
        return {
          path: '',
          entries: [
            { name: 'src', path: 'src', kind: 'directory' },
            { name: 'README.md', path: 'README.md', kind: 'file' },
          ],
        };
      }
      if (dirPath === 'src') {
        return {
          path: 'src',
          entries: [
            { name: 'app', path: 'src/app', kind: 'directory' },
            { name: 'index.ts', path: 'src/index.ts', kind: 'file' },
            { name: 'broken', path: 'src/broken', kind: 'directory' },
          ],
        };
      }
      if (dirPath === 'src/app') {
        return {
          path: 'src/app',
          entries: [
            { name: 'main.tsx', path: 'src/app/main.tsx', kind: 'file' },
            { name: 'deep', path: 'src/app/deep', kind: 'directory' },
          ],
        };
      }
      throw new Error('Directory not found.');
    };

    const items = await collectWorkspaceMentionItems('ws-1', { loader, maxDepth: 3 });
    expect(calls).toEqual(['', 'src', 'src/app', 'src/broken']);
    const paths = items.map((item) => item.path);
    expect(paths).toContain('src/app/main.tsx');
    expect(paths).toContain('src/app/deep');
    expect(paths).not.toContain('src/app/deep/too-deep.ts');
    expect(paths).toContain('README.md');
    expect(items.find((item) => item.path === 'src/app/main.tsx')?.parentPath).toBe('src/app');
    expect(items.every((item) => item.kind === 'file' || item.kind === 'folder')).toBe(true);
  });

  it('rethrows when the workspace root cannot be listed', async () => {
    const loader: WorkspaceDirectoryLoader = async () => {
      throw new Error('Workspace not found.');
    };
    await expect(collectWorkspaceMentionItems('missing', { loader })).rejects.toThrow('Workspace not found.');
  });

  it('only reads workspaceStore through listWorkspaceDirectory and the active workspace selector', () => {
    const source = readComposer('useMentionItems.ts');
    expect(source).toContain("import { listWorkspaceDirectory, useWorkspaceStore } from '@/stores/workspaceStore';");
    expect(source).not.toMatch(/workspaceStore\.setState|\bwriteWorkspaceFile\b|\bdeleteWorkspaceFile\b|\bmkdirWorkspace\b/);
    expect(source).toContain('state.activeWorkspaceId');
  });
});

describe('Library menu', () => {
  const source = readComposer('LibraryMenu.tsx');

  it('uses the verbatim bundle Library copy', () => {
    expect(source).toContain("title: 'Library'");
    expect(source).toContain("loading: 'Loading Library…'");
    expect(source).toContain("empty: 'No results found.'");
    expect(source).toContain("retry: 'Try again.'");
  });

  it('renders library rows as accessible options with 16px file icons and a custom scrollbar', () => {
    expect(source).toContain('role="listbox"');
    expect(source).toContain('role="option"');
    expect(source).toContain('aria-selected={selected}');
    expect(source).toContain('<FileTypeIcon');
    expect(source).toContain('size={16}');
    expect(source).toContain('data-testid="custom-scrollbar-thumb"');
    expect(source).toContain('LIBRARY_MENU_MAX_HEIGHT = 280');
    expect(source).toContain("event.key === 'ArrowDown' || event.key === 'ArrowUp'");
    expect(source).toContain("event.key === 'Enter' || event.key === 'Tab'");
    expect(source).toContain("event.key === 'Escape'");
    expect(source).toContain('data-library-option-path');
  });
});

describe('file type icons', () => {
  const cases: Array<[string, FileTypeIconKind]> = [
    ['photo.png', 'image'],
    ['icon.svg', 'image'],
    ['package.json', 'json'],
    ['index.html', 'html'],
    ['theme.scss', 'css'],
    ['bundle.js', 'js'],
    ['App.tsx', 'ts'],
    ['README.md', 'md'],
    ['script.py', 'py'],
    ['main.rs', 'rs'],
    ['main.go', 'go'],
    ['Main.java', 'java'],
    ['Main.kt', 'kt'],
    ['lib.c', 'c'],
    ['lib.cpp', 'cpp'],
    ['Program.cs', 'cs'],
    ['app.rb', 'rb'],
    ['index.php', 'php'],
    ['run.sh', 'sh'],
    ['config.yml', 'yml'],
    ['Cargo.toml', 'toml'],
    ['data.xml', 'xml'],
    ['schema.sql', 'sql'],
    ['notes.txt', 'txt'],
    ['table.csv', 'csv'],
    ['yarn.lock', 'lock'],
    ['.env', 'env'],
    ['.env.local', 'env'],
    ['data.dat', 'dat'],
    ['app.exe', 'exe'],
    ['archive.zip', 'zip'],
    ['doc.pdf', 'pdf'],
    ['src/components/', 'folder'],
    ['folder', 'folder'],
    ['Makefile', 'default'],
    ['.gitignore', 'default'],
    ['LICENSE', 'default'],
    ['weird.unknown', 'default'],
  ];

  it('resolves extensions to the expected icon kind', () => {
    for (const [name, kind] of cases) {
      expect(resolveFileTypeIcon(name), name).toBe(kind);
    }
  });

  it('covers every declared kind with a glyph and tags the element with data-file-icon-kind', () => {
    const source = readComposer('fileTypeIcons.tsx');
    const kinds: FileTypeIconKind[] = [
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
      'c',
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
    ];
    for (const kind of kinds) {
      expect(source, kind).toMatch(new RegExp(`^\\s*(?:${kind}|'${kind}'):\\s*[A-Za-z0-9]+Icon,`, 'm'));
    }
    expect(source).toContain('data-file-icon-kind={resolved}');
    expect(source).not.toMatch(/var\(--[a-z-]+\)/);
  });
});
