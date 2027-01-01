import { cn } from '@/components/ui';
import { swarmActions, useSwarmStore } from '@/stores/swarmStore';
import {
  buildSwarmAgentTree,
  SWARM_STATUS_LABELS,
  type SwarmAgentItem,
  type SwarmAgentStatus,
} from './SwarmAgentList';

const STATUS_DOT_CLASSES: Record<SwarmAgentStatus, string> = {
  idle: 'bg-neutral-muted',
  running: 'bg-accent-emphasis',
  done: 'bg-success-emphasis',
  error: 'bg-danger-emphasis',
  aborted: 'bg-neutral-muted',
};

export interface SwarmAgentStripProps {
  agents: readonly SwarmAgentItem[];
  activeAgentId?: string | null;
  onSelect?: (agentId: string) => void;
  className?: string;
}

export function SwarmAgentStrip({ agents, activeAgentId, onSelect, className }: SwarmAgentStripProps) {
  const tree = buildSwarmAgentTree(agents);
  return (
    <div
      data-testid="swarm-agent-strip"
      role="tablist"
      aria-label="Swarm agents"
      className={cn('pointer-events-auto mb-2 flex min-w-0 flex-nowrap items-center gap-1.5 overflow-x-auto py-1', className)}
    >
      {tree.map(({ agent, depth }) => {
        const active = agent.id === activeAgentId;
        const status = SWARM_STATUS_LABELS[agent.status] ? agent.status : 'idle';
        return (
          <button
            key={agent.id}
            type="button"
            role="tab"
            aria-selected={active}
            data-testid={`swarm-agent-item-${agent.id}`}
            data-agent-depth={depth}
            data-status={status}
            title={`${agent.name} · ${SWARM_STATUS_LABELS[status]}`}
            onClick={() => onSelect?.(agent.id)}
            className={cn(
              'inline-flex h-8 shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full border border-muted px-2.5 text-body-small transition-colors',
              active
                ? 'bg-control-transparent-selected text-default'
                : 'bg-default text-muted hover:bg-control-transparent-hover hover:text-default',
            )}
          >
            <span
              aria-hidden="true"
              data-testid={`swarm-agent-status-dot-${agent.id}`}
              className={cn('size-2 shrink-0 rounded-full', STATUS_DOT_CLASSES[status])}
            />
            <span className="min-w-0 truncate font-semibold">{agent.name}</span>
            <span className="text-muted">{SWARM_STATUS_LABELS[status]}</span>
          </button>
        );
      })}
    </div>
  );
}

export interface SwarmAgentStripHostProps {
  swarmId?: string | null;
  onSelect?: (agentId: string) => void;
  className?: string;
}

const EMPTY_AGENTS: SwarmAgentItem[] = [];

export function SwarmAgentStripHost({ swarmId, onSelect, className }: SwarmAgentStripHostProps) {
  const agents = useSwarmStore((state) =>
    swarmId ? Object.values(state.agents).filter((agent) => agent.swarmId === swarmId) : EMPTY_AGENTS,
  );
  const activeAgentId = useSwarmStore((state) => state.activeAgentId);
  if (!swarmId || agents.length === 0) return null;
  return (
    <SwarmAgentStrip
      agents={agents}
      activeAgentId={activeAgentId}
      className={className}
      onSelect={(agentId) => {
        swarmActions.selectAgent(swarmId, agentId);
        onSelect?.(agentId);
      }}
    />
  );
}

export default SwarmAgentStrip;
