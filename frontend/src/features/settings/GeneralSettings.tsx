import { CONVERSATION_VERBOSITIES, FIND_POSITIONS, UPDATE_CHANNELS } from '@shared/domain/settings';
import { resetAllSettings, updateSetting, useSetting, useSettingPending } from '@/stores/settingsStore';
import { SelectField, TextField, ToggleSwitch } from './SettingsControls';
import { SettingsGroup, SettingsRow } from './SettingsRow';

const UPDATE_CHANNEL_LABELS: Record<(typeof UPDATE_CHANNELS)[number], string> = {
  stable: 'Stable releases',
  prerelease: 'Prerelease builds',
  nightly: 'Nightly builds',
};

const FIND_POSITION_LABELS: Record<(typeof FIND_POSITIONS)[number], string> = {
  topLeft: 'Top left',
  topCenter: 'Top center',
  topRight: 'Top right',
  bottomLeft: 'Bottom left',
  bottomCenter: 'Bottom center',
  bottomRight: 'Bottom right',
};

const VERBOSITY_LABELS: Record<(typeof CONVERSATION_VERBOSITIES)[number], string> = {
  minimal: 'Minimal',
  balanced: 'Balanced',
  detailed: 'Detailed',
};

const SKIP_CONFIRMATIONS = [
  {
    key: 'confirmations.skipDeleteChat',
    title: 'Delete chats without confirmation',
    description: 'Skip the confirmation dialog when deleting chats.',
  },
  {
    key: 'confirmations.skipDeleteSession',
    title: 'Delete sessions without confirmation',
    description: 'Skip the confirmation dialog when deleting sessions.',
  },
  {
    key: 'confirmations.skipArchiveSession',
    title: 'Archive sessions without confirmation',
    description: 'Skip the confirmation dialog when archiving sessions.',
  },
  {
    key: 'confirmations.skipDeleteView',
    title: 'Delete My work views without confirmation',
    description: 'Skip the confirmation dialog when deleting My work views.',
  },
  {
    key: 'confirmations.skipDeleteMarkdownComment',
    title: 'Delete Markdown comments without confirmation',
    description: 'Skip the confirmation dialog when deleting Markdown comments and their replies.',
  },
  {
    key: 'confirmations.skipCloseTerminal',
    title: 'Close terminals without confirmation',
    description: 'Skip the confirmation dialog when closing terminals with running processes.',
  },
  {
    key: 'confirmations.skipEditMessage',
    title: 'Edit messages without confirmation',
    description: 'Skip the confirmation dialog when editing a sent message.',
  },
  {
    key: 'confirmations.skipRetryResponse',
    title: 'Retry responses without confirmation',
    description: 'Skip the confirmation dialog when retrying a response.',
  },
] as const;

function ConfirmationRow({ settingKey, title, description }: { settingKey: string; title: string; description: string }) {
  const checked = useSetting<boolean>(settingKey);
  return (
    <SettingsRow title={title} description={description}>
      <ToggleSwitch label={title} checked={checked} onChange={(next) => void updateSetting(settingKey, next)} />
    </SettingsRow>
  );
}

export function GeneralSettings() {
  const autoUpdate = useSetting<boolean>('updates.autoUpdate');
  const channel = useSetting<string>('updates.channel');
  const storageLocation = useSetting<string>('workspace.storageLocation');
  const findPosition = useSetting<string>('workspace.find.position');
  const trayMenu = useSetting<boolean>('window.trayMenu');
  const closeToTray = useSetting<boolean>('window.closeToTray');
  const defaultAgent = useSetting<string | null>('sessions.defaultAgent');
  const imageWatermark = useSetting<boolean>('sessions.imageWatermark');
  const verbosity = useSetting<string>('conversation.verbosity');
  const reasoningCollapsed = useSetting<boolean>('conversation.reasoning.collapsed');
  const resetting = useSettingPending('all');

  return (
    <div className="settings-section">
      <SettingsGroup title="Updates" description="Control how the app checks for new versions.">
        <SettingsRow
          title="Automatically check for updates"
          description="Check for new versions in the background. When off, you can still check manually at any time."
        >
          <ToggleSwitch
            label="Automatically check for updates"
            checked={autoUpdate}
            onChange={(next) => void updateSetting('updates.autoUpdate', next)}
          />
        </SettingsRow>
        <SettingsRow title="Update channel" description="Choose stable releases or opt into prerelease builds." disabled={!autoUpdate}>
          <SelectField
            label="Update channel"
            value={channel}
            disabled={!autoUpdate}
            options={UPDATE_CHANNELS.map((value) => ({ value, label: UPDATE_CHANNEL_LABELS[value] }))}
            onChange={(next) => void updateSetting('updates.channel', next)}
          />
        </SettingsRow>
      </SettingsGroup>

      <SettingsGroup title="Workspace" description="Where repositories are stored and how find-in-workspace behaves.">
        <SettingsRow title="Storage location" description="Where repositories are stored. Leave empty to use the default app data folder." stacked>
          <TextField
            label="Storage location"
            value={storageLocation}
            placeholder="Default app data folder"
            onCommit={(next) => void updateSetting('workspace.storageLocation', next.trim())}
          />
        </SettingsRow>
        <SettingsRow title="Find in workspace position" description="Position of the find-in-workspace dialog when active.">
          <SelectField
            label="Find in workspace position"
            value={findPosition}
            options={FIND_POSITIONS.map((value) => ({ value, label: FIND_POSITION_LABELS[value] }))}
            onChange={(next) => void updateSetting('workspace.find.position', next)}
          />
        </SettingsRow>
      </SettingsGroup>

      <SettingsGroup title="System tray" description="Keep the app running in the background when its window is closed.">
        <SettingsRow title="Show in system tray" description="Keep a tray icon while the app runs in the background.">
          <ToggleSwitch label="Show in system tray" checked={trayMenu} onChange={(next) => void updateSetting('window.trayMenu', next)} />
        </SettingsRow>
        <SettingsRow
          title="Keep running when window is closed"
          description="Sessions keep running in the background instead of quitting the app."
          disabled={!trayMenu}
        >
          <ToggleSwitch
            label="Keep running when window is closed"
            checked={closeToTray}
            disabled={!trayMenu}
            onChange={(next) => void updateSetting('window.closeToTray', next)}
          />
        </SettingsRow>
      </SettingsGroup>

      <SettingsGroup title="Sessions" description="Defaults used when new sessions and conversations are created.">
        <SettingsRow
          title="Default agent"
          description="Agent used for new sessions. Leave empty to use the last selected agent."
          stacked
        >
          <TextField
            label="Default agent"
            value={defaultAgent ?? ''}
            placeholder="Last selected agent"
            onCommit={(next) => {
              const trimmed = next.trim();
              void updateSetting('sessions.defaultAgent', trimmed.length > 0 ? trimmed : null);
            }}
          />
        </SettingsRow>
        <SettingsRow title="Verbosity" description="How much detail session responses include by default.">
          <SelectField
            label="Verbosity"
            value={verbosity}
            options={CONVERSATION_VERBOSITIES.map((value) => ({ value, label: VERBOSITY_LABELS[value] }))}
            onChange={(next) => void updateSetting('conversation.verbosity', next)}
          />
        </SettingsRow>
        <SettingsRow title="Collapse reasoning by default" description="Start with the reasoning section collapsed in conversations.">
          <ToggleSwitch
            label="Collapse reasoning by default"
            checked={reasoningCollapsed}
            onChange={(next) => void updateSetting('conversation.reasoning.collapsed', next)}
          />
        </SettingsRow>
        <SettingsRow
          title="Add 'Made with AI' label to generated images"
          description="Include an attribution label on images generated during a session."
        >
          <ToggleSwitch
            label="Add 'Made with AI' label to generated images"
            checked={imageWatermark}
            onChange={(next) => void updateSetting('sessions.imageWatermark', next)}
          />
        </SettingsRow>
      </SettingsGroup>

      <SettingsGroup title="Confirmations" description="Choose which destructive actions skip the confirmation dialog.">
        {SKIP_CONFIRMATIONS.map((entry) => (
          <ConfirmationRow key={entry.key} settingKey={entry.key} title={entry.title} description={entry.description} />
        ))}
      </SettingsGroup>

      <SettingsGroup title="Reset" description="Restore every setting on this page to its default value.">
        <SettingsRow title="Reset all settings" description="This resets all reconstructed setting domains to their defaults.">
          <button
            type="button"
            className="ui-btn ui-btn--danger"
            disabled={resetting}
            onClick={() => {
              void resetAllSettings();
            }}
          >
            {resetting ? 'Resetting…' : 'Reset all settings'}
          </button>
        </SettingsRow>
      </SettingsGroup>
    </div>
  );
}
