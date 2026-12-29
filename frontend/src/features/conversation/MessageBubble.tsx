import { useCallback, useEffect, useRef, useState } from 'react';
import { CopyIcon } from './icons';
import { MarkdownLite } from './MarkdownLite';
import { formatFullTimestamp, formatTimestamp } from './format';
import type { ConversationRole } from './types';

const MARKDOWN_ROOT_CLASS =
  'min-w-0 wrap-anywhere !text-body-medium !leading-[1.5] [&>*]:my-0 [&_li]:my-0 [&_ol]:my-0 [&_p]:my-0 [&_pre]:my-0 [&_ul]:my-0';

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

function MessageTimestamp({ createdAt }: { createdAt?: string }) {
  const label = formatTimestamp(createdAt);
  if (!createdAt || label.length === 0) return null;
  return (
    <time
      dateTime={createdAt}
      title={formatFullTimestamp(createdAt)}
      className="rounded-tiny text-caption text-muted tabular-nums"
    >
      {label}
    </time>
  );
}

function CopyButton({ label, copied, onCopy }: { label: string; copied: boolean; onCopy: () => void }) {
  return (
    <button type="button" aria-label={label} title={copied ? 'Copied' : 'Copy'} onClick={onCopy} className={ACTION_BUTTON_CLASS}>
      <CopyIcon size={12} className="shrink-0" />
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
    return (
      <div
        className={className ?? 'group/message my-2 flex w-full justify-end'}
        data-testid="conversation-message-row"
        data-role="user"
        data-status={status ?? 'complete'}
        data-entities="row"
      >
        <div className="w-fit min-w-0 max-w-full">
          <div
            data-user-message-bubble=""
            data-markdown-compact=""
            data-selectable="true"
            className="w-fit max-w-full text-body-medium font-normal rounded-large ml-auto bg-muted text-default [--inline-code-background:var(--background-color-neutral-muted)] px-3 py-2.5"
          >
            <MarkdownLite text={content} className={MARKDOWN_ROOT_CLASS} />
          </div>
          <div data-testid="user-message-actions" className="mt-1 flex items-center justify-end gap-1">
            <MessageTimestamp createdAt={createdAt} />
            <CopyButton label="Copy user message" copied={copied} onCopy={copy} />
          </div>
        </div>
      </div>
    );
  }

  if (role === 'assistant') {
    const effectiveStatus = status ?? (streaming ? 'streaming' : 'complete');
    const failed = effectiveStatus === 'error' || effectiveStatus === 'failed';
    const interrupted = effectiveStatus === 'interrupted' || effectiveStatus === 'cancelled';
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
            className={`py-2 ${failed ? 'text-danger' : ''}`.trim()}
          >
            {streaming && content.length === 0 ? (
              <p className="text-body-ui leading-body-ui text-muted" data-testid="assistant-message-pending">
                Working…
              </p>
            ) : (
              <MarkdownLite text={content} className={MARKDOWN_ROOT_CLASS} streaming={streaming} />
            )}
            {interrupted && content.length > 0 ? (
              <p className="mt-1 text-caption text-muted" data-testid="assistant-message-interrupted">
                Response stopped
              </p>
            ) : null}
          </div>
          {createdAt ? (
            <div data-testid="assistant-message-actions" className="mt-1 flex items-center gap-1">
              <MessageTimestamp createdAt={createdAt} />
              <CopyButton label="Copy assistant message" copied={copied} onCopy={copy} />
            </div>
          ) : null}
        </div>
      </div>
    );
  }

  return null;
}

export default MessageBubble;
