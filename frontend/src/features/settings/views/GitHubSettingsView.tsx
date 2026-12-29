import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { wsInvoke } from '@/protocol/client';
import { accountStore, requestAccountsList, useAccountStore } from '@/stores/accountStore';
import { updateSetting, useSetting } from '@/stores/settingsStore';
import { SettingsSection } from '../SettingsSection';
import { InlineBanner, SettingsButton, SettingsTextInput } from '../SettingsControls';
import { sectionMeta } from '../meta';

const GITHUB_SIGN_IN_COMMAND = 'account_sign_in';
const GITHUB_OAUTH_CONFIG_COMMAND = 'github_oauth_config';
const DEFAULT_GITHUB_HOST = 'github.com';

type OAuthConfigSource = 'env' | 'settings' | null;

interface GithubOAuthConfigStatus {
  configured: boolean;
  clientIdConfigured: boolean;
  clientSecretConfigured: boolean;
  source: OAuthConfigSource;
}

function parseConfigStatus(result: unknown): GithubOAuthConfigStatus | null {
  if (!result || typeof result !== 'object') return null;
  const record = result as Record<string, unknown>;
  const source = record.source === 'env' || record.source === 'settings' ? record.source : null;
  return {
    configured: record.configured === true,
    clientIdConfigured: record.clientIdConfigured === true,
    clientSecretConfigured: record.clientSecretConfigured === true,
    source,
  };
}

function configStatusLabel(status: GithubOAuthConfigStatus | null, failed: boolean): string {
  if (failed) return 'Status unavailable';
  if (!status) return 'Checking…';
  if (!status.configured) return 'Not configured';
  return status.source === 'settings' ? 'Configured in settings' : 'Configured by the app';
}

interface OAuthOverrideFormProps {
  savedClientId: string;
  savedSecret: string;
  onConfigChanged: () => Promise<void>;
}

function OAuthOverrideForm({ savedClientId, savedSecret, onConfigChanged }: OAuthOverrideFormProps) {
  const [open, setOpen] = useState(false);
  const [clientIdDraft, setClientIdDraft] = useState('');
  const [secretDraft, setSecretDraft] = useState('');
  const [saving, setSaving] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const trimmedClientId = clientIdDraft.trim();
  const trimmedSecret = secretDraft.trim();
  const canSave = !saving && (trimmedClientId.length > 0 || trimmedSecret.length > 0);
  const hasSavedOverride = savedClientId.length > 0 || savedSecret.length > 0;

  const save = async () => {
    if (!canSave) return;
    setSaving(true);
    setError(null);
    setStatusMessage(null);
    let ok = true;
    if (trimmedClientId.length > 0) {
      ok = (await updateSetting('github.oauthClientId', trimmedClientId)) && ok;
    }
    if (trimmedSecret.length > 0) {
      ok = (await updateSetting('github.oauthClientSecret', trimmedSecret)) && ok;
    }
    setSaving(false);
    if (!ok) {
      setError('Could not save the custom OAuth override. Check the connection to the backend and try again.');
      return;
    }
    setClientIdDraft('');
    setSecretDraft('');
    setStatusMessage('Custom OAuth override saved.');
    await onConfigChanged();
  };

  const clear = async () => {
    setSaving(true);
    setError(null);
    setStatusMessage(null);
    let ok = await updateSetting('github.oauthClientId', '');
    ok = (await updateSetting('github.oauthClientSecret', '')) && ok;
    setSaving(false);
    if (!ok) {
      setError('Could not clear the custom OAuth override. Check the connection to the backend and try again.');
      return;
    }
    setClientIdDraft('');
    setSecretDraft('');
    setStatusMessage('Custom OAuth override cleared. OAuth uses the app configuration.');
    await onConfigChanged();
  };

  return (
    <div className="mt-4 max-w-[520px]" data-subsetting-id="oauth-custom-override">
      <SettingsButton
        variant="invisible"
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
      >
        {open ? '▾' : '▸'} Use a custom GitHub OAuth App
      </SettingsButton>
      {open && (
        <div className="mt-2 flex flex-col gap-3 rounded-medium border border-muted p-4">
          <p className="text-body-small text-muted">
            Override the OAuth App configured by the app with your own GitHub OAuth App on this device. Leave these empty
            to keep using the app configuration.
          </p>
          <SettingsTextInput
            label="Custom OAuth client ID"
            value={clientIdDraft}
            placeholder="Your GitHub OAuth App client ID"
            autoComplete="off"
            spellCheck={false}
            hint="Not a secret. Only enter a value to override the app configuration."
            onValueChange={setClientIdDraft}
          />
          <SettingsTextInput
            label="Custom OAuth client secret"
            value={secretDraft}
            placeholder="Enter a client secret"
            type="password"
            autoComplete="off"
            spellCheck={false}
            hint="Only used by the local backend to exchange GitHub OAuth codes for tokens. Stored locally on this device and never shown again."
            onValueChange={setSecretDraft}
          />
          <div className="flex items-center gap-1">
            <SettingsButton variant="primary" disabled={!canSave} onClick={() => void save()}>
              {saving ? 'Saving…' : 'Save override'}
            </SettingsButton>
            {hasSavedOverride && (
              <SettingsButton variant="invisible" disabled={saving} onClick={() => void clear()}>
                Clear override
              </SettingsButton>
            )}
          </div>
          {statusMessage && <InlineBanner tone="info">{statusMessage}</InlineBanner>}
          {error && <InlineBanner tone="error">{error}</InlineBanner>}
        </div>
      )}
    </div>
  );
}

function OAuthStatusSection() {
  const savedClientId = useSetting<string>('github.oauthClientId');
  const savedSecret = useSetting<string>('github.oauthClientSecret');
  const normalizedClientId = typeof savedClientId === 'string' ? savedClientId.trim() : '';
  const normalizedSecret = typeof savedSecret === 'string' ? savedSecret.trim() : '';

  const [configStatus, setConfigStatus] = useState<GithubOAuthConfigStatus | null>(null);
  const [configFailed, setConfigFailed] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [noticeError, setNoticeError] = useState<string | null>(null);
  const [clearingLegacy, setClearingLegacy] = useState(false);

  const refreshConfig = useCallback(async () => {
    try {
      const result = await wsInvoke<unknown>(GITHUB_OAUTH_CONFIG_COMMAND, {}, { queueIfDisconnected: false });
      const parsed = parseConfigStatus(result);
      setConfigStatus(parsed);
      setConfigFailed(parsed === null);
    } catch {
      setConfigStatus(null);
      setConfigFailed(true);
    }
  }, []);

  useEffect(() => {
    void refreshConfig();
  }, [refreshConfig]);

  const legacyUnused = normalizedClientId.length > 0 && configStatus?.source === 'env' && configStatus.clientIdConfigured;
  const legacyHasValue = normalizedClientId.length > 0;

  const clearLegacy = async () => {
    setClearingLegacy(true);
    setNotice(null);
    setNoticeError(null);
    const ok = await updateSetting('github.oauthClientId', '');
    setClearingLegacy(false);
    if (!ok) {
      setNoticeError('Could not clear the saved OAuth client ID. Check the connection to the backend and try again.');
      return;
    }
    setNotice('Saved OAuth client ID cleared. OAuth uses the app configuration.');
    await refreshConfig();
  };

  const statusLabel = configStatusLabel(configStatus, configFailed);

  return (
    <div className="flex max-w-[520px] flex-col gap-3" data-subsetting-id="oauth-status">
      <div className="flex items-center justify-between gap-3 rounded-medium border border-muted p-3">
        <div className="min-w-0 flex-1">
          <p className="text-body-ui font-medium text-default">{statusLabel}</p>
          <p className="mt-0.5 text-body-small text-muted">
            {configFailed
              ? 'Could not read the OAuth configuration from the backend.'
              : configStatus
                ? `Client ID: ${configStatus.clientIdConfigured ? 'configured' : 'not set'} · Client secret: ${configStatus.clientSecretConfigured ? 'configured' : 'not set'}`
                : 'Reading the OAuth configuration from the backend…'}
          </p>
        </div>
        <SettingsButton variant="invisible" disabled={clearingLegacy} onClick={() => void refreshConfig()}>
          Refresh
        </SettingsButton>
      </div>

      {legacyUnused && (
        <InlineBanner tone="info">
          <span className="flex flex-wrap items-center justify-between gap-2">
            <span>
              A GitHub OAuth client ID saved in settings is superseded by the app configuration and is unused. You can
              clear the saved value.
            </span>
            <SettingsButton variant="invisible" disabled={clearingLegacy} onClick={() => void clearLegacy()}>
              {clearingLegacy ? 'Clearing…' : 'Clear saved value'}
            </SettingsButton>
          </span>
        </InlineBanner>
      )}
      {!legacyUnused && legacyHasValue && (
        <InlineBanner tone="info">
          A GitHub OAuth client ID override is saved in settings. Use “Use a custom GitHub OAuth App” below to review or
          clear it.
        </InlineBanner>
      )}
      {notice && <InlineBanner tone="info">{notice}</InlineBanner>}
      {noticeError && <InlineBanner tone="error">{noticeError}</InlineBanner>}

      <OAuthOverrideForm
        savedClientId={normalizedClientId}
        savedSecret={normalizedSecret}
        onConfigChanged={refreshConfig}
      />
    </div>
  );
}

function extractSignedInLogin(result: unknown): string | null {
  if (!result || typeof result !== 'object') return null;
  const record = result as Record<string, unknown>;
  const account = (record.account ?? record) as Record<string, unknown>;
  return typeof account.login === 'string' && account.login.length > 0 ? account.login : null;
}

function PatSignInForm() {
  const accounts = useAccountStore((state) => state.accounts);
  const user = useAccountStore((state) => state.user);
  const isAuthenticated = useAccountStore((state) => state.isAuthenticated);
  const [host, setHost] = useState(DEFAULT_GITHUB_HOST);
  const [token, setToken] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState<string | null>(null);

  useEffect(() => {
    if (accounts.length === 0 && !accountStore.getState().accountsLoaded) {
      void requestAccountsList().catch(() => {});
    }
  }, [accounts.length]);

  const trimmedHost = host.trim() || DEFAULT_GITHUB_HOST;
  const trimmedToken = token.trim();

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!trimmedToken || submitting) return;
    setSubmitting(true);
    setError(null);
    setStatus(null);
    try {
      const result = await wsInvoke<unknown>(
        GITHUB_SIGN_IN_COMMAND,
        { host: trimmedHost, token: trimmedToken },
        { queueIfDisconnected: false },
      );
      setToken('');
      const login = extractSignedInLogin(result);
      setStatus(login ? `Signed in as @${login}.` : 'Signed in with the personal access token.');
      await requestAccountsList().catch(() => {});
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not sign in with this token.');
    } finally {
      setSubmitting(false);
    }
  };

  const signedInLabel = isAuthenticated && (user?.login || accounts.length > 0);
  const defaultAccount = accounts.find((account) => account.isDefault) ?? accounts[0];

  return (
    <div className="mt-5 flex flex-col gap-4">
      <div className="flex items-center justify-between gap-3 rounded-medium border border-muted p-3">
        <div className="min-w-0 flex-1">
          <p className="text-body-ui font-medium text-default">
            {signedInLabel ? 'Connected to GitHub' : 'Not signed in'}
          </p>
          <p className="mt-0.5 text-body-small text-muted">
            {signedInLabel
              ? user?.login
                ? `Signed in as @${user.login}${defaultAccount ? ` · ${defaultAccount.host}` : ''}`
                : 'A GitHub account is connected.'
              : 'Connect a GitHub account to load repositories, pull requests, issues, and notifications.'}
          </p>
        </div>
      </div>

      <form className="flex flex-col gap-3 rounded-medium border border-muted p-4" onSubmit={(event) => void submit(event)}>
        <SettingsTextInput
          label="GitHub host"
          value={host}
          autoComplete="off"
          spellCheck={false}
          hint="Use github.com for GitHub.com accounts, or your server host for GitHub Enterprise."
          onValueChange={setHost}
        />
        <SettingsTextInput
          label="Personal access token"
          type="password"
          value={token}
          autoComplete="off"
          spellCheck={false}
          hint="The token is verified with GitHub (GET /user) and stored only in the local app database."
          onValueChange={setToken}
        />
        {error && <InlineBanner tone="error">{error}</InlineBanner>}
        {status && <InlineBanner tone="info">{status}</InlineBanner>}
        <div className="flex items-center gap-1">
          <SettingsButton type="submit" variant="primary" disabled={submitting || !trimmedToken || !trimmedHost}>
            {submitting ? 'Signing in…' : 'Sign in with token'}
          </SettingsButton>
          <SettingsButton
            variant="invisible"
            onClick={() => window.dispatchEvent(new CustomEvent('copilot:open-settings-tab', { detail: 'account' }))}
          >
            Use device flow in Accounts
          </SettingsButton>
        </div>
      </form>
    </div>
  );
}

export function GitHubSettingsView() {
  return (
    <div className="space-y-9">
      <SettingsSection meta={sectionMeta('github-oauth-client')}>
        <OAuthStatusSection />
      </SettingsSection>
      <SettingsSection meta={sectionMeta('github-pat-signin')}>
        <PatSignInForm />
      </SettingsSection>
    </div>
  );
}

export default GitHubSettingsView;
