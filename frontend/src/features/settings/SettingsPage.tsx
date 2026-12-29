import { useEffect, useState } from 'react';
import { SETTING_SECTIONS, type SettingSectionId } from '@shared/domain/settings';
import { initSettings, useSettingsStore } from '@/stores/settingsStore';
import { AccessibilitySettings } from './AccessibilitySettings';
import { AppearanceSettings } from './AppearanceSettings';
import { DevelopersSettings } from './DevelopersSettings';
import { ExperimentsSettings } from './ExperimentsSettings';
import { GeneralSettings } from './GeneralSettings';
import { NetworkSettings } from './NetworkSettings';
import { NotificationsSettings } from './NotificationsSettings';
import { SettingsLayout } from './SettingsLayout';
import { TerminalSettings } from './TerminalSettings';
import './settings.css';

export interface SettingsPageProps {
  initialSection?: SettingSectionId;
  onSectionChange?: (section: SettingSectionId) => void;
}

function isSectionId(value: string | null | undefined): value is SettingSectionId {
  return typeof value === 'string' && SETTING_SECTIONS.some((section) => section.id === value);
}

function readDeepLinkedSection(): SettingSectionId | null {
  if (typeof window === 'undefined') return null;
  const fromQuery = new URLSearchParams(window.location.search).get('section');
  if (isSectionId(fromQuery)) return fromQuery;
  const hash = window.location.hash.replace(/^#\/?/, '');
  const [root, child] = hash.split('/');
  if (root === 'settings' && isSectionId(child)) return child;
  return null;
}

function renderSection(section: SettingSectionId) {
  switch (section) {
    case 'general':
      return <GeneralSettings />;
    case 'appearance':
      return <AppearanceSettings />;
    case 'accessibility':
      return <AccessibilitySettings />;
    case 'notifications':
      return <NotificationsSettings />;
    case 'terminal':
      return <TerminalSettings />;
    case 'network':
      return <NetworkSettings />;
    case 'developers':
      return <DevelopersSettings />;
    case 'experiments':
      return <ExperimentsSettings />;
  }
}

export function SettingsPage({ initialSection = 'general', onSectionChange }: SettingsPageProps) {
  const [activeSection, setActiveSection] = useState<SettingSectionId>(() => readDeepLinkedSection() ?? initialSection);
  const [query, setQuery] = useState('');
  const loading = useSettingsStore((state) => state.loading);
  const loaded = useSettingsStore((state) => state.loaded);
  const error = useSettingsStore((state) => state.error);

  useEffect(() => {
    initSettings();
  }, []);

  const selectSection = (section: SettingSectionId) => {
    setActiveSection(section);
    setQuery('');
    onSectionChange?.(section);
  };

  return (
    <SettingsLayout activeSection={activeSection} onSelectSection={selectSection} query={query} onQueryChange={setQuery}>
      {loading && !loaded ? (
        <div className="ui-banner ui-banner--info settings-banner" role="status">
          Loading settings…
        </div>
      ) : null}
      {error ? (
        <div className="ui-banner ui-banner--danger settings-banner" role="alert">
          {error}
        </div>
      ) : null}
      {renderSection(activeSection)}
    </SettingsLayout>
  );
}
