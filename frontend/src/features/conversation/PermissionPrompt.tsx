import { useEffect, useId, useRef, useState, type ReactNode } from 'react';

export interface PermissionPromptProps {
  open: boolean;
  title: string;
  description?: string;
  detail?: ReactNode;
  rememberLabel?: string;
  onAllow?: (remember: boolean) => void;
  onDeny?: () => void;
  onClose?: () => void;
  className?: string;
}

const DEFAULT_REMEMBER_LABEL = "Don't ask again";

const ACTION_BUTTON_CLASS =
  'inline-flex w-full items-center justify-between gap-2 rounded-medium border px-2.5 py-1.5 text-left text-body-ui transition-colors focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-focus-default';

const PRIMARY_BUTTON_CLASS = `${ACTION_BUTTON_CLASS} border-button-primary-rest bg-button-primary-rest text-button-primary-rest hover:bg-button-primary-hover`;

const DEFAULT_BUTTON_CLASS = `${ACTION_BUTTON_CLASS} border-button-default-rest bg-button-default-rest text-button-default-rest hover:bg-button-default-hover`;

const FOCUSABLE_SELECTOR =
  'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

export function PermissionPrompt({
  open,
  title,
  description,
  detail,
  rememberLabel = DEFAULT_REMEMBER_LABEL,
  onAllow,
  onDeny,
  onClose,
  className,
}: PermissionPromptProps) {
  const titleId = useId();
  const descriptionId = useId();
  const detailId = useId();
  const dialogRef = useRef<HTMLDivElement>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const onCloseRef = useRef(onClose);
  const [remember, setRemember] = useState(false);

  onCloseRef.current = onClose;

  useEffect(() => {
    if (!open) return;
    setRemember(false);
    const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    headingRef.current?.focus({ preventScroll: true });

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onCloseRef.current?.();
        return;
      }
      if (event.key !== 'Tab') return;
      const dialog = dialogRef.current;
      if (!dialog) return;
      const focusable = Array.from(dialog.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR));
      if (focusable.length === 0) {
        event.preventDefault();
        return;
      }
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      const active = document.activeElement;
      if (event.shiftKey && (active === first || active === headingRef.current)) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && active === last) {
        event.preventDefault();
        first.focus();
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      if (previous && previous.isConnected) previous.focus({ preventScroll: true });
    };
  }, [open]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-dialog flex items-center justify-center p-4" data-testid="permission-prompt-backdrop">
      <div
        className="fixed inset-0 bg-[var(--background-color-overlay-backdrop)] transition-none"
        data-window-backdrop=""
        aria-hidden="true"
      />
      <div
        ref={dialogRef}
        role="alertdialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={description ? descriptionId : undefined}
        data-testid="permission-prompt"
        className={`relative z-dialog flex w-full max-w-[420px] flex-col overflow-hidden rounded-large surface-overlay text-default shadow-large ${className ?? ''}`.trim()}
      >
        <div className="flex items-start gap-2 p-4 pb-2">
          <div className="flex min-w-0 flex-1 flex-col gap-1">
            <h2
              ref={headingRef}
              tabIndex={-1}
              id={titleId}
              data-testid="permission-prompt-title"
              className="text-body-ui leading-body-ui font-semibold text-default focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-default"
            >
              {title}
            </h2>
            {description ? (
              <p
                id={descriptionId}
                data-selectable="true"
                data-testid="permission-description"
                className="break-words text-body-small text-muted"
              >
                {description}
              </p>
            ) : null}
          </div>
          {onClose ? (
            <button
              type="button"
              aria-label="Close"
              data-testid="permission-close"
              onClick={() => onClose()}
              className="inline-flex size-6 shrink-0 items-center justify-center rounded-medium text-muted hover:bg-control-transparent-hover hover:text-default focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-focus-default"
            >
              <svg width="12" height="12" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true" focusable="false">
                <path d="M4.22 3.16a.75.75 0 0 0-1.06 1.06L6.94 8l-3.78 3.78a.75.75 0 1 0 1.06 1.06L8 9.06l3.78 3.78a.75.75 0 0 0 1.06-1.06L9.06 8l3.78-3.78a.75.75 0 0 0-1.06-1.06L8 6.94 4.22 3.16Z" />
              </svg>
            </button>
          ) : null}
        </div>
        {detail ? (
          <div
            id={detailId}
            role="region"
            aria-label="Permission details"
            data-selectable="true"
            data-testid="permission-details"
            className="max-h-64 min-h-0 shrink overflow-y-auto px-4 pb-3 text-body-small text-muted"
          >
            {typeof detail === 'string' ? (
              <pre className="whitespace-pre-wrap break-all rounded-medium bg-muted px-3 py-2 font-mono text-code-block leading-code-block text-default">
                {detail}
              </pre>
            ) : (
              detail
            )}
          </div>
        ) : null}
        {rememberLabel ? (
          <label
            data-testid="permission-remember-label"
            className="mx-4 mb-3 flex cursor-pointer items-start gap-2 text-body-small text-muted"
          >
            <input
              type="checkbox"
              data-testid="permission-remember"
              checked={remember}
              onChange={(event) => setRemember(event.target.checked)}
              className="mt-0.5 shrink-0 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-focus-default"
            />
            <span>{rememberLabel}</span>
          </label>
        ) : null}
        <div className="flex flex-col gap-1 p-2 pt-0" role="group" aria-label="Permission actions">
          <button
            type="button"
            data-testid="permission-allow"
            onClick={() => onAllow?.(remember)}
            className={PRIMARY_BUTTON_CLASS}
          >
            <span className="truncate">{remember ? 'Always allow' : 'Allow'}</span>
          </button>
          <button type="button" data-testid="permission-deny" onClick={() => onDeny?.()} className={DEFAULT_BUTTON_CLASS}>
            <span className="truncate">Deny</span>
          </button>
        </div>
      </div>
    </div>
  );
}

export default PermissionPrompt;
