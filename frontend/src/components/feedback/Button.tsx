import { forwardRef, type ButtonHTMLAttributes, type ReactNode } from 'react';
import { buttonClassName, type FeedbackButtonSize, type FeedbackButtonVariant } from './buttonClasses';

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: FeedbackButtonVariant;
  size?: FeedbackButtonSize;
  block?: boolean;
  leadingVisual?: ReactNode;
  trailingVisual?: ReactNode;
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { variant = 'default', size = 'medium', block = false, leadingVisual, trailingVisual, className, children, type = 'button', ...rest },
  ref,
) {
  return (
    <button
      ref={ref}
      type={type}
      data-variant={variant}
      data-size={size}
      className={buttonClassName({ variant, size, block, className })}
      {...rest}
    >
      {leadingVisual && (
        <span className="flex items-center justify-center text-current" aria-hidden="true" data-component="leadingVisual">
          {leadingVisual}
        </span>
      )}
      <span data-component="label" className="grid grid-flow-col items-center justify-center gap-1.5 w-full auto-cols-max">
        {children}
      </span>
      {trailingVisual && (
        <span className="flex items-center justify-center text-current" aria-hidden="true" data-component="trailingVisual">
          {trailingVisual}
        </span>
      )}
    </button>
  );
});
