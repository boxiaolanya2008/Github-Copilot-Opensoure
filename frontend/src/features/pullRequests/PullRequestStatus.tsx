import type {
  PullRequestCheckState,
  PullRequestCheckSummary,
  PullRequestDisplayState,
  PullRequestReviewDecision,
  PullRequestState,
} from '@shared/domain/pullRequests';
import {
  checksRollupLabel,
  checkStateLabel,
  checkStateShortLabel,
  deriveDisplayState,
  pullRequestStateLabel,
  reviewDecisionLabel,
  rollupPullRequestChecks,
} from '@shared/domain/pullRequests';
import { cx } from '@/lib/utils';

const DISPLAY_STATE_GLYPHS: Record<PullRequestDisplayState, string> = {
  open: '○',
  draft: '◌',
  merged: '●',
  closed: '✕',
};

export function PullRequestStateBadge({ state, draft }: { state: PullRequestState; draft: boolean }) {
  const displayState = deriveDisplayState({ state, draft });
  return (
    <span className={cx('ui-badge', 'pr-state-badge', `pr-state-badge--${displayState}`)}>
      <span aria-hidden="true">{DISPLAY_STATE_GLYPHS[displayState]}</span>
      {pullRequestStateLabel(state, draft)}
    </span>
  );
}

const CHECK_ROLLUP_GLYPHS = {
  success: '✓',
  failure: '✕',
  pending: '◔',
  unavailable: '—',
} as const;

export function PullRequestChecksPill({
  summary,
  loading = false,
}: {
  summary?: PullRequestCheckSummary;
  loading?: boolean;
}) {
  if (loading) {
    return <span className="ui-skeleton pr-checks-skeleton" aria-hidden="true" />;
  }
  const rollup = summary ? rollupPullRequestChecks(summary) : 'unavailable';
  const label = checksRollupLabel(rollup);
  if (rollup === 'unavailable') {
    return (
      <span className="pr-checks-pill pr-checks-pill--unavailable" aria-label="Checks unavailable" title="Checks unavailable">
        <span aria-hidden="true">{CHECK_ROLLUP_GLYPHS.unavailable}</span>
      </span>
    );
  }
  const detail =
    summary && summary.total > 0
      ? `${summary.success} of ${summary.total} checks passed, skipped, or neutral.`
      : label;
  return (
    <span
      className={cx('pr-checks-pill', `pr-checks-pill--${rollup}`)}
      aria-label={`Checks: ${label}`}
      title={detail}
    >
      <span aria-hidden="true">{CHECK_ROLLUP_GLYPHS[rollup]}</span>
      <span>{label}</span>
    </span>
  );
}

export function PullRequestReviewBadge({ decision }: { decision: PullRequestReviewDecision }) {
  return (
    <span className={cx('ui-badge', 'pr-review-badge', `pr-review-badge--${decision}`)}>
      {reviewDecisionLabel(decision)}
    </span>
  );
}

type CheckTone = 'success' | 'danger' | 'warning' | 'muted';

const CHECK_STATE_TONES: Record<PullRequestCheckState, { tone: CheckTone; glyph: string }> = {
  queued: { tone: 'warning', glyph: '◔' },
  in_progress: { tone: 'warning', glyph: '◔' },
  success: { tone: 'success', glyph: '✓' },
  failure: { tone: 'danger', glyph: '✕' },
  neutral: { tone: 'muted', glyph: '−' },
  skipped: { tone: 'muted', glyph: '−' },
  cancelled: { tone: 'danger', glyph: '⊘' },
  timed_out: { tone: 'danger', glyph: '✕' },
  action_required: { tone: 'warning', glyph: '!' },
};

export function PullRequestCheckGlyph({ state }: { state: PullRequestCheckState }) {
  const { tone, glyph } = CHECK_STATE_TONES[state];
  return (
    <span
      className={cx('pr-check-glyph', `pr-check-glyph--${tone}`)}
      aria-label={checkStateLabel(state)}
      title={checkStateLabel(state)}
    >
      <span aria-hidden="true">{glyph}</span>
    </span>
  );
}

export function pullRequestCheckShortLabel(state: PullRequestCheckState): string {
  return checkStateShortLabel(state);
}

export function PullRequestDiffStat({
  additions,
  deletions,
  className,
}: {
  additions: number;
  deletions: number;
  className?: string;
}) {
  return (
    <span className={cx('pr-diffstat', className)} title={`${additions} additions, ${deletions} deletions`}>
      <span className="pr-diffstat-add">+{additions}</span>
      <span className="pr-diffstat-del">−{deletions}</span>
    </span>
  );
}

export function PullRequestAvatar({ login, size = 24 }: { login: string; size?: number }) {
  const initial = login.trim().charAt(0).toUpperCase() || '?';
  return (
    <span
      className="ui-avatar pr-avatar"
      style={{ width: size, height: size, fontSize: Math.round(size * 0.45) }}
      aria-hidden="true"
    >
      {initial}
    </span>
  );
}
