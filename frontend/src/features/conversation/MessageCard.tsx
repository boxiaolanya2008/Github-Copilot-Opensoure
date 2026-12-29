import { cx, formatBytes } from '@/lib/utils';
import { CopyButton } from './CopyButton';
import { MarkdownContent } from './markdown';
import { ReasoningBlock } from './ReasoningBlock';
import { ToolCallCard } from './ToolCallCard';
import type { TimelineMessage } from './types';

interface MessageCardProps {
  message: TimelineMessage;
  streaming?: boolean;
  onRetry?: (message: TimelineMessage) => void;
}

type NormalizedRole = 'user' | 'assistant' | 'tool' | 'system';

function normalizeRole(role: string): NormalizedRole {
  if (role === 'user' || role === 'assistant' || role === 'tool' || role === 'system') return role;
  if (role === 'error') return 'system';
  return 'assistant';
}

function parseTimestamp(value: TimelineMessage['createdAt']): Date | null {
  if (value === undefined || value === null) return null;
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

function formatClockTime(date: Date): string {
  return date.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' });
}

function formatFullTimestamp(date: Date): string {
  return date.toLocaleString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function renderTimestamp(message: TimelineMessage) {
  const date = parseTimestamp(message.createdAt);
  if (!date) return null;
  const iso = date.toISOString();
  return (
    <time className="conv-timestamp" dateTime={iso} title={formatFullTimestamp(date)}>
      {formatClockTime(date)}
    </time>
  );
}

function renderAttachments(message: TimelineMessage) {
  if (!message.attachments || message.attachments.length === 0) return null;
  return (
    <div className="conv-attachments">
      {message.attachments.map((attachment, index) => (
        <span key={attachment.id ?? attachment.path ?? `${message.id}-att-${index}`} className="conv-attachment">
          {attachment.previewUrl && attachment.type?.startsWith('image/') && (
            <img className="conv-attachment-thumb" src={attachment.previewUrl} alt={attachment.name ?? 'attachment'} />
          )}
          <span className="conv-attachment-name">{attachment.name ?? attachment.path ?? 'attachment'}</span>
          {typeof attachment.size === 'number' && (
            <span className="conv-attachment-size">{formatBytes(attachment.size)}</span>
          )}
        </span>
      ))}
    </div>
  );
}

function StreamingCaret() {
  return (
    <span className="conv-streaming-caret" aria-label="Generating response" role="status">
      <span className="conv-streaming-dot" />
      <span className="conv-streaming-dot" />
      <span className="conv-streaming-dot" />
    </span>
  );
}

export function MessageCard({ message, streaming = false, onRetry }: MessageCardProps) {
  const role = normalizeRole(message.role);
  const kind = message.kind ?? '';
  const failed = message.status === 'failed' || kind === 'error';
  const isReasoning = kind === 'reasoning';
  const activeStreaming = streaming || message.isStreaming === true;
  const timestamp = renderTimestamp(message);

  if (role === 'tool' || kind === 'tool') {
    return (
      <article className="conv-message conv-message--tool" data-message-id={message.id} data-role="tool">
        <ToolCallCard
          name={message.toolName ?? 'tool'}
          arguments={message.toolArguments}
          result={message.toolResult ?? message.content}
          status={message.status}
        />
        {timestamp}
      </article>
    );
  }

  if (role === 'system' || kind === 'system' || kind === 'session-notification') {
    return (
      <article
        className={cx('conv-message conv-message--system', failed && 'is-error')}
        data-message-id={message.id}
        data-role="system"
      >
        <div className="conv-system-card">
          <span className="conv-system-label">{failed ? 'Error' : message.toolName ?? 'System'}</span>
          {message.content && <span className="conv-system-text">{message.content}</span>}
        </div>
        {timestamp}
      </article>
    );
  }

  if (isReasoning) {
    return (
      <article className="conv-message conv-message--reasoning" data-message-id={message.id} data-role="assistant">
        <ReasoningBlock text={message.content} streaming={activeStreaming} />
        {timestamp}
      </article>
    );
  }

  if (role === 'user') {
    return (
      <article className="conv-message conv-message--user" data-message-id={message.id} data-role="user">
        <div className="conv-bubble conv-bubble--user">
          {renderAttachments(message)}
          {message.content && <div className="conv-user-text">{message.content}</div>}
        </div>
        <div className="conv-message-meta">
          {timestamp}
          {message.content && <CopyButton text={message.content} ariaLabel="Copy message" className="conv-message-copy" />}
        </div>
      </article>
    );
  }

  return (
    <article
      className={cx('conv-message conv-message--assistant', failed && 'is-error', activeStreaming && 'is-streaming')}
      data-message-id={message.id}
      data-role="assistant"
    >
      <div className="conv-message-author">
        <span className="conv-author-badge" aria-hidden="true">
          <svg viewBox="0 0 16 16" width="14" height="14">
            <path
              fill="currentColor"
              d="M8 1.5c.5 3.2 2.3 5 5.5 5.5-3.2.5-5 2.3-5.5 5.5C7.5 9.3 5.7 7.5 2.5 7 5.7 6.5 7.5 4.7 8 1.5z"
            />
          </svg>
        </span>
        <span className="conv-author-name">Copilot</span>
        {message.toolName && <span className="conv-author-tag">{message.toolName}</span>}
        {timestamp}
      </div>

      {message.reasoning && (
        <ReasoningBlock text={message.reasoning} streaming={activeStreaming && !message.content} />
      )}

      {renderAttachments(message)}

      {failed && (
        <div className="conv-error-banner">
          <span className="conv-error-text">{message.content || 'The response failed.'}</span>
          {onRetry && (
            <button type="button" className="conv-retry-button" onClick={() => onRetry(message)}>
              Retry
            </button>
          )}
        </div>
      )}

      {!failed && message.content && <MarkdownContent text={message.content} />}
      {!failed && !message.content && activeStreaming && <StreamingCaret />}
      {!failed && !message.content && !activeStreaming && <span className="conv-empty-content">No content</span>}

      {!failed && (
        <div className="conv-message-meta">
          {activeStreaming && <span className="conv-status-badge">Streaming</span>}
          {message.content && <CopyButton text={message.content} ariaLabel="Copy message" className="conv-message-copy" />}
        </div>
      )}
    </article>
  );
}
