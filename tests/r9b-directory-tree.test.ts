import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import {
  buildDirectoryTree,
  DirectoryTree,
  MAX_DIRECTORY_TREE_ROWS,
  type DirectoryTreeNode,
} from '../frontend/src/features/conversation/DirectoryTree';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const CONVERSATION_DIR = join(ROOT, 'frontend/src/features/conversation');

function readConversation(name: string): string {
  return readFileSync(join(CONVERSATION_DIR, name), 'utf8').replace(/\r\n/g, '\n');
}

function names(nodes: DirectoryTreeNode[]): string[] {
  return nodes.map((node) => `${node.name}${node.isDir ? '/' : ''}`);
}

describe('R9-B-03 buildDirectoryTree', () => {
  it('builds a tree from flat names and trailing-slash directories in input order', () => {
    const tree = buildDirectoryTree(['README.md', 'src/', 'package.json', 'docs']);
    expect(names(tree)).toEqual(['README.md', 'src/', 'package.json', 'docs']);
    expect(tree[0].isDir).toBe(false);
    expect(tree[1].isDir).toBe(true);
    expect(tree[3].isDir).toBe(false);
    expect(tree.every((node) => node.children.length === 0)).toBe(true);
  });

  it('splits relative paths with / and \\ into nested nodes and merges shared directories', () => {
    const tree = buildDirectoryTree([
      'src/features/a.ts',
      'src/features/b.ts',
      'src\\features\\nested\\c.ts',
      'src/index.ts',
      'assets/',
      'assets/logo.png',
    ]);
    expect(names(tree)).toEqual(['src/', 'assets/']);
    expect(names(tree[0].children)).toEqual(['features/', 'index.ts']);
    expect(names(tree[0].children[0].children)).toEqual(['a.ts', 'b.ts', 'nested/']);
    expect(names(tree[0].children[0].children[2].children)).toEqual(['c.ts']);
    expect(tree[0].children[1].path).toBe('src/index.ts');
    expect(names(tree[1].children)).toEqual(['logo.png']);
    expect(tree[1].children[0].path).toBe('assets/logo.png');
  });

  it('normalizes leading/trailing slashes and ./ segments and ignores empty names', () => {
    const tree = buildDirectoryTree(['', '   ', './', './src//./a.ts', '/assets/', 'src/b.ts', '.']);
    expect(names(tree)).toEqual(['src/', 'assets/']);
    expect(names(tree[0].children)).toEqual(['a.ts', 'b.ts']);
    expect(tree[1].path).toBe('assets');
    expect(tree[1].isDir).toBe(true);
  });

  it('upgrades an earlier file node to a directory when a later path descends into it', () => {
    const tree = buildDirectoryTree(['lib', 'lib/util.ts']);
    expect(names(tree)).toEqual(['lib/']);
    expect(tree[0].isDir).toBe(true);
    expect(names(tree[0].children)).toEqual(['util.ts']);
  });

  it('accepts nested object entries with children arrays', () => {
    const tree = buildDirectoryTree([
      { name: 'src', isDir: true, children: [{ name: 'index.ts' }, { name: 'views', type: 'directory', children: ['home.tsx'] }] },
      { name: 'package.json', type: 'file' },
    ]);
    expect(names(tree)).toEqual(['src/', 'package.json']);
    expect(tree[0].children[0].path).toBe('src/index.ts');
    expect(tree[0].children[0].isDir).toBe(false);
    expect(names(tree[0].children[1].children)).toEqual(['home.tsx']);
    expect(tree[1].isDir).toBe(false);
  });

  it('accepts nested map objects and object entries with path fields', () => {
    const tree = buildDirectoryTree([
      { src: { 'index.ts': null, assets: { 'logo.png': null } } },
      { path: 'README.md', isDirectory: false },
    ]);
    expect(names(tree)).toEqual(['src/', 'README.md']);
    expect(names(tree[0].children)).toEqual(['index.ts', 'assets/']);
    expect(names(tree[0].children[1].children)).toEqual(['logo.png']);
  });

  it('handles Microsoft-style object entries with isDirectory flag and nested entries key', () => {
    const tree = buildDirectoryTree([
      { name: 'src', isDirectory: true, entries: [{ name: 'a.ts', isDirectory: false }] },
      { name: 'README.md', isDirectory: false },
    ]);
    expect(names(tree)).toEqual(['src/', 'README.md']);
    expect(names(tree[0].children)).toEqual(['a.ts']);
  });
});

describe('R9-B-03 DirectoryTree rendering contract', () => {
  it('renders the directory-listing root with the directory-tree inner container and typed rows', () => {
    const html = renderToStaticMarkup(createElement(DirectoryTree, { entries: ['src/a.ts', 'src/b.ts', 'README.md'] }));
    expect(html).toContain('data-testid="directory-listing"');
    expect(html).toContain('data-testid="directory-tree"');
    expect(html).toContain('data-testid="directory-tree-node"');
    expect(html).toContain('data-type="directory"');
    expect(html).toContain('data-type="file"');
    expect(html).toContain('data-path="src/a.ts"');
    expect(html).toContain('data-testid="directory-tree-toggle"');
    expect(html).toMatch(/data-depth="0"[^>]*style="padding-left:12px"/);
    expect(html).toMatch(/data-depth="1"[^>]*style="padding-left:28px"/);
    expect(html).toContain('aria-expanded="true"');
  });

  it('clamps to 18 rows with Show more and exposes Show less when expanded', () => {
    const entries = Array.from({ length: 25 }, (_, index) => `file-${String(index).padStart(2, '0')}.ts`);
    const html = renderToStaticMarkup(createElement(DirectoryTree, { entries }));
    const nodeCount = (html.match(/data-testid="directory-tree-node"/g) ?? []).length;
    expect(MAX_DIRECTORY_TREE_ROWS).toBe(18);
    expect(nodeCount).toBe(18);
    expect(html).toContain('data-testid="directory-tree-show-more"');
    expect(html).toContain('Show more');
    expect(html).not.toContain('file-24.ts');
    const source = readConversation('DirectoryTree.tsx');
    expect(source).toContain("expanded ? 'Show less' : 'Show more'");
    expect(source).toContain('transition-transform duration-150 ease-out');
  });

  it('hides children of collapsed folders through the collapse state source', () => {
    const source = readConversation('DirectoryTree.tsx');
    expect(source).toMatch(/collapsed\.has\(node\.path\)/);
    expect(source).toMatch(/flattenVisible\(node\.children, collapsed, depth \+ 1, out\)/);
    expect(source).toMatch(/setCollapsed\(/);
  });
});

describe('R9-B-03 conversation wiring', () => {
  it('ViewTool renders listing results through DirectoryTree and titles list tools', () => {
    const source = readConversation('ViewTool.tsx');
    expect(source).toContain("from './DirectoryTree'");
    expect(source).toContain('<DirectoryTree entries={entries} />');
    expect(source).toContain("List dir: ${path || 'workspace root'}");
    expect(source).toContain('export function parseListingEntries');
    expect(source).not.toContain('visibleEntries');
  });

  it('ToolCallRow generic listing branch uses DirectoryTree', () => {
    const source = readConversation('ToolCallRow.tsx');
    expect(source).toContain("from './DirectoryTree'");
    expect(source).toContain('<DirectoryTree entries={listingEntries} />');
    expect(source).not.toContain('visibleEntries');
  });

  it('WriteFileTool Create card header shows Create <basename> + DiffStat +N with a single copy button and timing meta', () => {
    const source = readConversation('WriteFileTool.tsx');
    expect(source).toContain("from '../diff/DiffStat'");
    expect(source).toContain('Create {name}');
    expect(source).toContain('<DiffStat insertions={rows.length} deletions={0}');
    expect(source.match(/data-testid="write-copy-button"/g) ?? []).toHaveLength(1);
    expect(source).toContain('<ToolMetaFooter message={message} lines={rows.length} outputText={content} />');
    expect(source).toContain('Started ');
    expect(source).toContain('Duration ');
  });
});
