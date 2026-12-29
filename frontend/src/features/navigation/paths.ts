export const OWNER_ROUTE_PATTERN = 'owners/github/:accountId/:owner';
export const SOFTWARE_FACTORY_BASE_PATTERN = '/software-factories/:automationId';
export const SOFTWARE_FACTORY_OVERVIEW_PATTERN = '/software-factories/:automationId/overview';
export const SOFTWARE_FACTORY_RUNS_PATTERN = '/software-factories/:automationId/runs';
export const SOFTWARE_FACTORY_CONFIGURATION_PATTERN = '/software-factories/:automationId/configuration';
export const APP_CANVAS_PATTERN = '/app-canvases/:instanceId';
export const APP_CANVAS_BUILTIN_PATTERN = '/app-canvases/builtin/:instanceId';
export const CANVAS_WINDOW_PATTERN = '/canvas-window/:instanceId';
export const MY_COPILOT_ROUTE = '/my-copilot';

export interface RepositoryRef {
  owner: string;
  repo: string;
}

export type SoftwareFactoryTab = 'overview' | 'runs' | 'configuration' | 'results' | 'improvement' | 'assessment';

function encodeSegment(value: string): string {
  return encodeURIComponent(value);
}

function joinSegments(...segments: Array<string | null | undefined>): string {
  const parts = segments
    .filter((segment): segment is string => typeof segment === 'string' && segment.length > 0)
    .flatMap((segment) => segment.split('/'))
    .filter(Boolean);
  return parts.length === 0 ? '/' : `/${parts.join('/')}`;
}

export function homePath(): string {
  return '/';
}

export function onboardingPath(): string {
  return '/onboarding';
}

export function chatPath(chatId?: string | null): string {
  return chatId ? joinSegments('chats', encodeSegment(chatId)) : '/chats';
}

export function newSessionPath(): string {
  return '/new';
}

export function workspacePath(workspaceId?: string | null): string {
  return workspaceId ? joinSegments('workspaces', encodeSegment(workspaceId)) : '/workspaces';
}

export function spacePath(spaceId?: string | null): string {
  return spaceId ? joinSegments('spaces', encodeSegment(spaceId)) : '/spaces';
}

export function ownerProfilePath(accountId: string, owner: string): string {
  return `/owners/github/${encodeSegment(accountId)}/${encodeSegment(owner)}`;
}

export function repositoryProjectPath(projectId: string, section = 'code', filePath?: string, ref?: string): string {
  const base = joinSegments('repositories', encodeSegment(projectId), section);
  const filePart = filePath ? `/${filePath.split('/').map(encodeSegment).join('/')}` : '';
  const query = ref ? `?${new URLSearchParams({ ref }).toString()}` : '';
  return `${base}${filePart}${query}`;
}

export function githubRepositoryPath(accountId: string, owner: string, repo: string): string {
  return `/repositories/github/${encodeSegment(accountId)}/${encodeSegment(owner)}/${encodeSegment(repo)}`;
}

export function githubRepositorySectionPath(
  accountId: string,
  owner: string,
  repo: string,
  section = 'pulls',
): string {
  return `${githubRepositoryPath(accountId, owner, repo)}/${encodeSegment(section)}`;
}

export function repositoryPath(owner: string, repo: string, section?: string): string {
  const base = joinSegments(encodeSegment(owner), encodeSegment(repo));
  return section ? joinSegments(base, section) : base;
}

export function repositoryCodePath(owner: string, repo: string, filePath?: string): string {
  const base = joinSegments('code', owner ? encodeSegment(owner) : null, repo ? encodeSegment(repo) : null);
  return filePath ? `${base}/${filePath.split('/').map(encodeSegment).join('/')}` : base;
}

export function repositoryCommitsPath(owner: string, repo: string): string {
  return repositoryPath(owner, repo, 'commits');
}

export function repositoryCommitPath(owner: string, repo: string, sha: string): string {
  return repositoryPath(owner, repo, `commits/${encodeSegment(sha)}`);
}

export function repositoryPullsPath(owner: string, repo: string): string {
  return repositoryPath(owner, repo, 'pulls');
}

export function repositoryPullPath(owner: string, repo: string, number: number | string, suffix = ''): string {
  const base = repositoryPath(owner, repo, `pulls/${encodeSegment(String(number))}`);
  return suffix ? joinSegments(base, suffix) : base;
}

export function repositoryIssuesPath(owner: string, repo: string): string {
  return repositoryPath(owner, repo, 'issues');
}

export function repositoryIssuePath(owner: string, repo: string, number: number | string): string {
  return repositoryPath(owner, repo, `issues/${encodeSegment(String(number))}`);
}

export function repositorySecurityPath(owner: string, repo: string): string {
  return repositoryPath(owner, repo, 'security');
}

export function repositoryPulsePath(owner: string, repo: string): string {
  return repositoryPath(owner, repo, 'pulse');
}

export function repositoryGroupPath(owner: string, repo: string, groupId: string): string {
  return repositoryPath(owner, repo, `groups/${encodeSegment(groupId)}`);
}

export function pullRequestPath(number: number | string, suffix = ''): string {
  const base = joinSegments('pulls', encodeSegment(String(number)));
  return suffix ? joinSegments(base, suffix) : base;
}

export function issuePath(number: number | string): string {
  return joinSegments('issues', encodeSegment(String(number)));
}

export function pullRequestsPath(): string {
  return '/pulls';
}

export function issuesPath(): string {
  return '/issues';
}

export function workflowsPath(): string {
  return '/workflows';
}

export function accountSettingsPath(): string {
  return '/settings/account';
}

export function customizePath(): string {
  return '/customize';
}

export function cloudProjectsPath(repo?: string | null, agent?: string | null): string {
  const base = '/cloud-projects';
  if (!repo) return base;
  return agent ? `${base}/${encodeSegment(repo)}/${encodeSegment(agent)}` : `${base}/${encodeSegment(repo)}`;
}

export function cloudProjectDetailPath(projectId: string): string {
  return `/cloud-projects/projects/${encodeSegment(projectId)}`;
}

export function cloudWorkflowPath(workflowId: string, runId?: string | null): string {
  const base = joinSegments('cloud', encodeSegment(workflowId));
  return runId ? joinSegments(base, encodeSegment(runId)) : base;
}

export function softwareFactoryPath(automationId: string, tab: SoftwareFactoryTab = 'runs'): string {
  const base = joinSegments('software-factories', encodeSegment(automationId));
  if (tab === 'overview') return `${base}/overview`;
  if (tab === 'configuration') return `${base}/configuration`;
  if (tab === 'results' || tab === 'assessment') return `${base}/results`;
  if (tab === 'improvement') return `${base}/improvement`;
  return `${base}/runs`;
}

export function softwareFactoryBasePath(automationId: string): string {
  return joinSegments('software-factories', encodeSegment(automationId));
}

export function softwareFactoryDraftPath(draftId: string): string {
  return joinSegments('software-factories', 'drafts', encodeSegment(draftId));
}

export function workflowPath(taskId?: string | null): string {
  return taskId ? joinSegments('workflows', encodeSegment(taskId)) : '/workflows';
}

export function workflowRunPath(taskId: string, runId?: string | null): string {
  const base = joinSegments('workflows', encodeSegment(taskId));
  return runId ? joinSegments(base, encodeSegment(runId)) : base;
}

export function workflowRunGlobalPath(runId: string): string {
  return joinSegments('workflow-runs', encodeSegment(runId));
}

export function projectPath(projectId: string): string {
  return joinSegments('projects', encodeSegment(projectId));
}

export function takeoffPath(projectId?: string | null): string {
  return projectId ? joinSegments('takeoff', encodeSegment(projectId)) : '/takeoff';
}

export function dashboardPath(tabId?: string | null): string {
  return tabId ? joinSegments('dashboards', encodeSegment(tabId)) : '/dashboard';
}

export function dreamingPath(accountId: string, scope: string, runId: string): string {
  return joinSegments('dreaming', encodeSegment(accountId), encodeSegment(scope), encodeSegment(runId));
}

export function groupPath(owner: string, repo: string, groupId: string): string {
  return joinSegments('groups', encodeSegment(owner), encodeSegment(repo), encodeSegment(groupId));
}

export function previewRepositoryPath(name: string): string {
  return joinSegments('preview-repositories', encodeSegment(name));
}

export function searchPath(): string {
  return '/search';
}

export function appCanvasPath(instanceId: string): string {
  return `/app-canvases/${encodeSegment(instanceId)}`;
}

export function appCanvasBuiltinPath(instanceId: string): string {
  return `/app-canvases/builtin/${encodeSegment(instanceId)}`;
}

export function canvasWindowPath(instanceId: string): string {
  return `/canvas-window/${encodeSegment(instanceId)}`;
}

export function isCanvasWindowPath(pathname: string): boolean {
  return /^\/canvas-window\/[^/]+\/?$/.test(pathname);
}

export function appCanvasHeadingId(instanceId: string): string {
  return `app-canvas-heading-${instanceId}`;
}

export function myCopilotPath(): string {
  return MY_COPILOT_ROUTE;
}

export function isAbsoluteWorkspacePath(value: string): boolean {
  return value.startsWith('/') || value.startsWith('\\\\') || /^[A-Za-z]:[\\/]/.test(value);
}

export function joinWorkspaceFilePath(root: string, relative: string): string {
  const separator = root.includes('\\') ? '\\' : '/';
  const normalizedRelative = separator === '\\' ? relative.replace(/\//g, '\\') : relative;
  const normalizedRoot = root.replace(/[/\\]$/, '');
  return `${normalizedRoot}${separator}${normalizedRelative}`;
}

function normalizeRelativeFilePath(input: string, windowsPath: boolean, preserveWhitespace: boolean): string | null {
  const trimmed = preserveWhitespace ? input : input.trim();
  const normalized = windowsPath ? trimmed.replace(/[\\/]+/g, '/') : trimmed.replace(/\/+/g, '/');
  let candidate = normalized;
  while (candidate.startsWith('./')) candidate = candidate.slice(2);
  if (!candidate || candidate.startsWith('/')) return null;
  if (windowsPath && /^[A-Za-z]:/.test(candidate)) return null;
  if (candidate.split('/').some((part) => !part || part === '.' || part === '..')) return null;
  return candidate;
}

export function resolveWorkspaceRelativePath(root: string | undefined | null, input: string, preserveWhitespace = false): string | null {
  const candidate = preserveWhitespace ? input : input.trim();
  if (!candidate.trim()) return null;
  if (!isAbsoluteWorkspacePath(candidate)) {
    const trimmedRoot = root?.trim() ?? '';
    const windowsRoot = /^[A-Za-z]:[\\/]/.test(trimmedRoot) || trimmedRoot.startsWith('\\\\');
    return normalizeRelativeFilePath(candidate, windowsRoot, preserveWhitespace);
  }
  if (!root?.trim()) return null;
  const trimmedRoot = root.trim();
  const windowsPath =
    /^[A-Za-z]:[\\/]/.test(trimmedRoot) ||
    /^[A-Za-z]:[\\/]/.test(candidate) ||
    trimmedRoot.startsWith('\\\\') ||
    candidate.startsWith('\\\\');
  const normalize = (value: string) => (windowsPath ? value.replace(/[\\/]+/g, '/') : value.replace(/\/+/g, '/'));
  const normalizedRoot = normalize(trimmedRoot).replace(/\/+$/, '');
  let normalizedCandidate = normalize(candidate);
  if (/^[A-Za-z]:(?:\/|$)/.test(normalizedRoot) && /^\/[A-Za-z]:\//.test(normalizedCandidate)) {
    normalizedCandidate = normalizedCandidate.slice(1);
  }
  const rootComparable = windowsPath ? normalizedRoot.toLowerCase() : normalizedRoot;
  const candidateComparable = windowsPath ? normalizedCandidate.toLowerCase() : normalizedCandidate;
  const baseComparable = rootComparable === '' ? '/' : `${rootComparable.replace(/\/+$/, '')}/`;
  if (!candidateComparable.startsWith(baseComparable)) return null;
  const offset = normalizedRoot === '/' ? 1 : normalizedRoot.length + 1;
  return normalizeRelativeFilePath(normalizedCandidate.slice(offset), windowsPath, preserveWhitespace);
}
