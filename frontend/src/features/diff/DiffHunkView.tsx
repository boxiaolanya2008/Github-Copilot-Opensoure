import { Fragment, type ReactNode } from 'react';
import type { DiffRow } from '@shared/domain/git';

export interface DiffCodeRowProps {
  row: DiffRow;
  filePath?: string;
  displayIndex?: number;
}

export function DiffCodeRow({ row, filePath, displayIndex }: DiffCodeRowProps) {
  const sign = row.sign ?? ' ';
  const rowKindClass = sign === '+' ? 'diff-row-add' : sign === '-' ? 'diff-row-del' : 'diff-row-ctx';
  const side = sign === '-' ? 'deletions' : 'additions';
  return (
    <div
      className={`diff-row diff-row-code ${rowKindClass}`}
      data-diff-row-index={row.row_index}
      data-row-index={row.row_index}
      data-row-kind="code_line"
      data-diff-file-path={filePath ?? row.file_path}
      data-display-index={displayIndex}
    >
      <div className="diff-cell diff-cell-old" data-diff-side="deletions">
        {row.old_line ?? ''}
      </div>
      <div className="diff-cell diff-cell-new" data-diff-side="additions">
        {row.new_line ?? ''}
      </div>
      <div className="diff-cell diff-cell-sign" data-diff-side={side}>
        {sign}
      </div>
      <div className="diff-cell diff-cell-text" data-diff-side={side} data-diff-text-cell="true" data-select-all-text>
        <span className="diff-code-scroll-text">{row.text}</span>
      </div>
    </div>
  );
}

export interface DiffHunkViewProps {
  header: string;
  headerRowIndex: number;
  rows: DiffRow[];
  filePath?: string;
  collapsed?: boolean;
  onToggleCollapse?: () => void;
  displayIndexStart?: number;
  renderAfterRow?: (row: DiffRow, displayIndex: number) => ReactNode;
}

const HUNK_HEADER_PATTERN = /^@@\s/;

export function DiffHunkView({
  header,
  headerRowIndex,
  rows,
  filePath,
  collapsed = false,
  onToggleCollapse,
  displayIndexStart = 0,
  renderAfterRow,
}: DiffHunkViewProps) {
  const isNotice = !HUNK_HEADER_PATTERN.test(header);
  const interactive = typeof onToggleCollapse === 'function';
  let displayIndex = displayIndexStart + 1;

  return (
    <Fragment>
      <div
        className={`diff-row diff-row-hunk${isNotice ? ' diff-row-hunk-notice' : ''}`}
        data-row-index={headerRowIndex}
        data-row-kind="hunk_header"
        data-diff-file-path={filePath}
        data-display-index={displayIndexStart}
        role={interactive ? 'button' : undefined}
        tabIndex={interactive ? 0 : undefined}
        aria-expanded={interactive ? !collapsed : undefined}
        onClick={interactive ? onToggleCollapse : undefined}
        onKeyDown={
          interactive
            ? (event) => {
                if (event.key === 'Enter' || event.key === ' ') {
                  event.preventDefault();
                  onToggleCollapse?.();
                }
              }
            : undefined
        }
        style={interactive ? { cursor: 'pointer' } : undefined}
      >
        <div className="diff-cell diff-cell-hunk" data-selectable="true" data-select-all-text>
          {interactive && (
            <span aria-hidden="true" style={{ display: 'inline-block', width: 12 }}>
              {collapsed ? '▸' : '▾'}
            </span>
          )}
          <span className="diff-code-scroll-text">{header}</span>
        </div>
      </div>
      {!collapsed &&
        rows.map((row) => {
          const index = displayIndex;
          displayIndex += 1;
          return (
            <Fragment key={row.row_index}>
              <DiffCodeRow row={row} filePath={filePath} displayIndex={index} />
              {renderAfterRow ? renderAfterRow(row, index) : null}
            </Fragment>
          );
        })}
    </Fragment>
  );
}
