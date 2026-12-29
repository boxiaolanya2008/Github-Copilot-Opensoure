import { useState } from 'react';
import {
  autonomyLabel,
  type CloudProject,
  type CloudProjectGoalsPatch,
  type CloudProjectPatch,
  type CloudProjectTabId,
} from '@shared/domain/cloudProjects';
import { CloudProjectGoalsSection } from './CloudProjectGoalsSection';
import { CloudProjectPreviewNotice, CloudProjectRecoveryBanner } from './CloudProjectPreviewNotice';
import { CloudProjectSettingsSection } from './CloudProjectSettingsSection';

const ICON_GLYPHS: Record<string, string> = {
  cloud: '☁',
  rocket: '▲',
  bug: '●',
  shield: '⛨',
  sparkles: '✦',
  terminal: '⌘',
};

const TABS: ReadonlyArray<{ id: CloudProjectTabId; label: string }> = [
  { id: 'overview', label: 'Overview' },
  { id: 'automations', label: 'Automations' },
  { id: 'sessions', label: 'Sessions' },
];

export interface CloudProjectDetailProps {
  project: CloudProject;
  busy: boolean;
  onUpdate: (patch: CloudProjectPatch) => Promise<CloudProject | null>;
  onDelete: () => Promise<boolean>;
}

export function CloudProjectDetail({ project, busy, onUpdate, onDelete }: CloudProjectDetailProps) {
  const [activeTab, setActiveTab] = useState<CloudProjectTabId>('overview');
  const { settings, goals } = project;
  const glyph = ICON_GLYPHS[settings.appearance.icon] ?? '☁';
  const previews = settings.previews;

  const saveGoals = (patch: CloudProjectGoalsPatch) => onUpdate({ goals: patch });

  return (
    <article className="cloud-projects-detail" aria-label={`${settings.name} details`}>
      <header className="cloud-projects-detail-header">
        <span className={`cloud-projects-detail-icon is-${settings.appearance.color}`} aria-hidden="true">
          {glyph}
        </span>
        <div className="cloud-projects-detail-heading">
          <h2 className="cloud-projects-detail-title">{settings.name}</h2>
          {settings.description ? <p className="cloud-projects-detail-description">{settings.description}</p> : null}
          <div className="cloud-projects-detail-badges">
            <span className="ui-badge ui-badge--accent" title="Repository">
              {project.repo}
            </span>
            <span className="ui-badge" title="Agent">
              agent: {project.agent}
            </span>
            <span className="ui-badge">{autonomyLabel(settings.autonomy)}</span>
            <span className="ui-badge">{settings.workerLimit} session{settings.workerLimit === 1 ? '' : 's'} max</span>
            <span className="ui-badge" title="Goal label">
              #{settings.goalLabel}
            </span>
          </div>
        </div>
      </header>

      <div className="ui-tabs cloud-projects-tabs" role="tablist" aria-label="Project views">
        {TABS.map((tab) => (
          <button
            key={tab.id}
            type="button"
            role="tab"
            id={`cloud-project-tab-${tab.id}`}
            aria-selected={activeTab === tab.id}
            aria-controls={`cloud-project-panel-${tab.id}`}
            className={`ui-tab${activeTab === tab.id ? ' is-active' : ''}`}
            onClick={() => setActiveTab(tab.id)}
          >
            {tab.label}
          </button>
        ))}
      </div>

      <div
        className="cloud-projects-tab-panel"
        role="tabpanel"
        id={`cloud-project-panel-${activeTab}`}
        aria-labelledby={`cloud-project-tab-${activeTab}`}
      >
        <CloudProjectRecoveryBanner notice={previews.recoveryNotice} />

        {activeTab === 'overview' ? (
          <>
            <CloudProjectPreviewNotice project={project} scope="overview" />
            <CloudProjectPreviewNotice project={project} scope="goal" />
            <CloudProjectGoalsSection key={`${project.id}:goals`} project={project} busy={busy} onSave={saveGoals} />
          </>
        ) : null}

        {activeTab === 'automations' ? (
          <>
            <CloudProjectPreviewNotice project={project} scope="automations" />
            {previews.automations === 'live' ? (
              <div className="ui-card cloud-projects-tab-card">
                <span className="cloud-projects-section-caption">Automations</span>
                <p className="cloud-projects-tab-card-text">
                  Ask this project to put recurring work on a schedule, like a morning digest or a weekly report.
                </p>
                <div className="cloud-projects-detail-badges">
                  <span className="ui-badge">{settings.output.pullRequests ? 'Open pull requests' : 'Pull requests off'}</span>
                  <span className="ui-badge">{settings.output.issues ? 'Track issues' : 'Issues off'}</span>
                  <span className="ui-badge">{settings.output.reports ? 'Write reports' : 'No reports'}</span>
                </div>
              </div>
            ) : null}
          </>
        ) : null}

        {activeTab === 'sessions' ? (
          <>
            <CloudProjectPreviewNotice project={project} scope="sessions" />
            {previews.sessions === 'live' ? (
              <div className="ui-card cloud-projects-tab-card">
                <span className="cloud-projects-section-caption">Sessions</span>
                <p className="cloud-projects-tab-card-text">
                  Your project will track its work here: what's working, what's waiting on you, and what's done.
                </p>
                <div className="cloud-projects-detail-badges">
                  <span className="ui-badge">Goal: {goals.text.trim() ? `${goals.text.trim().slice(0, 60)}${goals.text.trim().length > 60 ? '…' : ''}` : 'Not set'}</span>
                  <span className="ui-badge">{goals.metrics.length} goal metric{goals.metrics.length === 1 ? '' : 's'}</span>
                  <span className="ui-badge">{settings.repositories.length} repositor{settings.repositories.length === 1 ? 'y' : 'ies'}</span>
                </div>
              </div>
            ) : null}
          </>
        ) : null}
      </div>

      <CloudProjectSettingsSection
        key={`${project.id}:settings`}
        project={project}
        busy={busy}
        onSave={onUpdate}
        onDelete={async () => {
          await onDelete();
        }}
      />
    </article>
  );
}
