import type { SVGProps } from 'react';

export type RightPanelIconName =
  | 'panel'
  | 'files'
  | 'changes'
  | 'terminal'
  | 'context'
  | 'close'
  | 'refresh'
  | 'folder'
  | 'file'
  | 'chevron-right'
  | 'workspace'
  | 'account'
  | 'model'
  | 'branch'
  | 'select';

export interface RightPanelIconProps extends Omit<SVGProps<SVGSVGElement>, 'name'> {
  name: RightPanelIconName;
  size?: number;
}

function IconPaths({ name }: { name: RightPanelIconName }) {
  switch (name) {
    case 'panel':
      return (
        <>
          <rect x="2" y="2.5" width="12" height="11" rx="1.5" />
          <path d="M10 2.5v11" />
        </>
      );
    case 'files':
      return (
        <>
          <path d="M2.5 4.5a1 1 0 0 1 1-1h2.8l1.4 1.5h4.8a1 1 0 0 1 1 1v6.5a1 1 0 0 1-1 1h-9a1 1 0 0 1-1-1z" />
        </>
      );
    case 'changes':
      return (
        <>
          <path d="M5.5 2.5v9" />
          <path d="M3 5l2.5-2.5L8 5" />
          <path d="M10.5 13.5v-9" />
          <path d="M8 11l2.5 2.5L13 11" />
        </>
      );
    case 'terminal':
      return (
        <>
          <rect x="2" y="2.5" width="12" height="11" rx="1.5" />
          <path d="M5 6l2 2-2 2" />
          <path d="M8.5 10.5H11" />
        </>
      );
    case 'context':
      return (
        <>
          <circle cx="8" cy="8" r="5.5" />
          <path d="M8 5v3.5" />
          <path d="M8 10.8h.01" />
        </>
      );
    case 'close':
      return (
        <>
          <path d="M4 4l8 8" />
          <path d="M12 4l-8 8" />
        </>
      );
    case 'refresh':
      return (
        <>
          <path d="M13 8a5 5 0 1 1-1.5-3.5" />
          <path d="M13 2.5V5h-2.5" />
        </>
      );
    case 'folder':
      return <path d="M2.5 4.5a1 1 0 0 1 1-1h2.8l1.4 1.5h4.8a1 1 0 0 1 1 1v6.5a1 1 0 0 1-1 1h-9a1 1 0 0 1-1-1z" />;
    case 'file':
      return (
        <>
          <path d="M4 2.5h5l3 3v8H4z" />
          <path d="M9 2.5v3h3" />
        </>
      );
    case 'chevron-right':
      return <path d="M6 3.5L10.5 8 6 12.5" />;
    case 'workspace':
      return (
        <>
          <path d="M2.5 4.5a1 1 0 0 1 1-1h2.8l1.4 1.5h4.8a1 1 0 0 1 1 1v6.5a1 1 0 0 1-1 1h-9a1 1 0 0 1-1-1z" />
        </>
      );
    case 'account':
      return (
        <>
          <circle cx="8" cy="5.5" r="2.5" />
          <path d="M3 13.5c.6-2.4 2.6-4 5-4s4.4 1.6 5 4" />
        </>
      );
    case 'model':
      return (
        <>
          <rect x="3" y="3" width="10" height="10" rx="1.5" />
          <path d="M6 6h4v4H6z" />
          <path d="M6 1.5V3M10 1.5V3M6 13v1.5M10 13v1.5M1.5 6H3M1.5 10H3M13 6h1.5M13 10h1.5" />
        </>
      );
    case 'branch':
      return (
        <>
          <circle cx="4" cy="3.5" r="1.5" />
          <circle cx="4" cy="12.5" r="1.5" />
          <circle cx="12" cy="5.5" r="1.5" />
          <path d="M4 5v6" />
          <path d="M12 7v1a3 3 0 0 1-3 3H4" />
        </>
      );
    case 'select':
      return <path d="M3.5 4l4.5 4.5L12.5 4" />;
    default:
      return null;
  }
}

export function RightPanelIcon({ name, size = 16, ...props }: RightPanelIconProps) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 16 16"
      width={size}
      height={size}
      fill="none"
      stroke="currentColor"
      strokeWidth="1.3"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
      {...props}
    >
      <IconPaths name={name} />
    </svg>
  );
}

export default RightPanelIcon;
