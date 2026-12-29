import { daysAgo, hoursAgo } from './helpers';
import type { MockWorkspace } from './types';

export function createWorkspacesMock(): MockWorkspace[] {
  return [
    {
      id: 'ws-hello-world-main',
      repoId: 'repo-hello-world',
      name: 'hello-world',
      branch: 'main',
      path: 'C:\\Users\\octocat\\repos\\hello-world',
      status: 'clean',
      ahead: 0,
      behind: 0,
      changes: { added: 0, modified: 0, deleted: 0 },
      layout: { sidebarWidth: 280, panel: 'chat', splitRatio: 0.45 },
      createdAt: daysAgo(120, 2),
      lastOpenedAt: hoursAgo(6),
    },
    {
      id: 'ws-spoon-knife-pages',
      repoId: 'repo-spoon-knife',
      name: 'Spoon-Knife',
      branch: 'pages-demo',
      path: 'C:\\Users\\octocat\\repos\\Spoon-Knife',
      status: 'dirty',
      ahead: 2,
      behind: 1,
      changes: { added: 1, modified: 3, deleted: 0 },
      layout: { sidebarWidth: 300, panel: 'editor', splitRatio: 0.6 },
      createdAt: daysAgo(64, 5),
      lastOpenedAt: daysAgo(1, 3),
    },
    {
      id: 'ws-1t-code-docs',
      repoId: 'repo-1t-code',
      name: '1t-code',
      branch: 'feature/mock-seed',
      path: '/workspaces/1t-code',
      status: 'dirty',
      ahead: 3,
      behind: 0,
      changes: { added: 4, modified: 7, deleted: 1 },
      layout: { sidebarWidth: 320, panel: 'terminal', splitRatio: 0.55 },
      createdAt: daysAgo(18, 1),
      lastOpenedAt: hoursAgo(1),
    },
  ];
}
