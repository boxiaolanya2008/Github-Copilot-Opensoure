import { useEffect, useMemo, useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { PROJECT_TEMPLATES, type CloudProject, type CloudProjectRepository, type ProjectTemplate } from '@shared/domain/workflows';
import { cx } from '@/lib/utils';
import { getCloudProject, getProjectTemplates, createCloudProject, takeoffListRepositories } from './workflowApi';
import { ProjectShellView } from './ProjectShellView';

interface CloudProjectsViewProps {
  repo?: string;
  agent?: string;
}

const SUGGESTED_REPOSITORIES: CloudProjectRepository[] = [
  { id: 'repo_github_app', fullName: 'octocat/github-app', owner: 'octocat', name: 'github-app', private: false, defaultBranch: 'main', pushAccess: true },
  { id: 'repo_docs', fullName: 'octocat/docs', owner: 'octocat', name: 'docs', private: false, defaultBranch: 'main', pushAccess: true },
  { id: 'repo_website', fullName: 'octocat/website', owner: 'octocat', name: 'website', private: true, defaultBranch: 'main', pushAccess: true },
];

function SharedProjectView({ projectId }: { projectId: string }) {
  const [project, setProject] = useState<CloudProject | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    getCloudProject(projectId)
      .then((result) => {
        if (!cancelled) setProject(result);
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
  }, [projectId]);

  if (loading) {
    return (
      <div className="flex h-full items-center justify-center text-body-ui text-muted">
        <span>Reading the cloud projects shared with you.</span>
      </div>
    );
  }

  if (error || !project) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-2 p-6 text-center">
        <span className="text-body-large font-semibold text-default">This project isn&apos;t shared with you</span>
        <span className="max-w-sm text-body-small text-muted">Only people who can write to every one of a shared project&apos;s repositories can open it.</span>
      </div>
    );
  }

  const canWriteEverywhere = project.repositories.every((repo) => repo.pushAccess !== false);
  if (!canWriteEverywhere) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-2 p-6 text-center">
        <span className="text-body-large font-semibold text-default">This project isn&apos;t shared with you</span>
        <span className="max-w-sm text-body-small text-muted">Only people who can write to every one of a shared project&apos;s repositories can open it.</span>
        <span className="text-body-small text-muted">Shared by @{project.createdBy.login}</span>
      </div>
    );
  }

  return <ProjectShellView projectId={projectId} />;
}

function TemplatePickerDialog({
  open,
  onClose,
  onSelect,
}: {
  open: boolean;
  onClose: () => void;
  onSelect: (template: ProjectTemplate) => void;
}) {
  const [templates, setTemplates] = useState<ProjectTemplate[]>(PROJECT_TEMPLATES);
  const [query, setQuery] = useState('');
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    if (!open || loaded) return;
    void getProjectTemplates()
      .then((result) => {
        if (result.length > 0) setTemplates(result);
        setLoaded(true);
      })
      .catch(() => setLoaded(true));
  }, [open, loaded]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return templates;
    return templates.filter((template) => [template.name, template.description].some((value) => value.toLowerCase().includes(q)));
  }, [templates, query]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/25 p-4">
      <div role="dialog" aria-modal="true" aria-label="Choose a project template" className="flex max-h-[80vh] w-full max-w-2xl flex-col overflow-hidden rounded-large border border-default bg-default shadow-floating-large">
        <div className="flex shrink-0 items-center justify-between gap-3 border-b border-muted px-4 py-3">
          <h2 className="text-title-medium font-semibold text-default">Choose a project template</h2>
          <button type="button" className="rounded-medium px-2 py-1 text-body-ui text-muted hover:bg-muted" onClick={onClose}>
            Cancel
          </button>
        </div>
        <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto p-4">
          <span className="text-body-small font-medium text-muted">Featured templates</span>
          <input
            type="search"
            aria-label="Search project templates"
            placeholder="Search project templates"
            className="rounded-medium border border-default bg-default px-3 py-2 text-body-ui text-default"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
          {filtered.length === 0 ? (
            <p className="py-6 text-center text-body-small text-muted">No templates match your search.</p>
          ) : (
            <ul className="flex min-w-0 flex-col gap-1" role="listbox" aria-label="Project templates">
              {filtered.map((template) => (
                <li key={template.id} role="option" aria-selected="false">
                  <button
                    type="button"
                    className="flex w-full min-w-0 items-center gap-3 rounded-medium border border-default px-3 py-2 text-left hover:bg-muted"
                    onClick={() => onSelect(template)}
                  >
                    <span aria-hidden="true" className="flex size-8 shrink-0 items-center justify-center rounded-medium bg-muted text-muted">
                      {template.name.slice(0, 1)}
                    </span>
                    <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                      <span className="min-w-0 break-words font-medium text-default">{template.name}</span>
                      <span className="min-w-0 break-words text-body-small leading-4 text-muted">{template.description}</span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}

function CloudProjectCreateView() {
  const navigate = useNavigate();
  const [repos, setRepos] = useState<CloudProjectRepository[]>(SUGGESTED_REPOSITORIES);
  const [reposLoaded, setReposLoaded] = useState(false);
  const [search, setSearch] = useState('');
  const [selectedRepoIds, setSelectedRepoIds] = useState<Set<string>>(new Set());
  const [pickerOpen, setPickerOpen] = useState(false);
  const [selectedTemplate, setSelectedTemplate] = useState<ProjectTemplate | null>(null);
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    takeoffListRepositories()
      .then((result) => {
        if (cancelled || result.length === 0) return;
        setRepos((current) => {
          const seen = new Set(current.map((repo) => repo.fullName));
          return [...current, ...result.filter((repo) => !seen.has(repo.fullName))];
        });
      })
      .catch(() => undefined)
      .finally(() => {
        if (!cancelled) setReposLoaded(true);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const filteredRepos = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return repos;
    return repos.filter((repo) => repo.fullName.toLowerCase().includes(q));
  }, [repos, search]);

  const toggleRepo = (id: string) => {
    setSelectedRepoIds((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else if (next.size < 50) next.add(id);
      return next;
    });
  };

  const continueToTemplates = () => {
    if (selectedRepoIds.size === 0) {
      setError('Select a repository to continue.');
      return;
    }
    setError(null);
    setPickerOpen(true);
  };

  const createProject = async (template: ProjectTemplate) => {
    setCreating(true);
    setError(null);
    try {
      const repositories = repos.filter((repo) => selectedRepoIds.has(repo.id));
      const project = await createCloudProject({
        name: template.name,
        description: template.description,
        goal: template.prompt,
        icon: template.icon,
        color: template.color,
        template_id: template.id,
        autonomy: 'supervised',
        repositories,
      });
      setPickerOpen(false);
      navigate(`/projects/${encodeURIComponent(project.id)}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
      setPickerOpen(false);
    } finally {
      setCreating(false);
    }
  };

  const single = selectedRepoIds.size === 1;

  return (
    <div className="flex h-full min-h-0 flex-col">
      <header className="flex shrink-0 items-center justify-between gap-3 border-b border-muted px-4 py-3">
        <h1 className="text-title-medium font-semibold text-default">Cloud Projects</h1>
        <span className="text-body-small text-muted">Choose where to start.</span>
      </header>
      <div className="mx-auto flex w-full max-w-4xl flex-1 flex-col gap-4 overflow-y-auto p-6">
        <div className="flex min-w-0 flex-col gap-1">
          <h2 className="text-title-medium font-semibold text-default">
            {single ? 'Which repository would you like to work on?' : 'Which repositories would you like to work on?'}
          </h2>
          <span className="text-body-small text-muted">{single ? 'Choose one repository' : 'Choose one or more repositories'}</span>
        </div>
        <input
          type="search"
          aria-label="Search GitHub repositories"
          placeholder="Search for a GitHub repository by owner or name."
          className="rounded-medium border border-default bg-default px-3 py-2 text-body-ui text-default"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
        />
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-body-small font-medium text-muted">{reposLoaded ? 'Suggested repositories' : 'Repositories'}</span>
          <button type="button" className="rounded-medium border border-default px-3 py-1.5 text-body-ui text-default hover:bg-muted">
            Create new repository...
          </button>
        </div>
        {filteredRepos.length === 0 ? (
          <p className="rounded-medium border border-muted p-4 text-body-small text-muted">No repositories found. Try another owner or repository name.</p>
        ) : (
          <div className="flex min-w-0 flex-col divide-y divide-muted rounded-medium border border-muted">
            {filteredRepos.map((repo) => {
              const checked = selectedRepoIds.has(repo.id);
              return (
                <label key={repo.id} className="flex min-h-12 min-w-0 cursor-pointer items-center gap-3 px-4 py-3">
                  <input type="checkbox" checked={checked} onChange={() => toggleRepo(repo.id)} />
                  <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                    <span className="min-w-0 truncate text-body-ui font-medium text-default">{repo.fullName}</span>
                    <span className="text-body-small text-muted">
                      {repo.defaultBranch ?? 'main'}
                      {repo.private ? ' · Private' : ''}
                    </span>
                  </span>
                </label>
              );
            })}
          </div>
        )}
        {error ? <p className="text-body-small text-danger">{error}</p> : null}
        <div className="flex items-center gap-2">
          <button
            type="button"
            className="rounded-medium bg-button-primary-rest px-3 py-2 text-body-ui font-medium text-default disabled:opacity-50"
            onClick={continueToTemplates}
            disabled={creating}
          >
            Continue
          </button>
          <span className="text-body-small text-muted">{selectedRepoIds.size > 0 ? `${selectedRepoIds.size} selected` : 'Select a repository to continue.'}</span>
        </div>
      </div>
      <TemplatePickerDialog
        open={pickerOpen}
        onClose={() => setPickerOpen(false)}
        onSelect={(template) => {
          setSelectedTemplate(template);
          void createProject(template);
        }}
      />
      {selectedTemplate && creating ? <span className="sr-only">Creating the project</span> : null}
    </div>
  );
}

export function CloudProjectsView({ repo, agent }: CloudProjectsViewProps) {
  if (repo === 'shared' && agent) return <SharedProjectView projectId={agent} />;
  if (repo === 'projects' && agent) return <ProjectShellView projectId={agent} />;
  if (repo === 'new' && !agent) return <CloudProjectCreateView />;
  return <Navigate to="/new" replace />;
}

export function TemplateBadge({ template }: { template: ProjectTemplate }) {
  return <span className={cx('rounded-full border border-muted px-2 py-0.5 text-caption text-muted')}>{template.name}</span>;
}
