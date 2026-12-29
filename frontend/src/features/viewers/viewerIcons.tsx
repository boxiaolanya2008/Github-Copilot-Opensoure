import type { SVGProps } from 'react';

type IconProps = SVGProps<SVGSVGElement> & { size?: number };

function baseProps({ size = 14, ...rest }: IconProps): SVGProps<SVGSVGElement> {
  return {
    width: size,
    height: size,
    viewBox: '0 0 16 16',
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: 1.4,
    strokeLinecap: 'round',
    strokeLinejoin: 'round',
    'aria-hidden': true,
    focusable: false,
    ...rest,
  };
}

export function ChevronIcon({ expanded, ...props }: IconProps & { expanded?: boolean }) {
  return (
    <svg {...baseProps(props)} style={{ transform: expanded ? 'rotate(90deg)' : undefined, ...props.style }}>
      <path d="M6 3.5 10.5 8 6 12.5" />
    </svg>
  );
}

export function FolderIcon({ open, ...props }: IconProps & { open?: boolean }) {
  if (open) {
    return (
      <svg {...baseProps(props)}>
        <path d="M1.8 4.2a1 1 0 0 1 1-1h3l1.4 1.6h5.4a.8.8 0 0 1 .8.8v.9H3.6a1 1 0 0 0-.96.72L1.8 11.5V4.2Z" />
        <path d="M2.64 12.2 3.6 7.5h10.7l-1.02 4.7a.9.9 0 0 1-.88.7H3.5a.9.9 0 0 1-.86-.7Z" />
      </svg>
    );
  }
  return (
    <svg {...baseProps(props)}>
      <path d="M1.8 4.2a1 1 0 0 1 1-1h3l1.4 1.6h6a.8.8 0 0 1 .8.8v6.2a1 1 0 0 1-1 1H2.8a1 1 0 0 1-1-1V4.2Z" />
    </svg>
  );
}

export function FileIcon(props: IconProps) {
  return (
    <svg {...baseProps(props)}>
      <path d="M4 1.8h5.2L12.2 4.8V14a.8.8 0 0 1-.8.8H4a.8.8 0 0 1-.8-.8V2.6a.8.8 0 0 1 .8-.8Z" />
      <path d="M9 1.9v3.2h3.1" />
    </svg>
  );
}

export function CopyIcon(props: IconProps) {
  return (
    <svg {...baseProps(props)}>
      <rect x="5.5" y="5.5" width="8" height="8.5" rx="1" />
      <path d="M10.5 3.5v-.7a.8.8 0 0 0-.8-.8H3.3a.8.8 0 0 0-.8.8v7.4a.8.8 0 0 0 .8.8h.9" />
    </svg>
  );
}

export function CheckIcon(props: IconProps) {
  return (
    <svg {...baseProps(props)}>
      <path d="M3 8.4 6.4 11.8 13 4.8" />
    </svg>
  );
}

export function SaveIcon(props: IconProps) {
  return (
    <svg {...baseProps(props)}>
      <path d="M2.5 3.3a.8.8 0 0 1 .8-.8h7.4l2.8 2.8v7.4a.8.8 0 0 1-.8.8H3.3a.8.8 0 0 1-.8-.8V3.3Z" />
      <path d="M5 2.7v3.1h5V2.7M5 13.3V9.4h6v3.9" />
    </svg>
  );
}

export function SearchIcon(props: IconProps) {
  return (
    <svg {...baseProps(props)}>
      <circle cx="7" cy="7" r="4.2" />
      <path d="m10.3 10.3 3.2 3.2" />
    </svg>
  );
}

export function AlertIcon(props: IconProps) {
  return (
    <svg {...baseProps(props)}>
      <path d="M8 2 14.2 13H1.8L8 2Z" />
      <path d="M8 6.2v3.2M8 11.3v.1" />
    </svg>
  );
}

export function InfoIcon(props: IconProps) {
  return (
    <svg {...baseProps(props)}>
      <circle cx="8" cy="8" r="5.8" />
      <path d="M8 7.3v3.4M8 5.2v.1" />
    </svg>
  );
}
