import { splitFilePath } from '@shared/domain/files';
import { cx } from '@/lib/utils';

export interface FileLabelProps {
  path: string;
  className?: string;
}

export function FileLabel({ path, className }: FileLabelProps) {
  const { directory, name } = splitFilePath(path);
  return (
    <span className={cx('fv-file-label', className)} title={path}>
      {directory ? (
        <>
          <span className="fv-file-label__dir">{directory}/</span>
          <span className="fv-file-label__name">{name}</span>
        </>
      ) : (
        <span className="fv-file-label__name">{name || path}</span>
      )}
    </span>
  );
}
