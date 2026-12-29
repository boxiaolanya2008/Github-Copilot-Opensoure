import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { SETTINGS_TABS } from '@shared/domain/settings';
import {
  loadSettings,
  startSettingsEventSync,
  useSettingsState,
} from '@/stores/settingsStore';
import { SettingsSidebar } from '@/features/settings/SettingsSidebar';
import { CloseIcon } from '@/features/settings/SettingsIcons';
import { InlineBanner } from '@/features/settings/SettingsControls';
import { GeneralSettingsView } from '@/features/settings/views/GeneralSettingsView';
import { NotificationsSettingsView } from '@/features/settings/views/NotificationsSettingsView';
import { ThemesSettingsView } from '@/features/settings/views/ThemesSettingsView';
import { AccessibilitySettingsView } from '@/features/settings/views/AccessibilitySettingsView';
import { SessionsSettingsView } from '@/features/settings/views/SessionsSettingsView';
import { NetworkSettingsView } from '@/features/settings/views/NetworkSettingsView';
import { ExperimentalSettingsView } from '@/features/settings/views/ExperimentalSettingsView';
import { DevelopersSettingsView } from '@/features/settings/views/DevelopersSettingsView';
import {
  AccountSettingsView,
  CloudProjectsSettingsView,
  ComputerUseSettingsView,
  ModelProvidersSettingsView,
  VoiceModeSettingsView,
} from '@/features/settings/views/OtherSettingsViews';

const TAB_LABELS: Record<string, string> = Object.fromEntries(SETTINGS_TABS.map((tab) => [tab.tab, tab.label]));

function renderTabView(tab: string) {
  switch (tab) {
    case 'general':
      return <GeneralSettingsView />;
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
    case 'experimental':
      return <ExperimentalSettingsView />;
    case 'developers':
      return <DevelopersSettingsView />;
    default:
      return <GeneralSettingsView />;
  }
}

export default function SettingsPage() {
  const navigate = useNavigate();
  const [activeTab, setActiveTab] = useState('general');
  const scrollRef = useRef<HTMLElement | null>(null);
  const error = useSettingsState((state) => state.error);
  const loaded = useSettingsState((state) => state.loaded);

  useEffect(() => {
    startSettingsEventSync();
    void loadSettings();
  }, []);

  useEffect(() => {
    const handler = (event: Event) => {
      const detail = (event as CustomEvent<string>).detail;
      if (typeof detail === 'string' && TAB_LABELS[detail]) setActiveTab(detail);
    };
    window.addEventListener('copilot:open-settings-tab', handler);
    return () => window.removeEventListener('copilot:open-settings-tab', handler);
  }, []);

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: 0 });
  }, [activeTab]);

  const close = useCallback(() => {
    if (window.history.length > 1) navigate(-1);
    else navigate('/');
  }, [navigate]);

  const skipToContent = useCallback(() => {
    scrollRef.current?.focus();
  }, []);

  const title = useMemo(() => TAB_LABELS[activeTab] ?? 'Settings', [activeTab]);

  return (
    <div className="flex min-h-screen items-center justify-center bg-overlay-inset p-4">
      <div
        data-settings-dialog-root=""
        aria-label="Settings"
        role="dialog"
        aria-modal="false"
        className="flex h-[min(760px,calc(100vh-4rem))] !w-[min(920px,calc(100vw-4rem))] flex-col overflow-hidden rounded-large border border-overlay bg-overlay shadow-medium"
      >
        <div data-settings-content-root="" className="relative flex h-full min-h-0">
          <SettingsSidebar activeTab={activeTab} onSelectTab={setActiveTab} onSkipToContent={skipToContent} />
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
    </div>
  );
}
