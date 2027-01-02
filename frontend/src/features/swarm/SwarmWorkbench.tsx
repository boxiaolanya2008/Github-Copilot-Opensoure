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

const SUMMARY_DOT_COLORS: Record<SwarmAgentStatus, string> = {
  idle: 'var(--true-color-gray, #8b949e)',
  running: 'var(--true-color-blue, #2f81f7)',
  done: 'var(--true-color-green, #2da44e)',
  error: 'var(--true-color-red, #cf222e)',
  aborted: 'var(--true-color-orange, #d29922)',
};

const STATUS_ORDER: SwarmAgentStatus[] = ['running', 'done', 'error', 'idle', 'aborted'];
const EMPTY_MESSAGES: readonly SwarmChatMessage[] = [];
const AGENT_ITEM_MAX_WIDTH = 280;

function roleLabelOf(agent: SwarmAgentItem): string | null {
  const role = (agent.role || agent.title || '').trim();
  if (!role) return null;
  const normalized = role.toLowerCase();
  if (normalized === 'agent' || normalized === 'sub-agent' || normalized === 'main-agent' || normalized === 'main agent') return null;
  return role;
}

function hasHtmlArtifact(messages: readonly SwarmChatMessage[]): boolean {
  for (const message of messages) {
    if (message.kind === 'tool' && /\.html?\b/i.test(message.content)) return true;
  }
  return false;
}

const NAV_TAB_BASE = 'inline-flex h-7 shrink-0 cursor-pointer items-center px-2 text-body-small font-semibold';
const NAV_TAB_ACTIVE = 'bg-control-transparent-selected text-default';
const NAV_TAB_IDLE = 'bg-transparent text-muted hover:bg-control-transparent-hover hover:text-default';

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
  const subAgentHasArtifact = hasHtmlArtifact(agentMessages);

  const overviewBand = (
    <section
      data-testid="swarm-overview-band"
      className="flex shrink-0 flex-col border-b border-muted"
      style={{
        background:
          'linear-gradient(135deg, color-mix(in srgb, var(--true-color-blue, #2f81f7) 9%, transparent), transparent 58%)',
      }}
    >
      <div className="flex h-10 min-w-0 items-center gap-2 px-3">
        <span
          data-testid="swarm-panel-title"
          className="min-w-0 max-w-64 shrink truncate text-body-ui font-semibold text-default"
        >
          {displayTitle}
        </span>
        <StatusBadge tone={SWARM_STATUS_TONES[swarmStatus]} data-testid="swarm-panel-status">
          {SWARM_STATUS_LABELS[swarmStatus]}
        </StatusBadge>
        <span data-testid="swarm-panel-agent-count" className="shrink-0 text-body-small text-muted">
          {agents.length} {agents.length === 1 ? 'agent' : 'agents'}
        </span>
        <span aria-hidden="true" className="h-4 w-px shrink-0" style={{ background: 'var(--border-color-muted)' }} />
        <div
          data-testid="swarm-panel-summary"
          className="flex min-w-0 flex-1 items-center gap-3 overflow-x-auto text-body-small text-muted"
          style={{ scrollbarWidth: 'none' }}
        >
          {STATUS_ORDER.map((status) => (
            <span
              key={status}
              data-testid={`swarm-panel-count-${status}`}
              data-status={status}
              title={SWARM_STATUS_LABELS[status]}
              aria-label={`${SWARM_STATUS_LABELS[status]} ${counts[status]}`}
              className="inline-flex shrink-0 items-center gap-1"
            >
              <span
                aria-hidden="true"
                className="inline-block shrink-0 rounded-full"
                style={{ width: 6, height: 6, background: SUMMARY_DOT_COLORS[status] }}
              />
              <span className="font-semibold text-default">{counts[status]}</span>
            </span>
          ))}
        </div>
        <button
          type="button"
          data-testid="swarm-stop"
          disabled={!swarmId}
          onClick={() => {
            if (swarmId) void swarmActions.abortSwarm(swarmId).catch(() => {});
          }}
          className="inline-flex h-7 shrink-0 cursor-pointer items-center justify-center rounded-small px-2 text-body-small font-semibold text-danger hover:bg-control-transparent-hover"
        >
          Stop swarm
        </button>
      </div>
      <div
        data-testid="swarm-agent-strip"
        role="listbox"
        aria-label="Swarm agents"
        className="flex min-w-0 items-stretch overflow-x-auto border-t border-muted"
        style={{ scrollbarWidth: 'none' }}
      >
        {tree.length === 0 ? (
          <span className="px-3 py-2 text-body-small text-muted">No agents yet</span>
        ) : (
          tree.map(({ agent, depth }) => {
            const active = agent.id === effectiveSelectedId;
            const status = agentStatusOf(agent.status);
            const role = roleLabelOf(agent);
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
                  'flex min-w-0 shrink-0 cursor-pointer flex-col gap-1 px-3 py-2 text-left text-default transition-colors',
                  active ? 'bg-transparent' : 'bg-transparent hover:bg-control-transparent-hover',
                )}
                style={{
                  maxWidth: AGENT_ITEM_MAX_WIDTH,
                  marginLeft: Math.min(depth, 3) * 10,
                  ...(active
                    ? {
                        background:
                          'linear-gradient(90deg, color-mix(in srgb, var(--true-color-blue, #2f81f7) 12%, transparent), transparent)',
                        boxShadow: 'inset 2px 0 0 var(--true-color-blue, #2f81f7)',
                      }
                    : {}),
                }}
              >
                <span className="flex min-w-0 items-center gap-1">
                  <span
                    aria-hidden="true"
                    data-testid={`swarm-agent-status-dot-${agent.id}`}
                    className={cn('size-2 shrink-0 rounded-full', STATUS_DOT_CLASSES[status])}
                  />
                  <span className="min-w-0 truncate text-body-ui font-semibold">{agent.name}</span>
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
                  {role ? (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="min-w-0 truncate">{role}</span>
                    </>
                  ) : null}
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
    </section>
  );

  const subAgentPane = selectedSubAgent ? (
    <div
      data-testid="swarm-agent-result"
      data-agent-id={selectedSubAgent.id}
      className="flex min-h-0 min-w-0 flex-1 flex-col"
    >
      <header
        className="flex shrink-0 flex-col gap-1 border-b border-muted px-3 py-1"
        style={{
          background:
            'linear-gradient(90deg, color-mix(in srgb, var(--true-color-blue, #2f81f7) 6%, transparent), transparent 65%)',
        }}
      >
        <div className="flex min-w-0 items-center gap-2">
          <button
            type="button"
            data-testid="swarm-agent-chat-back-to-main"
            onClick={() => selectAgent(null)}
            className="inline-flex h-7 shrink-0 cursor-pointer items-center gap-1 rounded-small px-2 text-body-small text-muted hover:bg-control-transparent-hover hover:text-default"
          >
            Back to main chat
          </button>
          <span className="min-w-0 flex-1 truncate text-body-ui font-semibold text-default">{selectedSubAgent.name}</span>
          <span className="min-w-0 shrink truncate text-body-small text-muted">
            {roleLabelOf(selectedSubAgent) ?? (selectedSubAgent.parentAgentId ? 'Sub-agent' : 'Main agent')}
          </span>
          <StatusBadge tone={SWARM_STATUS_TONES[agentStatusOf(selectedSubAgent.status)]}>
            {SWARM_STATUS_LABELS[agentStatusOf(selectedSubAgent.status)]}
          </StatusBadge>
        </div>
        <ErrorReason agent={selectedSubAgent} testId={`swarm-agent-detail-error-${selectedSubAgent.id}`} />
      </header>
      <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
        <div
          data-testid="swarm-artifact-slot"
          data-has-artifact={subAgentHasArtifact ? 'true' : 'false'}
          className={cn('flex min-w-0 flex-col overflow-hidden', subAgentHasArtifact ? 'min-h-0 flex-1' : 'shrink-0')}
          style={subAgentHasArtifact ? undefined : { borderBottom: '1px solid var(--border-color-muted)' }}
        >
          <SwarmArtifactPreview
            sessionId={isSwarmAgent(selectedSubAgent) ? selectedSubAgent.sessionId || null : null}
            workspaceId={selectedWorkspaceId}
            agentName={selectedSubAgent.name}
            className={cn('min-w-0', subAgentHasArtifact ? 'min-h-0 flex-1' : 'shrink-0')}
          />
        </div>
        <div
          className={cn(
            'flex min-h-0 min-w-0 flex-col overflow-hidden border-t border-muted',
            subAgentHasArtifact ? 'max-h-72 shrink-0' : 'flex-1',
          )}
        >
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
          className={cn(NAV_TAB_BASE, activeTab === 'chat' ? NAV_TAB_ACTIVE : NAV_TAB_IDLE)}
        >
          Chat
        </button>
        <button
          type="button"
          role="tab"
          data-testid="swarm-nav-graph"
          aria-selected={activeTab === 'graph'}
          onClick={() => changeTab('graph')}
          className={cn(NAV_TAB_BASE, activeTab === 'graph' ? NAV_TAB_ACTIVE : NAV_TAB_IDLE)}
        >
          Flow graph
        </button>
      </nav>
      {overviewBand}
      <div className="flex min-h-0 min-w-0 flex-1">
        {activeTab === 'graph' ? (
          <div
            data-testid="swarm-graph-view"
            className="flex min-h-0 min-w-0 flex-1 flex-col overflow-auto"
            style={{
              background:
                'radial-gradient(circle at 15% 0%, color-mix(in srgb, var(--true-color-blue, #2f81f7) 6%, transparent), transparent 60%)',
            }}
          >
            <SwarmGraph
              graph={graph}
              className="min-h-0 flex-1"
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
              <div className="flex shrink-0 items-center gap-2 border-b border-muted px-3 py-1">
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
