import { PROXY_MODES } from '@shared/domain/settings';
import { updateSetting, useSetting } from '@/stores/settingsStore';
import { SelectField, TextField, ToggleSwitch } from './SettingsControls';
import { SettingsGroup, SettingsRow } from './SettingsRow';

export function NetworkSettings() {
  const proxyMode = useSetting<string>('network.proxyMode');
  const proxyUrl = useSetting<string>('network.proxyUrl');
  const diagnosticsRecording = useSetting<boolean>('network.diagnosticsRecording');
  const streamerMode = useSetting<boolean>('privacy.streamerMode');
  const telemetryEnabled = useSetting<boolean>('privacy.telemetryEnabled');

  const manualProxy = proxyMode === 'manual';

  return (
    <div className="settings-section">
      <SettingsGroup title="Proxy" description="How network requests leave the app.">
        <SettingsRow title="Proxy mode" description="Use the operating system proxy, send requests directly, or route through a manual proxy.">
          <SelectField
            label="Proxy mode"
            value={proxyMode}
            options={PROXY_MODES.map((mode) => ({ value: mode.value, label: mode.label }))}
            onChange={(next) => void updateSetting('network.proxyMode', next)}
          />
        </SettingsRow>
        <SettingsRow title="Proxy URL" description="HTTP proxy address used for runtime requests when the proxy mode is Manual." stacked>
          <TextField
            label="Proxy URL"
            value={proxyUrl}
            placeholder="http://proxy.example.com:8080"
            disabled={!manualProxy}
            monospace
            onCommit={(next) => void updateSetting('network.proxyUrl', next.trim())}
          />
        </SettingsRow>
      </SettingsGroup>

      <SettingsGroup title="Diagnostics" description="Capture network activity to debug connectivity problems.">
        <SettingsRow
          title="Record network diagnostics"
          description="Keep a rolling record of recent requests, their routes and outcomes for the Network diagnostics view."
        >
          <ToggleSwitch
            label="Record network diagnostics"
            checked={diagnosticsRecording}
            onChange={(next) => void updateSetting('network.diagnosticsRecording', next)}
          />
        </SettingsRow>
      </SettingsGroup>

      <SettingsGroup title="Privacy" description="Control what the app reveals and shares.">
        <SettingsRow
          title="Streamer Mode"
          description="Disable staff and developer experiments and hide internal model names and account usage details while sharing your screen."
        >
          <ToggleSwitch label="Streamer Mode" checked={streamerMode} onChange={(next) => void updateSetting('privacy.streamerMode', next)} />
        </SettingsRow>
        <SettingsRow title="Share usage telemetry" description="Send anonymous usage and error reports to help improve the app.">
          <ToggleSwitch
            label="Share usage telemetry"
            checked={telemetryEnabled}
            onChange={(next) => void updateSetting('privacy.telemetryEnabled', next)}
          />
        </SettingsRow>
      </SettingsGroup>
    </div>
  );
}
