import { useMemo, useState } from 'react';
import { ChevronRightIcon } from './icons';
import { MessageBubble } from './MessageBubble';
import { ModelChangeRow } from './ModelChangeRow';
import { ThoughtRow } from './ThoughtRow';
import { ToolCallRow } from './ToolCallRow';
import type { ConversationMessage } from './types';

const DEFAULT_MAX_VISIBLE_TOOL_CALLS = 50;

export const DEFAULT_EMPTY_TITLE = 'What would you like to work on?';
export const DEFAULT_EMPTY_DESCRIPTION = 'Ask a question about your code, or start with a suggestion below.';
export const DEFAULT_SUGGESTIONS: readonly string[] = [
  'Explain how this project is structured',
  'Find and fix a bug in the codebase',
  'Write tests for a module',
];

export interface ConversationTimelineProps {
  messages: ConversationMessage[];
  streaming?: boolean;
  sessionId?: string;
  loading?: boolean;
  error?: string | null;
  onRetry?: () => void;
  emptyTitle?: string;
  emptyDescription?: string;
  emptyMessage?: string;
  suggestions?: string[];
  onSuggestionSelect?: (suggestion: string) => void;
  maxVisibleToolCalls?: number;
  className?: string;
}

function isHiddenToolCandidate(message: ConversationMessage): boolean {
  if (message.role === 'tool') return true;
  return message.kind === 'tool_call' || message.kind === 'tool_result';
}

function isThoughtMessage(message: ConversationMessage): boolean {
  return message.role === 'assistant' && (message.kind === 'thought' || message.kind === 'reasoning' || message.kind === 'thinking');
}

function isErrorMessage(message: ConversationMessage): boolean {
  return message.kind === 'error' || message.status === 'error' || message.status === 'failed';
}

function TimelineSpinner() {
  return (
    <svg className="size-3.5 shrink-0 animate-spin text-muted" viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <circle cx="8" cy="8" r="6" stroke="currentColor" strokeOpacity="0.25" strokeWidth="2" />
      <path d="M14 8a6 6 0 0 0-6-6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

function RetryButton({ onRetry, label = 'Retry' }: { onRetry: () => void; label?: string }) {
  return (
    <button
      type="button"
      data-testid="conversation-retry-button"
      onClick={onRetry}
      className="rounded-medium border border-muted bg-default px-3 py-1.5 text-body-ui leading-body-ui text-default hover:bg-control-transparent-hover focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-focus-default"
    >
      {label}
    </button>
  );
}

function EmptyState({
  title,
  description,
  message,
  suggestions,
  onSuggestionSelect,
}: {
  title: string;
  description: string;
  message?: string;
  suggestions: readonly string[];
  onSuggestionSelect?: (suggestion: string) => void;
}) {
  return (
    <div
      className="flex min-h-full flex-1 flex-col items-center justify-center gap-3 py-6 pr-6 pl-5"
      data-conversation-empty-state=""
      data-testid="conversation-empty-state"
    >
      <h2 className="max-w-[480px] text-center text-title-medium text-default">{message ?? title}</h2>
      {message ? null : <p className="max-w-[480px] text-center text-body-ui leading-body-ui text-muted">{description}</p>}
      {suggestions.length > 0 ? (
        <div className="mt-2 flex max-w-[560px] flex-wrap items-center justify-center gap-2" data-testid="conversation-suggestions">
          {suggestions.map((suggestion) =>
            onSuggestionSelect ? (
              <button
                key={suggestion}
                type="button"
                onClick={() => onSuggestionSelect(suggestion)}
                className="cursor-pointer rounded-full border border-muted bg-default px-3 py-1.5 text-body-small text-default hover:bg-control-transparent-hover focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-focus-default"
              >
                {suggestion}
              </button>
            ) : (
              <span key={suggestion} className="rounded-full border border-muted px-3 py-1.5 text-body-small text-muted">
                {suggestion}
              </span>
            ),
          )}
        </div>
      ) : null}
    </div>
  );
}

export function ConversationTimeline({
  messages,
  streaming = false,
  sessionId,
  loading = false,
  error = null,
  onRetry,
  emptyTitle = DEFAULT_EMPTY_TITLE,
  emptyDescription = DEFAULT_EMPTY_DESCRIPTION,
  emptyMessage,
  suggestions = [...DEFAULT_SUGGESTIONS],
  onSuggestionSelect,
  maxVisibleToolCalls = DEFAULT_MAX_VISIBLE_TOOL_CALLS,
  className,
}: ConversationTimelineProps) {
  const [showAllToolCalls, setShowAllToolCalls] = useState(false);
  const [announcement, setAnnouncement] = useState('');

  const toolCallCount = useMemo(() => messages.filter(isHiddenToolCandidate).length, [messages]);
  const hiddenToolCallCount = showAllToolCalls ? 0 : Math.max(0, toolCallCount - Math.max(0, maxVisibleToolCalls));

  const visibleMessages = useMemo(() => {
    if (hiddenToolCallCount === 0) return messages;
    let seenTools = 0;
    return messages.filter((message) => {
      if (!isHiddenToolCandidate(message)) return true;
      const visible = seenTools >= hiddenToolCallCount;
      seenTools += 1;
      return visible;
    });
  }, [messages, hiddenToolCallCount]);

  const lastIndex = visibleMessages.length - 1;

  if (loading && messages.length === 0) {
    return (
      <div
        className={`flex min-h-full flex-1 items-center justify-center py-6 pr-6 pl-5 ${className ?? ''}`.trim()}
        data-conversation-loading-surface=""
      >
        <div className="flex items-center gap-2 text-body-ui leading-body-ui text-muted">
          <TimelineSpinner />
          <span data-testid="conversation-loading-row" className="max-w-[480px] truncate text-muted text-body-ui leading-body-ui">
            Resuming session
          </span>
        </div>
      </div>
    );
  }

  if (error && messages.length === 0) {
    return (
      <div
        className={`flex min-h-full flex-1 flex-col items-center justify-center gap-2 py-6 pr-6 pl-5 ${className ?? ''}`.trim()}
        data-conversation-empty-state=""
        role="alert"
      >
        <p className="max-w-[480px] text-center text-body-ui leading-body-ui text-danger">{error}</p>
        {onRetry ? <RetryButton onRetry={onRetry} /> : null}
      </div>
    );
  }

  if (!loading && messages.length === 0) {
    return (
      <div className={`flex min-h-full flex-1 flex-col items-center justify-center ${className ?? ''}`.trim()}>
        <EmptyState
          title={emptyTitle}
          description={emptyDescription}
          message={emptyMessage}
          suggestions={suggestions}
          onSuggestionSelect={onSuggestionSelect}
        />
        {error ? (
          <div role="alert" className="flex flex-col items-center gap-2 pb-4">
            <p className="max-w-[480px] text-center text-body-ui leading-body-ui text-danger">{error}</p>
            {onRetry ? <RetryButton onRetry={onRetry} /> : null}
          </div>
        ) : null}
      </div>
    );
  }

  const showEarlierToolCalls = () => {
    setAnnouncement(`Showing ${hiddenToolCallCount} earlier tool calls`);
    setShowAllToolCalls(true);
  };

  const lastMessageIsError = lastIndex >= 0 && isErrorMessage(visibleMessages[lastIndex]);

  return (
    <div
      className={`w-full pt-3 pb-6 ${className ?? ''}`.trim()}
      data-selection-boundary="conversation-transcript"
      data-transcript-session-id={sessionId}
    >
      <div className="pr-6 pb-4 pl-5" data-conversation-row-layout="">
        <div className="flex min-w-0 flex-col gap-2">
          {hiddenToolCallCount > 0 ? (
            <button
              type="button"
              data-testid="tool-call-list-show-earlier"
              onClick={showEarlierToolCalls}
              className="group mb-2 flex w-full cursor-pointer items-center gap-2 rounded-small text-left text-body-ui leading-body-ui text-muted transition-colors hover:text-default focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-focus-default"
            >
              <ChevronRightIcon size={12} className="shrink-0" />
              <span>Show {hiddenToolCallCount} earlier tool calls</span>
            </button>
          ) : null}
          <div className="sr-only" aria-live="polite">
            {announcement}
          </div>
          {visibleMessages.map((message, index) => {
            const isLast = index === lastIndex;
            if (message.role === 'tool' || message.kind === 'tool_call' || message.kind === 'tool_result') {
              return (
                <ToolCallRow
                  key={message.id}
                  id={message.toolCallId ?? message.id}
                  toolName={message.toolName}
                  content={message.content}
                  arguments={message.arguments}
                  result={message.result}
                  success={message.success}
                  status={message.status}
                  createdAt={message.createdAt}
                />
              );
            }
            if (isThoughtMessage(message)) {
              return (
                <ThoughtRow
                  key={message.id}
                  content={message.content}
                  isActive={message.status === 'streaming' || (streaming && isLast)}
                  startedAt={message.startedAt ?? message.createdAt}
                  completedAt={message.completedAt}
                  durationMs={message.durationMs}
                  thoughtMs={message.thoughtMs}
                  createdAt={message.createdAt}
                />
              );
            }
            if (message.role === 'system' || message.kind === 'model_change' || message.kind === 'error') {
              return <ModelChangeRow key={message.id} text={message.content} createdAt={message.createdAt} />;
            }
            return (
              <MessageBubble
                key={message.id}
                role={message.role}
                content={message.content}
                messageId={message.id}
                createdAt={message.createdAt}
                streaming={streaming && isLast && message.role === 'assistant'}
                status={message.status}
              />
            );
          })}
          {error && messages.length > 0 ? (
            <div
              role="alert"
              data-testid="conversation-error-banner"
              className="flex flex-wrap items-center gap-2 rounded-medium border border-muted bg-default px-3 py-2 text-body-ui leading-body-ui text-danger"
            >
              <span className="min-w-0 flex-1">{error}</span>
              {onRetry ? <RetryButton onRetry={onRetry} /> : null}
            </div>
          ) : lastMessageIsError && onRetry ? (
            <div className="flex justify-start">
              <RetryButton onRetry={onRetry} />
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}

export default ConversationTimeline;
