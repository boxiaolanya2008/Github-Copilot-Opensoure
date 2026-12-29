import { createAccountsMock } from './accounts';
import { createActivityFeedMock } from './activity';
import { createCloudProjectsMock } from './cloudProjects';
import { createConnectorsMock, createExtensionsMock, createMarketplacesMock, createMcpServersMock, createSkillsMock } from './extensions';
import { createFlagsMock } from './flags';
import { createGistsMock } from './gists';
import { createInboxItemsMock } from './inbox';
import { createIssuesMock } from './issues';
import { createModelsMock } from './models';
import { createNotificationsMock } from './notifications';
import { createOfficeDocumentsMock } from './office';
import { createPullRequestsMock } from './pullRequests';
import { createRepositoriesMock } from './repositories';
import { createSecurityAlertsMock } from './security';
import { createSessionsMock } from './sessions';
import { createCanvasesMock, createSpacesMock } from './spaces';
import { createTemplatesMock } from './templates';
import type { SeedBundle } from './types';
import { createWorkflowsMock, createWorkflowRunsMock } from './workflows';
import { createWorkItemsMock } from './workItems';
import { createWorkspacesMock } from './workspaces';
import { createYearInReviewMock } from './yearInReview';

export const SEED_BUNDLE_VERSION = 1;

export const SEED_BUNDLE_GENERATED_AT = '2026-12-29T09:00:00.000Z';

export function createSeedBundle(): SeedBundle {
  return {
    version: SEED_BUNDLE_VERSION,
    generatedAt: SEED_BUNDLE_GENERATED_AT,
    accounts: createAccountsMock(),
    repositories: createRepositoriesMock(),
    workspaces: createWorkspacesMock(),
    sessions: createSessionsMock(),
    pullRequests: createPullRequestsMock(),
    issues: createIssuesMock(),
    workItems: createWorkItemsMock(),
    inboxItems: createInboxItemsMock(),
    notifications: createNotificationsMock(),
    extensions: createExtensionsMock(),
    mcpServers: createMcpServersMock(),
    skills: createSkillsMock(),
    connectors: createConnectorsMock(),
    marketplaces: createMarketplacesMock(),
    workflows: createWorkflowsMock(),
    workflowRuns: createWorkflowRunsMock(),
    cloudProjects: createCloudProjectsMock(),
    spaces: createSpacesMock(),
    canvases: createCanvasesMock(),
    flags: createFlagsMock(),
    templates: createTemplatesMock(),
    models: createModelsMock(),
    yearInReview: createYearInReviewMock(),
    activityFeed: createActivityFeedMock(),
    securityAlerts: createSecurityAlertsMock(),
    gists: createGistsMock(),
    officeDocuments: createOfficeDocumentsMock(),
  };
}

export * from './types';
export * from './accounts';
export * from './repositories';
export * from './workspaces';
export * from './sessions';
export * from './pullRequests';
export * from './issues';
export * from './workItems';
export * from './inbox';
export * from './notifications';
export * from './extensions';
export * from './workflows';
export * from './cloudProjects';
export * from './spaces';
export * from './flags';
export * from './templates';
export * from './models';
export * from './yearInReview';
export * from './activity';
export * from './security';
export * from './gists';
export * from './office';
export * from './backendRecords';
