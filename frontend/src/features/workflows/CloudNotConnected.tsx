import { CloudConnectionGate } from '@/features/cloud';

interface CloudNotConnectedProps {
  title: string;
  description?: string;
}

const DEFAULT_DESCRIPTION =
  'Check your connection and account access, then try again.';

export function CloudNotConnected({ title, description }: CloudNotConnectedProps) {
  return (
    <CloudConnectionGate title={title}>
      <div
        data-testid="cloud-not-connected"
        className="flex h-full min-h-0 flex-col items-center justify-center gap-3 p-6 text-center"
      >
        <span className="rounded-full border border-muted px-2 py-0.5 text-body-small text-muted">Cloud</span>
        <span className="text-body-large font-semibold text-default">{title}</span>
        <span className="max-w-md text-body-small text-muted">{description ?? DEFAULT_DESCRIPTION}</span>
      </div>
    </CloudConnectionGate>
  );
}
