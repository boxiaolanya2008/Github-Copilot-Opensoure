import { Fragment, useEffect, useMemo, useRef, useState, type KeyboardEvent, type MouseEvent } from 'react';
import { SheetEvaluator, summarizeSelection, type FormulaEvaluation } from './spreadsheetFormulas';
import {
  columnLabel,
  encodeCellAddress,
  normalizeSelection,
} from './spreadsheetRefs';
import { createDemoSpreadsheetState } from './officeDemoData';
import type {
  SpreadsheetCanvasProps,
  SpreadsheetCanvasState,
  SpreadsheetCellAddress,
  SpreadsheetSheet,
} from './types';

interface SpreadsheetSelection {
  anchor: SpreadsheetCellAddress;
  focus: SpreadsheetCellAddress;
}

interface CellEditing {
  address: SpreadsheetCellAddress;
  draft: string;
}

function sameAddress(left: SpreadsheetCellAddress, right: SpreadsheetCellAddress): boolean {
  return left.row === right.row && left.column === right.column;
}

function formatSummaryValue(value: number): string {
  if (Number.isInteger(value)) {
    return String(value);
  }
  return String(Number(value.toPrecision(10)));
}

export function SpreadsheetCanvas({
  title,
  state,
  defaultState,
  onStateChange,
  readOnly = false,
}: SpreadsheetCanvasProps) {
  const [innerState, setInnerState] = useState<SpreadsheetCanvasState>(
    () => state ?? defaultState ?? createDemoSpreadsheetState(),
  );
  const stateRef = useRef(innerState);
  stateRef.current = innerState;
  const [selection, setSelection] = useState<SpreadsheetSelection>({
    anchor: { row: 0, column: 0 },
    focus: { row: 0, column: 0 },
  });
  const [editing, setEditing] = useState<CellEditing | null>(null);
  const gridRef = useRef<HTMLDivElement | null>(null);
  const editorInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (state) {
      stateRef.current = state;
      setInnerState(state);
    }
  }, [state]);

  const activeSheet = innerState.sheets.find((sheet) => sheet.id === innerState.activeSheetId) ?? innerState.sheets[0];

  useEffect(() => {
    setSelection({ anchor: { row: 0, column: 0 }, focus: { row: 0, column: 0 } });
    setEditing(null);
  }, [innerState.activeSheetId]);

  useEffect(() => {
    if (editing) {
      editorInputRef.current?.focus();
      editorInputRef.current?.select();
    }
  }, [editing?.address.row, editing?.address.column]);

  const rowCount = activeSheet?.rowCount ?? 0;
  const columnCount = activeSheet?.columnCount ?? 0;

  const clampAddress = (address: SpreadsheetCellAddress): SpreadsheetCellAddress => ({
    row: Math.min(Math.max(0, address.row), Math.max(0, rowCount - 1)),
    column: Math.min(Math.max(0, address.column), Math.max(0, columnCount - 1)),
  });

  const anchor = clampAddress(selection.anchor);
  const focus = clampAddress(selection.focus);
  const selectedKey = encodeCellAddress(focus);

  const evaluations = useMemo(() => {
    const map = new Map<string, FormulaEvaluation>();
    if (!activeSheet) {
      return map;
    }
    const evaluator = new SheetEvaluator(activeSheet);
    for (let row = 0; row < activeSheet.rowCount; row += 1) {
      for (let column = 0; column < activeSheet.columnCount; column += 1) {
        const address = { row, column };
        map.set(encodeCellAddress(address), evaluator.evaluate(address));
      }
    }
    return map;
  }, [activeSheet]);

  const selectionSummary = useMemo(() => {
    if (!activeSheet) {
      return { count: 0, sum: 0, average: 0 };
    }
    const bounds = normalizeSelection(anchor, focus);
    const addresses: SpreadsheetCellAddress[] = [];
    for (let row = bounds.startRow; row <= bounds.endRow; row += 1) {
      for (let column = bounds.startColumn; column <= bounds.endColumn; column += 1) {
        addresses.push({ row, column });
      }
    }
    return summarizeSelection(activeSheet, addresses);
  }, [activeSheet, anchor.row, anchor.column, focus.row, focus.column]);

  const commitState = (next: SpreadsheetCanvasState) => {
    stateRef.current = next;
    setInnerState(next);
    onStateChange?.(next);
  };

  const updateActiveSheet = (mutate: (sheet: SpreadsheetSheet) => SpreadsheetSheet) => {
    const current = stateRef.current;
    const target =
      current.sheets.find((sheet) => sheet.id === current.activeSheetId) ?? current.sheets[0];
    if (!target) {
      return;
    }
    commitState({
      ...current,
      sheets: current.sheets.map((sheet) => (sheet.id === target.id ? mutate(sheet) : sheet)),
    });
  };

  const setCellRaw = (address: SpreadsheetCellAddress, raw: string) => {
    if (readOnly) {
      return;
    }
    const key = encodeCellAddress(address);
    updateActiveSheet((sheet) => {
      const cells = { ...sheet.cells };
      if (raw === '') {
        delete cells[key];
      } else {
        cells[key] = raw;
      }
      return { ...sheet, cells };
    });
  };

  const clearSelection = () => {
    if (readOnly || !activeSheet) {
      return;
    }
    const bounds = normalizeSelection(anchor, focus);
    updateActiveSheet((sheet) => {
      const cells = { ...sheet.cells };
      for (let row = bounds.startRow; row <= bounds.endRow; row += 1) {
        for (let column = bounds.startColumn; column <= bounds.endColumn; column += 1) {
          delete cells[encodeCellAddress({ row, column })];
        }
      }
      return { ...sheet, cells };
    });
  };

  const moveSelection = (rowDelta: number, columnDelta: number, extend = false) => {
    const next = clampAddress({ row: focus.row + rowDelta, column: focus.column + columnDelta });
    if (extend) {
      setSelection({ anchor, focus: next });
    } else {
      setSelection({ anchor: next, focus: next });
    }
  };

  const startEditing = (address: SpreadsheetCellAddress, initialRaw?: string) => {
    if (readOnly || !activeSheet) {
      return;
    }
    const raw = activeSheet.cells[encodeCellAddress(address)] ?? '';
    setEditing({ address, draft: initialRaw ?? raw });
  };

  const commitEditing = (edit: CellEditing | null = editing) => {
    if (!edit) {
      return;
    }
    setCellRaw(edit.address, edit.draft);
    setEditing(null);
  };

  const focusGrid = () => {
    gridRef.current?.focus({ preventScroll: true });
  };

  const handleGridKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (!activeSheet || editing) {
      return;
    }
    switch (event.key) {
      case 'ArrowUp':
        event.preventDefault();
        moveSelection(-1, 0, event.shiftKey);
        return;
      case 'ArrowDown':
        event.preventDefault();
        moveSelection(1, 0, event.shiftKey);
        return;
      case 'ArrowLeft':
        event.preventDefault();
        moveSelection(0, -1, event.shiftKey);
        return;
      case 'ArrowRight':
        event.preventDefault();
        moveSelection(0, 1, event.shiftKey);
        return;
      case 'Enter':
        if (!readOnly) {
          event.preventDefault();
          startEditing(focus);
        }
        return;
      case 'Delete':
      case 'Backspace':
        if (!readOnly) {
          event.preventDefault();
          clearSelection();
        }
        return;
      default:
        break;
    }
    if (!readOnly && !event.ctrlKey && !event.metaKey && !event.altKey && event.key.length === 1) {
      event.preventDefault();
      startEditing(focus, event.key);
    }
  };

  const handleEditorKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (!editing) {
      return;
    }
    if (event.key === 'Enter') {
      event.preventDefault();
      commitEditing(editing);
      moveSelection(1, 0);
      focusGrid();
      return;
    }
    if (event.key === 'Tab') {
      event.preventDefault();
      commitEditing(editing);
      moveSelection(0, event.shiftKey ? -1 : 1);
      focusGrid();
      return;
    }
    if (event.key === 'Escape') {
      event.preventDefault();
      setEditing(null);
      focusGrid();
    }
  };

  const handleCellMouseDown = (event: MouseEvent<HTMLDivElement>, address: SpreadsheetCellAddress) => {
    if (editing && !sameAddress(editing.address, address)) {
      commitEditing(editing);
    }
    if (event.shiftKey) {
      setSelection({ anchor, focus: address });
    } else {
      setSelection({ anchor: address, focus: address });
    }
    focusGrid();
  };

  const handleCellDoubleClick = (address: SpreadsheetCellAddress) => {
    startEditing(address);
  };

  const selectColumn = (column: number) => {
    if (!activeSheet) {
      return;
    }
    setSelection({ anchor: { row: 0, column }, focus: { row: rowCount - 1, column } });
    focusGrid();
  };

  const selectRow = (row: number) => {
    if (!activeSheet) {
      return;
    }
    setSelection({ anchor: { row, column: 0 }, focus: { row, column: columnCount - 1 } });
    focusGrid();
  };

  const addSheet = () => {
    const current = stateRef.current;
    if (readOnly || current.sheets.length === 0) {
      return;
    }
    let index = current.sheets.length + 1;
    while (current.sheets.some((sheet) => sheet.id === `sheet-${index}`)) {
      index += 1;
    }
    const id = `sheet-${index}`;
    commitState({
      activeSheetId: id,
      sheets: [
        ...current.sheets,
        { id, name: `Sheet ${index}`, rowCount: 20, columnCount: 8, cells: {} },
      ],
    });
  };

  const switchSheet = (sheetId: string) => {
    const current = stateRef.current;
    if (sheetId === current.activeSheetId) {
      return;
    }
    commitState({ ...current, activeSheetId: sheetId });
  };

  const formulaValue = editing ? editing.draft : activeSheet?.cells[selectedKey] ?? '';
  const bounds = normalizeSelection(anchor, focus);

  if (!activeSheet) {
    return (
      <section className="office-canvas spreadsheet-canvas" aria-label={title ?? 'Spreadsheet'}>
        <div className="office-empty-state">This workbook has no sheets.</div>
      </section>
    );
  }

  return (
    <section className="office-canvas spreadsheet-canvas" aria-label={title ?? 'Spreadsheet'}>
      <header className="office-canvas-header">
        <span className="office-canvas-title">{title ?? 'Spreadsheet'}</span>
        <span className="office-canvas-meta">
          {activeSheet.name} · {rowCount} rows × {columnCount} columns
        </span>
      </header>

      <div className="spreadsheet-formula-bar">
        <span className="spreadsheet-cell-reference" aria-label="Selected cell">
          {selectedKey}
        </span>
        <span className="spreadsheet-formula-prefix" aria-hidden="true">
          fx
        </span>
        <input
          className="spreadsheet-formula-input"
          aria-label="Formula bar"
          value={formulaValue}
          placeholder="Enter a value or formula, for example =SUM(E2:E5)"
          readOnly={readOnly}
          onChange={(event) => {
            const nextValue = event.target.value;
            if (editing) {
              setEditing({ ...editing, draft: nextValue });
            } else {
              setCellRaw(focus, nextValue);
            }
          }}
          onKeyDown={(event) => {
            if (event.key === 'Enter') {
              event.preventDefault();
              if (editing) {
                commitEditing(editing);
              }
              moveSelection(1, 0);
              event.currentTarget.blur();
              focusGrid();
            } else if (event.key === 'Escape') {
              event.preventDefault();
              setEditing(null);
              event.currentTarget.blur();
              focusGrid();
            }
          }}
        />
      </div>

      <div className="spreadsheet-grid-scroll">
        <div
          ref={gridRef}
          className="spreadsheet-grid"
          role="grid"
          aria-label={`${activeSheet.name} cells`}
          aria-readonly={readOnly}
          tabIndex={0}
          onKeyDown={handleGridKeyDown}
          style={{ gridTemplateColumns: `48px repeat(${columnCount}, 108px)` }}
        >
          <div className="spreadsheet-corner-cell" aria-hidden="true" />
          {Array.from({ length: columnCount }, (_, column) => (
            <button
              key={`column-${column}`}
              type="button"
              className={
                column >= bounds.startColumn && column <= bounds.endColumn
                  ? 'spreadsheet-column-header is-selected'
                  : 'spreadsheet-column-header'
              }
              tabIndex={-1}
              onClick={() => selectColumn(column)}
            >
              {columnLabel(column)}
            </button>
          ))}

          {Array.from({ length: rowCount }, (_, row) => (
            <Fragment key={`row-${row}`}>
              <button
                type="button"
                className={
                  row >= bounds.startRow && row <= bounds.endRow
                    ? 'spreadsheet-row-header is-selected'
                    : 'spreadsheet-row-header'
                }
                tabIndex={-1}
                onClick={() => selectRow(row)}
              >
                {row + 1}
              </button>
              {Array.from({ length: columnCount }, (_, column) => {
                const address = { row, column };
                const cellKey = encodeCellAddress(address);
                const evaluation = evaluations.get(cellKey);
                const isSelectedCell = cellKey === selectedKey;
                const isInSelection =
                  row >= bounds.startRow &&
                  row <= bounds.endRow &&
                  column >= bounds.startColumn &&
                  column <= bounds.endColumn;
                const isEditingCell = editing !== null && sameAddress(editing.address, address);
                const displayValue = evaluation?.display ?? '';
                const isNumericDisplay =
                  evaluation !== null && evaluation !== undefined && evaluation.numeric !== null && displayValue !== '';
                const cellClasses = [
                  'spreadsheet-cell',
                  isInSelection ? 'is-in-selection' : '',
                  isSelectedCell ? 'is-active' : '',
                  evaluation?.error ? 'is-error' : '',
                  isNumericDisplay ? 'is-numeric' : '',
                ]
                  .filter(Boolean)
                  .join(' ');

                return (
                  <div
                    key={cellKey}
                    role="gridcell"
                    aria-selected={isInSelection}
                    aria-label={cellKey}
                    className={cellClasses}
                    onMouseDown={(event) => handleCellMouseDown(event, address)}
                    onDoubleClick={() => handleCellDoubleClick(address)}
                  >
                    {isEditingCell ? (
                      <input
                        ref={editorInputRef}
                        className="spreadsheet-cell-editor"
                        aria-label={`Edit ${cellKey}`}
                        value={editing.draft}
                        onChange={(event) => setEditing({ address, draft: event.target.value })}
                        onKeyDown={handleEditorKeyDown}
                        onBlur={() => commitEditing(editing)}
                      />
                    ) : (
                      <span className="spreadsheet-cell-value">{displayValue}</span>
                    )}
                  </div>
                );
              })}
            </Fragment>
          ))}
        </div>
      </div>

      <footer className="spreadsheet-footer">
        <div className="spreadsheet-tabs" role="tablist" aria-label="Sheets">
          {innerState.sheets.map((sheet) => (
            <button
              key={sheet.id}
              type="button"
              role="tab"
              aria-selected={sheet.id === activeSheet.id}
              className={
                sheet.id === activeSheet.id ? 'spreadsheet-tab is-active' : 'spreadsheet-tab'
              }
              onClick={() => switchSheet(sheet.id)}
            >
              {sheet.name}
            </button>
          ))}
          <button
            type="button"
            className="spreadsheet-add-sheet"
            aria-label="Add sheet"
            disabled={readOnly}
            onClick={addSheet}
          >
            +
          </button>
        </div>
        <div className="spreadsheet-summary" aria-live="polite">
          {selectionSummary.count > 0 ? (
            <>
              <span>Sum {formatSummaryValue(selectionSummary.sum)}</span>
              <span>Average {formatSummaryValue(selectionSummary.average)}</span>
              <span>Count {selectionSummary.count}</span>
            </>
          ) : (
            <span>Ready</span>
          )}
        </div>
      </footer>
    </section>
  );
}
