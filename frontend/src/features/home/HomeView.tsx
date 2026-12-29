import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { wsInvoke } from '@/protocol/client';
import { MessageComposer, type ComposerMode } from '@/features/composer';
import { loadSettings, settingsStore, useSetting } from '@/stores/settingsStore';
import { HomeOnboardingChecklist } from './HomeOnboardingChecklist';
import { HomeWorkSections } from './HomeWorkSections';
import { InvertocatMark } from './icons';

const INVERTOCAT_GAP_PX = 80;
const INVERTOCAT_SIZE_PX = 32;
const TRANSITION_CLASS = 'transition-opacity duration-300 ease-out motion-reduce:transition-none';

interface WallpaperSelection {
  type: 'preset' | 'image';
  presetId?: string;
  path?: string;
}

function readWallpaperImagePath(): string | null {
  if (typeof localStorage === 'undefined') return null;
  try {
    const raw = localStorage.getItem('appearance.wallpaper.selection');
    if (!raw) return null;
    const parsed = JSON.parse(raw) as WallpaperSelection | string | null;
    if (typeof parsed === 'string') return parsed;
    if (parsed && parsed.type === 'image' && typeof parsed.path === 'string') return parsed.path;
    return null;
  } catch {
    return null;
  }
}

function HomeWallpaperLayer({ imagePath }: { imagePath: string }) {
  return (
    <div className="pointer-events-none absolute inset-0 z-0 overflow-hidden" aria-hidden="true">
      <div className="absolute inset-0 transition-opacity duration-300 ease-in-out">
        <img alt="" src={imagePath} decoding="sync" className="h-full w-full object-cover" />
      </div>
    </div>
  );
}

function StaticInvertocat({ top }: { top: number | null }) {
  return (
    <div
      className={`absolute inset-0 z-0 flex justify-center ${TRANSITION_CLASS}`}
      aria-hidden="true"
      data-testid="home-invertocat-layer"
    >
      <div
        data-testid="static-invertocat"
        className={`pointer-events-none absolute${top === null ? '' : ''}`}
        style={{ top: top ?? 0, visibility: top === null ? 'hidden' : 'visible' }}
      >
        <InvertocatMark size={64} className="relative text-muted" />
      </div>
    </div>
  );
}

function HomeTitleBar() {
  return (
    <div
      className="pointer-events-auto sticky top-0 z-20 flex h-11 shrink-0 items-center gap-2 pr-[var(--view-header-trailing-inset,12px)] pl-[var(--content-leading-inset)]"
      data-content-leading-inset=""
      data-tauri-drag-region="deep"
    >
      <div className="flex-1" data-tauri-drag-region="true" />
      <div aria-hidden="true" className="hidden shrink-0 -ml-2" data-window-caption-spacer="" />
    </div>
  );
}

export function HomeView() {
  const navigate = useNavigate();
  const rootRef = useRef<HTMLDivElement>(null);
  const promptRef = useRef<HTMLDivElement>(null);
  const [invertocatTop, setInvertocatTop] = useState<number | null>(null);
  const [mode, setMode] = useState<ComposerMode>('interactive');
  const [wallpaperPath] = useState(readWallpaperImagePath);
  const checklistEnabled = useSetting<boolean>('general.onboardingChecklist');
  const showChecklist = checklistEnabled !== false;

  useEffect(() => {
    if (!settingsStore.getState().loaded) void loadSettings();
  }, []);

  const measureInvertocat = useCallback(() => {
    const root = rootRef.current;
    const anchor = root?.querySelector('[data-prompt-composer-v2]') ?? root?.querySelector('textarea');
    if (!root || !(anchor instanceof HTMLElement)) {
      setInvertocatTop(null);
      return;
    }
    const rootRect = root.getBoundingClientRect();
    const anchorRect = anchor.getBoundingClientRect();
    setInvertocatTop(anchorRect.top - rootRect.top - INVERTOCAT_GAP_PX - INVERTOCAT_SIZE_PX);
  }, []);

  useLayoutEffect(() => {
    measureInvertocat();
    const root = rootRef.current;
    if (!root) return;
    const observer = new ResizeObserver(() => measureInvertocat());
    observer.observe(root);
    if (promptRef.current) observer.observe(promptRef.current);
    root.addEventListener('scroll', measureInvertocat, { capture: true, passive: true });
    window.addEventListener('resize', measureInvertocat);
    return () => {
      observer.disconnect();
      root.removeEventListener('scroll', measureInvertocat, { capture: true });
      window.removeEventListener('resize', measureInvertocat);
    };
  }, [measureInvertocat, showChecklist]);

  const handleSubmit = async (value: string) => {
    const prompt = value.trim();
    if (!prompt) return;
    try {
      const result = await wsInvoke<unknown>(
        'create_session',
        { prompt, session_type: 'general_chat' },
        { timeoutMs: 5000, queueIfDisconnected: false },
      );
      const record = result && typeof result === 'object' ? (result as Record<string, unknown>) : null;
      const sessionId =
        typeof record?.sessionId === 'string'
          ? record.sessionId
          : typeof record?.session_id === 'string'
            ? record.session_id
            : typeof record?.id === 'string'
              ? record.id
              : null;
      if (sessionId) navigate(`/chats/${sessionId}`);
      else navigate('/chats');
    } catch {
      navigate('/new', { state: { prompt } });
    }
  };

  return (
    <div
      ref={rootRef}
      className="relative h-full"
      data-home-view=""
      {...(wallpaperPath ? { 'data-home-background': '' } : {})}
    >
      <h1 className="sr-only">New</h1>
      {wallpaperPath ? <HomeWallpaperLayer imagePath={wallpaperPath} /> : null}
      <StaticInvertocat top={invertocatTop} />
      <div className="relative flex h-full flex-col overflow-y-auto" data-home-scroll-container="">
        <HomeTitleBar />
        <div className="flex-1 flex flex-col px-8">
          <div
            className="mx-auto flex w-full max-w-4xl flex-col items-center @container pt-[calc(50vh-4.75rem)]"
            data-home-prompt-container=""
          >
            <div className="pointer-events-auto w-full">
              <section ref={promptRef} className="relative mx-auto w-full max-w-[766px]">
                <MessageComposer
                  surface="home"
                  mode={mode}
                  onModeChange={setMode}
                  onSend={handleSubmit}
                  autoFocus
                />
                {showChecklist ? <HomeOnboardingChecklist /> : null}
              </section>
            </div>
          </div>
          <div className="pointer-events-auto mx-auto mt-12 w-full max-w-4xl pb-4" data-home-work="">
            <HomeWorkSections />
          </div>
          <div className="mt-auto pt-8">
            <p className="text-center text-body-small text-muted pb-8">
              <span
                className={`${wallpaperPath ? 'home-glass-footer-pill' : 'home-glass-footer-line'} inline-block`}
              >
                <span className="inline-block">GitHub Copilot uses AI. Check for mistakes.</span>
              </span>
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}

export default HomeView;
