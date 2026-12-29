import type { DiffDocumentFile, GitFileStatus } from '@shared/domain/git';
import { DiffStat } from './DiffStat';

const STATUS_COLOR: Record<GitFileStatus, string> = {
  added: 'text-success',
  untracked: 'text-success',
  deleted: 'text-danger',
  conflict: 'text-attention-emphasis',
  modified: 'text-muted',
  renamed: 'text-muted',
  copied: 'text-muted',
  changed: 'text-muted',
};

function StatusGlyph({ status }: { status: GitFileStatus }) {
  return (
    <svg
      viewBox="0 0 16 16"
      width={16}
      height={16}
      aria-hidden="true"
      className={`shrink-0 !size-4 ${STATUS_COLOR[status] ?? 'text-muted'}`}
      fill="none"
      stroke="currentColor"
      strokeWidth="1.4"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M4 1.75h5l3 3v9.5H4z" />
      <path d="M9 1.75v3h3" />
      {status === 'added' || status === 'untracked' ? <path d="M8 7.5v3.5M6.25 9.25h3.5" /> : null}
      {status === 'deleted' ? <path d="M6.25 9.25h3.5" /> : null}
      {status === 'renamed' ? <path d="M6 7.75h4m0 0-1.5-1.5M10 7.75l-1.5 1.5" /> : null}
      {status === 'conflict' ? <path d="M8 7.25v2M8 11.25v.01" /> : null}
    </svg>
  );
}

export interface DiffFileHeaderProps {
  file: DiffDocumentFile;
  collapsed?: boolean;
  onToggleCollapsed?: () => void;
  reviewed?: boolean;
  onReviewedChange?: (reviewed: boolean) => void;
  onOpenFile?: (path: string) => void;
  isGenerated?: boolean;
}

export function DiffFileHeader({
  file,
  collapsed = false,
  onToggleCollapsed,
  reviewed = false,
  onReviewedChange,
  onOpenFile,
  isGenerated = false,
}: DiffFileHeaderProps) {
  const displayPath = file.path;
  const oldPath = file.old_path ?? undefined;
  const isRename = Boolean(oldPath && oldPath !== file.path);
  const hasStats = file.additions > 0 || file.deletions > 0;

  return (
    <div
      className="group relative flex h-full min-h-0 w-full min-w-0 items-center gap-1 rounded-[inherit] py-1 pl-3 pr-2 font-sans"
      style={{ height: 40 }}
      data-selection-ignore="true"
      data-testid="diff-file-header"
      data-file-path={file.path}
    >
      {onToggleCollapsed && (
        <button
          type="button"
          data-testid="diff-file-header-toggle"
          className="absolute inset-0 z-0 cursor-default rounded-[inherit] text-left focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-focus-default"
          aria-label={collapsed ? `Expand ${displayPath}` : `Collapse ${displayPath}`}
          aria-expanded={!collapsed}
          onClick={onToggleCollapsed}
        />
      )}
      <div
        data-testid="diff-file-header-title"
        className="relative z-10 flex min-w-0 flex-1 items-center gap-2.5 overflow-hidden pointer-events-none"
      >
        <span
          data-testid="diff-file-header-file-icon"
          className="group/file-icon-toggle pointer-events-auto relative inline-flex size-5 shrink-0 items-center justify-center"
        >
          <span aria-hidden="true" className="absolute inset-0 inline-flex items-center justify-center">
            <StatusGlyph status={file.status} />
          </span>
        </span>
        <div
          data-testid="diff-file-header-copy-path-container"
          className="flex min-w-0 flex-1 items-center overflow-hidden rounded-medium text-left pointer-events-none"
          aria-label={`File path ${displayPath}`}
        >
          <div data-testid="diff-file-header-path-slot" className="min-w-0 flex-1 cursor-default overflow-hidden">
            {isRename ? (
              <div className="flex min-w-0 items-center gap-1.5 overflow-hidden">
                <div data-testid="diff-file-header-rename-old-slot" className="min-w-0 max-w-[45%] shrink overflow-hidden">
                  <span className="block truncate text-body-ui text-default">{oldPath}</span>
                </div>
                <span data-testid="diff-file-header-rename-arrow" className="shrink-0 text-body-ui text-muted">
                  →
                </span>
                <div data-testid="diff-file-header-rename-new-slot" className="min-w-0 flex-1 basis-0 overflow-hidden">
                  <span className="block truncate text-body-ui font-medium text-default">{displayPath}</span>
                </div>
              </div>
            ) : (
              <span className="block truncate text-body-ui font-medium text-default">{displayPath}</span>
            )}
          </div>
        </div>
      </div>
      <div data-testid="diff-file-header-right-slot" className="relative z-10 ml-auto flex shrink-0 items-center gap-1 pointer-events-none">
        <span data-testid="diff-file-header-idle-stat" className="flex items-center gap-1 justify-self-end">
          {isGenerated && (
            <span
              data-testid="diff-file-header-generated"
              className="mr-1 inline-flex shrink-0 items-center rounded-full border border-muted px-1.5 text-caption text-muted"
            >
              Generated
            </span>
          )}
          {hasStats && (
            <span data-testid="diff-file-header-diffstat" className="inline-flex shrink-0 items-center">
              <DiffStat insertions={file.additions} deletions={file.deletions} size="small" />
            </span>
          )}
        </span>
        {onReviewedChange && (
          <label
            data-testid="diff-file-header-reviewed"
            className="pointer-events-auto flex h-6 shrink-0 items-center! gap-1.5! rounded-medium px-1.5 text-body-small leading-none text-muted transition-colors duration-150 hover:bg-button-invisible-hover"
            onPointerDown={(event) => event.stopPropagation()}
            onClick={(event) => event.stopPropagation()}
          >
            <input type="checkbox" className="size-3!" checked={reviewed} onChange={(event) => onReviewedChange(event.target.checked)} />
            <span className="text-body-small leading-none text-muted">Reviewed</span>
          </label>
        )}
        <div
          data-testid="diff-file-header-trailing"
          className="flex items-center gap-1 justify-self-end opacity-0 pointer-events-none group-hover:pointer-events-auto group-hover:opacity-100 group-has-focus-visible:pointer-events-auto group-has-focus-visible:opacity-100"
          onPointerDown={(event) => event.stopPropagation()}
        >
          {onOpenFile && (
            <button
              type="button"
              data-testid="diff-file-header-open-file-action"
              className="pointer-events-auto inline-flex h-5 items-center rounded-medium px-1 text-body-small text-muted hover:bg-button-invisible-hover focus-visible:pointer-events-auto focus-visible:opacity-100"
              aria-label={`Open file in a new tab ${displayPath}`}
              onClick={(event) => {
                event.stopPropagation();
                onOpenFile(file.path);
              }}
            >
              Open file
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
