import { avatarUrl, between, createSeededRandom, daysAgo, hoursAgo } from './helpers';
import type {
  MockAchievement,
  MockActivityEntry,
  MockContributor,
  MockDailyStat,
  MockMonthlyStat,
  MockSecurityAlert,
  MockWeeklyStats,
  MockYearInReview,
} from './types';

const WEEK_DATES = [
  '2026-12-22',
  '2026-12-23',
  '2026-12-24',
  '2026-12-25',
  '2026-12-26',
  '2026-12-27',
  '2026-12-28',
];

export function createWeeklyStatsMock(): MockWeeklyStats {
  const random = createSeededRandom('weekly-stats-2026-w52');
  const daily: MockDailyStat[] = WEEK_DATES.map((date, index) => {
    const isWeekend = index >= 5;
    const sessions = isWeekend ? between(random, 0, 2) : between(random, 3, 9);
    const messages = sessions === 0 ? 0 : sessions * between(random, 3, 8);
    return {
      date,
      sessions,
      messages,
      additions: sessions === 0 ? 0 : between(random, 40, 460),
      deletions: sessions === 0 ? 0 : between(random, 10, 180),
      reviews: isWeekend ? 0 : between(random, 0, 4),
    };
  });
  return {
    weekStart: WEEK_DATES[0],
    weekEnd: WEEK_DATES[WEEK_DATES.length - 1],
    sessionsStarted: daily.reduce((sum, item) => sum + item.sessions, 0),
    messagesSent: daily.reduce((sum, item) => sum + item.messages, 0),
    linesAdded: daily.reduce((sum, item) => sum + item.additions, 0),
    linesRemoved: daily.reduce((sum, item) => sum + item.deletions, 0),
    pullRequestsMerged: 4,
    reviewsCompleted: daily.reduce((sum, item) => sum + item.reviews, 0),
    activeDays: daily.filter((item) => item.sessions > 0).length,
    currentStreakDays: 6,
    daily,
  };
}

export function createYearInReviewMock(): MockYearInReview {
  const random = createSeededRandom('year-in-review-2026');
  const monthLabels = ['2026-01', '2026-02', '2026-03', '2026-04', '2026-05', '2026-06', '2026-07', '2026-08', '2026-09', '2026-10', '2026-11', '2026-12'];
  const monthly: MockMonthlyStat[] = monthLabels.map((month, index) => ({
    month,
    sessions: between(random, 18, 64) + (index >= 9 ? 12 : 0),
    mergedPullRequests: between(random, 2, 11),
  }));
  const achievements: MockAchievement[] = [
    {
      id: 'ach-first-light',
      title: 'First Light',
      description: '完成了第一个 Copilot 会话并合并了第一个 PR。',
      unlockedAt: '2026-01-08T10:12:00.000Z',
      icon: 'sunrise',
    },
    {
      id: 'ach-unit-tester',
      title: 'Test Whisperer',
      description: '一年内通过会话生成并运行了超过 100 组单元测试。',
      unlockedAt: '2026-05-19T16:40:00.000Z',
      icon: 'flask-conical',
    },
    {
      id: 'ach-night-owl',
      title: 'Night Owl',
      description: '在 20 个午夜之后提交了仍然通过 CI 的改动。',
      unlockedAt: '2026-08-02T23:58:00.000Z',
      icon: 'moon',
    },
    {
      id: 'ach-polyglot',
      title: 'Polyglot',
      description: '在 TypeScript、HTML 与 Python 项目中使用 Copilot 完成改动。',
      unlockedAt: '2026-10-14T09:05:00.000Z',
      icon: 'languages',
    },
    {
      id: 'ach-streak-14',
      title: 'Two Week Streak',
      description: '连续 14 天每天至少开启一次会话。',
      unlockedAt: null,
      icon: 'flame',
    },
  ];
  return {
    year: 2026,
    totalSessions: monthly.reduce((sum, item) => sum + item.sessions, 0),
    totalMessages: 12840,
    linesShipped: 48215,
    pullRequestsMerged: monthly.reduce((sum, item) => sum + item.mergedPullRequests, 0),
    reposTouched: 3,
    topLanguage: 'TypeScript',
    topModel: 'GPT-5.5',
    longestStreakDays: 21,
    achievements,
    monthly,
  };
}

export function createActivityFeedMock(): MockActivityEntry[] {
  return [
    { id: 'act-01', kind: 'session', actor: 'octocat', title: '会话 “还原 PR 详情页的检查列表” 正在运行', repoId: 'repo-1t-code', createdAt: hoursAgo(1) },
    { id: 'act-02', kind: 'pull-request', actor: 'octocat', title: 'pushes 2 commits to feat/session-streaming', repoId: 'repo-1t-code', createdAt: hoursAgo(2) },
    { id: 'act-03', kind: 'review', actor: 'mona', title: 'requested changes on #106 Fix pages-demo base path', repoId: 'repo-spoon-knife', createdAt: daysAgo(1, 5) },
    { id: 'act-04', kind: 'issue', actor: 'security-bot', title: 'opened #205 升级 markdown 渲染器以修复 XSS 风险', repoId: 'repo-1t-code', createdAt: daysAgo(2, 4) },
    { id: 'act-05', kind: 'pull-request', actor: 'mona', title: 'opened #102 fix(workspaces): keep terminal tabs alive', repoId: 'repo-1t-code', createdAt: daysAgo(1, 6) },
    { id: 'act-06', kind: 'commit', actor: 'octocat', title: '3 commits to docs/mock-seed', repoId: 'repo-1t-code', createdAt: daysAgo(3, 2) },
    { id: 'act-07', kind: 'pull-request', actor: 'octocat', title: 'merged #103 补充 Mock 种子数据说明', repoId: 'repo-1t-code', createdAt: daysAgo(4, 4) },
    { id: 'act-08', kind: 'session', actor: 'octocat', title: 'completed session “Generate unit tests for seed factories”', repoId: 'repo-1t-code', createdAt: daysAgo(4, 1) },
    { id: 'act-09', kind: 'issue', actor: 'masond', title: 'opened #203 Extension marketplace 搜索忽略大小写', repoId: 'repo-1t-code', createdAt: daysAgo(4, 1) },
    { id: 'act-10', kind: 'release', actor: 'github-actions', title: 'published pre-release v0.4.0-rc.2', repoId: 'repo-1t-code', createdAt: daysAgo(6, 1) },
    { id: 'act-11', kind: 'review', actor: 'octocat', title: 'approved #104 Add Copilot setup steps for contributors', repoId: 'repo-hello-world', createdAt: daysAgo(1, 2) },
    { id: 'act-12', kind: 'issue', actor: 'mona', title: 'opened #208 请问如何为演示页面添加自定义样式？', repoId: 'repo-spoon-knife', createdAt: daysAgo(3, 3) },
    { id: 'act-13', kind: 'commit', actor: 'mona', title: 'pushed 1 commit to copilot-setup', repoId: 'repo-hello-world', createdAt: daysAgo(3, 5) },
    { id: 'act-14', kind: 'session', actor: 'octocat', title: 'failed session “排查 SQLite 种子数据写入顺序”', repoId: 'repo-1t-code', createdAt: daysAgo(3, 2) },
  ];
}

export function createSecurityAlertsMock(): MockSecurityAlert[] {
  return [
    {
      id: 'alert-01',
      repoId: 'repo-1t-code',
      kind: 'dependabot',
      severity: 'high',
      title: 'markdown-renderer allows HTML injection via unsanitized raw HTML',
      packageName: 'markdown-renderer',
      advisoryId: 'GHSA-2026-4f2a-9c1e',
      state: 'open',
      createdAt: daysAgo(2, 4),
      fixedAt: null,
    },
    {
      id: 'alert-02',
      repoId: 'repo-1t-code',
      kind: 'code-scanning',
      severity: 'medium',
      title: 'Reflected XSS in error page query parameter',
      packageName: null,
      advisoryId: null,
      state: 'open',
      createdAt: daysAgo(5, 1),
      fixedAt: null,
    },
    {
      id: 'alert-03',
      repoId: 'repo-1t-code',
      kind: 'secret-scanning',
      severity: 'critical',
      title: 'GitHub personal access token committed in test fixture',
      packageName: null,
      advisoryId: null,
      state: 'fixed',
      createdAt: daysAgo(12, 6),
      fixedAt: daysAgo(11, 2),
    },
    {
      id: 'alert-04',
      repoId: 'repo-hello-world',
      kind: 'dependabot',
      severity: 'low',
      title: 'Prototype pollution in example dependency',
      packageName: 'demo-utils',
      advisoryId: 'GHSA-2025-a11c-7b20',
      state: 'dismissed',
      createdAt: daysAgo(20, 3),
      fixedAt: null,
    },
    {
      id: 'alert-05',
      repoId: 'repo-1t-code',
      kind: 'dependabot',
      severity: 'medium',
      title: 'ReDoS in URL parser used by link previews',
      packageName: 'link-preview-parser',
      advisoryId: 'GHSA-2026-71d0-3aa9',
      state: 'open',
      createdAt: daysAgo(3, 8),
      fixedAt: null,
    },
  ];
}

export function createContributorsMock(): MockContributor[] {
  return [
    { login: 'octocat', name: 'The Octocat', avatarUrl: avatarUrl('octocat'), role: 'maintainer', contributions: 842, topLanguage: 'TypeScript', repositories: ['repo-1t-code', 'repo-hello-world', 'repo-spoon-knife'] },
    { login: 'mona', name: 'Mona Lisa', avatarUrl: avatarUrl('mona'), role: 'maintainer', contributions: 613, topLanguage: 'TypeScript', repositories: ['repo-1t-code', 'repo-hello-world'] },
    { login: 'masond', name: 'Mason D.', avatarUrl: avatarUrl('masond'), role: 'contributor', contributions: 147, topLanguage: 'CSS', repositories: ['repo-1t-code'] },
    { login: 'hubot', name: 'Hubot', avatarUrl: avatarUrl('hubot'), role: 'bot', contributions: 96, topLanguage: 'TypeScript', repositories: ['repo-1t-code'] },
    { login: 'security-bot', name: 'Security Bot', avatarUrl: avatarUrl('security-bot'), role: 'bot', contributions: 41, topLanguage: 'YAML', repositories: ['repo-1t-code'] },
    { login: 'github-actions', name: 'GitHub Actions', avatarUrl: avatarUrl('github-actions'), role: 'bot', contributions: 38, topLanguage: 'YAML', repositories: ['repo-1t-code', 'repo-hello-world'] },
    { login: 'linusw', name: 'Linus W.', avatarUrl: avatarUrl('linusw'), role: 'contributor', contributions: 29, topLanguage: 'HTML', repositories: ['repo-spoon-knife'] },
    { login: 'copilot-review', name: 'Copilot Review', avatarUrl: avatarUrl('copilot-review'), role: 'bot', contributions: 24, topLanguage: 'TypeScript', repositories: ['repo-1t-code'] },
  ];
}
