import { SETTINGS_SECTION_META } from '@shared/domain/settings';
import type { SettingsSectionMeta } from './SettingsSection';

export function sectionMeta(id: string): SettingsSectionMeta {
  const entry = SETTINGS_SECTION_META[id];
  return { id, title: entry?.title ?? '', description: entry?.description };
}
