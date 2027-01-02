import {
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
  type PointerEvent,
} from 'react';
import {
  RIGHT_PANEL_DEFAULT_WIDTH,
  rightPanelStore,
  setRightPanelWidth,
  type RightPanelTab,
} from '@/stores/rightPanelStore';
import { ChangesTab } from './ChangesTab';
import { ContextTab } from './ContextTab';
import { FilesTab } from './FilesTab';
import { RightPanelIcon, type RightPanelIconName } from './icons';
import { TerminalTab } from './TerminalTab';
import { useRightPanel } from './useRightPanel';
import { useRightPanelContext } from './useRightPanelContext';
import { SwarmTab } from '@/features/swarm/SwarmDrawer';

export interface RightPanelProps {
  sessionId?: string;
  workspaceId?: string;
  className?: string;
  onClose?: () => void;
}

const TAB_ICONS: Record<RightPanelTab, RightPanelIconName> = {
  files: 'files',
  changes: 'changes',
  terminal: 'terminal',
  context: 'context',
};

export function RightPanel({ sessionId, workspaceId, className, onClose }: RightPanelProps) {
  const panel = useRightPanel();
  const context = useRightPanelContext({ sessionId, workspaceId, enabled: panel.isOpen });
  const cleanupRef = useRef<(() => void) | null>(null);
  const headingId = useId();
  const [swarmView, setSwarmView] = useState(false);

  useEffect(() => {
    if (!panel.isOpen) setSwarmView(false);
  }, [panel.isOpen]);

  useEffect(() => {
    return () => {
      cleanupRef.current?.();
      cleanupRef.current = null;
    };
  }, []);

  const startResize = useCallback((event: PointerEvent<HTMLDivElement>) => {
    if (event.button !== 0) return;
    event.preventDefault();
    const handle = event.currentTarget;
    const pointerId = event.pointerId;
    const startX = event.clientX;
    const startWidth = rightPanelStore.getState().width;
    try {
      handle.setPointerCapture(pointerId);
    } catch {
      // Pointer capture can fail when the pointer is already gone.
    }
    handle.setAttribute('data-panel-resize-active', '');
    document.body.setAttribute('data-panel-resizing', '');
    document.body.style.cursor = 'col-resize';
    document.body.style.userSelect = 'none';

    const onMove = (moveEvent: globalThis.PointerEvent) => {
      if (moveEvent.pointerId !== pointerId) return;
      const delta = startX - moveEvent.clientX;
      if (Math.abs(delta) < 2) return;
      setRightPanelWidth(startWidth + delta);
    };
    const finish = (upEvent?: globalThis.PointerEvent) => {
      if (upEvent && upEvent.pointerId !== pointerId) return;
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', finish);
      window.removeEventListener('pointercancel', finish);
      window.removeEventListener('blur', onBlur);
      try {
        if (handle.hasPointerCapture(pointerId)) handle.releasePointerCapture(pointerId);
      } catch {
        // Capture may already be released.
      }
      handle.removeAttribute('data-panel-resize-active');
      document.body.removeAttribute('data-panel-resizing');
      document.body.style.cursor = '';
      document.body.style.userSelect = '';
      cleanupRef.current = null;
    };
    const onBlur = () => finish();
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', finish);
    window.addEventListener('pointercancel', finish);
    window.addEventListener('blur', onBlur);
    cleanupRef.current = () => finish();
  }, []);

  const handleResizeKeyDown = useCallback(
    (event: KeyboardEvent<HTMLDivElement>) => {
      const current = rightPanelStore.getState().width;
      const step = Math.max(1, Math.round(current * (event.shiftKey ? 0.05 : 0.01)));
      if (event.key === 'ArrowLeft') {
        event.preventDefault();
        setRightPanelWidth(current + step);
      } else if (event.key === 'ArrowRight') {
        event.preventDefault();
        setRightPanelWidth(current - step);
      }
    },
    [],
  );

  const resetPanelWidth = useCallback(() => {
    setRightPanelWidth(RIGHT_PANEL_DEFAULT_WIDTH);
  }, []);

  if (!panel.isOpen) return null;

  const signedIn = Boolean(context.account);
  const style: CSSProperties = panel.isNarrow
    ? { width: `min(100vw, ${panel.width}px)` }
    : { width: `${panel.width}px` };
  const rootClass = [
    'relative flex h-full min-h-0 shrink-0 flex-col bg-default',
    panel.isNarrow
      ? 'fixed inset-y-0 right-0 z-50 border-l border-muted shadow-[var(--shadow-floating-border-medium)]'
      : 'border-l border-muted',
    className,
  ]
    .filter(Boolean)
    .join(' ');

  const handleClose = () => {
    panel.close();
    onClose?.();
  };

  const renderTab = () => {
    if (swarmView) return <SwarmTab />;
    switch (panel.activeTab) {
      case 'files':
        return (
          <FilesTab
            workspace={context.workspace}
            signedIn={signedIn}
            contextLoading={context.loading}
            contextError={context.error}
            onRetryContext={context.refresh}
          />
        );
      case 'changes':
        return (
          <ChangesTab
            workspace={context.workspace}
            signedIn={signedIn}
            contextLoading={context.loading}
            contextError={context.error}
            onRetryContext={context.refresh}
          />
        );
      case 'terminal':
        return (
          <TerminalTab
            workspace={context.workspace}
            isActive={panel.isOpen && panel.activeTab === 'terminal'}
            signedIn={signedIn}
            contextLoading={context.loading}
            contextError={context.error}
            onRetryContext={context.refresh}
          />
        );
      case 'context':
        return (
          <ContextTab
            sessionId={context.sessionId}
            workspaceId={context.workspaceId}
            session={context.session}
            workspace={context.workspace}
            account={context.account}
            accountsLoaded={context.accountsLoaded}
            accountError={context.accountError}
            loading={context.loading}
            error={context.error}
            onRetry={context.refresh}
          />
        );
      default:
        return null;
    }
  };

  return (
    <>
      {panel.isNarrow ? (
        <div
          role="presentation"
          className="fixed inset-0 z-40 bg-[var(--background-color-overlay-backdrop)]"
          onClick={handleClose}
        />
      ) : null}
      <aside
        className={rootClass}
        style={style}
        data-testid="right-panel"
        data-layout="full-height-right-panel"
        data-f6-nav=""
        data-panel-tab={swarmView ? 'swarm' : panel.activeTab}
        aria-labelledby={headingId}
      >
        <h2 id={headingId} className="sr-only">
          Session
        </h2>
        <div
          role="separator"
          aria-orientation="vertical"
          aria-label="Resize session panel"
          aria-valuemin={panel.minWidth}
          aria-valuemax={panel.maxWidth}
          aria-valuenow={panel.width}
          tabIndex={0}
          data-panel-resize-handle=""
          onPointerDown={startResize}
          onKeyDown={handleResizeKeyDown}
          onDoubleClick={resetPanelWidth}
          className="absolute inset-y-0 left-0 z-10 w-[4px] cursor-col-resize touch-none hover:bg-control-transparent-hover focus-visible:bg-control-transparent-hover focus-visible:outline-none"
        />
        <div className="flex h-11 shrink-0 items-center gap-1 border-b border-muted pr-1 pl-2">
          <div
            role="tablist"
            aria-label="Session panel tabs"
            className="flex min-w-0 flex-1 items-center gap-0.5 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
            style={{ scrollbarWidth: 'none', msOverflowStyle: 'none' }}
          >
            {panel.tabs.map((tab) => {
              const selected = panel.activeTab === tab;
              return (
                <button
                  key={tab}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  title={panel.tabLabels[tab]}
                  onClick={() => {
                    setSwarmView(false);
                    panel.setActiveTab(tab);
                  }}
                  className={`inline-flex h-8 shrink-0 items-center gap-1.5 rounded-small px-2 text-body-ui ${
                    selected
                      ? 'bg-control-transparent-selected text-default'
                      : 'text-muted hover:bg-control-transparent-hover hover:text-default'
                  }`}
                >
                  <RightPanelIcon name={TAB_ICONS[tab]} size={16} className="shrink-0" />
                  <span className="truncate">{panel.tabLabels[tab]}</span>
                </button>
              );
            })}
            <button
              type="button"
              role="tab"
              data-testid="right-panel-swarm-tab"
              aria-selected={swarmView}
              title="Swarm"
              onClick={() => setSwarmView(true)}
              className={`inline-flex h-8 shrink-0 items-center gap-1.5 rounded-small px-2 text-body-ui ${
                swarmView
                  ? 'bg-control-transparent-selected text-default'
                  : 'text-muted hover:bg-control-transparent-hover hover:text-default'
              }`}
            >
              <RightPanelIcon name="context" size={16} className="shrink-0" />
              <span className="truncate">Swarm</span>
            </button>
          </div>
          <button
            type="button"
            aria-label="Close"
            title="Close"
            data-testid="right-panel-close"
            onClick={handleClose}
            className="inline-flex size-7 shrink-0 items-center justify-center rounded-small text-muted hover:bg-control-transparent-hover hover:text-default"
          >
            <RightPanelIcon name="close" size={16} />
          </button>
        </div>
        <div
          role="tabpanel"
          aria-label={swarmView ? 'Swarm' : panel.tabLabels[panel.activeTab]}
          className="min-h-0 flex-1 overflow-hidden"
        >
          {renderTab()}
        </div>
      </aside>
    </>
  );
}

export default RightPanel;
