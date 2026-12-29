import { useState } from 'react';
import { DEVELOPER_DEBUG_TOOLS } from '@shared/domain/settings';
import { settingsStore, updateSetting, useSetting } from '@/stores/settingsStore';
import { ToggleSwitch } from './SettingsControls';
import { SettingsGroup, SettingsRow } from './SettingsRow';

type DebugTool = (typeof DEVELOPER_DEBUG_TOOLS)[number];

function DebugToolRow({ tool }: { tool: DebugTool }) {
  const enabled = useSetting<boolean>(tool.settingKey);
  return (
    <SettingsRow title={tool.label} description={tool.description}>
      <ToggleSwitch
        label={tool.label}
        checked={enabled}
        onChange={(next) => void updateSetting(tool.settingKey, next)}
      />
    </SettingsRow>
  );
}

function SettingsSnapshotRow() {
  const [status, setStatus] = useState<string | null>(null);

  const copySnapshot = async () => {
    const payload = JSON.stringify(settingsStore.getState().values, null, 2);
    try {
      await navigator.clipboard.writeText(payload);
      setStatus('Settings snapshot copied to clipboard.');
    } catch {
      setStatus('Clipboard is unavailable in this context.');
    }
  };

  return (
    <SettingsRow
      title="Settings snapshot"
      description={status ?? 'Copy every persisted setting as JSON for bug reports and diagnostics.'}
    >
      <button type="button" className="ui-btn" onClick={() => void copySnapshot()}>
        Copy JSON
      </button>
    </SettingsRow>
  );
}

export function DevelopersSettings() {
  return (
    <div className="settings-section">
      <SettingsGroup title="Debug tools" description="Internal panels, overlays and instrumentation that help diagnose the app.">
        {DEVELOPER_DEBUG_TOOLS.map((tool) => (
          <DebugToolRow key={tool.key} tool={tool} />
        ))}
      </SettingsGroup>

      <SettingsGroup title="Diagnostics" description="Inspect the live settings state.">
        <SettingsSnapshotRow />
      </SettingsGroup>
    </div>
  );
}
