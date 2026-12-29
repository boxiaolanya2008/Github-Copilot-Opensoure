import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { AppRoutes } from './router/routes';
import { AppShell } from './components/shell/AppShell';
import { StartupLoader } from './components/shell/StartupLoader';
import { connectTransport } from './lib/transport';
import { loadBootstrap, useAppStore } from './stores/appStore';
import { installAppShellGuards, markFrontendReady } from './app/startup';

export default function App() {
  const location = useLocation();
  const connection = useAppStore((state) => state.connection);
  const bootstrap = useAppStore((state) => state.bootstrap);
  const loading = useAppStore((state) => state.loading);
  const error = useAppStore((state) => state.error);

  useEffect(() => {
    const stopGuards = installAppShellGuards();
    connectTransport();
    markFrontendReady();
    return stopGuards;
  }, []);

  useEffect(() => {
    if (connection === 'online' && bootstrap === null && !loading && error === null) {
      void loadBootstrap();
    }
  }, [connection, bootstrap, loading, error]);

  const booting = loading && bootstrap === null;

  if (location.pathname === '/onboarding') {
    return (
      <>
        <AppRoutes />
        {booting ? <StartupLoader /> : null}
      </>
    );
  }

  return (
    <>
      <AppShell>
        <AppRoutes />
      </AppShell>
      {booting ? <StartupLoader /> : null}
    </>
  );
}
