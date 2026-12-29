import type { ReactNode } from 'react';
import type { HealthCheckStatus } from '@shared/domain/diagnostics';
import { ChevronDownIcon, ChevronRightIcon, WarningIcon, ErrorIcon } from './icons';
import { CopyValueButton, StatusIcon, cx, statusText, UiButton } from './ui';

export interface HealthRowAction {
  label: string;
  ariaLabel?: string;
  testId?: string;
  onAction: () => void;
}

export interface HealthRowDef {
  id?: string;
  label: string;
  value: string | number | boolean | null | undefined;
  mono?: boolean;
  status?: HealthCheckStatus;
  copyValue?: string;
  copyLabel?: string;
  detail?: string;
  detailCopyValue?: string;
  detailCopyLabel?: string;
  valueWarning?: string;
  actions?: HealthRowAction[];
}

export function formatRowValue(value: HealthRowDef['value']): string {
  if (value === null || value === undefined || value === '') return '—';
  if (typeof value === 'boolean') return value ? 'Yes' : 'No';
  return String(value);
}

export function HealthRow({ row }: { row: HealthRowDef }) {
  return (
    <div className="flex flex-col gap-0.5 border-b border-muted/30 py-1.5 last:border-b-0 sm:flex-row sm:items-start sm:gap-4">
      <dt className="shrink-0 text-body-small text-muted wrap-anywhere sm:w-40">{row.label}</dt>
      <dd className={cx('min-w-0 flex-1 text-default', row.mono ? 'text-caption' : 'text-body-small')}>
        <div className="flex flex-wrap items-center gap-1.5">
          {row.status ? (
            <>
              <span className="shrink-0">
                <StatusIcon status={row.status} />
              </span>
              <span className="sr-only">{`${statusText(row.status)}, `}</span>
            </>
          ) : null}
          <span className={cx('min-w-0', row.mono && 'font-mono break-all')}>{formatRowValue(row.value)}</span>
          {row.valueWarning ? (
            <span
              className="inline-flex shrink-0 items-center rounded-small text-attention"
              title={row.valueWarning}
              aria-label={row.valueWarning}
            >
              <WarningIcon size={14} className="size-3.5 text-attention" />
            </span>
          ) : null}
          {row.copyValue ? (
            <CopyValueButton
              value={row.copyValue}
              label={row.copyLabel ?? 'Copy'}
              failureDescription="Couldn't copy to clipboard."
            />
          ) : null}
          {row.actions?.map((action) => (
            <UiButton
              key={action.label}
              size="small"
              variant="default"
              onClick={action.onAction}
              aria-label={action.ariaLabel}
              data-testid={action.testId}
            >
              {action.label}
            </UiButton>
          ))}
        </div>
        {row.detail ? (
          <span className="mt-0.5 flex items-center gap-1.5">
            <span className="min-w-0 break-all font-mono text-caption text-muted">{row.detail}</span>
            {row.detailCopyValue ? (
              <CopyValueButton
                value={row.detailCopyValue}
                label={row.detailCopyLabel ?? 'Copy'}
                failureDescription="Couldn't copy to clipboard."
              />
            ) : null}
          </span>
        ) : null}
      </dd>
    </div>
  );
}

export function HealthRows({
  rows,
  className,
  ...rest
}: {
  rows: HealthRowDef[];
  className?: string;
} & Omit<React.HTMLAttributes<HTMLDListElement>, 'children' | 'className'>) {
  return (
    <dl className={cx('flex w-full flex-col', className)} {...rest}>
      {rows.map((row) => (
        <HealthRow key={row.id ?? row.label} row={row} />
      ))}
    </dl>
  );
}

export function HealthSection({
  sectionId,
  title,
  description,
  trailing,
  children,
  headerExtra,
  testId,
}: {
  sectionId: string;
  title: string;
  description?: string;
  trailing?: ReactNode;
  children: ReactNode;
  headerExtra?: ReactNode;
  testId?: string;
}) {
  return (
    <section data-section-id={sectionId} data-testid={testId}>
      <div className="flex items-center justify-between gap-4">
        <div className="min-w-0 flex-1">
          <h2 className="text-body-ui leading-body-ui font-semibold text-default">{title}</h2>
          {description ? <p className="mt-0.5 text-body-ui text-muted">{description}</p> : null}
          {headerExtra}
        </div>
        {trailing}
      </div>
      {children}
    </section>
  );
}

export function HealthStatusBadge({ ok }: { ok: boolean }) {
  return (
    <span
      className={cx(
        'inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-caption font-medium',
        ok ? 'border-success-muted text-success' : 'border-danger-muted text-danger',
      )}
    >
      {ok ? <StatusIcon status="ok" /> : <StatusIcon status="error" />}
      {ok ? 'Healthy' : 'Needs attention'}
    </span>
  );
}

export function HealthNote({ severity, children }: { severity: 'error' | 'warning'; children: ReactNode }) {
  const colorClass = severity === 'error' ? 'text-danger' : 'text-attention';
  const label = severity === 'error' ? 'Error' : 'Warning';
  return (
    <div className="mt-3 flex items-start gap-2 py-1.5 text-body-small">
      {severity === 'error' ? (
        <ErrorIcon size={16} className={cx('mt-0.5 size-4 shrink-0', colorClass)} />
      ) : (
        <WarningIcon size={16} className={cx('mt-0.5 size-4 shrink-0', colorClass)} />
      )}
      <span className="sr-only">{`${label}: `}</span>
      <div className="flex-1 text-default">{children}</div>
    </div>
  );
}

export function ScrollableText({
  text,
  className,
  ...rest
}: {
  text: string;
  className?: string;
} & React.TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return (
    <textarea
      readOnly
      value={text}
      rows={5}
      className={cx(
        'w-full resize-y rounded-medium bg-muted p-3 font-mono text-caption text-default outline-none',
        className,
      )}
      style={{ maxHeight: '50vh', minHeight: '10rem' }}
      {...rest}
    />
  );
}

export function CollapsibleTextBlock({
  id,
  label,
  text,
  open,
  onToggle,
}: {
  id: string;
  label: string;
  text: string;
  open: boolean;
  onToggle: () => void;
}) {
  return (
    <div className="mt-0">
      <button
        type="button"
        aria-expanded={open}
        aria-controls={id}
        className="flex w-full items-center gap-1.5 border-b border-muted/30 py-1.5 text-body-small text-muted transition-colors hover:text-default"
        onClick={onToggle}
      >
        {open ? <ChevronDownIcon size={14} /> : <ChevronRightIcon size={14} />}
        {label}
      </button>
      {open ? <ScrollableText id={id} aria-label={`${label} contents`} text={text} className="mt-2" /> : null}
    </div>
  );
}

export function HealthRowGroup({
  label,
  value,
  selectable,
}: {
  label: string;
  value: ReactNode;
  selectable?: boolean;
}) {
  return (
    <div className="grid min-w-0 grid-cols-[minmax(0,1fr)_auto] items-baseline gap-3">
      <dt className="text-body-small text-muted">{label}</dt>
      <dd className="min-w-0 text-right text-body-small tabular-nums text-default" data-selectable={selectable ? '' : undefined}>
        {value}
      </dd>
    </div>
  );
}

