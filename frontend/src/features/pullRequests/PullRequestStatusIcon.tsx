import type { PullRequestState } from '@shared/domain/pullRequests';
import { PullRequestClosedIcon, PullRequestDraftIcon, PullRequestIcon, PullRequestMergedIcon } from './icons';

interface PullRequestStatusIconProps {
  state: PullRequestState;
  size?: number;
  className?: string;
}

function stateMeta(state: PullRequestState): { icon: typeof PullRequestIcon; iconClassName: string } {
  switch (state) {
    case 'merged':
      return { icon: PullRequestMergedIcon, iconClassName: 'text-done' };
    case 'draft':
      return { icon: PullRequestDraftIcon, iconClassName: 'text-draft' };
    case 'closed':
      return { icon: PullRequestClosedIcon, iconClassName: 'text-closed' };
    default:
      return { icon: PullRequestIcon, iconClassName: 'text-open' };
  }
}

export function PullRequestStatusIcon({ state, size = 16, className = '' }: PullRequestStatusIconProps) {
  const { icon: Icon, iconClassName } = stateMeta(state);
  const classes = `shrink-0 ${iconClassName} ${className}`.trim();
  return <Icon size={size} className={classes} />;
}

export default PullRequestStatusIcon;
