import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { RightPanelEmptyState, RIGHT_PANEL_ACTION_CLASS } from './EmptyState';
import { RightPanelIcon, type RightPanelIconName } from './icons';
import {
  fetchModelSummary,
  type PanelAccount,
  type PanelModelSummary,
  type PanelSession,
  type PanelWorkspace,
} from './rightPanelApi';

export interface ContextTabProps {
  sessionId: string | null;
  workspaceId: string | null;
  session: PanelSession | null;
  workspace: PanelWorkspace | null;
  account: PanelAccount | null;
  accountsLoaded: boolean;
  accountError: string | null;
  loading: boolean;
  error: string | null;
  onRetry: () => void;
}

function formatTimestamp(value: string | null): string | null {
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleString();
}

function ContextSection({
  title,
  icon,
  action,
  children,
}: {
  title: string;
  icon: RightPanelIconName;
  action?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className="border-b border-muted px-3 py-3 last:border-b-0">
      <div className="mb-2 flex items-center gap-1.5">
        <h3 className="flex min-w-0 flex-1 items-center gap-1.5 text-body-small font-medium text-default">
          <RightPanelIcon name={icon} size={13} className="shrink-0 text-muted" />
          <span className="truncate">{title}</span>
        </h3>
        {action}
      </div>
      {children}
    </section>
  );
}

function ContextRows({ children }: { children: ReactNode }) {
  return <dl className="m-0 flex flex-col gap-1">{children}</dl>;
}

function ContextRow({ label, mono, children }: { label: string; mono?: boolean; children: ReactNode }) {
  return (
    <div className="grid grid-cols-[88px_minmax(0,1fr)] items-baseline gap-x-3 text-body-small">
      <dt className="truncate text-muted">{label}</dt>
      <dd className={`m-0 min-w-0 break-words text-default ${mono ? 'font-mono text-caption' : ''}`} data-selectable="true">
        {children}
      </dd>
    </div>
  );
}

const INLINE_LINK_CLASS = 'text-body-small text-default underline underline-offset-2 hover:text-muted';

export function ContextTab({
  sessionId,
  workspaceId,
  session,
  workspace,
  account,
  accountsLoaded,
  accountError,
  loading,
  error,
  onRetry,
}: ContextTabProps) {
  const [model, setModel] = useState<PanelModelSummary | null>(null);
  const [modelLoading, setModelLoading] = useState(true);
  const [modelToken, setModelToken] = useState(0);

  useEffect(() => {
    let cancelled = false;
    setModelLoading(true);
    fetchModelSummary(sessionId ?? undefined)
      .then((summary) => {
        if (cancelled) return;
        setModel(summary);
      })
      .catch(() => {
        if (cancelled) return;
        setModel({ activeId: null, auto: false, models: [], error: 'Could not load models.' });
      })
      .finally(() => {
        if (!cancelled) setModelLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [sessionId, modelToken]);

  const activeModelLabel = useMemo(() => {
    if (!model) return null;
    if (model.activeId && model.activeId !== 'auto') {
      const match = model.models.find((item) => item.id === model.activeId || item.model === model.activeId);
      return match ? match.displayName : model.activeId;
    }
    if (model.auto || model.activeId === 'auto') return 'Auto';
    return null;
  }, [model]);

  const refreshAll = () => {
    onRetry();
    setModelToken((value) => value + 1);
  };

  const hasContext = Boolean(sessionId || workspaceId || session || workspace || account || model?.models.length);
  if (!hasContext && !loading && accountsLoaded) {
    return (
      <RightPanelEmptyState
        icon="context"
        title="No session context"
        description="Open a workspace or start a session to see its details here."
        showOpenWorkspace
        showConnectGitHub={!account}
      />
    );
  }

  const refreshAction = (
    <button
      type="button"
      aria-label="Refresh context"
      title="Refresh context"
      onClick={refreshAll}
      className="inline-flex size-6 shrink-0 items-center justify-center rounded-small text-muted hover:bg-control-transparent-hover hover:text-default"
    >
      <RightPanelIcon name="refresh" size={13} />
    </button>
  );

  return (
    <div className="flex h-full min-h-0 flex-col overflow-y-auto" data-testid="right-panel-context">
      <ContextSection title="Session" icon="panel" action={refreshAction}>
        {sessionId ? (
          session ? (
            <ContextRows>
              {session.title ? <ContextRow label="Title">{session.title}</ContextRow> : null}
              <ContextRow label="Session ID" mono>
                {session.id}
              </ContextRow>
              <ContextRow label="Status">{session.status ?? 'Idle'}</ContextRow>
              <ContextRow label="Model">{session.model ?? activeModelLabel ?? 'Not set'}</ContextRow>
              {session.messageCount !== null ? <ContextRow label="Messages">{session.messageCount}</ContextRow> : null}
              {formatTimestamp(session.createdAt) ? (
                <ContextRow label="Created">{formatTimestamp(session.createdAt)}</ContextRow>
              ) : null}
              {formatTimestamp(session.updatedAt) ? (
                <ContextRow label="Updated">{formatTimestamp(session.updatedAt)}</ContextRow>
              ) : null}
            </ContextRows>
          ) : loading ? (
            <div className="text-body-small text-muted">Loading session…</div>
          ) : (
            <ContextRows>
              <ContextRow label="Session ID" mono>
                {sessionId}
              </ContextRow>
              <div className="text-body-small text-muted">
                {error && !workspaceId ? error : 'This session was not found.'}
              </div>
            </ContextRows>
          )
        ) : (
          <div className="text-body-small text-muted">No session selected.</div>
        )}
      </ContextSection>

      <ContextSection title="Workspace" icon="workspace">
        {workspace ? (
          <ContextRows>
            <ContextRow label="Name">{workspace.name}</ContextRow>
            {workspace.repositoryFullName ? (
              <ContextRow label="Repository" mono>
                {workspace.repositoryFullName}
              </ContextRow>
            ) : null}
            {workspace.workspaceType ? <ContextRow label="Type">{workspace.workspaceType}</ContextRow> : null}
            <ContextRow label="Git">{workspace.isGit ? 'Git repository' : 'Not a Git repository'}</ContextRow>
            {workspace.baseBranch ? (
              <ContextRow label="Base branch" mono>
                {workspace.baseBranch}
              </ContextRow>
            ) : null}
            {workspace.remoteUrl ? (
              <ContextRow label="Remote" mono>
                {workspace.remoteUrl}
              </ContextRow>
            ) : null}
          </ContextRows>
        ) : workspaceId && loading ? (
          <div className="text-body-small text-muted">Loading workspace…</div>
        ) : workspaceId ? (
          <div className="flex flex-col gap-2">
            <div className="text-body-small text-muted">{error ? error : 'This workspace was not found.'}</div>
            <div className="flex flex-wrap gap-2">
              <a href="/workspaces" className={RIGHT_PANEL_ACTION_CLASS}>
                Open workspace
              </a>
            </div>
          </div>
        ) : (
          <div className="flex flex-col gap-2">
            <div className="text-body-small text-muted">No workspace selected.</div>
            <div className="flex flex-wrap gap-2">
              <a href="/workspaces" className={RIGHT_PANEL_ACTION_CLASS}>
                Open workspace
              </a>
              {!account ? (
                <a href="/onboarding" className={RIGHT_PANEL_ACTION_CLASS}>
                  Connect GitHub
                </a>
              ) : null}
            </div>
          </div>
        )}
      </ContextSection>

      <ContextSection title="Model" icon="model">
        {modelLoading && !model ? (
          <div className="text-body-small text-muted">Loading models…</div>
        ) : model && model.models.length > 0 ? (
          <ContextRows>
            <ContextRow label="Active">{activeModelLabel ?? 'Not set'}</ContextRow>
            <ContextRow label="Available">
              {model.models.length === 1 ? '1 model' : `${model.models.length} models`}
            </ContextRow>
            {model.activeId && activeModelLabel && activeModelLabel !== model.activeId ? (
              <ContextRow label="Model ID" mono>
                {model.activeId}
              </ContextRow>
            ) : null}
          </ContextRows>
        ) : (
          <div className="flex flex-col gap-2">
            <div className="text-body-small text-muted">
              {model?.error && model.error !== 'Could not load models.'
                ? model.error
                : 'No model provider configured. Add an API key in Settings → Model providers.'}
            </div>
            <div className="flex flex-wrap gap-2">
              <a href="/settings" className={RIGHT_PANEL_ACTION_CLASS}>
                Open settings
              </a>
            </div>
          </div>
        )}
      </ContextSection>

      <ContextSection title="Environment" icon="terminal">
        <ContextRows>
          <ContextRow label="Directory" mono>
            {workspace?.path ?? workspace?.displayPath ?? session?.cwd ?? '—'}
          </ContextRow>
          <ContextRow label="Git branch" mono>
            {workspace?.branch ?? '—'}
          </ContextRow>
          <ContextRow label="Session runtime">{session?.executionLocation ?? '—'}</ContextRow>
          <ContextRow label="GitHub host">{account?.host ?? 'Not connected'}</ContextRow>
        </ContextRows>
      </ContextSection>

      <ContextSection title="Account" icon="account">
        {account ? (
          <ContextRows>
            <ContextRow label="Login">
              <span className="inline-flex items-center gap-1.5">
                <span>{account.login}</span>
                {account.isDefault ? (
                  <span className="rounded-full bg-neutral-muted px-1.5 text-caption text-muted">default</span>
                ) : null}
              </span>
            </ContextRow>
            {account.name ? <ContextRow label="Name">{account.name}</ContextRow> : null}
            <ContextRow label="Host">{account.host}</ContextRow>
          </ContextRows>
        ) : !accountsLoaded ? (
          <div className="text-body-small text-muted">Checking GitHub sign-in…</div>
        ) : (
          <div className="flex flex-col gap-2">
            <div className="text-body-small text-muted">
              {accountError ? accountError : 'Not signed in. Sign in to GitHub to clone repositories and sync work.'}
            </div>
            <div className="flex flex-wrap gap-2">
              <a href="/onboarding" className={RIGHT_PANEL_ACTION_CLASS}>
                Connect GitHub
              </a>
            </div>
            {accountError ? (
              <a href="/settings" className={INLINE_LINK_CLASS}>
                Check account settings
              </a>
            ) : null}
          </div>
        )}
      </ContextSection>
    </div>
  );
}

export default ContextTab;
