import type { ReactNode } from 'react';
import { AuthWaveBackdrop } from './AuthWaveBackdrop';
import { OctocatMark } from './authBrandIcons';

export interface AuthBrandShellProps {
  children: ReactNode;
  footer?: ReactNode;
  className?: string;
  testId?: string;
  title?: ReactNode;
  subtitle?: ReactNode;
}

export function AuthBrandShell({
  children,
  footer,
  className,
  testId = 'auth-shell',
  title = 'Sign in to GitHub',
  subtitle,
}: AuthBrandShellProps) {
  return (
    <div
      data-testid={testId}
      className={`relative flex min-h-screen w-full items-center justify-center overflow-hidden bg-default px-4 py-10 text-default ${className ?? ''}`}
    >
      <AuthWaveBackdrop />
      <main className="relative z-10 flex w-full max-w-[440px] flex-col gap-6 rounded-large border border-muted surface-overlay p-6 shadow-floating-medium md:p-8">
        <header className="flex flex-col items-center gap-3 text-center">
          <OctocatMark size={32} className="text-default" />
          <div className="flex flex-col gap-1">
            <h1 className="text-title-medium leading-[32px] font-semibold tracking-[-0.5px] text-default">{title}</h1>
            {subtitle ? <p className="text-body-small text-muted">{subtitle}</p> : null}
          </div>
        </header>
        <div className="flex flex-col gap-5">{children}</div>
        {footer ? <footer className="border-t border-muted pt-4 text-body-small text-muted">{footer}</footer> : null}
      </main>
    </div>
  );
}

export default AuthBrandShell;
