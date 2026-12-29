import type { ReactNode } from 'react';
import { BrowserDefaultIcon } from './icons';

const ICON_SIZES = { medium: 32, small: 20 } as const;

export interface BrowserEmptyStateProps {
  animateIcon?: boolean;
  title: string;
  description?: ReactNode;
  action?: ReactNode;
  icon?: ReactNode;
  size?: keyof typeof ICON_SIZES;
}

export function BrowserEmptyState({ animateIcon = false, title, description, action, icon, size = 'medium' }: BrowserEmptyStateProps) {
  const glyph = icon ?? <BrowserDefaultIcon size={ICON_SIZES[size]} className="text-muted" />;
  const iconNode = animateIcon ? (
    <span
      className={`relative inline-flex ${size === 'small' ? 'size-6' : 'size-10'} items-center justify-center motion-safe:animate-[browser-empty-icon-float_4.6s_ease-in-out_infinite] motion-reduce:animate-none`}
    >
      {glyph}
    </span>
  ) : (
    <span className="inline-flex">{glyph}</span>
  );

  return (
    <div className="flex h-full items-center justify-center px-6">
      <div className="flex flex-col items-center py-10 text-center">
        {iconNode}
        <p className="mt-4 text-title-small font-semibold text-default">{title}</p>
        {description ? <p className="mt-0.5 max-w-md text-balance text-body-ui text-muted">{description}</p> : null}
        {action}
      </div>
    </div>
  );
}
