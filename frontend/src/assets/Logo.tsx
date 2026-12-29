import type { CSSProperties } from 'react';
import { BRAND } from './branding';

export interface CopilotMarkProps {
  size?: number;
  className?: string;
  title?: string;
  style?: CSSProperties;
}

export function CopilotMark({ size = 24, className, title = 'GitHub Copilot', style }: CopilotMarkProps) {
  const labelled = title.length > 0;
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      className={className ? `copilot-mark ${className}` : 'copilot-mark'}
      style={style}
      role={labelled ? 'img' : undefined}
      aria-label={labelled ? title : undefined}
      aria-hidden={labelled ? undefined : true}
      focusable="false"
    >
      {labelled ? <title>{title}</title> : null}
      <path
        fill="currentColor"
        d="M12 2.2c-5 0-9 3.7-9 8.4v4.6c0 2.1 1.5 3.8 3.6 3.8h1.1l1.5 3.2h5.6l1.5-3.2h1.1c2.1 0 3.6-1.7 3.6-3.8v-4.6c0-4.7-4-8.4-9-8.4Z"
      />
      <rect x="6.2" y="9.2" width="4.6" height="3.4" rx="1.7" fill="var(--surface-default, #ffffff)" />
      <rect x="13.2" y="9.2" width="4.6" height="3.4" rx="1.7" fill="var(--surface-default, #ffffff)" />
      <path
        d="M9.6 17.2c.8.6 1.6.9 2.4.9s1.6-.3 2.4-.9"
        fill="none"
        stroke="var(--surface-default, #ffffff)"
        strokeWidth="1.2"
        strokeLinecap="round"
      />
    </svg>
  );
}

export interface CopilotLogoProps extends CopilotMarkProps {
  showWordmark?: boolean;
  subtitle?: string;
}

export function CopilotLogo({
  size = 24,
  className,
  title = BRAND.productName,
  style,
  showWordmark = true,
  subtitle,
}: CopilotLogoProps) {
  const mark = <CopilotMark size={size} title={title} />;
  if (!showWordmark) {
    return className ? <span className={`copilot-logo ${className}`} style={style}>{mark}</span> : mark;
  }
  return (
    <span className={className ? `copilot-logo ${className}` : 'copilot-logo'} style={style}>
      {mark}
      <span className="copilot-logo-text">
        <span className="copilot-logo-name">{BRAND.productName}</span>
        {subtitle ? <span className="copilot-logo-subtitle">{subtitle}</span> : null}
      </span>
    </span>
  );
}

export function CopilotWordmark({ subtitle }: { subtitle?: string }) {
  return (
    <span className="copilot-wordmark">
      <span className="copilot-wordmark-name">{BRAND.productName}</span>
      {subtitle ? <span className="copilot-wordmark-subtitle">{subtitle}</span> : null}
    </span>
  );
}
