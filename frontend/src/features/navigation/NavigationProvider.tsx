import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useLocation, useNavigate, type NavigateOptions, type To } from 'react-router-dom';
import type { SessionsListResult } from '@shared/domain/sessions';
import { invoke } from '@/lib/transport';
import { AppOutletContextProvider, type AppOutletServices } from './AppOutletContext';
import { CommandPalette } from './CommandPalette';
import { registerCommandHandler } from './commandRegistry';
import { moveFocusNav } from './f6Nav';
import { toggleSidebar, useSidebarVisible } from './navigationUiStore';
import { chatPath } from './paths';
import { extractGithubRepoFromPath, recordRecentRepository } from './recentRepositories';
import { useCommandShortcuts } from './useCommandShortcuts';

export interface NavigationUiContextValue {
  sidebarVisible: boolean;
  toggleSidebar: () => void;
  isCommandPaletteOpen: boolean;
  openCommandPalette: (seedQuery?: string) => void;
  closeCommandPalette: () => void;
}

const NavigationUiContext = createContext<NavigationUiContextValue | null>(null);

export function useNavigationUi(): NavigationUiContextValue {
  const value = useContext(NavigationUiContext);
  if (!value) throw new Error('Navigation UI is required. Mount NavigationProvider around the route tree.');
  return value;
}

export function useNavigationUiOptional(): NavigationUiContextValue | null {
  return useContext(NavigationUiContext);
}

export interface NavigationProviderProps {
  children: ReactNode;
}

export function NavigationProvider({ children }: NavigationProviderProps) {
  const location = useLocation();
  const navigate = useNavigate();
  const sidebarVisible = useSidebarVisible();
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [paletteSeed, setPaletteSeed] = useState('');
  const pathnameRef = useRef(location.pathname);
  pathnameRef.current = location.pathname;

  useEffect(() => {
    const repo = extractGithubRepoFromPath(location.pathname);
    if (repo) recordRecentRepository(repo.owner, repo.repo);
  }, [location.pathname]);

  const cycleSession = useCallback(
    async (direction: 1 | -1) => {
      try {
        const result = await invoke<SessionsListResult>('sessions.list', { filter: {} });
        const sessions = result?.sessions ?? [];
        if (sessions.length === 0) return;
        const sorted = [...sessions].sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt));
        const currentIndex = sorted.findIndex((session) => pathnameRef.current.startsWith(chatPath(session.id)));
        const nextIndex =
          currentIndex === -1
            ? direction === 1
              ? 0
              : sorted.length - 1
            : (currentIndex + direction + sorted.length) % sorted.length;
        const target = sorted[nextIndex];
        if (target) navigate(chatPath(target.id));
      } catch {
        return;
      }
    },
    [navigate],
  );

  useEffect(() => {
    const unregisters = [
      registerCommandHandler('app.quick-open', () => setPaletteOpen(true)),
      registerCommandHandler('navigation.history.back', () => navigate(-1)),
      registerCommandHandler('navigation.history.forward', () => navigate(1)),
      registerCommandHandler('navigation.sidebar.toggle', () => toggleSidebar()),
      registerCommandHandler('navigation.landmark.next', () => {
        moveFocusNav(1);
      }),
      registerCommandHandler('navigation.landmark.previous', () => {
        moveFocusNav(-1);
      }),
      registerCommandHandler('workspace.create', () => navigate('/new')),
      registerCommandHandler('navigation.session.previous', () => {
        void cycleSession(-1);
      }),
      registerCommandHandler('navigation.session.next', () => {
        void cycleSession(1);
      }),
    ];
    return () => {
      for (const unregister of unregisters) unregister();
    };
  }, [cycleSession, navigate]);

  useCommandShortcuts({ contexts: ['global'] });

  const openCommandPalette = useCallback((seedQuery?: string) => {
    setPaletteSeed(seedQuery ?? '');
    setPaletteOpen(true);
  }, []);

  const closeCommandPalette = useCallback(() => {
    setPaletteOpen(false);
    setPaletteSeed('');
  }, []);

  const navigationUiValue = useMemo<NavigationUiContextValue>(
    () => ({
      sidebarVisible,
      toggleSidebar,
      isCommandPaletteOpen: paletteOpen,
      openCommandPalette,
      closeCommandPalette,
    }),
    [sidebarVisible, paletteOpen, openCommandPalette, closeCommandPalette],
  );

  const outletServices = useMemo<AppOutletServices>(
    () => ({
      invoke,
      navigate: (to: string | number, options?: { replace?: boolean; state?: unknown }) => {
        if (typeof to === 'number') navigate(to);
        else navigate(to as To, options as NavigateOptions | undefined);
      },
      openCommandPalette,
    }),
    [navigate, openCommandPalette],
  );

  return (
    <AppOutletContextProvider value={outletServices}>
      <NavigationUiContext.Provider value={navigationUiValue}>
        {children}
        {paletteOpen && <CommandPalette onClose={closeCommandPalette} initialQuery={paletteSeed} />}
      </NavigationUiContext.Provider>
    </AppOutletContextProvider>
  );
}
