import { useMemo, useState } from 'react';

export interface RepositoryActivityPoint {
  label: string;
  timestamp: number;
  value: number;
}

export interface RepositoryActivityChartProps {
  points: RepositoryActivityPoint[];
  total: number;
  unit?: string;
  showTitle?: boolean;
}

export function RepositoryActivityChart({ points, total, unit = 'commits', showTitle = true }: RepositoryActivityChartProps) {
  const [hoveredIndex, setHoveredIndex] = useState<number | null>(null);
  const maxValue = useMemo(() => points.reduce((max, point) => Math.max(max, point.value), 0), [points]);
  const hovered = hoveredIndex === null ? null : points[hoveredIndex] ?? null;
  const totalLabel = `${total.toLocaleString()} ${total === 1 ? 'commit' : 'commits'} in the last 6 months`;

  return (
    <div className="flex flex-col gap-2" data-block-id="repository-activity">
      <div className="flex items-baseline justify-between gap-2">
        {showTitle ? <h3 className="m-0 text-body-ui font-semibold text-default">Repository activity</h3> : <span />}
        <span className="shrink-0 text-caption text-muted tabular-nums">{unit}</span>
      </div>
      <div
        className="flex h-24 items-end gap-[3px] border-b border-muted"
        role="img"
        aria-label={`${totalLabel}. Repository activity chart.`}
        onMouseLeave={() => setHoveredIndex(null)}
      >
        {points.map((point, index) => {
          const ratio = maxValue > 0 ? point.value / maxValue : 0;
          const heightPercent = point.value > 0 ? Math.max(6, Math.round(ratio * 100)) : 2;
          const active = hoveredIndex === index;
          return (
            <button
              key={point.timestamp}
              type="button"
              tabIndex={-1}
              aria-label={`${point.label}: ${point.value} ${unit}`}
              className="group flex h-full min-w-0 flex-1 cursor-default items-end border-0 bg-transparent p-0 focus-visible:outline-2 focus-visible:outline-focus-default"
              onMouseEnter={() => setHoveredIndex(index)}
              onFocus={() => setHoveredIndex(index)}
              onBlur={() => setHoveredIndex(null)}
            >
              <span
                className={`block w-full rounded-t-[2px] transition-colors ${
                  point.value === 0 ? 'bg-neutral-muted' : active ? 'bg-accent-emphasis' : 'bg-accent-emphasis/30'
                }`}
                style={{ height: `${heightPercent}%` }}
              />
            </button>
          );
        })}
      </div>
      <p className="m-0 text-body-small text-muted tabular-nums">
        {hovered ? `${hovered.value.toLocaleString()} ${hovered.value === 1 ? 'commit' : 'commits'} · ${hovered.label}` : totalLabel}
      </p>
    </div>
  );
}
