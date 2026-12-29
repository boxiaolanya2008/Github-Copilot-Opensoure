import type { ComponentType, ElementType, HTMLAttributes, ReactNode } from 'react';
import { cx } from './buttonClasses';

export type EmptyStateSize = 'small' | 'medium';

export interface EmptyStateProps extends Omit<HTMLAttributes<HTMLDivElement>, 'title'> {
  size?: EmptyStateSize;
  border?: boolean;
  roundedTop?: boolean;
  roundedBottom?: boolean;
  title?: ReactNode;
  description?: ReactNode;
  icon?: ComponentType<{ className?: string }>;
  actions?: ReactNode;
  children?: ReactNode;
}

export function emptyStateClassName(options: {
  size?: EmptyStateSize;
  border?: boolean;
  roundedTop?: boolean;
  roundedBottom?: boolean;
  className?: string;
}): string {
  const { size = 'medium', border = true, roundedTop = true, roundedBottom = true, className } = options;
  return cx(
    'group flex flex-col items-center justify-center',
    'w-full col-span-full',
    'text-center text-muted',
    size === 'small' ? 'min-h-40 py-6 px-4' : 'min-h-60 py-8 px-8',
    border ? 'border border-default' : '',
    border && size === 'small' ? 'pb-8' : '',
    border && size === 'medium' ? 'pb-10' : '',
    roundedTop ? 'rounded-t-large' : '',
    roundedBottom ? 'rounded-b-large' : '',
    className,
  );
}

export function EmptyStateIcon({
  icon: Icon,
  className,
}: {
  icon: ComponentType<{ className?: string }>;
  className?: string;
}) {
  return (
    <div className={cx('mb-3 text-muted group-data-[size=small]:mb-2', className)} aria-hidden="true">
      <Icon className="size-6 group-data-[size=small]:size-5" />
    </div>
  );
}

export function EmptyStateHeading({
  as: Component = 'div',
  className,
  children,
  ...rest
}: HTMLAttributes<HTMLElement> & { as?: ElementType }) {
  return (
    <Component
      className={cx(
        'font-semibold text-default',
        'text-title-small group-data-[size=small]:text-body-medium',
        className,
      )}
      {...rest}
    >
      {children}
    </Component>
  );
}

export function EmptyStateDescription({
  className,
  children,
  ...rest
}: HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cx('mt-1.5 text-muted group-data-[size=small]:mt-1', 'text-body-ui group-data-[size=small]:text-body-small', className)}
      {...rest}
    >
      {children}
    </div>
  );
}

export function EmptyStateActions({ className, children, ...rest }: HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cx(
        'mt-4 flex gap-2 group-data-[size=small]:mt-3 group-data-[size=small]:[&_button]:h-7 group-data-[size=small]:[&_button]:px-2 group-data-[size=small]:[&_button]:text-body-small',
        className,
      )}
      {...rest}
    >
      {children}
    </div>
  );
}

export function EmptyState({
  size = 'medium',
  border = true,
  roundedTop = true,
  roundedBottom = true,
  title,
  description,
  icon,
  actions,
  children,
  className,
  ...rest
}: EmptyStateProps) {
  return (
    <div className={emptyStateClassName({ size, border, roundedTop, roundedBottom, className })} data-size={size} {...rest}>
      <div className="flex w-full max-w-2xl flex-col items-center justify-center">
        {children ?? (
          <>
            {icon && <EmptyStateIcon icon={icon} />}
            {title !== undefined && <EmptyStateHeading>{title}</EmptyStateHeading>}
            {description !== undefined && <EmptyStateDescription>{description}</EmptyStateDescription>}
            {actions && <EmptyStateActions>{actions}</EmptyStateActions>}
          </>
        )}
      </div>
    </div>
  );
}
