import { createContext, useContext, type ReactNode } from 'react';
import { cx } from '@/lib/utils';

export const SettingsSearchContext = createContext('');

export function matchesSettingQuery(query: string, ...texts: Array<string | undefined>): boolean {
  const needle = query.trim().toLowerCase();
  if (!needle) return true;
  return texts.some((text) => typeof text === 'string' && text.toLowerCase().includes(needle));
}

export interface SettingsRowProps {
  title: string;
  description?: string;
  settingId?: string;
  stacked?: boolean;
  disabled?: boolean;
  children: ReactNode;
}

export function SettingsRow({ title, description, settingId, stacked, disabled, children }: SettingsRowProps) {
  const query = useContext(SettingsSearchContext);
  if (!matchesSettingQuery(query, title, description)) return null;

  return (
    <div
      className={cx('settings-row', stacked && 'settings-row--stacked', disabled && 'is-disabled')}
      data-settings-row=""
      data-subsetting-id={settingId}
    >
      <div className="settings-row__text">
        <div className="settings-row__title">{title}</div>
        {description ? <p className="settings-row__description">{description}</p> : null}
      </div>
      <div className="settings-row__control">{children}</div>
    </div>
  );
}

export interface SettingsGroupProps {
  title: string;
  description?: string;
  children: ReactNode;
}

export function SettingsGroup({ title, description, children }: SettingsGroupProps) {
  return (
    <section className="settings-group">
      <header className="settings-group__header">
        <h2 className="settings-group__title">{title}</h2>
        {description ? <p className="settings-group__description">{description}</p> : null}
      </header>
      <div className="settings-group__rows">{children}</div>
    </section>
  );
}
