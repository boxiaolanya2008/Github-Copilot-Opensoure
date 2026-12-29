export interface DiffStatProps {
  insertions: number;
  deletions: number;
  size?: 'small' | 'ui';
  className?: string;
}

export function DiffStat({ insertions, deletions, size = 'small', className }: DiffStatProps) {
  if (insertions === 0 && deletions === 0) return null;
  const sizeClass = size === 'ui' ? 'text-body-ui leading-body-ui' : 'text-body-small';
  const classes = ['inline-flex items-center gap-1 whitespace-nowrap', sizeClass, className ?? ''].filter(Boolean).join(' ');
  return (
    <span className={classes}>
      {insertions > 0 && <span className="text-success">+{insertions}</span>}
      {deletions > 0 && <span className="text-danger">-{deletions}</span>}
    </span>
  );
}
