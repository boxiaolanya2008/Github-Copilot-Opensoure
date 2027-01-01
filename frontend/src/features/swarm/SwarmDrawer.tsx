import { useEffect, useState, type ComponentType } from 'react';

export type SwarmAgentStatus = 'idle' | 'running' | 'done' | 'error' | 'aborted';

export interface SwarmAgentView {
  id: string;
  swarmId: string;
  parentAgentId: string | null;
  sessionId: string;
  name: string;
  role: string;
  title?: string;
  prompt: string;
  status: SwarmAgentStatus;
  modelId?: string;
  createdAt: string;
  updatedAt: string;
  lastMessage?: string;
  depth: number;
}

export interface SwarmSummaryView {
  id: string;
  rootSessionId?: string;
  title?: string;
  prompt?: string;
  status?: string;
  agentIds?: string[];
}

export interface SwarmMessageView {
  id: string;
  swarmId?: string;
  fromAgentId?: string | null;
  toAgentId?: string | null;
  kind: 'user' | 'assistant' | 'system' | 'tool' | 'broadcast';
  content: string;
  createdAt?: string;
}

export interface SwarmGraphNodeView {
  id: string;
  name: string;
  role: string;
  status: SwarmAgentStatus;
  depth?: number;
  parentAgentId?: string | null;
}

export interface SwarmGraphView {
  nodes: SwarmGraphNodeView[];
  edges: { from: string; to: string }[];
}

export interface SwarmStoreStateView {
  swarms: Record<string, SwarmSummaryView>;
  agents: Record<string, SwarmAgentView>;
  messagesByAgent: Record<string, SwarmMessageView[]>;
  graphBySwarm: Record<string, SwarmGraphView>;
  activeSwarmId: string | null;
  activeAgentId: string | null;
  loading?: boolean;
  error?: string | null;
}

export interface SwarmActionsLike {
  loadSwarms?: () => Promise<void>;
  startSwarm?: (
    sessionId: string,
    prompt: string,
    options?: { name?: string; count?: number; modelId?: string },
  ) => Promise<unknown>;
  abortSwarm?: (swarmId: string) => Promise<void>;
  selectAgent?: (swarmId: string, agentId: string | null) => void;
  sendMessage?: (
    swarmId: string,
    content: string,
    options?: { fromAgentId?: string | null; toAgentId?: string | null },
  ) => Promise<unknown>;
}

export interface SwarmStoreLike {
  getState(): SwarmStoreStateView;
  subscribe(listener: (state: SwarmStoreStateView, previous: SwarmStoreStateView) => void): () => void;
}

interface SwarmStoreModule {
  swarmStore?: SwarmStoreLike;
  swarmActions?: SwarmActionsLike;
}

interface SwarmPanelComponentProps {
  swarmId?: string | null;
  swarm?: SwarmSummaryView | null;
  agents?: readonly SwarmAgentView[];
  messagesByAgent?: Record<string, readonly SwarmMessageView[]>;
  activeAgentId?: string | null;
  narrow?: boolean;
  onSelectAgent?: (agentId: string) => void;
  onSendMessage?: (agentId: string, text: string) => void;
  onBroadcast?: (text: string) => void;
  onStop?: () => void;
  className?: string;
}

interface SwarmGraphComponentProps {
  graph: SwarmGraphView;
  width?: number;
  height?: number;
  activeAgentId?: string | null;
  onSelectAgent?: (agentId: string) => void;
  className?: string;
}

// S07/S08/S09 ship on separate branches; glob keeps this wiring compiling and rendering its
// empty state until those modules land, then mounts the real components automatically.
const swarmStoreModules = import.meta.glob<SwarmStoreModule>('../../stores/swarmStore.{ts,tsx}', { eager: true });
const swarmPanelModules = import.meta.glob<{ SwarmPanel?: ComponentType<SwarmPanelComponentProps> }>(
  './SwarmPanel.{tsx,ts}',
  { eager: true },
);
const swarmGraphModules = import.meta.glob<{ SwarmGraph?: ComponentType<SwarmGraphComponentProps> }>(
  './SwarmGraph.{tsx,ts}',
  { eager: true },
);

const SWARM_DRAWER_WIDTH = 520;
const SWARM_GRAPH_HEIGHT = 220;
const SWARM_TAB_GRAPH_HEIGHT = 180;

export function getSwarmRuntime(): { store: SwarmStoreLike | null; actions: SwarmActionsLike | null } | null {
  const mod = Object.values(swarmStoreModules)[0];
  if (!mod) return null;
  return { store: mod.swarmStore ?? null, actions: mod.swarmActions ?? null };
}

function getSwarmPanel(): ComponentType<SwarmPanelComponentProps> | null {
  return Object.values(swarmPanelModules)[0]?.SwarmPanel ?? null;
}

function getSwarmGraph(): ComponentType<SwarmGraphComponentProps> | null {
  return Object.values(swarmGraphModules)[0]?.SwarmGraph ?? null;
}

function useSwarmView(): { actions: SwarmActionsLike | null; state: SwarmStoreStateView | null } {
  const runtime = getSwarmRuntime();
  const store = runtime?.store ?? null;
  const actions = runtime?.actions ?? null;
  const [state, setState] = useState<SwarmStoreStateView | null>(() => store?.getState() ?? null);

  useEffect(() => {
    if (!store) return;
    setState(store.getState());
    return store.subscribe((next) => setState(next));
  }, [store]);

  useEffect(() => {
    if (!actions?.loadSwarms) return;
    const current = store?.getState();
    if (current && Object.keys(current.swarms).length > 0) return;
    void actions.loadSwarms()?.catch(() => {});
  }, [actions, store]);

  return { actions, state };
}

function agentsForSwarm(state: SwarmStoreStateView | null, swarmId: string | null): SwarmAgentView[] {
  if (!state || !swarmId) return [];
  return Object.values(state.agents).filter((agent) => agent.swarmId === swarmId);
}

function buildGraphFromAgents(agents: SwarmAgentView[]): SwarmGraphView {
  return {
    nodes: agents.map((agent) => ({
      id: agent.id,
      name: agent.name,
      role: agent.role,
      status: agent.status,
      depth: agent.depth,
      parentAgentId: agent.parentAgentId,
    })),
    edges: agents
      .filter((agent) => agent.parentAgentId)
      .map((agent) => ({ from: agent.parentAgentId as string, to: agent.id })),
  };
}

export function SwarmEmptyState() {
  return (
    <div
      data-testid="swarm-empty"
      className="flex h-full min-h-0 flex-col items-center justify-center gap-2 p-4 text-center"
    >
      <span className="text-body-ui font-semibold text-default">No swarm yet</span>
      <span className="text-body-small text-muted">Start a swarm with /swarm followed by a task.</span>
    </div>
  );
}

function SwarmPanelHost({ swarmId }: { swarmId?: string | null }) {
  const { actions, state } = useSwarmView();
  const Panel = getSwarmPanel();
  const resolvedSwarmId = swarmId ?? state?.activeSwarmId ?? null;
  if (!Panel || !state || !resolvedSwarmId) return <SwarmEmptyState />;
  const swarm = state.swarms[resolvedSwarmId] ?? null;
  const agents = agentsForSwarm(state, resolvedSwarmId);
  return (
    <Panel
      swarmId={resolvedSwarmId}
      swarm={swarm ?? { id: resolvedSwarmId }}
      agents={agents}
      messagesByAgent={state.messagesByAgent}
      activeAgentId={state.activeAgentId}
      onSelectAgent={(agentId) => actions?.selectAgent?.(resolvedSwarmId, agentId)}
      onSendMessage={(agentId, text) => {
        void actions?.sendMessage?.(resolvedSwarmId, text, { toAgentId: agentId })?.catch(() => {});
      }}
      onBroadcast={(text) => {
        void actions?.sendMessage?.(resolvedSwarmId, text, { toAgentId: null })?.catch(() => {});
      }}
      onStop={() => {
        void actions?.abortSwarm?.(resolvedSwarmId)?.catch(() => {});
      }}
    />
  );
}

function SwarmGraphSection({ swarmId, width, height }: { swarmId: string | null; width: number; height: number }) {
  const { actions, state } = useSwarmView();
  const Graph = getSwarmGraph();
  if (!swarmId) return null;
  const agents = agentsForSwarm(state, swarmId);
  const graph = state?.graphBySwarm[swarmId] ?? buildGraphFromAgents(agents);
  if (!Graph) return <SwarmEmptyState />;
  return (
    <Graph
      graph={graph}
      width={width}
      height={height}
      activeAgentId={state?.activeAgentId ?? null}
      onSelectAgent={(agentId) => actions?.selectAgent?.(swarmId, agentId)}
    />
  );
}

export interface SwarmPanelHostProps {
  swarmId?: string | null;
  className?: string;
}

export function SwarmTab({ swarmId }: { swarmId?: string | null }) {
  const { state } = useSwarmView();
  const [graphOpen, setGraphOpen] = useState(true);
  const resolvedSwarmId = swarmId ?? state?.activeSwarmId ?? null;
  return (
    <div data-testid="swarm-tab" className="flex h-full min-h-0 flex-col">
      <div className="flex h-9 shrink-0 items-center gap-1 border-b border-muted pr-1 pl-2">
        <button
          type="button"
          data-testid="swarm-tab-graph-toggle"
          aria-expanded={graphOpen}
          onClick={() => setGraphOpen((open) => !open)}
          className="inline-flex h-7 shrink-0 items-center rounded-small px-2 text-body-small text-muted hover:bg-control-transparent-hover hover:text-default"
        >
          Agent graph
        </button>
      </div>
      {resolvedSwarmId && graphOpen ? (
        <div data-testid="swarm-tab-graph" className="shrink-0 overflow-auto border-b border-muted">
          <SwarmGraphSection swarmId={resolvedSwarmId} width={420} height={SWARM_TAB_GRAPH_HEIGHT} />
        </div>
      ) : null}
      <div className="min-h-0 flex-1 overflow-hidden">
        <SwarmPanelHost swarmId={resolvedSwarmId} />
      </div>
    </div>
  );
}

export interface SwarmDrawerProps {
  swarmId?: string | null;
  onClose?: () => void;
  className?: string;
}

export function SwarmDrawer({ swarmId, onClose, className }: SwarmDrawerProps) {
  const { state } = useSwarmView();
  const [graphOpen, setGraphOpen] = useState(true);
  const resolvedSwarmId = swarmId ?? state?.activeSwarmId ?? null;
  const agents = agentsForSwarm(state, resolvedSwarmId);
  const agentCountLabel = `${agents.length} ${agents.length === 1 ? 'agent' : 'agents'}`;

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose?.();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  return (
    <aside
      data-testid="swarm-drawer"
      data-swarm-id={resolvedSwarmId ?? undefined}
      aria-label="Swarm"
      className={`relative flex h-full min-h-0 shrink-0 flex-col border-l border-muted bg-default ${className ?? ''}`.trim()}
      style={{ width: SWARM_DRAWER_WIDTH }}
    >
      <header className="flex h-11 shrink-0 items-center gap-1 border-b border-muted pr-1 pl-2">
        <span data-testid="swarm-drawer-title" className="min-w-0 flex-1 truncate text-body-ui font-semibold text-default">
          Swarm · {agentCountLabel}
        </span>
        <button
          type="button"
          data-testid="swarm-drawer-graph-toggle"
          aria-expanded={graphOpen}
          aria-label="Agent graph"
          title="Agent graph"
          onClick={() => setGraphOpen((open) => !open)}
          className="inline-flex h-7 shrink-0 items-center gap-1.5 rounded-small px-2 text-body-ui text-muted hover:bg-control-transparent-hover hover:text-default"
        >
          <span className="truncate">Agent graph</span>
        </button>
        <button
          type="button"
          data-testid="swarm-drawer-close"
          aria-label="Close swarm panel"
          title="Close swarm panel"
          onClick={onClose}
          className="inline-flex size-7 shrink-0 items-center justify-center rounded-small text-muted hover:bg-control-transparent-hover hover:text-default"
        >
          <svg viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
            <path d="M4 4l8 8M12 4l-8 8" />
          </svg>
        </button>
      </header>
      {resolvedSwarmId && graphOpen ? (
        <div data-testid="swarm-drawer-graph" className="shrink-0 overflow-auto border-b border-muted">
          <SwarmGraphSection swarmId={resolvedSwarmId} width={SWARM_DRAWER_WIDTH} height={SWARM_GRAPH_HEIGHT} />
        </div>
      ) : null}
      <div className="min-h-0 flex-1 overflow-hidden">
        <SwarmPanelHost swarmId={resolvedSwarmId} />
      </div>
    </aside>
  );
}

export default SwarmDrawer;
