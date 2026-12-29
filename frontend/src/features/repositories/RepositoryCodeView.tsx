import { useEffect, useId, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import type {
  RepositoryCodeResult,
  RepositoryDirectoryResult,
  RepositoryFileEntry,
  RepositoryFileLastCommit,
  RepositoryLatestCommit,
  RepositorySummary,
} from '@shared/domain/repositories';
import { fetchRepositoryCode, fetchRepositoryMetadata } from './api';
import { BranchPicker } from './BranchPicker';
import { copyTextToClipboard } from './clipboard';
import { CommitAuthors } from './CommitAuthors';
import { CommitMessage } from './CommitMessage';
import { FilePreview } from './FilePreview';
import { FileTree } from './FileTree';
import { MetadataPanel, type MetadataPanelState } from './MetadataPanel';
import { ReadmePanel } from './ReadmePanel';
import { codePath, commitsPath, formatRelativeTime, githubBlobUrl, stripPullRequestSuffix } from './format';
import {
  ChevronRightIcon,
  FileIcon,
  FolderIcon,
  HistoryIcon,
  KebabIcon,
  RepoIcon,
  SearchIcon,
} from './icons';
import { Button, IconButton, RepositoryLoading, Spinner } from './ui';

type CodeState = { status: 'loading' } | { status: 'error'; error: string } | { status: 'ready'; data: RepositoryCodeResult };

export interface RepositoryCodeViewProps {
  repository: RepositorySummary;
  path: string;
  reference?: string;
}

const LATEST_COMMIT_BAR =
  'flex min-h-11 flex-wrap items-center gap-x-2 gap-y-1 border-b border-default bg-muted pl-3 pr-2 py-2 text-body-small';
const EMPTY_STATE_CLASS =
  'group flex min-h-40 w-full flex-col items-center justify-center rounded-t-large rounded-b-large border border-default px-4 py-6 pb-8 text-center text-muted';
const BREADCRUMB_LINK =
  'rounded-small text-accent underline-offset-2 hover:underline focus-visible:outline-2 focus-visible:-outline-offset-1 focus-visible:outline-focus-default';
const TREE_ROW_LINK =
  "flex min-h-6 min-w-0 cursor-default items-center gap-2 rounded-small text-body-ui after:absolute after:inset-0 after:content-[''] focus-visible:outline-none focus-visible:after:outline-2 focus-visible:after:-outline-offset-1 focus-visible:after:outline-focus-default";
const OPTIONS_MENU_PANEL =
  'absolute right-0 top-full z-50 mt-1 min-w-52 rounded-large border border-default bg-default p-1 shadow-lg';
const OPTIONS_MENU_ITEM =
  'flex w-full cursor-default items-center gap-2 rounded-medium px-2 py-1.5 text-left text-body-ui text-default outline-none hover:bg-control-transparent-hover focus-visible:outline-2 focus-visible:-outline-offset-1 focus-visible:outline-focus-default';

function DirectoryOptionsMenu({ path, permalink }: { path: string; permalink: string }) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: PointerEvent) => {
      if (event.target instanceof Node && containerRef.current?.contains(event.target)) return;
      setOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    document.addEventListener('pointerdown', onPointerDown, true);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown, true);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  return (
    <div ref={containerRef} className="relative ml-auto">
      <IconButton
        label="Directory options"
        icon={<KebabIcon size={16} />}
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
      />
      {open ? (
        <div className={OPTIONS_MENU_PANEL} role="menu" aria-label="Directory options">
          <button
            type="button"
            role="menuitem"
            className={OPTIONS_MENU_ITEM}
            onClick={() => {
              setOpen(false);
              void copyTextToClipboard(path, {
                success: 'Copied repository path.',
                failure: 'Could not copy the repository path.',
              });
            }}
          >
            Copy path
          </button>
          <button
            type="button"
            role="menuitem"
            className={OPTIONS_MENU_ITEM}
            onClick={() => {
              setOpen(false);
              void copyTextToClipboard(permalink, {
                success: 'Copied repository permalink.',
                failure: 'Could not copy the repository permalink.',
              });
            }}
          >
            Copy permalink
          </button>
        </div>
      ) : null}
    </div>
  );
}

function entryTypeLabel(kind: RepositoryFileEntry['kind']): string {
  if (kind === 'directory') return 'Folder';
  if (kind === 'symlink') return 'Symbolic link';
  if (kind === 'submodule') return 'Submodule';
  return 'File';
}

function EmptyBlock({ title, description, action }: { title: string; description: ReactNode; action?: ReactNode }) {
  return (
    <div className={EMPTY_STATE_CLASS}>
      <div role="alert" className="flex w-full max-w-2xl flex-col items-center justify-center">
        <div className="mb-2 text-muted" aria-hidden="true">
          <RepoIcon size={24} />
        </div>
        <h2 className="text-title-small font-semibold text-default group-data-[size=small]:text-body-medium">{title}</h2>
        <p className="mt-1.5 break-words text-body-ui text-muted" data-selectable="true">
          {description}
        </p>
        {action ? <div className="mt-3 flex flex-wrap items-center justify-center gap-2">{action}</div> : null}
      </div>
    </div>
  );
}

interface LatestCommitBarProps {
  repository: RepositorySummary;
  path: string;
  reference: string;
  latestCommit?: RepositoryLatestCommit | null;
  pending?: boolean;
  unavailable?: boolean;
  onRetry?: () => void;
}

function LatestCommitBar({ repository, path, reference, latestCommit, pending, unavailable, onRetry }: LatestCommitBarProps) {
  if (latestCommit) {
    const message = latestCommit.pullRequestNumber
      ? stripPullRequestSuffix(latestCommit.message)
      : latestCommit.message;
    return (
      <div className={LATEST_COMMIT_BAR}>
        <CommitAuthors
          className="text-body-ui"
          author={{
            name: latestCommit.authorName,
            avatarUrl: latestCommit.authorAvatarUrl,
            user: latestCommit.authorLogin ? { login: latestCommit.authorLogin } : null,
          }}
          coauthors={latestCommit.coauthors}
        />
        <h3 className="sr-only">Latest commit</h3>
        <div className="flex min-w-0 flex-1 items-center gap-2 text-body-ui" data-selectable="true">
          <span className="min-w-0 flex-1">
            <CommitMessage
              message={message}
              owner={repository.owner}
              repo={repository.name}
              pullRequestNumber={latestCommit.pullRequestNumber}
              htmlUrl={repository.htmlUrl}
              className="block min-w-0 truncate"
            />
          </span>
          <time
            dateTime={latestCommit.committedAt}
            title={new Date(latestCommit.committedAt).toLocaleString()}
            className="shrink-0 whitespace-nowrap text-body-small text-muted"
          >
            {formatRelativeTime(latestCommit.committedAt)}
          </time>
        </div>
        <Link
          to={commitsPath(repository.owner, repository.name, reference, path)}
          className="inline-flex h-7 shrink-0 items-center gap-1.5 rounded-medium border border-button-invisible-rest bg-button-invisible-rest px-2 text-body-small font-semibold text-button-invisible-rest hover:bg-button-invisible-hover hover:text-button-invisible-hover"
        >
          <HistoryIcon size={16} />
          {path ? 'History' : <>{latestCommit.commitCount.toLocaleString()} {latestCommit.commitCount === 1 ? 'commit' : 'commits'}</>}
        </Link>
      </div>
    );
  }
  if (pending) {
    return (
      <div className={LATEST_COMMIT_BAR} aria-hidden="true">
        <Spinner size="small" srText={null} />
        <div className="min-w-0 flex-1">
          <div className="h-4 w-[65%] animate-pulse rounded-small bg-neutral-muted" />
        </div>
      </div>
    );
  }
  if (unavailable) {
    return (
      <div className={LATEST_COMMIT_BAR}>
        <span className="min-w-0 flex-1" data-selectable="true">
          Latest commit could not be loaded. Refresh the repository to try again.
        </span>
        <Button size="small" onClick={onRetry}>
          Retry
        </Button>
      </div>
    );
  }
  return null;
}

function EntryLastCommit({ entry, repository }: { entry: RepositoryFileEntry; repository: RepositorySummary }) {
  const lastCommit: RepositoryFileLastCommit | null | undefined = entry.lastCommit;
  if (lastCommit) {
    return (
      <>
        <span className="hidden min-w-0 truncate text-body-ui text-muted @xl/repository-code:block" data-selectable="true">
          <span className="relative block min-w-0">
            <CommitMessage
              message={lastCommit.message}
              owner={repository.owner}
              repo={repository.name}
              pullRequestNumber={lastCommit.pullRequestNumber ?? undefined}
              htmlUrl={repository.htmlUrl}
              className="block min-w-0 truncate"
            />
          </span>
        </span>
        <span className="flex shrink-0 justify-end whitespace-nowrap text-body-ui text-muted">
          <time dateTime={lastCommit.committedAt} title={new Date(lastCommit.committedAt).toLocaleString()} className="relative">
            {formatRelativeTime(lastCommit.committedAt)}
          </time>
        </span>
      </>
    );
  }
  return (
    <span className="col-start-2 shrink-0 text-body-small text-muted @xl/repository-code:col-start-auto @xl/repository-code:col-span-2">
      {entry.lastCommitUnavailable ? 'Commit unavailable' : 'No commits yet'}
    </span>
  );
}

export function RepositoryCodeView({ repository, path, reference }: RepositoryCodeViewProps) {
  const navigate = useNavigate();
  const [rootState, setRootState] = useState<CodeState>({ status: 'loading' });
  const [contentState, setContentState] = useState<CodeState>({ status: 'loading' });
  const [metadataState, setMetadataState] = useState<MetadataPanelState>({ status: 'loading' });
  const [reloadToken, setReloadToken] = useState(0);
  const [showAllFiles, setShowAllFiles] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const filesHeadingId = useId();
  const target = useMemo(
    () => ({ owner: repository.owner, repo: repository.name, accountId: repository.githubAccountId }),
    [repository.owner, repository.name, repository.githubAccountId],
  );

  useEffect(() => {
    let active = true;
    const controller = new AbortController();
    setRootState({ status: 'loading' });
    setContentState({ status: 'loading' });
    setShowAllFiles(false);

    const loadPath = (root: RepositoryCodeResult): Promise<void> => {
      if (!path) {
        setContentState({ status: 'ready', data: root });
        return Promise.resolve();
      }
      return fetchRepositoryCode(
        { target, path, reference: root.reference, commitSha: "commitSha" in root ? root.commitSha ?? undefined : undefined },
        controller.signal,
      ).then((result) => {
        if (active) setContentState({ status: 'ready', data: result });
      });
    };

    fetchRepositoryCode({ target, path: '', reference }, controller.signal)
      .then((root) => {
        if (!active) return undefined;
        setRootState({ status: 'ready', data: root });
        return loadPath(root);
      })
      .catch((error: unknown) => {
        if (!active) return;
        const message = error instanceof Error ? error.message : String(error);
        setRootState({ status: 'error', error: message });
        setContentState({ status: 'error', error: message });
      });

    return () => {
      active = false;
      controller.abort();
    };
  }, [reference, reloadToken, repository.fullName, path, target]);

  useEffect(() => {
    if (path) return;
    const controller = new AbortController();
    let active = true;
    setMetadataState({ status: 'loading' });
    fetchRepositoryMetadata(target, controller.signal)
      .then((data) => {
        if (active) setMetadataState({ status: 'ready', data });
      })
      .catch((error: unknown) => {
        if (!active) return;
        setMetadataState({ status: 'error', error: error instanceof Error ? error.message : String(error) });
      });
    return () => {
      active = false;
      controller.abort();
    };
  }, [reloadToken, path, repository.fullName, target]);

  const isPathView = path.length > 0;
  const rootReady = rootState.status === 'ready' ? rootState.data : null;
  const currentReference =
    rootState.status === 'ready' ? rootState.data.reference : reference || repository.defaultBranch;
  const defaultBranch =
    rootState.status === 'ready' ? rootState.data.defaultBranch : repository.defaultBranch;
  const rootCommitSha = rootReady && rootReady.kind !== 'empty' ? rootReady.commitSha : null;
  const rootEntries: RepositoryFileEntry[] =
    rootReady && rootReady.kind === 'directory' ? rootReady.entries : [];
  const currentDirectory =
    contentState.status === 'ready' && contentState.data.kind === 'directory' ? contentState.data : null;


  const refresh = () => setReloadToken((value) => value + 1);

  const navigateToBranch = (nextReference: string) => {
    navigate(codePath(repository.owner, repository.name, path, nextReference));
  };

  const openSearch = () => {
    setSearchOpen(true);
  };

  const sidebar = (
    <aside
      aria-labelledby={filesHeadingId}
      data-testid={isPathView ? 'repository-file-tree' : 'repository-metadata'}
      className={`relative min-h-0 shrink-0 flex-col ${
        isPathView
          ? 'hidden border-r border-muted @3xl/repository-code:flex [&_.text-body-medium]:text-body-ui [&_.text-body-small]:text-body-ui'
          : 'flex w-full border-t border-muted @3xl/repository-code:w-[var(--repository-sidebar-width)] @3xl/repository-code:border-t-0 @3xl/repository-code:border-l'
      }`}
      style={{ '--repository-sidebar-width': '320px' } as CSSProperties}
    >
      {isPathView ? (
        <div className="shrink-0 px-3 pt-3" data-testid="repository-file-tree-header">
          <h2 id={filesHeadingId} className="sr-only">
            Files
          </h2>
          <div className="flex min-w-0 items-center gap-2">
            <div className="min-w-0 flex-1">
              <BranchPicker
                repository={repository}
                reference={rootReady?.reference}
                defaultBranch={defaultBranch}
                onChange={navigateToBranch}
                block
              />
            </div>
            <IconButton
              label="Search files and folders"
              icon={<SearchIcon size={16} />}
              onClick={openSearch}
            />
          </div>
          {searchOpen ? (
            <input
              autoFocus
              value={searchQuery}
              onChange={(event) => setSearchQuery(event.target.value)}
              placeholder="Search files and folders"
              aria-label="Search files and folders"
              className="mt-2 w-full rounded-medium border border-default bg-default px-2 py-1.5 text-body-small text-default outline-none focus-visible:outline-2 focus-visible:-outline-offset-1 focus-visible:outline-focus-default"
            />
          ) : null}
        </div>
      ) : (
        <h2 id={filesHeadingId} className="sr-only">
          {isPathView ? 'Repository files' : 'Repository information'}
        </h2>
      )}
      <div className="flex min-h-0 flex-1 flex-col overflow-y-auto">
        {isPathView ? (
          rootState.status === 'loading' ? (
            <div role="status" aria-label="Repository files are loading." className="p-3 text-body-small text-muted">
              Loading…
            </div>
          ) : rootState.status === 'error' ? (
            <p className="p-3 text-body-small text-muted">
              {rootState.error.includes('This branch does not exist in the repository.')
                ? 'Choose another branch to browse its files.'
                : 'Files could not be loaded. Use Retry to try again.'}
            </p>
          ) : rootReady?.kind === 'empty' ? (
            <p className="p-3 text-body-small text-muted">No files yet.</p>
          ) : rootReady?.kind === 'directory' && rootReady.commitSha ? (
            <FileTree
              repository={repository}
              reference={rootReady.reference}
              commitSha={rootReady.commitSha}
              entries={rootEntries}
              currentPath={path}
              filter={searchOpen ? searchQuery : ''}
              onSelectDirectory={(nextPath) => navigate(codePath(repository.owner, repository.name, nextPath, currentReference))}
              onSelectFile={(nextPath) => navigate(codePath(repository.owner, repository.name, nextPath, currentReference))}
            />
          ) : (
            <p className="p-3 text-body-small text-muted">The file tree is unavailable.</p>
          )
        ) : (
          <MetadataPanel state={metadataState} onRetry={refresh} />
        )}
      </div>
    </aside>
  );

  const branchControl = (
    <BranchPicker
      repository={repository}
      reference={rootReady?.reference}
      defaultBranch={defaultBranch}
      onChange={navigateToBranch}
      block={!isPathView}
      previewLoading={rootState.status === 'loading'}
    />
  );

  const renderContent = () => {
    if (contentState.status === 'loading' || (isPathView && rootState.status === 'loading')) {
      return (
        <div className="flex overflow-hidden rounded-medium border border-default">
          <RepositoryLoading />
        </div>
      );
    }
    if (contentState.status === 'error') {
      const error = contentState.error;
      if (error.includes('This branch does not exist in the repository.')) {
        return (
          <EmptyBlock
            title="This branch doesn't exist"
            description={
              reference
                ? `No branch named ${reference} was found. It may have been deleted or renamed.`
                : 'It may have been deleted or renamed.'
            }
            action={
              <Button size="small" onClick={() => navigate(codePath(repository.owner, repository.name, path))}>
                Go to default branch
              </Button>
            }
          />
        );
      }
      if (error.includes('This path does not exist on the selected branch.')) {
        return (
          <EmptyBlock
            title="This path isn't on this branch"
            description="Choose another branch, or go to the branch root to browse its files."
          />
        );
      }
      const signInRequired = /sign in to github/i.test(error);
      return (
        <EmptyBlock
          title="Repository files could not be loaded"
          description={error}
          action={
            signInRequired ? (
              <>
                <Button size="small" variant="primary" onClick={() => navigate('/settings?section=account')}>
                  Connect GitHub account
                </Button>
                <Button size="small" onClick={refresh}>
                  Retry
                </Button>
              </>
            ) : (
              <Button size="small" onClick={refresh}>
                Retry
              </Button>
            )
          }
        />
      );
    }
    const data = contentState.data;
    if (data.kind === 'empty') {
      return (
        <EmptyBlock
          title="This repository is empty"
          description="Files will appear here after the first commit is pushed to GitHub."
        />
      );
    }
    if (data.kind === 'directory') {
      return (
        <DirectoryListing
          repository={repository}
          data={data}
          path={path}
          currentReference={currentReference}
          showAllFiles={showAllFiles}
          onToggleShowAll={() => setShowAllFiles((value) => !value)}
          onRetry={refresh}
        />
      );
    }
    return (
      <FilePreview
        repository={repository}
        path={path}
        preview={data.preview}
        size={data.size}
        reference={data.reference}
        commitSha={data.commitSha}
      />
    );
  };

  const latestCommitDirectory = rootReady && rootReady.kind === 'directory' ? rootReady : null;
  const pathViewSource = currentDirectory ?? latestCommitDirectory;
  const directoryPermalink = githubBlobUrl(
    repository.htmlUrl,
    currentDirectory?.commitSha ?? rootCommitSha ?? currentReference,
    path,
    'tree',
  );

  return (
    <div className="@container/repository-code flex min-h-0 min-w-0 flex-1 flex-col">
      <div
        data-testid="repository-code-body"
        className="flex min-h-0 min-w-0 flex-1 flex-col overflow-auto @3xl/repository-code:flex-row @3xl/repository-code:overflow-hidden"
      >
        {isPathView ? sidebar : null}
        <div
          className={`flex min-w-0 flex-col px-4 pb-4 ${
            isPathView
              ? 'min-h-0 flex-1 overflow-auto'
              : 'shrink-0 overflow-visible @3xl/repository-code:min-h-0 @3xl/repository-code:flex-1 @3xl/repository-code:overflow-auto'
          }`}
        >
          <div
            data-testid="repository-code-content"
            className={isPathView ? 'flex w-full flex-1 flex-col gap-4' : 'mx-auto flex w-full max-w-[900px] flex-1 flex-col gap-4'}
          >
            <div
              className={
                isPathView
                  ? 'flex flex-wrap items-center gap-2 pt-3 @3xl/repository-code:hidden'
                  : '-mb-1 flex flex-wrap items-center gap-2 pt-4'
              }
            >
              <div className={isPathView ? 'min-w-0 flex-1' : 'contents'}>{branchControl}</div>
              <Button
                size="small"
                className={`ml-auto cursor-text border-muted! bg-default! pl-1.5! pr-1! font-normal! text-control-placeholder! shadow-none! hover:border-default! hover:bg-control-transparent-hover! hover:text-default! active:bg-default! ${
                  isPathView ? 'w-auto' : 'w-80 max-w-full'
                }`}
                leadingVisual={<SearchIcon size={16} />}
                aria-label="Search files and folders"
                onClick={openSearch}
              >
                {isPathView ? null : <span className="pr-3">Search files and folders</span>}
              </Button>
              <Button size="small" variant="invisible" aria-label="Refresh repository" onClick={refresh}>
                Refresh
              </Button>
            </div>

            {isPathView ? (
              <nav className="-mb-1 flex min-h-10 min-w-0 flex-wrap items-center gap-1 whitespace-normal pt-3" aria-label="Breadcrumbs">
                <Link
                  to={codePath(repository.owner, repository.name, '', currentReference)}
                  aria-label="Repository root"
                  className="-mr-1 flex size-6 shrink-0 cursor-default items-center justify-center rounded-medium text-muted outline-none hover:bg-control-transparent-hover hover:text-default focus-visible:-outline-offset-1 focus-visible:outline-2 focus-visible:outline-focus-default"
                >
                  <ChevronRightIcon size={14} />
                </Link>
                {path.split('/').filter(Boolean).map((segment, index, all) => {
                  const fullPath = all.slice(0, index + 1).join('/');
                  const current = index === all.length - 1;
                  return (
                    <span key={fullPath} className="inline-flex min-w-0 items-center gap-1">
                      {index > 0 ? (
                        <span aria-hidden="true" className="flex size-4 shrink-0 items-center justify-center opacity-60">
                          <ChevronRightIcon size={12} />
                        </span>
                      ) : null}
                      {current ? (
                        <h2
                          aria-current="page"
                          tabIndex={-1}
                          data-repository-code-heading=""
                          className="min-w-0 break-all rounded-small text-body-ui font-semibold text-default focus-visible:outline-2 focus-visible:outline-focus-default"
                          data-selectable="true"
                        >
                          {segment}
                        </h2>
                      ) : (
                        <Link
                          to={codePath(repository.owner, repository.name, fullPath, currentReference)}
                          className={`${BREADCRUMB_LINK} min-w-0 cursor-default! break-all text-default! underline-offset-2`}
                          data-selectable="true"
                        >
                          {segment}
                        </Link>
                      )}
                    </span>
                  );
                })}
                {currentDirectory ? <DirectoryOptionsMenu path={path} permalink={directoryPermalink} /> : null}
              </nav>
            ) : null}

            {isPathView && pathViewSource ? (
              <div className="overflow-hidden rounded-medium border border-default [&>section>div]:border-b-0">
                <section aria-label="Latest commit" data-focus-ring-container="" tabIndex={-1}>
                  <LatestCommitBar
                    repository={repository}
                    path={path}
                    reference={currentReference}
                    latestCommit={pathViewSource.latestCommit}
                    pending={Boolean(pathViewSource.latestCommitUnavailable === false && !pathViewSource.latestCommit)}
                    unavailable={pathViewSource.latestCommitUnavailable === true}
                    onRetry={refresh}
                  />
                </section>
              </div>
            ) : null}

            {renderContent()}

            {!isPathView &&
            contentState.status === 'ready' &&
            contentState.data.kind === 'directory' ? (
              <ReadmePanel
                repository={repository}
                reference={contentState.data.reference}
                commitSha={contentState.data.commitSha}
                entries={contentState.data.entries}
              />
            ) : null}
          </div>
        </div>
        {!isPathView ? sidebar : null}
      </div>
    </div>
  );
}

interface DirectoryListingProps {
  repository: RepositorySummary;
  data: RepositoryDirectoryResult;
  path: string;
  currentReference: string;
  showAllFiles: boolean;
  onToggleShowAll: () => void;
  onRetry: () => void;
}

const PAGE_SIZE = 100;
const COLLAPSED_COUNT = 10;

function DirectoryListing({
  repository,
  data,
  path,
  currentReference,
  showAllFiles,
  onToggleShowAll,
  onRetry,
}: DirectoryListingProps) {
  const headingId = useId();
  const entries = data.entries;
  const collapsible = path === '' && entries.length > COLLAPSED_COUNT;
  const visibleEntries = collapsible && !showAllFiles ? entries.slice(0, COLLAPSED_COUNT) : entries.slice(0, PAGE_SIZE);
  const hasUnavailableCommit = entries.some((entry) => entry.lastCommitUnavailable);
  return (
    <section
      aria-labelledby={headingId}
      data-focus-ring-container=""
      tabIndex={-1}
      className="overflow-hidden rounded-medium border border-default font-sans text-body-ui focus-visible:outline-2 focus-visible:-outline-offset-1 focus-visible:outline-focus-default"
    >
      <h2 id={headingId} className="sr-only">
        Files
      </h2>
      {data.truncated ? (
        <p className="border-b border-default p-3 text-body-small text-muted" role="status">
          GitHub returned an incomplete directory listing. Open this folder on GitHub to see more.
        </p>
      ) : null}
      {path === '' ? (
        <LatestCommitBar
          repository={repository}
          path=""
          reference={data.reference}
          latestCommit={data.latestCommit}
          pending={data.latestCommitUnavailable === false && !data.latestCommit}
          unavailable={data.latestCommitUnavailable === true}
          onRetry={onRetry}
        />
      ) : null}
      {hasUnavailableCommit ? (
        <div className="flex items-center gap-2 border-b border-default px-3 py-2 text-body-small text-muted">
          <span className="min-w-0 flex-1" data-selectable="true">
            Some file commit details could not be loaded.
          </span>
          <Button size="small" onClick={onRetry}>
            Retry
          </Button>
        </div>
      ) : null}
      {path ? (
        <Link
          to={codePath(repository.owner, repository.name, path.split('/').slice(0, -1).join('/'), currentReference)}
          className="flex min-h-10 w-full cursor-default items-center gap-2 border-b border-default px-3 py-2 text-body-ui hover:bg-control-transparent-hover focus-visible:outline-2 focus-visible:-outline-offset-1 focus-visible:outline-focus-default"
        >
          <span aria-hidden="true" className="flex size-5 shrink-0 items-center justify-center text-muted">
            <FolderIcon size={16} />
          </span>
          <span>
            .. <span className="sr-only">Parent folder</span>
          </span>
        </Link>
      ) : null}
      {entries.length === 0 ? (
        <p className="p-4 text-body-medium text-muted">This folder is empty.</p>
      ) : (
        <ul
          id={`${headingId}-list`}
          aria-labelledby={headingId}
          className="grid grid-cols-[minmax(0,1fr)_auto] @xl/repository-code:grid-cols-[minmax(140px,0.8fr)_minmax(0,1.2fr)_4rem]"
        >
          {visibleEntries.map((entry, index) => {
            const descriptionId = `${headingId}-${index}`;
            const href = codePath(repository.owner, repository.name, entry.path, currentReference);
            return (
              <li
                key={entry.path}
                className="relative col-span-2 grid min-w-0 grid-cols-subgrid items-center gap-3 border-b border-muted px-3 py-2 last:border-b-0 hover:bg-control-transparent-hover focus-within:bg-control-transparent-hover @xl/repository-code:col-span-3"
              >
                <Link to={href} className={TREE_ROW_LINK} aria-label={entry.name} aria-describedby={descriptionId}>
                  <span aria-hidden="true" className="flex size-5 shrink-0 items-center justify-center text-muted">
                    {entry.kind === 'directory' ? <FolderIcon size={16} /> : <FileIcon size={16} />}
                  </span>
                  <span className="min-w-0 flex-1 truncate">{entry.name}</span>
                  <span id={descriptionId} className="sr-only">
                    {entryTypeLabel(entry.kind)}
                  </span>
                </Link>
                <EntryLastCommit entry={entry} repository={repository} />
              </li>
            );
          })}
        </ul>
      )}
      {collapsible ? (
        <div className="border-t border-default">
          <Button
            variant="invisible"
            block
            size="small"
            className="h-9! scroll-mt-24 rounded-none! font-normal!"
            aria-expanded={showAllFiles}
            onClick={onToggleShowAll}
          >
            {showAllFiles ? 'Show fewer files' : 'Show all files'}
          </Button>
        </div>
      ) : null}
    </section>
  );
}
