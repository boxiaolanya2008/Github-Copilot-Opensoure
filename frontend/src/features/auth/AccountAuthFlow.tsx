import { useCallback, useEffect, useRef, useState } from 'react';
import {
  GITHUB_DOTCOM_HOST,
  GOOGLE_HOST,
  MICROSOFT_HOST,
  accountDisplayName,
  accountHandle,
  checkEnterpriseCloudAddress,
  checkEnterpriseServerAddress,
  classifyHost,
  hostLabel,
  type Account,
} from '@shared/domain/accounts';
import {
  completeSignIn,
  markSignInAuthorizing,
  markSignInExpired,
  resetSignIn,
  startSignIn,
  useAccountStore,
} from '@/stores/accountStore';
import { AccountAvatar } from './AccountAvatar';
import { DeviceCodeView } from './DeviceCodeView';
import { EnterpriseAddressField } from './EnterpriseAddressField';
import './auth.css';

export type AuthTarget = 'github' | 'enterprise-cloud' | 'enterprise-server' | 'microsoft' | 'google';

export interface AccountAuthFlowProps {
  target: AuthTarget;
  mode?: 'add' | 'refresh';
  account?: Account | null;
  onComplete: (account: Account) => void;
  onCancel: () => void;
  onBack?: () => void;
}

type FlowStage = 'endpoint' | 'authorizing' | 'success';

export function authTargetForAccount(account: Account): AuthTarget {
  if (account.provider === 'microsoft') return 'microsoft';
  if (account.provider === 'google') return 'google';
  const kind = classifyHost(account.host);
  if (kind === 'dotcom') return 'github';
  return kind === 'enterprise-cloud' ? 'enterprise-cloud' : 'enterprise-server';
}

function directHostForTarget(target: AuthTarget): string | null {
  if (target === 'github') return GITHUB_DOTCOM_HOST;
  if (target === 'microsoft') return MICROSOFT_HOST;
  if (target === 'google') return GOOGLE_HOST;
  return null;
}

function authorizationDescription(target: AuthTarget, hostName: string): string {
  if (target === 'microsoft') return 'Complete Microsoft sign-in. The app will update automatically.';
  if (target === 'google') {
    return 'Authorize Google Workspace in your browser. This is a limited preview, and your Google account must be added to Google’s allow-list before you can sign in.';
  }
  return `Authorize with ${hostName} in your browser using a device code.`;
}

function SignedInAccountPreview({ account, refreshing }: { account: Account; refreshing?: boolean }) {
  return (
    <div className="auth-account-card">
      <AccountAvatar account={account} size="lg" />
      <div className="auth-account-card-body">
        <div className="auth-account-row-name-line">
          <span className="auth-account-card-name">{accountDisplayName(account)}</span>
          {refreshing && <span className="auth-badge">Refreshing</span>}
        </div>
        <span className="auth-account-card-handle">{accountHandle(account)}</span>
      </div>
    </div>
  );
}

export function AccountAuthFlow({
  target,
  mode = 'add',
  account = null,
  onComplete,
  onCancel,
  onBack,
}: AccountAuthFlowProps) {
  const flow = useAccountStore((state) => state.signIn);
  const fixedHost = mode === 'refresh' && account ? account.host : directHostForTarget(target);
  const [stage, setStage] = useState<FlowStage>(fixedHost ? 'authorizing' : 'endpoint');
  const [host, setHost] = useState<string | null>(fixedHost);
  const [address, setAddress] = useState('');
  const [addressError, setAddressError] = useState<string | null>(null);
  const startedRef = useRef<string | null>(null);
  const confirmTimerRef = useRef<number | null>(null);
  const onCompleteRef = useRef(onComplete);
  onCompleteRef.current = onComplete;

  const beginSignIn = useCallback(
    (nextHost: string) => {
      startedRef.current = nextHost;
      setHost(nextHost);
      setStage('authorizing');
      void startSignIn({
        host: nextHost,
        method: target === 'microsoft' || target === 'google' ? 'browser' : 'device-code',
        login: mode === 'refresh' ? account?.login : undefined,
      });
    },
    [target, mode, account?.login],
  );

  useEffect(() => {
    if (fixedHost && stage === 'authorizing' && startedRef.current !== fixedHost) {
      beginSignIn(fixedHost);
    }
  }, [fixedHost, stage, beginSignIn]);

  useEffect(() => {
    return () => {
      if (confirmTimerRef.current !== null) window.clearTimeout(confirmTimerRef.current);
      resetSignIn();
    };
  }, []);

  useEffect(() => {
    if (stage !== 'authorizing' || !flow || flow.phase !== 'awaiting-authorization') return;
    const remaining = flow.expiresAt - Date.now();
    if (remaining <= 0) {
      markSignInExpired();
      return;
    }
    const timer = window.setTimeout(() => markSignInExpired(), remaining);
    return () => window.clearTimeout(timer);
  }, [stage, flow]);

  useEffect(() => {
    if (stage === 'authorizing' && flow?.phase === 'succeeded' && flow.account) setStage('success');
  }, [stage, flow]);

  useEffect(() => {
    if (stage !== 'success' || !flow?.account) return;
    const timer = window.setTimeout(() => onCompleteRef.current(flow.account as Account), 900);
    return () => window.clearTimeout(timer);
  }, [stage, flow?.account]);

  function handleEndpointSubmit(): void {
    const result =
      target === 'enterprise-cloud' ? checkEnterpriseCloudAddress(address) : checkEnterpriseServerAddress(address);
    if (!result.ok) {
      setAddressError(result.message);
      return;
    }
    setAddressError(null);
    beginSignIn(result.host);
  }

  function handleAuthorizeInBrowser(): void {
    markSignInAuthorizing();
    if (confirmTimerRef.current !== null) window.clearTimeout(confirmTimerRef.current);
    confirmTimerRef.current = window.setTimeout(() => {
      confirmTimerRef.current = null;
      completeSignIn();
    }, 1800);
  }

  function handleRetry(): void {
    if (confirmTimerRef.current !== null) {
      window.clearTimeout(confirmTimerRef.current);
      confirmTimerRef.current = null;
    }
    if (host) {
      beginSignIn(host);
      return;
    }
    setStage('endpoint');
  }

  function handleCancel(): void {
    if (mode === 'add' && onBack) onBack();
    else onCancel();
  }

  if (stage === 'endpoint') {
    const enterpriseKind = target === 'enterprise-server' ? 'enterprise-server' : 'enterprise-cloud';
    return (
      <form
        className="auth-flow"
        onSubmit={(event) => {
          event.preventDefault();
          handleEndpointSubmit();
        }}
      >
        <div>
          <h3 className="auth-flow-heading">
            {enterpriseKind === 'enterprise-server' ? 'Sign in to GitHub Enterprise Server' : 'Sign in to GitHub Enterprise Cloud'}
          </h3>
          <p className="auth-flow-description">
            {enterpriseKind === 'enterprise-server'
              ? 'Enter the exact HTTPS address of your GitHub Enterprise Server instance.'
              : 'Enter the address of your GitHub Enterprise Cloud instance.'}
          </p>
        </div>
        <EnterpriseAddressField
          kind={enterpriseKind}
          value={address}
          onChange={(next) => {
            setAddress(next);
            if (addressError) setAddressError(null);
          }}
          onSubmit={handleEndpointSubmit}
          error={addressError}
          autoFocus
          idPrefix="account-auth"
        />
        <div className="auth-flow-actions">
          <button type="button" className="ui-btn" onClick={handleCancel}>
            Cancel
          </button>
          <button type="submit" className="ui-btn ui-btn--primary" disabled={address.trim().length === 0}>
            Continue
          </button>
        </div>
      </form>
    );
  }

  if (stage === 'success' && flow?.account) {
    return (
      <div className="auth-flow">
        <div className="auth-success-row" role="status">
          <span aria-hidden="true">✓</span>
          {mode === 'refresh' ? 'Authorization refreshed' : 'Account added'}
        </div>
        <SignedInAccountPreview account={flow.account} />
      </div>
    );
  }

  const effectiveHost = host ?? flow?.host ?? GITHUB_DOTCOM_HOST;
  const hostName = hostLabel(effectiveHost);
  const failed = flow?.phase === 'failed';

  return (
    <div className="auth-flow">
      <div>
        <h3 className="auth-flow-heading">{failed ? 'Authorization failed' : `Sign in to ${hostName}`}</h3>
        {!failed && <p className="auth-flow-description">{authorizationDescription(target, hostName)}</p>}
      </div>

      {mode === 'refresh' && account && <SignedInAccountPreview account={account} refreshing={flow?.phase !== 'succeeded'} />}

      {failed ? (
        <>
          <div className="auth-banner auth-banner--danger" role="alert">
            {flow?.error || 'An unexpected error occurred. Please try again.'}
          </div>
          <div className="auth-flow-actions">
            <button type="button" className="ui-btn" onClick={handleCancel}>
              Cancel
            </button>
            <button
              type="button"
              className="ui-btn ui-btn--primary"
              onClick={() => {
                if (target === 'enterprise-cloud' || target === 'enterprise-server') {
                  setAddressError(null);
                  setStage('endpoint');
                } else {
                  handleRetry();
                }
              }}
            >
              Try again
            </button>
          </div>
        </>
      ) : (
        <>
          <DeviceCodeView
            userCode={flow?.userCode ?? ''}
            loading={!flow || flow.phase === 'requesting'}
            verificationUri={flow?.verificationUri ?? ''}
            hostLabel={hostName}
            busy={flow?.phase === 'authorizing'}
            expired={flow?.phase === 'expired'}
            onRetry={handleRetry}
            onOpenBrowser={handleAuthorizeInBrowser}
            onConfirm={completeSignIn}
          />
          <div className="auth-flow-actions">
            <button type="button" className="ui-btn" onClick={handleCancel}>
              Cancel
            </button>
          </div>
        </>
      )}
    </div>
  );
}
