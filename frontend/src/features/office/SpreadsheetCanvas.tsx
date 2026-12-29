import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createBlankArtifact } from './blankArtifact';
import { loadOfficeDocument, saveOfficeDocument } from './officeDocumentStorage';
import { WorkbookEvaluator, cellKey, columnLabel } from './spreadsheetModel';
import type { CellCoord } from './spreadsheetModel';
import type { ExcelArtifact, Workbook, WorkbookSheet } from './types';

export interface SpreadsheetCanvasProps {
  artifact?: ExcelArtifact;
  artifactVersion?: number;
  readOnly?: boolean;
  suppressLoadingIndicator?: boolean;
  onLoadingChange?: (loading: boolean) => void;
  onWorkbookChange?: (workbook: Workbook) => void;
}

const COLUMN_WIDTH = 100;
const ROW_HEIGHT = 26;
const ROW_HEADER_WIDTH = 48;
const COLUMN_HEADER_HEIGHT = 28;

interface Selection {
  anchor: CellCoord;
  focus: CellCoord;
}

function cloneWorkbook(workbook: Workbook): Workbook {
  return {
    ...workbook,
    sheets: workbook.sheets.map((sheet) => ({ ...sheet, cells: { ...sheet.cells } })),
  };
}

function normalizeSelection(selection: Selection) {
  return {
    top: Math.min(selection.anchor.row, selection.focus.row),
    bottom: Math.max(selection.anchor.row, selection.focus.row),
    left: Math.min(selection.anchor.col, selection.focus.col),
    right: Math.max(selection.anchor.col, selection.focus.col),
  };
}

function selectionLabel(selection: Selection): string {
  const { top, bottom, left, right } = normalizeSelection(selection);
  const start = `${columnLabel(left)}${top + 1}`;
  if (top === bottom && left === right) return start;
  return `${start}:${columnLabel(right)}${bottom + 1}`;
}

function isNumericDisplay(text: string): boolean {
  return text !== '' && Number.isFinite(Number(text));
}

function applyCellInput(sheet: WorkbookSheet, row: number, col: number, raw: string): WorkbookSheet {
  const key = cellKey(row, col);
  const cells = { ...sheet.cells };
  if (raw === '') delete cells[key];
  else cells[key] = raw;
  return { ...sheet, cells };
}

export function SpreadsheetCanvas({
  artifact,
  artifactVersion,
  readOnly = false,
  suppressLoadingIndicator = false,
  onLoadingChange,
  onWorkbookChange,
}: SpreadsheetCanvasProps) {
  const source = artifact ?? createBlankArtifact('excel');
  const [workbook, setWorkbook] = useState<Workbook>(() =>
    cloneWorkbook(loadOfficeDocument<Workbook>('excel', source.workbook.id) ?? source.workbook),
  );
  const [activeSheetId, setActiveSheetId] = useState<string>(() => workbook.sheets[0]?.id ?? '');
  const [selection, setSelection] = useState<Selection>({ anchor: { row: 0, col: 0 }, focus: { row: 0, col: 0 } });
  const [editing, setEditing] = useState<{ row: number; col: number; draft: string } | null>(null);
  const [dirty, setDirty] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const gridRef = useRef<HTMLDivElement>(null);
  const sourceKey = `${source.id}:${artifactVersion ?? source.metadata.version ?? 0}`;

  useEffect(() => {
    const stored = loadOfficeDocument<Workbook>('excel', source.workbook.id);
    const next = cloneWorkbook(stored ?? source.workbook);
    setWorkbook(next);
    setActiveSheetId(next.sheets[0]?.id ?? '');
    setSelection({ anchor: { row: 0, col: 0 }, focus: { row: 0, col: 0 } });
    setEditing(null);
    setDirty(false);
    setError(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sourceKey]);

  useEffect(() => {
    if (workbook.sheets.length === 0) return;
    saveOfficeDocument('excel', workbook.id, workbook);
  }, [workbook]);

  useEffect(() => {
    onLoadingChange?.(loading);
  }, [loading, onLoadingChange]);

  useEffect(() => {
    if (!loading) return;
    const frame = requestAnimationFrame(() => setLoading(false));
    return () => cancelAnimationFrame(frame);
  }, [loading, sourceKey]);

  const sheet = workbook.sheets.find((item) => item.id === activeSheetId) ?? workbook.sheets[0];
  const evaluator = useMemo(() => (sheet ? new WorkbookEvaluator(sheet) : null), [sheet]);
  const activeCell = selection.focus;

  const updateSheet = useCallback(
    (updater: (current: WorkbookSheet) => WorkbookSheet) => {
      if (readOnly || !sheet) return;
      const next: Workbook = {
        ...workbook,
        sheets: workbook.sheets.map((item) => (item.id === sheet.id ? updater(item) : item)),
      };
      setWorkbook(next);
      onWorkbookChange?.(next);
      setDirty(true);
      setError(null);
    },
    [onWorkbookChange, readOnly, sheet, workbook],
  );

  const commitCell = useCallback(
    (row: number, col: number, raw: string) => {
      if (readOnly) return;
      const currentRaw = sheet?.cells[cellKey(row, col)] ?? '';
      if (currentRaw !== raw) updateSheet((item) => applyCellInput(item, row, col, raw));
    },
    [readOnly, sheet, updateSheet],
  );

  const moveSelection = useCallback(
    (row: number, col: number, extend: boolean) => {
      const maxRow = (sheet?.rowCount ?? 1) - 1;
      const maxCol = (sheet?.columnCount ?? 1) - 1;
      const next = { row: Math.max(0, Math.min(maxRow, row)), col: Math.max(0, Math.min(maxCol, col)) };
      setSelection((current) => (extend ? { anchor: current.anchor, focus: next } : { anchor: next, focus: next }));
      requestAnimationFrame(() => gridRef.current?.focus());
    },
    [sheet],
  );

  const beginEdit = useCallback(
    (row: number, col: number, initial?: string) => {
      if (readOnly) return;
      const raw = initial ?? sheet?.cells[cellKey(row, col)] ?? '';
      setEditing({ row, col, draft: raw });
    },
    [readOnly, sheet],
  );

  const finishEdit = useCallback(
    (moveRowDelta: number, moveColDelta: number) => {
      if (!editing) return;
      const { row, col, draft } = editing;
      setEditing(null);
      commitCell(row, col, draft);
      if (moveRowDelta !== 0 || moveColDelta !== 0) {
        moveSelection(row + moveRowDelta, col + moveColDelta, false);
      }
    },
    [commitCell, editing, moveSelection],
  );

  const clearSelection = useCallback(() => {
    if (readOnly || !sheet) return;
    const { top, bottom, left, right } = normalizeSelection(selection);
    updateSheet((item) => {
      const cells = { ...item.cells };
      for (let r = top; r <= bottom; r += 1) {
        for (let c = left; c <= right; c += 1) delete cells[cellKey(r, c)];
      }
      return { ...item, cells };
    });
  }, [readOnly, selection, sheet, updateSheet]);

  const handleGridKeyDown = useCallback(
    (event: React.KeyboardEvent<HTMLDivElement>) => {
      if (editing) return;
      const { row, col } = activeCell;
      const extend = event.shiftKey;
      switch (event.key) {
        case 'ArrowUp':
          event.preventDefault();
          moveSelection(row - 1, col, extend);
          return;
        case 'ArrowDown':
          event.preventDefault();
          moveSelection(row + 1, col, extend);
          return;
        case 'ArrowLeft':
          event.preventDefault();
          moveSelection(row, col - 1, extend);
          return;
        case 'ArrowRight':
        case 'Tab':
          event.preventDefault();
          moveSelection(row, col + 1, extend);
          return;
        case 'Enter':
          event.preventDefault();
          moveSelection(event.shiftKey ? row - 1 : row + 1, col, false);
          return;
        case 'F2':
          event.preventDefault();
          beginEdit(row, col);
          return;
        case 'Backspace':
        case 'Delete':
          event.preventDefault();
          clearSelection();
          return;
        case 'Escape':
          setSelection({ anchor: activeCell, focus: activeCell });
          return;
        default:
          if (event.key.length === 1 && !event.metaKey && !event.ctrlKey && !event.altKey) {
            event.preventDefault();
            beginEdit(row, col, event.key);
          }
      }
    },
    [activeCell, beginEdit, clearSelection, editing, moveSelection],
  );

  const save = useCallback(() => {
    if (readOnly || !dirty) return;
    setError(null);
    if (!saveOfficeDocument('excel', workbook.id, workbook)) {
      setError('Could not save this workbook.');
      return;
    }
    setDirty(false);
    onWorkbookChange?.(workbook);
  }, [dirty, onWorkbookChange, readOnly, workbook]);

  const addSheet = useCallback(() => {
    if (readOnly) return;
    const used = new Set(workbook.sheets.map((item) => item.name));
    let index = workbook.sheets.length + 1;
    let name = `Sheet${index}`;
    while (used.has(name)) {
      index += 1;
      name = `Sheet${index}`;
    }
    const nextSheet: WorkbookSheet = {
      id: `sheet-${Date.now()}-${index}`,
      name,
      rowCount: 60,
      columnCount: 16,
      cells: {},
    };
    setWorkbook((current) => ({ ...current, sheets: [...current.sheets, nextSheet] }));
    setActiveSheetId(nextSheet.id);
    setEditing(null);
    setSelection({ anchor: { row: 0, col: 0 }, focus: { row: 0, col: 0 } });
    setDirty(true);
  }, [readOnly, workbook.sheets]);

  if (!sheet || !evaluator) {
    return (
      <div className="flex h-full min-h-0 flex-col" data-testid="excel-canvas">
        <div className="absolute inset-0 flex items-center justify-center bg-default p-6 text-center text-muted">
          This workbook has no sheets.
        </div>
      </div>
    );
  }

  const { top, bottom, left, right } = normalizeSelection(selection);
  const activeRaw = sheet.cells[cellKey(activeCell.row, activeCell.col)] ?? '';
  const columns = Array.from({ length: sheet.columnCount }, (_, index) => index);
  const rows = Array.from({ length: sheet.rowCount }, (_, index) => index);

  return (
    <div className="flex h-full min-h-0 flex-col" data-testid="excel-canvas">
      {readOnly ? null : (
        <>
          <div className="flex min-h-10 items-center justify-between gap-3 border-b border-muted px-3 py-1.5">
            <div className="min-w-0 text-body-small text-muted" data-testid="excel-canvas-status">
              {error ? (
                <span className="text-danger">{error}</span>
              ) : dirty ? (
                <span>Unsaved changes</span>
              ) : (
                <span>All changes saved</span>
              )}
            </div>
            <div className="flex shrink-0 items-center gap-2">
              {error ? (
                <button
                  type="button"
                  className="rounded-medium border border-muted bg-default px-2 py-1 text-body-small text-default hover:bg-muted"
                  onClick={() => {
                    setError(null);
                    setWorkbook(cloneWorkbook(source.workbook));
                    setDirty(false);
                  }}
                >
                  Reload
                </button>
              ) : null}
              <button
                type="button"
                className="rounded-medium border border-muted px-2 py-1 text-body-small disabled:opacity-50"
                style={{
                  background: 'var(--bgColor-accent-emphasis)',
                  borderColor: 'var(--borderColor-accent-emphasis)',
                  color: 'var(--fgColor-onEmphasis)',
                }}
                disabled={!dirty}
                onClick={save}
              >
                Save
              </button>
            </div>
          </div>
          <div className="flex min-h-10 items-center gap-2 border-b border-muted bg-default px-3 py-1.5">
            <input
              readOnly
              aria-label="Name box"
              value={selectionLabel(selection)}
              className="h-7 w-20 rounded-medium border border-muted bg-muted px-1.5 text-body-small text-default outline-none"
            />
            <span className="mx-1 h-4 w-px bg-muted" aria-hidden="true" />
            <span className="shrink-0 text-body-small font-mono text-muted" aria-hidden="true">
              fx
            </span>
            <input
              aria-label="Formula bar"
              value={editing ? editing.draft : activeRaw}
              placeholder="Enter a value or formula"
              onChange={(event) => {
                if (editing) {
                  setEditing({ ...editing, draft: event.target.value });
                } else {
                  beginEdit(activeCell.row, activeCell.col, event.target.value);
                }
              }}
              onKeyDown={(event) => {
                if (event.key === 'Enter') {
                  event.preventDefault();
                  if (editing) finishEdit(1, 0);
                } else if (event.key === 'Escape') {
                  event.preventDefault();
                  setEditing(null);
                }
              }}
              onBlur={() => {
                if (editing) finishEdit(0, 0);
              }}
              onFocus={() => {
                if (!editing) beginEdit(activeCell.row, activeCell.col);
              }}
              className="h-7 min-w-0 flex-1 rounded-medium border border-muted bg-default px-1.5 text-body-small text-default outline-none"
            />
          </div>
        </>
      )}
      <div className="relative min-h-0 flex-1">
        <div
          ref={gridRef}
          tabIndex={0}
          role="grid"
          aria-label="Workbook grid"
          aria-readonly={readOnly}
          onKeyDown={handleGridKeyDown}
          className="absolute inset-0 overflow-auto outline-none"
          data-testid="excel-canvas-grid"
        >
          <table className="border-separate" style={{ borderSpacing: 0, tableLayout: 'fixed', width: ROW_HEADER_WIDTH + columns.length * COLUMN_WIDTH }}>
            <colgroup>
              <col style={{ width: ROW_HEADER_WIDTH }} />
              {columns.map((col) => (
                <col key={col} style={{ width: COLUMN_WIDTH }} />
              ))}
            </colgroup>
            <thead>
              <tr>
                <th
                  className="sticky top-0 left-0 z-20 bg-muted text-caption text-muted"
                  style={{ height: COLUMN_HEADER_HEIGHT, borderRight: '1px solid var(--borderColor-muted)', borderBottom: '1px solid var(--borderColor-muted)' }}
                />
                {columns.map((col) => {
                  const selected = col >= left && col <= right;
                  return (
                    <th
                      key={col}
                      className="sticky top-0 z-10 text-center text-body-small font-normal text-muted"
                      style={{
                        height: COLUMN_HEADER_HEIGHT,
                        background: selected ? 'var(--bgColor-neutral-muted)' : 'var(--bgColor-muted)',
                        borderRight: '1px solid var(--borderColor-muted)',
                        borderBottom: '1px solid var(--borderColor-muted)',
                      }}
                    >
                      {columnLabel(col)}
                    </th>
                  );
                })}
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row}>
                  <th
                    className="sticky left-0 z-10 text-center text-body-small font-normal tabular-nums text-muted"
                    style={{
                      height: ROW_HEIGHT,
                      background: row >= top && row <= bottom ? 'var(--bgColor-neutral-muted)' : 'var(--bgColor-muted)',
                      borderRight: '1px solid var(--borderColor-muted)',
                      borderBottom: '1px solid var(--borderColor-muted)',
                    }}
                  >
                    {row + 1}
                  </th>
                  {columns.map((col) => {
                    const key = cellKey(row, col);
                    const isSelected = row >= top && row <= bottom && col >= left && col <= right;
                    const isAnchor = row === activeCell.row && col === activeCell.col;
                    const isEditing = editing !== null && editing.row === row && editing.col === col;
                    const display = evaluator.display(row, col);
                    const raw = sheet.cells[key] ?? '';
                    return (
                      <td
                        key={col}
                        role="gridcell"
                        aria-selected={isSelected}
                        onMouseDown={(event) => {
                          if (event.shiftKey) {
                            setSelection((current) => ({ anchor: current.anchor, focus: { row, col } }));
                          } else {
                            setSelection({ anchor: { row, col }, focus: { row, col } });
                          }
                          if (editing && (editing.row !== row || editing.col !== col)) finishEdit(0, 0);
                          gridRef.current?.focus({ preventScroll: true });
                        }}
                        onDoubleClick={() => beginEdit(row, col)}
                        style={{
                          height: ROW_HEIGHT,
                          padding: 0,
                          borderRight: '1px solid var(--borderColor-muted)',
                          borderBottom: '1px solid var(--borderColor-muted)',
                          background: isSelected
                            ? 'var(--bgColor-accent-muted)'
                            : raw.startsWith('=')
                              ? 'var(--bgColor-muted)'
                              : 'var(--bgColor-default)',
                          outline: isAnchor ? '2px solid var(--outline-color-focus-default)' : 'none',
                          outlineOffset: -2,
                        }}
                      >
                        {isEditing ? (
                          <input
                            autoFocus
                            aria-label={`Cell ${columnLabel(col)}${row + 1}`}
                            value={editing.draft}
                            onChange={(event) => setEditing({ ...editing, draft: event.target.value })}
                            onKeyDown={(event) => {
                              event.stopPropagation();
                              if (event.key === 'Enter') {
                                event.preventDefault();
                                finishEdit(1, 0);
                              } else if (event.key === 'Tab') {
                                event.preventDefault();
                                finishEdit(0, event.shiftKey ? -1 : 1);
                              } else if (event.key === 'Escape') {
                                event.preventDefault();
                                setEditing(null);
                              }
                            }}
                            onBlur={() => finishEdit(0, 0)}
                            className="h-full w-full bg-default px-1.5 text-body-small text-default outline-none"
                          />
                        ) : (
                          <div
                            className="truncate px-1.5 text-body-small text-default"
                            style={{
                              textAlign: isNumericDisplay(display) ? 'right' : 'left',
                              color: display.startsWith('#') ? 'var(--fgColor-danger)' : undefined,
                              fontVariantNumeric: 'tabular-nums',
                            }}
                            title={raw.startsWith('=') ? raw : undefined}
                          >
                            {display}
                          </div>
                        )}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {loading && !suppressLoadingIndicator ? (
          <div className="absolute inset-0 flex items-center justify-center bg-default/80">
            <span className="sr-only">Loading workbook</span>
            <div className="text-body-small text-muted" aria-hidden="true">
              Loading workbook
            </div>
          </div>
        ) : null}
        {error ? (
          <div className="absolute inset-0 flex items-center justify-center bg-default p-6 text-center text-muted">
            {error}
          </div>
        ) : null}
      </div>
      {readOnly ? null : (
        <div className="flex shrink-0 items-center gap-1 border-t border-muted bg-default px-2 py-1">
          {workbook.sheets.map((item) => {
            const active = item.id === sheet.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setEditing(null);
                  setActiveSheetId(item.id);
                  setSelection({ anchor: { row: 0, col: 0 }, focus: { row: 0, col: 0 } });
                }}
                aria-current={active ? 'true' : undefined}
                className="rounded-medium px-2 py-1 text-body-small"
                style={{
                  background: active ? 'var(--bgColor-accent-muted)' : 'transparent',
                  color: active ? 'var(--fgColor-accent)' : 'var(--fgColor-muted)',
                  fontWeight: active ? 600 : 400,
                }}
              >
                {item.name}
              </button>
            );
          })}
          <button
            type="button"
            aria-label="Add sheet"
            onClick={addSheet}
            className="rounded-medium px-1.5 py-1 text-body-small text-muted hover:bg-muted"
          >
            +
          </button>
        </div>
      )}
    </div>
  );
}
