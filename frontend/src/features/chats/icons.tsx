import type { SVGProps } from 'react';

export type ChatMenuIconProps = SVGProps<SVGSVGElement> & { size?: number };

function baseProps({ size = 16, className, ...rest }: ChatMenuIconProps): SVGProps<SVGSVGElement> {
  return {
    width: size,
    height: size,
    viewBox: '0 0 16 16',
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: 1.5,
    strokeLinecap: 'round',
    strokeLinejoin: 'round',
    'aria-hidden': true,
    focusable: 'false',
    className,
    ...rest,
  };
}

export function AppWindowIcon(props: ChatMenuIconProps) {
  return (
    <svg {...baseProps(props)}>
      <rect x="2" y="2.75" width="12" height="10.5" rx="1.75" />
      <path d="M2 6h12" />
      <path d="M4.5 4.4h.01M6.5 4.4h.01M8.5 4.4h.01" />
    </svg>
  );
}

export function PencilIcon(props: ChatMenuIconProps) {
  return (
    <svg {...baseProps(props)}>
      <path d="M11.25 2.75 13.25 4.75 5.5 12.5 3 13l.5-2.5 7.75-7.75Z" />
      <path d="m10.25 3.75 2 2" />
    </svg>
  );
}

export function PinIcon(props: ChatMenuIconProps) {
  return (
    <svg {...baseProps(props)}>
      <path d="M6 2.5h4a1.75 1.75 0 0 1 0 3.5H6a1.75 1.75 0 0 1 0-3.5Z" />
      <path d="M6.5 6v2.25a1.5 1.5 0 0 1-.62 1.21l-1.13.86A1.5 1.5 0 0 0 4.25 11.4v.6a.75.75 0 0 0 .75.75h6a.75.75 0 0 0 .75-.75v-.6a1.5 1.5 0 0 0-.5-1.08l-1.13-.86a1.5 1.5 0 0 1-.62-1.21V6" />
      <path d="M8 12.75V14.25" />
    </svg>
  );
}

export function BellIcon(props: ChatMenuIconProps) {
  return (
    <svg {...baseProps(props)}>
      <path d="M4 11.25h8a.5.5 0 0 0 .37-.84C11.6 9.55 11 8.2 11 6.25a3 3 0 0 0-6 0c0 1.95-.6 3.3-1.37 4.16a.5.5 0 0 0 .37.84Z" />
      <path d="M6.75 13a1.25 1.25 0 0 0 2.5 0" />
    </svg>
  );
}

export function BellDotIcon(props: ChatMenuIconProps) {
  return (
    <svg {...baseProps(props)}>
      <path d="M4.25 11h7.5a.5.5 0 0 0 .37-.84C11.05 9.2 10.25 7.85 10.25 5.9a2.25 2.25 0 0 0-4.5 0c0 1.95-.8 3.3-1.87 4.26a.5.5 0 0 0 .37.84Z" />
      <path d="M6.75 13a1.25 1.25 0 0 0 2.5 0" />
      <circle cx="12" cy="3.75" r="1.25" />
    </svg>
  );
}

export function FolderIcon(props: ChatMenuIconProps) {
  return (
    <svg {...baseProps(props)}>
      <path d="M2.25 12.75V4.5A1.25 1.25 0 0 1 3.5 3.25h2.4l1.5 1.75h4.85A1.25 1.25 0 0 1 13.5 6.25v6.5A1.25 1.25 0 0 1 12.25 14H3.5A1.25 1.25 0 0 1 2.25 12.75Z" />
    </svg>
  );
}

export function FolderOpenIcon(props: ChatMenuIconProps) {
  return (
    <svg {...baseProps(props)}>
      <path d="M2.25 12V4.5A1.25 1.25 0 0 1 3.5 3.25h2.3l1.5 1.75h4.95A1.25 1.25 0 0 1 13.5 6.25V8" />
      <path d="M2.25 12.5 3.9 8.85A1.25 1.25 0 0 1 5.05 8h8.2a1.1 1.1 0 0 1 1.05 1.42l-1.1 3.58a1.25 1.25 0 0 1-1.2.87H3.45a1.25 1.25 0 0 1-1.2-.87Z" />
    </svg>
  );
}

export function UploadIcon(props: ChatMenuIconProps) {
  return (
    <svg {...baseProps(props)}>
      <path d="M8 2.5v7.5" />
      <path d="m5.5 5 2.5-2.5L10.5 5" />
      <path d="M2.5 10v1.5a1.75 1.75 0 0 0 1.75 1.75h7.5A1.75 1.75 0 0 0 13.5 11.5V10" />
    </svg>
  );
}

export function CopyIcon(props: ChatMenuIconProps) {
  return (
    <svg {...baseProps(props)}>
      <rect x="5.5" y="5.5" width="8" height="8" rx="1.5" />
      <path d="M10.5 5.5V3.5A1.5 1.5 0 0 0 9 2H3.5A1.5 1.5 0 0 0 2 3.5V9a1.5 1.5 0 0 0 1.5 1.5h2" />
    </svg>
  );
}

export function HashIcon(props: ChatMenuIconProps) {
  return (
    <svg {...baseProps(props)}>
      <path d="M6.5 2.5 5 13.5M11 2.5 9.5 13.5M3 6h10.5M2.5 10h10.5" />
    </svg>
  );
}

export function TypeIcon(props: ChatMenuIconProps) {
  return (
    <svg {...baseProps(props)}>
      <path d="M3.5 5V3.75A.75.75 0 0 1 4.25 3h7.5a.75.75 0 0 1 .75.75V5" />
      <path d="M8 3v10" />
      <path d="M5.75 13h4.5" />
    </svg>
  );
}

export function LinkIcon(props: ChatMenuIconProps) {
  return (
    <svg {...baseProps(props)}>
      <path d="M6.7 8.7a3.33 3.33 0 0 0 5.02.36l2-2a3.33 3.33 0 0 0-4.71-4.71l-1.15 1.13" />
      <path d="M9.3 7.3a3.33 3.33 0 0 0-5.02-.36l-2 2a3.33 3.33 0 0 0 4.71 4.71l1.15-1.13" />
    </svg>
  );
}

export function PullRequestIcon(props: ChatMenuIconProps) {
  return (
    <svg {...baseProps(props)}>
      <circle cx="12" cy="12" r="2" />
      <circle cx="4" cy="4" r="2" />
      <path d="M8.67 4h2a1.33 1.33 0 0 1 1.33 1.33v4.67" />
      <path d="M4 6v6" />
    </svg>
  );
}

export function OpenInIcon(props: ChatMenuIconProps) {
  return (
    <svg {...baseProps(props)}>
      <path d="M14 8.67v4A1.33 1.33 0 0 1 12.67 14H3.33A1.33 1.33 0 0 1 2 12.67V3.33A1.33 1.33 0 0 1 3.33 2h4" />
      <path d="m14 2-6 6" />
      <path d="M10 2h4v4" />
    </svg>
  );
}

export function GlobeIcon(props: ChatMenuIconProps) {
  return (
    <svg {...baseProps(props)}>
      <circle cx="8" cy="8" r="6" />
      <path d="M2 8h12" />
      <path d="M8 2c-1.5 1.6-2.3 3.6-2.3 6s.8 4.4 2.3 6c1.5-1.6 2.3-3.6 2.3-6S9.5 3.6 8 2Z" />
    </svg>
  );
}

export function PlusIcon(props: ChatMenuIconProps) {
  return (
    <svg {...baseProps(props)}>
      <path d="M8 3v10M3 8h10" />
    </svg>
  );
}

export function ArrowRightIcon(props: ChatMenuIconProps) {
  return (
    <svg {...baseProps(props)}>
      <path d="M2.5 8h11" />
      <path d="m10 4.5 3.5 3.5-3.5 3.5" />
    </svg>
  );
}

export function ArchiveIcon(props: ChatMenuIconProps) {
  return (
    <svg {...baseProps(props)}>
      <rect x="2" y="2.75" width="12" height="3.5" rx="1" />
      <path d="M3.25 6.25v6A1.5 1.5 0 0 0 4.75 13.75h6.5a1.5 1.5 0 0 0 1.5-1.5v-6" />
      <path d="M6.5 9h3" />
    </svg>
  );
}

export function ArchiveRestoreIcon(props: ChatMenuIconProps) {
  return (
    <svg {...baseProps(props)}>
      <rect x="2" y="2.75" width="12" height="3.5" rx="1" />
      <path d="M3.25 6.25v6A1.5 1.5 0 0 0 4.75 13.75h6.5a1.5 1.5 0 0 0 1.5-1.5v-6" />
      <path d="M8 12V8.75" />
      <path d="m6.5 10.25 1.5-1.5 1.5 1.5" />
    </svg>
  );
}

export function TrashIcon(props: ChatMenuIconProps) {
  return (
    <svg {...baseProps(props)}>
      <path d="M3 4.5h10" />
      <path d="M6 4.5V3.25A.75.75 0 0 1 6.75 2.5h2.5a.75.75 0 0 1 .75.75V4.5" />
      <path d="M4.25 4.5 4.75 13A1.25 1.25 0 0 0 6 14.25h4a1.25 1.25 0 0 0 1.25-1.25L11.75 4.5" />
      <path d="M6.75 7v4.5M9.25 7v4.5" />
    </svg>
  );
}
