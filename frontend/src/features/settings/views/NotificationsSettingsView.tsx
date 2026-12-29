import { NOTIFICATION_REASONS, type NotificationReason } from '@shared/domain/settings';
import { updateSetting, useSetting } from '@/stores/settingsStore';
import { SettingsSection } from '../SettingsSection';
import { SettingsRow } from '../SettingsRow';
import { SettingsSwitch } from '../SettingsControls';
import { sectionMeta } from '../meta';

export function NotificationsSettingsView() {
  const reasons = useSetting<string[]>('notifications.github.reasons');
  const enabledReasons = new Set(reasons ?? []);

  const toggleReason = (reason: NotificationReason, enabled: boolean) => {
    const next = new Set(enabledReasons);
    if (enabled) next.add(reason);
    else next.delete(reason);
    void updateSetting('notifications.github.reasons', [...next].sort());
  };

  return (
    <SettingsSection meta={sectionMeta('notifications-desktop')}>
      <ul role="list" aria-label="Desktop notifications" className="mt-5 space-y-5">
        {NOTIFICATION_REASONS.map(({ reason, slug, label, description }) => (
          <li key={reason}>
            <SettingsRow
              title={label}
              description={description}
              subSettingId={slug}
              onClickTitle={() => toggleReason(reason, !enabledReasons.has(reason))}
            >
              {(descriptionId) => (
                <SettingsSwitch
                  label={label}
                  checked={enabledReasons.has(reason)}
                  describedBy={descriptionId}
                  onCheckedChange={(checked) => toggleReason(reason, checked)}
                />
              )}
            </SettingsRow>
          </li>
        ))}
      </ul>
    </SettingsSection>
  );
}

export default NotificationsSettingsView;
