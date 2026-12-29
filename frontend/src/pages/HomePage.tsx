import '@/features/home/home.css';
import { HomeBanner, HomeHero, HomeQuickActions, HomeRecentSections, useHomeFeed } from '@/features/home';
import { emptySourceErrors, repositoryHref } from '@/features/search/searchSources';

export default function HomePage() {
  const { data, loading, reload } = useHomeFeed();
  const sessions = data?.sessions ?? [];
  const workspaces = data?.workspaces ?? [];
  const repositories = data?.repositories ?? [];
  const errors = data?.errors ?? emptySourceErrors();
  const firstRepository = repositories[0];
  const initialLoading = loading && data === null;

  return (
    <div className="home-page">
      <div className="home-hero-wrap">
        <HomeBanner />
        <HomeHero
          account={data?.bootstrap?.account ?? null}
          counts={{ sessions: sessions.length, workspaces: workspaces.length, repositories: repositories.length }}
          repositoryHref={firstRepository ? repositoryHref(firstRepository) : null}
          loading={initialLoading}
        />
      </div>
      <div className="home-content">
        <HomeQuickActions />
        <HomeRecentSections
          sessions={sessions}
          workspaces={workspaces}
          repositories={repositories}
          errors={errors}
          loading={initialLoading}
          onRetry={reload}
        />
      </div>
    </div>
  );
}
