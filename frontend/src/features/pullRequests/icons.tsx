import type { SVGProps } from 'react';

type IconProps = SVGProps<SVGSVGElement> & { size?: number };

function baseProps({ size = 16, className, ...rest }: IconProps) {
  return {
    width: size,
    height: size,
    viewBox: '0 0 16 16',
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: 1.5,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
    className,
    'aria-hidden': true,
    ...rest,
  };
}

export function PullRequestIcon(props: IconProps) {
  return (
    <svg {...baseProps(props)}>
      <circle cx="3.5" cy="3.5" r="1.75" />
      <circle cx="3.5" cy="12.5" r="1.75" />
      <circle cx="12.5" cy="12.5" r="1.75" />
      <path d="M3.5 5.25v5.5" />
      <path d="M12.5 10.75V7.5a2 2 0 0 0-2-2H7.5" />
      <path d="M9.5 3.5 7.5 5.5l2 2" />
    </svg>
  );
}

export function PullRequestClosedIcon(props: IconProps) {
  return (
    <svg {...baseProps(props)}>
      <circle cx="3.5" cy="3.5" r="1.75" />
      <circle cx="3.5" cy="12.5" r="1.75" />
      <circle cx="12.5" cy="12.5" r="1.75" />
      <path d="M3.5 5.25v5.5" />
      <path d="M12.5 10.75V7.5a2 2 0 0 0-2-2H8" />
      <path d="m9.25 3.75 2.5 2.5M11.75 3.75l-2.5 2.5" />
    </svg>
  );
}

export function PullRequestDraftIcon(props: IconProps) {
  return (
    <svg {...baseProps(props)}>
      <circle cx="3.5" cy="3.5" r="1.75" />
      <circle cx="3.5" cy="12.5" r="1.75" />
      <circle cx="12.5" cy="12.5" r="1.75" strokeDasharray="2 2" />
      <path d="M3.5 5.25v5.5" />
      <path d="M12.5 10.75V7.5a2 2 0 0 0-2-2H7.5" strokeDasharray="2 2" />
    </svg>
  );
}

export function PullRequestMergedIcon(props: IconProps) {
  return (
    <svg {...baseProps(props)}>
      <circle cx="3.5" cy="3.5" r="1.75" />
      <circle cx="3.5" cy="12.5" r="1.75" />
      <circle cx="12.5" cy="12.5" r="1.75" />
      <path d="M3.5 5.25v5.5" />
      <path d="M3.5 8.5c0 2 1.5 2.5 3.5 2.5h3.5" />
    </svg>
  );
}

export function CheckCircleIcon(props: IconProps) {
  return (
    <svg {...baseProps(props)}>
      <circle cx="8" cy="8" r="6" />
      <path d="m5.5 8.25 1.75 1.75 3.25-3.75" />
    </svg>
  );
}

export function XCircleIcon(props: IconProps) {
  return (
    <svg {...baseProps(props)}>
      <circle cx="8" cy="8" r="6" />
      <path d="m5.75 5.75 4.5 4.5M10.25 5.75l-4.5 4.5" />
    </svg>
  );
}

export function DotCircleIcon(props: IconProps) {
  return (
    <svg {...baseProps(props)}>
      <circle cx="8" cy="8" r="6" />
      <circle cx="8" cy="8" r="2" fill="currentColor" stroke="none" />
    </svg>
  );
}

export function CommentIcon(props: IconProps) {
  return (
    <svg {...baseProps(props)}>
      <path d="M2.5 4.25A1.75 1.75 0 0 1 4.25 2.5h7.5a1.75 1.75 0 0 1 1.75 1.75v4.5a1.75 1.75 0 0 1-1.75 1.75H7l-2.75 2.25V10.5h0a1.75 1.75 0 0 1-1.75-1.75v-4.5Z" />
    </svg>
  );
}

export function BranchIcon(props: IconProps) {
  return (
    <svg {...baseProps(props)}>
      <circle cx="4" cy="3.5" r="1.5" />
      <circle cx="4" cy="12.5" r="1.5" />
      <circle cx="12" cy="5" r="1.5" />
      <path d="M4 5v6" />
      <path d="M12 6.5v1a3 3 0 0 1-3 3H4" />
    </svg>
  );
}

export function PlusIcon(props: IconProps) {
  return (
    <svg {...baseProps(props)}>
      <path d="M8 3.25v9.5M3.25 8h9.5" />
    </svg>
  );
}

export function SearchIcon(props: IconProps) {
  return (
    <svg {...baseProps(props)}>
      <circle cx="7" cy="7" r="4.25" />
      <path d="m10.25 10.25 3 3" />
    </svg>
  );
}

export function ReplyIcon(props: IconProps) {
  return (
    <svg {...baseProps(props)}>
      <path d="M6.5 4 2.5 7.5l4 3.5" />
      <path d="M3 7.5h6.25a4 4 0 0 1 3.75 4v.75" />
    </svg>
  );
}

export function ChevronDownIcon(props: IconProps) {
  return (
    <svg {...baseProps(props)}>
      <path d="m4 6 4 4 4-4" />
    </svg>
  );
}

export function FileIcon(props: IconProps) {
  return (
    <svg {...baseProps(props)}>
      <path d="M4 2.5h5l3 3v8H4v-11Z" />
      <path d="M9 2.5v3h3" />
    </svg>
  );
}

export function GitCommitIcon(props: IconProps) {
  return (
    <svg {...baseProps(props)}>
      <circle cx="8" cy="8" r="2.25" />
      <path d="M2 8h3.75M10.25 8H14" />
    </svg>
  );
}

export function ShieldCheckIcon(props: IconProps) {
  return (
    <svg {...baseProps(props)}>
      <path d="M8 2 3 3.75v3.5c0 3 2.1 5.5 5 6.75 2.9-1.25 5-3.75 5-6.75v-3.5L8 2Z" />
      <path d="m5.75 8 1.5 1.5 3-3" />
    </svg>
  );
}
