import { normalizeFilePath, truncateFilePath } from '@shared/domain/files';
import { cx } from '@/lib/utils';

export interface TruncatedPathProps {
  path: string;
  maxLeadingSegments?: number;
  className?: string;
}

export function TruncatedPath({ path, maxLeadingSegments = 1, className }: TruncatedPathProps) {
  const normalized = normalizeFilePath(path);
  const displayPath = truncateFilePath(normalized, maxLeadingSegments);
  return (
    <span className={cx('fv-truncated-path', className)} title={normalized} dir="ltr">
      {displayPath || '—'}
    </span>
  );
}
