import { cx } from '@/lib/utils';
import { MessageCard } from './MessageCard';
import type { ConversationTimelineProps } from './types';
import './conversation.css';

export function ConversationTimeline({ messages, streaming = false, emptyState, onRetry }: ConversationTimelineProps) {
  const lastIndex = messages.length - 1;
  const lastMessage = lastIndex >= 0 ? messages[lastIndex] : null;
  const lastIsStreaming =
    lastMessage !== null &&
    (lastMessage.isStreaming === true ||
      lastMessage.status === 'streaming' ||
      lastMessage.status === 'running' ||
      lastMessage.kind === 'reasoning');

  if (messages.length === 0) {
    return (
      <div className="conv-timeline conv-timeline--empty" role="log" aria-live="polite">
        {emptyState ?? (
          <div className="conv-empty-state">
            <div className="conv-empty-title">No messages yet</div>
            <div className="conv-empty-hint">Send a prompt below to start the conversation.</div>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className={cx('conv-timeline', streaming && 'is-streaming')} role="log" aria-live="polite" aria-busy={streaming}>
      {messages.map((message, index) => (
        <MessageCard
          key={message.id}
          message={message}
          streaming={streaming && index === lastIndex}
          onRetry={onRetry}
        />
      ))}
      {streaming && !lastIsStreaming && (
        <div className="conv-pending-row" role="status" aria-label="Copilot is responding">
          <span className="conv-pending-avatar" aria-hidden="true" />
          <span className="conv-pending-dots">
            <span className="conv-streaming-dot" />
            <span className="conv-streaming-dot" />
            <span className="conv-streaming-dot" />
          </span>
        </div>
      )}
    </div>
  );
}
