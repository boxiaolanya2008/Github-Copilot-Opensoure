import { useEffect, useState } from 'react';
import { requestAccountsList, useAccountStore } from '@/stores/accountStore';
import { updateSetting, useSetting } from '@/stores/settingsStore';
import { AccountSettingsSection } from '@/features/auth';
import { ModelProvidersSettings } from '@/features/modelProviders';
import { SettingsSection } from '../SettingsSection';
import { SettingsRow } from '../SettingsRow';
import { InlineBanner, SettingsSelect, SettingsSwitch } from '../SettingsControls';
import { sectionMeta } from '../meta';

const VOICE_DEVICE_OPTIONS = [{ value: 'default', label: 'System default' }];

const VOICE_LANGUAGE_OPTIONS = [
  { value: 'auto', label: 'Auto' },
  { value: 'en', label: 'English' },
];

export function ComputerUseSettingsView() {
  const enabled = useSetting<boolean>('computerUse.enabled');
  const browserUse = useSetting<boolean>('computerUse.browserUse');
  return (
    <div className="space-y-9">
      <SettingsSection meta={sectionMeta('computer-use-general')}>
        <div className="mt-4">
          <SettingsSwitch
            label="Enable Computer Use"
            checked={enabled === true}
            onCheckedChange={(checked) => void updateSetting('computerUse.enabled', checked)}
          />
        </div>
      </SettingsSection>
      <SettingsSection meta={sectionMeta('computer-use-browser-use')}>
        <div className="mt-4">
          <SettingsSwitch
            label="Enable Browser Use"
            checked={browserUse === true}
            onCheckedChange={(checked) => void updateSetting('computerUse.browserUse', checked)}
          />
        </div>
      </SettingsSection>
    </div>
  );
}

export function ModelProvidersSettingsView() {
  return <ModelProvidersSettings />;
}

export function CloudProjectsSettingsView() {
  const needsYou = useSetting<boolean>('notifications.cloudProjects.needsYou');
  return (
    <div className="space-y-9">
      <SettingsSection meta={sectionMeta('cloud-projects-connection')} />
      <SettingsSection meta={sectionMeta('cloud-projects-autonomy')} />
      <SettingsSection meta={sectionMeta('cloud-projects-inbox')} />
      <SettingsSection meta={sectionMeta('cloud-projects-environments')} />
      <SettingsSection meta={sectionMeta('cloud-projects-connectors')} />
      <SettingsSection meta={sectionMeta('cloud-projects-notifications')}>
        <div className="mt-5">
          <SettingsRow title="Needs you" subSettingId="needs-you">
            {(descriptionId) => (
              <SettingsSwitch
                label="Needs you"
                checked={needsYou === true}
                describedBy={descriptionId}
                onCheckedChange={(checked) => void updateSetting('notifications.cloudProjects.needsYou', checked)}
              />
            )}
          </SettingsRow>
        </div>
      </SettingsSection>
    </div>
  );
}

export function VoiceModeSettingsView() {
  const inputDevice = useSetting<string>('voice.inputDevice');
  const pushToTalk = useSetting<boolean>('voice.pushToTalk');
  const pauseMedia = useSetting<boolean>('voice.pauseMedia');
  const language = useSetting<string>('voice.dictationLanguage');
  return (
    <div className="space-y-9">
      <SettingsSection meta={sectionMeta('voice-mode-input-device')}>
        <div className="mt-5">
          <SettingsRow title="Input device" description="Choose which microphone Voice dictation should use when recording." subSettingId="input-device">
            {(descriptionId) => (
              <SettingsSelect
                label="Input device"
                value={inputDevice}
                describedBy={descriptionId}
                options={VOICE_DEVICE_OPTIONS}
                onChange={(value) => void updateSetting('voice.inputDevice', value)}
              />
            )}
          </SettingsRow>
        </div>
      </SettingsSection>
      <SettingsSection meta={sectionMeta('voice-mode-recording-behavior')}>
        <div className="mt-4">
          <SettingsSwitch
            label="Push to talk"
            checked={pushToTalk === true}
            onCheckedChange={(checked) => void updateSetting('voice.pushToTalk', checked)}
          />
        </div>
      </SettingsSection>
      <SettingsSection meta={sectionMeta('voice-mode-pause-media')}>
        <div className="mt-4">
          <SettingsSwitch
            label="Pause media during voice dictation"
            checked={pauseMedia !== false}
            onCheckedChange={(checked) => void updateSetting('voice.pauseMedia', checked)}
          />
        </div>
      </SettingsSection>
      <SettingsSection meta={sectionMeta('voice-mode-language')}>
        <div className="mt-5">
          <SettingsRow title="Dictation language" description="Choose a language or use Auto to detect it. Applies to your next recording.">
            {(descriptionId) => (
              <SettingsSelect
                label="Dictation language"
                value={language}
                describedBy={descriptionId}
                options={VOICE_LANGUAGE_OPTIONS}
                onChange={(value) => void updateSetting('voice.dictationLanguage', value)}
              />
            )}
          </SettingsRow>
        </div>
      </SettingsSection>
    </div>
  );
}

export function AccountSettingsView() {
  const accountsLoaded = useAccountStore((state) => state.accountsLoaded);
  const accounts = useAccountStore((state) => state.accounts);
  const [loadError, setLoadError] = useState<string | null>(null);

  useEffect(() => {
    if (accountsLoaded) return;
    let active = true;
    requestAccountsList().catch((cause) => {
      if (active) setLoadError(cause instanceof Error ? cause.message : 'Could not load accounts.');
    });
    return () => {
      active = false;
    };
  }, [accountsLoaded]);

  return (
    <div className="space-y-9">
      {loadError && <InlineBanner tone="error">{loadError}</InlineBanner>}
      {!accountsLoaded && !loadError && <p className="text-body-ui text-muted">Loading accounts…</p>}
      {accountsLoaded && (
        <SettingsSection meta={sectionMeta('account-github-com')}>
          <div className="mt-4">
            <AccountSettingsSection />
          </div>
        </SettingsSection>
      )}
      {accountsLoaded && accounts.length === 0 && (
        <p className="text-body-small text-muted">
          Sign in from Accounts above or use the GitHub tab to connect with a personal access token.
        </p>
      )}
    </div>
  );
}
