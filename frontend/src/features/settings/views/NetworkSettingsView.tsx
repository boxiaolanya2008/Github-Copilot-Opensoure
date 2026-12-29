import { useEffect, useState } from 'react';
import { PROXY_RPC, type ProxyCredentialSummary } from '@shared/domain/settings';
import { getSocketStatus, onSocketStatus, wsInvoke, type SocketStatus } from '@/protocol/client';
import { SettingsSection } from '../SettingsSection';
import {
  InlineBanner,
  SettingsButton,
  SettingsSwitch,
  SettingsTextInput,
} from '../SettingsControls';
import { sectionMeta } from '../meta';

interface ProxySignInState {
  proxy: string;
  username: string;
  browser: boolean;
}

function ProxySignIn() {
  const [saved, setSaved] = useState<ProxySignInState | null>(null);
  const [editing, setEditing] = useState(false);
  const [proxy, setProxy] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [browser, setBrowser] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    let active = true;
    wsInvoke<ProxyCredentialSummary | null>(PROXY_RPC.get, {}, { queueIfDisconnected: false })
      .then((summary) => {
        if (active && summary && typeof summary.proxy === 'string') setSaved(summary);
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoaded(true);
      });
    return () => {
      active = false;
    };
  }, []);

  const openForm = () => {
    setProxy(saved?.proxy ?? '');
    setUsername(saved?.username ?? '');
    setPassword('');
    setBrowser(saved?.browser ?? false);
    setError(null);
    setEditing(true);
  };

  const save = async () => {
    if (!proxy.trim() || !username.trim() || !password.trim()) return;
    setSaving(true);
    setError(null);
    try {
      const result = await wsInvoke<ProxyCredentialSummary>(PROXY_RPC.save, {
        proxy: proxy.trim(),
        username: username.trim(),
        password,
        browser,
      });
      setSaved(result ?? { proxy: proxy.trim(), username: username.trim(), browser });
      setPassword('');
      setEditing(false);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not save proxy sign-in.');
    } finally {
      setSaving(false);
    }
  };

  const remove = async () => {
    try {
      await wsInvoke(PROXY_RPC.remove);
    } catch {
      return;
    }
    setSaved(null);
    setEditing(false);
  };

  if (editing) {
    return (
      <form
        className="mt-5 flex flex-col gap-4 rounded-medium border border-muted p-4"
        onSubmit={(event) => {
          event.preventDefault();
          void save();
        }}
      >
        <SettingsTextInput
          label="Proxy"
          value={proxy}
          hint="Host and port, for example proxy.example.com:8080."
          required
          autoComplete="off"
          spellCheck={false}
          onValueChange={setProxy}
        />
        <SettingsTextInput
          label="Username"
          value={username}
          required
          autoComplete="username"
          spellCheck={false}
          onValueChange={setUsername}
        />
        <SettingsTextInput
          label="Password"
          type="password"
          value={password}
          required
          autoComplete="current-password"
          onValueChange={setPassword}
        />
        <div className="flex items-center gap-2">
          <SettingsSwitch label="Use this proxy for the built-in browser" checked={browser} onCheckedChange={setBrowser} />
          <span className="text-body-ui text-default">Use this proxy for the built-in browser</span>
        </div>
        {error && <InlineBanner tone="error">{error}</InlineBanner>}
        <div className="flex items-center gap-1">
          <SettingsButton variant="invisible" onClick={() => setEditing(false)}>
            Cancel
          </SettingsButton>
          <SettingsButton type="submit" variant="primary" disabled={saving || !proxy.trim() || !username.trim() || !password.trim()}>
            Save
          </SettingsButton>
        </div>
      </form>
    );
  }

  return (
    <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
      <div className="flex min-w-0 flex-1 items-center gap-2">
        <div className="min-w-0 flex-1">
          <span className="block break-all text-body-ui font-medium text-default">
            {saved ? saved.proxy : loaded ? 'No proxy sign-in' : 'Loading proxy sign-in…'}
          </span>
          {saved && <span className="block break-all text-caption text-muted">Username: {saved.username}</span>}
          {saved?.browser && <span className="block text-caption text-muted">Also used by the built-in browser</span>}
        </div>
      </div>
      <div className="flex shrink-0 items-center gap-1">
        {saved ? (
          <>
            <SettingsButton variant="invisible" onClick={openForm}>
              Edit proxy sign-in
            </SettingsButton>
            <SettingsButton variant="invisible" onClick={() => void remove()}>
              Remove
            </SettingsButton>
          </>
        ) : (
          <SettingsButton onClick={openForm}>Set up proxy sign-in</SettingsButton>
        )}
      </div>
    </div>
  );
}

const SOCKET_STATUS_LABEL: Record<SocketStatus, string> = {
  open: 'Runtime connected',
  connecting: 'Connecting to runtime…',
  closed: 'Runtime disconnected',
};

function NetworkDiagnostics() {
  const [status, setStatus] = useState<SocketStatus>(getSocketStatus);
  useEffect(() => onSocketStatus(setStatus), []);
  return (
    <div className="mt-5 flex flex-col gap-1.5" data-testid="network-runtime-status" data-status={status}>
      <p className="text-body-ui text-default">{SOCKET_STATUS_LABEL[status]}</p>
      <p className="text-body-ui text-muted">
        The runtime picks its own proxy from the OS, so its route is not shown. Webview requests use the OS network settings, so a system proxy
        applies to them with no app setup.
      </p>
    </div>
  );
}

export function NetworkSettingsView() {
  return (
    <div className="space-y-9">
      <SettingsSection meta={sectionMeta('network-proxy-sign-in')}>
        <ProxySignIn />
      </SettingsSection>
      <SettingsSection meta={sectionMeta('network-diagnostics')}>
        <NetworkDiagnostics />
      </SettingsSection>
    </div>
  );
}

export default NetworkSettingsView;
