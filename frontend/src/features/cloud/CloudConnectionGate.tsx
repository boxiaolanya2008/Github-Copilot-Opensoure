import { useEffect, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { buttonClassName, cn } from '@/components/ui';
import { refreshStatus, useCloudStore } from '@/stores/cloudStore';
import { CloudError } from './CloudError';
import { CloudLoading } from './CloudLoading';

export const CLOUD_SIGN_IN_PATH = '/sign-in';

export const CLOUD_GATE_COPY = {
  notConnected: 'Not connected',
  title: 'Connect to Cloud',
  description:
    'Sign in to connect this app to your cloud workspace. Cloud projects, automations, factories, takeoff and dreaming are available after you sign in.',
  signIn: 'Sign in',
  checking: 'Checking your cloud connection…',
  retry: 'Retry',
} as const;

export interface CloudConnectionGateProps {
  children: ReactNode;
  title?: string;
  description?: string;
  loadingLabel?: string;
  className?: string;
}

export function CloudConnectionGate({
  children,
  title = CLOUD_GATE_COPY.title,
  description = CLOUD_GATE_COPY.description,
  loadingLabel = CLOUD_GATE_COPY.checking,
  className,
}: CloudConnectionGateProps) {
  const status = useCloudStore((state) => state.status);
  const loading = useCloudStore((state) => state.loading);
  const error = useCloudStore((state) => state.error);

  useEffect(() => {
    if (status === 'unknown') void refreshStatus();
  }, [status]);

  if (status === 'signed_in') return <>{children}</>;

  const signInLink = (
    <Link
      to={CLOUD_SIGN_IN_PATH}
      className={buttonClassName({ variant: 'primary' })}
      data-testid="cloud-gate-sign-in"
    >
      {CLOUD_GATE_COPY.signIn}
    </Link>
  );

  return (
    <div
      data-testid="cloud-connection-gate"
      data-cloud-status={status}
      className={cn('flex h-full w-full flex-col items-center justify-center p-6', className)}
    >
      {status === 'unknown' || (loading && status !== 'error') ? (
        <CloudLoading label={loadingLabel} />
      ) : status === 'error' ? (
        <CloudError
          title={CLOUD_GATE_COPY.notConnected}
          message={error}
          onRetry={() => void refreshStatus()}
          retryLabel={CLOUD_GATE_COPY.retry}
        >
          {signInLink}
        </CloudError>
      ) : (
        <div
          data-testid="cloud-sign-in-prompt"
          className="flex max-w-md flex-col items-center gap-3 rounded-large border border-default bg-default p-6 text-center shadow-floating-large"
        >
          <span className="rounded-full border border-muted px-2 py-0.5 text-body-small text-muted">
            {CLOUD_GATE_COPY.notConnected}
          </span>
          <span className="text-title-small font-semibold text-default">{title}</span>
          <span className="text-body-small text-muted">{description}</span>
          {error ? <span className="text-body-small text-danger">{error}</span> : null}
          <div className="flex flex-wrap items-center justify-center gap-2">{signInLink}</div>
        </div>
      )}
    </div>
  );
}
