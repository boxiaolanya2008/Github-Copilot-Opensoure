import type { ComponentType, HTMLAttributes, ReactNode } from 'react';

function joinClass(...parts: Array<string | false | null | undefined>): string {
  return parts.filter(Boolean).join(' ');
}

export interface BreadcrumbsProps {
  children: ReactNode;
  className?: string;
  variant?: 'default' | 'view-header';
}

export function Breadcrumbs({ children, className, variant = 'default' }: BreadcrumbsProps) {
  const variantClass =
    variant === 'view-header'
      ? 'min-h-7 pl-2 text-body-ui [--breadcrumb-font-size:var(--text-body-ui)]'
      : 'text-body-medium';
  return (
    <nav
      aria-label="Breadcrumb"
      className={joinClass('flex items-center gap-2 whitespace-nowrap [&>:last-child]:font-semibold', variantClass, className)}
    >
      {children}
    </nav>
  );
}

export interface BreadcrumbItemProps extends HTMLAttributes<HTMLSpanElement> {
  children?: ReactNode;
  trailingIcon?: ComponentType<{ className?: string }>;
}

export function BreadcrumbItem({ children, className, trailingIcon: TrailingIcon, ...rest }: BreadcrumbItemProps) {
  const content = (
    <span
      className={joinClass(
        'cursor-default text-[length:var(--breadcrumb-font-size,var(--text-body-medium))]',
        className,
      )}
      {...rest}
    >
      {children}
    </span>
  );
  if (TrailingIcon) {
    return (
      <span className="inline-flex items-center font-semibold">
        {content}
        <TrailingIcon className="ml-1 size-4 text-muted" />
      </span>
    );
  }
  return content;
}

export interface BreadcrumbSeparatorProps {
  children?: ReactNode;
  className?: string;
}

export function BreadcrumbSeparator({ children = '/', className }: BreadcrumbSeparatorProps) {
  return (
    <span className={joinClass('text-muted', className)} aria-hidden="true">
      {children}
    </span>
  );
}

export default Breadcrumbs;
