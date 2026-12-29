import type { ReactNode } from 'react';
import type { RecentActivityKind } from './activityData';

interface IconProps {
  className?: string;
  size?: number;
}

function Svg({ className, size = 16, children }: IconProps & { children: ReactNode }) {
  return (
    <svg
      aria-hidden="true"
      width={size}
      height={size}
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
    >
      {children}
    </svg>
  );
}

export function CommitIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <circle cx="8" cy="8" r="2.5" />
      <path d="M1.5 8h4M10.5 8h4" />
    </Svg>
  );
}

export function IssueIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <circle cx="8" cy="8" r="6" />
      <circle cx="8" cy="8" r="1" fill="currentColor" />
    </Svg>
  );
}

export function PullRequestIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <circle cx="4" cy="4" r="1.5" />
      <circle cx="4" cy="12" r="1.5" />
      <circle cx="12" cy="12" r="1.5" />
      <path d="M4 5.5v5M6.5 4H9a3 3 0 0 1 3 3v3.5" />
    </Svg>
  );
}

export function SessionIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M2.5 3.5h11v7h-6l-3 2.5v-2.5h-2z" />
    </Svg>
  );
}

export function ReleaseIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M8 1.8l1.8 3.6 4 .6-2.9 2.8.7 4L8 11l-3.6 1.8.7-4-2.9-2.8 4-.6z" />
    </Svg>
  );
}

export function WorkspaceIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M2 4.5h4l1.2 1.5H14v6.5H2z" />
    </Svg>
  );
}

export function OtherActivityIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <circle cx="3.5" cy="8" r="1" fill="currentColor" />
      <circle cx="8" cy="8" r="1" fill="currentColor" />
      <circle cx="12.5" cy="8" r="1" fill="currentColor" />
    </Svg>
  );
}

export function ActivityKindIcon({ kind, className, size }: IconProps & { kind: RecentActivityKind }) {
  switch (kind) {
    case 'issue':
      return <IssueIcon className={className} size={size} />;
    case 'pull_request':
      return <PullRequestIcon className={className} size={size} />;
    case 'session':
      return <SessionIcon className={className} size={size} />;
    case 'workspace':
      return <WorkspaceIcon className={className} size={size} />;
    case 'release':
      return <ReleaseIcon className={className} size={size} />;
    case 'other':
      return <OtherActivityIcon className={className} size={size} />;
    default:
      return <CommitIcon className={className} size={size} />;
  }
}
