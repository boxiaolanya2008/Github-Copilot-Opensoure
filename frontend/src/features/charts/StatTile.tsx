import type { KeyboardEvent } from 'react';
import { cx } from '@/lib/utils';
import type { StatTileProps } from './types';

function resolveTrend(trend: StatTileProps['trend'], delta: StatTileProps['delta']): 'up' | 'down' | 'flat' {
  if (trend) return trend;
  if (typeof delta === 'number') {
    if (delta > 0) return 'up';
    if (delta < 0) return 'down';
  }
  return 'flat';
}

function formatDelta(delta: StatTileProps['delta']): string {
  if (typeof delta === 'number') {
    const prefix = delta > 0 ? '+' : '';
    return `${prefix}${Number.isInteger(delta) ? delta : delta.toFixed(1)}`;
  }
  return delta ?? '';
}

export function StatTile({ label, value, delta, trend, hint, icon, className, onClick }: StatTileProps) {
  const resolvedTrend = resolveTrend(trend, delta);
  const deltaText = formatDelta(delta);
  const interactive = typeof onClick === 'function';
  const rootClass = cx('chart-stat-tile', interactive && 'chart-stat-tile--interactive', className);

  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (!interactive) return;
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      onClick?.();
    }
  };

  return (
    <div
      className={rootClass}
      role={interactive ? 'button' : undefined}
      tabIndex={interactive ? 0 : undefined}
      onClick={onClick}
      onKeyDown={handleKeyDown}
    >
      <div className="chart-stat-tile-header">
        {icon ? <span className="chart-stat-tile-icon">{icon}</span> : null}
        <span className="chart-stat-tile-label">{label}</span>
      </div>
      <div className="chart-stat-tile-value">{value}</div>
      {deltaText ? (
        <div className={`chart-stat-tile-delta chart-stat-tile-delta--${resolvedTrend}`}>
          {resolvedTrend === 'up' ? '▲' : resolvedTrend === 'down' ? '▼' : '■'} {deltaText}
        </div>
      ) : null}
      {hint ? <div className="chart-stat-tile-hint">{hint}</div> : null}
    </div>
  );
}
