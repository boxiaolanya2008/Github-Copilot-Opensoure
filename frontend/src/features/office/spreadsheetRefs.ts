import type { SpreadsheetCellAddress } from './types';

const CELL_REFERENCE_PATTERN = /^([A-Za-z]{1,3})([1-9]\d*)$/;

export function columnLabel(column: number): string {
  let remaining = Math.max(0, column);
  let label = '';
  while (remaining >= 0) {
    label = String.fromCharCode(65 + (remaining % 26)) + label;
    remaining = Math.floor(remaining / 26) - 1;
  }
  return label;
}

export function columnIndex(label: string): number {
  const upper = label.toUpperCase();
  let index = 0;
  for (let position = 0; position < upper.length; position += 1) {
    index = index * 26 + (upper.charCodeAt(position) - 64);
  }
  return index - 1;
}

export function encodeCellAddress(address: SpreadsheetCellAddress): string {
  return `${columnLabel(address.column)}${address.row + 1}`;
}

export function decodeCellAddress(reference: string): SpreadsheetCellAddress | null {
  const match = CELL_REFERENCE_PATTERN.exec(reference.trim());
  if (!match) {
    return null;
  }
  return {
    column: columnIndex(match[1]),
    row: Number(match[2]) - 1,
  };
}

export function isCellInBounds(
  address: SpreadsheetCellAddress,
  rowCount: number,
  columnCount: number,
): boolean {
  return (
    address.row >= 0 &&
    address.column >= 0 &&
    address.row < rowCount &&
    address.column < columnCount
  );
}

export function normalizeSelection(
  anchor: SpreadsheetCellAddress,
  focus: SpreadsheetCellAddress,
): { startRow: number; endRow: number; startColumn: number; endColumn: number } {
  return {
    startRow: Math.min(anchor.row, focus.row),
    endRow: Math.max(anchor.row, focus.row),
    startColumn: Math.min(anchor.column, focus.column),
    endColumn: Math.max(anchor.column, focus.column),
  };
}

export function enumerateRange(
  start: SpreadsheetCellAddress,
  end: SpreadsheetCellAddress,
  rowCount: number,
  columnCount: number,
): SpreadsheetCellAddress[] {
  const addresses: SpreadsheetCellAddress[] = [];
  const minRow = Math.max(0, Math.min(start.row, end.row));
  const maxRow = Math.min(rowCount - 1, Math.max(start.row, end.row));
  const minColumn = Math.max(0, Math.min(start.column, end.column));
  const maxColumn = Math.min(columnCount - 1, Math.max(start.column, end.column));
  for (let row = minRow; row <= maxRow; row += 1) {
    for (let column = minColumn; column <= maxColumn; column += 1) {
      addresses.push({ row, column });
    }
  }
  return addresses;
}
