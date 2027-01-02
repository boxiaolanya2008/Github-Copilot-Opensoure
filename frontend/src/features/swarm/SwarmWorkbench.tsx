import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { cn, StatusBadge } from '@/components/ui';
import { swarmActions, useSwarmStore } from '@/stores/swarmStore';
import type { SwarmAgent } from './api';
import { SwarmArtifactPreview } from './SwarmArtifactPreview';
import { SwarmAgentChat, type SwarmChatMessage } from './SwarmAgentChat';
import {
  buildSwarmAgentTree,
  SWARM_STATUS_LABELS,
  SWARM_STATUS_TONES,
  type SwarmAgentItem,
  type SwarmAgentStatus,
} from './SwarmAgentList';
import { SwarmGraph } from './SwarmGraph';
import type { SwarmGraphData } from './swarmLayout';

export type SwarmWorkbenchTab = 'chat' | 'graph';

export interface SwarmWorkbenchProps {
  sessionId: string;
  swarmId: string | null;
  workspaceId?: string | null;
  title?: string;
  tab: SwarmWorkbenchTab;
  onTabChange?: (tab: SwarmWorkbenchTab) => void;
  selectedAgentId: string | null;
  onSelectAgent?: (agentId: string | null) => void;
  mainChat: ReactNode;
  className?: string;
}

const STATUS_DOT_CLASSES: Record<SwarmAgentStatus, string> = {
  idle: 'bg-neutral-muted',
  running: 'bg-accent-emphasis',
  done: 'bg-success-emphasis',
  error: 'bg-danger-emphasis',
  aborted: 'bg-neutral-muted',
};

const INDENT_CLASSES = ['', 'pl-4', 'pl-8', 'pl-12'];
const STATUS_ORDER: SwarmAgentStatus[] = ['running', 'done', 'error', 'idle', 'aborted'];
const EMPTY_MESSAGES: readonly SwarmChatMessage[] = [];

function indentClassOf(depth: number): string {
  return INDENT_CLASSES[Math.min(depth, INDENT_CLASSES.length - 1)];
}

function isSwarmAgent(item: SwarmAgentItem | SwarmAgent): item is SwarmAgent {
  return typeof (item as SwarmAgent).swarmId === 'string';
}

function graphFromAgents(agents: readonly SwarmAgentItem[]): SwarmGraphData {
  const tree = buildSwarmAgentTree(agents);
  return {
    nodes: tree.map(({ agent, depth }) => ({
      id: agent.id,
      name: agent.name,
      role: agent.role || agent.title || 'Agent',
      status: agent.status,
      depth,
      parentAgentId: agent.parentAgentId ?? null,
    })),
    edges: agents
      .filter((agent) => agent.parentAgentId)
      .map((agent) => ({ from: agent.parentAgentId as string, to: agent.id })),
  };
}

function agentStatusOf(status: unknown): SwarmAgentStatus {
  return typeof status === 'string' && status in SWARM_STATUS_LABELS ? (status as SwarmAgentStatus) : 'idle';
}

function ErrorReason({ agent, testId }: { agent: SwarmAgentItem; testId: string }) {
  if (agent.status !== 'error') return null;
  const reason = (agent.lastMessage ?? '').trim() || 'Agent stopped with an error.';
  return (
    <span data-testid={testId} className="block min-w-0 break-words text-body-small text-danger">
      {reason}
    </span>
  );
}

export function SwarmWorkbench({
  sessionId,
  swarmId,
  workspaceId,
  title,
  tab,
  onTabChange,
  selectedAgentId,
  onSelectAgent,
  mainChat,
  className,
}: SwarmWorkbenchProps) {
  const allAgents = useSwarmStore((state) => state.agents);
  const swarms = useSwarmStore((state) => state.swarms);
  const messagesByAgent = useSwarmStore((state) => state.messagesByAgent);
  const graphBySwarm = useSwarmStore((state) => state.graphBySwarm);
  const storeActiveAgentId = useSwarmStore((state) => state.activeAgentId);

  const [localTab, setLocalTab] = useState<SwarmWorkbenchTab>(tab);
  useEffect(() => setLocalTab(tab), [tab]);
  const activeTab = onTabChange ? tab : localTab;
  const changeTab = (next: SwarmWorkbenchTab) => {
    setLocalTab(next);
    onTabChange?.(next);
  };

  const agents = useMemo(
    () =>
      swarmId
        ? (Object.values(allAgents).filter((agent) => agent.swarmId === swarmId) as unknown as SwarmAgentItem[])
        : [],
    [allAgents, swarmId],
  );
  const swarm = swarmId ? swarms[swarmId] ?? null : null;
  const graph = useMemo<SwarmGraphData>(() => {
    const stored = swarmId ? graphBySwarm[swarmId] : undefined;
    return stored ?? graphFromAgents(agents);
  }, [graphBySwarm, swarmId, agents]);

  const effectiveSelectedId = selectedAgentId ?? storeActiveAgentId ?? null;
  const selectedAgent = effectiveSelectedId
    ? agents.find((agent) => agent.id === effectiveSelectedId) ?? null
    : null;
  const selectedSubAgent = selectedAgent && selectedAgent.parentAgentId ? selectedAgent : null;

  const runningCount = agents.filter((agent) => agent.status === 'running').length;
  const swarmStatus = agentStatusOf(swarm?.status ?? (runningCount > 0 ? 'running' : 'idle'));
  const counts: Record<SwarmAgentStatus, number> = { running: 0, done: 0, error: 0, idle: 0, aborted: 0 };
  for (const agent of agents) counts[agentStatusOf(agent.status)] += 1;

  const tree = useMemo(() => buildSwarmAgentTree(agents), [agents]);
  const displayTitle = title || swarm?.title || swarm?.prompt || 'Swarm';

  const selectAgent = (agentId: string | null) => {
    if (swarmId) swarmActions.selectAgent(swarmId, agentId);
    onSelectAgent?.(agentId);
  };

  const selectedWorkspaceId = workspaceId ?? null;
  const agentMessages = selectedSubAgent
    ? ((messagesByAgent[selectedSubAgent.id] ?? EMPTY_MESSAGES) as readonly SwarmChatMessage[])
    : EMPTY_MESSAGES;

  const sidebar = (
    <aside
      data-testid="swarm-overview-sidebar"
      className="flex h-full min-h-0 w-60 shrink-0 flex-col border-r border-muted bg-default"
    >
      <header className="flex shrink-0 flex-col gap-2 border-b border-muted p-2">
        <div className="flex min-w-0 items-center gap-2">
          <span
            data-testid="swarm-panel-title"
            className="min-w-0 flex-1 truncate text-body-ui font-semibold text-default"
          >
            {displayTitle}
          </span>
          <StatusBadge tone={SWARM_STATUS_TONES[swarmStatus]} data-testid="swarm-panel-status">
            {SWARM_STATUS_LABELS[swarmStatus]}
          </StatusBadge>
        </div>
        <div className="flex min-w-0 items-center gap-2">
          <span data-testid="swarm-panel-agent-count" className="min-w-0 flex-1 truncate text-body-small text-muted">
            {agents.length} {agents.length === 1 ? 'agent' : 'agents'}
          </span>
          <button
            type="button"
            data-testid="swarm-stop"
            disabled={!swarmId}
            onClick={() => {
              if (swarmId) void swarmActions.abortSwarm(swarmId).catch(() => {});
            }}
            className="inline-flex h-8 shrink-0 cursor-pointer items-center justify-center rounded-small bg-control-transparent-selected px-2 text-body-small font-semibold text-danger hover:bg-control-transparent-hover"
          >
            Stop swarm
          </button>
        </div>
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
      <div
        data-testid="swarm-agent-strip"
        role="listbox"
        aria-label="Swarm agents"
        className="flex min-h-0 min-w-0 flex-1 flex-col gap-1 overflow-y-auto p-1"
      >
        {tree.length === 0 ? (
          <span className="p-2 text-body-small text-muted">No agents yet</span>
        ) : (
          tree.map(({ agent, depth }) => {
            const active = agent.id === effectiveSelectedId;
            const status = agentStatusOf(agent.status);
            const role = agent.role || agent.title || 'Agent';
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
                onClick={() => {
                  changeTab('chat');
                  selectAgent(agent.parentAgentId ? agent.id : null);
                }}
                className={cn(
                  'flex w-full min-w-0 shrink-0 cursor-pointer flex-col gap-1 rounded-medium py-1 pr-2 pl-2 text-left text-default transition-colors',
                  indentClassOf(depth),
                  active ? 'bg-control-transparent-selected' : 'bg-transparent hover:bg-control-transparent-hover',
                )}
              >
                <span className="flex min-w-0 items-center gap-1">
                  <span
                    aria-hidden="true"
                    data-testid={`swarm-agent-status-dot-${agent.id}`}
                    className={cn('size-2 shrink-0 rounded-full', STATUS_DOT_CLASSES[status])}
                  />
                  <span className="min-w-0 flex-1 truncate text-body-ui font-semibold">{agent.name}</span>
                  <StatusBadge
                    tone={SWARM_STATUS_TONES[status]}
                    data-testid={`swarm-agent-status-${agent.id}`}
                    data-swarm-status={status}
                  >
                    {SWARM_STATUS_LABELS[status]}
                  </StatusBadge>
                </span>
                <span className="flex min-w-0 items-center gap-1 text-body-small text-muted">
                  <span className="shrink-0">{agent.parentAgentId ? 'Sub-agent' : 'Main agent'}</span>
                  <span className="min-w-0 truncate">{role}</span>
                  {agent.modelId ? (
                    <span
                      data-testid={`swarm-agent-model-${agent.id}`}
                      className="min-w-0 shrink truncate text-body-small text-muted"
                    >
                      {agent.modelId}
                    </span>
                  ) : null}
                </span>
                {agent.status === 'error' ? (
                  <ErrorReason agent={agent} testId={`swarm-agent-error-${agent.id}`} />
                ) : agent.lastMessage ? (
                  <span
                    data-testid={`swarm-agent-last-message-${agent.id}`}
                    className="min-w-0 truncate text-body-small text-muted"
                  >
                    {agent.lastMessage}
                  </span>
                ) : null}
              </button>
            );
          })
        )}
      </div>
    </aside>
  );

  const subAgentPane = selectedSubAgent ? (
    <div
      data-testid="swarm-agent-result"
      data-agent-id={selectedSubAgent.id}
      className="flex min-h-0 min-w-0 flex-1 flex-col"
    >
      <header className="flex shrink-0 flex-col gap-1 border-b border-muted p-2">
        <div className="flex min-w-0 items-center gap-2">
          <button
            type="button"
            data-testid="swarm-agent-chat-back-to-main"
            onClick={() => selectAgent(null)}
            className="inline-flex h-7 shrink-0 cursor-pointer items-center gap-1 rounded-small border border-muted bg-default px-2 text-body-small text-default hover:bg-control-transparent-hover"
          >
            Back to main chat
          </button>
          <span className="min-w-0 flex-1 truncate text-body-ui font-semibold text-default">{selectedSubAgent.name}</span>
          <span className="min-w-0 shrink truncate text-body-small text-muted">
            {selectedSubAgent.role || selectedSubAgent.title || 'Agent'}
          </span>
          <StatusBadge tone={SWARM_STATUS_TONES[agentStatusOf(selectedSubAgent.status)]}>
            {SWARM_STATUS_LABELS[agentStatusOf(selectedSubAgent.status)]}
          </StatusBadge>
        </div>
        <ErrorReason agent={selectedSubAgent} testId={`swarm-agent-detail-error-${selectedSubAgent.id}`} />
      </header>
      <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
        <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
          <SwarmArtifactPreview
            sessionId={isSwarmAgent(selectedSubAgent) ? selectedSubAgent.sessionId || null : null}
            workspaceId={selectedWorkspaceId}
            agentName={selectedSubAgent.name}
            className="min-h-0 min-w-0 flex-1"
          />
        </div>
        <div className="flex max-h-72 min-h-0 min-w-0 shrink-0 flex-col overflow-hidden border-t border-muted">
          <SwarmAgentChat
            agent={selectedSubAgent}
            agents={agents}
            messages={agentMessages}
            onSendMessage={(agentId, text) => {
              if (!swarmId) return;
              void swarmActions.sendMessage(swarmId, text, { toAgentId: agentId }).catch(() => {});
            }}
          />
        </div>
      </div>
    </div>
  ) : null;

  const agentFocus = selectedAgent && !selectedSubAgent ? selectedAgent : null;

  return (
    <div
      data-testid="swarm-workbench"
      data-swarm-id={swarmId ?? undefined}
      data-session-id={sessionId}
      className={cn('flex h-full min-h-0 min-w-0 flex-1 flex-col', className)}
    >
      <nav
        role="tablist"
        aria-label="Swarm view"
        data-testid="swarm-navbar"
        className="flex h-9 shrink-0 items-center gap-1 border-b border-muted px-2"
      >
        <button
          type="button"
          role="tab"
          data-testid="swarm-nav-chat"
          aria-selected={activeTab === 'chat'}
          onClick={() => changeTab('chat')}
          className={cn(
            'inline-flex h-7 shrink-0 cursor-pointer items-center rounded-small px-2 text-body-small font-semibold',
            activeTab === 'chat'
              ? 'bg-control-transparent-selected text-default'
              : 'bg-transparent text-muted hover:bg-control-transparent-hover hover:text-default',
          )}
        >
          Chat
        </button>
        <button
          type="button"
          role="tab"
          data-testid="swarm-nav-graph"
          aria-selected={activeTab === 'graph'}
          onClick={() => changeTab('graph')}
          className={cn(
            'inline-flex h-7 shrink-0 cursor-pointer items-center rounded-small px-2 text-body-small font-semibold',
            activeTab === 'graph'
              ? 'bg-control-transparent-selected text-default'
              : 'bg-transparent text-muted hover:bg-control-transparent-hover hover:text-default',
          )}
        >
          Flow graph
        </button>
      </nav>
      <div className="flex min-h-0 min-w-0 flex-1">
        {sidebar}
        {activeTab === 'graph' ? (
          <div
            data-testid="swarm-graph-view"
            className="min-h-0 min-w-0 flex-1 overflow-auto p-2"
          >
            <SwarmGraph
              graph={graph}
              activeAgentId={effectiveSelectedId}
              onSelectAgent={(agentId) => {
                const agent = agents.find((entry) => entry.id === agentId);
                selectAgent(agent && agent.parentAgentId ? agentId : null);
              }}
            />
          </div>
        ) : selectedSubAgent ? (
          subAgentPane
        ) : (
          <div data-testid="swarm-main-pane" className="flex min-h-0 min-w-0 flex-1 flex-col">
            {agentFocus ? (
              <div className="flex shrink-0 items-center gap-2 border-b border-muted px-2 py-1">
                <span className="min-w-0 flex-1 truncate text-body-small text-muted">
                  {agentFocus.name} · {agentFocus.role || agentFocus.title || 'Agent'} ·{' '}
                  {SWARM_STATUS_LABELS[agentStatusOf(agentFocus.status)]}
                </span>
                <ErrorReason agent={agentFocus} testId={`swarm-agent-detail-error-${agentFocus.id}`} />
              </div>
            ) : null}
            {mainChat}
          </div>
        )}
      </div>
    </div>
  );
}

export default SwarmWorkbench;
