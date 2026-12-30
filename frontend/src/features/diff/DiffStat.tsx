export interface DiffStatProps {
  insertions?: number;
  deletions?: number;
  added?: number;
  removed?: number;
  size?: 'small' | 'ui';
  className?: string;
}

export function DiffStat({ insertions, deletions, added, removed, size = 'small', className }: DiffStatProps) {
  const plus = insertions ?? added ?? 0;
  const minus = deletions ?? removed ?? 0;
  if (plus === 0 && minus === 0) return null;
  const sizeClass = size === 'ui' ? 'text-body-ui leading-body-ui' : size === 'small' ? 'text-body-small' : '';
  const classes = ['inline-flex items-center gap-1 whitespace-nowrap', sizeClass, className ?? ''].filter(Boolean).join(' ');
  return (
    <span className={classes} data-testid="diff-stat" data-insertions={plus} data-deletions={minus}>
      {plus > 0 && (
        <span className="text-success" data-testid="diff-stat-insertions">
          +{plus}
        </span>
      )}
      {minus > 0 && (
        <span className="text-danger" data-testid="diff-stat-deletions">
          -{minus}
        </span>
      )}
    </span>
  );
}
