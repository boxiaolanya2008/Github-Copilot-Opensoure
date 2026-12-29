import type { ReactNode } from 'react';

export interface StatTileProps {
  label: string;
  value: ReactNode;
  delta?: number;
  hint?: string;
  className?: string;
}

export function StatTile({ label, value, delta, hint, className }: StatTileProps) {
  const deltaClass = delta === undefined ? '' : delta > 0 ? 'text-success' : delta < 0 ? 'text-danger' : 'text-muted';
  return (
    <div
      className={`flex flex-col gap-1 rounded-medium border border-muted bg-default p-3 ${className ?? ''}`}
      data-stat-tile=""
    >
      <div className="text-caption text-muted">{label}</div>
      <div className="flex items-baseline gap-2">
        <div className="text-title-small text-default">{value}</div>
        {delta !== undefined ? (
          <span className={`text-caption ${deltaClass}`}>
            {delta > 0 ? '+' : ''}
            {delta}%
          </span>
        ) : null}
      </div>
      {hint ? <div className="text-caption text-muted">{hint}</div> : null}
    </div>
  );
}

export default StatTile;
