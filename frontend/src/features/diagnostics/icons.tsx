interface IconProps {
  size?: number;
  className?: string;
}

function baseSvgProps({ size = 16, className }: IconProps) {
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
  };
}

export function CheckIcon(props: IconProps) {
  return (
    <svg {...baseSvgProps(props)}>
      <path d="M3 8.5 6.5 12 13 4.5" />
    </svg>
  );
}

export function WarningIcon(props: IconProps) {
  return (
    <svg {...baseSvgProps(props)}>
      <path d="M8 2 14.5 13.5h-13L8 2Z" />
      <path d="M8 6.5v3.2" />
      <circle cx="8" cy="11.4" r="0.6" fill="currentColor" stroke="none" />
    </svg>
  );
}

export function ErrorIcon(props: IconProps) {
  return (
    <svg {...baseSvgProps(props)}>
      <circle cx="8" cy="8" r="6" />
      <path d="M5.8 5.8 10.2 10.2M10.2 5.8 5.8 10.2" />
    </svg>
  );
}

export function SpinnerIcon({ size = 16, className }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" fill="none" className={className} aria-hidden>
      <circle cx="8" cy="8" r="5.5" stroke="currentColor" strokeOpacity="0.25" strokeWidth="2" />
      <path d="M8 2.5A5.5 5.5 0 0 1 13.5 8" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
        <animateTransform attributeName="transform" type="rotate" from="0 8 8" to="360 8 8" dur="0.8s" repeatCount="indefinite" />
      </path>
    </svg>
  );
}

export function CopyIcon(props: IconProps) {
  return (
    <svg {...baseSvgProps(props)}>
      <rect x="5.5" y="5.5" width="7.5" height="8" rx="1.2" />
      <path d="M10.5 5.5V3.8a1.3 1.3 0 0 0-1.3-1.3H3.8a1.3 1.3 0 0 0-1.3 1.3v5.4a1.3 1.3 0 0 0 1.3 1.3h1.7" />
    </svg>
  );
}

export function RefreshIcon(props: IconProps) {
  return (
    <svg {...baseSvgProps(props)}>
      <path d="M13 6.5A5.5 5.5 0 0 0 3.2 5" />
      <path d="M3 6.5A5.5 5.5 0 0 0 12.8 11" />
      <path d="M13 3v3.5h-3.5M3 13V9.5h3.5" />
    </svg>
  );
}

export function ChevronRightIcon(props: IconProps) {
  return (
    <svg {...baseSvgProps(props)}>
      <path d="m6 3.5 4.5 4.5L6 12.5" />
    </svg>
  );
}

export function ChevronDownIcon(props: IconProps) {
  return (
    <svg {...baseSvgProps(props)}>
      <path d="m3.5 6 4.5 4.5L12.5 6" />
    </svg>
  );
}

export function PlayIcon(props: IconProps) {
  return (
    <svg {...baseSvgProps(props)}>
      <path d="M5 3.2 12.5 8 5 12.8V3.2Z" fill="currentColor" stroke="none" />
    </svg>
  );
}

export function PauseIcon(props: IconProps) {
  return (
    <svg {...baseSvgProps(props)}>
      <rect x="4" y="3" width="2.6" height="10" rx="0.6" fill="currentColor" stroke="none" />
      <rect x="9.4" y="3" width="2.6" height="10" rx="0.6" fill="currentColor" stroke="none" />
    </svg>
  );
}

export function ReplayIcon(props: IconProps) {
  return (
    <svg {...baseSvgProps(props)}>
      <path d="M3 8a5 5 0 1 0 1.6-3.7" />
      <path d="M3 2.5V5.5h3" />
    </svg>
  );
}

export function CloseIcon(props: IconProps) {
  return (
    <svg {...baseSvgProps(props)}>
      <path d="M4 4l8 8M12 4l-8 8" />
    </svg>
  );
}

export function ArrowLeftIcon(props: IconProps) {
  return (
    <svg {...baseSvgProps(props)}>
      <path d="M13 8H3M7 4 3 8l4 4" />
    </svg>
  );
}

export function ArrowRightIcon(props: IconProps) {
  return (
    <svg {...baseSvgProps(props)}>
      <path d="M3 8h10M9 4l4 4-4 4" />
    </svg>
  );
}

export function ArrowDownIcon(props: IconProps) {
  return (
    <svg {...baseSvgProps(props)}>
      <path d="M8 3v10M4 9l4 4 4-4" />
    </svg>
  );
}

export function ExternalLinkIcon(props: IconProps) {
  return (
    <svg {...baseSvgProps(props)}>
      <path d="M6.5 3.5H3.5v9h9V9.5" />
      <path d="M9 3h4v4M13 3 7.5 8.5" />
    </svg>
  );
}

export function SparkleIcon(props: IconProps) {
  return (
    <svg {...baseSvgProps(props)}>
      <path d="M8 2.2 9.4 6.6 13.8 8 9.4 9.4 8 13.8 6.6 9.4 2.2 8l4.4-1.4L8 2.2Z" />
    </svg>
  );
}

export function TermIcon(props: IconProps) {
  return (
    <svg {...baseSvgProps(props)}>
      <rect x="2" y="3" width="12" height="10" rx="1.5" />
      <path d="m4.8 6.5 2 1.5-2 1.5M8.2 9.8h3" />
    </svg>
  );
}

export function ClockIcon(props: IconProps) {
  return (
    <svg {...baseSvgProps(props)}>
      <circle cx="8" cy="8" r="5.8" />
      <path d="M8 4.8V8l2.2 1.4" />
    </svg>
  );
}

export function PlusIcon(props: IconProps) {
  return (
    <svg {...baseSvgProps(props)}>
      <path d="M8 3v10M3 8h10" />
    </svg>
  );
}
