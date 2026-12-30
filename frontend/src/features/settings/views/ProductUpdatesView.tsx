import { useCallback, useEffect, useRef, useState } from 'react';
import { APP_VERSION, DIAGNOSTICS_COMMANDS, type UpdatesCheckResponse } from '@shared/domain/diagnostics';
import { resolveUpdateChannel, type UpdateStatus } from '@shared/domain/updates';
import { wsInvoke } from '@/protocol/client';
import { updateSetting, useSetting } from '@/stores/settingsStore';
import { SettingsSection } from '../SettingsSection';
import { SettingsRow } from '../SettingsRow';
import { SettingsButton, SettingsSelect, SettingsSwitch } from '../SettingsControls';
import { sectionMeta } from '../meta';
import {
  UPDATE_CHANNEL_OPTIONS,
  describeUpdateStatus,
  getUpdateBridge,
  updateProgressLabel,
} from '../../productUpdates/updateBridge';

function statusTestId(status: UpdateStatus | null): string {
  if (!status) return 'update-status-idle';
  return `update-status-${status.state}`;
}

export function ProductUpdatesView() {
  const autoUpdate = useSetting<boolean>('updates.autoUpdate');
  const channelSetting = useSetting<string>('updates.channel');
  const channel = resolveUpdateChannel(channelSetting);
  const channelOption: 'stable' | 'prerelease' = channel === 'beta' ? 'prerelease' : 'stable';
  const bridge = getUpdateBridge();

  const [currentVersion, setCurrentVersion] = useState<string>(APP_VERSION);
  const [status, setStatus] = useState<UpdateStatus | null>(null);
  const [busy, setBusy] = useState(false);
  const [webNotice, setWebNotice] = useState<string | null>(null);
  const mounted = useRef(true);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  useEffect(() => {
    if (!bridge) return;
    let active = true;
    if (typeof bridge.getAppVersion === 'function') {
      bridge
        .getAppVersion()
        .then((version) => {
          if (active && typeof version === 'string' && version) setCurrentVersion(version);
        })
        .catch(() => {});
    }
    if (typeof bridge.getUpdateStatus === 'function') {
      bridge
        .getUpdateStatus()
        .then((initial) => {
          if (active && initial && typeof initial === 'object') setStatus(initial);
        })
        .catch(() => {});
    }
    const unsubscribe = bridge.onUpdateStatus?.((next) => {
      if (active) setStatus(next);
    });
    return () => {
      active = false;
      if (typeof unsubscribe === 'function') unsubscribe();
      else bridge.offUpdateStatus?.();
    };
  }, [bridge]);

  const check = useCallback(async () => {
    if (!bridge?.checkForUpdates) {
      setWebNotice('Automatic updates are only available in the desktop app.');
      return;
    }
    setBusy(true);
    try {
      const next = await bridge.checkForUpdates({ channel, autoUpdate });
      if (mounted.current) setStatus(next);
    } catch (error) {
      if (mounted.current) {
        setStatus({ state: 'error', currentVersion, error: error instanceof Error ? error.message : String(error) });
      }
    } finally {
      if (mounted.current) setBusy(false);
    }
  }, [bridge, channel, autoUpdate, currentVersion]);

  const changeAutoUpdate = useCallback(
    async (checked: boolean) => {
      const ok = await updateSetting('updates.autoUpdate', checked);
      if (ok) await bridge?.setUpdatePreferences?.({ autoUpdate: checked, channel });
    },
    [bridge, channel],
  );

  const changeChannel = useCallback(
    async (value: string) => {
      const ok = await updateSetting('updates.channel', value);
      if (ok) await bridge?.setUpdatePreferences?.({ channel: resolveUpdateChannel(value), autoUpdate });
    },
    [bridge, autoUpdate],
  );

  const download = useCallback(async () => {
    if (!bridge?.downloadUpdate) return;
    setBusy(true);
    try {
      const next = await bridge.downloadUpdate();
      if (mounted.current) setStatus(next);
    } catch (error) {
      if (mounted.current) {
        setStatus({ state: 'error', currentVersion, error: error instanceof Error ? error.message : String(error) });
      }
    } finally {
      if (mounted.current) setBusy(false);
    }
  }, [bridge, currentVersion]);

  const install = useCallback(async () => {
    if (!bridge?.installUpdate) return;
    try {
      const next = await bridge.installUpdate();
      if (mounted.current) setStatus(next);
    } catch (error) {
      if (mounted.current) {
        setStatus({ state: 'error', currentVersion, error: error instanceof Error ? error.message : String(error) });
      }
    }
  }, [bridge, currentVersion]);

  const checkReleaseNotes = useCallback(async () => {
    try {
      const result = await wsInvoke<UpdatesCheckResponse>(DIAGNOSTICS_COMMANDS.updatesCheck);
      if (result.releaseUrl) window.open(result.releaseUrl, '_blank', 'noopener,noreferrer');
    } catch {
      // Release notes are optional when the backend has no releases repository.
    }
  }, []);

  const state = status?.state ?? 'idle';
  const label = describeUpdateStatus(status);
  const progress = status ? updateProgressLabel(status) : null;
  const releaseNotesUrl = status?.manifest?.releaseUrl;
  const releaseNotes = status?.manifest?.notes;

  if (!bridge) {
    return (
      <div className="space-y-9" data-testid="product-updates-view">
        <SettingsSection meta={sectionMeta('general-about')} renderHeader={false}>
          <div className="flex w-full items-center gap-2 rounded-medium border border-muted p-3">
            <div className="min-w-0 flex-1">
              <h3 className="text-body-ui leading-body-ui font-semibold text-default">GitHub Copilot v{currentVersion}</h3>
              <p className="mt-0.5 text-body-ui text-muted" data-testid="update-status-desktop-only">
                Automatic updates are only available in the desktop app.
              </p>
            </div>
            <SettingsButton disabled onClick={() => void check()}>
              Check for updates
            </SettingsButton>
          </div>
          {webNotice && (
            <p role="status" className="mt-2 text-body-small text-muted">
              {webNotice}
            </p>
          )}
        </SettingsSection>
      </div>
    );
  }

  return (
    <div className="space-y-9" data-testid="product-updates-view">
      <SettingsSection meta={sectionMeta('general-about')} renderHeader={false}>
        <div className="flex w-full flex-col gap-2">
          <div className="flex w-full items-center gap-2 rounded-medium border border-muted p-3">
            <div className="flex min-w-0 flex-1 flex-col">
              <h3 className="text-body-ui leading-body-ui font-semibold text-default">GitHub Copilot v{currentVersion}</h3>
              <p className="mt-0.5 text-body-ui leading-body-ui text-muted" data-testid={statusTestId(status)} role="status" aria-live="polite">
                {label}
                {progress ? ` (${progress})` : null}
              </p>
              {status?.error && (
                <p className="mt-0.5 text-body-small text-danger" data-testid="update-error-message">
                  {status.error}
                </p>
              )}
            </div>
            <div className="flex shrink-0 flex-wrap items-center justify-end gap-2">
              {state === 'available' && (
                <SettingsButton variant="primary" disabled={busy} onClick={() => void download()}>
                  Download
                </SettingsButton>
              )}
              {state === 'downloaded' && (
                <SettingsButton variant="primary" disabled={busy} onClick={() => void install()}>
                  Restart to install
                </SettingsButton>
              )}
              {state === 'error' && status?.manifest ? (
                <SettingsButton variant="primary" disabled={busy} onClick={() => void download()}>
                  Retry
                </SettingsButton>
              ) : null}
              <SettingsButton disabled={busy || state === 'downloading' || state === 'installing'} onClick={() => void check()}>
                {state === 'checking' ? 'Checking…' : state === 'error' && !status?.manifest ? 'Retry' : 'Check for updates'}
              </SettingsButton>
            </div>
          </div>
          {(releaseNotesUrl || releaseNotes) && (
            <div className="rounded-medium border border-muted p-3 text-body-small text-muted" data-testid="update-release-notes">
              {releaseNotes && <p className="whitespace-pre-wrap">{releaseNotes}</p>}
              {releaseNotesUrl && (
                <a
                  className="mt-1 inline-block text-link underline"
                  href={releaseNotesUrl}
                  target="_blank"
                  rel="noreferrer"
                  data-testid="update-release-notes-link"
                >
                  View release notes
                </a>
              )}
            </div>
          )}
          {!releaseNotesUrl && !releaseNotes && (
            <SettingsButton variant="invisible" className="self-start" onClick={() => void checkReleaseNotes()}>
              View release notes
            </SettingsButton>
          )}
        </div>
      </SettingsSection>

      <SettingsSection
        meta={sectionMeta('general-auto-update')}
        control={(descriptionId) => (
          <SettingsSwitch
            label="Automatically check for updates"
            checked={autoUpdate}
            describedBy={descriptionId}
            onCheckedChange={(checked) => void changeAutoUpdate(checked)}
          />
        )}
      >
        <div className="mt-5">
          <SettingsRow title="Update channel" description="Choose stable releases or opt into beta builds." subSettingId="channel">
            {(descriptionId) => (
              <SettingsSelect
                label="Update channel"
                value={channelOption}
                describedBy={descriptionId}
                options={UPDATE_CHANNEL_OPTIONS}
                onChange={(value) => void changeChannel(value)}
              />
            )}
          </SettingsRow>
        </div>
      </SettingsSection>
    </div>
  );
}

export default ProductUpdatesView;
