import { cx } from '@/lib/utils';

export type DiffStatSize = 'small' | 'ui';

export interface DiffStatProps {
  additions: number;
  deletions: number;
  size?: DiffStatSize;
  className?: string;
}

export function DiffStat({ additions, deletions, size = 'small', className }: DiffStatProps) {
  if (additions === 0 && deletions === 0) return null;
  return (
    <span
      className={cx('diff-stat', `diff-stat-${size}`, className)}
      aria-label={`${additions} additions, ${deletions} deletions`}
    >
      {additions > 0 && <span className="diff-stat-additions">+{additions}</span>}
      {deletions > 0 && <span className="diff-stat-deletions">-{deletions}</span>}
    </span>
  );
}
