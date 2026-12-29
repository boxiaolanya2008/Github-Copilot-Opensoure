import { useState } from 'react';
import { EXPERIMENT_PLATFORMS, EXPERIMENT_ROLES } from '@shared/domain/settings';
import { updateSetting, useSetting } from '@/stores/settingsStore';
import { SelectField, ToggleSwitch } from './SettingsControls';
import { SettingsGroup, SettingsRow } from './SettingsRow';

const ROLE_LABELS: Record<(typeof EXPERIMENT_ROLES)[number], string> = {
  current: 'Current role',
  dev: 'Dev',
  staff_gh: 'Staff (GH)',
  staff_msft: 'MSFT',
  all_users: 'Public',
};

const PLATFORM_LABELS: Record<(typeof EXPERIMENT_PLATFORMS)[number], string> = {
  current: 'Current platform',
  macos: 'Mac',
  linux: 'Linux',
  windows: 'Windows',
};

function FlagOverridesEditor() {
  const overrides = useSetting<Record<string, boolean>>('experiments.overrides');
  const entries = Object.entries(overrides ?? {}).sort(([a], [b]) => a.localeCompare(b));
  const [flagName, setFlagName] = useState('');
  const [flagEnabled, setFlagEnabled] = useState('true');

  const addOverride = () => {
    const name = flagName.trim();
    if (!name) return;
    void updateSetting('experiments.overrides', { ...overrides, [name]: flagEnabled === 'true' });
    setFlagName('');
  };

  const removeOverride = (name: string) => {
    const next = { ...overrides };
    delete next[name];
    void updateSetting('experiments.overrides', next);
  };

  return (
    <SettingsGroup title="Flag overrides" description="Force feature flags on or off for this app instance. Overrides are stored on the backend.">
      <div className="settings-override-form">
        <input
          type="text"
          className="ui-input settings-input settings-input--mono"
          aria-label="Flag name"
          placeholder="flag_name"
          value={flagName}
          onChange={(event) => setFlagName(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Enter') {
              event.preventDefault();
              addOverride();
            }
          }}
        />
        <SelectField
          label="Override value"
          value={flagEnabled}
          options={[
            { value: 'true', label: 'Enabled' },
            { value: 'false', label: 'Disabled' },
          ]}
          onChange={setFlagEnabled}
        />
        <button type="button" className="ui-btn ui-btn--primary" disabled={flagName.trim().length === 0} onClick={addOverride}>
          Add override
        </button>
      </div>
      {entries.length === 0 ? (
        <p className="settings-empty">No flag overrides yet.</p>
      ) : (
        <ul className="settings-override-list" role="list">
          {entries.map(([name, enabled]) => (
            <li key={name} className="settings-override-item">
              <code className="settings-override-item__name">{name}</code>
              <span className={`ui-badge ${enabled ? 'ui-badge--success' : 'ui-badge--danger'}`}>{enabled ? 'Enabled' : 'Disabled'}</span>
              <button type="button" className="ui-btn ui-btn--ghost ui-btn--sm" onClick={() => removeOverride(name)}>
                Remove
              </button>
            </li>
          ))}
        </ul>
      )}
      <div className="settings-override-actions">
        <button
          type="button"
          className="ui-btn ui-btn--danger"
          disabled={entries.length === 0}
          onClick={() => void updateSetting('experiments.overrides', {})}
        >
          Clear overrides
        </button>
      </div>
    </SettingsGroup>
  );
}

export function ExperimentsSettings() {
  const inspectorEnabled = useSetting<boolean>('experiments.inspectorEnabled');
  const showStaffOnly = useSetting<boolean>('experiments.showStaffOnly');
  const showAllPlatforms = useSetting<boolean>('experiments.showAllPlatforms');
  const showMetadata = useSetting<boolean>('experiments.showMetadata');
  const viewAsRole = useSetting<string>('experiments.viewAsRole');
  const viewAsPlatform = useSetting<string>('experiments.viewAsPlatform');

  return (
    <div className="settings-section">
      <SettingsGroup title="Experiment inspector" description="Inspect and filter enabled experiments.">
        <SettingsRow title="ExP flags inspector" description="Show the experiment flag inspector in developer views.">
          <ToggleSwitch
            label="ExP flags inspector"
            checked={inspectorEnabled}
            onChange={(next) => void updateSetting('experiments.inspectorEnabled', next)}
          />
        </SettingsRow>
        <SettingsRow title="Staff only" description="Limit the experiment list to staff audience experiments." disabled={!inspectorEnabled}>
          <ToggleSwitch
            label="Staff only experiments"
            checked={showStaffOnly}
            disabled={!inspectorEnabled}
            onChange={(next) => void updateSetting('experiments.showStaffOnly', next)}
          />
        </SettingsRow>
        <SettingsRow title="All platforms" description="Include experiments targeting platforms other than the current one." disabled={!inspectorEnabled}>
          <ToggleSwitch
            label="Show experiments for all platforms"
            checked={showAllPlatforms}
            disabled={!inspectorEnabled}
            onChange={(next) => void updateSetting('experiments.showAllPlatforms', next)}
          />
        </SettingsRow>
        <SettingsRow title="Show metadata" description="Show audience, platform and flag identifiers next to each experiment." disabled={!inspectorEnabled}>
          <ToggleSwitch
            label="Show experiment metadata"
            checked={showMetadata}
            disabled={!inspectorEnabled}
            onChange={(next) => void updateSetting('experiments.showMetadata', next)}
          />
        </SettingsRow>
        <SettingsRow title="View as role" description="Preview which experiments different account roles would receive." disabled={!inspectorEnabled}>
          <SelectField
            label="View as role"
            value={viewAsRole}
            disabled={!inspectorEnabled}
            options={EXPERIMENT_ROLES.map((value) => ({ value, label: ROLE_LABELS[value] }))}
            onChange={(next) => void updateSetting('experiments.viewAsRole', next)}
          />
        </SettingsRow>
        <SettingsRow title="View as platform" description="Preview which experiments other platforms would receive." disabled={!inspectorEnabled}>
          <SelectField
            label="View as platform"
            value={viewAsPlatform}
            disabled={!inspectorEnabled}
            options={EXPERIMENT_PLATFORMS.map((value) => ({ value, label: PLATFORM_LABELS[value] }))}
            onChange={(next) => void updateSetting('experiments.viewAsPlatform', next)}
          />
        </SettingsRow>
      </SettingsGroup>

      <FlagOverridesEditor />
    </div>
  );
}
