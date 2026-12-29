import type { SVGProps } from 'react';

export type BrowserIconProps = SVGProps<SVGSVGElement> & { size?: number };

function iconProps({ size = 16, ...props }: BrowserIconProps) {
  return {
    width: size,
    height: size,
    viewBox: '0 0 16 16',
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: 1.5,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
    'aria-hidden': true,
    ...props,
  };
}

export function BackIcon(props: BrowserIconProps) {
  return (
    <svg {...iconProps(props)}>
      <path d="M10 3.5 5.5 8l4.5 4.5" />
    </svg>
  );
}

export function ForwardIcon(props: BrowserIconProps) {
  return (
    <svg {...iconProps(props)}>
      <path d="M6 3.5 10.5 8 6 12.5" />
    </svg>
  );
}

export function ReloadIcon(props: BrowserIconProps) {
  return (
    <svg {...iconProps(props)}>
      <path d="M13 8a5 5 0 1 1-1.5-3.5M13 2.5v2.75h-2.75" />
    </svg>
  );
}

export function CloseIcon(props: BrowserIconProps) {
  return (
    <svg {...iconProps(props)}>
      <path d="m4 4 8 8M12 4l-8 8" />
    </svg>
  );
}

export function PlusIcon(props: BrowserIconProps) {
  return (
    <svg {...iconProps(props)}>
      <path d="M8 3.5v9M3.5 8h9" />
    </svg>
  );
}

export function ShareAgentIcon(props: BrowserIconProps) {
  return (
    <svg {...iconProps(props)}>
      <circle cx="6.5" cy="5.5" r="2.5" />
      <path d="M2 13.5c.6-2.2 2.3-3.5 4.5-3.5s3.9 1.3 4.5 3.5M12 4v4M10 6h4" />
    </svg>
  );
}

export function CheckIcon(props: BrowserIconProps) {
  return (
    <svg {...iconProps(props)}>
      <path d="m3 8.5 3 3 7-7" />
    </svg>
  );
}

export function SunIcon(props: BrowserIconProps) {
  return (
    <svg {...iconProps(props)}>
      <circle cx="8" cy="8" r="2.5" />
      <path d="M8 2v1.5M8 12.5V14M2 8h1.5M12.5 8H14M3.8 3.8l1 1M11.2 11.2l1 1M12.2 3.8l-1 1M4.8 11.2l-1 1" />
    </svg>
  );
}

export function MoonIcon(props: BrowserIconProps) {
  return (
    <svg {...iconProps(props)}>
      <path d="M13 9.5A5.5 5.5 0 0 1 6.5 3a5.5 5.5 0 1 0 6.5 6.5Z" />
    </svg>
  );
}

export function GlobeIcon(props: BrowserIconProps) {
  return (
    <svg {...iconProps(props)}>
      <circle cx="8" cy="8" r="5.5" />
      <path d="M2.5 8h11M8 2.5c1.5 1.5 2.2 3.4 2.2 5.5S9.5 12 8 13.5C6.5 12 5.8 10.1 5.8 8S6.5 4 8 2.5Z" />
    </svg>
  );
}

export function OptionsIcon(props: BrowserIconProps) {
  return (
    <svg {...iconProps(props)}>
      <circle cx="3.5" cy="8" r="1" fill="currentColor" stroke="none" />
      <circle cx="8" cy="8" r="1" fill="currentColor" stroke="none" />
      <circle cx="12.5" cy="8" r="1" fill="currentColor" stroke="none" />
    </svg>
  );
}

export function SearchIcon(props: BrowserIconProps) {
  return (
    <svg {...iconProps(props)}>
      <circle cx="7" cy="7" r="4.5" />
      <path d="M10.5 10.5 14 14" />
    </svg>
  );
}

export function BrowserDefaultIcon(props: BrowserIconProps) {
  return (
    <svg {...iconProps(props)}>
      <rect x="1.5" y="2.5" width="13" height="11" rx="1.5" />
      <path d="M1.5 5.5h13M4 4h.01M6 4h.01" />
    </svg>
  );
}
