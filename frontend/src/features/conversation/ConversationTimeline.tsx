import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { ChevronRightIcon, CopilotMarkIcon } from './icons';
import { MessageBubble } from './MessageBubble';
import { ModelChangeRow } from './ModelChangeRow';
import { ThoughtRow } from './ThoughtRow';
import { ToolCallRow } from './ToolCallRow';
import type { ConversationMessage } from './types';

const DEFAULT_MAX_VISIBLE_TOOL_CALLS = 50;
const HINT_ROTATION_MS = 6000;

const HINT_CODE_CLASS = 'rounded-small bg-muted px-1 py-0.5';

export const DEFAULT_EMPTY_HINTS: readonly ReactNode[] = [
  'This session is your scratch pad. Try things here.',
  'Sessions are a good place to think out loud.',
  <>
    Type <code className={HINT_CODE_CLASS}>/</code> to explore session commands.
  </>,
  <>
    Pick a repository in the composer to reference its files with <code className={HINT_CODE_CLASS}>@</code>.
  </>,
  'Drop a document into a session to get a summary or analysis.',
  'Need to write something? Describe it and iterate from there.',
  'Paste your bullet points and turn them into something polished.',
  'Paste some code to get help debugging, refactoring, or adding tests.',
  'Paste JSON and get types, a schema, or sample data back.',
  'Feeling stuck? Describe the problem and work through it together.',
];

export interface ConversationTimelineProps {
  messages: ConversationMessage[];
  streaming?: boolean;
  sessionId?: string;
  loading?: boolean;
  error?: string | null;
  onRetry?: () => void;
  emptyMessage?: string;
  hints?: readonly ReactNode[];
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

function EmptyState({ message, hints }: { message?: string; hints: readonly ReactNode[] }) {
  const [hintIndex, setHintIndex] = useState(0);
  const hintCount = hints.length;

  useEffect(() => {
    if (message || hintCount <= 1) return;
    const timer = window.setInterval(() => {
      setHintIndex((index) => (index + 1) % hintCount);
    }, HINT_ROTATION_MS);
    return () => window.clearInterval(timer);
  }, [message, hintCount]);

  const activeHint = hintCount > 0 ? hints[hintIndex % hintCount] : null;

  return (
    <div
      className="flex min-h-full flex-1 items-center justify-center py-6 pr-6 pl-5"
      data-conversation-empty-state=""
      data-testid="conversation-empty-state"
    >
      <div className="flex flex-col items-center">
        <div className="opacity-0 animate-onboarding-word-reveal">
          <CopilotMarkIcon size={48} className="text-muted opacity-15" />
        </div>
        <div className="absolute mt-16 max-w-xl px-4">
          <p
            data-testid="session-hint-text"
            className="prose text-body-ui text-muted text-center opacity-0 animate-onboarding-word-reveal [&_code]:rounded-small [&_code]:bg-muted [&_code]:px-1 [&_code]:py-0.5"
            style={{ animationDelay: '80ms' }}
          >
            {message ?? activeHint}
          </p>
        </div>
      </div>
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
  emptyMessage,
  hints = DEFAULT_EMPTY_HINTS,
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
      <div className={`w-full pt-[10px] pb-6 ${className ?? ''}`.trim()}>
        <EmptyState message={emptyMessage} hints={hints} />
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
      className={`w-full pt-[10px] pb-6 ${className ?? ''}`.trim()}
      data-selection-boundary="conversation-transcript"
      data-transcript-session-id={sessionId}
    >
      <div className="pr-6 pb-4 pl-5" data-conversation-row-layout="">
        <div
          className="flex min-w-0 flex-col gap-2"
          data-conversation-recent-activity=""
          data-testid="conversation-recent-activity"
          data-streaming-recent={streaming ? '' : undefined}
        >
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
                  announcementId={sessionId ? `${sessionId}::${message.id}` : message.id}
                />
              );
            }
            if (message.role === 'system' || message.kind === 'model_change' || message.kind === 'error') {
              return (
                <ModelChangeRow
                  key={message.id}
                  text={message.content}
                  kind={message.kind === 'model_change' ? 'model_change' : message.kind === 'error' ? 'error' : 'system'}
                  createdAt={message.createdAt}
                />
              );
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
