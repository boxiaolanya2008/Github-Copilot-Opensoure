import type { ButtonHTMLAttributes } from 'react';

export interface OfficeButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  size?: 'small' | 'medium';
  variant?: 'default' | 'primary' | 'invisible';
}

const BASE =
  'inline-flex items-center justify-center gap-1 rounded-medium outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-default disabled:cursor-not-allowed disabled:opacity-50';

export function OfficeButton({ size = 'medium', variant = 'default', className = '', style, ...rest }: OfficeButtonProps) {
  const sizing = size === 'small' ? 'px-2 py-0.5 text-body-small' : 'px-3 py-1.5 text-body-small';
  if (variant === 'primary') {
    return (
      <button
        type="button"
        className={`${BASE} ${sizing} ${className}`}
        style={{
          background: 'var(--bgColor-accent-emphasis)',
          border: '1px solid var(--borderColor-accent-emphasis)',
          color: 'var(--fgColor-onEmphasis)',
          ...style,
        }}
        {...rest}
      />
    );
  }
  if (variant === 'invisible') {
    return (
      <button
        type="button"
        className={`${BASE} ${sizing} border border-transparent bg-transparent text-default hover:bg-muted ${className}`}
        style={style}
        {...rest}
      />
    );
  }
  return (
    <button
      type="button"
      className={`${BASE} ${sizing} border border-muted bg-default text-default hover:bg-muted ${className}`}
      style={style}
      {...rest}
    />
  );
}

export const TOOLBAR_BUTTON_CLASS =
  'rounded-medium border border-muted px-2 py-1 text-body-small text-default outline-none hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-default disabled:cursor-not-allowed disabled:opacity-50';

export const TOOLBAR_SELECT_CLASS =
  'h-7 rounded-medium border border-muted bg-default px-1.5 text-body-small text-default disabled:opacity-50';
