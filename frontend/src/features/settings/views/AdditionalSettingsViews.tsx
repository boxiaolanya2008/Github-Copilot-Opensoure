import { useEffect, useState } from 'react';
import { wsInvoke } from '@/protocol/client';
import { featureFlagStore, useFeatureFlagStore } from '@/stores/featureFlagStore';
import { useAccountStore } from '@/stores/accountStore';
import { ExtensionsView } from '@/features/extensions';
import { SettingsSection } from '../SettingsSection';
import { SettingsRow } from '../SettingsRow';
import { InlineBanner, SettingsButton, SettingsSwitch } from '../SettingsControls';
import { sectionMeta } from '../meta';

const PAIRING_STATUS_UNAVAILABLE = 'Pairing status unavailable.';
const PAIRING_ACTION_FAILED = 'Pairing could not be accessed securely. Try again.';
const PAIRING_PENDING = 'A pairing request is in progress.';
const PAIRING_COPIED = 'Pairing value copied. Only share it with your companion device.';
const PAIRING_ROTATED = 'Pairing value rotated. Copy it to pair your companion device again.';

interface StreamDeckPairingResponse {
  configured?: boolean;
  value?: string;
}

export function CompanionDevicesSettingsView() {
  const [configured, setConfigured] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    wsInvoke<StreamDeckPairingResponse>('stream_deck_pairing', { action: 'status' }, { queueIfDisconnected: false })
      .then(
        (result) => {
          if (active) setConfigured(result?.configured === true);
        },
        () => {
          if (active) setError(PAIRING_STATUS_UNAVAILABLE);
        },
      );
    return () => {
      active = false;
    };
  }, []);

  const runAction = async (action: 'copy' | 'reset') => {
    if (busy) return;
    setBusy(true);
    setError(null);
    setStatusMessage(null);
    try {
      const result = await wsInvoke<StreamDeckPairingResponse>(
        'stream_deck_pairing',
        { action: action === 'copy' ? 'reveal' : 'reset' },
        { queueIfDisconnected: false },
      );
      setConfigured(result?.configured === true);
      if (action === 'reset') {
        setStatusMessage(PAIRING_ROTATED);
        return;
      }
      if (!result?.value) {
        setError('The app did not return a pairing value. Try again.');
        return;
      }
      try {
        await navigator.clipboard.writeText(result.value);
        setStatusMessage(PAIRING_COPIED);
      } catch {
        setError('Pairing value could not be copied. Reconnect Copilot and try again.');
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : PAIRING_ACTION_FAILED);
    } finally {
      setBusy(false);
    }
  };

  const statusText =
    configured === null
      ? PAIRING_STATUS_UNAVAILABLE
      : configured
        ? 'Pairing configured.'
        : 'Pairing not configured. Copy a pairing value to get started.';

  return (
    <div className="flex flex-col gap-9">
      <p className="text-body-small text-muted">
        Use companion devices to control Copilot. Available and enabled device integrations appear here. If none are
        shown, no device setup is currently available for your account.
      </p>
      <SettingsSection meta={sectionMeta('experimental-stream-deck-pairing')}>
        <div className="mt-5 space-y-3">
          <p className="text-body-small text-muted">{statusText} Live connection status is not available.</p>
          <p className="text-body-small text-muted">
            This value grants access to Copilot. Only share it with your companion device. Paste it into the Stream Deck
            plugin to pair.
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-mono text-body-small" aria-hidden="true">
              ••••••••••••••••
            </span>
            <SettingsButton disabled={busy} onClick={() => void runAction('copy')}>
              Copy pairing value
            </SettingsButton>
            <SettingsButton disabled={busy} onClick={() => void runAction('reset')}>
              Rotate pairing value
            </SettingsButton>
          </div>
          <p className="text-body-small text-muted">
            Rotating revokes the old value immediately. Copy the new value to pair your device again.
          </p>
          {busy && <p className="text-body-small text-muted">{PAIRING_PENDING}</p>}
          {statusMessage && <p className="text-body-small text-muted">{statusMessage}</p>}
          {error && (
            <p className="text-body-small text-danger" data-selectable="true">
              {error}
            </p>
          )}
        </div>
      </SettingsSection>
    </div>
  );
}

const MANAGED_POLICY_SECTIONS = [
  'managed-policies-access',
  'managed-policies-permissions',
  'managed-policies-models',
  'managed-policies-features',
  'managed-policies-plugins',
  'managed-policies-mcp',
  'managed-policies-sandbox',
  'managed-policies-telemetry',
  'managed-policies-other',
];

export function ManagedSettingsView() {
  const accounts = useAccountStore((state) => state.accounts);
  return (
    <div className="space-y-9">
      <SettingsSection meta={sectionMeta('managed-settings-account')}>
        <div className="mt-4 space-y-2">
          <p className="text-body-small text-muted">
            These settings are managed by your organization or configured on this device.
          </p>
          {accounts.length === 0 && (
            <p className="text-body-small text-muted">
              Connect a GitHub account in Accounts to view its managed settings.
            </p>
          )}
        </div>
      </SettingsSection>
      {MANAGED_POLICY_SECTIONS.map((id) => (
        <SettingsSection key={id} meta={sectionMeta(id)} />
      ))}
    </div>
  );
}

export function ExpFlagsSettingsView() {
  const flags = useFeatureFlagStore((state) => state.flags);
  const loaded = useFeatureFlagStore((state) => state.loaded);
  const loading = useFeatureFlagStore((state) => state.loading);
  const error = useFeatureFlagStore((state) => state.error);
  const pending = useFeatureFlagStore((state) => state.pending);

  useEffect(() => {
    if (!loaded && !loading) void featureFlagStore.getState().refresh();
  }, [loaded, loading]);

  return (
    <div className="space-y-9">
      <SettingsSection meta={sectionMeta('exp-flags-inspector')}>
        <div className="mt-5 space-y-5">
          {error && <InlineBanner tone="error">{error}</InlineBanner>}
          {!loaded && !error && <p className="text-body-small text-muted">Loading…</p>}
          {loaded && flags.length === 0 && <p className="text-body-small text-muted">No flags available.</p>}
          {flags.map((flag) => (
            <SettingsRow
              key={flag.id}
              title={flag.name}
              description={flag.description || flag.id}
              subSettingId={flag.id}
            >
              {(descriptionId) => (
                <SettingsSwitch
                  label={flag.name}
                  checked={flag.value}
                  disabled={pending[flag.id] === true}
                  describedBy={descriptionId}
                  onCheckedChange={(checked) => {
                    void featureFlagStore
                      .getState()
                      .setFlag(flag.id, checked)
                      .catch(() => {});
                  }}
                />
              )}
            </SettingsRow>
          ))}
        </div>
      </SettingsSection>
    </div>
  );
}

export function AgencySettingsView() {
  return (
    <div className="space-y-9">
      <SettingsSection meta={sectionMeta('agency-settings')} />
    </div>
  );
}

export function EnvironmentsSettingsView() {
  return (
    <div className="space-y-9">
      <SettingsSection meta={sectionMeta('environments-list')} />
      <SettingsSection meta={sectionMeta('environments-add')} />
      <SettingsSection meta={sectionMeta('environments-ssh')} />
    </div>
  );
}

export function McpServersSettingsView() {
  return <ExtensionsView />;
}

export function PluginsSettingsView() {
  return <ExtensionsView />;
}

export function SkillsSettingsView() {
  return <ExtensionsView />;
}
