import { useMemo, useState } from 'react';
import {
  buildFileTree,
  collectDirectoryPaths,
  filterFileTree,
  type FileTreeNode,
} from '@shared/domain/files';
import { cx } from '@/lib/utils';
import { FileTree } from './FileTree';
import { TruncatedPath } from './TruncatedPath';
import { SearchIcon } from './viewerIcons';

export interface DirectoryPickerProps {
  value?: string;
  onChange?: (path: string) => void;
  nodes?: readonly FileTreeNode[];
  label?: string;
  placeholder?: string;
  className?: string;
}

const DEFAULT_DIRECTORY_PATHS: readonly string[] = [
  'src/index.ts',
  'src/components/Button.tsx',
  'src/features/viewers/CodeFileViewer.tsx',
  'src/features/viewers/MarkdownFileEditor.tsx',
  'src/features/markdown/index.tsx',
  'src/lib/transport.ts',
  'docs/PLAN.md',
  'docs/architecture/overview.md',
  'tests/viewers.test.ts',
  'package.json',
  'README.md',
];

const DEFAULT_DIRECTORY_NODES = buildFileTree(DEFAULT_DIRECTORY_PATHS);

export function DirectoryPicker({
  value,
  onChange,
  nodes = DEFAULT_DIRECTORY_NODES,
  label = 'Select folder',
  placeholder = 'Filter files...',
  className,
}: DirectoryPickerProps) {
  const [query, setQuery] = useState('');
  const trimmedQuery = query.trim();

  const filteredNodes = useMemo(() => filterFileTree(nodes, trimmedQuery), [nodes, trimmedQuery]);
  const searchExpandedPaths = useMemo(
    () => (trimmedQuery ? collectDirectoryPaths(filteredNodes) : undefined),
    [filteredNodes, trimmedQuery],
  );

  const handleSelect = (selectedPath: string, node: FileTreeNode): void => {
    if (node.kind !== 'directory') return;
    onChange?.(selectedPath);
  };

  return (
    <div className={cx('fv-directory-picker', className)}>
      <div className="fv-directory-picker__header">
        <span className="fv-directory-picker__label">{label}</span>
        <div className="fv-directory-picker__search">
          <SearchIcon size={13} />
          <input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder={placeholder}
            aria-label={placeholder}
            spellCheck={false}
          />
        </div>
      </div>

      <div className="fv-directory-picker__body">
        <FileTree
          key={trimmedQuery}
          nodes={filteredNodes}
          selectedPath={value}
          onSelect={handleSelect}
          defaultExpandedPaths={searchExpandedPaths}
          emptyLabel={trimmedQuery ? `No results found for "${trimmedQuery}"` : 'No folders found'}
          ariaLabel="Folders"
        />
      </div>

      <div className="fv-directory-picker__footer">
        <span className="fv-directory-picker__footer-label">Selected folder</span>
        {value ? (
          <TruncatedPath path={value} maxLeadingSegments={2} className="fv-directory-picker__value" />
        ) : (
          <span className="fv-directory-picker__value is-empty">None</span>
        )}
      </div>
    </div>
  );
}
