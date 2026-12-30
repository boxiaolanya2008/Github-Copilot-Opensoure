import { useCallback, useEffect, useRef, useState } from 'react';
import { CopyIcon } from './icons';
import { MarkdownLite } from './MarkdownLite';
import { formatFullTimestamp, formatTimestamp } from './format';
import type { ConversationRole } from './types';
import { useSmoothStream } from './useSmoothStream';

const MARKDOWN_ROOT_CLASS =
  'min-w-0 wrap-anywhere !text-body-medium !leading-[1.5] [&>*]:my-0 [&_li]:my-0 [&_ol]:my-0 [&_p]:my-0 [&_pre]:my-0 [&_ul]:my-0';

const USER_ACTIONS_CLASS =
  'mt-1 flex items-center transition-opacity duration-150 pointer-events-none opacity-0 group-hover/message:pointer-events-auto group-hover/message:opacity-100 group-focus-within/message:pointer-events-auto group-focus-within/message:opacity-100 justify-end';

const USER_ACTION_GUTTER_CLASS = 'absolute top-0 bottom-0 flex items-center whitespace-nowrap right-full mr-2';

const USER_BUBBLE_BASE_CLASS = 'w-fit max-w-full text-body-medium font-normal rounded-large px-3 py-2.5';

const USER_BUBBLE_DEFAULT_CLASS =
  'ml-auto bg-muted text-default [--inline-code-background:var(--background-color-neutral-muted)]';

const USER_BUBBLE_PENDING_CLASS = 'ml-auto border-overlay border-overlay-dashed bg-default text-default opacity-75';

const ASSISTANT_ACTION_ROW_CLASS = '-mt-1 flex items-center gap-2';

const ASSISTANT_ACTIONS_CLASS =
  'flex items-center gap-1 transition-opacity duration-150 pointer-events-none opacity-0 group-hover/message:pointer-events-auto group-hover/message:opacity-100 group-focus-within/message:pointer-events-auto group-focus-within/message:opacity-100 has-[[aria-expanded=true]]:pointer-events-auto has-[[aria-expanded=true]]:opacity-100 has-[[aria-pressed=true]]:pointer-events-auto has-[[aria-pressed=true]]:opacity-100';

const ASSISTANT_TIMESTAMP_WRAPPER_CLASS = 'ml-1 flex min-w-0 items-center pl-1';

const ACTION_BUTTON_CLASS =
  'flex items-center gap-1 rounded-small px-1 py-0.5 text-muted transition-colors hover:bg-control-transparent-hover hover:text-default focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-focus-default';

export interface MessageBubbleProps {
  role: ConversationRole;
  content: string;
  messageId?: string;
  createdAt?: string;
  streaming?: boolean;
  status?: string;
  className?: string;
}

function useCopyText(text: string): [boolean, () => void] {
  const [copied, setCopied] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(
    () => () => {
      if (timer.current !== null) clearTimeout(timer.current);
    },
    [],
  );
  const copy = useCallback(() => {
    if (!navigator.clipboard) return;
    void navigator.clipboard
      .writeText(text)
      .then(() => {
        setCopied(true);
        if (timer.current !== null) clearTimeout(timer.current);
        timer.current = setTimeout(() => setCopied(false), 1500);
      })
      .catch(() => {});
  }, [text]);
  return [copied, copy];
}

function MessageTimestamp({ createdAt, className }: { createdAt?: string; className?: string }) {
  const label = formatTimestamp(createdAt);
  if (!createdAt || label.length === 0) return null;
  return (
    <time
      dateTime={createdAt}
      title={formatFullTimestamp(createdAt)}
      className={className ?? 'rounded-tiny text-caption text-muted tabular-nums'}
    >
      {label}
    </time>
  );
}

function CheckIcon({ size = 12, className }: { size?: number; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" fill="currentColor" aria-hidden="true" className={className}>
      <path d="M13.78 4.22a.75.75 0 0 1 0 1.06l-6.5 6.5a.75.75 0 0 1-1.06 0l-3.5-3.5a.75.75 0 1 1 1.06-1.06L7.25 10.69l5.97-5.97a.75.75 0 0 1 1.06 0Z" />
    </svg>
  );
}

function CopyButton({
  label,
  description,
  copied,
  onCopy,
}: {
  label: string;
  description: string;
  copied: boolean;
  onCopy: () => void;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={copied ? 'Copied' : description}
      onClick={onCopy}
      className={ACTION_BUTTON_CLASS}
    >
      {copied ? <CheckIcon size={12} className="shrink-0" /> : <CopyIcon size={12} className="shrink-0" />}
    </button>
  );
}

export function MessageBubble({
  role,
  content,
  messageId,
  createdAt,
  streaming = false,
  status,
  className,
}: MessageBubbleProps) {
  const [copied, copy] = useCopyText(content);
  const displayedContent = useSmoothStream(content, role === 'assistant' && streaming);

  if (role === 'system') {
    return (
      <div
        className={className ?? 'group/message flex w-full justify-start'}
        data-testid="conversation-message-row"
        data-role="system"
        data-entities="row"
      >
        <div className="group/reasoning-activity relative min-w-0 flex-1 flex flex-col gap-2">
          <div className="flex min-w-0 flex-wrap items-center gap-2 py-1 text-body-small text-muted">
            <span className="min-w-0 text-body-ui leading-body-ui text-muted">{content}</span>
            <MessageTimestamp createdAt={createdAt} />
          </div>
        </div>
      </div>
    );
  }

  if (role === 'user') {
    const pending = status === 'pending' || status === 'optimistic';
    return (
      <div
        className={className ?? 'group/message my-2 flex w-full justify-end'}
        data-testid="conversation-message-row"
        data-role="user"
        data-status={status ?? 'complete'}
        data-entities="row"
      >
        <div className="w-fit min-w-0 max-w-full @[540px]:max-w-[80%]">
          <div
            data-testid="user-message-bubble"
            data-user-message-bubble=""
            data-a11y-chat-announcement="conversation"
            data-markdown-compact=""
            data-selectable="true"
            className={`${USER_BUBBLE_BASE_CLASS} ${pending ? USER_BUBBLE_PENDING_CLASS : USER_BUBBLE_DEFAULT_CLASS}`}
          >
            <MarkdownLite text={content} className={MARKDOWN_ROOT_CLASS} />
          </div>
          <div data-testid="user-message-actions" className={USER_ACTIONS_CLASS}>
            <span className="relative inline-flex items-center gap-1">
              {pending ? (
                <span className={`${USER_ACTION_GUTTER_CLASS} text-body-small text-muted`}>Pending</span>
              ) : createdAt ? (
                <span className={USER_ACTION_GUTTER_CLASS}>
                  <MessageTimestamp
                    createdAt={createdAt}
                    className="rounded-tiny! text-body-small text-muted focus-visible:!outline-offset-2"
                  />
                </span>
              ) : null}
              <CopyButton label="Copy user message" description="Copy" copied={copied} onCopy={copy} />
            </span>
          </div>
        </div>
      </div>
    );
  }

  if (role === 'assistant') {
    const effectiveStatus = status ?? (streaming ? 'streaming' : 'complete');
    const failed = effectiveStatus === 'error' || effectiveStatus === 'failed';
    const interrupted = effectiveStatus === 'interrupted' || effectiveStatus === 'cancelled';
    const hasContent = content.trim().length > 0;
    return (
      <div
        className={className ?? 'group/message flex w-full justify-start'}
        data-testid="conversation-message-row"
        data-role="assistant"
        data-status={effectiveStatus}
        data-entities="row"
      >
        <div className="group/reasoning-activity relative min-w-0 flex-1 flex flex-col gap-2">
          <div
            data-assistant-message-id={messageId}
            data-entities="text"
            data-markdown-compact=""
            data-markdown-breakout=""
            data-selectable="true"
            data-a11y-chat-announcement="conversation"
            data-a11y-announcement-id={messageId && !streaming ? messageId : undefined}
            className={`py-2 ${failed ? 'text-danger' : ''}`.trim()}
          >
            {streaming && content.length === 0 ? (
              <p className="text-body-ui leading-body-ui text-muted" data-testid="assistant-message-pending">
                Working
              </p>
            ) : (
              <MarkdownLite text={displayedContent} className={MARKDOWN_ROOT_CLASS} streaming={streaming} />
            )}
            {!streaming && interrupted && content.length > 0 ? (
              <p
                className="text-body-small text-muted"
                data-a11y-chat-announcement="conversation"
                data-a11y-announcement-id={messageId ? `${messageId}::incomplete` : undefined}
              >
                Incomplete response
              </p>
            ) : null}
          </div>
          {hasContent || createdAt ? (
            <div className={ASSISTANT_ACTION_ROW_CLASS}>
              <div className="flex min-w-0 items-center gap-1">
                <div data-testid="assistant-message-actions" className={ASSISTANT_ACTIONS_CLASS}>
                  <CopyButton
                    label="Copy assistant message"
                    description="Copy response"
                    copied={copied}
                    onCopy={copy}
                  />
                  {createdAt ? (
                    <span className={ASSISTANT_TIMESTAMP_WRAPPER_CLASS}>
                      <MessageTimestamp
                        createdAt={createdAt}
                        className="max-w-72 shrink truncate rounded-tiny! text-body-small text-muted"
                      />
                    </span>
                  ) : null}
                </div>
              </div>
            </div>
          ) : null}
        </div>
      </div>
    );
  }

  return null;
}

export default MessageBubble;
