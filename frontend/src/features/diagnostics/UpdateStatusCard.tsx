import { Badge, Button } from '@/components/ui';
import type { UpdateCheckResult } from '@shared/domain/diagnostics';
import { formatDateTime } from '@/lib/utils';

export interface UpdateStatusCardProps {
  update: UpdateCheckResult;
}

export function UpdateStatusCard({ update }: UpdateStatusCardProps) {
  return (
    <section className="diag-update-card">
      <header className="diag-update-header">
        <div>
          <h3 className="diag-update-title">Application updates</h3>
          <p className="diag-muted">Checked {formatDateTime(update.checkedAt)}</p>
        </div>
        <Badge tone={update.available ? 'accent' : 'success'} dot>
          {update.available ? 'Update available' : 'Up to date'}
        </Badge>
      </header>

      <div className="diag-update-versions">
        <div className="diag-update-version">
          <span className="diag-update-version-label">Installed</span>
          <span className="diag-update-version-value">v{update.currentVersion}</span>
        </div>
        <div className="diag-update-version">
          <span className="diag-update-version-label">Latest</span>
          <span className="diag-update-version-value">v{update.latestVersion}</span>
        </div>
      </div>

      {update.available && (
        <div className="diag-update-cta">
          <Button
            variant="primary"
            size="sm"
            onClick={() => window.open(update.releaseUrl, '_blank', 'noopener,noreferrer')}
          >
            View release
          </Button>
        </div>
      )}

      {update.notes.length > 0 && (
        <div className="diag-update-notes">
          <h4 className="diag-update-notes-title">What&apos;s new</h4>
          <ul className="diag-update-notes-list">
            {update.notes.map((note) => (
              <li key={note}>{note}</li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
