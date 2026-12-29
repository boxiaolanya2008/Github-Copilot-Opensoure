import { createElement, forwardRef, type ReactNode, type SVGProps } from 'react';

export interface IconProps extends Omit<SVGProps<SVGSVGElement>, 'children' | 'title'> {
  size?: number | string;
  className?: string;
  title?: string;
}

function createIcon(displayName: string, glyph: ReactNode) {
  const IconComponent = forwardRef<SVGSVGElement, IconProps>(function IconGlyph(
    { size = 16, className, title, ...rest },
    ref,
  ) {
    const labelled = typeof title === 'string' && title.length > 0;
    return createElement(
      'svg',
      {
        ref,
        xmlns: 'http://www.w3.org/2000/svg',
        width: size,
        height: size,
        viewBox: '0 0 24 24',
        fill: 'none',
        stroke: 'currentColor',
        strokeWidth: 1.75,
        strokeLinecap: 'round' as const,
        strokeLinejoin: 'round' as const,
        className: className ? `icon ${className}` : 'icon',
        role: labelled ? 'img' : undefined,
        'aria-hidden': labelled ? undefined : true,
        'aria-label': labelled ? title : undefined,
        focusable: false,
        ...rest,
      },
      labelled ? createElement('title', null, title) : null,
      glyph,
    );
  });
  IconComponent.displayName = displayName;
  return IconComponent;
}

export const HomeIcon = createIcon(
  'HomeIcon',
  <g>
    <path d="M3 10.5 12 3l9 7.5" />
    <path d="M5 9.5V21h14V9.5" />
    <path d="M9.5 21v-6h5v6" />
  </g>,
);

export const ChatIcon = createIcon(
  'ChatIcon',
  <g>
    <path d="M21 12a8 8 0 0 1-11.6 7.1L4 20.5l1.4-5.2A8 8 0 1 1 21 12Z" />
    <path d="M8.5 11h7M8.5 14.5h4.5" />
  </g>,
);

export const CommentIcon = createIcon(
  'CommentIcon',
  <g>
    <path d="M4 4h16v12H8l-4 4Z" />
  </g>,
);

export const GitPullRequestIcon = createIcon(
  'GitPullRequestIcon',
  <g>
    <circle cx="6" cy="5" r="2" />
    <circle cx="6" cy="19" r="2" />
    <circle cx="18" cy="19" r="2" />
    <path d="M6 7v10" />
    <path d="M18 17V9a2 2 0 0 0-2-2h-4" />
    <path d="m14 4-2.5 3L14 10" />
  </g>,
);

export const GitMergeIcon = createIcon(
  'GitMergeIcon',
  <g>
    <circle cx="6" cy="5" r="2" />
    <circle cx="6" cy="19" r="2" />
    <circle cx="18" cy="9" r="2" />
    <path d="M6 7v10" />
    <path d="M6 15c0-4 4-6 10-6" />
  </g>,
);

export const IssueIcon = createIcon(
  'IssueIcon',
  <g>
    <circle cx="12" cy="12" r="9" />
    <circle cx="12" cy="12" r="1.5" fill="currentColor" stroke="none" />
  </g>,
);

export const RepoIcon = createIcon(
  'RepoIcon',
  <g>
    <path d="M5 4.5A2.5 2.5 0 0 1 7.5 2H19v17H7.5A2.5 2.5 0 0 0 5 21.5Z" />
    <path d="M5 19V4.5" />
    <path d="M9 6.5h6" />
  </g>,
);

export const BookIcon = createIcon(
  'BookIcon',
  <g>
    <path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v15H6.5A2.5 2.5 0 0 0 4 20.5Z" />
    <path d="M4 20.5A2.5 2.5 0 0 0 6.5 23H20v-5" />
  </g>,
);

export const CodeIcon = createIcon(
  'CodeIcon',
  <g>
    <path d="m8 6-6 6 6 6" />
    <path d="m16 6 6 6-6 6" />
    <path d="m14 4-4 16" />
  </g>,
);

export const SearchIcon = createIcon(
  'SearchIcon',
  <g>
    <circle cx="10.5" cy="10.5" r="6.5" />
    <path d="m15.5 15.5 5 5" />
  </g>,
);

export const SettingsIcon = createIcon(
  'SettingsIcon',
  <g>
    <circle cx="12" cy="12" r="3" />
    <path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3M5.2 5.2l2.1 2.1M16.7 16.7l2.1 2.1M18.8 5.2l-2.1 2.1M7.3 16.7l-2.1 2.1" />
  </g>,
);

export const SlidersIcon = createIcon(
  'SlidersIcon',
  <g>
    <path d="M4 6h16M4 12h16M4 18h16" />
    <circle cx="9" cy="6" r="2" fill="var(--surface-default, #ffffff)" />
    <circle cx="15" cy="12" r="2" fill="var(--surface-default, #ffffff)" />
    <circle cx="8" cy="18" r="2" fill="var(--surface-default, #ffffff)" />
  </g>,
);

export const TerminalIcon = createIcon(
  'TerminalIcon',
  <g>
    <rect x="3" y="4" width="18" height="16" rx="2" />
    <path d="m7 9 3.5 3L7 15" />
    <path d="M13 15h4" />
  </g>,
);

export const BranchIcon = createIcon(
  'BranchIcon',
  <g>
    <circle cx="6" cy="5" r="2" />
    <circle cx="6" cy="19" r="2" />
    <circle cx="18" cy="5" r="2" />
    <path d="M6 7v10" />
    <path d="M18 7c0 5-12 3-12 8" />
  </g>,
);

export const CommitIcon = createIcon(
  'CommitIcon',
  <g>
    <circle cx="12" cy="12" r="3.5" />
    <path d="M3 12h5.5M15.5 12H21" />
  </g>,
);

export const TagIcon = createIcon(
  'TagIcon',
  <g>
    <path d="M3 11.5V4h7.5L21 14.5 14.5 21Z" />
    <circle cx="7.5" cy="7.5" r="1.2" fill="currentColor" stroke="none" />
  </g>,
);

export const FolderIcon = createIcon(
  'FolderIcon',
  <g>
    <path d="M3 6.5A1.5 1.5 0 0 1 4.5 5h5l2 2.5h8A1.5 1.5 0 0 1 21 9v9.5a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 18.5Z" />
  </g>,
);

export const FolderOpenIcon = createIcon(
  'FolderOpenIcon',
  <g>
    <path d="M3 8V6.5A1.5 1.5 0 0 1 4.5 5h5l2 2.5h8A1.5 1.5 0 0 1 21 9v1.5" />
    <path d="M3 8h18l-2 11H5Z" />
  </g>,
);

export const FileIcon = createIcon(
  'FileIcon',
  <g>
    <path d="M6 2.5h8l4 4V21.5H6Z" />
    <path d="M14 2.5v4h4" />
  </g>,
);

export const FileCodeIcon = createIcon(
  'FileCodeIcon',
  <g>
    <path d="M6 2.5h8l4 4V21.5H6Z" />
    <path d="M14 2.5v4h4" />
    <path d="m10 13-2 2 2 2M14 13l2 2-2 2" />
  </g>,
);

export const PlusIcon = createIcon(
  'PlusIcon',
  <g>
    <path d="M12 5v14M5 12h14" />
  </g>,
);

export const MinusIcon = createIcon(
  'MinusIcon',
  <g>
    <path d="M5 12h14" />
  </g>,
);

export const CloseIcon = createIcon(
  'CloseIcon',
  <g>
    <path d="M6 6l12 12M18 6 6 18" />
  </g>,
);

export const CheckIcon = createIcon(
  'CheckIcon',
  <g>
    <path d="m4.5 12.5 5 5 10-11" />
  </g>,
);

export const AlertIcon = createIcon(
  'AlertIcon',
  <g>
    <path d="M12 3 2.5 20h19Z" />
    <path d="M12 9.5v4.5" />
    <circle cx="12" cy="17" r="0.9" fill="currentColor" stroke="none" />
  </g>,
);

export const WarningIcon = createIcon(
  'WarningIcon',
  <g>
    <path d="M12 3 2.5 20h19Z" />
    <path d="M12 9.5v4.5" />
    <path d="M12 16.5v.5" />
  </g>,
);

export const InfoIcon = createIcon(
  'InfoIcon',
  <g>
    <circle cx="12" cy="12" r="9" />
    <path d="M12 11v5" />
    <path d="M12 7.5v.5" />
  </g>,
);

export const QuestionIcon = createIcon(
  'QuestionIcon',
  <g>
    <circle cx="12" cy="12" r="9" />
    <path d="M9.5 9.5a2.5 2.5 0 1 1 4 2c-.9.6-1.5 1.2-1.5 2.5" />
    <path d="M12 17.5v.2" />
  </g>,
);

export const PlayIcon = createIcon(
  'PlayIcon',
  <g>
    <path d="M7 4.5 19 12 7 19.5Z" />
  </g>,
);

export const PauseIcon = createIcon(
  'PauseIcon',
  <g>
    <path d="M8 5v14M16 5v14" />
  </g>,
);

export const StopIcon = createIcon(
  'StopIcon',
  <g>
    <rect x="6" y="6" width="12" height="12" rx="1.5" />
  </g>,
);

export const TrashIcon = createIcon(
  'TrashIcon',
  <g>
    <path d="M4 6.5h16" />
    <path d="M9 6.5V4h6v2.5" />
    <path d="M6 6.5 7 21h10l1-14.5" />
    <path d="M10 10.5v6M14 10.5v6" />
  </g>,
);

export const CopyIcon = createIcon(
  'CopyIcon',
  <g>
    <rect x="8" y="8" width="12" height="13" rx="1.5" />
    <path d="M16 8V5a1.5 1.5 0 0 0-1.5-1.5h-10A1.5 1.5 0 0 0 3 5v11.5A1.5 1.5 0 0 0 4.5 18H8" />
  </g>,
);

export const ClipboardIcon = createIcon(
  'ClipboardIcon',
  <g>
    <rect x="5" y="4" width="14" height="17" rx="1.5" />
    <path d="M9 4V3h6v1" />
    <path d="M9 10h6M9 14h6" />
  </g>,
);

export const ChevronDownIcon = createIcon(
  'ChevronDownIcon',
  <g>
    <path d="m6 9 6 6 6-6" />
  </g>,
);

export const ChevronUpIcon = createIcon(
  'ChevronUpIcon',
  <g>
    <path d="m6 15 6-6 6 6" />
  </g>,
);

export const ChevronLeftIcon = createIcon(
  'ChevronLeftIcon',
  <g>
    <path d="m15 6-6 6 6 6" />
  </g>,
);

export const ChevronRightIcon = createIcon(
  'ChevronRightIcon',
  <g>
    <path d="m9 6 6 6-6 6" />
  </g>,
);

export const StarIcon = createIcon(
  'StarIcon',
  <g>
    <path d="m12 3 2.8 5.7 6.2.9-4.5 4.4 1.1 6.2L12 17.3 6.4 20.2l1.1-6.2L3 9.6l6.2-.9Z" />
  </g>,
);

export const ForkIcon = createIcon(
  'ForkIcon',
  <g>
    <circle cx="6" cy="5" r="2" />
    <circle cx="18" cy="5" r="2" />
    <circle cx="12" cy="19" r="2" />
    <path d="M6 7v3c0 3 6 2 6 5v2" />
    <path d="M18 7v3c0 3-6 2-6 5" />
  </g>,
);

export const LockIcon = createIcon(
  'LockIcon',
  <g>
    <rect x="4.5" y="10.5" width="15" height="10.5" rx="2" />
    <path d="M8 10.5V7.5a4 4 0 0 1 8 0v3" />
    <path d="M12 14.5v2.5" />
  </g>,
);

export const UnlockIcon = createIcon(
  'UnlockIcon',
  <g>
    <rect x="4.5" y="10.5" width="15" height="10.5" rx="2" />
    <path d="M8 10.5V7.5a4 4 0 0 1 7.5-2" />
    <path d="M12 14.5v2.5" />
  </g>,
);

export const GlobeIcon = createIcon(
  'GlobeIcon',
  <g>
    <circle cx="12" cy="12" r="9" />
    <path d="M3 12h18" />
    <path d="M12 3c3 3.2 3 14.8 0 18M12 3c-3 3.2-3 14.8 0 18" />
  </g>,
);

export const BellIcon = createIcon(
  'BellIcon',
  <g>
    <path d="M5.5 17.5h13c-1.5-1.5-2-3-2-6.5a4.5 4.5 0 0 0-9 0c0 3.5-.5 5-2 6.5Z" />
    <path d="M10 20.5a2 2 0 0 0 4 0" />
  </g>,
);

export const ClockIcon = createIcon(
  'ClockIcon',
  <g>
    <circle cx="12" cy="12" r="9" />
    <path d="M12 7v5l3.5 2" />
  </g>,
);

export const CalendarIcon = createIcon(
  'CalendarIcon',
  <g>
    <rect x="3.5" y="5" width="17" height="15.5" rx="2" />
    <path d="M8 3v4M16 3v4M3.5 10h17" />
  </g>,
);

export const UserIcon = createIcon(
  'UserIcon',
  <g>
    <circle cx="12" cy="8" r="4" />
    <path d="M4.5 21c.8-4 3.8-6 7.5-6s6.7 2 7.5 6" />
  </g>,
);

export const UsersIcon = createIcon(
  'UsersIcon',
  <g>
    <circle cx="9" cy="8" r="3.5" />
    <path d="M2.5 20c.6-3.5 3-5.5 6.5-5.5s5.9 2 6.5 5.5" />
    <path d="M16 5a3.5 3.5 0 0 1 0 7" />
    <path d="M17.5 14.8c2 .7 3.4 2.5 4 5.2" />
  </g>,
);

export const LinkIcon = createIcon(
  'LinkIcon',
  <g>
    <path d="M10 13.5a4 4 0 0 0 5.7 0l3.3-3.3a4 4 0 0 0-5.7-5.7l-1.5 1.5" />
    <path d="M14 10.5a4 4 0 0 0-5.7 0l-3.3 3.3a4 4 0 0 0 5.7 5.7l1.5-1.5" />
  </g>,
);

export const ExternalIcon = createIcon(
  'ExternalIcon',
  <g>
    <path d="M14 4h6v6" />
    <path d="M20 4 11 13" />
    <path d="M18 14v5a1.5 1.5 0 0 1-1.5 1.5h-11A1.5 1.5 0 0 1 4 19V8a1.5 1.5 0 0 1 1.5-1.5h5" />
  </g>,
);

export const RefreshIcon = createIcon(
  'RefreshIcon',
  <g>
    <path d="M20 11a8 8 0 0 0-14.3-4.3L4 8.5" />
    <path d="M4 4v4.5h4.5" />
    <path d="M4 13a8 8 0 0 0 14.3 4.3L20 15.5" />
    <path d="M20 20v-4.5h-4.5" />
  </g>,
);

export const SparkleIcon = createIcon(
  'SparkleIcon',
  <g>
    <path d="M12 3c.6 4.6 2.4 6.4 7 7-4.6.6-6.4 2.4-7 7-.6-4.6-2.4-6.4-7-7 4.6-.6 6.4-2.4 7-7Z" />
    <path d="M19 16c.2 1.6.8 2.2 2.5 2.5-1.7.3-2.3.9-2.5 2.5-.2-1.6-.8-2.2-2.5-2.5 1.7-.3 2.3-.9 2.5-2.5Z" />
  </g>,
);

export const SendIcon = createIcon(
  'SendIcon',
  <g>
    <path d="M21 3 3 10.5l7 2.5 2.5 7Z" />
    <path d="m10 13 11-10" />
  </g>,
);

export const DownloadIcon = createIcon(
  'DownloadIcon',
  <g>
    <path d="M12 3v12" />
    <path d="m7 10.5 5 5 5-5" />
    <path d="M4 19.5h16" />
  </g>,
);

export const UploadIcon = createIcon(
  'UploadIcon',
  <g>
    <path d="M12 16V4" />
    <path d="m7 8.5 5-5 5 5" />
    <path d="M4 19.5h16" />
  </g>,
);

export const EditIcon = createIcon(
  'EditIcon',
  <g>
    <path d="M4 20h4L19.5 8.5a2 2 0 0 0-4-4L4 16Z" />
    <path d="m13 6.5 4 4" />
  </g>,
);

export const EyeIcon = createIcon(
  'EyeIcon',
  <g>
    <path d="M2 12s3.6-6.5 10-6.5S22 12 22 12s-3.6 6.5-10 6.5S2 12 2 12Z" />
    <circle cx="12" cy="12" r="2.5" />
  </g>,
);

export const EyeOffIcon = createIcon(
  'EyeOffIcon',
  <g>
    <path d="M4 4l16 16" />
    <path d="M9.5 5.8A10.5 10.5 0 0 1 12 5.5c6.4 0 10 6.5 10 6.5a17 17 0 0 1-2.8 3.7" />
    <path d="M6.2 7.6C3.6 9.4 2 12 2 12s3.6 6.5 10 6.5c1.7 0 3.2-.4 4.6-1" />
    <path d="M10.2 10.2a2.5 2.5 0 0 0 3.6 3.6" />
  </g>,
);

export const FilterIcon = createIcon(
  'FilterIcon',
  <g>
    <path d="M3 5h18l-7 8v6l-4 1.5V13Z" />
  </g>,
);

export const MoreIcon = createIcon(
  'MoreIcon',
  <g>
    <circle cx="5" cy="12" r="1.4" fill="currentColor" stroke="none" />
    <circle cx="12" cy="12" r="1.4" fill="currentColor" stroke="none" />
    <circle cx="19" cy="12" r="1.4" fill="currentColor" stroke="none" />
  </g>,
);

export const PanelLeftIcon = createIcon(
  'PanelLeftIcon',
  <g>
    <rect x="3" y="4" width="18" height="16" rx="2" />
    <path d="M9.5 4v16" />
  </g>,
);

export const PanelRightIcon = createIcon(
  'PanelRightIcon',
  <g>
    <rect x="3" y="4" width="18" height="16" rx="2" />
    <path d="M14.5 4v16" />
  </g>,
);

export const SunIcon = createIcon(
  'SunIcon',
  <g>
    <circle cx="12" cy="12" r="4" />
    <path d="M12 2.5v2.5M12 19v2.5M2.5 12H5M19 12h2.5M5.2 5.2l1.8 1.8M17 17l1.8 1.8M18.8 5.2 17 7M7 17l-1.8 1.8" />
  </g>,
);

export const MoonIcon = createIcon(
  'MoonIcon',
  <g>
    <path d="M20 14.5A8.5 8.5 0 0 1 9.5 4a8.5 8.5 0 1 0 10.5 10.5Z" />
  </g>,
);

export const MonitorIcon = createIcon(
  'MonitorIcon',
  <g>
    <rect x="3" y="4" width="18" height="12.5" rx="2" />
    <path d="M8.5 20.5h7M12 16.5v4" />
  </g>,
);

export const PaletteIcon = createIcon(
  'PaletteIcon',
  <g>
    <path d="M12 3a9 9 0 1 0 0 18c1.3 0 2-.8 2-1.8 0-1.5-1.2-1.8-1.2-3 0-.9.8-1.7 1.8-1.7H17a4 4 0 0 0 4-4C21 6 17 3 12 3Z" />
    <circle cx="7.8" cy="11" r="1" fill="currentColor" stroke="none" />
    <circle cx="10.5" cy="7.3" r="1" fill="currentColor" stroke="none" />
    <circle cx="15" cy="7.8" r="1" fill="currentColor" stroke="none" />
  </g>,
);

export const GridIcon = createIcon(
  'GridIcon',
  <g>
    <rect x="4" y="4" width="6.5" height="6.5" rx="1" />
    <rect x="13.5" y="4" width="6.5" height="6.5" rx="1" />
    <rect x="4" y="13.5" width="6.5" height="6.5" rx="1" />
    <rect x="13.5" y="13.5" width="6.5" height="6.5" rx="1" />
  </g>,
);

export const ListIcon = createIcon(
  'ListIcon',
  <g>
    <path d="M8.5 6h12M8.5 12h12M8.5 18h12" />
    <circle cx="4.5" cy="6" r="1" fill="currentColor" stroke="none" />
    <circle cx="4.5" cy="12" r="1" fill="currentColor" stroke="none" />
    <circle cx="4.5" cy="18" r="1" fill="currentColor" stroke="none" />
  </g>,
);

export const CommandIcon = createIcon(
  'CommandIcon',
  <g>
    <path d="M9 6.5a2.5 2.5 0 1 0-2.5 2.5H9Zm0 0V15m0-8.5h6m0 0V15m0-11a2.5 2.5 0 1 1 2.5 2.5H15M9 15H6.5A2.5 2.5 0 1 0 9 17.5Zm6 0V15m0 0h2.5a2.5 2.5 0 1 1-2.5 2.5Z" />
  </g>,
);

export const KeyboardIcon = createIcon(
  'KeyboardIcon',
  <g>
    <rect x="2.5" y="6" width="19" height="12" rx="2" />
    <path d="M6 10h1M10 10h1M14 10h1M18 10h.5M7 14h10" />
  </g>,
);

export const ShieldIcon = createIcon(
  'ShieldIcon',
  <g>
    <path d="M12 3 4.5 6v5.5c0 4.5 3.2 7.8 7.5 9.5 4.3-1.7 7.5-5 7.5-9.5V6Z" />
    <path d="m9 12 2.2 2.2L15.5 10" />
  </g>,
);

export const WorkflowIcon = createIcon(
  'WorkflowIcon',
  <g>
    <rect x="3" y="3" width="7" height="6" rx="1.5" />
    <rect x="14" y="15" width="7" height="6" rx="1.5" />
    <rect x="14" y="3" width="7" height="6" rx="1.5" />
    <path d="M6.5 9v4.5a2 2 0 0 0 2 2H14" />
    <path d="M17.5 9v6" />
  </g>,
);

export const PackageIcon = createIcon(
  'PackageIcon',
  <g>
    <path d="M21 8 12 3 3 8v8l9 5 9-5Z" />
    <path d="m3 8 9 5 9-5M12 13v8" />
  </g>,
);

export const PuzzleIcon = createIcon(
  'PuzzleIcon',
  <g>
    <path d="M10 4a2 2 0 1 1 4 0v1.5h4.5V10H20a2 2 0 1 1 0 4h-1.5v4.5H14V20a2 2 0 1 0-4 0v-1.5H5.5V14H7a2 2 0 1 0 0-4H5.5V5.5H10Z" />
  </g>,
);

export const PlugIcon = createIcon(
  'PlugIcon',
  <g>
    <path d="M9 3v5M15 3v5" />
    <path d="M6.5 8h11v3a5.5 5.5 0 0 1-11 0Z" />
    <path d="M12 16.5V21" />
  </g>,
);

export const DatabaseIcon = createIcon(
  'DatabaseIcon',
  <g>
    <ellipse cx="12" cy="5.5" rx="8" ry="3" />
    <path d="M4 5.5v6c0 1.7 3.6 3 8 3s8-1.3 8-3v-6" />
    <path d="M4 11.5v6c0 1.7 3.6 3 8 3s8-1.3 8-3v-6" />
  </g>,
);

export const ServerIcon = createIcon(
  'ServerIcon',
  <g>
    <rect x="3" y="4" width="18" height="7" rx="1.5" />
    <rect x="3" y="13" width="18" height="7" rx="1.5" />
    <path d="M7 7.5h.5M7 16.5h.5M11 7.5h6M11 16.5h6" />
  </g>,
);

export const CloudIcon = createIcon(
  'CloudIcon',
  <g>
    <path d="M7 19a4.5 4.5 0 0 1-.6-9A6 6 0 0 1 18 11.5a3.8 3.8 0 0 1-.5 7.5Z" />
  </g>,
);

export const ThumbsUpIcon = createIcon(
  'ThumbsUpIcon',
  <g>
    <path d="M7 10.5 11 3c1.4.2 2 1.3 2 2.6V9h4.6a2 2 0 0 1 2 2.4l-1.2 6A2 2 0 0 1 16.4 19H7Z" />
    <path d="M3.5 10.5H7V19H3.5Z" />
  </g>,
);

export const ThumbsDownIcon = createIcon(
  'ThumbsDownIcon',
  <g>
    <path d="M7 13.5 11 21c1.4-.2 2-1.3 2-2.6V15h4.6a2 2 0 0 0 2-2.4l-1.2-6A2 2 0 0 0 16.4 5H7Z" />
    <path d="M3.5 5H7v8.5H3.5Z" />
  </g>,
);

export const PinIcon = createIcon(
  'PinIcon',
  <g>
    <path d="M9 3h6l-1 6 4 3.5v1.5H6v-1.5L10 9Z" />
    <path d="M12 14v7" />
  </g>,
);

export const ArchiveIcon = createIcon(
  'ArchiveIcon',
  <g>
    <rect x="3" y="4" width="18" height="4.5" rx="1" />
    <path d="M5 8.5V20h14V8.5" />
    <path d="M9.5 12.5h5" />
  </g>,
);

export const InboxIcon = createIcon(
  'InboxIcon',
  <g>
    <path d="M3.5 13.5 6 4.5h12l2.5 9v6h-17Z" />
    <path d="M3.5 13.5H9l1.2 2.5h3.6l1.2-2.5h5.5" />
  </g>,
);

export const HistoryIcon = createIcon(
  'HistoryIcon',
  <g>
    <path d="M3.5 12a8.5 8.5 0 1 0 2.5-6L3.5 8.5" />
    <path d="M3.5 4v4.5H8" />
    <path d="M12 8v4.5l3 1.8" />
  </g>,
);

export const DiffIcon = createIcon(
  'DiffIcon',
  <g>
    <path d="M7 4v10M2.5 9H11.5" />
    <path d="M13 9h8.5" />
    <path d="M7 16v4" />
    <path d="M4 18h6" />
  </g>,
);

export const ImageIcon = createIcon(
  'ImageIcon',
  <g>
    <rect x="3" y="4" width="18" height="16" rx="2" />
    <circle cx="8.5" cy="9.5" r="1.5" />
    <path d="m4 18 5.5-5.5L14 17l3-3 4 4" />
  </g>,
);

export const PaperclipIcon = createIcon(
  'PaperclipIcon',
  <g>
    <path d="M20 11.5 12 19.5a5 5 0 0 1-7-7l8.5-8.5a3.5 3.5 0 0 1 5 5L10 17.5a2 2 0 0 1-3-3l7.5-7.5" />
  </g>,
);

export const RocketIcon = createIcon(
  'RocketIcon',
  <g>
    <path d="M12 15.5c-1-1-1.8-2-2.3-3.2C11.4 7 15 4 20 4c0 5-3 8.6-8.3 10.3" />
    <circle cx="14.5" cy="9.5" r="1.6" />
    <path d="M9 14 6 13l1-4M10 15l1 3 4-1" />
    <path d="M6.5 17.5c-1.3.5-2 1.5-2 3 1.5 0 2.5-.7 3-2" />
  </g>,
);

export const LogOutIcon = createIcon(
  'LogOutIcon',
  <g>
    <path d="M9.5 4H5.5A1.5 1.5 0 0 0 4 5.5v13A1.5 1.5 0 0 0 5.5 20h4" />
    <path d="M15 8l4 4-4 4M19 12H9.5" />
  </g>,
);

export const Icon = {
  home: HomeIcon,
  chat: ChatIcon,
  comment: CommentIcon,
  'git-pull-request': GitPullRequestIcon,
  'git-merge': GitMergeIcon,
  issue: IssueIcon,
  repo: RepoIcon,
  book: BookIcon,
  code: CodeIcon,
  search: SearchIcon,
  settings: SettingsIcon,
  sliders: SlidersIcon,
  terminal: TerminalIcon,
  branch: BranchIcon,
  commit: CommitIcon,
  tag: TagIcon,
  folder: FolderIcon,
  'folder-open': FolderOpenIcon,
  file: FileIcon,
  'file-code': FileCodeIcon,
  plus: PlusIcon,
  minus: MinusIcon,
  close: CloseIcon,
  check: CheckIcon,
  alert: AlertIcon,
  warning: WarningIcon,
  info: InfoIcon,
  question: QuestionIcon,
  play: PlayIcon,
  pause: PauseIcon,
  stop: StopIcon,
  trash: TrashIcon,
  copy: CopyIcon,
  clipboard: ClipboardIcon,
  'chevron-down': ChevronDownIcon,
  'chevron-up': ChevronUpIcon,
  'chevron-left': ChevronLeftIcon,
  'chevron-right': ChevronRightIcon,
  star: StarIcon,
  fork: ForkIcon,
  lock: LockIcon,
  unlock: UnlockIcon,
  globe: GlobeIcon,
  bell: BellIcon,
  clock: ClockIcon,
  calendar: CalendarIcon,
  user: UserIcon,
  users: UsersIcon,
  link: LinkIcon,
  external: ExternalIcon,
  refresh: RefreshIcon,
  sparkle: SparkleIcon,
  send: SendIcon,
  download: DownloadIcon,
  upload: UploadIcon,
  edit: EditIcon,
  eye: EyeIcon,
  'eye-off': EyeOffIcon,
  filter: FilterIcon,
  more: MoreIcon,
  'panel-left': PanelLeftIcon,
  'panel-right': PanelRightIcon,
  sun: SunIcon,
  moon: MoonIcon,
  monitor: MonitorIcon,
  palette: PaletteIcon,
  grid: GridIcon,
  list: ListIcon,
  command: CommandIcon,
  keyboard: KeyboardIcon,
  shield: ShieldIcon,
  workflow: WorkflowIcon,
  package: PackageIcon,
  puzzle: PuzzleIcon,
  plug: PlugIcon,
  database: DatabaseIcon,
  server: ServerIcon,
  cloud: CloudIcon,
  'thumbs-up': ThumbsUpIcon,
  'thumbs-down': ThumbsDownIcon,
  pin: PinIcon,
  archive: ArchiveIcon,
  inbox: InboxIcon,
  history: HistoryIcon,
  diff: DiffIcon,
  image: ImageIcon,
  paperclip: PaperclipIcon,
  rocket: RocketIcon,
  'log-out': LogOutIcon,
} as const;

export type IconName = keyof typeof Icon;

export interface IconGlyphProps extends IconProps {
  name: IconName;
}

export function IconGlyph({ name, ...props }: IconGlyphProps) {
  const Component = Icon[name];
  return <Component {...props} />;
}

export const ICON_NAMES = Object.keys(Icon) as IconName[];
