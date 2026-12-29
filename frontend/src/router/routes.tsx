import { useRef } from 'react';
import { Route, Routes, useLocation, type Location } from 'react-router-dom';
import HomePage from '../pages/HomePage';
import OnboardingPage from '../pages/OnboardingPage';
import GetStartedPage from '../pages/GetStartedPage';
import NewSessionPage from '../pages/NewSessionPage';
import ChatsPage from '../pages/ChatsPage';
import ChatDetailPage from '../pages/ChatDetailPage';
import GridPage from '../pages/GridPage';
import WorkspacesPage from '../pages/WorkspacesPage';
import WorkspaceDetailPage from '../pages/WorkspaceDetailPage';
import SpacesPage from '../pages/SpacesPage';
import RecentPage from '../pages/RecentPage';
import SearchPage from '../pages/SearchPage';
import PullsPage from '../pages/PullsPage';
import PullDetailPage from '../pages/PullDetailPage';
import IssuesPage from '../pages/IssuesPage';
import IssueDetailPage from '../pages/IssueDetailPage';
import MyWorkPage from '../pages/MyWorkPage';
import InboxPage from '../pages/InboxPage';
import CommitsPage from '../pages/CommitsPage';
import CodePage from '../pages/CodePage';
import GroupPage from '../pages/GroupPage';
import PreviewRepositoriesPage from '../pages/PreviewRepositoriesPage';
import RepoLayoutPage from '../pages/RepoLayoutPage';
import RepoCodePage from '../pages/RepoCodePage';
import RepoCommitsPage from '../pages/RepoCommitsPage';
import RepoCommitDetailPage from '../pages/RepoCommitDetailPage';
import ExtensionsPage from '../pages/ExtensionsPage';
import ActivityPage from '../pages/ActivityPage';
import PulsePage from '../pages/PulsePage';
import SecurityPage from '../pages/SecurityPage';
import HealthPage from '../pages/HealthPage';
import DashboardPage from '../pages/DashboardPage';
import TemplatesPage from '../pages/TemplatesPage';
import WorkflowsPage from '../pages/WorkflowsPage';
import CloudProjectsPage from '../pages/CloudProjectsPage';
import CloudWorkflowPage from '../pages/CloudWorkflowPage';
import SoftwareFactoriesPage from '../pages/SoftwareFactoriesPage';
import ProjectPage from '../pages/ProjectPage';
import TakeoffPage from '../pages/TakeoffPage';
import DreamingPage from '../pages/DreamingPage';
import SettingsPage from '../pages/SettingsPage';
import NotFoundPage from '../features/navigation/NotFoundPage';
import { CanvasGalleryPage, CanvasHost } from '@/features/canvas';

const SETTINGS_ROUTE_PATH = '/settings';
const DEFAULT_BACKGROUND_LOCATION: Location = {
  pathname: '/',
  search: '',
  hash: '',
  state: null,
  key: 'settings-background',
};

export function AppRoutes() {
  const location = useLocation();
  const isSettingsOpen = location.pathname === SETTINGS_ROUTE_PATH;
  const backgroundLocationRef = useRef<Location | null>(null);
  if (!isSettingsOpen) backgroundLocationRef.current = location;
  const backgroundLocation = isSettingsOpen ? backgroundLocationRef.current : null;

  return (
    <>
      <Routes location={isSettingsOpen ? backgroundLocation ?? DEFAULT_BACKGROUND_LOCATION : location}>
        <Route index element={<HomePage />} />
        <Route path="onboarding" element={<OnboardingPage />} />
        <Route path="get-started" element={<GetStartedPage />} />
        <Route path="new" element={<NewSessionPage />} />
        <Route path="chats" element={<ChatsPage />} />
        <Route path="chats/:chatId" element={<ChatDetailPage />} />
        <Route path="my-copilot" element={<ChatsPage />} />
        <Route path="grid" element={<GridPage />} />
        <Route path="workspaces" element={<WorkspacesPage />} />
        <Route path="workspaces/:workspaceId" element={<WorkspaceDetailPage />} />
        <Route path="spaces/:spaceId?" element={<SpacesPage />} />
        <Route path="canvases" element={<CanvasGalleryPage />} />
        <Route path="app-canvases/builtin/:instanceId" element={<CanvasHost mode="route" />} />
        <Route path="app-canvases/:instanceId" element={<CanvasHost mode="route" />} />
        <Route path="canvas-window/:instanceId" element={<CanvasHost mode="window" />} />
        <Route path="recent" element={<RecentPage />} />
        <Route path="search" element={<SearchPage />} />
        <Route path="pulls" element={<PullsPage />} />
        <Route path="pulls/:number/*" element={<PullDetailPage />} />
        <Route path="issues" element={<IssuesPage />} />
        <Route path="issues/:number" element={<IssueDetailPage />} />
        <Route path="mywork/*" element={<MyWorkPage />} />
        <Route path="inbox/*" element={<InboxPage />} />
        <Route path="commits" element={<CommitsPage />} />
        <Route path="commits/:sha" element={<CommitsPage />} />
        <Route path="code/*" element={<CodePage />} />
        <Route path="groups/:owner/:repo/:groupId" element={<GroupPage />} />
        <Route path="preview-repositories/:name" element={<PreviewRepositoriesPage />} />
        <Route path="extensions" element={<ExtensionsPage />} />
        <Route path="activity" element={<ActivityPage />} />
        <Route path="pulse" element={<PulsePage />} />
        <Route path="security" element={<SecurityPage />} />
        <Route path="health" element={<HealthPage />} />
        <Route path="dashboard" element={<DashboardPage />} />
        <Route path="dashboards/:dashboardTabId" element={<DashboardPage />} />
        <Route path="templates" element={<TemplatesPage />} />
        <Route path="workflows" element={<WorkflowsPage />} />
        <Route path="cloud-projects/:repo?/:agent?" element={<CloudProjectsPage />} />
        <Route path="cloud/:workflowId/:runId?" element={<CloudWorkflowPage />} />
        <Route path="software-factories/*" element={<SoftwareFactoriesPage />} />
        <Route path="projects/:projectId" element={<ProjectPage />} />
        <Route path="takeoff/:projectId?" element={<TakeoffPage />} />
        <Route path="dreaming/:accountId/:scope/:runId" element={<DreamingPage />} />
        <Route path=":owner/:repo" element={<RepoLayoutPage />}>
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
        <Route path="*" element={<NotFoundPage />} />
      </Routes>
      {isSettingsOpen && <SettingsPage backgroundLocation={backgroundLocation} />}
    </>
  );
}

export default AppRoutes;
