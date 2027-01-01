import { useMemo, useState, type KeyboardEvent } from 'react';
import { cn, StatusBadge } from '@/components/ui';
import { useMediaQuery } from '@/features/rightPanel/useRightPanel';
import {
  SWARM_STATUS_LABELS,
  SWARM_STATUS_TONES,
  SwarmAgentList,
  type SwarmAgentItem,
  type SwarmAgentStatus,
} from './SwarmAgentList';
import { SwarmAgentChat, type SwarmChatMessage } from './SwarmAgentChat';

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
  messagesByAgent?: Record<string, readonly SwarmChatMessage[]>;
  activeAgentId?: string | null;
  narrow?: boolean;
  onSelectAgent?: (agentId: string) => void;
  onSendMessage?: (agentId: string, text: string) => void;
  onBroadcast?: (text: string) => void;
  onStop?: () => void;
  className?: string;
}

const SWARM_NARROW_QUERY = '(max-width: 900px)';

function isAgentStatus(value: unknown): value is SwarmAgentStatus {
  return typeof value === 'string' && value in SWARM_STATUS_LABELS;
}

export function SwarmPanel({
  swarmId,
  swarm,
  agents = [],
  messagesByAgent = {},
  activeAgentId,
  narrow,
  onSelectAgent,
  onSendMessage,
  onBroadcast,
  onStop,
  className,
}: SwarmPanelProps) {
  const mediaNarrow = useMediaQuery(SWARM_NARROW_QUERY);
  const isNarrow = narrow ?? mediaNarrow;
  const [mobileView, setMobileView] = useState<'list' | 'chat'>('list');
  const [broadcastDraft, setBroadcastDraft] = useState('');

  const resolvedSwarmId = swarmId ?? swarm?.id ?? null;
  const activeAgent = useMemo(
    () => agents.find((agent) => agent.id === activeAgentId) ?? null,
    [agents, activeAgentId],
  );
  const runningCount = agents.filter((agent) => agent.status === 'running').length;
  const swarmStatus = isAgentStatus(swarm?.status) ? swarm.status : runningCount > 0 ? 'running' : 'idle';
  const title = swarm?.title || swarm?.prompt || 'Swarm';

  const handleSelect = (agentId: string) => {
    onSelectAgent?.(agentId);
    setMobileView('chat');
  };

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

  const showList = !isNarrow || mobileView === 'list';
  const showChat = !isNarrow || mobileView === 'chat';

  return (
    <section
      data-testid="swarm-panel"
      data-swarm-id={resolvedSwarmId}
      data-layout={isNarrow ? 'single' : 'split'}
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

      <div className="flex min-h-0 flex-1">
        {showList ? (
          <aside
            className={cn(
              'flex min-h-0 shrink-0 flex-col',
              isNarrow ? 'w-full' : 'w-60 border-r border-muted',
            )}
          >
            <SwarmAgentList agents={agents} activeAgentId={activeAgentId} onSelect={handleSelect} />
          </aside>
        ) : null}
        {showChat ? (
          <SwarmAgentChat
            agent={activeAgent}
            agents={agents}
            messages={activeAgentId ? messagesByAgent[activeAgentId] ?? [] : []}
            onSendMessage={onSendMessage}
            onBack={isNarrow ? () => setMobileView('list') : undefined}
          />
        ) : null}
      </div>
    </section>
  );
}

export default SwarmPanel;
