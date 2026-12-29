import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { CloudConnectionGate } from '@/features/cloud';
import { Button, EmptyState, ErrorState } from '@/components/feedback';
import { useCloudStore } from '@/stores/cloudStore';
import { cx, timeAgo } from '@/lib/utils';

interface TakeoffProjectViewProps {
  projectId?: string;
}

type RawRecord = Record<string, unknown>;

interface TakeoffTask {
  id: string;
  title: string;
  status: string;
  detail?: string;
  children: TakeoffTask[];
}

interface TakeoffProject {
  id: string;
  name: string;
  description?: string;
  status: string;
  repository?: string;
  progress?: number;
  updatedAt?: string | number;
  tasks: TakeoffTask[];
}

function asRecord(value: unknown): RawRecord | null {
  return value !== null && typeof value === 'object' && !Array.isArray(value) ? (value as RawRecord) : null;
}

function pickString(record: RawRecord, keys: string[]): string | undefined {
  for (const key of keys) {
    const value = record[key];
    if (typeof value === 'string' && value.trim().length > 0) return value.trim();
  }
  return undefined;
}

function pickNumber(record: RawRecord, keys: string[]): number | undefined {
  for (const key of keys) {
    const value = record[key];
    if (typeof value === 'number' && Number.isFinite(value)) return value;
    if (typeof value === 'string' && value.trim() !== '' && Number.isFinite(Number(value))) return Number(value);
  }
  return undefined;
}

function repositoryName(value: unknown): string | undefined {
  if (typeof value === 'string' && value.trim().length > 0) return value.trim();
  const record = asRecord(value);
  if (!record) return undefined;
  const fullName = pickString(record, ['fullName', 'full_name', 'nameWithOwner', 'name_with_owner', 'name']);
  if (!fullName) return undefined;
  const owner = pickString(record, ['owner']);
  return owner && !fullName.includes('/') ? `${owner}/${fullName}` : fullName;
}

function normalizeTask(raw: unknown, fallbackId: string): TakeoffTask | null {
  if (typeof raw === 'string' && raw.trim().length > 0) {
    return { id: fallbackId, title: raw.trim(), status: '', children: [] };
  }
  const record = asRecord(raw);
  if (!record) return null;
  const title = pickString(record, ['title', 'name', 'label', 'task', 'step', 'description']) ?? fallbackId;
  const status = pickString(record, ['status', 'state', 'result']) ?? '';
  const detail = pickString(record, ['detail', 'details', 'summary', 'description']);
  const childrenRaw = record.tasks ?? record.steps ?? record.items ?? record.children;
  const children = Array.isArray(childrenRaw)
    ? childrenRaw.map((child, index) => normalizeTask(child, `${fallbackId}.${index + 1}`)).filter((child): child is TakeoffTask => child !== null)
    : [];
  return {
    id: pickString(record, ['id', 'taskId', 'task_id', 'key']) ?? fallbackId,
    title,
    status,
    detail: detail && detail !== title ? detail : undefined,
    children,
  };
}

function normalizeProject(raw: unknown, index: number): TakeoffProject | null {
  const record = asRecord(raw);
  if (!record) return null;
  const id = pickString(record, ['id', 'projectId', 'project_id', 'slug', 'uuid']) ?? `takeoff-${index}`;
  const name = pickString(record, ['name', 'title', 'projectName', 'project_name']) ?? id;
  const status = pickString(record, ['state', 'status', 'phase', 'stage']) ?? 'unknown';
  const rawProgress = pickNumber(record, ['progress', 'progressPercent', 'progress_percent', 'percent', 'completion']);
  let progress = rawProgress;
  if (progress !== undefined) {
    progress = progress <= 1 ? progress * 100 : progress;
    progress = Math.max(0, Math.min(100, Math.round(progress)));
  }
  const itemsRaw = record.tasks ?? record.stages ?? record.automations ?? record.steps ?? record.checklist ?? record.plan;
  const tasks = Array.isArray(itemsRaw)
    ? itemsRaw.map((item, taskIndex) => normalizeTask(item, `${id}.${taskIndex + 1}`)).filter((task): task is TakeoffTask => task !== null)
    : [];
  const updatedAtRaw = record.updatedAt ?? record.updated_at ?? record.lastUpdatedAt ?? record.last_updated_at ?? record.modifiedAt ?? record.createdAt ?? record.created_at;
  const updatedAt = typeof updatedAtRaw === 'string' || typeof updatedAtRaw === 'number' ? updatedAtRaw : undefined;
  return {
    id,
    name,
    description: pickString(record, ['description', 'summary', 'goal', 'charter']),
    status,
    repository: repositoryName(record.repository ?? record.repo ?? record.repositoryFullName ?? record.repository_full_name),
    progress,
    updatedAt,
    tasks,
  };
}

function normalizeProjects(value: unknown): TakeoffProject[] {
  if (!Array.isArray(value)) return [];
  return value.map((item, index) => normalizeProject(item, index)).filter((project): project is TakeoffProject => project !== null);
}

function flattenTasks(tasks: TakeoffTask[]): TakeoffTask[] {
  const result: TakeoffTask[] = [];
  for (const task of tasks) {
    result.push(task);
    if (task.children.length > 0) result.push(...flattenTasks(task.children));
  }
  return result;
}

function isDoneStatus(status: string): boolean {
  return /^(done|complete|completed|succeeded|success|passed|finished)$/i.test(status.trim());
}

function deriveProgress(project: TakeoffProject): number | undefined {
  if (project.progress !== undefined) return project.progress;
  const flat = flattenTasks(project.tasks);
  if (flat.length === 0) return undefined;
  const done = flat.filter((task) => isDoneStatus(task.status)).length;
  return done === 0 ? undefined : Math.round((done / flat.length) * 100);
}

function humanizeStatus(status: string): string {
  const normalized = status.replace(/[_-]+/g, ' ').trim();
  if (!normalized) return 'Unknown';
  return normalized.charAt(0).toUpperCase() + normalized.slice(1);
}

function statusTone(status: string): string {
  if (isDoneStatus(status) || /^(ready|active|shipped)$/i.test(status)) return 'text-success';
  if (/^(running|starting|in_progress|queued|pending|paused|waiting|proposal)$/i.test(status)) return 'text-attention';
  if (/^(failed|error|stopped|cancelled|canceled|blocked)$/i.test(status)) return 'text-danger';
  return 'text-muted';
}

function statusDotTone(status: string): string {
  if (isDoneStatus(status) || /^(ready|active|shipped)$/i.test(status)) return 'bg-success-emphasis';
  if (/^(running|starting|in_progress|queued|pending|proposal)$/i.test(status)) return 'bg-attention-emphasis';
  if (/^(failed|error|stopped|cancelled|canceled|blocked)$/i.test(status)) return 'bg-danger-emphasis';
  return 'bg-neutral-emphasis';
}

function isStoppedStatus(status: string): boolean {
  return /^(stopped|paused)$/i.test(status);
}

function isNotStarted(project: TakeoffProject): boolean {
  return /^(not_started|created|pending|queued|draft)$/i.test(project.status) || (project.tasks.length === 0 && project.progress === undefined && project.status === 'unknown');
}

function updateLabel(value: string | number | undefined): string {
  if (value === undefined) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return timeAgo(date);
}

function ProgressBar({ value }: { value: number }) {
  return (
    <div
      role="progressbar"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={value}
      className="h-1.5 w-full overflow-hidden rounded-full bg-muted"
    >
      <div className="h-full rounded-full bg-success-emphasis" style={{ width: `${value}%` }} />
    </div>
  );
}

function StatusBadge({ status }: { status: string }) {
  return (
    <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-muted px-2 py-0.5 text-body-small">
      <span aria-hidden="true" className={cx('size-1.5 rounded-full', statusDotTone(status))} />
      <span className={statusTone(status)}>{humanizeStatus(status)}</span>
    </span>
  );
}

function ProjectCard({ project }: { project: TakeoffProject }) {
  const progress = deriveProgress(project);
  const updated = updateLabel(project.updatedAt);
  return (
    <Link
      to={`/takeoff/${encodeURIComponent(project.id)}`}
      data-testid="takeoff-project-card"
      className="flex min-w-0 flex-col gap-2 rounded-large border border-default bg-default p-4 hover:bg-muted"
    >
      <div className="flex min-w-0 flex-wrap items-center gap-2">
        <span className="min-w-0 flex-1 truncate text-body-ui font-semibold text-default">{project.name}</span>
        <StatusBadge status={project.status} />
      </div>
      {project.description ? <p className="min-w-0 text-body-small text-muted">{project.description}</p> : null}
      {project.repository ? <span className="min-w-0 truncate text-body-small text-muted">{project.repository}</span> : null}
      {progress !== undefined ? (
        <div className="flex min-w-0 flex-col gap-1">
          <ProgressBar value={progress} />
          <span className="text-body-small text-muted">{progress}% complete</span>
        </div>
      ) : null}
      <div className="flex min-w-0 flex-wrap items-center gap-2 text-body-small text-muted">
        {project.tasks.length > 0 ? <span>{flattenTasks(project.tasks).length} steps</span> : null}
        {updated ? <span>Updated {updated}</span> : null}
      </div>
    </Link>
  );
}

function TaskList({ tasks, depth = 0 }: { tasks: TakeoffTask[]; depth?: number }) {
  return (
    <ul className={cx('flex min-w-0 flex-col gap-2', depth > 0 ? 'pl-6' : undefined)}>
      {tasks.map((task) => (
        <li key={task.id} className="flex min-w-0 flex-col gap-2">
          <div className="flex min-w-0 items-start gap-2">
            <span aria-hidden="true" className={cx('mt-1 flex size-2 shrink-0 rounded-full', statusDotTone(task.status))} />
            <div className="flex min-w-0 flex-1 flex-col">
              <span className="min-w-0 text-body-ui text-default">{task.title}</span>
              {task.detail ? <span className="min-w-0 text-body-small text-muted">{task.detail}</span> : null}
            </div>
            {task.status ? (
              <span className={cx('shrink-0 text-body-small', statusTone(task.status))}>{humanizeStatus(task.status)}</span>
            ) : null}
          </div>
          {task.children.length > 0 ? <TaskList tasks={task.children} depth={depth + 1} /> : null}
        </li>
      ))}
    </ul>
  );
}

function useTakeoffProjects() {
  const takeoffProjects = useCloudStore((state) => state.takeoffProjects);
  const loadTakeoff = useCloudStore((state) => state.loadTakeoff);
  return useMemo(() => ({ takeoffProjects, loadTakeoff }), [takeoffProjects, loadTakeoff]);
}

function TakeoffListView() {
  const { takeoffProjects, loadTakeoff } = useTakeoffProjects();
  const loading = useCloudStore((state) => state.loading);
  const error = useCloudStore((state) => state.error);
  const [refreshing, setRefreshing] = useState(false);

  const refresh = useCallback(() => {
    setRefreshing(true);
    Promise.resolve(loadTakeoff())
      .catch(() => undefined)
      .finally(() => setRefreshing(false));
  }, [loadTakeoff]);

  useEffect(() => {
    refresh();
  }, [refresh]);

  const projects = useMemo(() => normalizeProjects(takeoffProjects), [takeoffProjects]);
  const busy = loading || refreshing;

  return (
    <div className="mx-auto flex h-full min-h-0 w-full max-w-5xl flex-col gap-4 overflow-y-auto p-6">
      <div className="flex flex-wrap items-center gap-3">
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <h1 className="text-title-medium font-semibold text-default">Takeoff</h1>
          <p className="text-body-small text-muted">Cloud projects that start, build, and ship on their own.</p>
        </div>
        <Button size="small" onClick={refresh} disabled={busy}>
          {busy ? 'Checking…' : 'Check again'}
        </Button>
        <Link
          to="/cloud-projects"
          className="inline-flex h-7 items-center rounded-medium border border-default px-2.5 text-body-small font-medium text-default hover:bg-muted"
        >
          New cloud project
        </Link>
      </div>

      {loading && projects.length === 0 ? (
        <div className="flex h-full w-full items-center justify-center text-body-ui text-muted">Loading project…</div>
      ) : error && projects.length === 0 ? (
        <ErrorState title="Couldn't load Takeoff projects" description={error} actionLabel="Check again" onAction={refresh} />
      ) : projects.length === 0 ? (
        <EmptyState
          title="No projects yet"
          description="Start a new cloud project and it will show up here."
          actions={
            <>
              <Link
                to="/cloud-projects"
                className="inline-flex h-8 items-center rounded-medium border border-default px-3 text-body-ui font-medium text-default hover:bg-muted"
              >
                New cloud project
              </Link>
              <Button size="small" onClick={refresh} disabled={busy}>
                Check again
              </Button>
            </>
          }
        />
      ) : (
        <>
          {error ? (
            <div role="alert" className="flex flex-wrap items-center gap-2 rounded-large border border-default bg-default px-3 py-2 text-body-small text-danger">
              <span className="min-w-0 flex-1">{error}</span>
              <Button size="small" onClick={refresh}>
                Check again
              </Button>
            </div>
          ) : null}
          <div className="grid min-w-0 grid-cols-1 gap-3 sm:grid-cols-2">
            {projects.map((project) => (
              <ProjectCard key={project.id} project={project} />
            ))}
          </div>
        </>
      )}
    </div>
  );
}

function TakeoffDetailView({ projectId }: { projectId: string }) {
  const navigate = useNavigate();
  const { takeoffProjects, loadTakeoff } = useTakeoffProjects();
  const getTakeoff = useCloudStore((state) => state.getTakeoff);
  const error = useCloudStore((state) => state.error);
  const [detail, setDetail] = useState<TakeoffProject | null>(null);
  const [loading, setLoading] = useState(true);
  const [fetchError, setFetchError] = useState<string | null>(null);
  const requestSeq = useRef(0);

  const loadDetail = useCallback(() => {
    const seq = requestSeq.current + 1;
    requestSeq.current = seq;
    setLoading(true);
    setFetchError(null);
    void (async () => {
      try {
        const result: unknown = await Promise.resolve(getTakeoff(projectId) as unknown);
        if (seq !== requestSeq.current) return;
        const normalized = normalizeProject(result, 0);
        setDetail(normalized ? { ...normalized, id: projectId } : null);
      } catch (cause) {
        if (seq !== requestSeq.current) return;
        setFetchError(cause instanceof Error ? cause.message : 'Couldn’t load this Takeoff project.');
      } finally {
        if (seq === requestSeq.current) setLoading(false);
      }
    })();
  }, [getTakeoff, projectId]);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      await Promise.resolve(loadTakeoff()).catch(() => undefined);
      if (!cancelled) loadDetail();
    })();
    return () => {
      cancelled = true;
      requestSeq.current += 1;
    };
  }, [loadTakeoff, loadDetail]);

  const projects = useMemo(() => normalizeProjects(takeoffProjects), [takeoffProjects]);
  const fromList = useMemo(() => projects.find((project) => project.id === projectId) ?? null, [projects, projectId]);
  const project = detail ?? fromList;
  const progress = project ? deriveProgress(project) : undefined;
  const updated = project ? updateLabel(project.updatedAt) : '';
  const message = fetchError ?? error;

  if (loading && !project) {
    return (
      <div className="flex h-full w-full items-center justify-center text-body-ui text-muted" data-testid="takeoff-project-loading">
        Loading project…
      </div>
    );
  }

  if (message && !project) {
    return (
      <div className="flex h-full w-full">
        <ErrorState title="Couldn't load this project" description={message} actionLabel="Check again" onAction={() => void loadDetail()} />
      </div>
    );
  }

  if (!project) {
    return (
      <div className="flex h-full w-full">
        <ErrorState
          title="Project not found"
          description="This project is no longer available. Choose another project from the sidebar."
          actionLabel="Go home"
          onAction={() => navigate('/takeoff')}
        />
      </div>
    );
  }

  const flatTasks = flattenTasks(project.tasks);

  return (
    <div className="mx-auto flex h-full min-h-0 w-full max-w-5xl flex-col gap-4 overflow-y-auto p-6" data-testid="takeoff-project-view">
      <nav aria-label="Breadcrumb" className="flex min-w-0 items-center gap-1.5 text-body-small text-muted">
        <Link to="/takeoff" className="hover:underline">
          Takeoff
        </Link>
        <span aria-hidden="true">/</span>
        <span className="min-w-0 truncate text-default">{project.name}</span>
      </nav>

      <div className="flex flex-wrap items-start gap-3">
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <div className="flex min-w-0 flex-wrap items-center gap-2">
            <h1 className="min-w-0 truncate text-title-medium font-semibold text-default">{project.name}</h1>
            <StatusBadge status={project.status} />
          </div>
          {project.description ? <p className="text-body-ui text-muted">{project.description}</p> : null}
          <div className="flex flex-wrap items-center gap-2 text-body-small text-muted">
            {project.repository ? <span className="min-w-0 truncate">{project.repository}</span> : null}
            {updated ? <span>Updated {updated}</span> : null}
          </div>
        </div>
        <div className="flex shrink-0 flex-wrap items-center gap-2">
          <Button size="small" onClick={() => void loadDetail()} disabled={loading}>
            {loading ? 'Checking…' : 'Check again'}
          </Button>
          <Link
            to="/cloud-projects"
            className="inline-flex h-7 items-center rounded-medium border border-default px-2.5 text-body-small font-medium text-default hover:bg-muted"
          >
            New cloud project
          </Link>
        </div>
      </div>

      {message ? (
        <div role="alert" className="flex flex-wrap items-center gap-2 rounded-large border border-default bg-default px-3 py-2 text-body-small text-danger">
          <span className="min-w-0 flex-1">{message}</span>
          <Button size="small" onClick={() => void loadDetail()}>
            Retry
          </Button>
        </div>
      ) : null}

      {progress !== undefined ? (
        <section className="flex min-w-0 flex-col gap-1.5 rounded-large border border-default bg-default p-4">
          <div className="flex items-center justify-between gap-2 text-body-small">
            <span className="font-medium text-default">Progress</span>
            <span className="text-muted">{progress}% complete</span>
          </div>
          <ProgressBar value={progress} />
        </section>
      ) : null}

      {isStoppedStatus(project.status) ? (
        <div
          className="flex flex-wrap items-center gap-2 rounded-large border border-default bg-default px-3 py-2 text-body-ui text-default"
          data-testid="cloud-project-stopped-notice"
        >
          <span className="min-w-0 flex-1">This project is stopped. Its agents and sessions don't run or take messages until you resume it.</span>
        </div>
      ) : null}

      <section className="flex min-w-0 flex-col gap-3 rounded-large border border-default bg-default p-4">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="min-w-0 flex-1 text-title-small font-semibold text-default">Stages and tasks</h2>
          {flatTasks.length > 0 ? <span className="text-body-small text-muted">{flatTasks.length} items</span> : null}
        </div>
        {project.tasks.length > 0 ? (
          <TaskList tasks={project.tasks} />
        ) : isNotStarted(project) ? (
          <div className="flex min-w-0 flex-col items-start gap-2 px-0 py-2">
            <span className="text-body-ui font-medium text-default">Not started yet</span>
            <span className="text-body-small text-muted">This cloud project hasn't started yet. Stages and tasks appear here once it starts.</span>
          </div>
        ) : (
          <div className="min-w-0 px-0 py-2 text-body-small text-muted">No stages or tasks have been reported for this project yet.</div>
        )}
      </section>
    </div>
  );
}

export function TakeoffProjectView({ projectId }: TakeoffProjectViewProps = {}) {
  const trimmedId = typeof projectId === 'string' ? projectId.trim() : '';
  return (
    <CloudConnectionGate>
      {trimmedId ? <TakeoffDetailView key={trimmedId} projectId={trimmedId} /> : <TakeoffListView />}
    </CloudConnectionGate>
  );
}
