import { useState, type KeyboardEvent } from 'react';
import { cn, StatusBadge } from '@/components/ui';
import {
  SWARM_STATUS_LABELS,
  SWARM_STATUS_TONES,
  type SwarmAgentItem,
  type SwarmAgentStatus,
} from './SwarmAgentList';
import { SwarmGraph } from './SwarmGraph';
import type { SwarmGraphData } from './swarmLayout';

export interface SwarmSummary {
  id: string;
  title?: string;
  prompt?: string;
  status?: SwarmAgentStatus | string;
  agentIds?: string[];
}

export interface SwarmPanelProps {
  swarmId?: string | null;
  swarm?: SwarmSummary | null;
  agents?: readonly SwarmAgentItem[];
  graph?: SwarmGraphData | null;
  activeAgentId?: string | null;
  onSelectAgent?: (agentId: string) => void;
  onBroadcast?: (text: string) => void;
  onStop?: () => void;
  className?: string;
}

const STATUS_ORDER: SwarmAgentStatus[] = ['running', 'done', 'error', 'idle', 'aborted'];

function isAgentStatus(value: unknown): value is SwarmAgentStatus {
  return typeof value === 'string' && value in SWARM_STATUS_LABELS;
}

export function SwarmPanel({
  swarmId,
  swarm,
  agents = [],
  graph,
  activeAgentId,
  onSelectAgent,
  onBroadcast,
  onStop,
  className,
}: SwarmPanelProps) {
  const [broadcastDraft, setBroadcastDraft] = useState('');

  const resolvedSwarmId = swarmId ?? swarm?.id ?? null;
  const runningCount = agents.filter((agent) => agent.status === 'running').length;
  const swarmStatus = isAgentStatus(swarm?.status) ? swarm.status : runningCount > 0 ? 'running' : 'idle';
  const title = swarm?.title || swarm?.prompt || 'Swarm';

  const counts: Record<SwarmAgentStatus, number> = { running: 0, done: 0, error: 0, idle: 0, aborted: 0 };
  for (const agent of agents) counts[isAgentStatus(agent.status) ? agent.status : 'idle'] += 1;

  const submitBroadcast = () => {
    const text = broadcastDraft.trim();
    if (!text) return;
    onBroadcast?.(text);
    setBroadcastDraft('');
  };

  const onBroadcastKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Enter') {
      event.preventDefault();
      submitBroadcast();
    }
  };

  if (!resolvedSwarmId) {
    return (
      <section
        data-testid="swarm-panel"
        data-empty="true"
        className={cn('flex h-full min-h-0 flex-col items-center justify-center gap-2 p-4 text-center', className)}
      >
        <span className="text-body-ui font-semibold text-default">No swarm yet</span>
        <span className="text-body-small text-muted">Start a swarm with /swarm followed by a task.</span>
      </section>
    );
  }

  return (
    <section
      data-testid="swarm-panel"
      data-swarm-id={resolvedSwarmId}
      className={cn('flex h-full min-h-0 flex-col bg-default', className)}
    >
      <header className="flex shrink-0 flex-col gap-2 border-b border-muted p-2">
        <div className="flex min-w-0 items-center gap-2">
          <span data-testid="swarm-panel-title" className="min-w-0 flex-1 truncate text-body-ui font-semibold text-default">
            {title}
          </span>
          <StatusBadge tone={SWARM_STATUS_TONES[swarmStatus]} data-testid="swarm-panel-status">
            {SWARM_STATUS_LABELS[swarmStatus]}
          </StatusBadge>
          <span data-testid="swarm-panel-agent-count" className="shrink-0 text-body-small text-muted">
            {agents.length} {agents.length === 1 ? 'agent' : 'agents'}
          </span>
          <button
            type="button"
            data-testid="swarm-stop"
            disabled={!onStop}
            onClick={() => onStop?.()}
            className="inline-flex h-8 shrink-0 cursor-pointer items-center justify-center rounded-small bg-control-transparent-selected px-2 text-body-small font-semibold text-danger hover:bg-control-transparent-hover"
          >
            Stop swarm
          </button>
        </div>
        <form
          className="flex min-w-0 items-center gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            submitBroadcast();
          }}
        >
          <input
            type="text"
            data-testid="swarm-broadcast-input"
            aria-label="Broadcast to all agents"
            placeholder="Broadcast to all agents"
            value={broadcastDraft}
            onChange={(event) => setBroadcastDraft(event.target.value)}
            onKeyDown={onBroadcastKeyDown}
            className="h-8 min-w-0 flex-1 rounded-small border border-muted bg-default px-2 text-body-ui text-default outline-none"
          />
          <button
            type="submit"
            data-testid="swarm-broadcast-send"
            disabled={broadcastDraft.trim().length === 0}
            className="inline-flex h-8 shrink-0 cursor-pointer items-center justify-center rounded-small bg-control-transparent-selected px-2 text-body-small font-semibold text-default hover:bg-control-transparent-hover"
          >
            Broadcast
          </button>
        </form>
      </header>

      <div
        data-testid="swarm-panel-summary"
        className="flex shrink-0 flex-wrap items-center gap-2 border-b border-muted px-2 py-1 text-body-small text-muted"
      >
        {STATUS_ORDER.map((status) => (
          <span
            key={status}
            data-testid={`swarm-panel-count-${status}`}
            data-status={status}
            className="inline-flex items-center gap-1"
          >
            <span>{SWARM_STATUS_LABELS[status]}</span>
            <span className="font-semibold text-default">{counts[status]}</span>
          </span>
        ))}
      </div>

      {graph ? (
        <div data-testid="swarm-panel-graph" className="min-h-0 min-w-0 flex-1 overflow-auto p-2">
          <SwarmGraph
            graph={graph}
            activeAgentId={activeAgentId}
            onSelectAgent={onSelectAgent}
          />
        </div>
      ) : null}
    </section>
  );
}

export default SwarmPanel;
