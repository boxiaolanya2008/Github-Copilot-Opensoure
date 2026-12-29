import { Route, Routes } from 'react-router-dom';
import HomePage from '../pages/HomePage';
import OnboardingPage from '../pages/OnboardingPage';
import NewSessionPage from '../pages/NewSessionPage';
import ChatsPage from '../pages/ChatsPage';
import ChatDetailPage from '../pages/ChatDetailPage';
import WorkspacesPage from '../pages/WorkspacesPage';
import WorkspaceDetailPage from '../pages/WorkspaceDetailPage';
import SpacesPage from '../pages/SpacesPage';
import RecentPage from '../pages/RecentPage';
import PullsPage from '../pages/PullsPage';
import PullDetailPage from '../pages/PullDetailPage';
import IssuesPage from '../pages/IssuesPage';
import IssueDetailPage from '../pages/IssueDetailPage';
import CommitsPage from '../pages/CommitsPage';
import CodePage from '../pages/CodePage';
import MyWorkPage from '../pages/MyWorkPage';
import InboxPage from '../pages/InboxPage';
import ExtensionsPage from '../pages/ExtensionsPage';
import PulsePage from '../pages/PulsePage';
import SecurityPage from '../pages/SecurityPage';
import ActivityPage from '../pages/ActivityPage';
import GridPage from '../pages/GridPage';
import HealthPage from '../pages/HealthPage';
import TemplatesPage from '../pages/TemplatesPage';
import WorkflowsPage from '../pages/WorkflowsPage';
import WorkflowRunPage from '../pages/WorkflowRunPage';
import CloudProjectsPage from '../pages/CloudProjectsPage';
import CloudWorkflowPage from '../pages/CloudWorkflowPage';
import SoftwareFactoriesPage from '../pages/SoftwareFactoriesPage';
import ProjectPage from '../pages/ProjectPage';
import TakeoffPage from '../pages/TakeoffPage';
import DashboardPage from '../pages/DashboardPage';
import DreamingPage from '../pages/DreamingPage';
import GroupPage from '../pages/GroupPage';
import PreviewRepositoriesPage from '../pages/PreviewRepositoriesPage';
import SearchPage from '../pages/SearchPage';
import RepoLayoutPage from '../pages/RepoLayoutPage';
import RepoCodePage from '../pages/RepoCodePage';
import RepoCommitsPage from '../pages/RepoCommitsPage';
import RepoCommitDetailPage from '../pages/RepoCommitDetailPage';
import { SettingsPage } from '../features/settings';
import { NavigationProvider } from '../features/navigation/NavigationProvider';
import { OnboardingGuard } from '../features/navigation/GuardedNavigate';
import NotFoundView from '../features/navigation/NotFoundView';

export function AppRoutes() {
  return (
    <NavigationProvider>
      <Routes>
        <Route path="/onboarding" element={<OnboardingPage />} />
        <Route element={<OnboardingGuard />}>
          <Route path="/" element={<HomePage />} />
          <Route path="/new" element={<NewSessionPage />} />
          <Route path="/chats" element={<ChatsPage />} />
          <Route path="/chats/:chatId" element={<ChatDetailPage />} />
          <Route path="/workspaces" element={<WorkspacesPage />} />
          <Route path="/workspaces/:workspaceId" element={<WorkspaceDetailPage />} />
          <Route path="/spaces/:spaceId?" element={<SpacesPage />} />
          <Route path="/recent" element={<RecentPage />} />
          <Route path="/pulls" element={<PullsPage />} />
          <Route path="/pulls/:number/*" element={<PullDetailPage />} />
          <Route path="/issues" element={<IssuesPage />} />
          <Route path="/issues/:number" element={<IssueDetailPage />} />
          <Route path="/commits" element={<CommitsPage />} />
          <Route path="/commits/:sha" element={<CommitsPage />} />
          <Route path="/code/*" element={<CodePage />} />
          <Route path="/mywork/*" element={<MyWorkPage />} />
          <Route path="/inbox/*" element={<InboxPage />} />
          <Route path="/extensions" element={<ExtensionsPage />} />
          <Route path="/pulse" element={<PulsePage />} />
          <Route path="/security" element={<SecurityPage />} />
          <Route path="/activity" element={<ActivityPage />} />
          <Route path="/grid" element={<GridPage />} />
          <Route path="/health" element={<HealthPage />} />
          <Route path="/templates" element={<TemplatesPage />} />
          <Route path="/workflows" element={<WorkflowsPage />} />
          <Route path="/workflows/:workflowId" element={<WorkflowsPage />} />
          <Route path="/cloud-projects/:repo?/:agent?" element={<CloudProjectsPage />} />
          <Route path="/cloud/:workflowId" element={<CloudWorkflowPage />} />
          <Route path="/cloud/:workflowId/:runId" element={<CloudWorkflowPage />} />
          <Route path="/software-factories" element={<SoftwareFactoriesPage />} />
          <Route path="/software-factories/factories" element={<SoftwareFactoriesPage />} />
          <Route path="/software-factories/new" element={<SoftwareFactoriesPage />} />
          <Route path="/software-factories/drafts/:draftId" element={<SoftwareFactoriesPage />} />
          <Route path="/software-factories/:automationId/*" element={<SoftwareFactoriesPage />} />
          <Route path="/projects/:projectId" element={<ProjectPage />} />
          <Route path="/takeoff/:projectId?" element={<TakeoffPage />} />
          <Route path="/dashboards/:dashboardTabId" element={<DashboardPage />} />
          <Route path="/dashboard" element={<DashboardPage />} />
          <Route path="/dreaming/:accountId/:scope/:runId" element={<DreamingPage />} />
          <Route path="/groups/:owner/:repo/:groupId" element={<GroupPage />} />
          <Route path="/preview-repositories/:name" element={<PreviewRepositoriesPage />} />
          <Route path="/search" element={<SearchPage />} />
          <Route path="/workflow-runs/:runId" element={<WorkflowRunPage />} />
          <Route path="/settings" element={<SettingsPage />} />
          <Route path="/settings/account" element={<SettingsPage />} />
          <Route path="/:owner/:repo" element={<RepoLayoutPage />}>
            <Route index element={<RepoCodePage />} />
            <Route path="code/*" element={<RepoCodePage />} />
            <Route path="commits" element={<RepoCommitsPage />} />
            <Route path="commits/:sha" element={<RepoCommitDetailPage />} />
            <Route path="pulls" element={<PullsPage />} />
            <Route path="pulls/:number/*" element={<PullDetailPage />} />
            <Route path="issues" element={<IssuesPage />} />
            <Route path="issues/:number" element={<IssueDetailPage />} />
            <Route path="security" element={<SecurityPage />} />
            <Route path="pulse" element={<PulsePage />} />
            <Route path="groups/:groupId" element={<GroupPage />} />
          </Route>
        </Route>
        <Route path="*" element={<NotFoundView />} />
      </Routes>
    </NavigationProvider>
  );
}
