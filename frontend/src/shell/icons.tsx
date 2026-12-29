import type { SVGProps } from 'react';

type IconProps = SVGProps<SVGSVGElement> & { size?: number };

function LucideIcon({ size = 16, className, children, ...rest }: IconProps & { children: React.ReactNode }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
      {...rest}
    >
      {children}
    </svg>
  );
}

export function PlusIcon(props: IconProps) {
  return (
    <LucideIcon {...props} className={['lucide lucide-plus', props.className].filter(Boolean).join(' ')}>
      <path d="M5 12h14" />
      <path d="M12 5v14" />
    </LucideIcon>
  );
}

export function GitPullRequestIcon(props: IconProps) {
  return (
    <LucideIcon {...props} className={['lucide lucide-git-pull-request', props.className].filter(Boolean).join(' ')}>
      <circle cx="18" cy="18" r="3" />
      <circle cx="6" cy="6" r="3" />
      <path d="M13 6h3a2 2 0 0 1 2 2v7" />
      <line x1="6" x2="6" y1="9" y2="21" />
    </LucideIcon>
  );
}

export function ClockIcon(props: IconProps) {
  return (
    <LucideIcon {...props} className={['lucide lucide-clock-3', props.className].filter(Boolean).join(' ')}>
      <circle cx="12" cy="12" r="10" />
      <path d="M12 6v6h4" />
    </LucideIcon>
  );
}

export function BlocksIcon(props: IconProps) {
  return (
    <LucideIcon {...props} className={['lucide lucide-blocks', props.className].filter(Boolean).join(' ')}>
      <path d="M10 22V7a1 1 0 0 0-1-1H4a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-5a1 1 0 0 0-1-1H2" />
      <rect x="14" y="2" width="8" height="8" rx="1" />
    </LucideIcon>
  );
}

export function EllipsisIcon(props: IconProps) {
  return (
    <LucideIcon {...props} className={['lucide lucide-ellipsis lucide-more-horizontal', props.className].filter(Boolean).join(' ')}>
      <circle cx="12" cy="12" r="1" />
      <circle cx="19" cy="12" r="1" />
      <circle cx="5" cy="12" r="1" />
    </LucideIcon>
  );
}

export function SearchIcon(props: IconProps) {
  return (
    <LucideIcon {...props} className={['lucide lucide-search', props.className].filter(Boolean).join(' ')}>
      <path d="m21 21-4.34-4.34" />
      <circle cx="11" cy="11" r="8" />
    </LucideIcon>
  );
}

export function ChevronLeftIcon(props: IconProps) {
  return (
    <LucideIcon {...props} className={['lucide lucide-chevron-left', props.className].filter(Boolean).join(' ')}>
      <path d="m15 18-6-6 6-6" />
    </LucideIcon>
  );
}

export function ChevronRightIcon(props: IconProps) {
  return (
    <LucideIcon {...props} className={['lucide lucide-chevron-right', props.className].filter(Boolean).join(' ')}>
      <path d="m9 18 6-6-6-6" />
    </LucideIcon>
  );
}

export function ChevronDownIcon(props: IconProps) {
  return (
    <LucideIcon {...props} className={['lucide lucide-chevron-down', props.className].filter(Boolean).join(' ')}>
      <path d="m6 9 6 6 6-6" />
    </LucideIcon>
  );
}

export function ListFilterIcon(props: IconProps) {
  return (
    <LucideIcon {...props} className={['lucide lucide-list-filter', props.className].filter(Boolean).join(' ')}>
      <path d="M4 6h16" />
      <path d="M7 12h10" />
      <path d="M10 18h4" />
    </LucideIcon>
  );
}

export function FolderIcon(props: IconProps) {
  return (
    <LucideIcon {...props} className={['lucide lucide-folder', props.className].filter(Boolean).join(' ')}>
      <path d="M20 20a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.9a2 2 0 0 1-1.69-.9L9.6 3.9A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2Z" />
    </LucideIcon>
  );
}

export function MessageCircleHeartIcon(props: IconProps) {
  return (
    <LucideIcon {...props} className={['lucide lucide-message-circle-heart', props.className].filter(Boolean).join(' ')}>
      <path d="M2.992 16.342a2 2 0 0 1 .094 1.167l-1.065 3.29a1 1 0 0 0 1.236 1.168l3.413-.998a2 2 0 0 1 1.099.092 10 10 0 1 0-4.777-4.719" />
      <path d="M7.828 13.07A3 3 0 0 1 12 8.764a3 3 0 0 1 5.004 2.224 3 3 0 0 1-.832 2.083l-3.447 3.62a1 1 0 0 1-1.45-.001z" />
    </LucideIcon>
  );
}

export function SettingsIcon(props: IconProps) {
  return (
    <LucideIcon {...props} className={['lucide lucide-settings', props.className].filter(Boolean).join(' ')}>
      <path d="M9.671 4.136a2.34 2.34 0 0 1 4.659 0 2.34 2.34 0 0 0 3.319 1.915 2.34 2.34 0 0 1 2.33 4.033 2.34 2.34 0 0 0 0 3.831 2.34 2.34 0 0 1-2.33 4.033 2.34 2.34 0 0 0-3.319 1.915 2.34 2.34 0 0 1-4.659 0 2.34 2.34 0 0 0-3.32-1.915 2.34 2.34 0 0 1-2.33-4.033 2.34 2.34 0 0 0 0-3.831A2.34 2.34 0 0 1 6.35 6.051a2.34 2.34 0 0 0 3.319-1.915" />
      <circle cx="12" cy="12" r="3" />
    </LucideIcon>
  );
}

export function PlayIcon(props: IconProps) {
  return (
    <LucideIcon {...props} className={['lucide lucide-play', props.className].filter(Boolean).join(' ')}>
      <path d="M5 5a2 2 0 0 1 3.008-1.728l11.997 6.998a2 2 0 0 1 .003 3.458l-12 7A2 2 0 0 1 5 19z" />
    </LucideIcon>
  );
}

export function CircleDotIcon(props: IconProps) {
  return (
    <LucideIcon {...props} className={['lucide lucide-circle-dot', props.className].filter(Boolean).join(' ')}>
      <circle cx="12" cy="12" r="10" />
      <circle cx="12" cy="12" r="1" />
    </LucideIcon>
  );
}

export function ShieldIcon(props: IconProps) {
  return (
    <LucideIcon {...props} className={['lucide lucide-shield', props.className].filter(Boolean).join(' ')}>
      <path d="M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z" />
    </LucideIcon>
  );
}

export function LayoutDashboardIcon(props: IconProps) {
  return (
    <LucideIcon {...props} className={['lucide lucide-layout-dashboard', props.className].filter(Boolean).join(' ')}>
      <rect width="7" height="9" x="3" y="3" rx="1" />
      <rect width="7" height="5" x="14" y="3" rx="1" />
      <rect width="7" height="9" x="14" y="12" rx="1" />
      <rect width="7" height="5" x="3" y="16" rx="1" />
    </LucideIcon>
  );
}

export function SparklesIcon(props: IconProps) {
  return (
    <LucideIcon {...props} className={['lucide lucide-sparkles', props.className].filter(Boolean).join(' ')}>
      <path d="M9.937 15.5A2 2 0 0 0 8.5 14.063l-6.135-1.582a.5.5 0 0 1 0-.962L8.5 9.936A2 2 0 0 0 9.937 8.5l1.582-6.135a.5.5 0 0 1 .963 0L14.063 8.5A2 2 0 0 0 15.5 9.937l6.135 1.581a.5.5 0 0 1 0 .964L15.5 14.063a2 2 0 0 0-1.437 1.437l-1.582 6.135a.5.5 0 0 1-.963 0z" />
      <path d="M20 3v4" />
      <path d="M22 5h-4" />
    </LucideIcon>
  );
}

export function SlidersIcon(props: IconProps) {
  return (
    <LucideIcon {...props} className={['lucide lucide-sliders-horizontal', props.className].filter(Boolean).join(' ')}>
      <line x1="21" x2="14" y1="4" y2="4" />
      <line x1="10" x2="3" y1="4" y2="4" />
      <line x1="21" x2="12" y1="12" y2="12" />
      <line x1="8" x2="3" y1="12" y2="12" />
      <line x1="21" x2="16" y1="20" y2="20" />
      <line x1="12" x2="3" y1="20" y2="20" />
      <line x1="14" x2="14" y1="2" y2="6" />
      <line x1="8" x2="8" y1="10" y2="14" />
      <line x1="16" x2="16" y1="18" y2="22" />
    </LucideIcon>
  );
}

export function UserRoundIcon(props: IconProps) {
  return (
    <LucideIcon {...props} className={['lucide lucide-user-round', props.className].filter(Boolean).join(' ')}>
      <circle cx="12" cy="8" r="5" />
      <path d="M20 21a8 8 0 0 0-16 0" />
    </LucideIcon>
  );
}

export function SidebarPanelIcon({ collapsed, ...props }: IconProps & { collapsed?: boolean }) {
  return (
    <svg
      role="img"
      aria-hidden="true"
      width={props.size ?? 16}
      height={props.size ?? 16}
      viewBox="0 0 16 16"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      style={{ contain: 'strict' }}
    >
      <path
        d="M13.417 1.25H2.583C1.986 1.25 1.25 1.986 1.25 2.583v10.834C1.25 14.014 1.986 14.75 2.583 14.75h10.834c.736 0 1.333-.597 1.333-1.333V2.583C14.75 1.986 14.014 1.25 13.417 1.25"
        stroke="currentColor"
        strokeWidth="1.333"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M8 5v6"
        stroke="currentColor"
        strokeWidth="1.333"
        strokeLinecap="round"
        strokeLinejoin="round"
        style={{
          transition: 'transform 135ms ease-out',
          transformBox: 'fill-box',
          transformOrigin: 'center center',
          transform: collapsed ? 'translateX(-1.4px) scaleY(1.7)' : undefined,
        }}
      />
    </svg>
  );
}
