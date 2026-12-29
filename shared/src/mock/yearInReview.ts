import type { YearInReview } from './types';

export function createYearInReviewMock(): YearInReview {
  return {
    year: 2026,
    sessions: 342,
    days_with_sessions: 127,
    busiest_day: { name: 'March 17', sessions: 14 },
    deepest_conversation: {
      status: 'available',
      title: 'Add streaming diff viewer for pull requests',
      turns: 42,
    },
    longest_streak: 19,
    favorite_weekday: 'Tuesday',
    favorite_hour: 10,
    repository_count: 3,
    repositories: ['octocat/copilot-desktop', 'octocat/hello-world', 'github/hub'],
    models: ['claude-opus-4.8', 'gpt-5.6-sol', 'claude-sonnet-4.6', 'gemini-3.6-flash'],
  };
}
