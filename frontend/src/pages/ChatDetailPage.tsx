import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useParams } from 'react-router-dom';
import { onServerEvent, wsInvoke } from '@/protocol/client';
import { ConversationTimeline } from '@/features/conversation';
import {
  applySessionEvent,
  loadSessionDetail,
  type ConversationMessage,
  type ConversationSessionEvent,
  type ConversationSessionSummary,
} from '@/features/conversation';
import { ArrowDownIcon } from '@/features/conversation/icons';
import {
  MessageComposer,
  MODE_LABELS,
  type ComposerAttachment,
  type ComposerMode,
  type ComposerModelOption,
} from '@/features/composer';
import { DEFAULT_SMALL_BUTTON_CLASS, GHOST_ICON_BUTTON_CLASS } from '@/shell/classes';
import { PlayIcon, SidebarPanelIcon } from '@/shell/icons';
import { uiStore, useUiStore } from '@/stores/uiStore';

const STEER_PLACEHOLDER = 'Steer this session…';

function errorMessageOf(error: unknown): string {
  if (error instanceof Error && error.message.trim().length > 0) return error.message;
  return "Couldn't load earlier messages.";
}

export default function ChatDetailPage() {
  const { chatId } = useParams<{ chatId: string }>();
  const sessionId = chatId ?? '';
  const [session, setSession] = useState<ConversationSessionSummary | null>(null);
  const [messages, setMessages] = useState<ConversationMessage[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [streaming, setStreaming] = useState(false);
  const [showScrollToBottom, setShowScrollToBottom] = useState(false);
  const [mode, setMode] = useState<ComposerMode>('interactive');
  const [composerError, setComposerError] = useState<string | null>(null);

  const messagesRef = useRef<ConversationMessage[]>([]);
  const sessionIdRef = useRef(sessionId);
  const scrollRef = useRef<HTMLDivElement>(null);
  const atBottomRef = useRef(true);
  const rightPanelOpen = useUiStore((state) => state.rightPanel.isOpen);
  sessionIdRef.current = sessionId;

  const scrollToBottom = useCallback((behavior: ScrollBehavior = 'auto') => {
    const el = scrollRef.current;
    if (!el) return;
    el.scrollTo({ top: el.scrollHeight, behavior });
    atBottomRef.current = true;
    setShowScrollToBottom(false);
  }, []);

  const reload = useCallback(
    async (signal?: AbortSignal, showLoading = true) => {
      if (!sessionId) {
        setLoading(false);
        setMessages([]);
        setSession(null);
        return;
      }
      if (showLoading) {
        setLoading(true);
        setError(null);
      }
      try {
        const detail = await loadSessionDetail(sessionId, signal ? { signal } : {});
        if (signal?.aborted || sessionIdRef.current !== sessionId) return;
        if (detail.session) setSession(detail.session);
        if (detail.messagesAvailable || showLoading) {
          messagesRef.current = detail.messages;
          setMessages(detail.messages);
        }
        const status = detail.session?.status;
        if (status === 'working' || status === 'running' || status === 'loading') setStreaming(true);
        else if (showLoading) setStreaming(false);
        if (showLoading) {
          setError(null);
          requestAnimationFrame(() => scrollToBottom('auto'));
        }
      } catch (err) {
        if (signal?.aborted) return;
        if (showLoading) setError(errorMessageOf(err));
      } finally {
        if (!signal?.aborted && showLoading) setLoading(false);
      }
    },
    [sessionId, scrollToBottom],
  );

  useEffect(() => {
    if (!sessionId) {
      setLoading(false);
      setMessages([]);
      setSession(null);
      return;
    }
    const controller = new AbortController();
    atBottomRef.current = true;
    setShowScrollToBottom(false);
    setStreaming(false);
    setComposerError(null);
    void reload(controller.signal, true);
    return () => controller.abort();
  }, [sessionId, reload]);

  useEffect(() => {
    if (!sessionId) return;
    return onServerEvent((frame) => {
      if (!frame || frame.type !== 'session_event') return;
      if (frame.session_id !== sessionId) return;
      const inner = frame.event;
      if (!inner || typeof inner !== 'object') return;
      const event = inner as ConversationSessionEvent;
      if (typeof event.type !== 'string') return;
      const applied = applySessionEvent(
        messagesRef.current,
        sessionId,
        event,
        typeof frame.event_id === 'string' ? frame.event_id : undefined,
      );
      messagesRef.current = applied.messages;
      setMessages(applied.messages);
      if (applied.streaming !== undefined) setStreaming(applied.streaming);
      if (event.type === 'session.idle' || event.type === 'assistant.turn_end' || event.type === 'session.error') {
        window.setTimeout(() => {
          if (sessionIdRef.current === sessionId) void reload(undefined, false);
        }, 120);
      }
    });
  }, [sessionId, reload]);

  useEffect(() => {
    if (!atBottomRef.current) return;
    const el = scrollRef.current;
    if (!el) return;
    el.scrollTop = el.scrollHeight;
  }, [messages]);

  const handleScroll = useCallback(() => {
    const el = scrollRef.current;
    if (!el) return;
    const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    const atBottom = distanceFromBottom < 48;
    atBottomRef.current = atBottom;
    setShowScrollToBottom(!atBottom);
  }, []);

  const handleSend = useCallback(
    async (text: string, attachments?: ComposerAttachment[]) => {
      if (!sessionId) return;
      setComposerError(null);
      try {
        await wsInvoke(
          'send_message',
          {
            session_id: sessionId,
            content: text,
            text,
            mode,
            attachments: attachments ?? [],
          },
          { timeoutMs: 15000 },
        );
        setStreaming(true);
      } catch (err) {
        setComposerError(errorMessageOf(err));
      }
    },
    [sessionId, mode],
  );

  const handleStop = useCallback(() => {
    if (!sessionId) return;
    void wsInvoke('abort_session', { session_id: sessionId }, { timeoutMs: 10000 })
      .catch(() => {})
      .finally(() => setStreaming(false));
  }, [sessionId]);

  const handleContinue = useCallback(() => {
    const el = scrollRef.current;
    if (el) el.focus();
    scrollToBottom('smooth');
  }, [scrollToBottom]);

  const modelName = useMemo(() => {
    if (session?.model) return session.model;
    for (let index = messages.length - 1; index >= 0; index -= 1) {
      const modelId = messages[index].modelId;
      if (modelId) return modelId;
    }
    return 'Auto';
  }, [session?.model, messages]);

  const composerModels = useMemo<ComposerModelOption[] | undefined>(
    () => (session?.model ? [{ id: session.model, label: session.model, isDefault: true }] : undefined),
    [session?.model],
  );

  const title = session?.title?.trim() || chatId || '';
  const showBackground = streaming || session?.status === 'working' || session?.status === 'running';

  return (
    <div className="relative flex h-full min-h-0 flex-col" data-conversation-session-id={sessionId}>
      <header
        className="flex h-11 shrink-0 items-center"
        aria-label="Utility"
        data-testid="conversation-header"
        data-layout="full-height-right-panel"
      >
        <div className="flex min-w-0 flex-1 items-center gap-2 pr-2 pl-4">
          <h1 className="min-w-0 truncate text-body-medium font-medium text-default">{title}</h1>
        </div>
        <div className="flex shrink-0 items-center gap-1 pr-2" data-testid="conversation-header-actions">
          <button
            type="button"
            tabIndex={0}
            data-variant="default"
            data-size="small"
            aria-label="Run"
            aria-haspopup="dialog"
            aria-expanded={false}
            className={DEFAULT_SMALL_BUTTON_CLASS}
            onClick={handleContinue}
          >
            <span
              data-component="content"
              className="grid grid-flow-col items-center justify-center gap-1.5 w-full auto-cols-max"
            >
              <span
                className="flex items-center justify-center text-current"
                aria-hidden="true"
                data-component="leadingVisual"
              >
                <PlayIcon size={16} />
              </span>
            </span>
          </button>
          <button
            type="button"
            tabIndex={0}
            aria-label="Toggle panel"
            aria-pressed={rightPanelOpen}
            data-testid="conversation-panel-toggle"
            className={GHOST_ICON_BUTTON_CLASS}
            onClick={() => uiStore.getState().toggleRightPanel()}
          >
            <SidebarPanelIcon size={16} />
          </button>
        </div>
      </header>
      <div
        ref={scrollRef}
        onScroll={handleScroll}
        tabIndex={-1}
        className="peer relative min-h-0 flex-1 overflow-y-auto focus-visible:outline-none"
        data-testid="conversation-body"
        data-viewport-at-bottom={showScrollToBottom ? 'false' : 'true'}
      >
        <ConversationTimeline
          messages={messages}
          streaming={streaming}
          sessionId={sessionId}
          loading={loading}
          error={error}
          onRetry={() => void reload(undefined, true)}
        />
        <div aria-hidden="true" data-testid="conversation-bottom-spacer" style={{ height: 184 }} />
      </div>
      {showScrollToBottom ? (
        <button
          type="button"
          aria-label="Scroll to bottom"
          title="Scroll to bottom"
          onClick={() => scrollToBottom('smooth')}
          style={{ right: 24, bottom: 196 }}
          className="absolute z-30 flex size-8 items-center justify-center rounded-full border border-muted bg-default text-muted shadow-small hover:text-default focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-focus-default"
        >
          <ArrowDownIcon size={16} />
        </button>
      ) : null}
      <div className="pointer-events-none absolute inset-x-0 bottom-0 z-20">
        <div data-testid="conversation-composer-area" className="pointer-events-none">
          <div className="conversation-status-area pointer-events-auto mx-auto w-full max-w-[800px] pr-6 pb-2 pl-5">
            {showBackground ? (
              <div className="mb-2 flex justify-start">
                <button
                  type="button"
                  className="inline-flex items-center gap-1 rounded-full border border-default bg-default px-2 py-1 text-body-small text-default"
                >
                  <span>Background</span>
                  <span className="text-muted tabular-nums">1</span>
                </button>
              </div>
            ) : null}
            <MessageComposer
              surface="chat"
              placeholder={STEER_PLACEHOLDER}
              showFooter={false}
              mode={mode}
              onModeChange={setMode}
              models={composerModels}
              busy={streaming}
              onStop={handleStop}
              onSend={(text, attachments) => void handleSend(text, attachments)}
              className="pointer-events-auto"
            />
            <div className="mt-1 flex items-center justify-end gap-3 text-caption text-muted">
              <span className="min-w-0 truncate">
                {sessionId}/{modelName}
              </span>
              <span className="shrink-0">{MODE_LABELS[mode]}</span>
              <span
                className={`size-2.5 shrink-0 rounded-full border ${
                  streaming ? 'border-success-emphasis' : 'border-muted'
                }`}
                aria-hidden="true"
              />
            </div>
            {composerError ? (
              <p role="alert" className="mt-1 text-caption text-danger">
                {composerError}
              </p>
            ) : null}
          </div>
        </div>
      </div>
    </div>
  );
}
