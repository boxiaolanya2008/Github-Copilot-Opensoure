export const PATHS = {
  home: '/',
  signIn: '/sign-in',
  onboarding: '/onboarding',
  getStarted: '/get-started',
  newSession: '/new',
  chats: '/chats',
  chatDetail: (chatId: string) => `/chats/${encodeURIComponent(chatId)}`,
  myCopilot: '/my-copilot',
  grid: '/grid',
  workspaces: '/workspaces',
  workspaceDetail: (workspaceId: string) => `/workspaces/${encodeURIComponent(workspaceId)}`,
  spaces: '/spaces',
  spaceDetail: (spaceId: string) => `/spaces/${encodeURIComponent(spaceId)}`,
  recent: '/recent',
  search: '/search',
  pulls: '/pulls',
  pullDetail: (number: string | number) => `/pulls/${number}`,
  issues: '/issues',
  issueDetail: (number: string | number) => `/issues/${number}`,
  myWork: '/mywork',
  inbox: '/inbox',
  commits: '/commits',
  commitDetail: (sha: string) => `/commits/${encodeURIComponent(sha)}`,
  code: '/code',
  group: (owner: string, repo: string, groupId: string) =>
    `/groups/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/${encodeURIComponent(groupId)}`,
  previewRepositories: (name: string) => `/preview-repositories/${encodeURIComponent(name)}`,
  repository: (owner: string, repo: string) => `/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}`,
  repositoryCode: (owner: string, repo: string) => `/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/code`,
  repositoryCommits: (owner: string, repo: string) => `/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/commits`,
  repositoryCommit: (owner: string, repo: string, sha: string) =>
    `/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/commits/${encodeURIComponent(sha)}`,
  repositoryPulls: (owner: string, repo: string) => `/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/pulls`,
  repositoryIssues: (owner: string, repo: string) => `/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/issues`,
  repositorySecurity: (owner: string, repo: string) => `/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/security`,
  repositoryPulse: (owner: string, repo: string) => `/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/pulse`,
  repositoryGroup: (owner: string, repo: string, groupId: string) =>
    `/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/groups/${encodeURIComponent(groupId)}`,
  extensions: '/extensions',
  activity: '/activity',
  pulse: '/pulse',
  security: '/security',
  health: '/health',
  dashboard: '/dashboard',
  dashboardTab: (dashboardTabId: string) => `/dashboards/${encodeURIComponent(dashboardTabId)}`,
  templates: '/templates',
  workflows: '/workflows',
  cloudProjects: '/cloud-projects',
  cloudProject: (repo?: string, agent?: string) =>
    repo
      ? agent
        ? `/cloud-projects/${encodeURIComponent(repo)}/${encodeURIComponent(agent)}`
        : `/cloud-projects/${encodeURIComponent(repo)}`
      : '/cloud-projects',
  cloudWorkflow: (workflowId: string, runId?: string) =>
    runId
      ? `/cloud/${encodeURIComponent(workflowId)}/${encodeURIComponent(runId)}`
      : `/cloud/${encodeURIComponent(workflowId)}`,
  softwareFactories: '/software-factories',
  project: (projectId: string) => `/projects/${encodeURIComponent(projectId)}`,
  takeoff: '/takeoff',
  takeoffProject: (projectId: string) => `/takeoff/${encodeURIComponent(projectId)}`,
  dreaming: (accountId: string, scope: string, runId: string) =>
    `/dreaming/${encodeURIComponent(accountId)}/${encodeURIComponent(scope)}/${encodeURIComponent(runId)}`,
  settings: '/settings',
  appCanvas: (instanceId: string) => `/app-canvases/${encodeURIComponent(instanceId)}`,
  builtinCanvas: (instanceId: string) => `/app-canvases/builtin/${encodeURIComponent(instanceId)}`,
  canvasWindow: (instanceId: string) => `/canvas-window/${encodeURIComponent(instanceId)}`,
  owner: (accountId: string, owner: string) =>
    `/owners/github/${encodeURIComponent(accountId)}/${encodeURIComponent(owner)}`,
} as const;

export const PUBLIC_PATHS = [PATHS.signIn, PATHS.onboarding] as const;

export const APP_CANVAS_PATH_PATTERNS = [
  '/app-canvases/:instanceId',
  '/app-canvases/builtin/:instanceId',
  '/canvas-window/:instanceId',
] as const;

export const OWNER_PATH_PATTERN = 'owners/github/:accountId/:owner';

export const CLOUD_ROUTE_PATTERNS = {
  cloudProjects: 'cloud-projects/:repo?/:agent?',
  cloudWorkflow: 'cloud/:workflowId/:runId?',
  softwareFactories: 'software-factories/*',
  project: 'projects/:projectId',
  takeoff: 'takeoff/:projectId?',
  dreaming: 'dreaming/:accountId/:scope/:runId',
} as const;

export const REPOSITORY_PATH_PATTERNS = {
  local: 'repositories/:projectId',
  remote: 'repositories/github/:accountId/:owner/:repo',
  providerPulls: 'repositories/:projectId/provider-pulls',
} as const;
