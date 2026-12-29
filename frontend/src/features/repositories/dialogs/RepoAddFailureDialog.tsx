import { Button } from '../ui';

export type RepoAddFailureReason =
  | 'no_eligible_account_has_access'
  | 'repository_not_found'
  | 'credentials_rejected'
  | 'transport'
  | 'local_environment'
  | 'personal_repository_creation_restricted'
  | 'repository_name_taken'
  | 'unknown';

const REASONS: Record<RepoAddFailureReason, { title: string; description: string }> = {
  no_eligible_account_has_access: {
    title: 'Repository access required',
    description: 'None of your signed-in accounts can access this repository. Add another account that has access, then try again.',
  },
  repository_not_found: {
    title: 'Repository not found',
    description: 'Check that the repository URL is correct and that the repository still exists.',
  },
  credentials_rejected: {
    title: 'GitHub authorization failed',
    description: 'Update the authorization for a signed-in account in Settings > Accounts, then try again.',
  },
  transport: {
    title: "Couldn't reach the repository",
    description: 'Check your network connection and try again.',
  },
  local_environment: {
    title: "Couldn't clone the repository",
    description:
      'Check that Git is installed and available on PATH, and that the destination folder is writable and has enough disk space.',
  },
  personal_repository_creation_restricted: {
    title: "Couldn't create this repository",
    description:
      "Your enterprise doesn't allow repositories in your personal account. Choose an organization as the owner instead.",
  },
  repository_name_taken: {
    title: "Couldn't create this repository",
    description: 'The owner you chose already has a repository with this name. Choose a different name, then try again.',
  },
  unknown: {
    title: "Couldn't add this repository",
    description: 'Review the details below and try again.',
  },
};

export interface RepoAddFailureDialogProps {
  open: boolean;
  reason: RepoAddFailureReason;
  repository?: string;
  details?: string;
  onOpenChange: (open: boolean) => void;
  onAddAccount?: () => void;
  onOpenAccounts?: () => void;
  onOpenHealthcheck?: () => void;
}

export function RepoAddFailureDialog({
  open,
  reason,
  repository,
  details,
  onOpenChange,
  onAddAccount,
  onOpenAccounts,
  onOpenHealthcheck,
}: RepoAddFailureDialogProps) {
  if (!open) return null;
  const info = REASONS[reason] ?? REASONS.unknown;
  const description = repository ? `Couldn't add ${repository}. ${info.description}` : info.description;
  const action =
    reason === 'no_eligible_account_has_access'
      ? { label: 'Add account', onClick: onAddAccount }
      : reason === 'credentials_rejected'
        ? { label: 'Open accounts', onClick: onOpenAccounts }
        : reason === 'local_environment'
          ? { label: 'Open health check', onClick: onOpenHealthcheck }
          : null;

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/40 p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="repo-add-failure-title"
        className="pointer-events-auto mx-auto flex min-h-0 w-[min(400px,100%)] max-w-full shrink flex-col rounded-large border border-default bg-default p-5 shadow-xl"
      >
        <h2 id="repo-add-failure-title" className="shrink-0 text-body-medium font-semibold text-default">
          {info.title}
        </h2>
        <div className="min-h-0 overflow-y-auto text-body-ui text-default focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-default" tabIndex={details ? 0 : undefined}>
          <p className="break-words">{description}</p>
          {details ? (
            <span className="mt-2 block text-body-small text-muted" data-selectable="true">
              {details}
            </span>
          ) : null}
        </div>
        <div className="mt-4 flex shrink-0 items-center justify-end gap-2">
          <Button onClick={() => onOpenChange(false)}>Dismiss</Button>
          {action?.onClick ? (
            <Button
              variant="primary"
              onClick={() => {
                action.onClick?.();
              }}
            >
              {action.label}
            </Button>
          ) : null}
        </div>
      </div>
    </div>
  );
}
