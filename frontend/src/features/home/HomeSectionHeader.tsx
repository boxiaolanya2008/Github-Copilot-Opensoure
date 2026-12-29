import type { ReactNode, RefObject } from 'react';

export interface HomeSectionHeaderProps {
  label: ReactNode;
  description?: ReactNode;
  action?: ReactNode;
  wrapActions?: boolean;
  count?: number | null;
  showZeroCount?: boolean;
  headingId?: string;
  headingRef?: RefObject<HTMLHeadingElement>;
}

export function HomeSectionHeader({
  label,
  description,
  action,
  wrapActions,
  count,
  showZeroCount,
  headingId,
  headingRef,
}: HomeSectionHeaderProps) {
  const wrap = wrapActions ?? false;
  const includeZero = showZeroCount ?? false;
  const containerClass = `mb-4 flex min-h-7 items-start justify-between gap-2${wrap ? ' flex-wrap' : ''}`;
  const headingClass = `flex items-center gap-1.5 text-body-medium font-semibold text-default${
    headingRef ? ' rounded-small focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-focus-default' : ''
  }`;
  const countNode = count != null && (includeZero || count > 0) ? <> {count}</> : null;
  return (
    <div className={containerClass}>
      <div className="min-w-0">
        <h2 ref={headingRef} id={headingId} tabIndex={headingRef ? -1 : undefined} className={headingClass}>
          {label}
          {countNode}
        </h2>
        {description ? <p className="mt-0.5 text-body-ui text-muted">{description}</p> : null}
      </div>
      {action ? <div className={wrap ? 'min-w-0 max-w-full' : 'shrink-0'}>{action}</div> : null}
    </div>
  );
}
