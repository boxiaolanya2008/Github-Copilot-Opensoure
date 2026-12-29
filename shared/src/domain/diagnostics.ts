export const APP_VERSION = '0.1.0';

export type ComponentHealthStatus = 'ok' | 'degraded' | 'error' | 'disabled';

export interface HealthComponentState {
  id: string;
  name: string;
  status: ComponentHealthStatus;
  detail: string;
  latencyMs?: number;
}

export type HealthCheckStatus = 'pass' | 'warn' | 'fail';

export interface HealthCheckResult {
  id: string;
  label: string;
  status: HealthCheckStatus;
  detail: string;
  hint?: string;
}

export interface HealthSnapshot {
  status: 'ok' | 'degraded';
  version: string;
  uptimeSec: number;
  generatedAt: string;
  components: HealthComponentState[];
  checks: HealthCheckResult[];
}

export interface DiagnosticsReportSection {
  id: string;
  title: string;
  content: string;
}

export interface DiagnosticsReport {
  generatedAt: string;
  version: string;
  uptimeSec: number;
  health: HealthSnapshot;
  sections: DiagnosticsReportSection[];
  text: string;
  truncated: boolean;
}

export interface UpdateCheckResult {
  currentVersion: string;
  latestVersion: string;
  available: boolean;
  checkedAt: string;
  releaseUrl: string;
  notes: string[];
}

export interface YearActivityRanking {
  name: string;
  sessions: number;
}

export interface YearMonthActivity {
  month: number;
  count: number;
}

export interface YearBusiestDay {
  date: string;
  sessions: number;
}

export interface YearFavoriteHour {
  hour: number;
  tied: boolean;
}

export interface YearFavoriteWeekday {
  weekday: number;
  tied: boolean;
}

export interface YearInReviewStats {
  year: number;
  sessions: number;
  daysWithSessions: number;
  longestStreak: number;
  repositoryCount: number;
  pullRequestCount: number;
  mergedPullRequestCount: number;
  issueCount: number;
  commitCount: number;
  messageCount: number;
  sessionsByMonth: YearMonthActivity[];
  repositories: YearActivityRanking[];
  models: YearActivityRanking[];
  busiestDay: YearBusiestDay | null;
  favoriteHour: YearFavoriteHour | null;
  favoriteWeekday: YearFavoriteWeekday | null;
  generatedAt: string;
}

export type ProductUpdateArtwork = 'year-in-review' | 'extensions' | 'auto-tiers' | 'voice';

export type ProductUpdateTone = 'pink' | 'purple' | 'blue' | 'green';

export interface ProductUpdateSlide {
  id: string;
  eyebrow: string;
  title: string;
  description: string;
  actionLabel: string;
  actionRoute: string;
  artwork: ProductUpdateArtwork;
  tone: ProductUpdateTone;
}

export const PRODUCT_UPDATE_SLIDES: ProductUpdateSlide[] = [
  {
    id: 'year-in-review-2026',
    eyebrow: "GitHub App'd",
    title: 'Your 2026 had range',
    description: 'Look back on your year, revisit your favorite models, and share your results.',
    actionLabel: "Get GitHub App'd",
    actionRoute: '/dashboard',
    artwork: 'year-in-review',
    tone: 'pink',
  },
  {
    id: 'customize-launch-v1',
    eyebrow: 'Make Copilot yours',
    title: 'Make Copilot yours',
    description: 'Add MCP servers, skills, plugins, and canvases for the way you work.',
    actionLabel: 'Customize',
    actionRoute: '/extensions',
    artwork: 'extensions',
    tone: 'purple',
  },
  {
    id: 'auto-tiers-launch-v1',
    eyebrow: 'Auto tiers',
    title: 'New Auto tiers',
    description: 'Steer how Auto balances cost and quality for your task, without switching models manually.',
    actionLabel: 'Choose a tier',
    actionRoute: '/chats',
    artwork: 'auto-tiers',
    tone: 'blue',
  },
  {
    id: 'voice-control-intro-v1',
    eyebrow: 'Voice control',
    title: 'Control the app by voice',
    description: "Hold the shortcut and say a button's name or a command.",
    actionLabel: 'Try it',
    actionRoute: '/workspaces',
    artwork: 'voice',
    tone: 'green',
  },
];

export const PRODUCT_UPDATE_NOTES: string[] = [
  'Year in review recap with yearly activity, top models, and most-used repositories.',
  'Product update slides highlight new features as they ship.',
  'Health check surfaces component status, diagnostics report, and update availability.',
  'Dashboards summarize activity, health, and yearly highlights in one place.',
];

export type DashboardTabId = 'overview' | 'health' | 'recap';

export interface DashboardTab {
  id: DashboardTabId;
  label: string;
}

export const DASHBOARD_TABS: DashboardTab[] = [
  { id: 'overview', label: 'Overview' },
  { id: 'recap', label: 'Year in review' },
  { id: 'health', label: 'Health' },
];

export function isDashboardTabId(value: string | undefined): value is DashboardTabId {
  return value === 'overview' || value === 'recap' || value === 'health';
}
