import type { InputHTMLAttributes, ReactNode, TextareaHTMLAttributes } from 'react';
import { cn } from './cn';

export type InputSize = 'small' | 'medium' | 'large';

const INPUT_BASE = [
  'rounded-medium border-control-rest border edge-full',
  'placeholder:text-control-placeholder text-default',
  'bg-default',
  'focus:outline-focus-default focus:outline-2 focus:-outline-offset-1',
  'disabled:cursor-not-allowed disabled:bg-control-disabled disabled:text-control-disabled',
  'data-invalid:outline-borderColor-danger-emphasis data-invalid:outline-1 data-invalid:-outline-offset-1',
  'data-invalid:focus:outline-borderColor-danger-emphasis data-invalid:focus:outline-2 data-invalid:focus:-outline-offset-1',
].join(' ');

const INPUT_SIZES: Record<InputSize, { height: string; padding: string; text: string }> = {
  small: { height: 'h-7', padding: 'px-2', text: 'text-body-small' },
  medium: { height: 'h-8', padding: 'px-3', text: 'text-body-ui' },
  large: { height: 'h-10', padding: 'px-3.5', text: 'text-body-medium' },
};

const LEADING_PADDING: Record<InputSize, string> = {
  small: 'pl-[24px]',
  medium: 'pl-[30px]',
  large: 'pl-[34px]',
};

const TRAILING_PADDING: Record<InputSize, string> = {
  small: 'pr-[32px]',
  medium: 'pr-[36px]',
  large: 'pr-[40px]',
};

const LEADING_GUTTER: Record<InputSize, string> = {
  small: 'px-1.5',
  medium: 'px-2',
  large: 'px-2.5',
};

const LEADING_ICON_PIXELS: Record<InputSize, number> = {
  small: 14,
  medium: 16,
  large: 16,
};

export interface InputProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'size'> {
  size?: InputSize;
  block?: boolean;
  leadingVisual?: ReactNode;
  trailingVisual?: ReactNode;
  invalid?: boolean;
}

export function Input({
  size = 'medium',
  block = false,
  leadingVisual,
  trailingVisual,
  invalid = false,
  className,
  ...rest
}: InputProps) {
  const hasLeading = Boolean(leadingVisual);
  const hasTrailing = Boolean(trailingVisual);
  const inputClass = cn(
    INPUT_BASE,
    INPUT_SIZES[size].height,
    INPUT_SIZES[size].text,
    block ? 'block w-full' : '',
    hasLeading ? LEADING_PADDING[size] : INPUT_SIZES[size].padding,
    hasTrailing ? TRAILING_PADDING[size] : !hasLeading ? INPUT_SIZES[size].padding : '',
    className,
  );
  if (!hasLeading && !hasTrailing) {
    return <input className={inputClass} data-size={size} data-invalid={invalid ? '' : undefined} {...rest} />;
  }
  return (
    <div className={block ? 'relative w-full' : 'relative inline-block'}>
      {hasLeading ? (
        <span
          className={cn(
            'pointer-events-none absolute top-px bottom-px left-px z-20 flex items-center justify-center rounded-l-medium text-muted',
            LEADING_GUTTER[size],
          )}
          aria-hidden="true"
          data-component="leadingVisual"
        >
          {leadingVisual}
        </span>
      ) : null}
      <input className={inputClass} data-size={size} data-invalid={invalid ? '' : undefined} {...rest} />
      {hasTrailing ? (
        <span className="absolute top-px right-px bottom-px z-20 flex items-center justify-center pr-1">
          {trailingVisual}
        </span>
      ) : null}
    </div>
  );
}

export { LEADING_ICON_PIXELS };

export interface SearchInputProps extends Omit<InputProps, 'size' | 'trailingVisual' | 'type'> {
  onClear?: () => void;
  clearable?: boolean;
}

export function SearchInput({ onClear, value, disabled, readOnly, className, ...rest }: SearchInputProps) {
  const showClear = Boolean(onClear) && Boolean(value) && !disabled && !readOnly;
  const hideNativeCancel = Boolean(onClear) && '[&::-webkit-search-cancel-button]:hidden [&::-webkit-search-decoration]:hidden';
  return (
    <Input
      type="search"
      value={value}
      disabled={disabled}
      readOnly={readOnly}
      className={cn(className, hideNativeCancel)}
      trailingVisual={
        showClear ? (
          <button
            type="button"
            aria-label="Clear search"
            className="flex size-6! items-center justify-center rounded-small text-control-icon! hover:bg-control-transparent-hover hover:text-control-icon! focus-visible:bg-control-transparent-hover focus-visible:text-control-icon! active:text-control-icon! [&_svg]:size-3.5!"
            onClick={onClear}
          >
            <svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
              <path d="M4 4l8 8M12 4l-8 8" strokeLinecap="round" />
            </svg>
          </button>
        ) : undefined
      }
      {...rest}
    />
  );
}

export interface TextareaProps extends TextareaHTMLAttributes<HTMLTextAreaElement> {
  invalid?: boolean;
}

export function Textarea({ className, invalid = false, rows = 3, ...rest }: TextareaProps) {
  return (
    <textarea
      rows={rows}
      data-invalid={invalid ? '' : undefined}
      className={cn(
        'w-full resize-none rounded-medium border border-muted bg-muted px-2 py-1.5 text-body-ui leading-body-ui text-default placeholder:text-control-placeholder focus:outline-focus-default focus:outline-2 focus:-outline-offset-1 disabled:cursor-not-allowed disabled:bg-control-disabled disabled:text-control-disabled',
        className,
      )}
      {...rest}
    />
  );
}
