import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  repositoryFullName,
  type CloudProject,
  type TakeoffAutomation,
  type TakeoffProjectSettings,
} from '@shared/domain/workflows';
import { cx, timeAgo } from '@/lib/utils';
import { listCloudProjects, takeoffGetSettings, takeoffProjectLoop, takeoffUpdateSettings, updateCloudProject } from './workflowApi';
import { runWorkflow, toggleWorkflowEnabled } from './workflowStore';

interface TakeoffProjectViewProps {
  projectId?: string;
}

const AUTONOMY_OPTIONS: Array<{ value: CloudProject['autonomy']; label: string }> = [
  { value: 'supervised', label: 'Supervised' },
  { value: 'semi_autonomous', label: 'Semi-autonomous' },
  { value: 'autonomous', label: 'Autonomous' },
  { value: 'full', label: 'Full' },
];

const CODE_SHIPPING_OPTIONS: Array<{ value: NonNullable<CloudProject['codeShipping']>; label: string }> = [
  { value: 'propose', label: 'Propose' },
  { value: 'self_manage', label: 'Self-manage' },
  { value: 'autonomous', label: 'Autonomous' },
];

function TakeoffProjectChooser() {
  const [projects, setProjects] = useState<CloudProject[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    listCloudProjects()
      .then((result) => {
        if (!cancelled) setProjects(result);
      })
      .catch((err) => {
        if (!cancelled) setError(err instanceof Error ? err.message : String(err));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <div className="flex h-full min-h-0 flex-col">
      <header className="flex shrink-0 items-center justify-between gap-3 border-b border-muted px-4 py-3">
        <h1 className="text-title-medium font-semibold text-default">Cloud Projects</h1>
        <Link to="/cloud-projects/new" className="rounded-medium bg-button-primary-rest px-3 py-1.5 text-body-ui font-medium text-default">
          New cloud project
        </Link>
      </header>
      <div className="mx-auto flex w-full max-w-4xl flex-1 flex-col gap-4 overflow-y-auto p-6">
        {loading ? (
          <p className="text-body-ui text-muted">Loading project…</p>
        ) : error ? (
          <div className="flex items-center justify-between gap-3 rounded-medium border border-muted p-4">
            <span className="min-w-0 break-words text-body-small text-danger">{error}</span>
            <button type="button" className="rounded-medium border border-default px-3 py-1.5 text-body-ui text-default" onClick={() => window.location.reload()}>
              Try again
            </button>
          </div>
        ) : projects.length === 0 ? (
          <div className="flex min-h-48 flex-col items-center justify-center gap-3 text-center">
            <span className="text-title-medium font-semibold text-default">Set up your first project</span>
            <span className="max-w-sm text-body-small text-muted">Pick repositories and start a project that works on them in the cloud.</span>
            <Link to="/cloud-projects/new" className="rounded-medium bg-button-primary-rest px-3 py-2 text-body-ui font-medium text-default">
              Get started
            </Link>
          </div>
        ) : (
          <div className="flex min-w-0 flex-col divide-y divide-muted rounded-medium border border-muted">
            {projects.map((project) => (
              <Link key={project.id} to={`/takeoff/${encodeURIComponent(project.id)}`} className="flex min-w-0 items-center justify-between gap-3 px-4 py-3 hover:bg-muted">
                <div className="flex min-w-0 items-center gap-3">
                  <span aria-hidden="true" className="flex size-8 shrink-0 items-center justify-center rounded-medium bg-muted text-muted">
                    {project.icon?.slice(0, 1) ?? 'P'}
                  </span>
                  <div className="flex min-w-0 flex-col gap-0.5">
                    <span className="min-w-0 truncate font-medium text-default">{project.name}</span>
                    <span className="min-w-0 truncate text-body-small text-muted">{project.goal || project.description || ''}</span>
                  </div>
                </div>
                <span className="shrink-0 text-body-small text-muted">{project.state === 'stopped' ? 'Stopped' : 'Cloud project'}</span>
              </Link>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

function TakeoffProjectDetail({ projectId }: { projectId: string }) {
  const navigate = useNavigate();
  const [project, setProject] = useState<CloudProject | null>(null);
  const [automations, setAutomations] = useState<TakeoffAutomation[]>([]);
  const [settings, setSettings] = useState<TakeoffProjectSettings | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [automationsError, setAutomationsError] = useState<string | null>(null);
  const [message, setMessage] = useState('');
  const [sentMessages, setSentMessages] = useState<Array<{ id: string; text: string; createdAt: string }>>([]);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const load = async () => {
    setLoading(true);
    setError(null);
    setAutomationsError(null);
    try {
      const loop = await takeoffProjectLoop(projectId);
      setProject(loop.project);
      setAutomations(loop.automations);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
    }
    try {
      setSettings(await takeoffGetSettings(projectId));
    } catch {
      setSettings(null);
    }
  };

  useEffect(() => {
    void load();
  }, [projectId]);

  const resume = async () => {
    if (!project) return;
    setBusyId('resume');
    setActionError(null);
    try {
      setProject(await updateCloudProject(project.id, { state: 'active' }));
    } catch (err) {
      setActionError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusyId(null);
    }
  };

  const saveSettings = async (patch: { autonomy?: CloudProject['autonomy']; codeShipping?: NonNullable<CloudProject['codeShipping']> }) => {
    if (!project) return;
    setBusyId('settings');
    setActionError(null);
    try {
      const nextSettings = await takeoffUpdateSettings(project.id, {
        autonomy: patch.autonomy ?? settings?.autonomy ?? project.autonomy,
        code_shipping: patch.codeShipping ?? settings?.codeShipping ?? project.codeShipping ?? 'propose',
      });
      setSettings(nextSettings);
      setProject(await updateCloudProject(project.id, { autonomy: nextSettings.autonomy, code_shipping: nextSettings.codeShipping }));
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

  const sendMessage = () => {
    const text = message.trim();
    if (!text || !project) return;
    if (project.state === 'stopped') {
      setActionError("This project is stopped. Its agents and sessions don't run or take messages until you resume it.");
      return;
    }
    setSentMessages((current) => [...current, { id: `msg_${Date.now()}`, text, createdAt: new Date().toISOString() }]);
    setMessage('');
  };

  if (loading && !project) {
    return <div className="flex h-full items-center justify-center text-body-ui text-muted">Loading project…</div>;
  }

  if (!project) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-3 p-6 text-center">
        <span className="text-body-large font-semibold text-default">Project not found</span>
        <span className="max-w-sm text-body-small text-muted">{error ?? 'This project is no longer available. Choose another project from the sidebar.'}</span>
        <div className="flex items-center gap-2">
          <Link to="/" className="rounded-medium border border-default px-3 py-1.5 text-body-ui text-default hover:bg-muted">
            Go home
          </Link>
          <button type="button" className="rounded-medium border border-default px-3 py-1.5 text-body-ui text-default hover:bg-muted" onClick={() => void load()}>
            Try again
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="flex h-full min-h-0 flex-col">
      <header className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-b border-muted px-4 py-3">
        <div className="flex min-w-0 items-center gap-3">
          <span aria-hidden="true" className="flex size-8 shrink-0 items-center justify-center rounded-medium bg-muted text-muted">
            {project.icon?.slice(0, 1) ?? 'P'}
          </span>
          <div className="flex min-w-0 flex-col gap-0.5">
            <h1 className="min-w-0 truncate text-title-medium font-semibold text-default">{project.name}</h1>
            <span className="text-body-small text-muted">Cloud project · {project.state === 'stopped' ? 'Stopped' : 'Updated'} {timeAgo(project.updatedAt)}</span>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Link to={`/projects/${encodeURIComponent(project.id)}`} className="rounded-medium border border-default px-3 py-1.5 text-body-ui text-default hover:bg-muted">
            Project settings
          </Link>
          <Link to={`/cloud-projects/projects/${encodeURIComponent(project.id)}`} className="rounded-medium border border-default px-3 py-1.5 text-body-ui text-default hover:bg-muted">
            Overview
          </Link>
        </div>
      </header>

      {project.state === 'stopped' ? (
        <div data-testid="cloud-project-stopped-notice" className="flex flex-wrap items-center justify-between gap-2 border-b border-muted px-4 py-2">
          <span className="min-w-0 text-body-small text-muted">
            This project is stopped. Its agents and sessions don&apos;t run or take messages until you resume it.
          </span>
          <button type="button" className="rounded-medium border border-default px-3 py-1.5 text-body-small text-default hover:bg-muted" onClick={() => void resume()} disabled={busyId === 'resume'}>
            {busyId === 'resume' ? 'Resuming…' : 'Resume'}
          </button>
        </div>
      ) : null}
      {actionError ? <div className="border-b border-muted px-4 py-2 text-body-small text-danger">{actionError}</div> : null}

      <div className="flex min-h-0 flex-1">
        <main className="flex min-h-0 min-w-0 flex-1 flex-col">
          <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto p-4">
            {sentMessages.length === 0 ? (
              <div className="flex min-h-0 flex-1 flex-col items-center justify-center gap-2 text-center">
                <span className="text-body-ui font-medium text-default">Project agent</span>
                <span className="max-w-xs text-body-small text-muted">
                  {project.agentReady === false
                    ? "This cloud project's agent hasn't started yet, so there's no chat. The chat appears here once it starts."
                    : 'Message your project\'s agent'}
                </span>
                {project.agentReady === false ? <span className="text-body-small text-muted">Not started yet</span> : null}
              </div>
            ) : (
              <div className="flex min-w-0 flex-col gap-2">
                {sentMessages.map((entry) => (
                  <div key={entry.id} className="flex min-w-0 flex-col gap-1 self-end rounded-medium border border-muted px-3 py-2">
                    <p className="whitespace-pre-wrap text-body-ui text-default">{entry.text}</p>
                    <span className="text-caption text-muted">{timeAgo(entry.createdAt)}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
          <div className="flex shrink-0 flex-col gap-2 border-t border-muted px-4 py-3">
            <textarea
              className="min-h-16 rounded-medium border border-default bg-default px-3 py-2 text-body-ui text-default"
              placeholder="Message your project's agent"
              value={message}
              onChange={(event) => setMessage(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter' && !event.shiftKey) {
                  event.preventDefault();
                  sendMessage();
                }
              }}
              disabled={project.state === 'stopped'}
            />
            <div className="flex items-center justify-between gap-2">
              <span className="text-body-small text-muted">{project.state === 'stopped' ? 'Resume this project to send messages.' : "You can send a message once the session is ready"}</span>
              <button
                type="button"
                className="rounded-medium bg-button-primary-rest px-3 py-1.5 text-body-ui font-medium text-default disabled:opacity-50"
                onClick={sendMessage}
                disabled={project.state === 'stopped' || !message.trim()}
              >
                Send
              </button>
            </div>
          </div>
        </main>

        <aside className="flex w-80 shrink-0 flex-col gap-4 overflow-y-auto border-l border-muted p-4">
          <section className="flex min-w-0 flex-col gap-2">
            <h2 className="text-body-ui font-semibold text-default">Automations</h2>
            {automationsError ? (
              <div className="flex flex-col gap-2">
                <span className="text-body-small text-danger">Couldn&apos;t load this project&apos;s repositories, so their automations can&apos;t be shown.</span>
                <button type="button" className="w-fit rounded-medium border border-default px-2 py-1 text-body-small text-default" onClick={() => void load()}>
                  Try again
                </button>
              </div>
            ) : automations.length === 0 ? (
              <p className="text-body-small text-muted">No automations were found in the items checked. They&apos;ll show here once the repositories load.</p>
            ) : (
              <div className="flex min-w-0 flex-col gap-1">
                {automations.map((automation) => (
                  <div key={automation.id} className="flex min-w-0 flex-col gap-1 rounded-medium border border-muted px-3 py-2">
                    <div className="flex min-w-0 items-center justify-between gap-2">
                      <span className="min-w-0 truncate text-body-ui font-medium text-default">{automation.name}</span>
                      <span className={cx('shrink-0 text-caption', automation.enabled ? 'text-success' : 'text-muted')}>
                        {automation.enabled ? 'Active' : 'Paused'}
                      </span>
                    </div>
                    <span className="min-w-0 truncate text-caption text-muted">{repositoryFullName(automation.repository)}</span>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        className="rounded-medium px-2 py-0.5 text-caption text-default hover:bg-muted"
                        onClick={() => void runAutomation(automation.id)}
                        disabled={busyId === automation.id || !automation.enabled}
                      >
                        Run now
                      </button>
                      <button
                        type="button"
                        className="rounded-medium px-2 py-0.5 text-caption text-default hover:bg-muted"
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

          <section className="flex min-w-0 flex-col gap-2">
            <h2 className="text-body-ui font-semibold text-default">Autonomy</h2>
            <label className="flex min-w-0 flex-col gap-1">
              <span className="text-body-small text-muted">Autonomy</span>
              <select
                className="w-full rounded-medium border border-default bg-default px-2 py-1.5 text-body-ui text-default"
                value={settings?.autonomy ?? project.autonomy}
                onChange={(event) => void saveSettings({ autonomy: event.target.value as CloudProject['autonomy'] })}
                disabled={busyId === 'settings' || !settings}
              >
                {AUTONOMY_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </label>
            <label className="flex min-w-0 flex-col gap-1">
              <span className="text-body-small text-muted">Code shipping</span>
              <select
                className="w-full rounded-medium border border-default bg-default px-2 py-1.5 text-body-ui text-default"
                value={settings?.codeShipping ?? project.codeShipping ?? 'propose'}
                onChange={(event) => void saveSettings({ codeShipping: event.target.value as NonNullable<CloudProject['codeShipping']> })}
                disabled={busyId === 'settings' || !settings}
              >
                {CODE_SHIPPING_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </label>
            {busyId === 'settings' ? <span className="text-caption text-muted">Saving…</span> : null}
            {!settings ? <span className="text-caption text-muted">Project autonomy is unavailable.</span> : null}
          </section>

          <section className="flex min-w-0 flex-col gap-2">
            <h2 className="text-body-ui font-semibold text-default">Goal</h2>
            <p className="whitespace-pre-wrap break-words text-body-small text-default">{project.goal || 'Ship improvements customers love.'}</p>
            {project.repositories.length > 0 ? (
              <div className="flex min-w-0 flex-col gap-1">
                <span className="text-body-small text-muted">Repositories</span>
                {project.repositories.map((repo) => (
                  <span key={repo.id} className="min-w-0 truncate text-body-small text-default">
                    {repo.fullName}
                  </span>
                ))}
              </div>
            ) : null}
          </section>
        </aside>
      </div>
      <button type="button" className="sr-only" onClick={() => navigate('/takeoff')}>
        Back to Cloud Projects
      </button>
    </div>
  );
}

export function TakeoffProjectView({ projectId }: TakeoffProjectViewProps) {
  return projectId ? <TakeoffProjectDetail projectId={projectId} /> : <TakeoffProjectChooser />;
}
