import type { ReactNode } from 'react';
import { AuthWaveBackdrop } from './AuthWaveBackdrop';
import { OctocatMark } from './authBrandIcons';

export interface AuthBrandShellProps {
  children: ReactNode;
  footer?: ReactNode;
  className?: string;
  testId?: string;
  pageTestId?: string;
  title?: ReactNode;
  subtitle?: ReactNode;
}

export function AuthBrandShell({
  children,
  footer,
  className,
  testId = 'auth-shell',
  pageTestId,
  title = 'Sign in to GitHub',
  subtitle,
}: AuthBrandShellProps) {
  return (
    <div
      data-testid={pageTestId}
      className={`relative isolate flex min-h-full w-full items-center justify-center overflow-y-auto overflow-x-hidden bg-default px-4 py-8 text-default ${className ?? ''}`}
    >
      <AuthWaveBackdrop />
      <main
        data-testid={testId}
        className="relative z-10 w-full max-w-[440px] rounded-large border border-muted surface-overlay p-6 shadow-floating-medium sm:p-8"
      >
        <header className="flex flex-col gap-3">
          <div className="flex items-center gap-2 text-default">
            <OctocatMark size={32} className="shrink-0" />
            <h1 className="font-[family-name:var(--font-sans-display)] text-title-medium leading-[32px] font-medium tracking-[-0.5px] text-default">
              {title}
            </h1>
          </div>
          {subtitle ? (
            <p className="font-[family-name:var(--font-sans-display)] text-title-medium leading-[32px] font-medium tracking-[-0.5px] text-muted">
              {subtitle}
            </p>
          ) : null}
        </header>
        <div className="mt-6 flex flex-col gap-5">{children}</div>
        {footer ? <footer className="mt-6 border-t border-muted pt-4 text-body-small text-muted">{footer}</footer> : null}
      </main>
    </div>
  );
}

export default AuthBrandShell;
