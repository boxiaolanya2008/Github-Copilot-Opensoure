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
  onStop?: () => void;
  className?: string;
}

const STATUS_ORDER: SwarmAgentStatus[] = ['running', 'done', 'error', 'idle', 'aborted'];

const STATUS_DOT_COLORS: Record<SwarmAgentStatus, string> = {
  running: 'var(--true-color-blue, #2f81f7)',
  done: 'var(--true-color-green, #2da44e)',
  error: 'var(--true-color-red, #cf222e)',
  idle: 'var(--true-color-gray, #8b949e)',
  aborted: 'var(--true-color-orange, #d29922)',
};

const HEADER_GRADIENT =
  'linear-gradient(135deg, color-mix(in srgb, var(--true-color-blue, #2f81f7) 10%, transparent), transparent 60%)';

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
  onStop,
  className,
}: SwarmPanelProps) {
  const resolvedSwarmId = swarmId ?? swarm?.id ?? null;
  const runningCount = agents.filter((agent) => agent.status === 'running').length;
  const swarmStatus = isAgentStatus(swarm?.status) ? swarm.status : runningCount > 0 ? 'running' : 'idle';
  const title = swarm?.title || swarm?.prompt || 'Swarm';

  const counts: Record<SwarmAgentStatus, number> = { running: 0, done: 0, error: 0, idle: 0, aborted: 0 };
  for (const agent of agents) counts[isAgentStatus(agent.status) ? agent.status : 'idle'] += 1;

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
      <header className="flex shrink-0 flex-col gap-2 border-b border-muted px-2 py-2" style={{ background: HEADER_GRADIENT }}>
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
            className="inline-flex h-8 shrink-0 cursor-pointer items-center justify-center rounded-small px-2 text-body-small font-semibold text-danger hover:bg-control-transparent-hover"
            style={{ opacity: onStop ? 1 : 0.5 }}
          >
            Stop swarm
          </button>
        </div>
      </header>

      <div
        data-testid="swarm-panel-summary"
        className="flex shrink-0 flex-wrap items-center gap-3 border-b border-muted px-2 py-1.5 text-body-small text-muted"
      >
        {STATUS_ORDER.map((status) => (
          <span
            key={status}
            data-testid={`swarm-panel-count-${status}`}
            data-status={status}
            className="inline-flex items-center gap-1"
          >
            <span
              aria-hidden="true"
              className="size-2 shrink-0 rounded-full"
              style={{ background: STATUS_DOT_COLORS[status] }}
            />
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
