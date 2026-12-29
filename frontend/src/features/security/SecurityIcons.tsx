import type { ReactNode } from 'react';
import type { SecurityAlert, SecurityAlertSource } from './types';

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

export function ShieldAlertIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M8 1.75l5 2v3.6c0 3.1-2 5.5-5 6.9-3-1.4-5-3.8-5-6.9v-3.6z" />
      <path d="M8 5v3.2M8 10.6v.2" />
    </Svg>
  );
}

export function PackageIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M8 1.8l5.2 2.7v7L8 14.2 2.8 11.5v-7z" />
      <path d="M2.8 4.5L8 7.2l5.2-2.7M8 7.2v7" />
    </Svg>
  );
}

export function KeyIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <circle cx="5.2" cy="8" r="2.7" />
      <path d="M7.9 8H14M11.8 8v2.2M13.2 8v1.6" />
    </Svg>
  );
}

export function CodeIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M5.5 4.5L2 8l3.5 3.5M10.5 4.5L14 8l-3.5 3.5M9.2 3.2L6.8 12.8" />
    </Svg>
  );
}

export function CheckCircleIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <circle cx="8" cy="8" r="6" />
      <path d="M5.4 8.2l1.8 1.8 3.5-3.9" />
    </Svg>
  );
}

export function ChevronDownIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M4 6.2l4 4 4-4" />
    </Svg>
  );
}

export function PlusIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M8 3.2v9.6M3.2 8h9.6" />
    </Svg>
  );
}

export function CloseIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M4 4l8 8M12 4l-8 8" />
    </Svg>
  );
}

export function RefreshIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M13 8a5 5 0 1 1-1.5-3.6M13 2.6v2.9h-2.9" />
    </Svg>
  );
}

export function AlertSourceIcon({ source, state, className, size }: IconProps & { source: SecurityAlertSource; state?: string }) {
  if (source === 'dependabot') return <PackageIcon className={className} size={size} />;
  if (source === 'secret-scanning') return <KeyIcon className={className} size={size} />;
  if (state && state !== 'open') return <CheckCircleIcon className={className} size={size} />;
  return <CodeIcon className={className} size={size} />;
}

export function alertSourceIcon(alert: SecurityAlert) {
  return <AlertSourceIcon source={alert.source} state={alert.state} size={16} />;
}
