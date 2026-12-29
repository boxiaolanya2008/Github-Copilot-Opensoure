import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import {
  SCREEN_READER_COPIED_TEXT,
  TOAST_DEFAULT_DESCRIPTION_LINE_CLAMP,
  TOAST_ERROR_DESCRIPTION_LINE_CLAMP,
  type ToastStatusRow,
  type ToastTone,
} from '@shared/domain/notifications';
import { Button } from '@/components/feedback/Button';
import { cx } from '@/components/feedback/buttonClasses';
import { DialogShell } from '@/components/feedback/dialogShell';
import {
  closeToast,
  pauseToastTimers,
  resumeToastTimers,
  updateToast,
  useToast,
  type ToastAction,
  type ToastItem,
} from '@/stores/notificationStore';
import { writeAnnouncement } from './ariaLive';

const TOAST_ROOT_CLASS = [
  '[--gap:0.75rem] [--peek:0.75rem] [--scale:calc(max(0,1-(var(--toast-index)*0.1)))] [--shrink:calc(1-var(--scale))] [--height:var(--toast-frontmost-height,var(--toast-height))] [--offset-y:calc(var(--toast-offset-y)*-1+calc(var(--toast-index)*var(--gap)*-1)+var(--toast-swipe-movement-y))]',
  'absolute right-0 bottom-0 left-auto z-[calc(var(--z-index-toast-stack)-var(--toast-index))] mr-0 w-full origin-bottom',
  'transform-[translateX(var(--toast-swipe-movement-x))_translateY(calc(var(--toast-swipe-movement-y)-(var(--toast-index)*var(--peek))-(var(--shrink)*var(--height))))_scale(var(--scale))]',
  'rounded-large surface-floating bg-clip-padding p-3 text-body-ui leading-body-ui select-none',
  'shadow-[var(--shadow-floating-border-medium)]',
  'focus-visible:outline-accent-emphasis focus-visible:outline-2 focus-visible:-outline-offset-1',
  "after:absolute after:top-full after:left-0 after:h-[calc(var(--gap)+1px)] after:w-full after:content-['']",
  'data-ending-style:opacity-0 data-expanded:transform-[translateX(var(--toast-swipe-movement-x))_translateY(calc(var(--offset-y)))] data-limited:opacity-0',
  'data-starting-style:transform-[translateY(150%)]',
  '[&[data-ending-style]:not([data-limited]):not([data-swipe-direction])]:transform-[translateY(150%)]',
  'data-ending-style:data-[swipe-direction=down]:transform-[translateY(calc(var(--toast-swipe-movement-y)+150%))]',
  'data-expanded:data-ending-style:data-[swipe-direction=down]:transform-[translateY(calc(var(--toast-swipe-movement-y)+150%))]',
  'data-ending-style:data-[swipe-direction=left]:transform-[translateX(calc(var(--toast-swipe-movement-x)-150%))_translateY(var(--offset-y))]',
  'data-expanded:data-ending-style:data-[swipe-direction=left]:transform-[translateX(calc(var(--toast-swipe-movement-x)-150%))_translateY(var(--offset-y))]',
  'data-ending-style:data-[swipe-direction=right]:transform-[translateX(calc(var(--toast-swipe-movement-x)+150%))_translateY(var(--offset-y))]',
  'data-expanded:data-ending-style:data-[swipe-direction=right]:transform-[translateX(calc(var(--toast-swipe-movement-x)+150%))_translateY(var(--offset-y))]',
  'data-ending-style:data-[swipe-direction=up]:transform-[translateY(calc(var(--toast-swipe-movement-y)-150%))]',
  'data-expanded:data-ending-style:data-[swipe-direction=up]:transform-[translateY(calc(var(--toast-swipe-movement-y)-150%))]',
  'h-(--height) data-expanded:h-(--toast-height)',
  '[transition:transform_0.5s_cubic-bezier(0.22,1,0.36,1),opacity_0.5s,height_0.15s]',
].join(' ');

const TOAST_VARIANT_CLASS: Record<ToastTone, string> = {
  default: '',
  success: 'data-[type=success]:text-success',
  error: 'data-[type=error]:text-danger',
  attention: 'data-[type=attention]:text-attention',
  loading: 'data-[type=loading]:opacity-80',
};

const DESCRIPTION_LINE_CLAMP_CLASS: Record<number | 'none', string> = {
  1: 'line-clamp-1',
  2: 'line-clamp-2',
  3: 'line-clamp-3',
  4: 'line-clamp-4',
  5: 'line-clamp-5',
  6: 'line-clamp-6',
  none: 'line-clamp-none',
};

const TOAST_CLOSE_BUTTON_CLASS = [
  'absolute top-2.5 right-2.5 flex size-5 items-center justify-center rounded-medium border-none bg-transparent',
  'cursor-pointer text-muted hover:bg-control-transparent-hover hover:text-default',
  'focus-visible:outline-2 focus-visible:-outline-offset-1 focus-visible:outline-borderColor-accent-emphasis',
].join(' ');

const TOAST_CONTENT_WRAPPER_CLASS = [
  'transition-opacity duration-250',
  'data-behind:pointer-events-none data-behind:opacity-0',
  'data-expanded:pointer-events-auto data-expanded:opacity-100',
].join(' ');

function resolveVariant(type: ToastTone): ToastTone {
  return type === 'success' || type === 'error' || type === 'loading' || type === 'attention' ? type : 'default';
}

function resolveLineClamp(toast: ToastItem): number | 'none' | undefined {
  if (toast.descriptionLineClamp !== undefined) return toast.descriptionLineClamp;
  const showDetails = toast.type === 'error' || toast.details !== undefined || toast.diagnosticText !== undefined;
  return showDetails ? TOAST_ERROR_DESCRIPTION_LINE_CLAMP : TOAST_DEFAULT_DESCRIPTION_LINE_CLAMP;
}

function CheckIcon({ size = 12, className }: { size?: number; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" fill="currentColor" aria-hidden="true" className={className}>
      <path d="M8 16A8 8 0 1 1 8 0a8 8 0 0 1 0 16Zm3.78-9.72a.75.75 0 0 0-1.06-1.06L6.75 9.19 5.28 7.72a.75.75 0 0 0-1.06 1.06l2 2a.75.75 0 0 0 1.06 0l4.5-4.5Z" />
    </svg>
  );
}

function AlertIcon({ size = 12, className }: { size?: number; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" fill="currentColor" aria-hidden="true" className={className}>
      <path d="M8 16A8 8 0 1 1 8 0a8 8 0 0 1 0 16ZM8 4a.75.75 0 0 0-.75.75v4.5a.75.75 0 0 0 1.5 0v-4.5A.75.75 0 0 0 8 4Zm0 9.25a1 1 0 1 0 0-2 1 1 0 0 0 0 2Z" />
    </svg>
  );
}

function CloseIcon({ size = 14, className }: { size?: number; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" fill="currentColor" aria-hidden="true" className={className}>
      <path d="M3.72 3.72a.75.75 0 0 1 1.06 0L8 6.94l3.22-3.22a.75.75 0 1 1 1.06 1.06L9.06 8l3.22 3.22a.75.75 0 1 1-1.06 1.06L8 9.06l-3.22 3.22a.75.75 0 0 1-1.06-1.06L6.94 8 3.72 4.78a.75.75 0 0 1 0-1.06Z" />
    </svg>
  );
}

function ToastSpinner({ className }: { className?: string }) {
  return (
    <svg className={cx('animate-spin', className)} viewBox="0 0 16 16" width={12} height={12} aria-hidden="true">
      <circle cx="8" cy="8" r="6" fill="none" stroke="currentColor" strokeOpacity="0.25" strokeWidth="2" />
      <path d="M14 8a6 6 0 0 0-6-6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

function ToastTypeIcon({ type }: { type: ToastTone }) {
  if (type === 'success') {
    return (
      <span className="mt-1 flex size-3 shrink-0 items-center justify-center text-success">
        <CheckIcon size={12} />
      </span>
    );
  }
  if (type === 'error') {
    return (
      <span className="mt-1 flex size-3 shrink-0 items-center justify-center text-danger">
        <AlertIcon size={12} />
      </span>
    );
  }
  if (type === 'attention') {
    return (
      <span className="mt-1 flex size-3 shrink-0 items-center justify-center text-attention">
        <AlertIcon size={12} />
      </span>
    );
  }
  if (type === 'loading') {
    return (
      <span className="mt-1 flex size-3 shrink-0 items-center justify-center">
        <ToastSpinner className="size-3" />
      </span>
    );
  }
  return null;
}

function StatusRows({ rows }: { rows: ToastStatusRow[] }) {
  return (
    <>
      {rows.map((row) => {
        const toneClass =
          row.tone === 'success' ? 'text-success' : row.tone === 'danger' ? 'text-danger' : row.tone === 'muted' ? 'text-muted' : '';
        return (
          <span key={row.label} className={cx('flex items-center gap-1.5 font-medium', toneClass)}>
            {row.tone === 'success' ? <CheckIcon size={12} /> : row.tone === 'muted' ? null : <AlertIcon size={12} />}
            <span>
              {row.label}: {row.value}
            </span>
          </span>
        );
      })}
    </>
  );
}

function ToastActionButton({
  action,
  isCopyAction,
  voiceName,
  onInvoke,
}: {
  action: ToastAction;
  isCopyAction?: boolean;
  voiceName?: string;
  onInvoke: () => void;
}) {
  const [copied, setCopied] = useState(false);
  const timerRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(timerRef.current), []);
  if (isCopyAction) {
    return (
      <Button
        size="small"
        onClick={(event) => {
          event.stopPropagation();
          onInvoke();
          setCopied(true);
          clearTimeout(timerRef.current);
          timerRef.current = setTimeout(() => setCopied(false), 1500);
        }}
      >
        {copied ? 'Copied' : action.label}
      </Button>
    );
  }
  return (
    <Button
      size="small"
      variant={action.danger ? 'danger' : 'default'}
      aria-label={action.ariaLabel}
      data-voice-name={voiceName ?? action.voiceName}
      leadingVisual={action.icon ? <action.icon size={12} /> : undefined}
      onClick={(event) => {
        event.stopPropagation();
        onInvoke();
      }}
    >
      {action.label}
    </Button>
  );
}

interface ToastDetailsState {
  toastId: string;
  type: ToastTone;
  title: string;
  text: string;
  timeout: number;
  action?: ToastAction;
}

interface ToastDetailsDialogProps {
  details: ToastDetailsState | null;
  onClose: () => void;
  onAction: () => void;
}

function ToastDetailsDialog({ details, onClose, onAction }: ToastDetailsDialogProps) {
  const titleId = useRef(`toast-details-title`).current;
  if (!details) return null;
  const isError = details.type === 'error';
  const dialogTitle = isError ? 'Error details' : 'Notification details';
  const displayTitle = details.title || (isError ? 'Error' : 'Notification');
  const subtitle = isError
    ? `Complete diagnostic output for error: ${displayTitle}`
    : `Complete details for notification: ${displayTitle}`;
  const lines = details.text
    ? details.text.split('\n').map((text, index) => ({ id: String(index), text }))
    : [];
  const copy = () => {
    void navigator.clipboard?.writeText(details.text).then(
      () => writeAnnouncement(SCREEN_READER_COPIED_TEXT),
      () => undefined,
    );
  };
  return (
    <DialogShell
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      role="dialog"
      windowDialogPosition="center"
      hideBackdrop
      className="fixed pixel-center z-dialog w-[512px] max-w-[calc(100vw-3rem)] rounded-large surface-overlay text-default transition-none outline-none p-5 flex flex-col gap-2"
      labelledBy={titleId}
    >
      <div className="flex flex-col gap-1">
        <h2 id={titleId} className="text-title-small font-semibold text-default">
          {dialogTitle}
        </h2>
        <p className="text-body-ui text-muted">{subtitle}</p>
      </div>
      {lines.length > 0 ? (
        <div className="max-h-80 overflow-y-auto rounded-medium border border-default bg-muted p-2 font-mono text-caption break-words">
          {lines.map((line) => (
            <div key={line.id} className={cx('min-h-4 whitespace-pre-wrap break-words', isError ? 'text-danger' : 'text-default')}>
              {line.text || '\u00A0'}
            </div>
          ))}
        </div>
      ) : (
        <p className="text-body-ui text-muted">
          {isError ? 'No diagnostic output was captured.' : 'No notification details are available.'}
        </p>
      )}
      <div className="mt-2 flex justify-end gap-2">
        {details.action && (
          <Button
            variant="primary"
            leadingVisual={details.action.icon ? <details.action.icon size={16} /> : undefined}
            onClick={() => {
              details.action?.onClick();
              onAction();
            }}
          >
            {details.action.label}
          </Button>
        )}
        {!details.action && (
          <Button size="small" onClick={copy}>
            {isError ? 'Copy error' : 'Copy details'}
          </Button>
        )}
        <Button size="small" variant="invisible" onClick={onClose}>
          Close
        </Button>
      </div>
    </DialogShell>
  );
}

export interface ToastRenderContext {
  toast: ToastItem;
  closeToast: () => void;
  variant: ToastTone;
  openDetails: () => void;
}

export interface ToastHostProps {
  contentClassName?: string;
  limit?: number;
  renderToast?: (context: ToastRenderContext) => ReactNode;
}

export function ToastHost({ contentClassName, limit, renderToast }: ToastHostProps) {
  const { toasts } = useToast();
  const [expanded, setExpanded] = useState(false);
  const [details, setDetails] = useState<ToastDetailsState | null>(null);
  const maxVisible = limit ?? 3;

  const restoreToastTimeout = (current: ToastDetailsState | null) => {
    if (!current) return;
    if (current.timeout !== 0) updateToast(current.toastId, { timeout: current.timeout });
  };

  const closeDetails = () => {
    restoreToastTimeout(details);
    setDetails(null);
  };

  const openDetailsFor = (toast: ToastItem) => {
    updateToast(toast.id, { timeout: 0 });
    setDetails({
      toastId: toast.id,
      type: toast.type,
      title: toast.title,
      text: toast.diagnosticText ?? '',
      timeout: toast.timeout,
      action: toast.action,
    });
  };

  return (
    <>
      <div
        aria-live="off"
        className="fixed right-4 bottom-4 flex w-[320px] max-w-[90vw] flex-col gap-2 outline-none z-toast-stack"
        onMouseEnter={() => {
          setExpanded(true);
          pauseToastTimers();
        }}
        onMouseLeave={() => {
          setExpanded(false);
          resumeToastTimers();
        }}
        onFocusCapture={() => {
          setExpanded(true);
          pauseToastTimers();
        }}
        onBlurCapture={() => {
          setExpanded(false);
          resumeToastTimers();
        }}
      >
        <ul className="m-0 list-none p-0">
          {toasts.map((toast, index) => {
            const variant = resolveVariant(toast.type);
            const limited = index >= maxVisible;
            const style: Record<string, string> = {
              '--toast-index': String(index),
              '--toast-offset-y': '0px',
            };
            const custom = renderToast?.({
              toast,
              closeToast: () => closeToast(toast.id),
              variant,
              openDetails: () => openDetailsFor(toast),
            });
            if (custom !== undefined) {
              return <li key={toast.id}>{custom}</li>;
            }
            const clampClass = DESCRIPTION_LINE_CLAMP_CLASS[resolveLineClamp(toast) ?? TOAST_DEFAULT_DESCRIPTION_LINE_CLAMP];
            const showDetailsButton = Boolean(toast.diagnosticText) && toast.type === 'error' && !toast.action;
            const isCopyAction =
              toast.type === 'error' && Boolean(toast.diagnosticText) && toast.action?.label === 'Copy error';
            return (
              <li key={toast.id}>
                <div
                  className={cx(
                    TOAST_ROOT_CLASS,
                    TOAST_VARIANT_CLASS[variant],
                    toast.transitionStatus === 'ending' && 'pointer-events-none',
                  )}
                  data-type={toast.type}
                  data-expanded={expanded ? '' : undefined}
                  data-limited={limited ? '' : undefined}
                  data-starting-style={toast.transitionStatus === 'starting' ? '' : undefined}
                  data-ending-style={toast.transitionStatus === 'ending' ? '' : undefined}
                  style={style as CSSProperties}
                >
                  <div className={cx(TOAST_CONTENT_WRAPPER_CLASS, contentClassName)}>
                    <div className="flex items-start gap-2">
                      <ToastTypeIcon type={toast.type} />
                      <div className="min-w-0 flex-1">
                        <h2 className="m-0 line-clamp-2 break-words pr-6 text-body-ui leading-body-ui font-semibold">
                          {toast.title}
                        </h2>
                        {(toast.description || toast.emphasis || toast.statusRows) && (
                          <p className={cx('mt-0.5 break-words text-body-ui leading-body-ui text-muted', clampClass)}>
                            {toast.statusRows ? (
                              <StatusRows rows={toast.statusRows} />
                            ) : (
                              <>
                                {toast.emphasis && <span className="font-medium text-default">{toast.emphasis}</span>}
                                {toast.emphasis && toast.description ? ' ' : ''}
                                {toast.description}
                              </>
                            )}
                            {toast.badge && (
                              <span className="ml-1 inline-flex items-center rounded-medium bg-accent-muted px-1.5 py-px text-caption font-mono text-accent">
                                {toast.badge}
                              </span>
                            )}
                          </p>
                        )}
                        {toast.details && (
                          <div className="line-clamp-2 whitespace-pre-wrap break-words text-body-ui leading-body-ui text-muted">
                            {toast.details}
                          </div>
                        )}
                        {(toast.action || toast.secondAction || showDetailsButton) && (
                          <div className="mt-2 flex flex-wrap gap-1.5">
                            {toast.action && (
                              <ToastActionButton
                                action={toast.action}
                                isCopyAction={isCopyAction}
                                voiceName={toast.action.voiceName}
                                onInvoke={() => {
                                  toast.action?.onClick();
                                  if (!toast.action?.keepOpenOnAction) closeToast(toast.id);
                                }}
                              />
                            )}
                            {toast.secondAction && (
                              <Button
                                size="small"
                                aria-label={toast.secondAction.ariaLabel}
                                data-voice-name={toast.secondAction.voiceName}
                                leadingVisual={toast.secondAction.icon ? <toast.secondAction.icon size={12} /> : undefined}
                                onClick={(event) => {
                                  event.stopPropagation();
                                  toast.secondAction?.onClick();
                                  if (!toast.keepOpenOnAction) closeToast(toast.id);
                                }}
                              >
                                {toast.secondAction.label}
                              </Button>
                            )}
                            {showDetailsButton && (
                              <Button
                                size="small"
                                onClick={(event) => {
                                  event.stopPropagation();
                                  openDetailsFor(toast);
                                }}
                              >
                                View details
                              </Button>
                            )}
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    data-toast-close=""
                    className={TOAST_CLOSE_BUTTON_CLASS}
                    aria-label={toast.title ? `Close notification: ${toast.title}` : 'Close'}
                    onClick={(event) => {
                      event.stopPropagation();
                      closeToast(toast.id);
                    }}
                  >
                    <CloseIcon size={14} />
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      </div>
      <ToastDetailsDialog
        details={details}
        onClose={closeDetails}
        onAction={() => {
          restoreToastTimeout(details);
          setDetails(null);
        }}
      />
    </>
  );
}
