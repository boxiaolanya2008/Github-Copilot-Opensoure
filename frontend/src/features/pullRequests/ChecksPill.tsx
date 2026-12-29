import type { PullRequestCheck } from '@shared/domain/pullRequests';
import { checksPillView, summarizePullRequestChecks } from '@shared/domain/pullRequests';
import { CheckCircleIcon, DotCircleIcon, XCircleIcon } from './icons';

interface ChecksPillProps {
  checks?: PullRequestCheck[];
  loading?: boolean;
}

const TONE_CLASS: Record<string, string> = {
  attention: 'text-attention',
  danger: 'text-danger',
  success: 'text-success',
  muted: '',
};

export function ChecksPill({ checks, loading = false }: ChecksPillProps) {
  if (loading) {
    return <span aria-hidden="true" className="inline-block h-5 w-10 animate-pulse rounded-small bg-muted align-middle" />;
  }
  const view = checksPillView(summarizePullRequestChecks(checks));
  if (view.tone === 'muted') {
    return (
      <span
        aria-label="Checks unavailable"
        className="inline-flex h-5 shrink-0 items-center align-middle text-caption font-normal text-muted"
      >
        <span aria-hidden="true" className="h-px w-2 bg-[var(--border-color-muted)]" />
      </span>
    );
  }
  const Icon = view.tone === 'success' ? CheckCircleIcon : view.tone === 'danger' ? XCircleIcon : DotCircleIcon;
  return (
    <span
      aria-label={view.ariaLabel}
      className="inline-flex h-5 shrink-0 items-center gap-2 align-middle text-caption font-normal text-muted"
    >
      <span className={`inline-flex items-center ${TONE_CLASS[view.tone]}`}>
        <Icon size={12} className={view.tone === 'attention' ? 'animate-spin' : undefined} />
      </span>
      <span>{view.label}</span>
    </span>
  );
}

export default ChecksPill;
