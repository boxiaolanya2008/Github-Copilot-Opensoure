import { useRef } from 'react';
import { Route, Routes, useLocation, type Location } from 'react-router-dom';
import HomePage from '../pages/HomePage';
import SignInPage from '@/pages/SignInPage';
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
import { APP_CANVAS_PATH_PATTERNS, CLOUD_ROUTE_PATTERNS, PATHS } from './paths';
import { RequireAuth, SignInGate } from './RequireAuth';

const routePath = (path: string) => path.replace(/^\//, '');

const SETTINGS_ROUTE_PATH = PATHS.settings;
const DEFAULT_BACKGROUND_LOCATION: Location = {
  pathname: PATHS.home,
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
        <Route path={routePath(PATHS.signIn)} element={<SignInGate><SignInPage /></SignInGate>} />
        <Route path={routePath(PATHS.onboarding)} element={<OnboardingPage />} />
        <Route element={<RequireAuth />}>
          <Route index element={<HomePage />} />
          <Route path={routePath(PATHS.getStarted)} element={<GetStartedPage />} />
          <Route path={routePath(PATHS.newSession)} element={<NewSessionPage />} />
          <Route path={routePath(PATHS.chats)} element={<ChatsPage />} />
          <Route path={`${routePath(PATHS.chats)}/:chatId`} element={<ChatDetailPage />} />
          <Route path={routePath(PATHS.myCopilot)} element={<ChatsPage />} />
          <Route path={routePath(PATHS.grid)} element={<GridPage />} />
          <Route path={routePath(PATHS.workspaces)} element={<WorkspacesPage />} />
          <Route path={`${routePath(PATHS.workspaces)}/:workspaceId`} element={<WorkspaceDetailPage />} />
          <Route path={`${routePath(PATHS.spaces)}/:spaceId?`} element={<SpacesPage />} />
          <Route path="canvases" element={<CanvasGalleryPage />} />
          <Route path={routePath(APP_CANVAS_PATH_PATTERNS[1])} element={<CanvasHost mode="route" />} />
          <Route path={routePath(APP_CANVAS_PATH_PATTERNS[0])} element={<CanvasHost mode="route" />} />
          <Route path={routePath(APP_CANVAS_PATH_PATTERNS[2])} element={<CanvasHost mode="window" />} />
          <Route path={routePath(PATHS.recent)} element={<RecentPage />} />
          <Route path={routePath(PATHS.search)} element={<SearchPage />} />
          <Route path={routePath(PATHS.pulls)} element={<PullsPage />} />
          <Route path={`${routePath(PATHS.pulls)}/:number/*`} element={<PullDetailPage />} />
          <Route path={routePath(PATHS.issues)} element={<IssuesPage />} />
          <Route path={`${routePath(PATHS.issues)}/:number`} element={<IssueDetailPage />} />
          <Route path={`${routePath(PATHS.myWork)}/*`} element={<MyWorkPage />} />
          <Route path={`${routePath(PATHS.inbox)}/*`} element={<InboxPage />} />
          <Route path={routePath(PATHS.commits)} element={<CommitsPage />} />
          <Route path={`${routePath(PATHS.commits)}/:sha`} element={<CommitsPage />} />
          <Route path={`${routePath(PATHS.code)}/*`} element={<CodePage />} />
          <Route path="groups/:owner/:repo/:groupId" element={<GroupPage />} />
          <Route path={`${routePath(PATHS.previewRepositories(''))}/:name`} element={<PreviewRepositoriesPage />} />
          <Route path={routePath(PATHS.extensions)} element={<ExtensionsPage />} />
          <Route path={routePath(PATHS.activity)} element={<ActivityPage />} />
          <Route path={routePath(PATHS.pulse)} element={<PulsePage />} />
          <Route path={routePath(PATHS.security)} element={<SecurityPage />} />
          <Route path={routePath(PATHS.health)} element={<HealthPage />} />
          <Route path={routePath(PATHS.dashboard)} element={<DashboardPage />} />
          <Route path={`${routePath(PATHS.dashboardTab(''))}:dashboardTabId`} element={<DashboardPage />} />
          <Route path={routePath(PATHS.templates)} element={<TemplatesPage />} />
          <Route path={routePath(PATHS.workflows)} element={<WorkflowsPage />} />
          <Route path={CLOUD_ROUTE_PATTERNS.cloudProjects} element={<CloudProjectsPage />} />
          <Route path={CLOUD_ROUTE_PATTERNS.cloudWorkflow} element={<CloudWorkflowPage />} />
          <Route path={CLOUD_ROUTE_PATTERNS.softwareFactories} element={<SoftwareFactoriesPage />} />
          <Route path={CLOUD_ROUTE_PATTERNS.project} element={<ProjectPage />} />
          <Route path={CLOUD_ROUTE_PATTERNS.takeoff} element={<TakeoffPage />} />
          <Route path={CLOUD_ROUTE_PATTERNS.dreaming} element={<DreamingPage />} />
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
        </Route>
      </Routes>
      {isSettingsOpen && <SettingsPage backgroundLocation={backgroundLocation} />}
    </>
  );
}

export default AppRoutes;
