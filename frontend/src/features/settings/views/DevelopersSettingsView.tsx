import { updateSetting, useSetting } from '@/stores/settingsStore';
import { SettingsSection } from '../SettingsSection';
import { SettingsRow } from '../SettingsRow';
import { SettingsSwitch } from '../SettingsControls';
import { sectionMeta } from '../meta';

const DEBUG_TOOLS = [
  { id: 'react-scan', title: 'React Scan' },
  { id: 'instance-banner', title: 'Instance banner' },
  { id: 'session-warmup-status', title: 'Session warmup status' },
  { id: 'leva-panel', title: 'Leva panel' },
  { id: 'mona-panel', title: 'Mona panel' },
  { id: 'system-prompt', title: 'System prompt' },
  { id: 'early-access-banner', title: 'Early access banner' },
  { id: 'feature-highlights', title: 'Feature highlights' },
  { id: 'voice-control-intro', title: 'Voice control intro card' },
  { id: 'azure-devops-extension', title: 'Azure DevOps integration' },
  { id: 'disk-space-banner', title: 'Disk space banner' },
  { id: 'terminal-renderer-status', title: 'Terminal renderer status' },
  { id: 'browser-screenshot-diagnostics', title: 'Browser screenshot diagnostics' },
  { id: 'discovery-banners', title: 'Discovery banners' },
];

function DebugToolRow({ id, title }: { id: string; title: string }) {
  const value = useSetting<boolean>(`developers.debug.${id}`);
  return (
    <SettingsRow title={title} subSettingId={id}>
      {(descriptionId) => (
        <SettingsSwitch
          label={title}
          checked={value === true}
          describedBy={descriptionId}
          onCheckedChange={(checked) => void updateSetting(`developers.debug.${id}`, checked)}
        />
      )}
    </SettingsRow>
  );
}

function TelemetryToggle() {
  const enabled = useSetting<boolean>('telemetry.enabled');
  return (
    <div className="mt-4" data-subsetting-id="telemetry">
      <SettingsSwitch
        label="Share anonymous usage telemetry"
        checked={enabled === true}
        onCheckedChange={(checked) => void updateSetting('telemetry.enabled', checked)}
      />
    </div>
  );
}

export function DevelopersSettingsView() {
  return (
    <div className="space-y-9">
      <SettingsSection meta={sectionMeta('developers-debug-tools')}>
        <div className="mt-5 space-y-5">
          {DEBUG_TOOLS.map((tool) => (
            <DebugToolRow key={tool.id} id={tool.id} title={tool.title} />
          ))}
        </div>
      </SettingsSection>
      <SettingsSection meta={sectionMeta('developers-telemetry')}>
        <TelemetryToggle />
      </SettingsSection>
      <SettingsSection meta={sectionMeta('developers-copilot-quota')} />
      <SettingsSection meta={sectionMeta('developers-previews')} />
    </div>
  );
}

export default DevelopersSettingsView;
