import { useState } from 'react';
import { useSetting } from '@/stores/settingsStore';
import { ReasoningActivityRow } from './ThoughtRow';
import { REASONING_COLLAPSED_SETTING_KEY } from './reasoningVisibility';
import type { ConversationMessage } from './types';

export { ReasoningActivityRow, type ReasoningActivityRowProps } from './ThoughtRow';
export { normalizeReasoningMarkdown, reasoningSummary } from './ThoughtRow';

function useReasoningCollapsed(defaultCollapsed?: boolean): [boolean, (collapsed: boolean) => void] {
  const settingCollapsed = useSetting<boolean>(REASONING_COLLAPSED_SETTING_KEY);
  const [localCollapsed, setLocalCollapsed] = useState<boolean | null>(null);
  return [localCollapsed ?? defaultCollapsed ?? settingCollapsed, setLocalCollapsed];
}

export interface ReasoningBlockProps {
  message: ConversationMessage;
  className?: string;
  treeLine?: boolean;
  treeLineClassName?: string;
}

function isReasoningMessage(message: ConversationMessage): boolean {
  return message.kind === 'thought' || message.kind === 'reasoning' || message.kind === 'thinking';
}

export function ReasoningBlock({ message, className, treeLine = false, treeLineClassName }: ReasoningBlockProps) {
  const [collapsed, setCollapsed] = useReasoningCollapsed();
  if (!isReasoningMessage(message)) return null;
  const isActive = message.status === 'streaming' || message.status === 'running';
  const startedAt = message.startedAt ?? message.createdAt;
  const announcementId = message.sessionId ? `${message.sessionId}::reasoning:${message.id}` : message.id;

  return (
    <div
      className={`group/message flex w-full justify-start ${className ?? ''}`.trim()}
      data-testid="conversation-message-row"
      data-role={message.role ?? 'assistant'}
      data-entities="reasoning"
    >
      <div className="group/reasoning-activity relative min-w-0 flex-1 flex flex-col gap-2">
        <div
          className="group-has-[[data-grouped-leading-reasoning]]/reasoning-activity:hidden"
          data-standalone-reasoning=""
          data-entities="reasoning"
        >
          <ReasoningActivityRow
            content={message.content}
            isActive={isActive}
            collapsed={collapsed}
            onCollapsedChange={setCollapsed}
            startedAt={startedAt}
            completedAt={message.completedAt}
            durationMs={message.durationMs}
            thoughtMs={message.thoughtMs}
            announcementId={announcementId}
            treeLine={treeLine}
            treeLineClassName={treeLineClassName}
          />
        </div>
      </div>
    </div>
  );
}

export default ReasoningBlock;
