import { useId, type ReactNode } from 'react';
import { cn } from './cn';

export interface FieldProps {
  label?: ReactNode;
  htmlFor?: string;
  labelId?: string;
  optional?: boolean;
  hint?: ReactNode;
  error?: ReactNode;
  className?: string;
  children: ReactNode;
}

export function Field({ label, htmlFor, labelId, optional, hint, error, className, children }: FieldProps) {
  const generatedId = useId();
  const messageId = error || hint ? generatedId : undefined;
  return (
    <div className={cn('flex flex-col gap-1.5', className)}>
      {label ? (
        <label id={labelId} htmlFor={htmlFor} className="text-body-ui font-semibold text-default">
          {label}
          {optional ? <span className="font-normal text-muted"> (optional)</span> : null}
        </label>
      ) : null}
      {children}
      {error ? (
        <span id={messageId} className="text-caption text-danger" role="alert">
          {error}
        </span>
      ) : hint ? (
        <span id={messageId} className="text-caption text-muted">
          {hint}
        </span>
      ) : null}
    </div>
  );
}
