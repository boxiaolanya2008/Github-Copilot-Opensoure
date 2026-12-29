import { useMemo, useState, type ReactNode } from 'react';
import { cx } from '@/lib/utils';
import { Spinner } from './Display';

export interface DataTableColumn<T> {
  key: string;
  header: ReactNode;
  render?: (row: T, index: number) => ReactNode;
  cell?: (row: T, index: number) => ReactNode;
  sortValue?: (row: T) => string | number;
  sortable?: boolean;
  width?: number | string;
  align?: 'left' | 'center' | 'right';
}

export interface DataTableProps<T> {
  columns: Array<DataTableColumn<T>>;
  rows: T[];
  rowKey?: ((row: T, index: number) => string | number) | keyof T;
  loading?: boolean;
  loadingMessage?: string;
  emptyMessage?: ReactNode;
  emptyState?: ReactNode;
  onRowClick?: (row: T, index: number) => void;
  selectedKey?: string | number | null;
  dense?: boolean;
  className?: string;
  ariaLabel?: string;
}

type SortDirection = 'asc' | 'desc';

function defaultCellValue(row: unknown, key: string): ReactNode {
  const value = (row as Record<string, unknown>)[key];
  if (value === null || value === undefined) return '';
  if (typeof value === 'string' || typeof value === 'number') return value;
  return String(value);
}

export function DataTable<T>({
  columns,
  rows,
  rowKey,
  loading = false,
  loadingMessage = 'Loading…',
  emptyMessage = 'No data yet',
  emptyState,
  onRowClick,
  selectedKey = null,
  dense = false,
  className,
  ariaLabel,
}: DataTableProps<T>) {
  const [sort, setSort] = useState<{ key: string; direction: SortDirection } | null>(null);

  const sortedRows = useMemo(() => {
    if (!sort) return rows;
    const column = columns.find((entry) => entry.key === sort.key);
    if (!column) return rows;
    const accessor = column.sortValue ?? ((row: T) => {
      const value = (row as Record<string, unknown>)[column.key];
      return typeof value === 'number' ? value : String(value ?? '');
    });
    const factor = sort.direction === 'asc' ? 1 : -1;
    return [...rows].sort((left, right) => {
      const a = accessor(left);
      const b = accessor(right);
      if (typeof a === 'number' && typeof b === 'number') return (a - b) * factor;
      return String(a).localeCompare(String(b), undefined, { numeric: true, sensitivity: 'base' }) * factor;
    });
  }, [rows, columns, sort]);

  const resolveKey = (row: T, index: number): string | number => {
    if (typeof rowKey === 'function') return rowKey(row, index);
    if (rowKey !== undefined) {
      const value = (row as Record<string, unknown>)[rowKey as string];
      if (typeof value === 'string' || typeof value === 'number') return value;
    }
    return index;
  };

  const toggleSort = (column: DataTableColumn<T>) => {
    const sortable = column.sortable || column.sortValue !== undefined;
    if (!sortable) return;
    setSort((current) => {
      if (!current || current.key !== column.key) return { key: column.key, direction: 'asc' };
      return { key: column.key, direction: current.direction === 'asc' ? 'desc' : 'asc' };
    });
  };

  const totalColumns = columns.length;
  const hasRows = sortedRows.length > 0;

  return (
    <div className={cx('ui-table-wrap', className)}>
      <table className={cx('ui-table', dense && 'ui-table--dense')} aria-label={ariaLabel}>
        <thead>
          <tr>
            {columns.map((column) => {
              const sortable = column.sortable || column.sortValue !== undefined;
              const isSorted = sort?.key === column.key;
              const alignClass = column.align && column.align !== 'left' ? `ui-table-align-${column.align}` : undefined;
              return (
                <th
                  key={column.key}
                  className={alignClass}
                  style={column.width !== undefined ? { width: column.width } : undefined}
                  aria-sort={isSorted ? (sort?.direction === 'asc' ? 'ascending' : 'descending') : sortable ? 'none' : undefined}
                >
                  {sortable ? (
                    <button type="button" className="ui-table-sort" onClick={() => toggleSort(column)}>
                      {column.header}
                      <span className="ui-table-sort-indicator" aria-hidden="true">
                        {isSorted ? (sort?.direction === 'asc' ? '▲' : '▼') : '↕'}
                      </span>
                    </button>
                  ) : (
                    column.header
                  )}
                </th>
              );
            })}
          </tr>
        </thead>
        <tbody>
          {loading ? (
            <tr>
              <td className="ui-table-state-cell" colSpan={totalColumns}>
                <span className="ui-table-state">
                  <Spinner size="sm" />
                  {loadingMessage}
                </span>
              </td>
            </tr>
          ) : hasRows ? (
            sortedRows.map((row, rowIndex) => {
              const key = resolveKey(row, rowIndex);
              const selected = selectedKey !== null && selectedKey === key;
              return (
                <tr
                  key={key}
                  className={cx(onRowClick && 'is-clickable', selected && 'is-selected')}
                  onClick={onRowClick ? () => onRowClick(row, rowIndex) : undefined}
                >
                  {columns.map((column) => {
                    const renderCell = column.render ?? column.cell;
                    const alignClass = column.align && column.align !== 'left' ? `ui-table-align-${column.align}` : undefined;
                    return (
                      <td key={column.key} className={alignClass}>
                        {renderCell ? renderCell(row, rowIndex) : defaultCellValue(row, column.key)}
                      </td>
                    );
                  })}
                </tr>
              );
            })
          ) : (
            <tr>
              <td className="ui-table-state-cell" colSpan={totalColumns}>
                {emptyState ?? emptyMessage}
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );
}
