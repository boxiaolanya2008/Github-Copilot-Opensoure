import { useEffect, useState } from 'react';
import { swarmActions, swarmStore } from '@/stores/swarmStore';
import type { SwarmAgent, SwarmMessage } from './api';
import { SwarmPanel } from './SwarmPanel';
import { SwarmGraph } from './SwarmGraph';
import type { SwarmGraphData } from './swarmLayout';

const SWARM_DRAWER_WIDTH = 520;
const SWARM_GRAPH_HEIGHT = 220;
const SWARM_TAB_GRAPH_HEIGHT = 180;

function agentsForSwarm(agents: Record<string, SwarmAgent>, swarmId: string | null): SwarmAgent[] {
  if (!swarmId) return [];
  return Object.values(agents).filter((agent) => agent.swarmId === swarmId);
}

function graphForSwarm(
  graph: SwarmGraphData | undefined,
  agents: SwarmAgent[],
): SwarmGraphData {
  if (graph) return graph;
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

function errorText(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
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

function useSwarmState() {
  const [state, setState] = useState(() => swarmStore.getState());

  useEffect(() => {
    setState(swarmStore.getState());
    const unsubscribe = swarmStore.subscribe((next) => setState(next));
    if (Object.keys(swarmStore.getState().swarms).length === 0) {
      void swarmActions.loadSwarms().catch(() => {});
    }
    return unsubscribe;
  }, []);

  return state;
}

function SwarmGraphSection({ swarmId, width, height }: { swarmId: string | null; width: number; height: number }) {
  const state = useSwarmState();
  if (!swarmId) return null;
  const agents = agentsForSwarm(state.agents, swarmId);
  return (
    <SwarmGraph
      graph={graphForSwarm(state.graphBySwarm[swarmId], agents)}
      width={width}
      height={height}
      activeAgentId={state.activeAgentId}
      onSelectAgent={(agentId) => swarmActions.selectAgent(swarmId, agentId)}
    />
  );
}

export interface SwarmPanelHostProps {
  swarmId?: string | null;
  className?: string;
}

export function SwarmPanelHost({ swarmId, className }: SwarmPanelHostProps) {
  const state = useSwarmState();
  const [actionError, setActionError] = useState<string | null>(null);
  const resolvedSwarmId = swarmId ?? state.activeSwarmId ?? null;
  if (!resolvedSwarmId) return <SwarmEmptyState />;
  const swarm = state.swarms[resolvedSwarmId] ?? null;
  const agents = agentsForSwarm(state.agents, resolvedSwarmId);
  const messagesByAgent: Record<string, readonly SwarmMessage[]> = state.messagesByAgent;
  const report = (error: unknown) => {
    const message = errorText(error);
    setActionError(message);
    console.error('swarm action failed:', error);
  };
  return (
    <div data-testid="swarm-panel-host" className={`flex h-full min-h-0 flex-col ${className ?? ''}`.trim()}>
      {actionError ? (
        <div
          role="alert"
          data-testid="swarm-action-error"
          className="flex shrink-0 items-center justify-between gap-2 border-b border-muted px-2 py-1 text-body-small text-danger"
        >
          <span className="min-w-0 truncate">{actionError}</span>
          <button
            type="button"
            onClick={() => setActionError(null)}
            className="shrink-0 rounded-small px-1.5 text-body-small text-muted hover:bg-control-transparent-hover hover:text-default"
          >
            Dismiss
          </button>
        </div>
      ) : null}
      <div className="min-h-0 flex-1 overflow-hidden">
        <SwarmPanel
          swarmId={resolvedSwarmId}
          swarm={swarm ?? { id: resolvedSwarmId }}
          agents={agents}
          messagesByAgent={messagesByAgent}
          activeAgentId={state.activeAgentId}
          onSelectAgent={(agentId) => swarmActions.selectAgent(resolvedSwarmId, agentId)}
          onSendMessage={(agentId, text) => {
            void swarmActions.sendMessage(resolvedSwarmId, text, { toAgentId: agentId }).catch(report);
          }}
          onBroadcast={(text) => {
            void swarmActions.sendMessage(resolvedSwarmId, text, { toAgentId: 'all' }).catch(report);
          }}
          onStop={() => {
            void swarmActions.abortSwarm(resolvedSwarmId).catch(report);
          }}
        />
      </div>
    </div>
  );
}

export function SwarmTab({ swarmId }: { swarmId?: string | null }) {
  const state = useSwarmState();
  const [graphOpen, setGraphOpen] = useState(true);
  const resolvedSwarmId = swarmId ?? state.activeSwarmId ?? null;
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
  const state = useSwarmState();
  const [graphOpen, setGraphOpen] = useState(true);
  const resolvedSwarmId = swarmId ?? state.activeSwarmId ?? null;
  const agents = agentsForSwarm(state.agents, resolvedSwarmId);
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
