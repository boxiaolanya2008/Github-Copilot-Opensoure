import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import {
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

const CANVAS_ICON_BY_ID: Record<string, string> = {
  browser: '/canvas-icons/browser.png',
  terminal: '/canvas-icons/terminal.png',
  gists: '/canvas-icons/gists.png',
  editor: '/canvas-icons/editor.png',
  word: '/canvas-icons/word.svg',
  excel: '/canvas-icons/excel.svg',
  powerpoint: '/canvas-icons/powerpoint.svg',
};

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

function ReloadIcon() {
  return (
    <svg aria-hidden="true" width="16" height="16" viewBox="0 0 16 16" fill="currentColor">
      <path d="M1.705 8.005a.75.75 0 0 1 .834.656 5.5 5.5 0 0 0 9.592 2.97l-1.204-1.204a.25.25 0 0 1 .177-.427h3.646a.25.25 0 0 1 .25.25v3.646a.25.25 0 0 1-.427.177l-1.38-1.38A7.002 7.002 0 0 1 1.05 8.84a.75.75 0 0 1 .656-.834ZM8 2.5a5.487 5.487 0 0 0-4.131 1.869l1.204 1.204A.25.25 0 0 1 4.896 6H1.25A.25.25 0 0 1 1 5.75V2.104a.25.25 0 0 1 .427-.177l1.38 1.38A7.002 7.002 0 0 1 14.95 7.16a.75.75 0 0 1-1.49.178A5.5 5.5 0 0 0 8 2.5Z" />
    </svg>
  );
}

function CloseIcon() {
  return (
    <svg aria-hidden="true" width="16" height="16" viewBox="0 0 16 16" fill="currentColor">
      <path d="M3.72 3.72a.75.75 0 0 1 1.06 0L8 6.94l3.22-3.22a.749.749 0 0 1 1.275.326.749.749 0 0 1-.215.734L9.06 8l3.22 3.22a.749.749 0 0 1-.326 1.275.749.749 0 0 1-.734-.215L8 9.06l-3.22 3.22a.751.751 0 0 1-1.042-.018.751.751 0 0 1-.018-1.042L6.94 8 3.72 4.78a.75.75 0 0 1 0-1.06Z" />
    </svg>
  );
}

function SparkleIcon() {
  return (
    <svg aria-hidden="true" width="16" height="16" viewBox="0 0 16 16" fill="currentColor">
      <path d="M8 0a.75.75 0 0 1 .75.75v3a.75.75 0 0 1-1.5 0v-3A.75.75 0 0 1 8 0Zm0 11.5a.75.75 0 0 1 .75.75v3a.75.75 0 0 1-1.5 0v-3a.75.75 0 0 1 .75-.75ZM0 8a.75.75 0 0 1 .75-.75h3a.75.75 0 0 1 0 1.5h-3A.75.75 0 0 1 0 8Zm11.5 0a.75.75 0 0 1 .75-.75h3a.75.75 0 0 1 0 1.5h-3a.75.75 0 0 1-.75-.75Z" />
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
  const artwork = resolveBuiltinArtwork({ scope: 'builtin', canvasId: canvas.canvasId });
  const icon = artwork?.icon ?? CANVAS_ICON_BY_ID[canvas.canvasId];
  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-hidden bg-default" data-builtin-canvas={canvas.canvasId}>
      {canvas.url ? (
        <iframe key={`${canvas.url}\n${canvas.reloadRevision ?? 0}`} title={canvas.title} src={canvas.url} className="h-full w-full border-0" />
      ) : (
        <div className="flex min-h-0 flex-1 flex-col items-center justify-center gap-3 p-6 text-center">
          {icon ? <img src={icon} alt="" draggable={false} className="size-12 shrink-0 object-contain" /> : null}
          <p className="max-w-lg text-title-small font-semibold text-default">{canvas.title}</p>
          <p className="max-w-lg text-body-ui text-muted" data-selectable="true">
            {canvas.title}
          </p>
        </div>
      )}
    </div>
  );
}

export function AppCanvasView({ instanceId, isVisible = true, mode = 'route', hostHeader = false }: AppCanvasViewProps) {
  const navigate = useNavigate();
  const instance = useCanvasInstance(instanceId);
  const [loading, setLoading] = useState(true);

  const title = instance?.title ?? 'App canvas';
  const label = canvasLoadingLabel(title, 'loading');
  const embedded = mode === 'embedded';
  const isWindow = mode === 'window';
  const testId = embedded ? 'app-canvas-surface' : isWindow ? 'app-canvas-window' : 'app-canvas-view';

  useEffect(() => {
    if (!instance) {
      setLoading(false);
      return;
    }
    setLoading(instance.status === 'opening' || !instance.url);
  }, [instance]);

  if (!instance) {
    const missing = (
      <div className="flex h-full min-w-0 flex-col items-center justify-center gap-3 p-6 text-center">
        <p className="max-w-lg text-body-ui text-muted" data-selectable="true">
          {CANVAS_ERROR_MESSAGES.notOpen}
        </p>
        <Button size="small" onClick={() => navigate('/')}>Close window</Button>
      </div>
    );
    return <div className={`flex h-full min-w-0 flex-col overflow-hidden ${isWindow ? '' : 'relative'}`} data-testid={testId}>{missing}</div>;
  }

  const builtin = instance.scope === 'builtin' || (isBuiltinCanvasId(instance.canvasId) && instance.extensionId === 'builtin');
  const artwork = resolveBuiltinArtwork({ scope: 'builtin', canvasId: instance.canvasId });
  const iconSrc = builtin ? artwork?.icon ?? CANVAS_ICON_BY_ID[instance.canvasId] : undefined;
  const titleIcon = iconSrc ? (
    <img src={iconSrc} alt="" draggable={false} className="size-4 shrink-0 rounded-small object-contain" />
  ) : (
    <svg aria-hidden="true" width="16" height="16" viewBox="0 0 16 16" fill="currentColor" className="shrink-0 text-muted">
      <path d="M4.75 3.5a.25.25 0 0 0-.25.25v9.5c0 .138.112.25.25.25h6.5a.25.25 0 0 0 .25-.25v-9.5a.25.25 0 0 0-.25-.25h-6.5ZM3 3.75C3 2.784 3.784 2 4.75 2h6.5c.966 0 1.75.784 1.75 1.75v9.5A1.75 1.75 0 0 1 11.25 15h-6.5A1.75 1.75 0 0 1 3 13.25v-9.5Z" />
    </svg>
  );

  const closeCanvas = () => {
    void canvasActions.closeCanvas(instance.instanceId);
    if (isWindow) window.close();
    else navigate('/');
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
      {hostHeader || isWindow ? titleIcon : null}
      <CanvasTitleMenu instanceId={instance.instanceId} title={title} icon={titleIcon} items={menuItems} />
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

  const unavailableMessage =
    instance.error ??
    (instance.status === 'unavailable' ? CANVAS_ERROR_MESSAGES.unavailable : null);

  const showSurface = !loading && !builtin && instance.status !== 'unavailable' && unavailableMessage === null;
  const showBuiltin = !loading && builtin && instance.status !== 'unavailable';

  return (
    <div className="flex h-full min-w-0 flex-col overflow-hidden" data-testid={testId}>
      {header}
      <div className="relative flex min-h-0 flex-1 flex-col overflow-hidden bg-default">
        {showBuiltin ? <BuiltinCanvasSurface canvas={instance} /> : null}
        {showSurface ? (
          <ExtensionCanvasView
            canvas={instance}
            isVisible={isVisible}
            showLoadingOverlay={false}
            onRetry={restartCanvas}
          />
        ) : null}
        {!showSurface && !showBuiltin ? (
          <div className="flex min-h-0 flex-1 flex-col items-center justify-center gap-3 p-6 text-center">
            <p className="max-w-lg text-body-ui text-muted" data-selectable="true">
              {unavailableMessage ?? (instance.status === 'closing' ? 'Closing canvas…' : CANVAS_ERROR_MESSAGES.unavailable)}
            </p>
            <div className="flex flex-wrap justify-center gap-2">
              <Button size="small" onClick={restartCanvas}>Try again</Button>
            </div>
          </div>
        ) : null}
        <CanvasLoadingOverlay loading={loading} label={label} immediateHide={!isVisible} />
      </div>
    </div>
  );
}

export default AppCanvasView;
