import { createAccountsMock } from './accounts';
import { createCloudProjectsMock } from './cloudProjects';
import { createExtensionsCatalogMock } from './extensions';
import { createFeatureFlagsMock } from './flags';
import { createGistsMock } from './gists';
import { createInboxItemsMock, createNotificationsMock } from './inbox';
import { createIssuesMock } from './issues';
import { createModelsMock } from './models';
import { createOfficeDocumentsMock } from './office';
import { createPullRequestsMock } from './pullRequests';
import { createRepositoriesMock } from './repositories';
import { createSessionsMock } from './sessions';
import { createCanvasesMock, createSpacesMock } from './spaces';
import {
  createActivityFeedMock,
  createContributorsMock,
  createSecurityAlertsMock,
  createWeeklyStatsMock,
  createYearInReviewMock,
} from './stats';
import { createTemplatesMock } from './templates';
import { createWorkItemsMock } from './workItems';
import { createWorkflowRunsMock, createWorkflowsMock } from './workflows';
import { createWorkspacesMock } from './workspaces';
import type { MockSeedBundle } from './types';

export function createSeedBundle(): MockSeedBundle {
  const catalog = createExtensionsCatalogMock();
  return {
    accounts: createAccountsMock(),
    repositories: createRepositoriesMock(),
    sessions: createSessionsMock(),
    workspaces: createWorkspacesMock(),
    pullRequests: createPullRequestsMock(),
    issues: createIssuesMock(),
    workItems: createWorkItemsMock(),
    inboxItems: createInboxItemsMock(),
    notifications: createNotificationsMock(),
    extensions: catalog.extensions,
    mcpServers: catalog.mcpServers,
    skills: catalog.skills,
    connectors: catalog.connectors,
    workflows: createWorkflowsMock(),
    workflowRuns: createWorkflowRunsMock(),
    cloudProjects: createCloudProjectsMock(),
    spaces: createSpacesMock(),
    canvases: createCanvasesMock(),
    flags: createFeatureFlagsMock(),
    templates: createTemplatesMock(),
    models: createModelsMock(),
    weeklyStats: createWeeklyStatsMock(),
    yearInReview: createYearInReviewMock(),
    activityFeed: createActivityFeedMock(),
    securityAlerts: createSecurityAlertsMock(),
    contributors: createContributorsMock(),
    gists: createGistsMock(),
    officeDocuments: createOfficeDocumentsMock(),
  };
}
