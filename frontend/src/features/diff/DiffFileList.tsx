import { useMemo, useState } from 'react';
import type { GitFileChange } from '@shared/domain/git';
import { cx } from '@/lib/utils';
import { DiffStat } from './DiffStat';
import { GIT_STATUS_GLYPH, GIT_STATUS_LABEL, splitFilePath } from './fileStatus';

export interface DiffFileListProps {
  files: GitFileChange[];
  selectedPath?: string | null;
  onSelect: (path: string) => void;
  loading?: boolean;
  error?: string | null;
  onRetry?: () => void;
  title?: string;
}

export function DiffFileList({
  files,
  selectedPath,
  onSelect,
  loading = false,
  error = null,
  onRetry,
  title = 'Changed files',
}: DiffFileListProps) {
  const [filter, setFilter] = useState('');
  const normalizedFilter = filter.trim().toLowerCase();

  const visibleFiles = useMemo(() => {
    if (!normalizedFilter) return files;
    return files.filter((file) => file.path.toLowerCase().includes(normalizedFilter));
  }, [files, normalizedFilter]);

  const totals = useMemo(
    () =>
      files.reduce(
        (acc, file) => ({ additions: acc.additions + file.additions, deletions: acc.deletions + file.deletions }),
        { additions: 0, deletions: 0 },
      ),
    [files],
  );

  return (
    <div className="diff-file-list">
      <header className="diff-file-list-header">
        <span className="diff-file-list-title">{title}</span>
        <span className="diff-file-list-count">{files.length}</span>
        <DiffStat additions={totals.additions} deletions={totals.deletions} />
      </header>
      <input
        type="search"
        className="diff-file-list-search"
        placeholder="Search and filter files"
        aria-label="Search and filter files"
        value={filter}
        onChange={(event) => setFilter(event.target.value)}
      />
      {loading ? (
        <div className="diff-file-list-skeleton" aria-label="Loading changed files" role="status">
          {Array.from({ length: 5 }, (_, index) => (
            <div key={index} className="diff-file-list-skeleton-row" />
          ))}
        </div>
      ) : error ? (
        <div className="diff-file-list-message is-error" role="alert">
          <span>{error}</span>
          {onRetry && (
            <button type="button" className="ui-btn ui-btn--sm" onClick={onRetry}>
              Retry
            </button>
          )}
        </div>
      ) : files.length === 0 ? (
        <p className="diff-file-list-message">Working tree clean — no changed files.</p>
      ) : visibleFiles.length === 0 ? (
        <p className="diff-file-list-message">No files match “{filter}”.</p>
      ) : (
        <ul className="diff-file-list-items" role="listbox" aria-label="Changed files">
          {visibleFiles.map((file) => {
            const { directory, fileName } = splitFilePath(file.path);
            const selected = file.path === selectedPath;
            return (
              <li key={file.path} role="none">
                <button
                  type="button"
                  role="option"
                  aria-selected={selected}
                  className={cx('diff-file-row', selected && 'is-selected', `is-${file.status}`)}
                  onClick={() => onSelect(file.path)}
                  title={file.oldPath ? `${file.oldPath} → ${file.path}` : file.path}
                >
                  <span
                    className={cx('diff-status-badge', `diff-status-${file.status}`)}
                    aria-label={GIT_STATUS_LABEL[file.status]}
                    title={GIT_STATUS_LABEL[file.status]}
                  >
                    {GIT_STATUS_GLYPH[file.status]}
                  </span>
                  <span className="diff-file-path">
                    {directory && <span className="diff-file-directory">{directory}</span>}
                    <span className="diff-file-name">{fileName}</span>
                  </span>
                  <DiffStat additions={file.additions} deletions={file.deletions} />
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
