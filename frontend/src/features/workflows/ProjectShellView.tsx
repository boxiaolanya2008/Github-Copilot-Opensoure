import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import type { CloudProject, CloudWorkflow, CloudWorkflowRun } from '@shared/domain/workflows';
import { workflowRunStatusLabel } from '@shared/domain/workflows';
import { Button, StatusBadge, Tabs, buttonClassName, type StatusTone, type TabItem } from '@/components/ui';
import { CloudConnectionGate, CloudEmptyState, CloudError, CloudLoading } from '@/features/cloud';
import { timeAgo } from '@/lib/utils';
import { PATHS } from '@/router/paths';
import { loadProjects, loadWorkflows, useCloudStore } from '@/stores/cloudStore';

type ProjectTab = 'overview' | 'automations' | 'sessions';

const TAB_ITEMS: TabItem<ProjectTab>[] = [
  { id: 'overview', label: 'Overview' },
  { id: 'automations', label: 'Automations' },
  { id: 'sessions', label: 'Sessions' },
];

const TAB_TITLES: Record<ProjectTab, string> = {
  overview: 'Overview',
  automations: 'Automations',
  sessions: 'Sessions',
};

const OVERVIEW_EMPTY_DESCRIPTION =
  'Your project will track its work here: what’s working, what’s waiting on you, and what’s done.';
const AUTOMATIONS_EMPTY_DESCRIPTION =
  'Ask this project to put recurring work on a schedule, like a morning digest or a weekly report.';

const PROJECT_STATE_LABELS: Record<CloudProject['state'], string> = {
  active: 'Active',
  starting: 'Starting',
  pending_setup: 'Pending setup',
  stopped: 'Stopped',
};

function projectStateTone(state: CloudProject['state']): StatusTone {
  switch (state) {
    case 'active':
      return 'success';
    case 'starting':
    case 'pending_setup':
      return 'attention';
    case 'stopped':
      return 'neutral';
  }
}

function runStatusTone(status: CloudWorkflowRun['status']): StatusTone {
  switch (status) {
    case 'running':
    case 'pending':
    case 'queued':
      return 'accent';
    case 'succeeded':
    case 'completed_with_blocked_actions':
      return 'success';
    case 'failed':
      return 'danger';
    case 'blocked':
      return 'attention';
    default:
      return 'neutral';
  }
}

function triggerSummary(workflow: CloudWorkflow): string {
  if (workflow.triggers.length === 0) return 'Manual';
  const parts = workflow.triggers
    .map((trigger) => trigger.label || trigger.cron || trigger.event)
    .filter((value): value is string => Boolean(value));
  return parts.length > 0 ? parts.join(', ') : 'Manual';
}

function repositoryLabel(project: CloudProject): string {
  return project.repositories.map((repository) => repository.fullName).join(', ');
}

function branchLabel(project: CloudProject): string {
  const branch = project.repositories.find((repository) => repository.defaultBranch)?.defaultBranch;
  return branch ?? '';
}

function ProjectHeader({ project, loading, onRefresh }: { project: CloudProject; loading: boolean; onRefresh: () => void }) {
  const repo = repositoryLabel(project);
  const branch = branchLabel(project);
  return (
    <header data-testid="project-header" className="flex min-w-0 flex-col gap-3 border-b border-muted px-5 py-4">
      <div className="flex min-w-0 flex-wrap items-start justify-between gap-3">
        <div className="flex min-w-0 flex-col gap-1">
          <div className="flex min-w-0 flex-wrap items-center gap-2">
            <h1 className="min-w-0 truncate text-title-large font-semibold text-default">{project.name}</h1>
            <StatusBadge tone={projectStateTone(project.state)} data-testid="project-state">
              {PROJECT_STATE_LABELS[project.state] ?? project.state}
            </StatusBadge>
          </div>
          {project.description ? (
            <span className="min-w-0 text-body-small text-muted">{project.description}</span>
          ) : null}
          <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1 text-body-small text-muted">
            {project.origin === 'shared' && project.createdBy?.login ? (
              <span data-selectable="true" className="truncate">
                Shared by @{project.createdBy.login}
              </span>
            ) : null}
            {repo ? (
              <span data-testid="project-repository" className="min-w-0 truncate" title={repo}>
                {repo}
              </span>
            ) : (
              <span className="text-muted">No repository connected</span>
            )}
            {branch ? (
              <span data-testid="project-branch" className="rounded-full border border-muted px-2 py-0.5 text-body-small text-muted">
                {branch}
              </span>
            ) : null}
            {project.updatedAt ? <span title={project.updatedAt}>Updated {timeAgo(project.updatedAt)}</span> : null}
          </div>
        </div>
        <div className="flex shrink-0 flex-wrap items-center gap-2">
          <Button variant="default" size="small" onClick={onRefresh} disabled={loading} data-testid="project-refresh">
            {loading ? 'Refreshing…' : 'Refresh'}
          </Button>
          <Link to={PATHS.workflows} className={buttonClassName({ variant: 'default', size: 'small' })}>
            Open automations
          </Link>
          <Link to={PATHS.cloudProjects} className={buttonClassName({ variant: 'default', size: 'small' })}>
            Cloud projects
          </Link>
        </div>
      </div>
    </header>
  );
}

function OverviewTab({ project }: { project: CloudProject }) {
  const hasDetails = Boolean(project.goal || project.description || project.repositories.length > 0 || project.metrics?.length);
  if (!hasDetails) {
    return (
      <CloudEmptyState
        title={`${TAB_TITLES.overview} will appear here`}
        description={OVERVIEW_EMPTY_DESCRIPTION}
      />
    );
  }
  return (
    <div className="flex min-w-0 flex-col gap-4 p-5" data-testid="project-overview-tab">
      {project.goal ? (
        <section className="flex min-w-0 flex-col gap-1">
          <h2 className="text-body-ui font-semibold text-default">Goal</h2>
          <p className="min-w-0 whitespace-pre-wrap break-words text-body-small text-muted">{project.goal}</p>
        </section>
      ) : null}
      {project.repositories.length > 0 ? (
        <section className="flex min-w-0 flex-col gap-2">
          <h2 className="text-body-ui font-semibold text-default">Repositories</h2>
          <ul className="flex min-w-0 flex-col gap-1.5">
            {project.repositories.map((repository) => (
              <li
                key={repository.id || repository.fullName}
                className="flex min-w-0 flex-wrap items-center justify-between gap-2 rounded-medium border border-default px-3 py-2"
              >
                <span className="min-w-0 truncate text-body-ui text-default">{repository.fullName}</span>
                <span className="flex shrink-0 items-center gap-2 text-body-small text-muted">
                  {repository.private ? <span className="rounded-full border border-muted px-2 py-0.5">Private</span> : null}
                  {repository.defaultBranch ? <span>{repository.defaultBranch}</span> : null}
                </span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
      {project.metrics && project.metrics.length > 0 ? (
        <section className="flex min-w-0 flex-col gap-2">
          <h2 className="text-body-ui font-semibold text-default">Metrics</h2>
          <ul className="flex min-w-0 flex-col gap-1.5">
            {project.metrics.map((metric) => (
              <li
                key={metric.id}
                className="flex min-w-0 flex-wrap items-center justify-between gap-2 rounded-medium border border-default px-3 py-2 text-body-small"
              >
                <span className="min-w-0 truncate text-default">{metric.name}</span>
                <span className="shrink-0 text-muted">
                  {metric.comparison === 'at_least' ? 'At least' : 'At most'} {metric.target} ({metric.window})
                </span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
      {project.memory?.instructions ? (
        <section className="flex min-w-0 flex-col gap-1">
          <h2 className="text-body-ui font-semibold text-default">Instructions</h2>
          <p className="min-w-0 whitespace-pre-wrap break-words text-body-small text-muted">{project.memory.instructions}</p>
        </section>
      ) : null}
    </div>
  );
}

function AutomationsTab({
  project,
  workflows,
}: {
  project: CloudProject;
  workflows: CloudWorkflow[];
}) {
  const projectRepos = useMemo(
    () => new Set(project.repositories.map((repository) => repository.fullName)),
    [project.repositories],
  );
  const scoped = useMemo(() => {
    if (projectRepos.size === 0) return workflows;
    const matched = workflows.filter((workflow) =>
      projectRepos.has(`${workflow.repository.owner}/${workflow.repository.name}`),
    );
    return matched;
  }, [projectRepos, workflows]);

  if (scoped.length === 0) {
    return (
      <CloudEmptyState
        title={`${TAB_TITLES.automations} will appear here`}
        description={AUTOMATIONS_EMPTY_DESCRIPTION}
        action={
          <Link to={PATHS.workflows} className={buttonClassName({ variant: 'default', size: 'small' })}>
            Open automations
          </Link>
        }
      />
    );
  }
  return (
    <ul className="flex min-w-0 flex-col gap-1.5 p-5" data-testid="project-automations-tab">
      {scoped.map((workflow) => (
        <li key={workflow.id} className="min-w-0">
          <Link
            to={PATHS.cloudWorkflow(workflow.id)}
            className="flex min-w-0 flex-wrap items-center justify-between gap-2 rounded-medium border border-default px-3 py-2 hover:bg-muted"
          >
            <span className="flex min-w-0 flex-col gap-0.5">
              <span className="min-w-0 truncate text-body-ui font-medium text-default">{workflow.name}</span>
              <span className="min-w-0 truncate text-body-small text-muted">
                {triggerSummary(workflow)} · {workflow.repository.owner}/{workflow.repository.name}
              </span>
            </span>
            <span className={workflow.disabled ? 'shrink-0 text-body-small text-muted' : 'shrink-0 text-body-small text-success'}>
              {workflow.disabled ? 'Disabled' : 'Enabled'}
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

function SessionsTab({
  workflows,
  runs,
}: {
  workflows: CloudWorkflow[];
  runs: CloudWorkflowRun[];
}) {
  const workflowIds = useMemo(() => new Set(workflows.map((workflow) => workflow.id)), [workflows]);
  const scoped = useMemo(() => {
    if (workflowIds.size === 0) return runs;
    return runs.filter((run) => workflowIds.has(run.workflowId));
  }, [runs, workflowIds]);

  if (scoped.length === 0) {
    return (
      <CloudEmptyState
        title={`${TAB_TITLES.sessions} will appear here`}
        description={OVERVIEW_EMPTY_DESCRIPTION}
      />
    );
  }
  return (
    <ul className="flex min-w-0 flex-col gap-1.5 p-5" data-testid="project-sessions-tab">
      {scoped.map((run) => (
        <li key={run.id} className="min-w-0">
          <Link
            to={PATHS.cloudWorkflow(run.workflowId, run.id)}
            className="flex min-w-0 flex-wrap items-center justify-between gap-2 rounded-medium border border-default px-3 py-2 hover:bg-muted"
          >
            <span className="flex min-w-0 flex-col gap-0.5">
              <span className="min-w-0 truncate text-body-ui font-medium text-default">
                {run.summary || `Run ${run.id}`}
              </span>
              <span className="min-w-0 truncate text-body-small text-muted">
                {workflowIds.has(run.workflowId) ? '' : `${run.workflowId} · `}
                Started {timeAgo(run.startedAt)}
              </span>
            </span>
            <StatusBadge tone={runStatusTone(run.status)}>{workflowRunStatusLabel(run.status)}</StatusBadge>
          </Link>
        </li>
      ))}
    </ul>
  );
}

function ProjectShellContent({ projectId }: { projectId: string }) {
  const projects = useCloudStore((state) => state.projects);
  const workflows = useCloudStore((state) => state.workflows);
  const runs = useCloudStore((state) => state.runs);
  const loading = useCloudStore((state) => state.loading);
  const error = useCloudStore((state) => state.error);
  const [tab, setTab] = useState<ProjectTab>('overview');

  useEffect(() => {
    void loadProjects();
    void loadWorkflows();
  }, [projectId]);

  const project = useMemo(
    () => projects.find((entry) => entry.id === projectId),
    [projectId, projects],
  );

  const refresh = useCallback(() => {
    void loadProjects();
    void loadWorkflows();
  }, []);

  const projectWorkflows = useMemo(() => {
    if (!project) return [];
    const repositories = new Set(project.repositories.map((repository) => repository.fullName));
    if (repositories.size === 0) return workflows;
    return workflows.filter((workflow) =>
      repositories.has(`${workflow.repository.owner}/${workflow.repository.name}`),
    );
  }, [project, workflows]);

  if (!project) {
    if (loading) {
      return (
        <div className="flex h-full min-w-0 flex-col items-center justify-center p-6">
          <CloudLoading label="Loading project" className="min-h-0" />
          <span className="max-w-md text-center text-body-small text-muted">Reading the cloud projects shared with you.</span>
        </div>
      );
    }
    if (error) {
      return (
        <CloudError title="Loading project" message={error} onRetry={refresh}>
          <Link to={PATHS.cloudProjects} className={buttonClassName({ variant: 'default' })}>
            Back to Cloud Projects
          </Link>
        </CloudError>
      );
    }
    return (
      <CloudEmptyState
        title="This project isn’t shared with you"
        description="Only people who can write to every one of a shared project’s repositories can open it."
        action={
          <>
            <Link to={PATHS.cloudProjects} className={buttonClassName({ variant: 'primary' })}>
              Create a project
            </Link>
            <Link to={PATHS.cloudProjects} className={buttonClassName({ variant: 'default' })}>
              Back to Cloud Projects
            </Link>
          </>
        }
      />
    );
  }

  return (
    <div data-testid="project-shell" data-project-id={project.id} className="flex h-full min-w-0 flex-col overflow-hidden">
      <ProjectHeader project={project} loading={loading} onRefresh={refresh} />
      {error ? (
        <div role="alert" className="flex min-w-0 items-center justify-between gap-2 border-b border-muted bg-danger-muted px-5 py-2 text-body-small text-danger">
          <span className="min-w-0 truncate">{error}</span>
          <Button variant="invisible" size="small" onClick={refresh}>
            Try again
          </Button>
        </div>
      ) : null}
      <Tabs
        items={TAB_ITEMS}
        value={tab}
        onChange={setTab}
        aria-label="Project sections"
        className="px-3"
      />
      <div className="min-h-0 flex-1 overflow-y-auto">
        {tab === 'overview' ? <OverviewTab project={project} /> : null}
        {tab === 'automations' ? <AutomationsTab project={project} workflows={workflows} /> : null}
        {tab === 'sessions' ? <SessionsTab workflows={projectWorkflows} runs={runs} /> : null}
      </div>
    </div>
  );
}

export function ProjectShellView() {
  const { projectId = '' } = useParams<{ projectId: string }>();
  return (
    <CloudConnectionGate title="Cloud project">
      {projectId ? (
        <ProjectShellContent projectId={projectId} />
      ) : (
        <CloudEmptyState
          title="This project isn’t shared with you"
          description="Only people who can write to every one of a shared project’s repositories can open it."
          action={
            <Link to={PATHS.cloudProjects} className={buttonClassName({ variant: 'primary' })}>
              Back to Cloud Projects
            </Link>
          }
        />
      )}
    </CloudConnectionGate>
  );
}
