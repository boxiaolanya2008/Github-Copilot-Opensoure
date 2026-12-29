import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { cloudStore, useCloudStore } from '@/stores/cloudStore';
import { useAccountStore } from '@/stores/accountStore';
import { CloudBrowserLogin } from '@/features/cloudAuth/CloudBrowserLogin';
import { Button } from '@/features/auth/Button';
import { AuthAvatar } from '@/features/auth/AccountAuthFlow';
import { CautionIcon, CheckIcon, SpinnerIcon } from '@/features/auth/icons';

export interface CloudAccountSectionProps {
  className?: string;
}

const ROW = 'flex flex-wrap items-center justify-between gap-2 py-2';

export function CloudAccountSection({ className }: CloudAccountSectionProps) {
  const navigate = useNavigate();
  const githubUser = useAccountStore((state) => state.user);
  const cloudStatus = useCloudStore((state) => state.status);
  const cloudUser = useCloudStore((state) => state.user);
  const cloudBaseUrl = useCloudStore((state) => state.baseUrl);
  const cloudError = useCloudStore((state) => state.error);
  const cloudLoading = useCloudStore((state) => state.loading);
  const [showBrowserLogin, setShowBrowserLogin] = useState(false);
  const [announcement, setAnnouncement] = useState('');

  useEffect(() => {
    if (cloudStore.getState().status === 'unknown') {
      void Promise.resolve(cloudStore.getState().refreshStatus()).catch(() => {});
    }
  }, []);

  const signedIn = cloudStatus === 'signed_in' && cloudUser !== null;

  const refresh = () => {
    setAnnouncement('Checking cloud connection…');
    void Promise.resolve(cloudStore.getState().refreshStatus())
      .then(() => setAnnouncement('Cloud connection updated.'))
      .catch((error: unknown) => setAnnouncement(error instanceof Error ? error.message : String(error)));
  };

  const signOut = () => {
    setShowBrowserLogin(false);
    setAnnouncement('Signing out of the cloud…');
    void Promise.resolve(cloudStore.getState().logout())
      .then(() => setAnnouncement('Signed out of the cloud.'))
      .catch((error: unknown) => setAnnouncement(error instanceof Error ? error.message : String(error)));
  };

  const handleSignedIn = () => {
    setShowBrowserLogin(false);
    void Promise.resolve(cloudStore.getState().refreshStatus()).catch(() => {});
  };

  return (
    <section className={className} data-testid="cloud-account-section">
      <div aria-live="polite" className="sr-only">
        {announcement}
      </div>

      <div className="flex flex-col gap-0.5">
        <h2 className="text-body-ui leading-body-ui font-semibold text-default">Cloud account</h2>
        <p className="text-body-ui text-muted">
          Sign in with your GitHub account to sync projects, workflows, and cloud runs.
        </p>
      </div>

      <div className="mt-3 divide-y divide-muted border-y border-muted">
        <div className={ROW}>
          <div className="min-w-0">
            <h3 className="text-body-ui text-default">Connection status</h3>
            <p className="text-body-small text-muted">
              {cloudBaseUrl ? cloudBaseUrl : 'Cloud server not configured'}
            </p>
          </div>
          <span
            className="inline-flex items-center gap-1.5 text-body-ui"
            data-testid="cloud-account-status"
            data-status={cloudStatus}
          >
            {cloudStatus === 'unknown' || cloudLoading ? (
              <SpinnerIcon size={14} className="shrink-0 text-muted" aria-hidden="true" />
            ) : signedIn ? (
              <CheckIcon size={14} className="shrink-0 text-success" aria-hidden="true" />
            ) : cloudStatus === 'error' ? (
              <CautionIcon size={14} className="shrink-0 text-danger" aria-hidden="true" />
            ) : null}
            <span className={cloudStatus === 'error' ? 'text-danger' : 'text-default'}>
              {cloudStatus === 'unknown'
                ? 'Checking…'
                : signedIn
                  ? 'Connected'
                  : cloudStatus === 'error'
                    ? 'Connection error'
                    : 'Not signed in'}
            </span>
          </span>
        </div>

        {signedIn && cloudUser && (
          <div className={ROW}>
            <div className="flex min-w-0 items-center gap-2.5" data-testid="cloud-account-user">
              <AuthAvatar src={cloudUser.avatarUrl ?? undefined} fullName={cloudUser.name || cloudUser.login} size={32} />
              <span className="min-w-0">
                <span className="block truncate text-body-ui text-default">{cloudUser.name || cloudUser.login}</span>
                <span className="block truncate text-body-small text-muted">
                  {[cloudUser.login ? `@${cloudUser.login}` : null, cloudUser.email ?? null].filter(Boolean).join(' · ')}
                </span>
              </span>
            </div>
          </div>
        )}

        {(githubUser || cloudStatus === 'error') && (
          <div className={ROW}>
            <div className="min-w-0">
              <h3 className="text-body-ui text-default">{githubUser ? 'GitHub account' : 'Last error'}</h3>
              <p className={`text-body-small ${cloudStatus === 'error' && cloudError ? 'text-danger' : 'text-muted'}`}>
                {githubUser
                  ? `@${githubUser.login}`
                  : cloudError || 'Cloud connection failed.'}
              </p>
            </div>
            <Button variant="default" size="small" onClick={refresh} disabled={cloudLoading}>
              Refresh
            </Button>
          </div>
        )}
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-2">
        {signedIn ? (
          <>
            <Button variant="default" size="small" onClick={() => setShowBrowserLogin((value) => !value)}>
              Reconnect
            </Button>
            <Button variant="default" size="small" onClick={signOut} disabled={cloudLoading}>
              Sign out
            </Button>
          </>
        ) : (
          <>
            <Button variant="primary" size="small" onClick={() => setShowBrowserLogin((value) => !value)}>
              Sign in with GitHub in browser
            </Button>
            <Button variant="invisible" size="small" onClick={() => navigate('/sign-in')}>
              Open sign-in page
            </Button>
          </>
        )}
        {signedIn && !showBrowserLogin && (
          <Button variant="invisible" size="small" onClick={() => navigate('/sign-in')}>
            Open sign-in page
          </Button>
        )}
      </div>

      {showBrowserLogin && (
        <div className="mt-4 rounded-large border border-default p-4">
          <CloudBrowserLogin onSignedIn={handleSignedIn} />
        </div>
      )}
    </section>
  );
}

export default CloudAccountSection;
