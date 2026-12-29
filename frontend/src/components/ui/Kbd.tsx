import type { HTMLAttributes } from 'react';
import { cn } from './cn';

export type KbdVariant =
  | 'default'
  | 'menu'
  | 'buttonSecondary'
  | 'button'
  | 'buttonDanger'
  | 'tooltip';

const KBD_BASE = 'inline-block align-middle select-none font-sans transition-[background-color,color] duration-150';

const KBD_VARIANT_CLASSES: Record<KbdVariant, string> = {
  default:
    'text-[11px] leading-2.5 border edge-full border-muted bg-muted text-default rounded-small shadow-[inset_0_-1px_0_var(--border-color-muted)] py-1',
  menu: 'text-body-ui leading-body-ui text-muted shadow-none',
  buttonSecondary: 'text-[11px] leading-2.5 bg-neutral-emphasis/15 text-muted rounded-small py-1',
  button: 'text-[11px] leading-2.5 bg-black/25 text-on-emphasis shadow-none py-1 rounded-small',
  buttonDanger: 'text-[11px] leading-2.5 bg-neutral-emphasis/15 text-muted rounded-small py-1',
  tooltip: 'text-[11px] leading-2.5 bg-neutral-muted-on-emphasis text-on-emphasis rounded-small py-1',
};

export interface KbdProps extends HTMLAttributes<HTMLElement> {
  variant?: KbdVariant;
}

export function Kbd({ variant = 'default', className, children, ...rest }: KbdProps) {
  const singleChar = typeof children === 'string' || typeof children === 'number'
    ? Array.from(String(children)).length === 1
    : false;
  const widthClass = singleChar
    ? variant === 'menu'
      ? 'w-3.5 px-0'
      : 'w-4.5 px-0'
    : variant === 'menu'
      ? 'px-1'
      : 'px-1.5';
  return (
    <kbd className={cn(KBD_BASE, KBD_VARIANT_CLASSES[variant], widthClass, className)} {...rest}>
      {children}
    </kbd>
  );
}
