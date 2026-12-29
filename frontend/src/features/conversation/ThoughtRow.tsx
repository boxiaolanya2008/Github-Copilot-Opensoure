import { useState } from 'react';
import { ThoughtBalloonIcon } from './icons';
import { MarkdownLite } from './MarkdownLite';
import { formatDurationMs, formatThoughtDuration, formatTimestamp } from './format';

const TRIGGER_CLASS =
  'flex w-full cursor-pointer items-center gap-2 text-left text-body-ui leading-body-ui text-muted hover:text-default';

function reasoningSummary(content: string): string {
  const line = content
    .split('\n')
    .map((entry) => entry.trim())
    .find((entry) => entry.length > 0);
  if (!line) return '';
  return line.length > 120 ? `${line.slice(0, 120)}…` : line;
}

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
}

export function ThoughtRow({
  content,
  isActive = false,
  startedAt,
  completedAt,
  durationMs,
  thoughtMs,
  defaultCollapsed = true,
  announcementId,
  createdAt,
}: ThoughtRowProps) {
  const [collapsed, setCollapsed] = useState(defaultCollapsed);
  const trimmed = content.trim();
  if (trimmed.length === 0 && !isActive) return null;

  const start = startedAt ?? createdAt;
  const label = isActive
    ? 'Thinking'
    : formatDurationMs(durationMs ?? thoughtMs) ?? formatThoughtDuration(start, completedAt);
  const summary = isActive && collapsed ? reasoningSummary(trimmed) : '';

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
          <div
            data-testid="assistant-reasoning-progress"
            data-a11y-chat-announcement="reasoning"
            data-a11y-announcement-id={announcementId}
            data-streaming={isActive ? '' : undefined}
          >
            <button
              type="button"
              data-disclosure-row-button=""
              data-testid="assistant-reasoning-toggle"
              aria-expanded={!collapsed}
              onClick={() => setCollapsed((value) => !value)}
              className={TRIGGER_CLASS}
            >
              <ThoughtBalloonIcon size={12} className="shrink-0 text-muted" />
              <span className="min-w-0 truncate">{label}</span>
              {summary ? (
                <>
                  <span className="shrink-0 text-disabled">·</span>
                  <span className="min-w-0 truncate text-disabled">{summary}</span>
                </>
              ) : null}
              {!isActive && start ? (
                <span className="ml-auto min-w-0 shrink-0 truncate text-caption text-muted">
                  {formatTimestamp(start)}
                </span>
              ) : null}
            </button>
            {!collapsed && trimmed.length > 0 ? (
              <div className="pb-1.5" data-testid="assistant-reasoning-body" data-selectable="true">
                <div className="ml-[6.5px] border-l border-muted pl-4">
                  <MarkdownLite
                    text={trimmed}
                    className="min-w-0 wrap-anywhere !text-body-medium !leading-[1.5] [&>*]:my-0 [&_li]:my-0 [&_ol]:my-0 [&_p]:my-0 [&_pre]:my-0 [&_ul]:my-0 text-body-ui leading-body-ui text-muted"
                  />
                </div>
              </div>
            ) : null}
          </div>
        </div>
      </div>
    </div>
  );
}

export default ThoughtRow;
