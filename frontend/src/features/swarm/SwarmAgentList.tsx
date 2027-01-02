import { StatusBadge, type StatusTone } from '@/components/ui';
import { cn } from '@/components/ui';

export type SwarmAgentStatus = 'idle' | 'running' | 'done' | 'error' | 'aborted';

export interface SwarmAgentItem {
  id: string;
  parentAgentId?: string | null;
  name: string;
  role?: string;
  title?: string;
  status: SwarmAgentStatus;
  modelId?: string;
  lastMessage?: string;
}

export interface SwarmAgentListProps {
  agents: readonly SwarmAgentItem[];
  activeAgentId?: string | null;
  onSelect?: (agentId: string) => void;
  className?: string;
}

export interface SwarmAgentTreeNode {
  agent: SwarmAgentItem;
  depth: number;
}

export const SWARM_STATUS_LABELS: Record<SwarmAgentStatus, string> = {
  idle: 'Idle',
  running: 'Running',
  done: 'Done',
  error: 'Error',
  aborted: 'Aborted',
};

export const SWARM_STATUS_TONES: Record<SwarmAgentStatus, StatusTone> = {
  idle: 'neutral',
  running: 'accent',
  done: 'success',
  error: 'danger',
  aborted: 'muted',
};

const INDENT_CLASSES = ['', 'pl-4', 'pl-8', 'pl-12'];

const STATUS_DOT_COLORS: Record<SwarmAgentStatus, string> = {
  idle: 'var(--true-color-gray, #8b949e)',
  running: 'var(--true-color-blue, #2f81f7)',
  done: 'var(--true-color-green, #2da44e)',
  error: 'var(--true-color-red, #cf222e)',
  aborted: 'var(--true-color-orange, #d29922)',
};

const ACTIVE_ROW_BACKGROUND =
  'linear-gradient(90deg, color-mix(in srgb, var(--true-color-blue, #2f81f7) 10%, transparent), transparent 70%)';

const PLACEHOLDER_ROLES = new Set(['agent', 'sub-agent', 'main-agent', 'main agent']);

export function meaningfulRoleOf(agent: Pick<SwarmAgentItem, 'role' | 'title'>): string | null {
  const role = (agent.role || agent.title || '').trim();
  if (!role || PLACEHOLDER_ROLES.has(role.toLowerCase())) return null;
  return role;
}

function indentClassOf(depth: number): string {
  return INDENT_CLASSES[Math.min(depth, INDENT_CLASSES.length - 1)];
}

export function buildSwarmAgentTree(agents: readonly SwarmAgentItem[]): SwarmAgentTreeNode[] {
  const ids = new Set(agents.map((agent) => agent.id));
  const byParent = new Map<string | null, SwarmAgentItem[]>();
  const roots: SwarmAgentItem[] = [];
  for (const agent of agents) {
    const parent = agent.parentAgentId ?? null;
    if (parent && ids.has(parent) && parent !== agent.id) {
      const siblings = byParent.get(parent);
      if (siblings) siblings.push(agent);
      else byParent.set(parent, [agent]);
    } else {
      roots.push(agent);
    }
  }
  const ordered: SwarmAgentTreeNode[] = [];
  const visited = new Set<string>();
  const visit = (agent: SwarmAgentItem, depth: number) => {
    if (visited.has(agent.id)) return;
    visited.add(agent.id);
    ordered.push({ agent, depth });
    const children = byParent.get(agent.id) ?? [];
    for (const child of children) visit(child, depth + 1);
  };
  for (const root of roots) visit(root, 0);
  for (const agent of agents) visit(agent, 0);
  return ordered;
}

export function SwarmAgentList({ agents, activeAgentId, onSelect, className }: SwarmAgentListProps) {
  const tree = buildSwarmAgentTree(agents);
  return (
    <div
      data-testid="swarm-agent-list"
      role="listbox"
      aria-label="Swarm agents"
      className={cn('flex min-h-0 flex-col overflow-y-auto p-2', className)}
    >
      {tree.map(({ agent, depth }) => {
        const active = agent.id === activeAgentId;
        const status = SWARM_STATUS_LABELS[agent.status] ? agent.status : 'idle';
        return (
          <button
            key={agent.id}
            type="button"
            role="option"
            aria-selected={active}
            data-testid={`swarm-agent-item-${agent.id}`}
            data-agent-depth={depth}
            data-status={status}
            onClick={() => onSelect?.(agent.id)}
            className={cn(
              'flex w-full min-w-0 cursor-pointer flex-col gap-1 border-b border-muted py-2 pr-2 text-left text-default transition-colors',
              indentClassOf(depth),
              active ? 'bg-control-transparent-selected' : 'bg-transparent hover:bg-control-transparent-hover',
            )}
            style={active ? { background: ACTIVE_ROW_BACKGROUND } : undefined}
          >
            <span className="flex min-w-0 items-center gap-2">
              <span
                aria-hidden="true"
                className="size-2 shrink-0 rounded-full"
                style={{ background: STATUS_DOT_COLORS[status] }}
              />
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="truncate text-body-ui font-semibold">{agent.name}</span>
                <span className="truncate text-body-small text-muted">{meaningfulRoleOf(agent) ?? (agent.parentAgentId ? 'Sub-agent' : 'Main agent')}</span>
              </span>
            </span>
            <span className="flex items-center justify-between gap-2">
              <StatusBadge
                tone={SWARM_STATUS_TONES[status]}
                data-testid={`swarm-agent-status-${agent.id}`}
                data-swarm-status={status}
              >
                {SWARM_STATUS_LABELS[status]}
              </StatusBadge>
              {agent.parentAgentId ? (
                <span className="truncate text-body-small text-muted">Sub-agent</span>
              ) : (
                <span className="truncate text-body-small text-muted">Main agent</span>
              )}
            </span>
          </button>
        );
      })}
    </div>
  );
}

export default SwarmAgentList;
