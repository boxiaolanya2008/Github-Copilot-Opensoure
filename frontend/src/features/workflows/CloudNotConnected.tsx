import { Link } from 'react-router-dom';
import { CLOUD_NOT_CONNECTED_MESSAGE } from '@shared/domain/workflows';

interface CloudNotConnectedProps {
  title: string;
}

export function CloudNotConnected({ title }: CloudNotConnectedProps) {
  return (
    <div className="flex h-full flex-col items-center justify-center gap-3 p-6 text-center">
      <span className="rounded-full border border-muted px-2 py-0.5 text-body-small text-muted">Not connected</span>
      <span className="text-body-large font-semibold text-default">{title}</span>
      <span className="max-w-md text-body-small text-muted">{CLOUD_NOT_CONNECTED_MESSAGE}</span>
      <Link to="/workflows" className="rounded-medium border border-default px-3 py-1.5 text-body-ui text-default hover:bg-muted">
        Back to Automations
      </Link>
    </div>
  );
}
