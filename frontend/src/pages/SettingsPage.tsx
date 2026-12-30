import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate, type Location } from 'react-router-dom';
import { SETTINGS_TABS } from '@shared/domain/settings';
import {
  loadSettings,
  startSettingsEventSync,
  useSettingsState,
} from '@/stores/settingsStore';
import { useSidebarData } from '@/shell/useSidebarData';
import { SettingsSidebar } from '@/features/settings/SettingsSidebar';
import { CloseIcon } from '@/features/settings/SettingsIcons';
import { InlineBanner } from '@/features/settings/SettingsControls';
import { GeneralSettingsView } from '@/features/settings/views/GeneralSettingsView';
import { ProductUpdatesView } from '@/features/settings/views/ProductUpdatesView';
import { NotificationsSettingsView } from '@/features/settings/views/NotificationsSettingsView';
import { ThemesSettingsView } from '@/features/settings/views/ThemesSettingsView';
import { AccessibilitySettingsView } from '@/features/settings/views/AccessibilitySettingsView';
import { SessionsSettingsView } from '@/features/settings/views/SessionsSettingsView';
import { NetworkSettingsView } from '@/features/settings/views/NetworkSettingsView';
import { ExperimentalSettingsView } from '@/features/settings/views/ExperimentalSettingsView';
import { DevelopersSettingsView } from '@/features/settings/views/DevelopersSettingsView';
import { GitHubSettingsView } from '@/features/settings/views/GitHubSettingsView';
import {
  AccountSettingsView,
  CloudProjectsSettingsView,
  ComputerUseSettingsView,
  ModelProvidersSettingsView,
  VoiceModeSettingsView,
} from '@/features/settings/views/OtherSettingsViews';
import {
  AgencySettingsView,
  CompanionDevicesSettingsView,
  EnvironmentsSettingsView,
  ExpFlagsSettingsView,
  ManagedSettingsView,
  McpServersSettingsView,
  PluginsSettingsView,
  SkillsSettingsView,
} from '@/features/settings/views/AdditionalSettingsViews';

const TAB_LABELS: Record<string, string> = Object.fromEntries(SETTINGS_TABS.map((tab) => [tab.tab, tab.label]));
const ACTIVE_TAB_STORAGE_KEY = 'copilot:settings:active-tab';
const KEYBOARD_SCROLL_STEP = 40;
const KEYBOARD_SCROLL_KEYS = new Set(['ArrowDown', 'ArrowUp', 'PageDown', 'PageUp', 'Home', 'End']);
const SCROLLING_ATTR = 'data-scrolling';
const SCROLLING_IDLE_MS = 700;

const SETTINGS_SCROLLBAR_CSS = `
[data-settings-layer] [data-settings-scroll]::-webkit-scrollbar,
[data-settings-layer] [data-settings-scroll] :where(*)::-webkit-scrollbar,
[data-settings-layer] nav[aria-label="Settings"] ul::-webkit-scrollbar {
  width: 8px;
  height: 8px;
}
[data-settings-layer] [data-settings-scroll]::-webkit-scrollbar-track,
[data-settings-layer] [data-settings-scroll] :where(*)::-webkit-scrollbar-track,
[data-settings-layer] nav[aria-label="Settings"] ul::-webkit-scrollbar-track {
  background-color: transparent;
}
[data-settings-layer] [data-settings-scroll]::-webkit-scrollbar-thumb,
[data-settings-layer] [data-settings-scroll] :where(*)::-webkit-scrollbar-thumb,
[data-settings-layer] nav[aria-label="Settings"] ul::-webkit-scrollbar-thumb {
  background-color: transparent;
  background-clip: content-box;
  border: 2px solid transparent;
  border-radius: 999px;
}
[data-settings-layer] [data-settings-scroll]:hover::-webkit-scrollbar-thumb,
[data-settings-layer] [data-settings-scroll] :where(*):hover::-webkit-scrollbar-thumb,
[data-settings-layer] [data-settings-scroll] [${SCROLLING_ATTR}]::-webkit-scrollbar-thumb,
[data-settings-layer] [data-settings-scroll][${SCROLLING_ATTR}]::-webkit-scrollbar-thumb,
[data-settings-layer] nav[aria-label="Settings"] ul:hover::-webkit-scrollbar-thumb,
[data-settings-layer] nav[aria-label="Settings"] ul[${SCROLLING_ATTR}]::-webkit-scrollbar-thumb {
  background-color: var(--app-scrollbar-thumb-color);
}
[data-settings-layer] [data-settings-scroll]:hover::-webkit-scrollbar-thumb:hover,
[data-settings-layer] [data-settings-scroll] :where(*):hover::-webkit-scrollbar-thumb:hover,
[data-settings-layer] nav[aria-label="Settings"] ul:hover::-webkit-scrollbar-thumb:hover {
  background-color: var(--app-scrollbar-thumb-hover-color);
}
@supports not selector(::-webkit-scrollbar) {
  [data-settings-layer] [data-settings-scroll],
  [data-settings-layer] [data-settings-scroll] :where(*),
  [data-settings-layer] nav[aria-label="Settings"] ul {
    scrollbar-width: thin;
    scrollbar-color: transparent transparent;
  }
  [data-settings-layer] [data-settings-scroll]:hover,
  [data-settings-layer] nav[aria-label="Settings"] ul:hover {
    scrollbar-color: var(--app-scrollbar-thumb-color) transparent;
  }
}
`;

function isScrollableY(element: HTMLElement): boolean {
  if (element.scrollHeight <= element.clientHeight + 1) return false;
  const overflowY = getComputedStyle(element).overflowY;
  return overflowY === 'auto' || overflowY === 'scroll';
}

function findScrollableAncestor(target: EventTarget | null, boundary: HTMLElement | null): HTMLElement | null {
  const start = target instanceof Element ? target : target instanceof Node ? target.parentElement : null;
  let element: Element | null = start;
  while (element && element !== boundary) {
    if (element instanceof HTMLElement && isScrollableY(element)) return element;
    element = element.parentElement;
  }
  return null;
}

function findScrollableDescendant(root: HTMLElement | null): HTMLElement | null {
  if (!root) return null;
  for (const element of root.querySelectorAll<HTMLElement>('*')) {
    if (isScrollableY(element)) return element;
  }
  return null;
}

function readStoredTab(): string {
  try {
    const stored = window.localStorage.getItem(ACTIVE_TAB_STORAGE_KEY);
    if (stored && TAB_LABELS[stored]) return stored;
  } catch {
    // Storage can be unavailable in restricted webviews; fall back to General.
  }
  return 'general';
}

function storeTab(tab: string): void {
  try {
    window.localStorage.setItem(ACTIVE_TAB_STORAGE_KEY, tab);
  } catch {
    // Ignore persistence failures; the selected tab still works for this session.
  }
}

function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  if (target.isContentEditable) return true;
  const tag = target.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';
}

function renderTabView(tab: string) {
  switch (tab) {
    case 'general':
      return <GeneralSettingsView />;
    case 'updates':
      return <ProductUpdatesView />;
    case 'notifications':
      return <NotificationsSettingsView />;
    case 'sessions':
      return <SessionsSettingsView />;
    case 'computer-use':
      return <ComputerUseSettingsView />;
    case 'network':
      return <NetworkSettingsView />;
    case 'themes':
      return <ThemesSettingsView />;
    case 'model-providers':
      return <ModelProvidersSettingsView />;
    case 'accessibility':
      return <AccessibilitySettingsView />;
    case 'cloud-projects':
      return <CloudProjectsSettingsView />;
    case 'voice':
      return <VoiceModeSettingsView />;
    case 'account':
      return <AccountSettingsView />;
    case 'github':
      return <GitHubSettingsView />;
    case 'managed-settings':
      return <ManagedSettingsView />;
    case 'companion-devices':
      return <CompanionDevicesSettingsView />;
    case 'experimental':
      return <ExperimentalSettingsView />;
    case 'exp-flags':
      return <ExpFlagsSettingsView />;
    case 'environments':
      return <EnvironmentsSettingsView />;
    case 'agency':
      return <AgencySettingsView />;
    case 'developers':
      return <DevelopersSettingsView />;
    case 'mcp-servers':
      return <McpServersSettingsView />;
    case 'plugins':
      return <PluginsSettingsView />;
    case 'skills':
      return <SkillsSettingsView />;
    default:
      return <GeneralSettingsView />;
  }
}

export interface SettingsPageProps {
  backgroundLocation?: Location | null;
}

export default function SettingsPage({ backgroundLocation = null }: SettingsPageProps) {
  const navigate = useNavigate();
  const [activeTab, setActiveTab] = useState<string>(readStoredTab);
  const scrollRef = useRef<HTMLElement | null>(null);
  const layerRef = useRef<HTMLDivElement | null>(null);
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const error = useSettingsState((state) => state.error);
  const loaded = useSettingsState((state) => state.loaded);
  const { user } = useSidebarData();

  useEffect(() => {
    startSettingsEventSync();
    void loadSettings();
  }, []);

  const selectTab = useCallback((tab: string) => {
    if (!TAB_LABELS[tab]) return;
    setActiveTab(tab);
    storeTab(tab);
  }, []);

  useEffect(() => {
    const handler = (event: Event) => {
      const detail = (event as CustomEvent<string>).detail;
      if (typeof detail === 'string' && TAB_LABELS[detail]) selectTab(detail);
    };
    window.addEventListener('copilot:open-settings-tab', handler);
    return () => window.removeEventListener('copilot:open-settings-tab', handler);
  }, [selectTab]);

  useEffect(() => {
    const scroller = scrollRef.current;
    if (!scroller) return;
    scroller.scrollTop = 0;
  }, [activeTab]);

  const close = useCallback(() => {
    const historyState = window.history.state as { idx?: number } | null;
    const historyIndex = typeof historyState?.idx === 'number' ? historyState.idx : 0;
    if (historyIndex > 0) {
      navigate(-1);
      return;
    }
    const fallbackPath = backgroundLocation
      ? `${backgroundLocation.pathname}${backgroundLocation.search}${backgroundLocation.hash}`
      : '/';
    navigate(fallbackPath || '/', { replace: true });
  }, [navigate, backgroundLocation]);

  useEffect(() => {
    const previousActive = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const root = document.documentElement;
    const body = document.body;
    const previousRootOverflow = root.style.overflow;
    const previousBodyOverflow = body.style.overflow;
    root.style.overflow = 'hidden';
    body.style.overflow = 'hidden';
    root.setAttribute('data-settings-modal-open', '');
    dialogRef.current?.focus({ preventScroll: true });
    return () => {
      root.style.overflow = previousRootOverflow;
      body.style.overflow = previousBodyOverflow;
      root.removeAttribute('data-settings-modal-open');
      if (previousActive?.isConnected) previousActive.focus({ preventScroll: true });
    };
  }, []);

  useEffect(() => {
    const layer = layerRef.current;
    if (!layer) return;
    const handleWheel = (event: WheelEvent) => {
      if (event.defaultPrevented) return;
      if (findScrollableAncestor(event.target, layer)) return;
      const section = scrollRef.current;
      const fallback = section && isScrollableY(section) ? section : findScrollableDescendant(section);
      if (!fallback) return;
      const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? fallback.clientHeight : 1;
      event.preventDefault();
      fallback.scrollTop += event.deltaY * unit;
    };
    layer.addEventListener('wheel', handleWheel, { passive: false });
    return () => layer.removeEventListener('wheel', handleWheel);
  }, []);

  useEffect(() => {
    const layer = layerRef.current;
    if (!layer) return;
    const timers = new WeakMap<HTMLElement, number>();
    const handleScroll = (event: Event) => {
      const target = event.target;
      if (!(target instanceof HTMLElement)) return;
      target.setAttribute(SCROLLING_ATTR, '');
      const existing = timers.get(target);
      if (existing !== undefined) window.clearTimeout(existing);
      const timer = window.setTimeout(() => {
        target.removeAttribute(SCROLLING_ATTR);
        timers.delete(target);
      }, SCROLLING_IDLE_MS);
      timers.set(target, timer);
    };
    layer.addEventListener('scroll', handleScroll, true);
    return () => layer.removeEventListener('scroll', handleScroll, true);
  }, []);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey) return;
      if (event.key === 'Escape') {
        event.preventDefault();
        close();
        return;
      }
      if (!KEYBOARD_SCROLL_KEYS.has(event.key) || isEditableTarget(event.target)) return;
      const section = scrollRef.current;
      const ancestor = findScrollableAncestor(event.target, layerRef.current);
      const scroller = ancestor ?? (section && isScrollableY(section) ? section : findScrollableDescendant(section));
      if (!scroller) return;
      const pageStep = Math.max(scroller.clientHeight * 0.85, 80);
      switch (event.key) {
        case 'ArrowDown':
          scroller.scrollTop += KEYBOARD_SCROLL_STEP;
          break;
        case 'ArrowUp':
          scroller.scrollTop -= KEYBOARD_SCROLL_STEP;
          break;
        case 'PageDown':
          scroller.scrollTop += pageStep;
          break;
        case 'PageUp':
          scroller.scrollTop -= pageStep;
          break;
        case 'Home':
          scroller.scrollTop = 0;
          break;
        case 'End':
          scroller.scrollTop = scroller.scrollHeight;
          break;
        default:
          return;
      }
      event.preventDefault();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [close]);

  const skipToContent = useCallback(() => {
    scrollRef.current?.focus();
  }, []);

  const title = useMemo(() => TAB_LABELS[activeTab] ?? 'Settings', [activeTab]);

  return createPortal(
    <div
      ref={layerRef}
      data-settings-layer=""
      className="fixed inset-0 z-dialog flex items-center justify-center p-4"
    >
      <style>{SETTINGS_SCROLLBAR_CSS}</style>
      <div
        data-settings-backdrop=""
        aria-hidden="true"
        className="absolute inset-0 bg-[var(--background-color-overlay-backdrop)]"
        onClick={close}
      />
      <div
        ref={dialogRef}
        data-settings-dialog-root=""
        aria-label="Settings"
        role="dialog"
        aria-modal="true"
        tabIndex={-1}
        style={{ height: 'min(760px, calc(100vh - 4rem))' }}
        className="relative flex !w-[min(920px,calc(100vw-4rem))] flex-col overflow-hidden rounded-large border border-overlay surface-overlay shadow-floating-medium outline-none"
      >
        <div data-settings-content-root="" className="relative flex h-full min-h-0">
          <SettingsSidebar
            activeTab={activeTab}
            onSelectTab={selectTab}
            onSkipToContent={skipToContent}
            user={user}
          />
          <div className="relative flex flex-1 flex-col overflow-hidden">
            <div
              data-settings-topbar=""
              className="@container z-20 flex min-h-10 shrink-0 touch-none items-center justify-between gap-2 px-5 pt-2.5 pr-3"
            >
              <h1 tabIndex={-1} className="text-body-medium font-semibold text-default">
                {title}
              </h1>
              <div className="flex min-w-0 items-center gap-1">
                <button
                  type="button"
                  aria-label="Close"
                  onClick={close}
                  className="flex size-7 items-center justify-center rounded-medium text-muted hover:bg-control-transparent-hover hover:text-default focus-visible:outline-2 focus-visible:outline-focus-default"
                >
                  <CloseIcon size={16} />
                </button>
              </div>
            </div>
            <div className="relative flex-1 overflow-hidden">
              <div className="pointer-events-none absolute inset-x-0 top-0 z-10 h-6 bg-[linear-gradient(to_bottom,var(--background-color-overlay),transparent)]" />
              <section
                ref={scrollRef}
                tabIndex={-1}
                aria-label={title}
                data-settings-scroll=""
                className="h-full @container overflow-y-auto px-5 pt-6 pb-10 outline-none focus:!-outline-offset-2"
              >
                {error && (
                  <InlineBanner tone="error" className="mb-5">
                    {error}
                  </InlineBanner>
                )}
                {!loaded && !error && (
                  <p className="mb-5 text-body-small text-muted">Loading…</p>
                )}
                {renderTabView(activeTab)}
              </section>
            </div>
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
}
