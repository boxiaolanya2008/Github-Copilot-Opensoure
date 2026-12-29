import { useEffect, useId, useRef } from 'react';

export type PermissionDecision = 'allow' | 'allow-session' | 'allow-location' | 'deny';

export interface PermissionPromptLabels {
  title: string;
  subject: string;
  allow: string;
  alwaysSession: string;
  alwaysLocation: string;
  deny: string;
}

export function buildPermissionLabels(allow: string, verbPhrase: string, noun: string, subject: string): PermissionPromptLabels {
  return {
    title: `${allow} ${noun}?`,
    subject,
    allow,
    alwaysSession: `Always allow ${noun} for this session`,
    alwaysLocation: `Always allow ${noun} for this location`,
    deny: `Don\u2019t ${verbPhrase}`,
  };
}

export interface StartupPermissionPromptProps {
  labels: PermissionPromptLabels;
  summary?: string;
  details?: string;
  canOfferSessionApproval?: boolean;
  submitting?: boolean;
  onDecision: (decision: PermissionDecision) => void;
}

export function StartupPermissionPrompt({
  labels,
  summary,
  details,
  canOfferSessionApproval = true,
  submitting = false,
  onDecision,
}: StartupPermissionPromptProps) {
  const titleId = useId();
  const detailsId = useId();
  const detailsRef = useRef<HTMLDivElement>(null);
  const headingRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    headingRef.current?.focus();
  }, []);

  return (
    <div className="flex flex-col rounded-large surface-overlay text-default shadow-large" data-testid="permission-prompt" role="group" aria-labelledby={titleId}>
      <div className="flex flex-col p-3 pb-1">
        <div
          ref={headingRef}
          tabIndex={-1}
          id={titleId}
          className="text-body-ui leading-body-ui font-semibold text-default focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-default"
          data-testid="permission-prompt-title"
        >
          {labels.title}
        </div>
        {summary && (
          <p className="break-words text-body-small text-default" data-selectable="true" data-testid="permission-target-summary">
            {summary}
          </p>
        )}
      </div>
      {details && (
        <div
          ref={detailsRef}
          id={detailsId}
          role="region"
          aria-label="Permission details"
          className="min-h-0 shrink scroll-py-[16px] overflow-y-auto px-3 text-body-small text-muted focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-focus-default"
          data-testid="permission-prompt-details"
          data-selectable="true"
        >
          {details}
        </div>
      )}
      <div className="flex flex-col p-2" role="group" aria-describedby={details ? detailsId : undefined}>
        <div className="flex flex-col gap-1">
          <PermissionActionButton label={labels.allow} primary disabled={submitting} onClick={() => onDecision('allow')} />
          {canOfferSessionApproval && (
            <PermissionActionButton label={labels.alwaysSession} disabled={submitting} onClick={() => onDecision('allow-session')} />
          )}
          {canOfferSessionApproval && (
            <PermissionActionButton label={labels.alwaysLocation} disabled={submitting} onClick={() => onDecision('allow-location')} />
          )}
          <PermissionActionButton label={labels.deny} disabled={submitting} onClick={() => onDecision('deny')} />
        </div>
      </div>
    </div>
  );
}

function PermissionActionButton({
  label,
  primary = false,
  disabled,
  onClick,
}: {
  label: string;
  primary?: boolean;
  disabled?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      data-variant={primary ? 'primary' : 'default'}
      data-size="small"
      className={`inline-flex w-full items-center justify-between gap-2 rounded-medium border px-2.5 py-1.5 text-left text-body-ui transition-colors disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-focus-default ${
        primary
          ? 'border-button-primary-rest bg-button-primary-rest text-button-primary-rest hover:bg-button-primary-hover'
          : 'border-button-default-rest bg-button-default-rest text-button-default-rest hover:bg-button-default-hover'
      }`}
    >
      <span className="truncate">{label}</span>
    </button>
  );
}
