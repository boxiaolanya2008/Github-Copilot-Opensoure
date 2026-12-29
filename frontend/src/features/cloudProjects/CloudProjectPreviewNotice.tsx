import {
  metricKindLabel,
  recoveryNoticeCopy,
  type CloudProject,
  type CloudProjectRecoveryNotice,
} from '@shared/domain/cloudProjects';

export type CloudProjectPreviewScope = 'overview' | 'goal' | 'automations' | 'sessions';

const SCOPE_COPY: Record<CloudProjectPreviewScope, { empty: string; error: string; loading: string }> = {
  overview: {
    empty: 'Nothing is running in this project yet. Start a session to see its work here.',
    error: "Couldn't load this project's overview. It will retry automatically.",
    loading: 'Loading the project overview…',
  },
  goal: {
    empty: 'This project has no goal yet. Add one so its agent knows what to work toward.',
    error: "Couldn't load the project goal. Try again in a moment.",
    loading: 'Loading the project goal…',
  },
  automations: {
    empty: "Ask this project to put recurring work on a schedule, like a morning digest or a weekly report.",
    error: "Couldn't load this project's automations. Try again in a moment.",
    loading: 'Loading automations…',
  },
  sessions: {
    empty: "Your project will track its work here: what's working, what's waiting on you, and what's done.",
    error: "Couldn't load this project's sessions. Try again in a moment.",
    loading: 'Loading sessions…',
  },
};

export function CloudProjectRecoveryBanner({ notice }: { notice: CloudProjectRecoveryNotice }) {
  if (notice === 'live') return null;
  const copy = recoveryNoticeCopy(notice);
  const toneClass = copy.tone === 'danger' ? 'ui-banner--danger' : copy.tone === 'warning' ? 'ui-banner--warning' : 'ui-banner--info';
  return (
    <div className={`ui-banner ${toneClass} cloud-projects-recovery-banner`} role={copy.tone === 'danger' ? 'alert' : 'status'}>
      <span className="cloud-projects-recovery-title">{copy.label}</span>
      <span>{copy.description}</span>
    </div>
  );
}

export interface CloudProjectPreviewNoticeProps {
  project: CloudProject;
  scope: CloudProjectPreviewScope;
}

export function CloudProjectPreviewNotice({ project, scope }: CloudProjectPreviewNoticeProps) {
  const { previews } = project.settings;
  const copy = SCOPE_COPY[scope];
  const state = scope === 'overview' ? previews.overview : previews[scope];

  if (state === 'loading') {
    return (
      <div className="cloud-projects-preview-block" aria-busy="true">
        <div className="ui-skeleton cloud-projects-skeleton-line" />
        <div className="ui-skeleton cloud-projects-skeleton-line cloud-projects-skeleton-line--short" />
        <span className="cloud-projects-preview-caption">{copy.loading}</span>
      </div>
    );
  }

  if (state === 'empty') {
    return (
      <div className="ui-empty cloud-projects-preview-block">
        <span>{copy.empty}</span>
      </div>
    );
  }

  if (state === 'error') {
    return (
      <div className="ui-error cloud-projects-preview-block" role="alert">
        <span>{copy.error}</span>
      </div>
    );
  }

  if (state === 'waiting') {
    return (
      <div className="ui-banner ui-banner--info cloud-projects-preview-block" role="status">
        Waiting to start — the cloud instance hasn't started yet. This view fills in once a session is running.
      </div>
    );
  }

  if (state === 'goal') {
    return (
      <div className="ui-card cloud-projects-goal-summary" data-testid="cloud-project-goal-summary">
        <span className="cloud-projects-section-caption">Goal summary</span>
        <p className="cloud-projects-goal-summary-text">{project.goals.text || 'No goal set yet.'}</p>
        <div className="cloud-projects-goal-summary-metrics">
          {project.goals.metrics.length === 0 ? (
            <span className="ui-field-hint">No goal metrics tracked yet.</span>
          ) : (
            project.goals.metrics.map((metric) => (
              <span className="ui-badge" key={metric.id}>
                {metric.name}: {metric.target}
                {metric.unit === '%' ? '%' : ''} · {metricKindLabel(metric.metric)}
              </span>
            ))
          )}
        </div>
      </div>
    );
  }

  return null;
}
