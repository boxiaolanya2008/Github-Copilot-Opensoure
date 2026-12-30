import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import type { RepositoryMetadata, RepositorySubscription, RepositorySummary, RepositoryVisibility } from '@shared/domain/repositories';
import { fetchRepositoryMetadata, fetchRepositoryVisibility } from './api';
import { RepoPicker } from './dialogs/RepoPicker';
import { codePath, formatCount, issuesPath, pullsPath, pulsePath } from './format';
import {
  CheckIcon,
  ChevronDownIcon,
  CodeIcon,
  CopilotMarkIcon,
  EyeIcon,
  ForkIcon,
  IssueIcon,
  KebabIcon,
  LinkIcon,
  PlusIcon,
  PullRequestIcon,
  PulseIcon,
  StarFilledIcon,
  StarIcon,
  TokenArrowDownIcon,
  TokenArrowUpIcon,
} from './icons';
import { watchRepositoryTokenUsage, useRepositoryTokenUsage } from './store';
import { formatTokenCount } from '@/features/conversation/UsageSummary';
import { Button, IconButton, Label } from './ui';
import { showToast } from '@/stores/notificationStore';
import { updateRepositoryStarred, updateRepositorySubscription, useRepositoryStore } from '@/stores/repositoryStore';
import { CreateRepoDialog } from './dialogs/CreateRepoDialog';

export type RepositoryActiveItem = 'code' | 'pr' | 'issue' | 'pulse' | 'dashboard';

export interface RepositoryHeaderProps {
  repository: RepositorySummary;
  activeItem: RepositoryActiveItem;
  onRefreshMetadata?: () => void;
}

const HEADER_BASE =
  'flex h-11 shrink-0 items-center gap-2 pr-[var(--view-header-trailing-inset,12px)] pl-[var(--content-leading-inset)] border-b border-muted';
const HEADER_EXTRA = 'h-auto min-h-11 flex-wrap items-center gap-x-2 gap-y-0 pb-0';
const NAV_ITEM_BASE =
  'flex shrink-0 cursor-default items-center gap-1.5 rounded-medium px-2 py-1 text-body-ui outline-none transition-colors hover:bg-control-transparent-hover hover:text-default focus-visible:outline-2 focus-visible:-outline-offset-1 focus-visible:outline-focus-default';
const MENU_PANEL =
  'absolute right-0 top-full z-50 mt-1 min-w-52 rounded-large border border-default bg-default p-1 shadow-lg';
const MENU_ITEM =
  'flex w-full cursor-default items-center gap-2 rounded-medium px-2 py-1.5 text-left text-body-ui text-default outline-none hover:bg-control-transparent-hover focus-visible:outline-2 focus-visible:-outline-offset-1 focus-visible:outline-focus-default';
const COUNTER_CLASS =
  'inline-flex h-[18px] items-center justify-center rounded-[20px] px-[7px] text-body-small font-semibold leading-none !bg-neutral-muted/50 !text-[11px] !leading-[12px] font-normal! text-muted tabular-nums lining-nums';

const WATCH_OPTIONS: Array<{ value: RepositorySubscription; label: string }> = [
  { value: 'unsubscribed', label: 'Participating and @mentions' },
  { value: 'subscribed', label: 'All activity' },
  { value: 'ignored', label: 'Ignore' },
];

type MenuName = 'watch' | 'new' | 'actions' | null;

export function RepositoryHeader({ repository, activeItem, onRefreshMetadata }: RepositoryHeaderProps) {
  const location = useLocation();
  const navigate = useNavigate();
  const repositories = useRepositoryStore((state) => state.repositories);
  const [metadata, setMetadata] = useState<RepositoryMetadata | null>(null);
  const [metadataError, setMetadataError] = useState<string | null>(null);
  const [visibility, setVisibility] = useState<RepositoryVisibility>({
    private: repository.isPrivate,
    archived: repository.isArchived,
    archivedAt: repository.archivedAt,
  });
  const [visibilityFailed, setVisibilityFailed] = useState(false);
  const [openMenu, setOpenMenu] = useState<MenuName>(null);
  const [busy, setBusy] = useState<'star' | 'watch' | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [repoPickerOpen, setRepoPickerOpen] = useState(false);
  const actionsRef = useRef<HTMLDivElement>(null);
  const loadedKey = `${repository.fullName}:${repository.updatedAt}`;
  const tokenUsage = useRepositoryTokenUsage(repository.fullName);

  useEffect(() => watchRepositoryTokenUsage(repository.fullName), [repository.fullName]);

  useEffect(() => {
    let active = true;
    const controller = new AbortController();
    setMetadata(null);
    setMetadataError(null);
    setVisibilityFailed(false);
    fetchRepositoryMetadata(repository, controller.signal)
      .then((value) => {
        if (!active) return;
        setMetadata(value);
      })
      .catch((error: unknown) => {
        if (!active) return;
        setMetadataError(error instanceof Error ? error.message : String(error));
      });
    fetchRepositoryVisibility(repository, controller.signal)
      .then((value) => {
        if (active) setVisibility(value);
      })
      .catch(() => {
        if (active) setVisibilityFailed(true);
      });
    return () => {
      active = false;
      controller.abort();
    };
  }, [loadedKey, repository]);

  useEffect(() => {
    if (!openMenu) return;
    const onPointerDown = (event: PointerEvent) => {
      if (event.target instanceof Node && actionsRef.current?.contains(event.target)) return;
      setOpenMenu(null);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpenMenu(null);
    };
    document.addEventListener('pointerdown', onPointerDown, true);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown, true);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [openMenu]);

  const base = codePath(repository.owner, repository.name);
  const navItems: Array<{ key: RepositoryActiveItem; label: string; icon: ReactNode; to: string }> = [
    { key: 'code', label: 'Code', icon: <CodeIcon size={16} />, to: base },
    { key: 'issue', label: 'Issues', icon: <IssueIcon size={16} />, to: issuesPath(repository.owner, repository.name) },
    { key: 'pr', label: 'Pull requests', icon: <PullRequestIcon size={16} />, to: pullsPath(repository.owner, repository.name) },
    { key: 'pulse', label: 'Pulse', icon: <PulseIcon size={16} />, to: pulsePath(repository.owner, repository.name) },
  ];

  const starred = metadata?.viewerHasStarred ?? repository.viewerHasStarred;
  const stars = metadata?.stars ?? repository.stars;
  const forks = metadata?.forks ?? repository.forks;
  const watching = metadata?.watching ?? repository.watching;
  const subscription = metadata?.viewerSubscription ?? repository.viewerSubscription;
  const archived = !visibilityFailed && visibility.archived;
  const visibilityLabel = visibility.private ? 'Private' : 'Public';
  const isPullsRoute = location.pathname.includes('/pulls');

  const handleStar = async () => {
    if (busy) return;
    setBusy('star');
    try {
      await updateRepositoryStarred(repository, !starred);
      const next = !starred;
      setMetadata((current) =>
        current ? { ...current, viewerHasStarred: next, stars: Math.max(0, current.stars + (next ? 1 : -1)) } : current,
      );
    } catch (error) {
      showToast({
        title: starred ? 'Could not unstar repository' : 'Could not star repository',
        description: error instanceof Error ? error.message : String(error),
        type: 'error',
      });
      return;
    } finally {
      setBusy(null);
    }
  };

  const handleSubscription = async (next: RepositorySubscription) => {
    setOpenMenu(null);
    if (subscription === next || busy) return;
    setBusy('watch');
    try {
      await updateRepositorySubscription(repository, next);
      setMetadata((current) =>
        current
          ? {
              ...current,
              viewerSubscription: next,
              watching: Math.max(0, current.watching + (next === 'subscribed' ? 1 : subscription === 'subscribed' ? -1 : 0)),
            }
          : current,
      );
    } catch (error) {
      showToast({
        title: 'Could not update repository notifications',
        description: error instanceof Error ? error.message : String(error),
        type: 'error',
      });
      return;
    } finally {
      setBusy(null);
    }
  };

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(repository.htmlUrl);
    } catch {
      return;
    }
  };

  const pickerItems = repositories.map((item) => ({
    key: `${item.owner}/${item.name}`,
    name: item.name,
    org: item.owner,
    avatarUrl: `https://github.com/${encodeURIComponent(item.owner)}.png?size=32`,
    installed: false,
  }));

  return (
    <div className="shrink-0">
      <header
        aria-label={`${repository.fullName} repository navigation`}
        className={`${HEADER_BASE} ${HEADER_EXTRA} ${activeItem === 'code' && archived ? 'border-attention-muted!' : ''}`}
        data-f6-nav="true"
        data-tauri-drag-region="true"
      >
        <div
          data-testid="repository-header-title"
          data-tauri-drag-region="true"
          className={`group/repository-title flex h-11 min-w-0 flex-1 items-center gap-0.5 pl-0.5 ${'basis-24'}`}
        >
          <nav aria-label="Breadcrumbs" className="inline-flex min-w-0 max-w-full items-center gap-1 overflow-hidden">
            <RepoPicker
              repos={pickerItems}
              selectedKeys={new Set([`${repository.owner}/${repository.name}`])}
              onToggle={(key) => {
                setRepoPickerOpen(false);
                const next = repositories.find((item) => `${item.owner}/${item.name}` === key);
                if (next) navigate(codePath(next.owner, next.name));
              }}
              multiple={false}
              maxRepos={pickerItems.length}
              open={repoPickerOpen}
              onOpenChange={setRepoPickerOpen}
              inputPlaceholder="Search repositories"
              emptyText="No repositories found"
              popupClassName="w-80"
              trigger={
                <button
                  type="button"
                  data-tauri-drag-region="false"
                  aria-label="Repository owner"
                  title="Repository owner"
                  className="max-w-[14rem] min-w-0 shrink cursor-default truncate rounded-medium px-1.5 py-0.5 font-normal! text-muted outline-none hover:bg-button-invisible-hover hover:text-default focus-visible:-outline-offset-2 focus-visible:outline-2 focus-visible:outline-focus-default"
                >
                  {repository.owner}
                </button>
              }
            />
            <span aria-hidden="true" className="flex size-4 shrink-0 items-center justify-center opacity-60">
              /
            </span>
            <Link
              to={base}
              data-tauri-drag-region="false"
              className="max-w-[14rem] min-w-0 cursor-default truncate rounded-medium px-1.5 py-0.5 font-semibold! text-default outline-none hover:bg-button-invisible-hover hover:text-default focus-visible:-outline-offset-2 focus-visible:outline-2 focus-visible:outline-focus-default"
            >
              {repository.name}
            </Link>
          </nav>
          {visibilityFailed ? (
            <Label variant="outline" className="shrink-0">
              Visibility unavailable
            </Label>
          ) : (
            <Label variant={archived ? 'attention' : 'outline'} className="shrink-0">
              {visibilityLabel}
              {archived ? ' archive' : ''}
            </Label>
          )}
          <IconButton
            label="Copy repository link"
            description="Copy repository link"
            icon={<LinkIcon size={14} />}
            className="pointer-events-none opacity-0 group-hover/repository-title:pointer-events-auto group-hover/repository-title:opacity-100 focus-visible:pointer-events-auto focus-visible:opacity-100 [@media(any-pointer:coarse)]:pointer-events-auto [@media(any-pointer:coarse)]:opacity-100 [@media(hover:none)]:pointer-events-auto [@media(hover:none)]:opacity-100"
            onClick={copyLink}
          />
        </div>

        <nav
          aria-label="Repository pages"
          className={`order-last flex min-h-9 w-full min-w-0 basis-full shrink-0 grow flex-wrap items-center items-start! gap-1 ${
            activeItem === 'code'
              ? 'ml-[calc(0.5rem-var(--content-leading-inset,0.75rem))]'
              : 'ml-[calc(0.75rem-var(--content-leading-inset,0.75rem))]'
          }`}
        >
          {navItems.map((item) => {
            const current = activeItem === item.key || (item.key === 'pr' && isPullsRoute);
            return (
              <Link
                key={item.key}
                to={{ pathname: item.to, search: current ? location.search : '' }}
                aria-current={current ? 'page' : undefined}
                data-tauri-drag-region="false"
                className={`${NAV_ITEM_BASE} ${current ? 'bg-control-transparent-selected text-default' : 'text-muted'}`}
              >
                {item.icon}
                <span className="truncate">{item.label}</span>
              </Link>
            );
          })}
          <div
            data-testid="repo-token-usage"
            data-tauri-drag-region="false"
            title={`Uploaded tokens: ${tokenUsage.uploadedTokens.toLocaleString()} · Downloaded tokens: ${tokenUsage.downloadedTokens.toLocaleString()}`}
            aria-label={`Uploaded tokens ${tokenUsage.uploadedTokens.toLocaleString()}, downloaded tokens ${tokenUsage.downloadedTokens.toLocaleString()}`}
            className="flex shrink-0 items-center gap-2 px-2 py-1 text-body-small text-muted tabular-nums lining-nums"
          >
            <span className="inline-flex items-center gap-0.5" data-testid="repo-token-uploaded">
              <TokenArrowUpIcon size={12} className="shrink-0 opacity-70" aria-hidden="true" />
              <span>{formatTokenCount(tokenUsage.uploadedTokens)}</span>
            </span>
            <span className="inline-flex items-center gap-0.5" data-testid="repo-token-downloaded">
              <TokenArrowDownIcon size={12} className="shrink-0 opacity-70" aria-hidden="true" />
              <span>{formatTokenCount(tokenUsage.downloadedTokens)}</span>
            </span>
          </div>
        </nav>

        <div
          ref={actionsRef}
          data-testid="repository-header-action"
          data-tauri-drag-region="false"
          className="relative ml-auto flex min-h-11 min-w-0 max-w-full shrink items-center justify-end gap-1.5"
        >
          {metadata ? (
            <div className="flex min-w-0 flex-wrap items-center justify-end gap-1.5">
              <div className="relative">
                <Button
                  size="small"
                  leadingVisual={<EyeIcon size={16} />}
                  trailingVisual={<ChevronDownIcon size={12} />}
                  aria-label={`Watch, ${watching.toLocaleString()} watching`}
                  aria-expanded={openMenu === 'watch'}
                  onClick={() => setOpenMenu((value) => (value === 'watch' ? null : 'watch'))}
                >
                  <span className="flex items-center gap-1.5">
                    <span>Watch</span>
                    <span className={COUNTER_CLASS}>{formatCount(watching)}</span>
                  </span>
                </Button>
                {openMenu === 'watch' ? (
                  <div className={MENU_PANEL} role="menu" aria-label="Notifications">
                    <p className="px-2 pb-1 pt-1.5 text-body-small font-medium text-muted" aria-hidden="true">
                      Notifications
                    </p>
                    <div role="group" className="flex flex-col gap-0.5">
                      {WATCH_OPTIONS.map((option) => (
                        <button
                          key={option.value}
                          type="button"
                          role="menuitemradio"
                          aria-checked={subscription === option.value}
                          className={MENU_ITEM}
                          onClick={() => void handleSubscription(option.value)}
                        >
                          <span className="w-4 shrink-0">{subscription === option.value ? <CheckIcon size={14} /> : null}</span>
                          <span>{option.label}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                ) : null}
              </div>
              <Button
                size="small"
                leadingVisual={<ForkIcon size={16} />}
                aria-label={`Fork, ${forks.toLocaleString()} forks`}
                onClick={() => window.open(`${repository.htmlUrl.replace(/\/$/, '')}/fork`, '_blank', 'noreferrer')}
              >
                <span className="flex items-center gap-1.5">
                  <span>Fork</span>
                  <span className={COUNTER_CLASS}>{formatCount(forks)}</span>
                </span>
              </Button>
              <Button
                size="small"
                aria-label="Star repository"
                aria-pressed={starred}
                leadingVisual={starred ? <StarFilledIcon size={16} className="fill-current text-button-star" /> : <StarIcon size={16} />}
                className="aria-pressed:bg-button-default-rest! aria-pressed:text-button-default-rest! aria-pressed:border-button-default-rest! aria-pressed:hover:bg-button-default-hover! aria-pressed:hover:text-button-default-hover! aria-pressed:hover:border-button-default-hover!"
                onClick={() => void handleStar()}
              >
                <span className="flex items-center gap-1.5">
                  <span>Star</span>
                  <span className={COUNTER_CLASS}>{formatCount(stars)}</span>
                  <span className="sr-only">{stars.toLocaleString()} stars</span>
                </span>
              </Button>
            </div>
          ) : metadataError ? (
            <Button size="small" onClick={onRefreshMetadata}>
              Retry
            </Button>
          ) : null}

          <div className="relative">
            <Button
              variant="primary"
              size="small"
              leadingVisual={<PlusIcon size={16} />}
              trailingVisual={<ChevronDownIcon size={12} />}
              aria-expanded={openMenu === 'new'}
              onClick={() => setOpenMenu((value) => (value === 'new' ? null : 'new'))}
            >
              New
            </Button>
            {openMenu === 'new' ? (
              <div className={MENU_PANEL} role="menu">
                <Link to="/new" className={MENU_ITEM} onClick={() => setOpenMenu(null)}>
                  <span aria-hidden="true" className="flex size-4 items-center justify-center text-muted">
                    <PlusIcon size={14} />
                  </span>
                  <span>New project</span>
                </Link>
                <Link to="/new" className={MENU_ITEM} onClick={() => setOpenMenu(null)}>
                  <span aria-hidden="true" className="flex size-4 items-center justify-center text-muted">
                    <CopilotMarkIcon size={14} />
                  </span>
                  <span>New session</span>
                </Link>
                <Link to="/chats" className={MENU_ITEM} onClick={() => setOpenMenu(null)}>
                  <span aria-hidden="true" className="flex size-4 items-center justify-center text-muted">
                    <CodeIcon size={14} />
                  </span>
                  <span>New chat</span>
                </Link>
                <div className="my-1 h-px bg-border-muted" />
                <button
                  type="button"
                  className={MENU_ITEM}
                  onClick={() => {
                    setOpenMenu(null);
                    setCreateOpen(true);
                  }}
                >
                  <span aria-hidden="true" className="flex size-4 items-center justify-center text-muted">
                    <PlusIcon size={14} />
                  </span>
                  <span>Add repository</span>
                </button>
              </div>
            ) : null}
          </div>

          <div className="relative">
            <IconButton
              label="Repository actions"
              icon={<KebabIcon size={16} />}
              aria-expanded={openMenu === 'actions'}
              onClick={() => setOpenMenu((value) => (value === 'actions' ? null : 'actions'))}
            />
            {openMenu === 'actions' ? (
              <div className={MENU_PANEL} role="menu">
                <button
                  type="button"
                  className={MENU_ITEM}
                  onClick={() => {
                    setOpenMenu(null);
                    window.open(repository.htmlUrl, '_blank', 'noreferrer');
                  }}
                >
                  <span aria-hidden="true" className="flex size-4 items-center justify-center text-muted">
                    <LinkIcon size={14} />
                  </span>
                  <span>Open on GitHub</span>
                </button>
              </div>
            ) : null}
          </div>
        </div>
      </header>
      {activeItem === 'code' && archived ? (
        <div
          role="status"
          className="flex shrink-0 items-center justify-center gap-2 border-b border-attention-muted bg-attention-muted px-4 py-2 text-body-ui text-default"
        >
          <span>
            This repository was archived by the owner
            {visibility.archivedAt ? (
              <>
                {' on '}
                <time dateTime={visibility.archivedAt}>
                  {new Date(visibility.archivedAt).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' })}
                </time>
              </>
            ) : null}
            . It is now read-only.
          </span>
        </div>
      ) : null}
      <CreateRepoDialog
        open={createOpen}
        onOpenChange={setCreateOpen}
        onCreated={() => setCreateOpen(false)}
      />
    </div>
  );
}

export function repositoryNavigationLabel(name: string): string {
  return `${name} repository navigation`;
}
