import { commitSha, daysAgo, hoursAgo } from './helpers';
import type { MockWorkflow, MockWorkflowRun } from './types';

export function createWorkflowsMock(): MockWorkflow[] {
  return [
    {
      id: 'wf-ci',
      name: 'CI — Typecheck & Tests',
      description: '在每次 push 与 PR 上运行类型检查和单元测试。',
      trigger: 'pull_request',
      schedule: null,
      repoId: 'repo-1t-code',
      enabled: true,
      steps: [
        { id: 'wf-ci-1', name: 'Checkout', action: 'checkout', timeoutSeconds: 60 },
        { id: 'wf-ci-2', name: 'Setup Node', action: 'setup-node', command: 'node --version', timeoutSeconds: 120 },
        { id: 'wf-ci-3', name: 'Typecheck', action: 'run-tests', command: 'npm run typecheck', timeoutSeconds: 300 },
        { id: 'wf-ci-4', name: 'Unit tests', action: 'run-tests', command: 'npm run test', timeoutSeconds: 600 },
        { id: 'wf-ci-5', name: 'Notify', action: 'notify', command: 'post summary to PR', timeoutSeconds: 30 },
      ],
      lastRunAt: hoursAgo(2),
      createdAt: daysAgo(45, 3),
    },
    {
      id: 'wf-nightly',
      name: 'Nightly regression',
      description: '每晚运行端到端浏览器检查与视觉回归。',
      trigger: 'schedule',
      schedule: '0 2 * * *',
      repoId: 'repo-1t-code',
      enabled: true,
      steps: [
        { id: 'wf-nightly-1', name: 'Checkout', action: 'checkout', timeoutSeconds: 60 },
        { id: 'wf-nightly-2', name: 'Build', action: 'build', command: 'npm run build', timeoutSeconds: 600 },
        { id: 'wf-nightly-3', name: 'E2E checks', action: 'run-tests', command: 'npm run test:e2e', timeoutSeconds: 900 },
      ],
      lastRunAt: hoursAgo(7),
      createdAt: daysAgo(30, 1),
    },
    {
      id: 'wf-release',
      name: 'Release desktop build',
      description: '手动触发：构建桌面端产物、生成变更日志并发布草稿。',
      trigger: 'manual',
      schedule: null,
      repoId: 'repo-1t-code',
      enabled: false,
      steps: [
        { id: 'wf-release-1', name: 'Checkout', action: 'checkout', timeoutSeconds: 60 },
        { id: 'wf-release-2', name: 'Build', action: 'build', command: 'npm run build', timeoutSeconds: 900 },
        { id: 'wf-release-3', name: 'Review notes', action: 'review', command: 'draft release notes', timeoutSeconds: 120 },
        { id: 'wf-release-4', name: 'Deploy', action: 'deploy', command: 'publish draft', timeoutSeconds: 300 },
      ],
      lastRunAt: daysAgo(6, 2),
      createdAt: daysAgo(12, 4),
    },
  ];
}

export function createWorkflowRunsMock(): MockWorkflowRun[] {
  return [
    {
      id: 'run-ci-118',
      workflowId: 'wf-ci',
      status: 'running',
      trigger: 'pull_request',
      commitSha: commitSha('pr-101'),
      startedAt: hoursAgo(0.5),
      finishedAt: null,
      durationMs: null,
      log: [
        '[run] PR #101 stream assistant replies over WebSocket',
        '[checkout] HEAD at feat/session-streaming',
        '[setup-node] v24.0.0',
        '[typecheck] passed in 58s',
        '[unit-tests] running 142 tests…',
      ],
    },
    {
      id: 'run-ci-117',
      workflowId: 'wf-ci',
      status: 'failure',
      trigger: 'pull_request',
      commitSha: commitSha('pr-102'),
      startedAt: hoursAgo(6),
      finishedAt: hoursAgo(5.85),
      durationMs: 540000,
      log: [
        '[run] PR #102 keep terminal tabs alive across split changes',
        '[checkout] HEAD at fix/terminal-remount',
        '[typecheck] passed in 54s',
        '[unit-tests] FAIL panels/TerminalPane > keeps pty handle on resize',
        '[unit-tests] expected 1, received 2 disposed handles',
      ],
    },
    {
      id: 'run-nightly-29',
      workflowId: 'wf-nightly',
      status: 'success',
      trigger: 'schedule',
      commitSha: commitSha('nightly-2026-12-29'),
      startedAt: hoursAgo(7),
      finishedAt: hoursAgo(6.93),
      durationMs: 252000,
      log: [
        '[run] Nightly regression 2026-12-29',
        '[build] 1842 modules transformed in 31.4s',
        '[e2e] 24 specs passed',
        '[e2e] 0 flaky',
      ],
    },
    {
      id: 'run-release-004',
      workflowId: 'wf-release',
      status: 'cancelled',
      trigger: 'manual',
      commitSha: commitSha('release-0.4.0-rc.2'),
      startedAt: daysAgo(6, 2),
      finishedAt: daysAgo(6, 1.9),
      durationMs: 360000,
      log: [
        '[run] Release desktop build 0.4.0-rc.2',
        '[build] started',
        '[run] cancelled by octocat — waiting on signing keys',
      ],
    },
  ];
}
