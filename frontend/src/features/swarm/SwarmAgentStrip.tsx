import { useState } from 'react';
import { cn, StatusBadge } from '@/components/ui';
import { swarmActions, useSwarmStore } from '@/stores/swarmStore';
import {
  buildSwarmAgentTree,
  meaningfulRoleOf,
  SWARM_STATUS_LABELS,
  SWARM_STATUS_TONES,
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

const INDENT_CLASSES = ['', 'pl-4', 'pl-8', 'pl-12'];
const LAST_MESSAGE_PREVIEW_LENGTH = 120;

function indentClassOf(depth: number): string {
  return INDENT_CLASSES[Math.min(depth, INDENT_CLASSES.length - 1)];
}

function previewOf(message: string | undefined): string {
  const text = (message ?? '').replace(/\s+/g, ' ').trim();
  if (text.length <= LAST_MESSAGE_PREVIEW_LENGTH) return text;
  return `${text.slice(0, LAST_MESSAGE_PREVIEW_LENGTH - 1)}…`;
}

export interface SwarmAgentStripProps {
  agents: readonly SwarmAgentItem[];
  activeAgentId?: string | null;
  onSelect?: (agentId: string) => void;
  className?: string;
}

export function SwarmAgentStrip({ agents, activeAgentId, onSelect, className }: SwarmAgentStripProps) {
  const [expanded, setExpanded] = useState(true);
  const tree = buildSwarmAgentTree(agents);
  const runningCount = agents.filter((agent) => agent.status === 'running').length;
  const doneCount = agents.filter((agent) => agent.status === 'done').length;
  const errorCount = agents.filter((agent) => agent.status === 'error').length;
  const agentCountLabel = `${agents.length} ${agents.length === 1 ? 'agent' : 'agents'}`;
  return (
    <div
      data-testid="swarm-agent-strip"
      className={cn(
        'pointer-events-auto mb-2 flex min-w-0 flex-col overflow-hidden border-b border-muted',
        className,
      )}
      style={{
        background:
          'linear-gradient(180deg, color-mix(in srgb, var(--true-color-blue, #2f81f7) 5%, transparent), transparent 70%)',
      }}
    >
      <div className="flex min-w-0 items-center gap-2 px-2 py-1">
        <button
          type="button"
          data-testid="swarm-agent-strip-toggle"
          aria-expanded={expanded}
          onClick={() => setExpanded((open) => !open)}
          className="inline-flex h-7 min-w-0 shrink-0 items-center gap-1 rounded-small px-1 text-body-small text-default hover:bg-control-transparent-hover"
        >
          <span
            aria-hidden="true"
            className={cn('inline-block shrink-0 text-muted transition-transform', expanded ? 'rotate-90' : 'rotate-0')}
          >
            <svg width="12" height="12" viewBox="0 0 12 12" fill="none">
              <path d="M4 2.5 8 6l-4 3.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </span>
          <span className="truncate font-semibold">Swarm · {agentCountLabel}</span>
        </button>
        <span className="flex min-w-0 items-center gap-2 truncate text-body-small text-muted">
          <span data-testid="swarm-agent-strip-running-count">Running {runningCount}</span>
          <span data-testid="swarm-agent-strip-done-count">Done {doneCount}</span>
          <span data-testid="swarm-agent-strip-error-count">Error {errorCount}</span>
        </span>
      </div>
      {expanded ? (
        <div
          role="listbox"
          aria-label="Swarm agents"
          className="flex max-h-48 min-w-0 flex-col overflow-x-auto overflow-y-auto border-t border-muted"
        >
          {tree.map(({ agent, depth }) => {
            const active = agent.id === activeAgentId;
            const status = SWARM_STATUS_LABELS[agent.status] ? agent.status : 'idle';
            const preview = previewOf(agent.lastMessage);
            const role = meaningfulRoleOf(agent);
            return (
              <button
                key={agent.id}
                type="button"
                role="option"
                aria-selected={active}
                data-testid={`swarm-agent-item-${agent.id}`}
                data-agent-depth={depth}
                data-status={status}
                title={`${agent.name} · ${SWARM_STATUS_LABELS[status]}`}
                onClick={() => onSelect?.(agent.id)}
                className={cn(
                  'flex w-full min-w-0 shrink-0 cursor-pointer flex-col gap-0.5 border-b border-muted py-1.5 pr-2 pl-2 text-left text-default transition-colors',
                  indentClassOf(depth),
                  active ? 'bg-control-transparent-selected' : 'bg-transparent hover:bg-control-transparent-hover',
                )}
                style={
                  active
                    ? {
                        background:
                          'linear-gradient(90deg, color-mix(in srgb, var(--true-color-blue, #2f81f7) 10%, transparent), transparent 70%)',
                      }
                    : undefined
                }
              >
                <span className="flex min-w-0 items-center gap-1">
                  <span
                    aria-hidden="true"
                    data-testid={`swarm-agent-status-dot-${agent.id}`}
                    className={cn('size-2 shrink-0 rounded-full', STATUS_DOT_CLASSES[status])}
                  />
                  <span className="min-w-0 truncate text-body-ui font-semibold">{agent.name}</span>
                  <span className="shrink-0 text-body-small text-muted">
                    {agent.parentAgentId ? 'Sub-agent' : 'Main agent'}
                  </span>
                  {role ? (
                    <span className="min-w-0 flex-1 truncate text-body-small text-muted">{role}</span>
                  ) : null}
                  {agent.modelId ? (
                    <span
                      data-testid={`swarm-agent-model-${agent.id}`}
                      className="max-w-32 min-w-0 shrink truncate text-body-small text-muted"
                    >
                      {agent.modelId}
                    </span>
                  ) : null}
                  <StatusBadge
                    tone={SWARM_STATUS_TONES[status]}
                    data-testid={`swarm-agent-status-${agent.id}`}
                    data-swarm-status={status}
                  >
                    {SWARM_STATUS_LABELS[status]}
                  </StatusBadge>
                </span>
                {preview ? (
                  <span
                    data-testid={`swarm-agent-last-message-${agent.id}`}
                    className="min-w-0 truncate text-body-small text-muted"
                  >
                    {preview}
                  </span>
                ) : null}
              </button>
            );
          })}
        </div>
      ) : null}
    </div>
  );
}

export interface SwarmAgentStripHostProps {
  swarmId?: string | null;
  activeAgentId?: string | null;
  onSelect?: (agentId: string) => void;
  className?: string;
}

const EMPTY_AGENTS: SwarmAgentItem[] = [];

export function SwarmAgentStripHost({ swarmId, activeAgentId: activeAgentIdProp, onSelect, className }: SwarmAgentStripHostProps) {
  const agents = useSwarmStore((state) =>
    swarmId ? Object.values(state.agents).filter((agent) => agent.swarmId === swarmId) : EMPTY_AGENTS,
  );
  const storeActiveAgentId = useSwarmStore((state) => state.activeAgentId);
  const selectedAgentId = activeAgentIdProp !== undefined ? activeAgentIdProp : storeActiveAgentId;
  if (!swarmId || agents.length === 0) return null;
  return (
    <SwarmAgentStrip
      agents={agents}
      activeAgentId={selectedAgentId}
      className={className}
      onSelect={(agentId) => {
        swarmActions.selectAgent(swarmId, agentId);
        onSelect?.(agentId);
      }}
    />
  );
}

export default SwarmAgentStrip;
