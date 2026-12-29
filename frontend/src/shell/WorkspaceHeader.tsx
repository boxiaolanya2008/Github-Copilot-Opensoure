import { ChevronDownIcon, PlayIcon } from './icons';
import { DEFAULT_SMALL_BUTTON_CLASS, WORKSPACE_HEADER_TITLE_BUTTON_CLASS } from './classes';

export interface WorkspaceHeaderProps {
  workspaceId: string;
  title: string;
  onRun?: () => void;
}

export function WorkspaceHeader({ title, onRun }: WorkspaceHeaderProps) {
  const displayTitle = title.trim() || 'New session';
  return (
    <header
      className="flex h-11 shrink-0 items-center"
      aria-label="Utility"
      data-testid="workspace-header"
      data-layout="full-height-right-panel"
      data-f6-nav=""
      tabIndex={-1}
      style={{ paddingRight: 'var(--wsp-actions-width, 0px)' }}
    >
      <div className="min-w-0 flex-1">
        <div
          className="flex h-11 shrink-0 items-center gap-2 pr-[var(--view-header-trailing-inset,12px)] pl-[var(--content-leading-inset)] @container group/header"
          data-content-leading-inset="true"
          data-tauri-drag-region="deep"
        >
          <div className="flex min-w-0 items-center gap-2 min-w-0">
            <h1 className="sr-only">{`Session: ${displayTitle}`}</h1>
            <button
              aria-label={`${displayTitle}, session actions`}
              data-session-information-trigger="true"
              type="button"
              tabIndex={0}
              aria-haspopup="menu"
              aria-expanded={false}
              className={WORKSPACE_HEADER_TITLE_BUTTON_CLASS}
              data-tauri-drag-region="false"
            >
              <div className="flex min-w-0 items-center gap-2 select-none" data-testid="workspace-title-trigger">
                <div className="min-w-0 truncate text-body-medium text-default">
                  <span className="font-medium">
                    <span aria-label={displayTitle}>{displayTitle}</span>
                  </span>
                </div>
              </div>
              <ChevronDownIcon
                size={12}
                className="ml-1 shrink-0 text-muted opacity-0 group-hover/view-title:opacity-100 group-focus-visible/view-title:opacity-100 group-aria-expanded/view-title:opacity-100 [@media(hover:none)]:opacity-100"
              />
            </button>
          </div>
          <div className="h-full min-w-0 flex-1" data-tauri-drag-region="true" />
          <div aria-hidden="true" className="hidden shrink-0 -ml-2" data-window-caption-spacer="true" />
        </div>
      </div>
      <div className="flex shrink-0 items-center pr-1">
        <div
          className="flex shrink-0 items-center gap-1"
          data-tauri-drag-region="false"
          data-testid="workspace-header-actions"
        >
          <button
            type="button"
            tabIndex={0}
            data-variant="default"
            data-size="small"
            aria-label="Run"
            aria-haspopup="dialog"
            aria-expanded={false}
            className={DEFAULT_SMALL_BUTTON_CLASS}
            onClick={onRun}
          >
            <span
              data-component="content"
              className="grid grid-flow-col items-center justify-center gap-1.5 w-full auto-cols-max"
            >
              <span
                className="flex items-center justify-center text-current"
                aria-hidden="true"
                data-component="leadingVisual"
              >
                <PlayIcon size={16} />
              </span>
            </span>
          </button>
        </div>
      </div>
    </header>
  );
}
