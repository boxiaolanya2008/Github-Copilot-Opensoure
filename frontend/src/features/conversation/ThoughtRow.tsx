import { useState } from 'react';
import { ReasoningActivityRow } from './ReasoningBlock';
import { useSetting } from '@/stores/settingsStore';
import { REASONING_COLLAPSED_SETTING_KEY } from './reasoningVisibility';

export interface ThoughtRowProps {
  content: string;
  isActive?: boolean;
  startedAt?: string;
  completedAt?: string;
  durationMs?: number;
  thoughtMs?: number;
  defaultCollapsed?: boolean;
  announcementId?: string;
  createdAt?: string;
  shortcutLabel?: string;
}

export function ThoughtRow({
  content,
  isActive = false,
  startedAt,
  completedAt,
  durationMs,
  thoughtMs,
  defaultCollapsed,
  announcementId,
  createdAt,
  shortcutLabel,
}: ThoughtRowProps) {
  const settingCollapsed = useSetting<boolean>(REASONING_COLLAPSED_SETTING_KEY);
  const [localCollapsed, setLocalCollapsed] = useState<boolean | null>(null);
  const collapsed = localCollapsed ?? defaultCollapsed ?? settingCollapsed;
  const start = startedAt ?? createdAt;

  return (
    <div
      className="group/message flex w-full justify-start"
      data-testid="conversation-message-row"
      data-role="assistant"
      data-entities="reasoning"
    >
      <div className="group/reasoning-activity relative min-w-0 flex-1 flex flex-col gap-2">
        <div
          className="group-has-[[data-grouped-leading-reasoning]]/reasoning-activity:hidden"
          data-standalone-reasoning=""
          data-entities="reasoning"
        >
          <ReasoningActivityRow
            content={content}
            isActive={isActive}
            collapsed={collapsed}
            onCollapsedChange={setLocalCollapsed}
            startedAt={start}
            completedAt={completedAt}
            durationMs={durationMs}
            thoughtMs={thoughtMs}
            announcementId={announcementId}
            shortcutLabel={shortcutLabel}
          />
        </div>
      </div>
    </div>
  );
}

export default ThoughtRow;
