import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  repositoryFullName,
  type CloudProject,
  type CloudProjectMetric,
  type TakeoffAutomation,
} from '@shared/domain/workflows';
import { cx, timeAgo } from '@/lib/utils';
import { getCloudProject, takeoffProjectLoop, updateCloudProject } from './workflowApi';
import { runWorkflow, toggleWorkflowEnabled } from './workflowStore';

type ProjectTab = 'overview' | 'automations' | 'sessions';

interface ProjectShellViewProps {
  projectId: string;
  initialTab?: ProjectTab;
}

const MEASURE_LABELS: Record<CloudProjectMetric['measure'], string> = {
  success_rate: 'Success rate',
  failure_rate: 'Failure rate',
  prs_merged: 'Pull requests merged',
  prs_merged_per_day: 'Pull requests merged a day',
  runs: 'Runs',
  completed_runs: 'Completed runs',
  failed_runs: 'Failed runs',
};

const WINDOW_LABELS: Record<CloudProjectMetric['window'], string> = {
  '24h': 'Last 24 hours',
  '7d': 'Last 7 days',
};

function metricTitle(metric: CloudProjectMetric): string {
  if (metric.measure === 'prs_merged_per_day') return 'Pull requests merged a day';
  return MEASURE_LABELS[metric.measure];
}

function metricUnit(metric: CloudProjectMetric): string {
  if (metric.measure === 'success_rate' || metric.measure === 'failure_rate') return '%';
  return '';
}

function GoalSection({ project, onUpdated }: { project: CloudProject; onUpdated: (project: CloudProject) => void }) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(project.goal ?? '');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!editing) setDraft(project.goal ?? '');
  }, [project.goal, editing]);

  const save = async () => {
    setSaving(true);
    setError(null);
    try {
      const updated = await updateCloudProject(project.id, { goal: draft });
      onUpdated(updated);
      setEditing(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <section className="flex min-w-0 flex-col gap-2 rounded-medium border border-muted p-4">
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 flex-col gap-0.5">
          <h2 className="text-body-ui font-semibold text-default">Goal</h2>
          <span className="text-body-small text-muted">What this project works toward.</span>
        </div>
        {!editing ? (
          <button type="button" className="rounded-medium px-2 py-1 text-body-small text-default hover:bg-muted" onClick={() => setEditing(true)}>
            Edit
          </button>
        ) : null}
      </div>
      {editing ? (
        <div className="flex min-w-0 flex-col gap-2">
          <textarea
            className="min-h-20 rounded-medium border border-default bg-default px-3 py-2 text-body-ui text-default"
            placeholder="e.g., Make checkout reliable: no failed payouts and p95 checkout under 2s."
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            disabled={saving}
          />
          {error ? <p className="text-body-small text-danger">{error}</p> : null}
          <div className="flex items-center gap-2">
            <button
              type="button"
              className="rounded-medium px-3 py-1.5 text-body-ui text-default hover:bg-muted"
              onClick={() => {
                setDraft(project.goal ?? '');
                setEditing(false);
                setError(null);
              }}
              disabled={saving}
            >
              Discard my edit
            </button>
            <button type="button" className="rounded-medium bg-button-primary-rest px-3 py-1.5 text-body-ui font-medium text-default" onClick={() => void save()} disabled={saving}>
              {saving ? 'Saving…' : 'Save changes'}
            </button>
          </div>
        </div>
      ) : (
        <p className="whitespace-pre-wrap break-words text-body-ui text-default">{project.goal || 'Ship improvements customers love.'}</p>
      )}
    </section>
  );
}

function GoalMetricsSection({ project, onUpdated }: { project: CloudProject; onUpdated: (project: CloudProject) => void }) {
  const metrics = project.metrics ?? [];
  const [adding, setAdding] = useState(false);
  const [name, setName] = useState('');
  const [measure, setMeasure] = useState<CloudProjectMetric['measure']>('success_rate');
  const [comparison, setComparison] = useState<CloudProjectMetric['comparison']>('at_least');
  const [target, setTarget] = useState('');
  const [window, setWindow] = useState<CloudProjectMetric['window']>('7d');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const saveMetrics = async (next: CloudProjectMetric[]) => {
    setSaving(true);
    setError(null);
    try {
      const updated = await updateCloudProject(project.id, { metrics: next });
      onUpdated(updated);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setSaving(false);
    }
  };

  const addMetric = async () => {
    const parsed = Number(target);
    if (measure === 'success_rate' || measure === 'failure_rate') {
      if (!Number.isFinite(parsed) || parsed < 0 || parsed > 100) {
        setError('Enter a target percentage from 0 to 100.');
        return;
      }
    } else if (!Number.isFinite(parsed) || parsed < 0) {
      setError('Enter a target of 0 or more.');
      return;
    }
    if (parsed > 1_000_000_000) {
      setError('Enter a target of at most 1,000,000,000.');
      return;
    }
    const metric: CloudProjectMetric = {
      id: `metric_${Date.now()}`,
      name: name.trim() || MEASURE_LABELS[measure],
      measure,
      comparison,
      target: parsed,
      window,
    };
    await saveMetrics([...metrics, metric]);
    setAdding(false);
    setName('');
    setTarget('');
  };

  const removeMetric = async (id: string) => {
    await saveMetrics(metrics.filter((metric) => metric.id !== id));
  };

  return (
    <section className="flex min-w-0 flex-col gap-2 rounded-medium border border-muted p-4">
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 flex-col gap-0.5">
          <h2 className="text-body-ui font-semibold text-default">Goal metrics</h2>
          <span className="text-body-small text-muted">Measure this project&apos;s runs and merges against targets.</span>
        </div>
        <button type="button" className="rounded-medium border border-default px-2 py-1 text-body-small text-default hover:bg-muted" onClick={() => setAdding(true)} disabled={adding || saving}>
          Add a goal metric
        </button>
      </div>
      {error ? <p className="text-body-small text-danger">{error}</p> : null}
      {metrics.length === 0 && !adding ? (
        <p className="text-body-small text-muted">Goal metrics aren&apos;t available for this project yet.</p>
      ) : (
        <div className="flex min-w-0 flex-col divide-y divide-muted rounded-medium border border-muted">
          {metrics.map((metric) => (
            <div key={metric.id} className="flex min-h-12 min-w-0 items-center justify-between gap-2 px-4 py-3">
              <div className="flex min-w-0 flex-col gap-0.5">
                <span className="min-w-0 truncate text-body-ui font-medium text-default">{metric.name || metricTitle(metric)}</span>
                <span className="text-body-small text-muted">
                  {metricTitle(metric)} · {metric.comparison === 'at_least' ? 'At least' : 'At most'} {metric.target}
                  {metricUnit(metric)} · {WINDOW_LABELS[metric.window]}
                </span>
              </div>
              <button
                type="button"
                className="shrink-0 rounded-medium px-2 py-1 text-body-small text-danger hover:bg-muted"
                onClick={() => void removeMetric(metric.id)}
                disabled={saving}
              >
                Remove
              </button>
            </div>
          ))}
        </div>
      )}
      {adding ? (
        <div className="flex min-w-0 flex-col gap-2 rounded-medium border border-muted p-3">
          <label className="flex min-w-0 flex-col gap-1">
            <span className="text-body-small text-muted">Name</span>
            <input className="rounded-medium border border-default bg-default px-3 py-1.5 text-body-ui text-default" placeholder="Name" value={name} onChange={(event) => setName(event.target.value)} />
          </label>
          <label className="flex min-w-0 flex-col gap-1">
            <span className="text-body-small text-muted">Measure</span>
            <select
              className="w-48 max-w-full rounded-medium border border-default bg-default px-2 py-1.5 text-body-ui text-default"
              value={measure}
              onChange={(event) => setMeasure(event.target.value as CloudProjectMetric['measure'])}
            >
              {(Object.keys(MEASURE_LABELS) as CloudProjectMetric['measure'][]).map((key) => (
                <option key={key} value={key}>
                  {MEASURE_LABELS[key]}
                </option>
              ))}
            </select>
          </label>
          <div className="flex flex-wrap gap-3">
            <label className="flex min-w-0 flex-col gap-1">
              <span className="text-body-small text-muted">Over</span>
              <select
                className="w-48 max-w-full rounded-medium border border-default bg-default px-2 py-1.5 text-body-ui text-default"
                value={comparison}
                onChange={(event) => setComparison(event.target.value as CloudProjectMetric['comparison'])}
              >
                <option value="at_least">At least</option>
                <option value="at_most">At most</option>
              </select>
            </label>
            <label className="flex min-w-0 flex-col gap-1">
              <span className="text-body-small text-muted">Target</span>
              <input
                className="w-48 max-w-full rounded-medium border border-default bg-default px-3 py-1.5 text-body-ui text-default"
                inputMode="decimal"
                placeholder="Target"
                value={target}
                onChange={(event) => setTarget(event.target.value)}
              />
            </label>
            <label className="flex min-w-0 flex-col gap-1">
              <span className="text-body-small text-muted">Window</span>
              <select
                className="w-48 max-w-full rounded-medium border border-default bg-default px-2 py-1.5 text-body-ui text-default"
                value={window}
                onChange={(event) => setWindow(event.target.value as CloudProjectMetric['window'])}
              >
                <option value="24h">Last 24 hours</option>
                <option value="7d">Last 7 days</option>
              </select>
            </label>
          </div>
          <div className="flex items-center gap-2">
            <button type="button" className="rounded-medium px-3 py-1.5 text-body-ui text-default hover:bg-muted" onClick={() => setAdding(false)} disabled={saving}>
              Cancel
            </button>
            <button type="button" className="rounded-medium bg-button-primary-rest px-3 py-1.5 text-body-ui font-medium text-default" onClick={() => void addMetric()} disabled={saving}>
              {saving ? 'Saving…' : 'Add metric'}
            </button>
          </div>
        </div>
      ) : null}
    </section>
  );
}

function MemorySection({ project, onUpdated }: { project: CloudProject; onUpdated: (project: CloudProject) => void }) {
  const [memoryEnabled, setMemoryEnabled] = useState(project.memory?.memoryEnabled !== false);
  const [instructions, setInstructions] = useState(project.memory?.instructions ?? '');
  const [saving, setSaving] = useState(false);
  const [savedAt, setSavedAt] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setMemoryEnabled(project.memory?.memoryEnabled !== false);
    setInstructions(project.memory?.instructions ?? '');
  }, [project.memory?.memoryEnabled, project.memory?.instructions]);

  const save = async () => {
    setSaving(true);
    setError(null);
    try {
      const updated = await updateCloudProject(project.id, {
        memory: { instructions, memoryEnabled },
      });
      onUpdated(updated);
      setSavedAt('Saved');
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <section className="flex min-w-0 flex-col gap-2 rounded-medium border border-muted p-4">
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 flex-col gap-0.5">
          <h2 className="text-body-ui font-semibold text-default">Memory</h2>
          <span className="text-body-small text-muted">
            {memoryEnabled ? 'Changes apply after current work finishes.' : 'Memory is off. Saved preferences are kept but not used. Turn it on to edit.'}
          </span>
        </div>
        <label className="flex shrink-0 items-center gap-2 text-body-small text-default">
          <input
            type="checkbox"
            checked={memoryEnabled}
            onChange={(event) => {
              setMemoryEnabled(event.target.checked);
              if (event.target.checked) setSavedAt(null);
            }}
          />
          <span>{memoryEnabled ? 'Memory enabled' : 'Memory disabled. Saved preferences retained.'}</span>
        </label>
      </div>
      <textarea
        className="min-h-24 rounded-medium border border-default bg-default px-3 py-2 text-body-ui text-default disabled:opacity-60"
        placeholder="e.g., Focus on the github-app repository. Open draft pull requests. Summarize your work in bullet points."
        value={instructions}
        onChange={(event) => {
          setInstructions(event.target.value);
          setSavedAt(null);
        }}
        disabled={!memoryEnabled || saving}
      />
      {error ? <p className="text-body-small text-danger">{error}</p> : null}
      <div className="flex items-center gap-2">
        <button
          type="button"
          className="rounded-medium bg-button-primary-rest px-3 py-1.5 text-body-ui font-medium text-default disabled:opacity-50"
          onClick={() => void save()}
          disabled={!memoryEnabled || saving}
        >
          {saving ? 'Saving…' : 'Save changes'}
        </button>
        {savedAt ? <span className="text-body-small text-muted">{savedAt}</span> : null}
      </div>
    </section>
  );
}

function RepositoriesSection({ project, onUpdated }: { project: CloudProject; onUpdated: (project: CloudProject) => void }) {
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const detach = async (repoId: string) => {
    setBusyId(repoId);
    setError(null);
    try {
      const updated = await updateCloudProject(project.id, { repositories: project.repositories.filter((repo) => repo.id !== repoId) });
      onUpdated(updated);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusyId(null);
    }
  };

  return (
    <section className="flex min-w-0 flex-col gap-2 rounded-medium border border-muted p-4">
      <div className="flex min-w-0 flex-col gap-0.5">
        <h2 className="text-body-ui font-semibold text-default">Project repositories</h2>
        <span className="text-body-small text-muted">Sessions start only in these repositories.</span>
      </div>
      {project.repositories.length === 0 ? (
        <p className="text-body-small text-muted">Connect a repository to use these instructions.</p>
      ) : (
        <div className="flex min-w-0 flex-col divide-y divide-muted rounded-medium border border-muted">
          {project.repositories.map((repo) => (
            <div key={repo.id} className="flex min-w-0 items-center justify-between gap-3 px-4 py-3">
              <div className="flex min-w-0 flex-col gap-0.5">
                <span className="min-w-0 truncate text-body-ui font-medium text-default">{repo.fullName}</span>
                <span className="text-body-small text-muted">{repo.defaultBranch ?? 'main'}{repo.private ? ' · Private' : ''}</span>
              </div>
              <button
                type="button"
                className="shrink-0 rounded-medium px-2 py-1 text-body-small text-danger hover:bg-muted"
                onClick={() => void detach(repo.id)}
                disabled={busyId === repo.id}
              >
                Detach from project
              </button>
            </div>
          ))}
        </div>
      )}
      {error ? <p className="text-body-small text-danger">{error}</p> : null}
    </section>
  );
}

export function ProjectShellView({ projectId, initialTab }: ProjectShellViewProps) {
  const [project, setProject] = useState<CloudProject | null>(null);
  const [automations, setAutomations] = useState<TakeoffAutomation[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<ProjectTab>(initialTab ?? 'overview');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const [projectResult, loopResult] = await Promise.all([getCloudProject(projectId), takeoffProjectLoop(projectId)]);
      setProject(projectResult);
      setAutomations(loopResult.automations);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, [projectId]);

  const recentActivity = useMemo(() => automations.filter((automation) => automation.lastRunAt).slice(0, 5), [automations]);

  const toggleProjectState = async () => {
    if (!project) return;
    setBusyId('state');
    setActionError(null);
    try {
      const updated = await updateCloudProject(project.id, { state: project.state === 'stopped' ? 'active' : 'stopped' });
      setProject(updated);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusyId(null);
    }
  };

  const runAutomation = async (automationId: string) => {
    setBusyId(automationId);
    setActionError(null);
    try {
      await runWorkflow(automationId);
      await load();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusyId(null);
    }
  };

  const toggleAutomation = async (automationId: string) => {
    setBusyId(automationId);
    setActionError(null);
    try {
      await toggleWorkflowEnabled(automationId);
      await load();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusyId(null);
    }
  };

  if (loading && !project) {
    return <div className="flex h-full items-center justify-center text-body-ui text-muted">Loading project</div>;
  }

  if (error || !project) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-3 p-6 text-center">
        <span className="text-body-large font-semibold text-default">Project not found</span>
        <span className="max-w-sm text-body-small text-muted">
          {error ?? 'This project is no longer available. Choose another project from the sidebar.'}
        </span>
        <div className="flex items-center gap-2">
          <button type="button" className="rounded-medium border border-default px-3 py-1.5 text-body-ui text-default hover:bg-muted" onClick={() => void load()}>
            Try again
          </button>
          <Link to="/takeoff" className="rounded-medium border border-default px-3 py-1.5 text-body-ui text-default hover:bg-muted">
            Back to Cloud Projects
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="flex h-full min-h-0 flex-col">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-muted px-4 py-3">
        <div className="flex min-w-0 items-center gap-3">
          <span aria-hidden="true" className="flex size-8 shrink-0 items-center justify-center rounded-medium bg-muted text-muted">
            {project.icon?.slice(0, 1) ?? 'P'}
          </span>
          <div className="flex min-w-0 flex-col gap-0.5">
            <h1 className="min-w-0 truncate text-title-medium font-semibold text-default">{project.name}</h1>
            <span className="text-body-small text-muted">
              Cloud project · Updated {timeAgo(project.updatedAt)}
              {project.state === 'stopped' ? ' · Stopped' : ''}
            </span>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Link to={`/takeoff/${encodeURIComponent(project.id)}`} className="rounded-medium border border-default px-3 py-1.5 text-body-ui text-default hover:bg-muted">
            Open in Takeoff
          </Link>
          <button
            type="button"
            className="rounded-medium border border-default px-3 py-1.5 text-body-ui text-default hover:bg-muted"
            onClick={() => void toggleProjectState()}
            disabled={busyId === 'state'}
            data-testid="cloud-project-stopped-notice"
          >
            {project.state === 'stopped' ? 'Resume' : 'Stop'}
          </button>
        </div>
      </header>

      {actionError ? <div className="border-b border-muted px-4 py-2 text-body-small text-danger">{actionError}</div> : null}
      {project.state === 'stopped' ? (
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-muted px-4 py-2">
          <span className="text-body-small text-muted">
            This project is stopped. Its agents and sessions don&apos;t run or take messages until you resume it.
          </span>
          <button type="button" className="rounded-medium border border-default px-2 py-1 text-body-small text-default" onClick={() => void toggleProjectState()}>
            Resume
          </button>
        </div>
      ) : null}

      <nav aria-label="Project sections" className="flex shrink-0 items-center gap-1 border-b border-muted px-4 py-2">
        {(
          [
            { id: 'overview', label: 'Overview' },
            { id: 'automations', label: 'Automations' },
            { id: 'sessions', label: 'Sessions' },
          ] as Array<{ id: ProjectTab; label: string }>
        ).map((item) => (
          <button
            key={item.id}
            type="button"
            aria-current={tab === item.id ? 'page' : undefined}
            className={cx(
              'rounded-medium px-3 py-1.5 text-body-ui',
              tab === item.id ? 'bg-control-transparent-selected text-default' : 'text-muted hover:bg-muted',
            )}
            onClick={() => setTab(item.id)}
          >
            {item.label}
            {item.id === 'overview' && project.needsYouCount ? ` (${project.needsYouCount})` : ''}
          </button>
        ))}
      </nav>

      <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto p-4">
        {tab === 'overview' ? (
          <>
            <GoalSection project={project} onUpdated={setProject} />
            <GoalMetricsSection project={project} onUpdated={setProject} />
            <MemorySection project={project} onUpdated={setProject} />
            <RepositoriesSection project={project} onUpdated={setProject} />
            <section className="flex min-w-0 flex-col gap-2 rounded-medium border border-muted p-4">
              <h2 className="text-body-ui font-semibold text-default">Needs you</h2>
              <p className="text-body-small text-muted">
                {project.needsYouCount
                  ? 'Questions, permissions, blockers, role changes and automation proposals that are new since you last looked.'
                  : 'Nothing needs you right now.'}
              </p>
              <div className="text-body-small text-muted">
                Repositories: {project.repositories.map((repo) => repositoryFullName(repo)).join(', ') || 'None'}
              </div>
            </section>
          </>
        ) : null}

        {tab === 'automations' ? (
          <section className="flex min-w-0 flex-col gap-2">
            <div className="flex flex-col gap-0.5">
              <h2 className="text-body-ui font-semibold text-default">Automations</h2>
              <span className="text-body-small text-muted">
                Ask this project to put recurring work on a schedule, like a morning digest or a weekly report.
              </span>
            </div>
            {automations.length === 0 ? (
              <div className="flex flex-col gap-1 rounded-medium border border-muted p-4">
                <span className="text-body-ui text-default">This cloud project hasn&apos;t started yet</span>
                <span className="text-body-small text-muted">They&apos;ll show here once the repositories load.</span>
              </div>
            ) : (
              <div className="flex min-w-0 flex-col divide-y divide-muted rounded-medium border border-muted">
                {automations.map((automation) => (
                  <div key={automation.id} className="flex min-w-0 flex-wrap items-center justify-between gap-2 px-4 py-3">
                    <div className="flex min-w-0 flex-col gap-0.5">
                      <span className="min-w-0 truncate text-body-ui font-medium text-default">{automation.name}</span>
                      <span className="text-body-small text-muted">
                        {repositoryFullName(automation.repository)}
                        {automation.lastRunAt ? ` · ${timeAgo(automation.lastRunAt)}` : ' · No runs yet'}
                      </span>
                    </div>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        className="rounded-medium px-2 py-1 text-body-small text-default hover:bg-muted"
                        onClick={() => void runAutomation(automation.id)}
                        disabled={busyId === automation.id || !automation.enabled}
                      >
                        Run now
                      </button>
                      <button
                        type="button"
                        className="rounded-medium px-2 py-1 text-body-small text-default hover:bg-muted"
                        onClick={() => void toggleAutomation(automation.id)}
                        disabled={busyId === automation.id}
                      >
                        {automation.enabled ? 'Disable' : 'Enable'}
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        ) : null}

        {tab === 'sessions' ? (
          <section className="flex min-w-0 flex-col gap-2">
            <h2 className="text-body-ui font-semibold text-default">Sessions</h2>
            {recentActivity.length === 0 ? (
              <p className="text-body-small text-muted">
                Your project will track its work here: what&apos;s working, what&apos;s waiting on you, and what&apos;s done.
              </p>
            ) : (
              <div className="flex min-w-0 flex-col gap-1">
                {recentActivity.map((automation) => (
                  <div key={automation.id} className="flex min-w-0 items-center justify-between gap-2 rounded-medium border border-muted px-3 py-2">
                    <span className="min-w-0 truncate text-body-ui text-default">{automation.name}</span>
                    <span className="shrink-0 text-body-small text-muted">{automation.lastRunAt ? timeAgo(automation.lastRunAt) : ''}</span>
                  </div>
                ))}
              </div>
            )}
          </section>
        ) : null}
      </div>
    </div>
  );
}
