import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import { ConversationStatusBar, ConversationTimeline } from '@/features/conversation';
import type { ConversationMessage } from '@/features/conversation';
import { ConversationEmptyState } from '@/features/conversation/ConversationEmptyState';
import { ArrowDownIcon } from '@/features/conversation/icons';
import { useConversationScroll } from '@/features/conversation/useConversationScroll';
import { formatSessionTitle } from '@/features/chats/sessionPresentation';
import {
  MessageComposer,
  type ComposerAttachment,
  type ComposerMode,
  type ComposerModelOption,
} from '@/features/composer';
import { DEFAULT_SMALL_BUTTON_CLASS, GHOST_ICON_BUTTON_CLASS } from '@/shell/classes';
import { PlayIcon } from '@/shell/icons';
import { RightPanel, RightPanelToggle } from '@/features/rightPanel';
import { sessionActions, sessionStore, useSessionStore } from '@/stores/sessionStore';
import { EditMessageDialog } from '@/features/conversation/EditMessageDialog';
import { SwarmWorkbench, type SwarmWorkbenchTab } from '@/features/swarm/SwarmWorkbench';
import { swarmActions, swarmStore } from '@/stores/swarmStore';
import { OPEN_SWARM_AGENT_EVENT } from '@/features/conversation';

const STEER_PLACEHOLDER = 'Steer this session…';
const MODEL_SETTINGS_TAB = 'model-providers';
const SETTINGS_TAB_STORAGE_KEY = 'copilot:settings:active-tab';
const EMPTY_MESSAGES: ConversationMessage[] = [];
const sentInitialPrompts = new Set<string>();
const COMPOSER_BOTTOM_GAP = 64;
const COMPOSER_BUTTON_GAP = 16;

function mapAttachments(attachments: ComposerAttachment[] | undefined): unknown[] | undefined {
  if (!attachments || attachments.length === 0) return undefined;
  return attachments.map((attachment) => ({
    type: attachment.kind,
    name: attachment.name,
    path: attachment.path,
    mime_type: attachment.mimeType,
    data_url: attachment.dataUrl,
    size: attachment.size,
  }));
}

// S13's session context menu dispatches this window event; the constant is repeated here until that branch exports it.
const SWARM_OPEN_EVENT = 'copilot:swarm-open';

interface OpenSwarmDetail {
  swarmId?: string;
  agentId?: string;
  sessionId?: string;
}

function readOpenSwarmDetail(event: Event): OpenSwarmDetail | null {
  const detail = (event as CustomEvent<unknown>).detail;
  if (!detail || typeof detail !== 'object') return null;
  const record = detail as Record<string, unknown>;
  const pick = (key: string) => (typeof record[key] === 'string' && (record[key] as string).length > 0 ? (record[key] as string) : undefined);
  return { swarmId: pick('swarmId'), agentId: pick('agentId'), sessionId: pick('sessionId') };
}

function resolveSwarmIdForAgent(agentId: string | undefined, sessionId: string | undefined): string | null {
  const state = swarmStore.getState();
  if (agentId) {
    const direct = state.agents[agentId]?.swarmId;
    if (direct) return direct;
    if (state.activeAgentId === agentId && state.activeSwarmId) return state.activeSwarmId;
  }
  if (sessionId) {
    const bySession = Object.values(state.agents).find((agent) => agent.sessionId === sessionId);
    if (bySession?.swarmId) return bySession.swarmId;
  }
  return state.activeSwarmId;
}

function readSessionSwarmId(session: unknown): string | null {
  if (!session || typeof session !== 'object') return null;
  const value = (session as { swarmId?: unknown }).swarmId;
  return typeof value === 'string' && value.length > 0 ? value : null;
}

function isProviderSetupError(message: string | null): boolean {
  if (!message) return false;
  return /model provider|api key|no model/i.test(message);
}

function openModelProviderSettings(navigate: (path: string) => void): void {
  try {
    localStorage.setItem(SETTINGS_TAB_STORAGE_KEY, MODEL_SETTINGS_TAB);
  } catch {
    // Storage can be unavailable in private browsing contexts.
  }
  navigate('/settings');
  window.setTimeout(() => {
    window.dispatchEvent(new CustomEvent('copilot:open-settings-tab', { detail: MODEL_SETTINGS_TAB }));
  }, 120);
}

function ModelProviderNotice({ onOpenSettings }: { onOpenSettings: () => void }) {
  return (
    <div
      role="status"
      data-testid="chat-no-provider-notice"
      className="mb-2 flex flex-wrap items-center justify-between gap-2 rounded-large border border-muted bg-default px-3 py-2 text-body-ui leading-body-ui text-default"
    >
      <span className="min-w-0">
        No model provider configured. Add an API key in Settings → Model providers.
      </span>
      <button
        type="button"
        data-testid="chat-open-model-settings"
        onClick={onOpenSettings}
        className="shrink-0 rounded-medium border border-muted bg-default px-2.5 py-1 text-body-small text-default hover:bg-control-transparent-hover focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-focus-default"
      >
        Open Settings → Model providers
      </button>
    </div>
  );
}

export default function ChatDetailPage() {
  const { chatId } = useParams<{ chatId: string }>();
  const sessionId = chatId ?? '';
  const location = useLocation();
  const navigate = useNavigate();

  const session = useSessionStore((state) => state.sessions.get(sessionId));
  const messages = useSessionStore((state) => state.messagesBySession.get(sessionId) ?? EMPTY_MESSAGES);
  const running = useSessionStore((state) => state.runningSessions[sessionId] === true);
  const messagesLoaded = useSessionStore((state) => state.messagesLoaded[sessionId] === true);
  const messagesLoading = useSessionStore((state) => state.messagesLoading[sessionId] === true);
  const messagesError = useSessionStore((state) => state.messagesError[sessionId] ?? null);
  const sendError = useSessionStore((state) => state.sendErrors[sessionId] ?? null);
  const models = useSessionStore((state) => state.models);
  const activeModelId = useSessionStore((state) => state.activeModelId);
  const modelsLoaded = useSessionStore((state) => state.modelsLoaded);
  const activeWorkspaceId = useSessionStore((state) => state.activeWorkspaceId);

  const [mode, setMode] = useState<ComposerMode>('interactive');
  const [sessionMissing, setSessionMissing] = useState(false);
  const [composerHeight, setComposerHeight] = useState(0);
  const [headerActionsWidth, setHeaderActionsWidth] = useState(0);
  const [pendingEdit, setPendingEdit] = useState<{ messageId: string; text: string } | null>(null);
  const [editSubmitting, setEditSubmitting] = useState(false);
  const [revertWarnings, setRevertWarnings] = useState<string[]>([]);
  const [swarmNotice, setSwarmNotice] = useState<string | null>(null);
  const [swarmOpen, setSwarmOpen] = useState(false);
  const [swarmIdOverride, setSwarmIdOverride] = useState<string | null>(null);
  const [activeSwarmChatAgentId, setActiveSwarmChatAgentId] = useState<string | null>(null);
  const [swarmTab, setSwarmTab] = useState<SwarmWorkbenchTab>('chat');
  const [swarmFocusRequest, setSwarmFocusRequest] = useState(0);

  const transcriptRef = useRef<HTMLDivElement>(null);
  const composerAreaRef = useRef<HTMLDivElement>(null);
  const headerActionsRef = useRef<HTMLDivElement>(null);
  const initialPromptRef = useRef<string | null>(null);
  const savedScrollTopRef = useRef<number | null>(null);
  const previousSwarmAgentRef = useRef<string | null>(null);
  const scrollAgentSessionRef = useRef(sessionId);
  const previousSwarmTabRef = useRef<SwarmWorkbenchTab>('chat');

  const { scrollRef, atBottomRef, showScrollToBottom, scrollToBottom, handleScroll, handleWheel, autoFollow } =
    useConversationScroll({ sessionId, contentRef: transcriptRef });

  const derivedModelId = useMemo(() => {
    if (session?.modelId && models.some((model) => model.id === session.modelId)) return session.modelId;
    if (activeModelId && models.some((model) => model.id === activeModelId)) return activeModelId;
    return models[0]?.id;
  }, [session?.modelId, models, activeModelId]);

  const [selectedModelId, setSelectedModelId] = useState<string | undefined>(derivedModelId);
  const reasoningEffort = session?.reasoningEffort;
  const contextWindow = session?.contextWindow ?? null;

  useEffect(() => {
    setSelectedModelId((current) => {
      if (current && models.some((model) => model.id === current)) return current;
      return derivedModelId;
    });
  }, [derivedModelId, models]);

  const composerModels = useMemo<ComposerModelOption[] | undefined>(() => {
    if (models.length === 0) return undefined;
    return models.map((model) => ({
      id: model.id,
      label: model.name,
      description: model.provider ? `${model.provider} — ${model.description}` : model.description,
      isDefault: model.id === selectedModelId,
    }));
  }, [models, selectedModelId]);

  useEffect(() => {
    if (!sessionId) return;
    let cancelled = false;
    setSessionMissing(false);
    sessionActions.setActiveSession(sessionId);
    void sessionActions.loadSession(sessionId).then((result) => {
      if (!cancelled) setSessionMissing(result === null);
    });
    void sessionActions.loadSessionMessages(sessionId);
    void sessionActions.loadModels();
    return () => {
      cancelled = true;
    };
  }, [sessionId]);

  const locationState = location.state as { initialPrompt?: string; attachments?: ComposerAttachment[] } | null;
  const initialPrompt =
    locationState && typeof locationState.initialPrompt === 'string' ? locationState.initialPrompt.trim() : '';

  useEffect(() => {
    if (!sessionId || !messagesLoaded || !initialPrompt) return;
    const key = `${sessionId}:${initialPrompt}`;
    if (initialPromptRef.current === key || sentInitialPrompts.has(key)) return;
    initialPromptRef.current = key;
    sentInitialPrompts.add(key);
    const alreadySent = running || messages.some((message) => message.role === 'user' && message.content.trim() === initialPrompt);
    navigate(location.pathname, { replace: true, state: null });
    if (alreadySent) return;
    void sessionActions.sendMessage(sessionId, initialPrompt, {
      modelId: selectedModelId,
      mode,
      attachments: mapAttachments(locationState?.attachments),
      reasoningEffort,
      contextWindow,
    });
  }, [
    sessionId,
    messagesLoaded,
    initialPrompt,
    running,
    messages,
    location.pathname,
    locationState,
    navigate,
    selectedModelId,
    mode,
    reasoningEffort,
    contextWindow,
  ]);

  useEffect(() => {
    autoFollow();
  }, [messages, composerHeight, autoFollow]);

  const handleSend = useCallback(
    async (text: string, attachments?: ComposerAttachment[]) => {
      if (!sessionId) return;
      await sessionActions.sendMessage(sessionId, text, {
        modelId: selectedModelId,
        mode,
        attachments: mapAttachments(attachments),
        reasoningEffort,
        contextWindow,
      });
      requestAnimationFrame(() => scrollToBottom('auto'));
    },
    [sessionId, selectedModelId, mode, reasoningEffort, contextWindow, scrollToBottom],
  );

  const handleSelectEffort = useCallback(
    (effort: string | null) => {
      if (!sessionId) return;
      void sessionActions.setSessionPreferences(sessionId, { reasoningEffort: effort }).catch(() => {});
    },
    [sessionId],
  );

  const handleSelectContextWindow = useCallback(
    (windowSize: number | null) => {
      if (!sessionId) return;
      void sessionActions.setSessionPreferences(sessionId, { contextWindow: windowSize }).catch(() => {});
    },
    [sessionId],
  );

  const handleStop = useCallback(() => {
    if (!sessionId) return;
    void sessionActions.abortRun(sessionId).catch(() => {});
  }, [sessionId]);

  const handleRetry = useCallback(() => {
    if (!sessionId) return;
    void sessionActions.retryLastMessage(sessionId);
  }, [sessionId]);

  const handleRequestEditMessage = useCallback((messageId: string, nextText: string) => {
    setRevertWarnings([]);
    setPendingEdit({ messageId, text: nextText });
  }, []);

  const commitEditMessage = useCallback(
    async (revertCode: boolean) => {
      if (!sessionId || !pendingEdit || editSubmitting) return;
      const { messageId, text } = pendingEdit;
      setEditSubmitting(true);
      try {
        const result = await sessionActions.editMessage(sessionId, messageId, text, {
          revertCode,
          modelId: selectedModelId,
        });
        setRevertWarnings(result.warnings ?? []);
        setPendingEdit(null);
        if (result.ok) requestAnimationFrame(() => scrollToBottom('auto'));
      } finally {
        setEditSubmitting(false);
      }
    },
    [sessionId, pendingEdit, editSubmitting, selectedModelId, scrollToBottom],
  );

  const handleRetryLoad = useCallback(() => {
    if (!sessionId) return;
    void sessionActions.loadSession(sessionId).then((result) => setSessionMissing(result === null));
    void sessionActions.loadSessionMessages(sessionId, true);
  }, [sessionId]);

  const handleContinue = useCallback(() => {
    scrollToBottom('smooth');
  }, [scrollToBottom]);

  const handleOpenModelSettings = useCallback(() => {
    openModelProviderSettings((path) => navigate(path));
  }, [navigate]);

  const sessionSwarmId = readSessionSwarmId(session);
  const activeSwarmId = swarmIdOverride ?? sessionSwarmId;
  const showSwarmWorkbench = swarmOpen && Boolean(activeSwarmId);

  const handleSelectSwarmAgent = useCallback(
    (agentId: string | null) => {
      setSwarmFocusRequest((count) => count + 1);
      if (!agentId) {
        setActiveSwarmChatAgentId(null);
        return;
      }
      const state = swarmStore.getState();
      const agent = state.agents[agentId];
      const targetSwarmId = agent?.swarmId ?? activeSwarmId;
      if (targetSwarmId) setSwarmIdOverride(targetSwarmId);
      if (targetSwarmId) swarmActions.selectAgent(targetSwarmId, agentId);
      setActiveSwarmChatAgentId(agent && !agent.parentAgentId ? null : agentId);
    },
    [activeSwarmId],
  );

  useEffect(() => {
    setSwarmNotice(null);
    setSwarmIdOverride(null);
    setSwarmOpen(false);
    setActiveSwarmChatAgentId(null);
    setSwarmTab('chat');
    savedScrollTopRef.current = null;
    previousSwarmAgentRef.current = null;
    previousSwarmTabRef.current = 'chat';
  }, [sessionId]);

  useEffect(() => {
    if (scrollAgentSessionRef.current !== sessionId) {
      scrollAgentSessionRef.current = sessionId;
      previousSwarmAgentRef.current = null;
      savedScrollTopRef.current = null;
      return;
    }
    const previous = previousSwarmAgentRef.current;
    previousSwarmAgentRef.current = activeSwarmChatAgentId;
    if (previous === activeSwarmChatAgentId) return;
    if (activeSwarmChatAgentId) {
      if (previous === null && scrollRef.current) savedScrollTopRef.current = scrollRef.current.scrollTop;
      return;
    }
    const savedTop = savedScrollTopRef.current;
    savedScrollTopRef.current = null;
    const frame = requestAnimationFrame(() => {
      const element = scrollRef.current;
      if (element && savedTop !== null) element.scrollTop = savedTop;
      composerAreaRef.current?.querySelector('textarea')?.focus();
    });
    return () => cancelAnimationFrame(frame);
  }, [sessionId, activeSwarmChatAgentId, scrollRef]);

  useEffect(() => {
    const previous = previousSwarmTabRef.current;
    previousSwarmTabRef.current = swarmTab;
    if (previous === swarmTab) return;
    if (previous === 'chat') {
      savedScrollTopRef.current = scrollRef.current?.scrollTop ?? null;
      return;
    }
    const savedTop = savedScrollTopRef.current;
    savedScrollTopRef.current = null;
    const frame = requestAnimationFrame(() => {
      const element = scrollRef.current;
      if (element && savedTop !== null) element.scrollTop = savedTop;
    });
    return () => cancelAnimationFrame(frame);
  }, [swarmTab, scrollRef]);

  useEffect(() => {
    if (swarmFocusRequest === 0 || !showSwarmWorkbench) return;
    const frame = requestAnimationFrame(() => {
      const root = document.querySelector<HTMLElement>('[data-testid="swarm-workbench"]');
      if (!root) return;
      const target = activeSwarmChatAgentId
        ? root.querySelector<HTMLElement>('[data-testid="swarm-agent-chat"] textarea, [data-testid="swarm-agent-input"]')
        : root.querySelector<HTMLElement>('[data-testid="conversation-composer-area"] textarea');
      if (target) target.focus();
    });
    return () => cancelAnimationFrame(frame);
  }, [swarmFocusRequest, showSwarmWorkbench, activeSwarmChatAgentId]);

  useEffect(() => {
    if (!showSwarmWorkbench) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if ((event.key === 'ArrowLeft' || event.key === 'ArrowRight') && target?.closest('[data-testid="swarm-navbar"]')) {
        event.preventDefault();
        const next: SwarmWorkbenchTab = swarmTab === 'chat' ? 'graph' : 'chat';
        setSwarmTab(next);
        requestAnimationFrame(() => {
          document
            .querySelector<HTMLElement>(next === 'graph' ? '[data-testid="swarm-nav-graph"]' : '[data-testid="swarm-nav-chat"]')
            ?.focus();
        });
        return;
      }
      if (event.key !== 'Escape' || event.defaultPrevented || pendingEdit) return;
      const tag = target?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target?.isContentEditable) return;
      if (activeSwarmChatAgentId) {
        event.preventDefault();
        handleSelectSwarmAgent(null);
        return;
      }
      if (swarmTab === 'graph') {
        event.preventDefault();
        setSwarmTab('chat');
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [showSwarmWorkbench, activeSwarmChatAgentId, swarmTab, pendingEdit, handleSelectSwarmAgent]);

  useEffect(() => {
    if (sessionSwarmId) {
      setSwarmOpen(true);
      return;
    }
    let cancelled = false;
    const openIfRoot = () => {
      if (cancelled) return;
      const current = swarmStore.getState();
      const owned = Object.values(current.swarms).find((entry) => entry.rootSessionId === sessionId);
      if (owned) {
        setSwarmIdOverride(owned.id);
        setSwarmOpen(true);
      }
    };
    openIfRoot();
    if (Object.keys(swarmStore.getState().swarms).length === 0) {
      void swarmActions.loadSwarms().then(openIfRoot, () => {});
    }
    return () => {
      cancelled = true;
    };
  }, [sessionId, sessionSwarmId]);

  useEffect(() => {
    const openAgent = (event: Event) => {
      const detail = readOpenSwarmDetail(event);
      if (!detail) return;
      const targetSwarmId = resolveSwarmIdForAgent(detail.agentId, detail.sessionId ?? sessionId);
      if (!targetSwarmId) return;
      if (detail.agentId) swarmActions.selectAgent(targetSwarmId, detail.agentId);
      setSwarmIdOverride(targetSwarmId);
      setSwarmOpen(true);
      setSwarmNotice(null);
      if (detail.agentId) {
        const agent = swarmStore.getState().agents[detail.agentId];
        setActiveSwarmChatAgentId(agent && !agent.parentAgentId ? null : detail.agentId);
      }
      void swarmActions.refreshSwarm(targetSwarmId).catch(() => {});
    };
    const swarmOpen = (event: Event) => {
      const detail = readOpenSwarmDetail(event);
      const targetSwarmId = detail?.swarmId ?? resolveSwarmIdForAgent(detail?.agentId, detail?.sessionId ?? sessionId);
      if (!targetSwarmId) return;
      if (detail?.agentId) swarmActions.selectAgent(targetSwarmId, detail.agentId);
      setSwarmIdOverride(targetSwarmId);
      setSwarmOpen(true);
      setSwarmNotice(null);
      if (detail?.agentId) {
        const agent = swarmStore.getState().agents[detail.agentId];
        setActiveSwarmChatAgentId(agent && !agent.parentAgentId ? null : detail.agentId);
      }
      void swarmActions.refreshSwarm(targetSwarmId).catch(() => {});
    };
    window.addEventListener(OPEN_SWARM_AGENT_EVENT, openAgent);
    window.addEventListener(SWARM_OPEN_EVENT, swarmOpen);
    return () => {
      window.removeEventListener(OPEN_SWARM_AGENT_EVENT, openAgent);
      window.removeEventListener(SWARM_OPEN_EVENT, swarmOpen);
    };
  }, [sessionId]);

  const handleSwarmCommand = useCallback(
    (parsed: { command: '/swarm' | '/swarm-stop' | null; prompt: string; name?: string; count?: number }): boolean => {
      if (!parsed.command) return false;
      if (parsed.command === '/swarm-stop') {
        if (typeof swarmActions.abortSwarm !== 'function') {
          setSwarmNotice('Swarm is not available in this build yet.');
          return false;
        }
        const targetSwarmId =
          swarmIdOverride ??
          readSessionSwarmId(sessionStore.getState().sessions.get(sessionId)) ??
          swarmStore.getState().activeSwarmId ??
          null;
        if (!targetSwarmId) {
          setSwarmNotice('No swarm is running for this session.');
          return true;
        }
        setSwarmOpen(true);
        void swarmActions
          .abortSwarm(targetSwarmId)
          .then(() => setSwarmNotice('Swarm stopped.'))
          .catch(() => setSwarmNotice('Could not stop the swarm.'));
        return true;
      }
      if (!parsed.prompt) {
        setSwarmNotice('Add a task after /swarm, for example: /swarm 2 Refactor the API layer');
        return false;
      }
      if (typeof swarmActions.startSwarm !== 'function') {
        setSwarmNotice('Swarm is not available in this build yet.');
        return false;
      }
      setSwarmOpen(true);
      setSwarmFocusRequest((count) => count + 1);
      setSwarmNotice('Swarm starting…');
      void swarmActions
        .startSwarm(sessionId, parsed.prompt, {
          ...(parsed.name ? { name: parsed.name } : {}),
          ...(parsed.count !== undefined ? { count: parsed.count } : {}),
        })
        .then((result) => {
          const started = result as { id?: unknown; swarm?: { id?: unknown } } | null;
          const startedId =
            started && typeof started.id === 'string'
              ? started.id
              : started && started.swarm && typeof started.swarm.id === 'string'
                ? started.swarm.id
                : null;
          if (startedId) setSwarmIdOverride(startedId);
          setSwarmNotice('Swarm started. Sub-agents will appear here as they spawn.');
        })
        .catch((error: unknown) => {
          const message = error instanceof Error ? error.message : '';
          setSwarmNotice(message ? `Could not start the swarm: ${message}` : 'Could not start the swarm.');
        });
      return true;
    },
    [sessionId, swarmIdOverride],
  );

  const title = formatSessionTitle(session?.title);
  const showNoModelNotice = modelsLoaded && models.length === 0;
  const statusBarStatus = session?.status ?? (running ? 'running' : 'idle');
  const sessionNotFound = !session && sessionMissing && messages.length === 0 && !messagesLoading;
  const showEmptyState = messages.length === 0 && !messagesLoading && !messagesError;

  useLayoutEffect(() => {
    const element = composerAreaRef.current;
    if (!element) return;
    const update = () => {
      const next = element.offsetHeight;
      setComposerHeight((previous) => (Math.abs(previous - next) < 0.5 ? previous : next));
    };
    update();
    if (typeof ResizeObserver === 'undefined') {
      window.addEventListener('resize', update);
      return () => window.removeEventListener('resize', update);
    }
    const observer = new ResizeObserver(update);
    observer.observe(element);
    return () => observer.disconnect();
  }, [sessionId, sessionNotFound]);

  useLayoutEffect(() => {
    const element = headerActionsRef.current;
    if (!element) return;
    const update = () => {
      const next = element.offsetWidth;
      setHeaderActionsWidth((previous) => (Math.abs(previous - next) < 0.5 ? previous : next));
    };
    update();
    if (typeof ResizeObserver === 'undefined') {
      window.addEventListener('resize', update);
      return () => window.removeEventListener('resize', update);
    }
    const observer = new ResizeObserver(update);
    observer.observe(element);
    return () => observer.disconnect();
  }, [sessionId, sessionNotFound]);

  if (!sessionId) {
    return (
      <div className="flex h-full min-h-0 flex-col items-center justify-center text-body-ui text-muted" data-testid="chat-detail-empty">
        Select a session to start chatting.
      </div>
    );
  }

  const conversationPane = (
    <div className="relative flex h-full min-h-0 min-w-0 flex-1 flex-col" data-window-header="split">
        <header
          className="flex h-11 shrink-0 items-center"
          aria-label="Utility"
          data-testid="conversation-header"
          data-layout="full-height-right-panel"
          style={headerActionsWidth > 0 ? { paddingRight: headerActionsWidth } : undefined}
        >
          <div className="min-w-0 flex-1" data-testid="chat-header-title">
            <div className="flex min-w-0 items-center gap-2 select-none">
              <span className="min-w-0 truncate text-body-medium text-default">
                <span className="font-medium">{title}</span>
              </span>
            </div>
          </div>
          <div
            ref={headerActionsRef}
            className="absolute top-0 right-0 z-40 flex h-11 items-center gap-1 pr-2"
            data-testid="conversation-header-actions"
            data-window-caption-anchor=""
          >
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
              <span data-component="content" className="grid grid-flow-col items-center justify-center gap-1.5 w-full auto-cols-max">
                <span className="flex items-center justify-center text-current" aria-hidden="true" data-component="leadingVisual">
                  <PlayIcon size={16} />
                </span>
              </span>
            </button>
            <RightPanelToggle tab="changes" testId="conversation-panel-toggle" className={GHOST_ICON_BUTTON_CLASS} />
          </div>
        </header>
        {sessionNotFound ? (
          <div className="flex min-h-0 flex-1 items-center justify-center px-6" data-testid="chat-session-not-found">
            <div role="alert" className="flex max-w-[480px] flex-col items-center gap-2 text-center">
              <h2 className="text-body-medium font-semibold text-default">Failed to restore session</h2>
              <p className="text-body-ui leading-body-ui text-muted">
                The previous conversation could not be loaded. Retry to load it again.
              </p>
              <button
                type="button"
                data-testid="chat-session-retry"
                onClick={handleRetryLoad}
                className="rounded-medium border border-muted bg-default px-3 py-1.5 text-body-ui leading-body-ui text-default hover:bg-control-transparent-hover focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-focus-default"
              >
                Retry
              </button>
            </div>
          </div>
        ) : (
          <>
            <div
              ref={scrollRef}
              onScroll={handleScroll}
              onWheel={handleWheel}
              tabIndex={-1}
              className="peer relative min-h-0 flex-1 overflow-y-auto bg-[var(--conversation-surface,var(--background-color-default))] focus-visible:outline-none"
              data-testid="conversation-body"
              data-viewport-at-bottom={showScrollToBottom ? 'false' : 'true'}
              style={{ overflowAnchor: 'none', scrollPaddingBottom: composerHeight + COMPOSER_BOTTOM_GAP }}
            >
              <div ref={transcriptRef}>
                {showEmptyState ? (
                  <div className="w-full pt-[10px] pb-6" data-conversation-empty-state="">
                    <div className="pr-6 pl-5" data-conversation-row-layout="">
                      <div className="flex min-w-0 flex-col pt-3 pb-2">
                        <ConversationEmptyState sessionId={sessionId} />
                      </div>
                    </div>
                  </div>
                ) : (
                  <ConversationTimeline
                    messages={messages}
                    streaming={running}
                    sessionId={sessionId}
                    loading={messagesLoading && messages.length === 0}
                    error={messagesError}
                    onRetry={handleRetryLoad}
                    onEditMessage={handleRequestEditMessage}
                  />
                )}
              </div>
              <div
                aria-hidden="true"
                data-testid="conversation-bottom-spacer"
                style={{ height: composerHeight + COMPOSER_BOTTOM_GAP }}
              />
            </div>
            {showScrollToBottom ? (
              <button
                type="button"
                aria-label="Scroll to bottom"
                title="Scroll to bottom"
                onClick={() => scrollToBottom('smooth')}
                style={{ bottom: composerHeight + COMPOSER_BUTTON_GAP }}
                className="absolute left-1/2 z-30 flex size-8 -translate-x-1/2 items-center justify-center rounded-full border border-muted bg-default text-muted shadow-small transition-[opacity,transform] duration-200 ease-out hover:text-default focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-focus-default"
              >
                <ArrowDownIcon size={16} />
              </button>
            ) : null}
            <div className="pointer-events-none absolute inset-x-0 bottom-0 z-20">
              <div data-testid="conversation-composer-area" className="pointer-events-none">
                <div
                  ref={composerAreaRef}
                  data-testid="conversation-composer-status-area"
                  className="conversation-status-area @container pointer-events-auto mx-auto w-full max-w-[800px] pr-[max(0px,calc(1.5rem-var(--conversation-composer-scrollbar-inset,var(--conversation-scrollbar-overlay-inset,0px))))] pb-2 pl-5"
                >
                  {showNoModelNotice ? <ModelProviderNotice onOpenSettings={handleOpenModelSettings} /> : null}
                  {swarmNotice ? (
                    <div
                      role="status"
                      data-testid="chat-swarm-notice"
                      className="mb-2 flex flex-wrap items-center justify-between gap-2 rounded-large border border-muted bg-default px-3 py-2 text-body-small text-muted"
                    >
                      <span className="min-w-0 break-words">{swarmNotice}</span>
                      <button
                        type="button"
                        data-testid="chat-swarm-notice-dismiss"
                        onClick={() => setSwarmNotice(null)}
                        className="shrink-0 rounded-medium border border-muted bg-default px-2.5 py-1 text-body-small text-default hover:bg-control-transparent-hover focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-focus-default"
                      >
                        Dismiss
                      </button>
                    </div>
                  ) : null}
                  {revertWarnings.length > 0 ? (
                    <div
                      role="status"
                      data-testid="edit-message-revert-warnings"
                      className="mb-2 flex flex-wrap items-center justify-between gap-2 rounded-large border border-muted bg-default px-3 py-2 text-body-small text-muted"
                    >
                      <span className="min-w-0 break-words">
                        Some files could not be reverted: {revertWarnings.join('; ')}
                      </span>
                      <button
                        type="button"
                        data-testid="edit-message-revert-warnings-dismiss"
                        onClick={() => setRevertWarnings([])}
                        className="shrink-0 rounded-medium border border-muted bg-default px-2.5 py-1 text-body-small text-default hover:bg-control-transparent-hover focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-focus-default"
                      >
                        Dismiss
                      </button>
                    </div>
                  ) : null}
                  {sendError ? (
                    <div
                      role="alert"
                      data-testid="chat-send-error"
                      className="mb-2 flex flex-wrap items-center justify-between gap-2 rounded-large border border-danger bg-default px-3 py-2 text-body-ui leading-body-ui text-danger"
                    >
                      <span className="min-w-0 break-words">{sendError}</span>
                      <span className="flex shrink-0 items-center gap-1.5">
                        {isProviderSetupError(sendError) ? (
                          <button
                            type="button"
                            data-testid="chat-error-open-settings"
                            onClick={handleOpenModelSettings}
                            className="rounded-medium border border-muted bg-default px-2.5 py-1 text-body-small text-default hover:bg-control-transparent-hover focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-focus-default"
                          >
                            Open Settings → Model providers
                          </button>
                        ) : null}
                        <button
                          type="button"
                          data-testid="chat-retry-send"
                          onClick={handleRetry}
                          className="rounded-medium border border-muted bg-default px-2.5 py-1 text-body-small text-default hover:bg-control-transparent-hover focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-focus-default"
                        >
                          Retry
                        </button>
                      </span>
                    </div>
                  ) : null}
                  <MessageComposer
                    surface="chat"
                    placeholder={STEER_PLACEHOLDER}
                    showFooter={false}
                    mode={mode}
                    onModeChange={setMode}
                    models={composerModels}
                    onModelChange={setSelectedModelId}
                    workspaceId={session?.workspaceId ?? activeWorkspaceId ?? undefined}
                    busy={running}
                    onStop={handleStop}
                    onSend={(text, attachments) => void handleSend(text, attachments)}
                    onSwarmCommand={handleSwarmCommand}
                    className="pointer-events-auto"
                  />
                  <ConversationStatusBar
                    status={statusBarStatus}
                    sessionId={sessionId}
                    sessionTitle={session?.title}
                    mode={mode}
                    onModeChange={setMode}
                    selectedModelId={selectedModelId}
                    reasoningEffort={reasoningEffort}
                    contextWindow={contextWindow}
                    running={running}
                    onSelectModel={setSelectedModelId}
                    onSelectEffort={handleSelectEffort}
                    onSelectContextWindow={handleSelectContextWindow}
                    onOpenModelSettings={handleOpenModelSettings}
                    onStop={handleStop}
                    onRetry={handleRetry}
                    className="mt-1"
                  />
                </div>
              </div>
            </div>
          </>
        )}
    </div>
  );

  return (
    <div
      className="flex h-full min-h-0 min-w-0"
      data-conversation-session-id={sessionId}
      data-session-status={session?.status ?? undefined}
    >
      {showSwarmWorkbench ? (
        <SwarmWorkbench
          sessionId={sessionId}
          swarmId={activeSwarmId}
          workspaceId={session?.workspaceId ?? activeWorkspaceId ?? null}
          title={session?.title}
          tab={swarmTab}
          onTabChange={setSwarmTab}
          selectedAgentId={activeSwarmChatAgentId}
          onSelectAgent={handleSelectSwarmAgent}
          mainChat={conversationPane}
        />
      ) : (
        conversationPane
      )}
      <RightPanel sessionId={sessionId} />
      <EditMessageDialog
        open={pendingEdit !== null}
        busy={editSubmitting}
        onOpenChange={(open) => {
          if (!open) setPendingEdit(null);
        }}
        onConfirm={(revertCode) => void commitEditMessage(revertCode)}
      />
    </div>
  );
}
