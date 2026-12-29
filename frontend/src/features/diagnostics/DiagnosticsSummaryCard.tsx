import type { ReactNode } from 'react';

export interface DiagnosticsSummaryCardProps {
  children: ReactNode;
  title: ReactNode;
}

export function DiagnosticsSummaryCard({ children, title }: DiagnosticsSummaryCardProps) {
  return (
    <section className="rounded-medium border border-muted bg-muted/30 p-4">
      <h3 className="mb-3 font-semibold text-body-ui text-default">{title}</h3>
      <dl className="grid gap-2">{children}</dl>
    </section>
  );
}

export default DiagnosticsSummaryCard;
