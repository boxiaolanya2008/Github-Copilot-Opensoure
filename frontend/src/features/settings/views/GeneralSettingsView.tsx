import { useState } from 'react';
import { updateSetting, useSetting } from '@/stores/settingsStore';
import { SettingsSection } from '../SettingsSection';
import { SettingsRow } from '../SettingsRow';
import {
  SettingsButton,
  SettingsSelect,
  SettingsSlider,
  SettingsSwitch,
} from '../SettingsControls';
import { sectionMeta } from '../meta';

const UPDATE_CHANNEL_OPTIONS = [
  { value: 'stable', label: 'Stable' },
  { value: 'prerelease', label: 'Prerelease' },
  { value: 'nightly', label: 'Nightly' },
];

const FIND_POSITION_OPTIONS = [
  { value: 'topLeft', label: 'Top left' },
  { value: 'topCenter', label: 'Top center' },
  { value: 'topRight', label: 'Top right' },
  { value: 'bottomLeft', label: 'Bottom left' },
  { value: 'bottomCenter', label: 'Bottom center' },
  { value: 'bottomRight', label: 'Bottom right' },
];

const SOUND_OPTIONS = [
  { value: 'builtin:success', label: 'Default' },
  { value: 'builtin:notification', label: 'Notification' },
  { value: 'none', label: 'None' },
];

function AboutCard() {
  const [checking, setChecking] = useState(false);
  const version = 'v0.2.0';
  return (
    <div className="flex w-full items-center gap-2 rounded-medium border border-muted p-3">
      <div className="flex size-12 shrink-0 items-center justify-center overflow-hidden rounded-large border border-muted bg-muted text-default">
        <svg xmlns="http://www.w3.org/2000/svg" width="32" height="32" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
          <path d="M6.766 11.328c-2.063-.25-3.516-1.734-3.516-3.656 0-.781.281-1.625.75-2.188-.203-.515-.172-1.609.063-2.062.625-.078 1.468.25 1.968.703.594-.187 1.219-.281 1.985-.281.765 0 1.39.094 1.953.265.484-.437 1.344-.765 1.969-.687.218.422.25 1.515.046 2.047.5.593.766 1.39.766 2.203 0 1.922-1.453 3.375-3.547 3.64.531.344.89 1.094.89 1.954v1.625c0 .468.391.734.86.547C13.781 14.359 16 11.53 16 8.03 16 3.61 12.406 0 7.984 0 3.563 0 0 3.61 0 8.031a7.88 7.88 0 0 0 5.172 7.422c.422.156.828-.125.828-.547v-1.25c-.219.094-.5.156-.75.156-1.031 0-1.64-.562-2.078-1.609-.172-.422-.36-.672-.719-.719-.187-.015-.25-.093-.25-.187 0-.188.313-.328.625-.328.453 0 .844.281 1.25.86.313.452.64.655 1.031.655s.641-.14 1-.5c.266-.265.47-.5.657-.656" />
        </svg>
      </div>
      <div className="flex min-w-0 flex-1 items-center gap-2">
        <div className="min-w-0 flex-1">
          <h3 className="text-body-ui leading-body-ui font-semibold text-default">GitHub Copilot {version}</h3>
          <p className="mt-0.5 text-body-ui leading-body-ui tabular-nums text-muted">
            {checking ? 'Checking for updates' : 'Check for updates'}
          </p>
        </div>
      </div>
      <div className="flex shrink-0 flex-wrap items-center justify-end gap-2">
        <SettingsButton
          disabled={checking}
          onClick={() => {
            setChecking(true);
            window.setTimeout(() => setChecking(false), 1200);
          }}
        >
          {checking ? 'Checking for updates' : 'Check for updates'}
        </SettingsButton>
      </div>
    </div>
  );
}

export function GeneralSettingsView() {
  const autoUpdate = useSetting<boolean>('updates.autoUpdate');
  const updateChannel = useSetting<string>('updates.channel');
  const storageLocation = useSetting<string>('workspace.storageLocation');
  const themeName = useSetting<string>('appearance.theme.name');
  const themeMode = useSetting<string>('appearance.theme.mode');
  const launchAtLogin = useSetting<boolean>('general.launchAtLogin');
  const trayMenu = useSetting<boolean>('window.trayMenu');
  const closeToTray = useSetting<boolean>('window.closeToTray');
  const skipDeleteChat = useSetting<boolean>('confirmations.skipDeleteChat');
  const skipDeleteView = useSetting<boolean>('confirmations.skipDeleteView');
  const skipDeleteMarkdownComment = useSetting<boolean>('confirmations.skipDeleteMarkdownComment');
  const findPosition = useSetting<string>('workspace.find.position');
  const soundEnabled = useSetting<boolean>('notifications.sound.enabled');
  const sessionCompleteSound = useSetting<string>('notifications.sound.selected');
  const needsInputSound = useSetting<string>('notifications.sound.needsInput');
  const soundVolume = useSetting<number>('notifications.sound.volume');
  const streamerMode = useSetting<boolean>('privacy.streamerMode');
  const onboardingChecklist = useSetting<boolean>('general.onboardingChecklist');

  return (
    <div className="space-y-9">
      <SettingsSection meta={sectionMeta('general-about')} renderHeader={false}>
        <AboutCard />
      </SettingsSection>

      <SettingsSection
        meta={sectionMeta('general-auto-update')}
        control={(descriptionId) => (
          <SettingsSwitch
            label="Automatically check for updates"
            checked={autoUpdate}
            describedBy={descriptionId}
            onCheckedChange={(checked) => void updateSetting('updates.autoUpdate', checked)}
          />
        )}
      >
        <div className="mt-5">
          <SettingsRow title="Update channel" description="Choose stable releases or opt into prerelease builds." subSettingId="channel">
            {(descriptionId) => (
              <SettingsSelect
                label="Update channel"
                value={updateChannel}
                describedBy={descriptionId}
                options={UPDATE_CHANNEL_OPTIONS}
                onChange={(value) => void updateSetting('updates.channel', value)}
              />
            )}
          </SettingsRow>
        </div>
      </SettingsSection>

      <SettingsSection meta={sectionMeta('general-workspace-location')}>
        <div className="mt-5 flex items-center justify-between gap-4">
          <div className="flex min-w-0 flex-1 items-center gap-2 rounded-medium bg-muted px-3 py-2">
            <span className="shrink-0 text-muted">▣</span>
            <p className="min-w-0 flex-1 truncate font-mono text-body-small text-default" data-testid="workspace-location-value">
              {storageLocation || '~/Copilot'}
            </p>
          </div>
          <SettingsButton
            data-testid="workspace-location-change-button"
            onClick={() => {
              if (typeof window !== 'undefined' && typeof window.prompt === 'function') {
                const next = window.prompt('Choose storage location', storageLocation || '~/Copilot');
                if (typeof next === 'string') void updateSetting('workspace.storageLocation', next);
              }
            }}
          >
            Change location…
          </SettingsButton>
        </div>
      </SettingsSection>

      <SettingsSection meta={sectionMeta('general-theme')}>
        <div className="mt-2 flex flex-col gap-2 rounded-medium bg-muted p-3 @md:flex-row @md:items-center @md:justify-between @md:gap-4">
          <div className="flex min-w-0 flex-1 flex-wrap items-center gap-3">
            <div className="flex flex-col gap-1">
              <span className="text-body-ui font-medium text-default">{themeName}</span>
              <span className="text-caption text-muted">{themeMode === 'dark' ? 'Dark' : themeMode === 'light' ? 'Light' : 'System'}</span>
            </div>
          </div>
          <div className="shrink-0">
            <SettingsButton onClick={() => window.dispatchEvent(new CustomEvent('copilot:open-settings-tab', { detail: 'themes' }))}>
              Change theme
            </SettingsButton>
          </div>
        </div>
      </SettingsSection>

      <SettingsSection
        meta={{ id: 'general-tray-menu', title: 'Show in system tray' }}
        control={(descriptionId) => (
          <SettingsSwitch
            label="Show in system tray"
            checked={trayMenu}
            describedBy={descriptionId}
            onCheckedChange={(checked) => void updateSetting('window.trayMenu', checked)}
          />
        )}
      >
        <div className="mt-5 space-y-5">
          <SettingsRow title="Keep running when window is closed" description="When you close the window, keep GitHub Copilot running in the system tray instead of quitting. Sessions keep running in the background." subSettingId="close-to-tray">
            {(descriptionId) => (
              <SettingsSwitch
                label="Keep running when window is closed"
                checked={closeToTray}
                describedBy={descriptionId}
                onCheckedChange={(checked) => void updateSetting('window.closeToTray', checked)}
              />
            )}
          </SettingsRow>
        </div>
      </SettingsSection>

      <SettingsSection meta={sectionMeta('general-launch-at-login')}>
        <div className="mt-4 flex flex-col gap-4">
          <SettingsSwitch
            label="Start on system start"
            checked={launchAtLogin}
            onCheckedChange={(checked) => void updateSetting('general.launchAtLogin', checked)}
          />
        </div>
      </SettingsSection>

      <SettingsSection meta={sectionMeta('general-delete-chat-confirmation')}>
        <div className="mt-4 flex flex-col gap-4">
          <SettingsSwitch
            label="Delete chats without confirmation"
            checked={skipDeleteChat}
            onCheckedChange={(checked) => void updateSetting('confirmations.skipDeleteChat', checked)}
          />
        </div>
      </SettingsSection>

      <SettingsSection meta={sectionMeta('general-delete-view-confirmation')}>
        <div className="mt-4 flex flex-col gap-4">
          <SettingsSwitch
            label="Delete My work views without confirmation"
            checked={skipDeleteView}
            onCheckedChange={(checked) => void updateSetting('confirmations.skipDeleteView', checked)}
          />
        </div>
      </SettingsSection>

      <SettingsSection meta={sectionMeta('general-delete-markdown-comment-confirmation')}>
        <div className="mt-4 flex flex-col gap-4">
          <SettingsSwitch
            label="Delete Markdown comments without confirmation"
            checked={skipDeleteMarkdownComment}
            onCheckedChange={(checked) => void updateSetting('confirmations.skipDeleteMarkdownComment', checked)}
          />
        </div>
      </SettingsSection>

      <SettingsSection meta={sectionMeta('general-find-in-workspace-position')}>
        <div className="mt-5">
          <SettingsRow title="Find in workspace position" description="Position of the find-in-workspace dialog when active." subSettingId="find-in-workspace-position">
            {(descriptionId) => (
              <SettingsSelect
                label="Find in workspace position"
                value={findPosition}
                describedBy={descriptionId}
                options={FIND_POSITION_OPTIONS}
                onChange={(value) => void updateSetting('workspace.find.position', value)}
              />
            )}
          </SettingsRow>
        </div>
      </SettingsSection>

      <SettingsSection
        meta={sectionMeta('general-notification-sound')}
        control={(descriptionId) => (
          <SettingsSwitch
            label="Enable sound"
            checked={soundEnabled}
            describedBy={descriptionId}
            onCheckedChange={(checked) => void updateSetting('notifications.sound.enabled', checked)}
          />
        )}
      >
        <div className="mt-2 flex flex-col gap-5">
          <SettingsRow title="Session complete sound" description="Sound when a session's task is complete." subSettingId="session-complete-sound">
            {(descriptionId) => (
              <SettingsSelect
                label="Session complete sound"
                value={sessionCompleteSound}
                describedBy={descriptionId}
                disabled={!soundEnabled}
                options={SOUND_OPTIONS}
                onChange={(value) => void updateSetting('notifications.sound.selected', value)}
              />
            )}
          </SettingsRow>
          <SettingsRow title="Needs input sound" description="Sound when a session needs your input." subSettingId="needs-input-sound">
            {(descriptionId) => (
              <SettingsSelect
                label="Needs input sound"
                value={needsInputSound}
                describedBy={descriptionId}
                disabled={!soundEnabled}
                options={SOUND_OPTIONS}
                onChange={(value) => void updateSetting('notifications.sound.needsInput', value)}
              />
            )}
          </SettingsRow>
          <SettingsRow title="Volume" description="Adjust notification volume." subSettingId="volume">
            {() => (
              <SettingsSlider
                label="Volume"
                value={soundVolume}
                min={0}
                max={1}
                step={0.05}
                onChange={(value) => void updateSetting('notifications.sound.volume', value)}
              />
            )}
          </SettingsRow>
        </div>
      </SettingsSection>

      <SettingsSection meta={sectionMeta('general-streamer-mode')}>
        <div className="mt-4">
          <SettingsSwitch
            label="Streamer Mode"
            checked={streamerMode}
            onCheckedChange={(checked) => void updateSetting('privacy.streamerMode', checked)}
          />
        </div>
      </SettingsSection>

      <SettingsSection meta={sectionMeta('general-onboarding-checklist')}>
        <div className="mt-4">
          <SettingsSwitch
            label="Getting started checklist"
            checked={onboardingChecklist}
            onCheckedChange={(checked) => void updateSetting('general.onboardingChecklist', checked)}
          />
        </div>
      </SettingsSection>

      <SettingsSection meta={sectionMeta('general-home-background')} />
    </div>
  );
}

export default GeneralSettingsView;
