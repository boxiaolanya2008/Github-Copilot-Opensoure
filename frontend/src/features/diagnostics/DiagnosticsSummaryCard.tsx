import type { ReactNode } from 'react';
import { cx } from '@/lib/utils';

export interface DiagnosticsSummaryCardProps {
  title: ReactNode;
  children: ReactNode;
  className?: string;
  description?: ReactNode;
}

export function DiagnosticsSummaryCard({ title, children, className, description }: DiagnosticsSummaryCardProps) {
  return (
    <section className={cx('diag-summary-card', className)}>
      <h3 className="diag-summary-card-title">{title}</h3>
      {description !== undefined && <p className="diag-summary-card-description">{description}</p>}
      <dl className="diag-summary-card-list">{children}</dl>
    </section>
  );
}

export interface DiagnosticsSummaryRowProps {
  label: ReactNode;
  value: ReactNode;
  mono?: boolean;
}

export function DiagnosticsSummaryRow({ label, value, mono = false }: DiagnosticsSummaryRowProps) {
  return (
    <div className="diag-summary-row">
      <dt className="diag-summary-row-label">{label}</dt>
      <dd className={cx('diag-summary-row-value', mono && 'diag-mono')}>{value}</dd>
    </div>
  );
}
