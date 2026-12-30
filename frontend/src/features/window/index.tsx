import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type MouseEvent, type ReactNode } from 'react';
import {
  applyWindowsCustomTitlebar,
  bootstrapWindowsCustomTitlebar,
  getCurrentWindow,
  getDesktopPlatform,
  initializeAppZoom,
  isDesktopRuntime,
  isMacOsPlatform,
  isWindowsPlatform,
  resetZoom,
  subscribeWindowFocusAndVisibility,
  syncWindowsCustomTitlebarColors,
  useTrafficLightPointerState,
  useZoomLevel,
  useZoomShortcuts,
  zoomIn,
  zoomOut,
  type ResizeDirection,
} from '@/lib/native';

interface CustomTitlebarBridge {
  platform?: string;
  toggleMaximize?: () => void;
}

interface CustomTitlebarWindow extends Window {
  copilotDesktop?: CustomTitlebarBridge;
}

const TITLEBAR_INTERACTIVE_SELECTOR =
  'button, a, input, textarea, select, label, [contenteditable="true"], [role="button"], [role="link"], [data-tauri-drag-region="false"]';

function getCustomTitlebarBridge(): CustomTitlebarBridge | null {
  if (typeof window === 'undefined') return null;
  return (window as CustomTitlebarWindow).copilotDesktop ?? null;
}

function isTitlebarInteractiveTarget(target: EventTarget | null): boolean {
  if (!(target instanceof Element)) return true;
  return Boolean(target.closest(TITLEBAR_INTERACTIVE_SELECTOR));
}

function isTitlebarDragRegionTarget(target: EventTarget | null): boolean {
  if (!(target instanceof Element)) return false;
  if (isTitlebarInteractiveTarget(target)) return false;
  const region = target.closest('[data-tauri-drag-region]');
  if (!region) return false;
  return region.getAttribute('data-tauri-drag-region') !== 'false';
}

function isTitlebarScrollbarHit(target: EventTarget | null, clientX: number, clientY: number): boolean {
  if (!(target instanceof HTMLElement) || typeof getComputedStyle !== 'function') return false;
  const style = getComputedStyle(target);
  const rect = target.getBoundingClientRect();
  const scrollsVertically = style.overflowY === 'auto' || style.overflowY === 'scroll';
  const scrollsHorizontally = style.overflowX === 'auto' || style.overflowX === 'scroll';
  if (scrollsVertically && clientX >= rect.left + target.clientWidth) return true;
  if (scrollsHorizontally && clientY >= rect.top + target.clientHeight) return true;
  return false;
}

function customTitlebarToggleAllowed(): boolean {
  const bridge = getCustomTitlebarBridge();
  if (bridge?.platform === 'darwin') return false;
  if (isMacOsPlatform()) return false;
  if (!isDesktopRuntime()) return false;
  if (typeof document === 'undefined') return false;
  return document.documentElement.hasAttribute('data-windows-custom-titlebar');
}

function toggleCustomTitlebarMaximize(): void {
  const bridge = getCustomTitlebarBridge();
  if (bridge && typeof bridge.toggleMaximize === 'function') {
    bridge.toggleMaximize();
    return;
  }
  void getCurrentWindow().toggleMaximize();
}

export function useCustomTitlebarDoubleClick(): void {
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onDoubleClick = (event: globalThis.MouseEvent) => {
      if (event.button !== 0 || event.defaultPrevented) return;
      if (!customTitlebarToggleAllowed()) return;
      if (isTitlebarScrollbarHit(event.target, event.clientX, event.clientY)) return;
      if (!isTitlebarDragRegionTarget(event.target)) return;
      event.preventDefault();
      toggleCustomTitlebarMaximize();
    };
    window.addEventListener('dblclick', onDoubleClick, true);
    return () => window.removeEventListener('dblclick', onDoubleClick, true);
  }, []);
}

const TRAFFIC_LIGHT_SIZE = 14;
const TRAFFIC_LIGHT_COLORS = {
  close: '#FF736A',
  minimize: '#FEBC2E',
  zoom: '#19C332',
} as const;
const TRAFFIC_LIGHT_PADDING = 'calc((44px * var(--zoom-level, 1) - 14px) / 2) 8px 7px 19px';
const CLOSE_GLYPH_PATH =
  'M8.8037 3.79584C9.19187 3.40304 9.82083 3.40299 10.209 3.79584C10.5971 4.1887 10.5971 4.82583 10.209 5.21869L8.40526 7.04388L10.1221 8.78119C10.5102 9.17405 10.5102 9.81117 10.1221 10.204C9.73388 10.5968 9.10493 10.5969 8.71678 10.204L6.99999 8.46576L5.28319 10.204C4.89502 10.5969 4.26511 10.5969 3.87694 10.204C3.48903 9.81119 3.48895 9.17399 3.87694 8.78119L5.59374 7.04291L3.791 5.21869C3.40284 4.82582 3.40284 4.1887 3.791 3.79584C4.17914 3.40318 4.80815 3.40316 5.19628 3.79584L6.99901 5.62103L8.8037 3.79584Z';
const ENTER_FULLSCREEN_GLYPH_PATH =
  'M10 9C10 9.55228 9.55228 10 9 10H5L10 5V9ZM9 4L4 9V5C4 4.44772 4.44772 4 5 4H9Z';
const EXIT_FULLSCREEN_GLYPH_PATH =
  'M12 7L7 12V8C7 7.44772 7.44772 7 8 7H12ZM7 6C7 6.55228 6.55228 7 6 7H2L7 2V6Z';

function readActiveTone(): 'dark' | 'light' {
  if (typeof document === 'undefined') return 'light';
  const declared = document.documentElement.dataset.themeTone ?? document.documentElement.dataset.theme;
  if (declared === 'dark' || declared === 'light') return declared;
  if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
    return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  }
  return 'light';
}

function useActiveTone(): 'dark' | 'light' {
  const [tone, setTone] = useState<'dark' | 'light'>(readActiveTone);
  useEffect(() => {
    if (typeof document === 'undefined') return;
    const update = () => setTone(readActiveTone());
    const observer = new MutationObserver(update);
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme-tone', 'data-theme'] });
    const media = typeof window.matchMedia === 'function' ? window.matchMedia('(prefers-color-scheme: dark)') : null;
    media?.addEventListener?.('change', update);
    return () => {
      observer.disconnect();
      media?.removeEventListener?.('change', update);
    };
  }, []);
  return tone;
}

function useWindowFocusState(): boolean {
  const [focused, setFocused] = useState(() => typeof document !== 'undefined' && document.hasFocus());
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const update = () => setFocused(document.hasFocus());
    const unsubscribe = subscribeWindowFocusAndVisibility(update);
    window.addEventListener('blur', update);
    return () => {
      unsubscribe();
      window.removeEventListener('blur', update);
    };
  }, []);
  return focused;
}

function useFullscreenState(): boolean {
  const [fullscreen, setFullscreen] = useState(() => typeof document !== 'undefined' && Boolean(document.fullscreenElement));
  useEffect(() => {
    if (typeof document === 'undefined') return;
    const update = () => setFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', update);
    return () => document.removeEventListener('fullscreenchange', update);
  }, []);
  return fullscreen;
}

interface TrafficLightButtonProps {
  color: string;
  isActive: boolean;
  inactiveColor: string;
  onClick: (event: MouseEvent<HTMLButtonElement>) => void;
  label: string;
  glyph: ReactNode;
  revealsColorOnHover?: boolean;
}

function TrafficLightButton({
  color,
  isActive,
  inactiveColor,
  onClick,
  label,
  glyph,
  revealsColorOnHover = true,
}: TrafficLightButtonProps) {
  const activeClass = isActive ? 'opacity-100' : revealsColorOnHover ? 'opacity-0 group-hover:opacity-100' : 'opacity-0';
  const hoverSwapClass = revealsColorOnHover ? 'group-hover:opacity-0' : '';
  const glyphClass = revealsColorOnHover ? 'opacity-0 group-hover:opacity-100' : 'opacity-0';
  const buttonClass = revealsColorOnHover
    ? 'flex items-center justify-center rounded-full active:brightness-90'
    : 'flex items-center justify-center rounded-full';
  return (
    <button
      type="button"
      className={buttonClass}
      style={{ width: TRAFFIC_LIGHT_SIZE, height: TRAFFIC_LIGHT_SIZE }}
      onClick={onClick}
      aria-label={label}
    >
      <svg width={TRAFFIC_LIGHT_SIZE} height={TRAFFIC_LIGHT_SIZE} viewBox={`0 0 ${TRAFFIC_LIGHT_SIZE} ${TRAFFIC_LIGHT_SIZE}`} fill="none" aria-hidden="true">
        <rect width={TRAFFIC_LIGHT_SIZE} height={TRAFFIC_LIGHT_SIZE} rx={TRAFFIC_LIGHT_SIZE / 2} fill={color} className={activeClass} />
        {!isActive ? (
          <rect
            width={TRAFFIC_LIGHT_SIZE}
            height={TRAFFIC_LIGHT_SIZE}
            rx={TRAFFIC_LIGHT_SIZE / 2}
            fill={inactiveColor}
            fillOpacity={0.15}
            className={hoverSwapClass}
          />
        ) : null}
        <rect
          x={0.25}
          y={0.25}
          width={TRAFFIC_LIGHT_SIZE - 0.5}
          height={TRAFFIC_LIGHT_SIZE - 0.5}
          rx={(TRAFFIC_LIGHT_SIZE - 0.5) / 2}
          stroke={inactiveColor}
          strokeOpacity={0.1}
          strokeWidth={0.5}
        />
        <g className={glyphClass}>{glyph}</g>
      </svg>
    </button>
  );
}

export interface TrafficLightsProps {
  isFocused?: boolean;
  tone?: 'dark' | 'light';
  isFullscreen?: boolean;
  onClose?: () => void;
  onMinimize?: () => void;
  onZoom?: (event: MouseEvent<HTMLButtonElement>) => void;
}

export function TrafficLights(props: TrafficLightsProps) {
  const detectedFocused = useWindowFocusState();
  const detectedFullscreen = useFullscreenState();
  const detectedTone = useActiveTone();
  const pointer = useTrafficLightPointerState();
  const platform = getDesktopPlatform();

  const isFocused = props.isFocused ?? detectedFocused;
  const isFullscreen = props.isFullscreen ?? detectedFullscreen;
  const tone = props.tone ?? detectedTone;
  const inactiveColor = tone === 'dark' ? 'white' : 'black';
  const isActive = isFocused && !isFullscreen;
  const altPressed = pointer.altPressed;

  const platformReady = platform === 'macos';
  const handleClose = () => {
    if (props.onClose) {
      props.onClose();
      return;
    }
    void getCurrentWindow().close();
  };
  const handleMinimize = () => {
    if (props.onMinimize) {
      props.onMinimize();
      return;
    }
    void getCurrentWindow().minimize();
  };
  const handleZoom = (event: MouseEvent<HTMLButtonElement>) => {
    if (props.onZoom) {
      props.onZoom(event);
      return;
    }
    const windowHandle = getCurrentWindow();
    if (isFullscreen) void windowHandle.setFullscreen(false);
    else if (event.altKey) void windowHandle.toggleMaximize();
    else void windowHandle.setFullscreen(true);
  };

  if (!platformReady) return null;

  const containerStyle: CSSProperties = {
    left: 0,
    top: 0,
    padding: TRAFFIC_LIGHT_PADDING,
    gap: '9px',
    transform: 'scale(calc(1 / var(--zoom-level, 1)))',
    transformOrigin: 'top left',
    overflow: 'visible',
    willChange: 'transform',
  };

  const closeGlyph = <path opacity={0.5} d={CLOSE_GLYPH_PATH} fill="black" />;
  const minimizeGlyph = (
    <line opacity={0.5} x1={4} y1={7} x2={10} y2={7} stroke="black" strokeWidth={2} strokeLinecap="round" />
  );
  const zoomGlyph = isFullscreen ? (
    <g opacity={0.5}>
      <path d={EXIT_FULLSCREEN_GLYPH_PATH} fill="black" />
    </g>
  ) : altPressed ? (
    <g opacity={0.5}>
      <line x1={4} y1={7} x2={10} y2={7} stroke="black" strokeWidth={2} strokeLinecap="round" />
      <line x1={7} y1={4} x2={7} y2={10} stroke="black" strokeWidth={2} strokeLinecap="round" />
    </g>
  ) : (
    <g opacity={0.5}>
      <path d={ENTER_FULLSCREEN_GLYPH_PATH} fill="black" />
    </g>
  );
  const zoomLabel = isFullscreen ? 'Exit Full Screen' : altPressed ? 'Zoom' : 'Enter Full Screen';

  return (
    <div
      className="group fixed z-[200] flex"
      style={containerStyle}
      data-tauri-drag-region="false"
      data-testid="custom-traffic-lights"
      onPointerDown={pointer.onPointerDown}
      onPointerMove={pointer.onPointerMove}
    >
      <TrafficLightButton
        color={TRAFFIC_LIGHT_COLORS.close}
        isActive={isActive}
        inactiveColor={inactiveColor}
        onClick={handleClose}
        label="Close"
        glyph={closeGlyph}
      />
      <TrafficLightButton
        color={TRAFFIC_LIGHT_COLORS.minimize}
        isActive={isActive}
        inactiveColor={inactiveColor}
        onClick={handleMinimize}
        label="Minimize"
        glyph={minimizeGlyph}
        revealsColorOnHover={!isFullscreen}
      />
      <TrafficLightButton
        color={TRAFFIC_LIGHT_COLORS.zoom}
        isActive={isActive}
        inactiveColor={inactiveColor}
        onClick={handleZoom}
        label={zoomLabel}
        glyph={zoomGlyph}
      />
    </div>
  );
}

export interface TitleBarProps {
  title?: ReactNode;
  leading?: ReactNode;
  trailing?: ReactNode;
  children?: ReactNode;
  className?: string;
  split?: boolean;
  dragRegion?: boolean;
  tone?: 'default' | 'inverse';
}

export function TitleBar({
  title,
  leading,
  trailing,
  children,
  className,
  split = false,
  dragRegion = true,
  tone,
}: TitleBarProps) {
  const windows = isWindowsPlatform();
  const rootClass = [
    'relative flex h-11 shrink-0 items-center gap-2 pr-[var(--view-header-trailing-inset,12px)] pl-[var(--content-leading-inset)]',
    className,
  ]
    .filter(Boolean)
    .join(' ');
  return (
    <header
      className={rootClass}
      data-window-header={split ? 'split' : undefined}
      data-header-tone={tone}
      data-tauri-drag-region={dragRegion ? true : undefined}
    >
      {leading ? (
        <div className="flex shrink-0 items-center gap-1" data-tauri-drag-region={dragRegion ? true : undefined}>
          {leading}
        </div>
      ) : null}
      <div className="flex min-w-0 flex-1 items-center gap-2" data-tauri-drag-region={dragRegion ? true : undefined}>
        {title ? <h1 className="min-w-0 truncate text-body-medium text-default">{title}</h1> : null}
        {children}
      </div>
      {trailing ? (
        <div
          className="flex shrink-0 items-center gap-1"
          data-window-caption-anchor={windows ? true : undefined}
          data-tauri-drag-region={false}
        >
          {trailing}
        </div>
      ) : null}
      {windows ? (
        <div
          aria-hidden="true"
          className="hidden shrink-0 -ml-2"
          data-window-caption-spacer={true}
        />
      ) : null}
    </header>
  );
}

const ZOOM_ICON_PROPS = {
  width: 16,
  height: 16,
  viewBox: '0 0 16 16',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 1.5,
  strokeLinecap: 'round' as const,
  'aria-hidden': true,
};

export interface ZoomControlsProps {
  className?: string;
  showReset?: boolean;
}

export function ZoomControls({ className, showReset = true }: ZoomControlsProps) {
  const zoom = useZoomLevel();
  const percent = `${Math.round(zoom * 100)}%`;
  const rootClass = ['flex items-center gap-1', className].filter(Boolean).join(' ');
  const buttonClass =
    'inline-flex size-7 shrink-0 items-center justify-center rounded-small p-0 text-muted hover:bg-neutral-muted hover:text-default disabled:opacity-50';
  return (
    <div className={rootClass} data-window-zoom-controls={true}>
      <button type="button" className={buttonClass} aria-label="Zoom out" onClick={() => zoomOut()}>
        <svg {...ZOOM_ICON_PROPS}>
          <line x1={4} y1={8} x2={12} y2={8} />
        </svg>
      </button>
      <span
        aria-live="polite"
        className="flex h-7 min-w-12 items-center justify-center text-body-ui leading-body-ui tabular-nums"
      >
        {percent}
      </span>
      <button type="button" className={buttonClass} aria-label="Zoom in" onClick={() => zoomIn()}>
        <svg {...ZOOM_ICON_PROPS}>
          <line x1={4} y1={8} x2={12} y2={8} />
          <line x1={8} y1={4} x2={8} y2={12} />
        </svg>
      </button>
      {showReset ? (
        <button
          type="button"
          className={buttonClass}
          aria-label="Reset zoom level"
          disabled={zoom === 1}
          onClick={() => resetZoom()}
        >
          <svg {...ZOOM_ICON_PROPS}>
            <path d="M3.5 8a4.5 4.5 0 1 0 1.4-3.25" />
            <path d="M3 3.5v2.25h2.25" />
          </svg>
        </button>
      ) : null}
    </div>
  );
}

export function WindowResizeHandles() {
  const [maximized, setMaximized] = useState(false);
  const windows = isWindowsPlatform();
  const desktop = isDesktopRuntime();

  useEffect(() => {
    if (!windows || !desktop) return;
    const windowHandle = getCurrentWindow();
    let cancelled = false;
    let frame: number | null = null;
    const read = () => {
      void windowHandle.isMaximized().then((value) => {
        if (!cancelled) setMaximized(value);
      });
    };
    read();
    const onResize = () => {
      if (frame !== null) cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        frame = null;
        read();
      });
    };
    window.addEventListener('resize', onResize);
    return () => {
      cancelled = true;
      if (frame !== null) cancelAnimationFrame(frame);
      window.removeEventListener('resize', onResize);
    };
  }, [windows, desktop]);

  if (!windows || !desktop || maximized) return null;

  const onMouseDown = (event: MouseEvent<HTMLDivElement>) => {
    if (event.button !== 0) return;
    const direction = event.currentTarget.dataset.resizeDirection as ResizeDirection | undefined;
    if (!direction) return;
    event.preventDefault();
    event.stopPropagation();
    void getCurrentWindow().startResizeDragging(direction).catch((error) => {
      console.error('[window] Failed to start resizing the window:', error);
    });
  };

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-x-0 top-0 z-[10001] h-[calc(8px/var(--zoom-level,1))]"
    >
      <div
        className="pointer-events-auto absolute inset-y-0 left-0 w-[calc(8px/var(--zoom-level,1))] cursor-nwse-resize"
        data-resize-direction="NorthWest"
        onMouseDown={onMouseDown}
      />
      <div
        className="pointer-events-auto absolute inset-y-0 left-[calc(8px/var(--zoom-level,1))] right-[calc(8px/var(--zoom-level,1))] cursor-ns-resize"
        data-resize-direction="North"
        onMouseDown={onMouseDown}
      />
      <div
        className="pointer-events-auto absolute inset-y-0 right-0 w-[calc(8px/var(--zoom-level,1))] cursor-nesw-resize"
        data-resize-direction="NorthEast"
        onMouseDown={onMouseDown}
      />
    </div>
  );
}

function useWindowsCustomTitlebar(fullscreen: boolean) {
  const windows = isWindowsPlatform();
  const desktop = isDesktopRuntime();
  const fullscreenRef = useRef(fullscreen);
  useLayoutEffect(() => {
    fullscreenRef.current = fullscreen;
  });

  useEffect(() => {
    if (!windows || !desktop) return;
    applyWindowsCustomTitlebar(!fullscreen);
    void syncWindowsCustomTitlebarColors(!fullscreen, 0, fullscreen);
  }, [windows, desktop, fullscreen]);

  useEffect(() => {
    if (!windows || !desktop) return;
    void bootstrapWindowsCustomTitlebar({ isFullscreen: fullscreenRef.current });
  }, [windows, desktop]);
}

export interface WindowChromeProps {
  children: ReactNode;
  className?: string;
}

export function WindowChrome({ children, className }: WindowChromeProps) {
  const platform = getDesktopPlatform();
  const fullscreen = useFullscreenState();
  useWindowsCustomTitlebar(fullscreen);
  useCustomTitlebarDoubleClick();
  useZoomShortcuts();

  useEffect(() => {
    const root = document.documentElement;
    if (!root.dataset.platform) root.dataset.platform = platform;
    void initializeAppZoom();
  }, [platform]);

  return (
    <div className={['h-screen min-h-0', className].filter(Boolean).join(' ')}>
      <div className="h-full min-h-0" data-window-chrome-content={true}>
        {children}
      </div>
      <TrafficLights isFullscreen={fullscreen} />
      <WindowResizeHandles />
    </div>
  );
}

export interface SecondaryWindowChromeProps {
  children: ReactNode;
  className?: string;
}

export function SecondaryWindowChrome({ children, className }: SecondaryWindowChromeProps) {
  return (
    <div
      className={['relative flex h-full min-h-0 min-w-0 flex-col overflow-hidden', className].filter(Boolean).join(' ')}
      data-secondary-window-chrome=""
    >
      {children}
    </div>
  );
}

export default WindowChrome;
