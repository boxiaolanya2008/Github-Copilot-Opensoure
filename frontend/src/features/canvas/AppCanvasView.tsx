import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  CANVAS_GALLERY_ROUTE_PATH,
  CANVAS_ERROR_MESSAGES,
  CANVAS_MENU_LABELS,
  appCanvasHeadingId,
  appCanvasPath,
  canvasLoadingLabel,
  canvasWindowPath,
  isBuiltinCanvasId,
  resolveBuiltinArtwork,
  type CanvasHostMode,
  type CanvasInstance,
} from '@shared/domain/canvases';
import { canvasActions, useCanvasInstance } from '@/stores/canvasStore';
import { CanvasLoadingOverlay } from './CanvasLoadingOverlay';
import { Button } from '@/components/ui';
import { ExtensionCanvasView } from './ExtensionCanvasView';
import { CanvasSurface } from './CanvasEditors';

export interface AppCanvasViewProps {
  instanceId: string;
  isVisible?: boolean;
  mode?: CanvasHostMode;
  hostHeader?: boolean;
  onLoadingStateChange?: (state: { loading: boolean; label: string; immediateHide: boolean }) => void;
}

interface TitleMenuItem {
  label: string;
  onSelect: () => void;
  danger?: boolean;
}

function BackIcon() {
  return (
    <svg aria-hidden="true" width="16" height="16" viewBox="0 0 16 16" fill="currentColor">
      <path d="M7.78 12.53a.75.75 0 0 1-1.06 0L2.47 8.28a.75.75 0 0 1 0-1.06l4.25-4.25a.75.75 0 0 1 1.06 1.06L4.81 7.25h8.44a.75.75 0 0 1 0 1.5H4.81l3.03 3.03a.75.75 0 0 1 0 1.06Z" />
    </svg>
  );
}

function WindowIcon() {
  return (
    <svg aria-hidden="true" width="16" height="16" viewBox="0 0 16 16" fill="currentColor">
      <path d="M4.75 3.5a.25.25 0 0 0-.25.25v9.5c0 .138.112.25.25.25h6.5a.25.25 0 0 0 .25-.25v-9.5a.25.25 0 0 0-.25-.25h-6.5ZM3 3.75C3 2.784 3.784 2 4.75 2h6.5c.966 0 1.75.784 1.75 1.75v9.5A1.75 1.75 0 0 1 11.25 15h-6.5A1.75 1.75 0 0 1 3 13.25v-9.5Z" />
    </svg>
  );
}

function CanvasTitleMenu({
  instanceId,
  title,
  icon,
  items,
}: {
  instanceId: string;
  title: string;
  icon: ReactNode;
  items: TitleMenuItem[];
}) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const headingId = appCanvasHeadingId(instanceId);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: MouseEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  return (
    <div className="flex min-w-0 flex-1 items-center" data-tauri-drag-region="">
      <h1 id={headingId} tabIndex={-1} className="sr-only outline-none">
        {title}
      </h1>
      <div ref={rootRef} className="relative flex min-w-0 max-w-full items-center">
        <button
          type="button"
          aria-haspopup="menu"
          aria-expanded={open}
          onClick={() => setOpen((value) => !value)}
          className="inline-flex min-w-0 max-w-full items-center gap-2 rounded-small px-1 py-0.5 text-left text-body-ui font-semibold text-default hover:bg-muted focus-visible:outline-2 focus-visible:outline-focus-default"
        >
          {icon}
          <span className="min-w-0 truncate text-body-medium font-medium">{title}</span>
          <svg aria-hidden="true" width="12" height="12" viewBox="0 0 12 12" fill="currentColor">
            <path d="M3.22 4.47a.75.75 0 0 1 1.06 0L6 6.19l1.72-1.72a.75.75 0 1 1 1.06 1.06L6.53 7.78a.75.75 0 0 1-1.06 0L3.22 5.53a.75.75 0 0 1 0-1.06Z" />
          </svg>
        </button>
        {open ? (
          <div
            role="menu"
            aria-label={title}
            className="absolute top-full left-0 z-popup mt-2.5 w-fit min-w-[200px] max-w-[min(300px,var(--available-width))] rounded-medium surface-floating py-1"
          >
            {items.map((item) => (
              <button
                key={item.label}
                type="button"
                role="menuitem"
                onClick={() => {
                  setOpen(false);
                  item.onSelect();
                }}
                className={`flex w-full items-center gap-2 px-2 py-1.5 text-left text-body-ui hover:bg-muted focus-visible:outline-2 focus-visible:outline-focus-default ${
                  item.danger ? 'text-danger' : 'text-default'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>
        ) : null}
      </div>
    </div>
  );
}

function BuiltinCanvasSurface({ canvas }: { canvas: CanvasInstance }) {
  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-hidden bg-default" data-builtin-canvas={canvas.canvasId}>
      <CanvasSurface canvas={canvas} />
    </div>
  );
}

export function AppCanvasView({ instanceId, isVisible = true, mode = 'route', hostHeader = false }: AppCanvasViewProps) {
  const navigate = useNavigate();
  const instance = useCanvasInstance(instanceId);
  const [loading, setLoading] = useState(true);

  const title = instance?.title ?? 'Canvas';
  const label = canvasLoadingLabel(title, 'loading');
  const embedded = mode === 'embedded';
  const isWindow = mode === 'window';
  const testId = embedded ? 'app-canvas-surface' : isWindow ? 'app-canvas-window' : 'app-canvas-view';

  useEffect(() => {
    if (!instance) {
      setLoading(true);
      return;
    }
    setLoading(instance.status === 'opening');
  }, [instance]);

  useEffect(() => {
    if (!instanceId) return;
    if (instance) return;
    void canvasActions.loadInstance(instanceId);
  }, [instanceId, instance]);

  if (!instance) {
    const missing = (
      <div className="flex h-full min-w-0 flex-col items-center justify-center gap-3 p-6 text-center" data-tauri-drag-region="">
        <p className="max-w-lg text-body-ui text-muted" data-selectable="true">
          {CANVAS_ERROR_MESSAGES.notOpen}
        </p>
        {isWindow ? (
          <Button size="small" onClick={() => window.close()}>
            {CANVAS_MENU_LABELS.closeWindow}
          </Button>
        ) : (
          <Button size="small" onClick={() => navigate(CANVAS_GALLERY_ROUTE_PATH)}>
            {CANVAS_MENU_LABELS.openCanvas}
          </Button>
        )}
      </div>
    );
    return <div className={`flex h-full min-w-0 flex-col overflow-hidden ${isWindow ? '' : 'relative'}`} data-testid={testId}>{missing}</div>;
  }

  const builtin = instance.scope === 'builtin' || (isBuiltinCanvasId(instance.canvasId) && instance.extensionId === 'builtin');
  const artwork = resolveBuiltinArtwork({ scope: 'builtin', canvasId: instance.canvasId });
  const iconSrc = builtin ? artwork?.icon : undefined;
  const iconClass = artwork?.iconTreatment === 'contained' ? 'shrink-0 object-contain' : 'shrink-0 object-cover rounded-small';
  const titleIcon = iconSrc ? (
    <img src={iconSrc} alt="" width={16} height={16} draggable={false} className={iconClass} />
  ) : (
    <svg aria-hidden="true" width="16" height="16" viewBox="0 0 16 16" fill="currentColor" className="shrink-0 text-muted">
      <path d="M4.75 3.5a.25.25 0 0 0-.25.25v9.5c0 .138.112.25.25.25h6.5a.25.25 0 0 0 .25-.25v-9.5a.25.25 0 0 0-.25-.25h-6.5ZM3 3.75C3 2.784 3.784 2 4.75 2h6.5c.966 0 1.75.784 1.75 1.75v9.5A1.75 1.75 0 0 1 11.25 15h-6.5A1.75 1.75 0 0 1 3 13.25v-9.5Z" />
    </svg>
  );

  const closeCanvas = () => {
    void canvasActions.closeCanvas(instance.instanceId);
    if (isWindow) window.close();
    else navigate(CANVAS_GALLERY_ROUTE_PATH);
  };

  const restartCanvas = () => {
    canvasActions.updateInstance(instance.instanceId, {
      status: 'ready',
      reloadRevision: (instance.reloadRevision ?? 0) + 1,
      error: undefined,
    });
  };

  const menuItems: TitleMenuItem[] = isWindow
    ? [
        {
          label: CANVAS_MENU_LABELS.backToMainWindow,
          onSelect: () => {
            navigate(appCanvasPath(instance.instanceId));
          },
        },
        { label: CANVAS_MENU_LABELS.startNewSession, onSelect: () => navigate('/new') },
        { label: CANVAS_MENU_LABELS.reloadCanvas, onSelect: restartCanvas },
        { label: CANVAS_MENU_LABELS.customize, onSelect: () => navigate('/settings') },
        { label: CANVAS_MENU_LABELS.closeWindow, onSelect: closeCanvas, danger: true },
      ]
    : [
        {
          label: CANVAS_MENU_LABELS.openInNewWindow,
          onSelect: () => {
            const target = canvasWindowPath(instance.instanceId);
            const opened = window.open(target, '_blank', 'width=1100,height=760');
            if (!opened) navigate(target);
          },
        },
        { label: CANVAS_MENU_LABELS.startNewSession, onSelect: () => navigate('/new') },
        { label: CANVAS_MENU_LABELS.restart, onSelect: restartCanvas },
        { label: CANVAS_MENU_LABELS.customize, onSelect: () => navigate('/settings') },
        { label: CANVAS_MENU_LABELS.closeCanvas, onSelect: closeCanvas, danger: true },
      ];

  const headerTint = (
    <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 -bottom-px -z-10 opacity-100 forced-colors:hidden" data-canvas-header-tint="">
      <div className="absolute inset-x-0 bottom-0 h-px bg-current/12 transition-opacity duration-150 ease-out motion-reduce:transition-none opacity-0" data-canvas-header-divider="" />
    </div>
  );

  const titleBlock = (
    <div className="flex min-w-0 flex-1 items-center gap-2" data-tauri-drag-region="">
      {isWindow ? (
        <button
          type="button"
          aria-label={CANVAS_MENU_LABELS.backToMainWindow}
          onClick={() => navigate(appCanvasPath(instance.instanceId))}
          className="inline-flex size-6 shrink-0 items-center justify-center rounded-small text-muted hover:bg-muted hover:text-default"
        >
          <BackIcon />
        </button>
      ) : null}
      {hostHeader || isWindow ? titleIcon : null}
      <CanvasTitleMenu instanceId={instance.instanceId} title={title} icon={titleIcon} items={menuItems} />
      {isWindow ? (
        <span className="inline-flex size-6 shrink-0 items-center justify-center text-muted" aria-hidden="true">
          <WindowIcon />
        </span>
      ) : null}
    </div>
  );

  const header = isWindow ? (
    <header
      className="relative isolate flex h-11 shrink-0 items-center border-b border-muted pr-3 pl-[calc(var(--traffic-light-padding)+4px)]"
      data-tauri-drag-region=""
      data-window-caption-padding=""
    >
      {headerTint}
      {titleBlock}
    </header>
  ) : mode === 'route' ? (
    <header className="relative isolate flex h-11 shrink-0 items-center pr-3 pl-3" data-f6-nav="" aria-label={`Canvas ${title}`}>
      {headerTint}
      {titleBlock}
    </header>
  ) : null;

  const unavailableMessage = instance.error ?? (instance.status === 'unavailable' ? CANVAS_ERROR_MESSAGES.unavailable : null);
  const showContent = !loading && !unavailableMessage && instance.status !== 'closing' && instance.status !== 'unavailable';

  return (
    <div className="flex h-full min-w-0 flex-col overflow-hidden" data-testid={testId}>
      {header}
      <div className="relative flex min-h-0 flex-1 flex-col overflow-hidden bg-default">
        {showContent && builtin ? <BuiltinCanvasSurface canvas={instance} /> : null}
        {showContent && !builtin ? (
          <ExtensionCanvasView
            canvas={instance}
            isVisible={isVisible}
            showLoadingOverlay={false}
            onRetry={restartCanvas}
          />
        ) : null}
        {!showContent ? (
          <div className="flex min-h-0 flex-1 flex-col items-center justify-center gap-3 p-6 text-center">
            <p className="max-w-lg text-body-ui text-muted" data-selectable="true">
              {unavailableMessage ?? (instance.status === 'closing' ? CANVAS_ERROR_MESSAGES.closing : CANVAS_ERROR_MESSAGES.unavailable)}
            </p>
            <div className="flex flex-wrap justify-center gap-2">
              <Button size="small" onClick={() => navigate(CANVAS_GALLERY_ROUTE_PATH)}>
                {CANVAS_MENU_LABELS.openCanvas}
              </Button>
            </div>
          </div>
        ) : null}
        <CanvasLoadingOverlay loading={loading} label={label} immediateHide={!isVisible} />
      </div>
    </div>
  );
}

export default AppCanvasView;
