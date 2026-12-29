import { useEffect, useState, type FormEvent } from 'react';
import { wsInvoke } from '@/protocol/client';
import { accountStore, requestAccountsList, useAccountStore } from '@/stores/accountStore';
import { updateSetting, useSetting } from '@/stores/settingsStore';
import { SettingsSection } from '../SettingsSection';
import { InlineBanner, SettingsButton, SettingsTextInput } from '../SettingsControls';
import { sectionMeta } from '../meta';

const GITHUB_SIGN_IN_COMMAND = 'account_sign_in';
const DEFAULT_GITHUB_HOST = 'github.com';

function OAuthClientSecretForm() {
  const savedSecret = useSetting<string>('github.oauthClientSecret');
  const [draft, setDraft] = useState(savedSecret ?? '');
  const [status, setStatus] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setDraft(savedSecret ?? '');
  }, [savedSecret]);

  const trimmed = draft.trim();
  const dirty = trimmed !== (savedSecret ?? '');

  const save = async () => {
    setSaving(true);
    setError(null);
    setStatus(null);
    const ok = await updateSetting('github.oauthClientSecret', trimmed);
    setSaving(false);
    if (ok) setStatus(trimmed ? 'OAuth client secret saved.' : 'OAuth client secret cleared.');
    else setError('Could not save the OAuth client secret. Check the connection to the backend and try again.');
  };

  return (
    <div className="mt-3 flex max-w-[420px] flex-col gap-3" data-subsetting-id="oauth-client-secret">
      <SettingsTextInput
        label="GitHub OAuth client secret"
        value={draft}
        placeholder="••••••••••••••••"
        type="password"
        autoComplete="off"
        spellCheck={false}
        hint="Only used by the local backend to exchange GitHub OAuth codes for tokens during browser sign-in. Prefer the GITHUB_OAUTH_CLIENT_SECRET environment variable; when empty, the environment variable is used."
        onValueChange={setDraft}
      />
      <div className="flex items-center gap-1">
        <SettingsButton variant="primary" disabled={!dirty || saving} onClick={() => void save()}>
          {saving ? 'Saving…' : 'Save'}
        </SettingsButton>
        {dirty && (
          <SettingsButton variant="invisible" disabled={saving} onClick={() => setDraft(savedSecret ?? '')}>
            Cancel
          </SettingsButton>
        )}
      </div>
      {status && <InlineBanner tone="info">{status}</InlineBanner>}
      {error && <InlineBanner tone="error">{error}</InlineBanner>}
    </div>
  );
}

function extractSignedInLogin(result: unknown): string | null {
  if (!result || typeof result !== 'object') return null;
  const record = result as Record<string, unknown>;
  const account = (record.account ?? record) as Record<string, unknown>;
  return typeof account.login === 'string' && account.login.length > 0 ? account.login : null;
}

function OAuthClientIdForm() {
  const savedClientId = useSetting<string>('github.oauthClientId');
  const [draft, setDraft] = useState(savedClientId ?? '');
  const [status, setStatus] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setDraft(savedClientId ?? '');
  }, [savedClientId]);

  const trimmed = draft.trim();
  const dirty = trimmed !== (savedClientId ?? '');

  const save = async () => {
    setSaving(true);
    setError(null);
    setStatus(null);
    const ok = await updateSetting('github.oauthClientId', trimmed);
    setSaving(false);
    if (ok) setStatus(trimmed ? 'OAuth client ID saved.' : 'OAuth client ID cleared.');
    else setError('Could not save the OAuth client ID. Check the connection to the backend and try again.');
  };

  return (
    <div className="mt-5 flex max-w-[420px] flex-col gap-3" data-subsetting-id="oauth-client-id">
      <SettingsTextInput
        label="GitHub OAuth client ID"
        value={draft}
        placeholder="Iv1.0123456789abcdef"
        autoComplete="off"
        spellCheck={false}
        hint="Not a secret. Create an OAuth App in GitHub developer settings to obtain one. When empty, GITHUB_OAUTH_CLIENT_ID is used."
        onValueChange={setDraft}
      />
      <div className="flex items-center gap-1">
        <SettingsButton variant="primary" disabled={!dirty || saving} onClick={() => void save()}>
          {saving ? 'Saving…' : 'Save'}
        </SettingsButton>
        {dirty && (
          <SettingsButton variant="invisible" disabled={saving} onClick={() => setDraft(savedClientId ?? '')}>
            Cancel
          </SettingsButton>
        )}
      </div>
      {status && <InlineBanner tone="info">{status}</InlineBanner>}
      {error && <InlineBanner tone="error">{error}</InlineBanner>}
    </div>
  );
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
        <OAuthClientIdForm />
        <OAuthClientSecretForm />
      </SettingsSection>
      <SettingsSection meta={sectionMeta('github-pat-signin')}>
        <PatSignInForm />
      </SettingsSection>
    </div>
  );
}

export default GitHubSettingsView;
