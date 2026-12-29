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
        <span className="diff-line-selection-indicator" data-diff-side={side === 'deletions' ? 'deletions' : 'additions'} aria-hidden="true" />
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
  isLastDisplayItem?: boolean;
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
  isLastDisplayItem = false,
  renderAfterRow,
}: DiffHunkViewProps) {
  const isNotice = !HUNK_HEADER_PATTERN.test(header);
  const noticeClass = isNotice ? ` diff-row-hunk-notice${isLastDisplayItem ? ' diff-row-hunk-notice-last' : ''}` : '';
  let displayIndex = displayIndexStart + 1;

  return (
    <Fragment>
      <div
        className={`diff-row diff-row-hunk${noticeClass}`}
        data-row-index={headerRowIndex}
        data-row-kind="hunk_header"
        data-diff-file-path={filePath}
        data-display-index={displayIndexStart}
        onClick={onToggleCollapse}
      >
        <div className="diff-cell diff-cell-hunk" data-selectable="true" data-select-all-text>
          {isNotice ? header : <span className="diff-code-scroll-text">{header}</span>}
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
