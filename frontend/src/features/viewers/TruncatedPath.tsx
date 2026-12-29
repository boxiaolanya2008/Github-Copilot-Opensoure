import type { ReactNode } from 'react';
import { normalizeFilePath, splitFilePath } from '@shared/domain/files';

export interface TruncatedPathProps {
  path: string;
  className?: string;
  containerClassName?: string;
  grow?: boolean;
  showTitle?: boolean;
  children?: ReactNode;
}

export function TruncatedPath({
  path,
  className,
  containerClassName,
  grow = true,
  showTitle = true,
  children,
}: TruncatedPathProps) {
  const normalized = normalizeFilePath(path);
  const { dir, name } = splitFilePath(normalized);
  const directoryLabel = dir ? `${dir}/` : '';
  const containerClass = ['flex min-w-0 items-center', grow ? 'grow' : '', containerClassName ?? '']
    .filter(Boolean)
    .join(' ');

  return (
    <span className={containerClass}>
      <span className="group/truncated-path inline-flex min-w-0 max-w-full items-center gap-1">
        <span
          data-full-path={path}
          className={`block min-w-0 truncate ${className ?? ''}`}
          title={showTitle ? path : undefined}
        >
          {directoryLabel ? <span className="font-normal text-muted">{directoryLabel}</span> : null}
          {name}
        </span>
        {children ? <span className="flex shrink-0 items-center">{children}</span> : null}
      </span>
    </span>
  );
}
