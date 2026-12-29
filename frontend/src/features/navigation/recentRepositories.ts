const RECENT_REPOSITORIES_STORAGE_KEY = 'copilot-rebuild.recentRepositories';
const MAX_RECENT_REPOSITORIES = 10;

export interface RecentRepository {
  owner: string;
  repo: string;
  visitedAt: string;
}

const RESERVED_TOP_SEGMENTS = new Set([
  'onboarding',
  'new',
  'chats',
  'workspaces',
  'spaces',
  'recent',
  'pulls',
  'issues',
  'commits',
  'code',
  'mywork',
  'inbox',
  'extensions',
  'pulse',
  'security',
  'activity',
  'grid',
  'health',
  'templates',
  'workflows',
  'cloud',
  'cloud-projects',
  'software-factories',
  'projects',
  'takeoff',
  'dashboards',
  'dashboard',
  'dreaming',
  'groups',
  'preview-repositories',
  'search',
  'workflow-runs',
  'owners',
  'repositories',
  'my-copilot',
  'settings',
  'customize',
  'app-canvases',
  'canvas-window',
]);

const REPO_SEGMENT_PATTERN = /^[A-Za-z0-9_.-]+$/;

function isValidRepoSegment(segment: string): boolean {
  return REPO_SEGMENT_PATTERN.test(segment) && segment !== '.' && segment !== '..';
}

export function extractGithubRepoFromPath(pathname: string): { owner: string; repo: string } | null {
  const segments = pathname.split('/').filter(Boolean);
  if (segments.length < 2) return null;
  const [owner, repo] = segments;
  if (RESERVED_TOP_SEGMENTS.has(owner)) return null;
  if (!isValidRepoSegment(owner) || !isValidRepoSegment(repo)) return null;
  return { owner, repo };
}

function readRepositories(): RecentRepository[] {
  if (typeof localStorage === 'undefined') return [];
  try {
    const raw = localStorage.getItem(RECENT_REPOSITORIES_STORAGE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const items: RecentRepository[] = [];
    for (const entry of parsed) {
      if (!entry || typeof entry !== 'object') continue;
      const record = entry as Record<string, unknown>;
      if (typeof record.owner !== 'string' || typeof record.repo !== 'string') continue;
      items.push({
        owner: record.owner,
        repo: record.repo,
        visitedAt: typeof record.visitedAt === 'string' ? record.visitedAt : new Date(0).toISOString(),
      });
    }
    return items;
  } catch {
    return [];
  }
}

export function loadRecentRepositories(): RecentRepository[] {
  return readRepositories();
}

export function recordRecentRepository(owner: string, repo: string): void {
  if (typeof localStorage === 'undefined') return;
  const existing = readRepositories().filter((entry) => !(entry.owner === owner && entry.repo === repo));
  const next: RecentRepository[] = [{ owner, repo, visitedAt: new Date().toISOString() }, ...existing].slice(
    0,
    MAX_RECENT_REPOSITORIES,
  );
  try {
    localStorage.setItem(RECENT_REPOSITORIES_STORAGE_KEY, JSON.stringify(next));
  } catch {
    return;
  }
}
