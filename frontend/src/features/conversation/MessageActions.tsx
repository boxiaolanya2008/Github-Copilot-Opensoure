import { useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { Button } from '@/components/feedback/Button';
import { CopyIcon } from './icons';
import { useClipboard } from './useClipboard';
import type { ConversationRole } from './types';

export type MessageFeedbackValue = 'positive' | 'negative';

export interface MessageActionsProps {
  messageId: string;
  content: string;
  role: ConversationRole;
  streaming?: boolean;
  onRetry?: () => void;
  onEdit?: () => void;
  className?: string;
  assistantName?: string;
  onFeedback?: (value: MessageFeedbackValue, reason?: string) => void;
  onShareAsGist?: () => void;
  onFork?: () => void;
  forkLabel?: string;
}

const ACTION_ROW_CLASS =
  'mt-1 flex items-center gap-1 transition-opacity duration-150 pointer-events-none opacity-0 group-hover/message:pointer-events-auto group-hover/message:opacity-100 group-focus-within/message:pointer-events-auto group-focus-within/message:opacity-100 has-[[aria-expanded=true]]:pointer-events-auto has-[[aria-expanded=true]]:opacity-100 has-[[aria-pressed=true]]:pointer-events-auto has-[[aria-pressed=true]]:opacity-100';

const ICON_BUTTON_CLASS =
  'inline-flex size-5 shrink-0 items-center justify-center rounded-small text-muted transition-colors hover:bg-control-transparent-hover hover:text-default focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-focus-default disabled:pointer-events-none disabled:opacity-50 aria-disabled:pointer-events-none aria-disabled:opacity-50';

const FEEDBACK_ACTIVE_CLASS =
  'aria-pressed:bg-button-invisible-active! aria-pressed:text-button-invisible-active! aria-pressed:hover:bg-button-invisible-active! aria-pressed:hover:text-button-invisible-active!';

const MENU_ITEM_CLASS =
  'flex min-h-7 w-full cursor-default items-center gap-2 rounded-medium px-2 py-1 text-left text-body-ui leading-body-ui text-default outline-none select-none hover:bg-control-transparent-hover focus-visible:bg-control-transparent-hover focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-focus-default disabled:pointer-events-none disabled:opacity-50';

const MENU_WIDTH = 224;
const MENU_ITEM_HEIGHT = 32;
const MENU_PADDING = 16;
const POPOVER_WIDTH = 288;
const POPOVER_HEIGHT = 220;
const POPOVER_GAP = 8;

interface MenuAction {
  key: string;
  label: string;
  icon: ReactNode;
  onSelect: () => void;
}

interface SvgIconProps {
  size?: number;
  className?: string;
}

function baseIconProps({ size = 12, className }: SvgIconProps) {
  return {
    width: size,
    height: size,
    viewBox: '0 0 16 16',
    fill: 'currentColor',
    'aria-hidden': true,
    focusable: 'false',
    className,
  } as const;
}

function CheckIcon(props: SvgIconProps) {
  return (
    <svg {...baseIconProps(props)}>
      <path d="M13.78 4.22a.75.75 0 0 1 0 1.06l-7.25 7.25a.75.75 0 0 1-1.06 0L2.22 9.28a.75.75 0 0 1 1.06-1.06L6 10.94l6.72-6.72a.75.75 0 0 1 1.06 0Z" />
    </svg>
  );
}

function RetryIcon(props: SvgIconProps) {
  return (
    <svg {...baseIconProps(props)}>
      <path d="M8 2.5a5.5 5.5 0 0 1 5.28 3.95.75.75 0 0 1-1.44.42A4 4 0 1 0 12 8.5a.75.75 0 0 1 1.5 0 5.5 5.5 0 1 1-5.5-6Zm0 3.5a.75.75 0 0 1 .75.75v2.44l1.22 1.22a.75.75 0 1 1-1.06 1.06l-1.44-1.44A.75.75 0 0 1 7.25 9.5V6.75A.75.75 0 0 1 8 6Z" />
    </svg>
  );
}

function MoreIcon(props: SvgIconProps) {
  return (
    <svg {...baseIconProps(props)}>
      <path d="M3.5 8a1.25 1.25 0 1 1-2.5 0 1.25 1.25 0 0 1 2.5 0Zm5.75 0a1.25 1.25 0 1 1-2.5 0 1.25 1.25 0 0 1 2.5 0Zm5.75 0a1.25 1.25 0 1 1-2.5 0 1.25 1.25 0 0 1 2.5 0Z" />
    </svg>
  );
}

function EditIcon(props: SvgIconProps) {
  return (
    <svg {...baseIconProps(props)}>
      <path d="M11.4 1.8a2 2 0 0 1 2.8 2.8l-7.4 7.4a.75.75 0 0 1-.34.19l-3.1.9a.75.75 0 0 1-.93-.93l.9-3.1a.75.75 0 0 1 .19-.34l7.4-7.4Zm1.74 1.06a.5.5 0 0 0-.7 0L5.42 9.88l-.4 1.38 1.38-.4 7.02-7.02a.5.5 0 0 0 0-.7l-.28-.28Z" />
    </svg>
  );
}

function ThumbsUpIcon(props: SvgIconProps) {
  return (
    <svg {...baseIconProps(props)}>
      <path d="M5.5 7.2 8.1 2.3a.75.75 0 0 1 .68-.43h.4c.97 0 1.72.86 1.58 1.82l-.25 1.81h2.4c1.08 0 1.88 1.02 1.63 2.07l-1.02 4.25a1.75 1.75 0 0 1-1.7 1.35H2.75A1.75 1.75 0 0 1 1 11.42V8.95c0-.97.78-1.75 1.75-1.75h2.75Zm-2.75 1.5a.25.25 0 0 0-.25.25v2.47c0 .14.11.25.25.25h1.5V8.7h-1.5Zm3 0v4.47h5.49c.12 0 .23-.08.26-.2l1.02-4.25a.25.25 0 0 0-.24-.31H8.25a.75.75 0 0 1-.74-.89l.29-2.1-1.05 2.01a.75.75 0 0 0-.06.3v1.0Z" />
    </svg>
  );
}

function ThumbsDownIcon(props: SvgIconProps) {
  return (
    <svg {...baseIconProps(props)}>
      <path d="m10.5 8.8-2.6 4.9a.75.75 0 0 1-.68.43h-.4a1.6 1.6 0 0 1-1.58-1.82l.25-1.81h-2.4A1.6 1.6 0 0 1 1.46 8.43l1.02-4.25A1.75 1.75 0 0 1 4.18 2.83h6.57c.97 0 1.75.78 1.75 1.75v2.47c0 .97-.78 1.75-1.75 1.75H10.5Zm2.75-1.5c.14 0 .25-.11.25-.25V4.58a.25.25 0 0 0-.25-.25h-1.5v2.97h1.5Zm-3 0V4.33H4.76a.25.25 0 0 0-.26.2l-1.02 4.25a.25.25 0 0 0 .24.31H7.75a.75.75 0 0 1 .74.89l-.29 2.1 1.05-2.01a.75.75 0 0 0 .06-.3v-1.0Z" />
    </svg>
  );
}

function GistIcon(props: SvgIconProps) {
  return (
    <svg {...baseIconProps(props)}>
      <path d="M5.72 4.22a.75.75 0 0 1 0 1.06L2.5 8.5l3.22 3.22a.75.75 0 1 1-1.06 1.06l-3.75-3.75a.75.75 0 0 1 0-1.06l3.75-3.75a.75.75 0 0 1 1.06 0Zm4.56 0a.75.75 0 0 1 1.06 0l3.75 3.75a.75.75 0 0 1 0 1.06l-3.75 3.75a.75.75 0 1 1-1.06-1.06L13.5 8.5l-3.22-3.22a.75.75 0 0 1 0-1.06Z" />
    </svg>
  );
}

function ForkIcon(props: SvgIconProps) {
  return (
    <svg {...baseIconProps(props)}>
      <path d="M5 2.5a1.75 1.75 0 1 1 0 3.5 1.75 1.75 0 0 1 0-3.5Zm6 0a1.75 1.75 0 1 1 0 3.5 1.75 1.75 0 0 1 0-3.5Zm-6 7.5a1.75 1.75 0 1 1 0 3.5 1.75 1.75 0 0 1 0-3.5ZM5 4.0a.25.25 0 1 0 0 .5.25.25 0 0 0 0-.5Zm6 0a.25.25 0 1 0 0 .5.25.25 0 0 0 0-.5ZM5 11.0a.25.25 0 1 0 0 .5.25.25 0 0 0 0-.5Zm0-4.25a.75.75 0 0 1 .75.75v1.5a2.75 2.75 0 0 0 2.75 2.75h.75a.75.75 0 0 1 0 1.5h-.75A4.25 4.25 0 0 1 4.25 8V7.5A.75.75 0 0 1 5 6.75Zm6 0a.75.75 0 0 1 .75.75V8A4.25 4.25 0 0 1 7.5 12.25H6.75a.75.75 0 0 1 0-1.5h.75a2.75 2.75 0 0 0 2.75-2.75V7.5A.75.75 0 0 1 11 6.75Z" />
    </svg>
  );
}

export function MessageActions({
  messageId,
  content,
  role,
  streaming = false,
  onRetry,
  onEdit,
  className,
  assistantName = 'Copilot',
  onFeedback,
  onShareAsGist,
  onFork,
  forkLabel,
}: MessageActionsProps) {
  const { copy, copied, error } = useClipboard();
  const menuId = useId();
  const feedbackId = useId();
  const menuTriggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const thumbsDownRef = useRef<HTMLButtonElement>(null);
  const feedbackPopoverRef = useRef<HTMLDivElement>(null);
  const feedbackTextareaRef = useRef<HTMLTextAreaElement>(null);

  const [menuOpen, setMenuOpen] = useState(false);
  const [menuPosition, setMenuPosition] = useState<{ top: number; left: number } | null>(null);
  const [feedbackValue, setFeedbackValue] = useState<MessageFeedbackValue | null>(null);
  const [feedbackSubmitted, setFeedbackSubmitted] = useState(false);
  const [feedbackOpen, setFeedbackOpen] = useState(false);
  const [feedbackReason, setFeedbackReason] = useState('');
  const [feedbackPosition, setFeedbackPosition] = useState<{ top: number; left: number } | null>(null);
  const [announcement, setAnnouncement] = useState('');

  const menuActions: MenuAction[] = [];
  if (onShareAsGist) {
    menuActions.push({
      key: 'share-gist',
      label: 'Share as secret gist',
      icon: <GistIcon size={12} />,
      onSelect: onShareAsGist,
    });
  }
  if (onFork) {
    menuActions.push({
      key: 'fork',
      label: forkLabel ?? 'Fork session from response',
      icon: <ForkIcon size={12} />,
      onSelect: onFork,
    });
  }
  const menuActionCount = menuActions.length;

  useLayoutEffect(() => {
    if (!menuOpen || !menuTriggerRef.current) {
      setMenuPosition(null);
      return;
    }
    const rect = menuTriggerRef.current.getBoundingClientRect();
    const estimatedHeight = MENU_PADDING + menuActionCount * MENU_ITEM_HEIGHT;
    const openAbove = rect.bottom + 4 + estimatedHeight > window.innerHeight && rect.top - 4 - estimatedHeight >= 0;
    const top = openAbove ? rect.top - 4 - estimatedHeight : rect.bottom + 4;
    const left = Math.max(4, Math.min(rect.right - MENU_WIDTH, window.innerWidth - MENU_WIDTH - 4));
    setMenuPosition({ top, left });
  }, [menuOpen, menuActionCount]);

  useEffect(() => {
    if (!menuOpen) return;
    const handlePointerDown = (event: MouseEvent) => {
      const target = event.target as Node;
      if (menuRef.current?.contains(target) || menuTriggerRef.current?.contains(target)) return;
      setMenuOpen(false);
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setMenuOpen(false);
    };
    const close = () => setMenuOpen(false);
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    window.addEventListener('resize', close);
    window.addEventListener('scroll', close, true);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('resize', close);
      window.removeEventListener('scroll', close, true);
    };
  }, [menuOpen]);

  useLayoutEffect(() => {
    if (!feedbackOpen || !thumbsDownRef.current) {
      setFeedbackPosition(null);
      return;
    }
    const rect = thumbsDownRef.current.getBoundingClientRect();
    const openBelow = rect.top < POPOVER_HEIGHT + POPOVER_GAP && rect.bottom + POPOVER_GAP + POPOVER_HEIGHT <= window.innerHeight;
    const top = openBelow ? rect.bottom + POPOVER_GAP : Math.max(4, rect.top - POPOVER_HEIGHT - POPOVER_GAP);
    const left = Math.max(4, Math.min(rect.right - POPOVER_WIDTH, window.innerWidth - POPOVER_WIDTH - 4));
    setFeedbackPosition({ top, left });
    feedbackTextareaRef.current?.focus();
  }, [feedbackOpen]);

  useEffect(() => {
    if (!feedbackOpen) return;
    const handlePointerDown = (event: MouseEvent) => {
      const target = event.target as Node;
      if (feedbackPopoverRef.current?.contains(target) || thumbsDownRef.current?.contains(target)) return;
      setFeedbackOpen(false);
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setFeedbackOpen(false);
    };
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [feedbackOpen]);

  const submitFeedback = (value: MessageFeedbackValue, reason?: string) => {
    if (feedbackSubmitted) return;
    setFeedbackValue(value);
    setFeedbackSubmitted(true);
    setFeedbackOpen(false);
    setAnnouncement('Thanks for the feedback.');
    onFeedback?.(value, reason);
  };

  const handleCopy = () => {
    void copy(content);
  };

  if (streaming) return null;
  if (role !== 'user' && role !== 'assistant') return null;

  const isAssistant = role === 'assistant';
  const copyLabel = isAssistant ? 'Copy assistant message' : 'Copy user message';
  const copyDescription = isAssistant ? 'Copy response' : 'Copy';
  const showCopy = isAssistant ? content.trim().length > 0 : true;
  const showRetry = isAssistant && typeof onRetry === 'function';
  const showFeedback = isAssistant;
  const hasAnyAction = showCopy || showRetry || showFeedback || Boolean(onEdit) || menuActionCount > 0;
  if (!hasAnyAction) return null;

  const rowClass = `${ACTION_ROW_CLASS}${role === 'user' ? ' justify-end' : ''}${className ? ` ${className}` : ''}`;
  const feedbackTitle = `${assistantName} worked well`;
  const negativeFeedbackTitle = `${assistantName} didn't work well`;

  return (
    <div
      data-testid="message-actions"
      data-message-id={messageId}
      data-role={role}
      className={rowClass}
    >
      {showCopy ? (
        <button
          type="button"
          data-testid="message-copy-button"
          aria-label={copied ? 'Copied' : copyLabel}
          title={copied ? 'Copied' : copyDescription}
          disabled={!isAssistant && content.length === 0}
          onClick={handleCopy}
          className={ICON_BUTTON_CLASS}
        >
          {copied ? <CheckIcon size={12} /> : <CopyIcon size={12} className="shrink-0" />}
        </button>
      ) : null}
      {showRetry ? (
        <button
          type="button"
          data-testid="message-retry-button"
          aria-label="Retry"
          title="Retry with a different model"
          onClick={onRetry}
          className={ICON_BUTTON_CLASS}
        >
          <RetryIcon size={12} />
        </button>
      ) : null}
      {showFeedback ? (
        <>
          <button
            type="button"
            data-testid="message-feedback-positive"
            aria-label={feedbackTitle}
            title={feedbackTitle}
            aria-pressed={feedbackValue === 'positive'}
            aria-disabled={feedbackSubmitted || undefined}
            onClick={() => submitFeedback('positive')}
            className={`${ICON_BUTTON_CLASS} ${FEEDBACK_ACTIVE_CLASS}`}
          >
            <ThumbsUpIcon size={12} />
          </button>
          <button
            ref={thumbsDownRef}
            type="button"
            data-testid="message-feedback-negative"
            aria-label={negativeFeedbackTitle}
            title={negativeFeedbackTitle}
            aria-pressed={feedbackValue === 'negative'}
            aria-disabled={feedbackSubmitted || undefined}
            aria-haspopup="dialog"
            aria-expanded={feedbackOpen}
            onClick={() => {
              if (feedbackSubmitted) return;
              setFeedbackOpen((value) => !value);
            }}
            className={`${ICON_BUTTON_CLASS} ${FEEDBACK_ACTIVE_CLASS}`}
          >
            <ThumbsDownIcon size={12} />
          </button>
        </>
      ) : null}
      {typeof onEdit === 'function' ? (
        <button
          type="button"
          data-testid="message-edit-button"
          data-edit-message-button=""
          aria-label="Edit message"
          title="Edit"
          onClick={onEdit}
          className={ICON_BUTTON_CLASS}
        >
          <EditIcon size={12} />
        </button>
      ) : null}
      {menuActionCount > 0 ? (
        <button
          ref={menuTriggerRef}
          type="button"
          data-testid="message-more-actions"
          aria-label="More response actions"
          title="More options"
          aria-haspopup="menu"
          aria-expanded={menuOpen}
          aria-controls={menuOpen ? menuId : undefined}
          onClick={() => setMenuOpen((value) => !value)}
          className={ICON_BUTTON_CLASS}
        >
          <MoreIcon size={12} />
        </button>
      ) : null}
      {error ? (
        <span role="alert" className="sr-only">
          {error}
        </span>
      ) : null}
      <span role="status" aria-live="polite" className="sr-only">
        {announcement}
      </span>
      {menuOpen && menuPosition && typeof document !== 'undefined'
        ? createPortal(
            <div
              ref={menuRef}
              id={menuId}
              role="menu"
              aria-label="More response actions"
              className="fixed z-context-menu min-w-52 rounded-large surface-floating bg-clip-padding px-1 py-2"
              style={{ top: menuPosition.top, left: menuPosition.left }}
              onKeyDown={(event) => {
                if (event.key === 'Escape') {
                  event.stopPropagation();
                  setMenuOpen(false);
                  menuTriggerRef.current?.focus();
                }
              }}
            >
              <div className="flex min-w-0 flex-col">
                {menuActions.map((item) => (
                  <button
                    key={item.key}
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setMenuOpen(false);
                      item.onSelect();
                    }}
                    className={MENU_ITEM_CLASS}
                  >
                    <span className="flex size-4 shrink-0 items-center justify-center text-muted" aria-hidden="true">
                      {item.icon}
                    </span>
                    <span className="min-w-0 flex-1 truncate">{item.label}</span>
                  </button>
                ))}
              </div>
            </div>,
            document.body,
          )
        : null}
      {feedbackOpen && feedbackPosition && typeof document !== 'undefined'
        ? createPortal(
            <div
              ref={feedbackPopoverRef}
              role="dialog"
              aria-label={`Help us improve ${assistantName}`}
              className="fixed z-context-menu rounded-large surface-floating bg-clip-padding p-3"
              style={{ top: feedbackPosition.top, left: feedbackPosition.left, width: POPOVER_WIDTH }}
            >
              <form
                className="flex w-full flex-col gap-2"
                onSubmit={(event) => {
                  event.preventDefault();
                  submitFeedback('negative', feedbackReason);
                }}
              >
                <div className="flex items-center gap-2">
                  <span className="text-body-medium leading-body-medium text-default">Help us improve {assistantName}</span>
                </div>
                <label htmlFor={feedbackId} className="sr-only">
                  What could {assistantName} have done better? (optional)
                </label>
                <textarea
                  ref={feedbackTextareaRef}
                  id={feedbackId}
                  value={feedbackReason}
                  onChange={(event) => setFeedbackReason(event.target.value)}
                  className="min-h-24 w-full resize-none rounded-medium border border-default bg-default px-3 py-2 text-[13px] text-default placeholder:text-control-placeholder"
                  placeholder={`What could ${assistantName} have done better? (optional)`}
                  autoCorrect="off"
                  autoCapitalize="off"
                  spellCheck={false}
                  data-selectable="true"
                />
                <div className="flex items-center justify-end gap-2">
                  <Button size="small" variant="default" onClick={() => submitFeedback('negative')}>
                    Skip
                  </Button>
                  <Button size="small" variant="primary" type="submit">
                    Send feedback
                  </Button>
                </div>
              </form>
            </div>,
            document.body,
          )
        : null}
    </div>
  );
}

export default MessageActions;
