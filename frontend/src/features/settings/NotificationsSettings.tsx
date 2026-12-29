import { NOTIFICATION_REASONS, NOTIFICATION_SOUND_OPTIONS } from '@shared/domain/settings';
import { updateSetting, useSetting } from '@/stores/settingsStore';
import { RangeField, SelectField, ToggleSwitch } from './SettingsControls';
import { SettingsGroup, SettingsRow } from './SettingsRow';

function NotificationReasonRow({ reason, label, description }: { reason: string; label: string; description: string }) {
  const reasons = useSetting<string[]>('notifications.github.reasons');
  const enabled = reasons.includes(reason);
  const toggle = (next: boolean) => {
    const updated = new Set(reasons);
    if (next) updated.add(reason);
    else updated.delete(reason);
    void updateSetting('notifications.github.reasons', [...updated].sort());
  };
  return (
    <SettingsRow title={label} description={description} settingId={reason.replace(/_/g, '-')}>
      <ToggleSwitch label={`${label} notifications`} checked={enabled} onChange={toggle} />
    </SettingsRow>
  );
}

export function NotificationsSettings() {
  const soundEnabled = useSetting<boolean>('notifications.sound.enabled');
  const volume = useSetting<number>('notifications.sound.volume');
  const selectedSound = useSetting<string>('notifications.sound.selected');
  const needsInputSound = useSetting<string>('notifications.sound.needsInput');
  const cloudProjectsNeedsYou = useSetting<boolean>('notifications.cloudProjects.needsYou');

  return (
    <div className="settings-section">
      <SettingsGroup title="Sound" description="Play sounds when a session needs attention and when you dictate.">
        <SettingsRow title="Enable sound" description="Play sounds when a session needs attention and when you dictate.">
          <ToggleSwitch
            label="Enable sound"
            checked={soundEnabled}
            onChange={(next) => void updateSetting('notifications.sound.enabled', next)}
          />
        </SettingsRow>
        <SettingsRow title="Volume" description="Adjust notification volume." disabled={!soundEnabled}>
          <RangeField
            label="Notification volume"
            min={0}
            max={1}
            step={0.05}
            value={volume}
            disabled={!soundEnabled}
            format={(value) => `${Math.round(value * 100)}%`}
            onChange={(next) => void updateSetting('notifications.sound.volume', Math.round(next * 100) / 100)}
          />
        </SettingsRow>
        <SettingsRow title="Session complete sound" description="Sound when a session's task is complete." disabled={!soundEnabled}>
          <SelectField
            label="Session complete sound"
            value={selectedSound}
            disabled={!soundEnabled}
            options={NOTIFICATION_SOUND_OPTIONS.map((option) => ({ value: option.value, label: option.label }))}
            onChange={(next) => void updateSetting('notifications.sound.selected', next)}
          />
        </SettingsRow>
        <SettingsRow title="Needs input sound" description="Sound when a session needs your input." disabled={!soundEnabled}>
          <SelectField
            label="Needs input sound"
            value={needsInputSound}
            disabled={!soundEnabled}
            options={NOTIFICATION_SOUND_OPTIONS.map((option) => ({ value: option.value, label: option.label }))}
            onChange={(next) => void updateSetting('notifications.sound.needsInput', next)}
          />
        </SettingsRow>
      </SettingsGroup>

      <SettingsGroup title="Desktop notifications" description="Choose which GitHub activity triggers a desktop notification.">
        {NOTIFICATION_REASONS.map((entry) => (
          <NotificationReasonRow key={entry.reason} reason={entry.reason} label={entry.label} description={entry.description} />
        ))}
      </SettingsGroup>

      <SettingsGroup title="Cloud projects" description="Notifications from cloud project runs.">
        <SettingsRow title="Notify when a cloud project needs you" description="Alert when an agent in a cloud project is waiting for your input.">
          <ToggleSwitch
            label="Notify when a cloud project needs you"
            checked={cloudProjectsNeedsYou}
            onChange={(next) => void updateSetting('notifications.cloudProjects.needsYou', next)}
          />
        </SettingsRow>
      </SettingsGroup>
    </div>
  );
}
