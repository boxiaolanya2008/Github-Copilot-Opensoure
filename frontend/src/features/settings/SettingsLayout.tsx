import type { ReactNode } from 'react';
import { SETTING_SECTIONS, getSectionMeta, type SettingSectionId } from '@shared/domain/settings';
import { cx } from '@/lib/utils';
import { SettingsSearchContext } from './SettingsRow';

export interface SettingsLayoutProps {
  activeSection: SettingSectionId;
  onSelectSection: (section: SettingSectionId) => void;
  query: string;
  onQueryChange: (query: string) => void;
  children: ReactNode;
}

export function SettingsLayout({ activeSection, onSelectSection, query, onQueryChange, children }: SettingsLayoutProps) {
  const activeMeta = getSectionMeta(activeSection);

  return (
    <div className="settings-layout">
      <aside className="settings-sidebar" aria-label="Settings sections">
        <div className="settings-sidebar__heading">Settings</div>
        <nav className="settings-nav">
          {SETTING_SECTIONS.map((section) => (
            <button
              key={section.id}
              type="button"
              className={cx('settings-nav__item', section.id === activeSection && 'is-active')}
              aria-current={section.id === activeSection ? 'page' : undefined}
              onClick={() => onSelectSection(section.id)}
            >
              <span className="settings-nav__label">{section.title}</span>
            </button>
          ))}
        </nav>
      </aside>
      <main className="settings-content" data-settings-content-root="">
        <header className="settings-content__header" data-settings-header="">
          <div className="settings-content__heading">
            <h1 className="settings-content__title">{activeMeta.title}</h1>
            <p className="settings-content__description">{activeMeta.description}</p>
          </div>
          <input
            type="search"
            className="ui-input settings-search"
            value={query}
            placeholder="Search settings"
            aria-label={`Search ${activeMeta.title} settings`}
            onChange={(event) => onQueryChange(event.target.value)}
          />
        </header>
        <SettingsSearchContext.Provider value={query}>{children}</SettingsSearchContext.Provider>
      </main>
    </div>
  );
}
