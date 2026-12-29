import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  cloudProjectId,
  cloudProjectRoute,
  type CloudProject,
  type CloudProjectCreateInput,
  type CloudProjectPatch,
} from '@shared/domain/cloudProjects';
import '@/features/cloudProjects/cloudProjects.css';
import { CloudProjectCreateDialog } from '@/features/cloudProjects/CloudProjectCreateDialog';
import { CloudProjectDetail } from '@/features/cloudProjects/CloudProjectDetail';
import { CloudProjectList } from '@/features/cloudProjects/CloudProjectList';
import {
  bindCloudProjectEvents,
  clearCloudProjectNotice,
  cloudProjectsStore,
  createCloudProject,
  deleteCloudProject,
  loadCloudProjects,
  updateCloudProject,
  useCloudProjectsStore,
} from '@/features/cloudProjects/store';

function safeDecode(value: string | undefined): string | null {
  if (!value) return null;
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

function resolveSelectedProject(projects: CloudProject[], repoParam: string | null, agentParam: string | null): CloudProject | null {
  if (repoParam && agentParam) {
    return (
      projects.find((project) => project.repo === repoParam && project.agent === agentParam) ??
      projects.find((project) => project.id === cloudProjectId(repoParam, agentParam)) ??
      projects.find((project) => project.repo.split('/').pop() === repoParam && project.agent === agentParam) ??
      null
    );
  }
  if (repoParam) {
    return projects.find((project) => project.id === repoParam) ?? projects.find((project) => project.repo === repoParam) ?? null;
  }
  return projects.find((project) => project.id === repoParam) ?? null;
}

export default function CloudProjectsPage() {
  const params = useParams<{ repo?: string; agent?: string }>();
  const navigate = useNavigate();
  const repoParam = safeDecode(params.repo);
  const agentParam = safeDecode(params.agent);

  const projects = useCloudProjectsStore((state) => state.projects);
  const loading = useCloudProjectsStore((state) => state.loading);
  const loaded = useCloudProjectsStore((state) => state.loaded);
  const error = useCloudProjectsStore((state) => state.error);
  const busy = useCloudProjectsStore((state) => state.busy);
  const notice = useCloudProjectsStore((state) => state.notice);

  const [showCreate, setShowCreate] = useState(false);

  useEffect(() => {
    bindCloudProjectEvents();
    void loadCloudProjects();
  }, []);

  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => clearCloudProjectNotice(), 5000);
    return () => clearTimeout(timer);
  }, [notice]);

  const selected = useMemo(() => resolveSelectedProject(projects, repoParam, agentParam), [projects, repoParam, agentParam]);

  useEffect(() => {
    if (!loaded || loading) return;
    if (!repoParam && !agentParam && projects.length > 0) {
      const first = projects[0];
      navigate(cloudProjectRoute(first.repo, first.agent), { replace: true });
    }
  }, [loaded, loading, repoParam, agentParam, projects, navigate]);

  const handleCreate = useCallback(
    async (input: CloudProjectCreateInput): Promise<CloudProject | null> => {
      return createCloudProject(input);
    },
    [],
  );

  const handleUpdate = useCallback(
    async (patch: CloudProjectPatch): Promise<CloudProject | null> => {
      if (!selected) return null;
      const saved = await updateCloudProject(selected.id, patch);
      if (saved && (saved.repo !== selected.repo || saved.agent !== selected.agent)) {
        navigate(cloudProjectRoute(saved.repo, saved.agent), { replace: true });
      }
      return saved;
    },
    [selected, navigate],
  );

  const handleDelete = useCallback(async (): Promise<boolean> => {
    if (!selected) return false;
    const ok = await deleteCloudProject(selected.id);
    if (!ok) return false;
    const remaining = cloudProjectsStore.getState().projects;
    const next = remaining.find((project) => project.id !== selected.id) ?? remaining[0];
    navigate(next ? cloudProjectRoute(next.repo, next.agent) : '/cloud-projects', { replace: true });
    return true;
  }, [selected, navigate]);

  const goToProject = (project: CloudProject) => {
    setShowCreate(false);
    navigate(cloudProjectRoute(project.repo, project.agent));
  };

  return (
    <div className="cloud-projects-page">
      <CloudProjectList
        projects={projects}
        selectedId={selected?.id ?? null}
        loading={loading}
        loaded={loaded}
        error={error}
        onRetry={() => void loadCloudProjects()}
        onCreate={() => setShowCreate(true)}
      />

      <section className="cloud-projects-main">
        {loading && !loaded ? (
          <div className="cloud-projects-state-panel" aria-busy="true">
            <div className="ui-skeleton cloud-projects-skeleton-line" />
            <div className="ui-skeleton cloud-projects-skeleton-line cloud-projects-skeleton-line--wide" />
            <div className="ui-skeleton cloud-projects-skeleton-line cloud-projects-skeleton-line--short" />
            <span className="cloud-projects-preview-caption">Loading Cloud Projects…</span>
          </div>
        ) : error && projects.length === 0 ? (
          <div className="ui-error cloud-projects-state-panel" role="alert">
            <span>Cloud projects couldn't be loaded.</span>
            <span className="cloud-projects-error-detail">{error}</span>
            <button type="button" className="ui-btn ui-btn--sm" onClick={() => void loadCloudProjects()}>
              Try again
            </button>
          </div>
        ) : loaded && projects.length === 0 ? (
          <div className="ui-empty cloud-projects-state-panel">
            <span>No cloud projects yet</span>
            <span className="cloud-projects-empty-detail">
              Pick repositories and start a project that works on them in the cloud.
            </span>
            <button type="button" className="ui-btn ui-btn--primary ui-btn--sm" onClick={() => setShowCreate(true)}>
              Set up your first project
            </button>
          </div>
        ) : selected ? (
          <CloudProjectDetail
            key={selected.id}
            project={selected}
            busy={busy}
            onUpdate={handleUpdate}
            onDelete={handleDelete}
          />
        ) : loaded ? (
          <div className="ui-empty cloud-projects-state-panel">
            <span>{loading ? 'Loading project' : "This project isn't available"}</span>
            <span className="cloud-projects-empty-detail">
              {repoParam === 'shared'
                ? "Only people who can write to every one of a shared project's repositories can open it."
                : "The cloud project you asked for doesn't exist or was deleted."}
            </span>
            <div className="cloud-projects-actions-row">
              {projects.length > 0 ? (
                <button type="button" className="ui-btn ui-btn--sm" onClick={() => goToProject(projects[0])}>
                  Open {projects[0].settings.name}
                </button>
              ) : null}
              <button type="button" className="ui-btn ui-btn--primary ui-btn--sm" onClick={() => setShowCreate(true)}>
                New project
              </button>
            </div>
          </div>
        ) : (
          <div className="cloud-projects-state-panel" aria-busy="true">
            <span className="cloud-projects-preview-caption">Loading Cloud Projects…</span>
          </div>
        )}
      </section>

      {showCreate ? (
        <CloudProjectCreateDialog
          busy={busy}
          existingIds={projects.map((project) => project.id)}
          onSubmit={handleCreate}
          onCreated={goToProject}
          onClose={() => setShowCreate(false)}
        />
      ) : null}

      {notice ? (
        <div className="ui-toast-stack" aria-live="polite">
          <div className={`ui-toast ui-toast--${notice.tone}`} role={notice.tone === 'error' ? 'alert' : 'status'}>
            <div className="cloud-projects-toast-row">
              <span>{notice.message}</span>
              <button type="button" className="ui-icon-btn" aria-label="Dismiss notification" onClick={() => clearCloudProjectNotice()}>
                ×
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
