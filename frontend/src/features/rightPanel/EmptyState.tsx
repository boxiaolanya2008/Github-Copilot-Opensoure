import type { ReactNode } from 'react';
import { RightPanelIcon, type RightPanelIconName } from './icons';

export const RIGHT_PANEL_ACTION_CLASS =
  'inline-flex h-7 shrink-0 items-center justify-center gap-1.5 rounded-medium border border-muted bg-control-transparent-rest px-2.5 text-body-ui text-default hover:bg-control-transparent-hover focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-focus-default';

const EMPTY_GLYPH_CLASS =
  'inline-flex size-9 items-center justify-center rounded-full bg-neutral-muted text-muted';

export interface RightPanelEmptyStateProps {
  icon?: RightPanelIconName;
  title: string;
  description?: string;
  showOpenWorkspace?: boolean;
  showConnectGitHub?: boolean;
  showSettings?: boolean;
  onRetry?: () => void;
  retryLabel?: string;
  children?: ReactNode;
}

export function RightPanelEmptyState({
  icon = 'workspace',
  title,
  description,
  showOpenWorkspace,
  showConnectGitHub,
  showSettings,
  onRetry,
  retryLabel = 'Retry',
  children,
}: RightPanelEmptyStateProps) {
  const hasActions = Boolean(showOpenWorkspace || showConnectGitHub || showSettings || onRetry || children);
  return (
    <div
      className="flex h-full min-h-0 w-full flex-col items-center justify-center gap-2 px-5 py-6 text-center"
      data-testid="right-panel-empty-state"
    >
      <span className={EMPTY_GLYPH_CLASS} aria-hidden="true">
        <RightPanelIcon name={icon} size={18} />
      </span>
      <div className="text-body-ui font-medium text-default">{title}</div>
      {description ? <p className="max-w-sm text-body-small text-muted">{description}</p> : null}
      {hasActions ? (
        <div className="mt-1 flex flex-wrap items-center justify-center gap-2">
          {showOpenWorkspace ? (
            <a href="/workspaces" className={RIGHT_PANEL_ACTION_CLASS}>
              Open workspace
            </a>
          ) : null}
          {showConnectGitHub ? (
            <a href="/onboarding" className={RIGHT_PANEL_ACTION_CLASS}>
              Connect GitHub
            </a>
          ) : null}
          {showSettings ? (
            <a href="/settings" className={RIGHT_PANEL_ACTION_CLASS}>
              Open settings
            </a>
          ) : null}
          {onRetry ? (
            <button type="button" onClick={onRetry} className={RIGHT_PANEL_ACTION_CLASS}>
              {retryLabel}
            </button>
          ) : null}
          {children}
        </div>
      ) : null}
    </div>
  );
}

export default RightPanelEmptyState;
