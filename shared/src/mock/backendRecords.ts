import { createExtensionsMock } from './extensions';
import { createInboxItemsMock } from './inbox';
import { createIssuesMock } from './issues';
import { createNotificationsMock } from './notifications';
import { createPullRequestsMock } from './pullRequests';
import { createSavedWorkViewsMock } from './workItems';

export type SeedRecordRow = { id: string } & Record<string, unknown>;

export function seedRecordId(owner: string, repo: string, number: number): string {
  return `${owner}/${repo}#${number}`;
}

export function createPullRequestSeedRows(): SeedRecordRow[] {
  return createPullRequestsMock().map((pullRequest) => ({
    ...pullRequest,
    id: seedRecordId(pullRequest.owner, pullRequest.repo, pullRequest.number),
  }));
}

export function createIssueSeedRows(): SeedRecordRow[] {
  return createIssuesMock().map((issue) => ({
    ...issue,
    id: seedRecordId(issue.owner, issue.repo, issue.number),
  }));
}

export function createWorkItemSeedRows(): SeedRecordRow[] {
  return createSavedWorkViewsMock().map((view) => ({ ...view }));
}

export function createInboxItemSeedRows(): SeedRecordRow[] {
  return createInboxItemsMock().map((item) => ({ ...item }));
}

export function createNotificationSeedRows(): SeedRecordRow[] {
  return createNotificationsMock().map((notification) => ({ ...notification }));
}

export function createExtensionSeedRows(): SeedRecordRow[] {
  return createExtensionsMock().map((extension) => ({ ...extension }));
}

export function createBackendSeedRecords(): Record<string, SeedRecordRow[]> {
  return {
    pull_requests: createPullRequestSeedRows(),
    issues: createIssueSeedRows(),
    work_items: createWorkItemSeedRows(),
    inbox_items: createInboxItemSeedRows(),
    notifications: createNotificationSeedRows(),
    extensions: createExtensionSeedRows(),
  };
}
