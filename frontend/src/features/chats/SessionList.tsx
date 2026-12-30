import { useEffect, useMemo, useRef, useState, type MouseEvent } from 'react';
import type { SessionRecord } from '@shared/domain/sessions';
import { cx } from '@/lib/utils';
import {
  sessionActions,
  sessionStore,
  useSessionStore,
  type SessionStoreState,
} from '@/stores/sessionStore';
import { SessionRow } from './SessionRow';
import {
  NO_SESSIONS_FILTERED_TEXT,
  NO_SESSIONS_YET_TEXT,
  PINNED_SECTION_LABEL,
  SESSION_DETAIL_FIELD_OPTIONS,
  SESSION_ENVIRONMENT_FILTER_OPTIONS,
  SESSION_PULL_REQUEST_FILTER_OPTIONS,
  SESSIONS_SECTION_LABEL,
  SESSION_SORT_MODE_LABELS,
  SESSION_SORT_MODES,
  SESSION_SOURCE_FILTER_OPTIONS,
  SESSION_STATUS_FILTER_OPTIONS,
  SESSION_VIEW_MODE_LABELS,
  SESSION_VIEW_MODES,
  SESSIONS_LOAD_ERROR_DESCRIPTION,
  SESSIONS_LOAD_ERROR_TITLE,
  SESSIONS_RETRYING_ARIA_LABEL,
  SESSIONS_RETRYING_LABEL,
  SESSIONS_RETRY_ARIA_LABEL,
  SESSIONS_RETRY_LABEL,
  hasActiveSessionFilters,
  projectSessions,
  resolveSessionDetailDescription,
  type SessionFilterState,
  type SessionSection,
} from './sessionPresentation';

export interface SessionsSectionProps {
  onSelectSession?: (sessionId: string) => void;
  onNewSession?: () => void;
  onOpenInGrid?: (sessionIds: string[]) => void;
  onArchiveSession?: (sessionId: string) => void;
  onDeleteSession?: (sessionId: string) => void;
  className?: string;
  showHeader?: boolean;
  showNewSessionButton?: boolean;
  emptyMessage?: string;
}

function SlidersIcon() {
  return (
    <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true">
      <path
        d="M2 4.5h4M8.5 4.5H14M2 8h7.5M12 8h2M2 11.5h2M6 11.5h8"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.3"
        strokeLinecap="round"
      />
      <circle cx="7" cy="4.5" r="1.4" fill="currentColor" />
      <circle cx="10.8" cy="8" r="1.4" fill="currentColor" />
      <circle cx="4.5" cy="11.5" r="1.4" fill="currentColor" />
    </svg>
  );
}

function PlusIcon() {
  return (
    <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true">
      <path d="M8 3v10M3 8h10" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
    </svg>
  );
}

function Checkmark() {
  return (
    <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true">
      <path d="M3.5 8.3 6.6 11.2 12.5 5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function FolderIcon() {
  return (
    <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true">
      <path
        d="M1.75 3.5A1.25 1.25 0 0 1 3 2.25h3.1c.33 0 .65.13.88.37l.9.88H13A1.25 1.25 0 0 1 14.25 4.75v7.5A1.25 1.25 0 0 1 13 13.5H3a1.25 1.25 0 0 1-1.25-1.25v-8.75Z"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.25"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function ChevronIcon({ expanded }: { expanded: boolean }) {
  return (
    <svg viewBox="0 0 16 16" width="12" height="12" aria-hidden="true" className={expanded ? 'rotate-90' : undefined}>
      <path d="M6 3.5 10.5 8 6 12.5" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

const HEADER_ITEM_CLASS =
  'flex min-h-7 w-full cursor-default items-center justify-between gap-2 rounded-medium px-2 py-1 text-left text-body-ui text-default outline-none select-none hover:bg-control-transparent-hover';

function MenuGroupTitle({ children, detail }: { children: string; detail?: string }) {
  return (
    <div className="flex items-center justify-between gap-4 px-2 py-1 text-caption leading-caption font-medium text-muted">
      <span className="text-default">{children}</span>
      {detail ? <span className="text-muted">{detail}</span> : null}
    </div>
  );
}

interface SessionsConfigMenuProps {
  state: SessionStoreState;
  visibleCount: number;
  sectionIds: string[];
  onClose: () => void;
  onOpenInGrid: () => void;
}

function SessionsConfigMenu({ state, visibleCount, sectionIds, onClose, onOpenInGrid }: SessionsConfigMenuProps) {
  const collapsedCount = sectionIds.filter((id) => state.collapsedSectionIds.includes(id)).length;
  const hasSections = sectionIds.length > 0;
  const allExpanded = collapsedCount === 0;
  const menuRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target;
      if (!(target instanceof Node)) return;
      if (menuRef.current?.contains(target)) return;
      const trigger = (target instanceof Element ? target.closest('[data-session-config-trigger]') : null) ?? null;
      if (trigger) return;
      onClose();
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onClose();
      }
    };
    document.addEventListener('pointerdown', onPointerDown, true);
    document.addEventListener('keydown', onKeyDown, true);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown, true);
      document.removeEventListener('keydown', onKeyDown, true);
    };
  }, [onClose]);

  return (
    <div
      ref={menuRef}
      role="menu"
      aria-label="Sessions"
      className="absolute right-2 top-7 z-context-menu w-60 rounded-large surface-floating bg-clip-padding px-1 py-2 text-body-ui shadow-[var(--shadow-floating-border-medium)] outline-none"
      data-sidebar-session-configuration-menu=""
    >
      <MenuGroupTitle detail={SESSION_VIEW_MODE_LABELS[state.viewMode]}>Group by</MenuGroupTitle>
      {SESSION_VIEW_MODES.map((mode) => (
        <button
          key={mode}
          type="button"
          role="menuitemradio"
          aria-checked={state.viewMode === mode}
          className={HEADER_ITEM_CLASS}
          onClick={() => {
            sessionActions.setViewMode(mode);
          }}
        >
          <span>{SESSION_VIEW_MODE_LABELS[mode]}</span>
          {state.viewMode === mode ? <Checkmark /> : null}
        </button>
      ))}
      <div role="separator" className="mx-2 my-1 h-px bg-(--border-color-subtle)" />
      <MenuGroupTitle detail={SESSION_SORT_MODE_LABELS[state.sortMode]}>Sort by</MenuGroupTitle>
      {SESSION_SORT_MODES.map((mode) => (
        <button
          key={mode}
          type="button"
          role="menuitemradio"
          aria-checked={state.sortMode === mode}
          className={HEADER_ITEM_CLASS}
          onClick={() => {
            sessionActions.setSortMode(mode);
          }}
        >
          <span>{SESSION_SORT_MODE_LABELS[mode]}</span>
          {state.sortMode === mode ? <Checkmark /> : null}
        </button>
      ))}
      <div role="separator" className="mx-2 my-1 h-px bg-(--border-color-subtle)" />
      <MenuGroupTitle>Show</MenuGroupTitle>
      {SESSION_DETAIL_FIELD_OPTIONS.map((option) => {
        const checked = state.detailFields.includes(option.value);
        return (
          <button
            key={option.value}
            type="button"
            role="menuitemcheckbox"
            aria-checked={checked}
            className={HEADER_ITEM_CLASS}
            onClick={() => sessionActions.toggleDetailField(option.value)}
          >
            <span>{option.label}</span>
            {checked ? <Checkmark /> : null}
          </button>
        );
      })}
      <div role="separator" className="mx-2 my-1 h-px bg-(--border-color-subtle)" />
      <MenuGroupTitle>Filters</MenuGroupTitle>
      <MenuGroupTitle>Status</MenuGroupTitle>
      {SESSION_STATUS_FILTER_OPTIONS.map((option) => {
        const checked = state.statusFilters.includes(option.value);
        return (
          <button
            key={option.value}
            type="button"
            role="menuitemcheckbox"
            aria-checked={checked}
            className={HEADER_ITEM_CLASS}
            onClick={() => sessionActions.toggleStatusFilter(option.value)}
          >
            <span>{option.label}</span>
            {checked ? <Checkmark /> : null}
          </button>
        );
      })}
      <MenuGroupTitle>PR</MenuGroupTitle>
      {SESSION_PULL_REQUEST_FILTER_OPTIONS.map((option) => {
        const checked = state.pullRequestFilters.includes(option.value);
        return (
          <button
            key={option.value}
            type="button"
            role="menuitemcheckbox"
            aria-checked={checked}
            className={HEADER_ITEM_CLASS}
            onClick={() => sessionActions.togglePullRequestFilter(option.value)}
          >
            <span>{option.label}</span>
            {checked ? <Checkmark /> : null}
          </button>
        );
      })}
      <MenuGroupTitle>Environment</MenuGroupTitle>
      {SESSION_ENVIRONMENT_FILTER_OPTIONS.map((option) => {
        const checked = state.environmentFilters.includes(option.value);
        return (
          <button
            key={option.value}
            type="button"
            role="menuitemcheckbox"
            aria-checked={checked}
            className={HEADER_ITEM_CLASS}
            onClick={() => sessionActions.toggleEnvironmentFilter(option.value)}
          >
            <span>{option.label}</span>
            {checked ? <Checkmark /> : null}
          </button>
        );
      })}
      <MenuGroupTitle>Origin</MenuGroupTitle>
      {SESSION_SOURCE_FILTER_OPTIONS.map((option) => {
        const checked = state.sourceFilters.includes(option.value);
        return (
          <button
            key={option.value}
            type="button"
            role="menuitemcheckbox"
            aria-checked={checked}
            className={HEADER_ITEM_CLASS}
            onClick={() => sessionActions.toggleSourceFilter(option.value)}
          >
            <span>{option.label}</span>
            {checked ? <Checkmark /> : null}
          </button>
        );
      })}
      <div role="separator" className="mx-2 my-1 h-px bg-(--border-color-subtle)" />
      <button
        type="button"
        role="menuitem"
        className={HEADER_ITEM_CLASS}
        onClick={() => {
          sessionActions.resetFilters();
        }}
      >
        Reset filters
      </button>
      {visibleCount > 1 ? (
        <button
          type="button"
          role="menuitem"
          className={HEADER_ITEM_CLASS}
          onClick={() => {
            onOpenInGrid();
            onClose();
          }}
        >
          {visibleCount > 6 ? 'Open the first 6 sessions in grid' : 'Open in grid'}
        </button>
      ) : null}
      {hasSections ? (
        <button
          type="button"
          role="menuitem"
          className={HEADER_ITEM_CLASS}
          onClick={() => {
            sessionActions.setSectionsCollapsed(sectionIds, allExpanded);
          }}
        >
          {allExpanded ? 'Collapse all' : 'Expand all'}
        </button>
      ) : null}
      <button
        type="button"
        role="menuitem"
        className={HEADER_ITEM_CLASS}
        onClick={() => {
          sessionActions.markAllSessionsRead();
        }}
      >
        Mark all as read
      </button>
    </div>
  );
}

function SessionLoadErrorBanner({ error, loading }: { error: string | null; loading: boolean }) {
  if (!error) return null;
  const retrying = loading;
  return (
    <div className="mx-2 mb-2 shrink-0 rounded-large border border-muted bg-default px-3 py-3 text-body-ui">
      <p className="min-w-0 font-medium" data-selectable="true">
        {SESSIONS_LOAD_ERROR_TITLE}
      </p>
      <p className="mt-0.5 text-muted" data-selectable="true">
        {SESSIONS_LOAD_ERROR_DESCRIPTION}
      </p>
      <div className="mt-2">
        <button
          type="button"
          className="rounded-medium border border-button-default-rest bg-button-default-rest px-2 py-1 text-body-small text-button-default-rest hover:bg-button-default-hover focus-visible:outline-focus-default focus-visible:outline-2 focus-visible:outline-offset-1"
          aria-disabled={retrying || undefined}
          aria-label={retrying ? SESSIONS_RETRYING_ARIA_LABEL : SESSIONS_RETRY_ARIA_LABEL}
          onClick={() => {
            if (!retrying) void sessionActions.refreshSessions();
          }}
        >
          {retrying ? SESSIONS_RETRYING_LABEL : SESSIONS_RETRY_LABEL}
        </button>
      </div>
    </div>
  );
}

interface SessionSectionHeaderProps {
  label: string;
  headingId: string;
  expanded: boolean;
  onToggle: () => void;
}

export function SessionSectionHeader({ label, headingId, expanded, onToggle }: SessionSectionHeaderProps) {
  return (
    <h4 id={headingId} className="m-0">
      <button
        type="button"
        aria-expanded={expanded}
        className="group/section-disclosure group/section-disclosure-header flex min-w-0 w-full cursor-default items-center gap-1 rounded-small text-left text-caption leading-caption font-medium text-muted focus-visible:outline-2 focus-visible:-outline-offset-1 focus-visible:outline-focus-default"
        onClick={onToggle}
      >
        <span className="truncate">{label}</span>
        <span
          aria-hidden="true"
          className={cx(
            'shrink-0 translate-y-px',
            expanded
              ? 'text-muted opacity-0 group-hover/section-disclosure-header:opacity-100 group-focus/section-disclosure:opacity-100'
              : 'text-disabled opacity-100',
          )}
        >
          <ChevronIcon expanded={expanded} />
        </span>
      </button>
    </h4>
  );
}

function renderFlatRows(
  sections: SessionSection[],
  collapsedSectionIds: string[],
  sharedProps: {
    onSelect?: (sessionId: string) => void;
    onArchive?: (sessionId: string) => void;
    onDelete?: (sessionId: string) => void;
  },
  describeSession: (session: SessionRecord) => string | undefined,
  repositoryGroup = false,
) {
  const rows: JSX.Element[] = [];
  sections.forEach((section, sectionIndex) => {
    const collapsed = collapsedSectionIds.includes(section.id);
    const headingId = `sidebar-sessions-section-${section.id.replace(/[^a-zA-Z0-9_-]+/g, '-')}`;
    rows.push(
      <li
        key={`${section.id}-header`}
        role="presentation"
        className={cx('group mt-4 block', sectionIndex === 0 && 'first:mt-0')}
      >
        <section aria-labelledby={headingId}>
          {repositoryGroup ? (
            <div
              data-testid="repository-group-row"
              data-repository={section.id}
              className="group/repo-row relative flex min-w-0 items-center rounded-medium pl-2 pr-1 hover:bg-control-transparent-hover"
            >
              <button
                type="button"
                aria-expanded={!collapsed}
                aria-label={section.label}
                className="group relative grid min-w-0 flex-1 cursor-default grid-cols-[auto_1fr] items-center gap-1.5 rounded-[6px] px-2 py-1 text-left text-body-ui leading-body-ui text-default min-h-8 hover:bg-control-transparent-hover focus-visible:outline-focus-default focus-visible:outline-2 focus-visible:-outline-offset-1 focus:z-raised"
                onClick={() => sessionActions.toggleSectionCollapsed(section.id)}
              >
                <span data-leading-visual="" className="flex size-5 shrink-0 items-center justify-center text-muted">
                  <span
                    data-testid="repository-group-icon"
                    className="flex items-center justify-center group-hover/repo-row:hidden"
                  >
                    <FolderIcon />
                  </span>
                  <span
                    data-testid="repository-group-chevron"
                    className="hidden items-center justify-center group-hover/repo-row:flex"
                  >
                    <ChevronIcon expanded={!collapsed} />
                  </span>
                </span>
                <span className="block min-w-0 truncate">{section.label}</span>
              </button>
            </div>
          ) : (
            <div className="pl-2 pr-1">
              <SessionSectionHeader
                label={section.label}
                headingId={headingId}
                expanded={!collapsed}
                onToggle={() => sessionActions.toggleSectionCollapsed(section.id)}
              />
            </div>
          )}
          {!collapsed ? (
            <ul aria-labelledby={headingId} role="group" className="m-0 list-none p-0">
              {section.rows.map((session) => (
                <SessionRow
                  key={session.id}
                  session={session}
                  onSelect={sharedProps.onSelect}
                  onArchive={sharedProps.onArchive}
                  onDelete={sharedProps.onDelete}
                  description={describeSession(session)}
                />
              ))}
            </ul>
          ) : null}
        </section>
      </li>,
    );
  });
  return rows;
}

export function SessionsSection({
  onSelectSession,
  onNewSession,
  onOpenInGrid,
  onArchiveSession,
  onDeleteSession,
  className,
  showHeader = true,
  showNewSessionButton = false,
  emptyMessage,
}: SessionsSectionProps) {
  const sessions = useSessionStore((state) => state.sessions);
  const hiddenSessionIds = useSessionStore((state) => state.hiddenSessionIds);
  const collapsedSectionIds = useSessionStore((state) => state.collapsedSectionIds);
  const viewMode = useSessionStore((state) => state.viewMode);
  const sortMode = useSessionStore((state) => state.sortMode);
  const statusFilters = useSessionStore((state) => state.statusFilters);
  const pullRequestFilters = useSessionStore((state) => state.pullRequestFilters);
  const environmentFilters = useSessionStore((state) => state.environmentFilters);
  const sourceFilters = useSessionStore((state) => state.sourceFilters);
  const detailFields = useSessionStore((state) => state.detailFields);
  const repositoryNames = useSessionStore((state) => state.repositoryNames);
  const workspaceNames = useSessionStore((state) => state.workspaceNames);
  const loaded = useSessionStore((state) => state.loaded);
  const loading = useSessionStore((state) => state.loading);
  const loadError = useSessionStore((state) => state.loadError);
  const [configOpen, setConfigOpen] = useState(false);

  useEffect(() => {
    void sessionActions.loadSessions();
  }, []);

  const filters: SessionFilterState = useMemo(
    () => ({ statusFilters, pullRequestFilters, environmentFilters, sourceFilters }),
    [statusFilters, pullRequestFilters, environmentFilters, sourceFilters],
  );

  const projection = useMemo(() => {
    const hidden = new Set(hiddenSessionIds);
    const visible = Array.from(sessions.values()).filter((session) => !hidden.has(session.id));
    return projectSessions(visible, viewMode, sortMode, filters, repositoryNames, workspaceNames);
  }, [sessions, hiddenSessionIds, viewMode, sortMode, filters, repositoryNames, workspaceNames]);

  const filtered = hasActiveSessionFilters(filters);
  const isEmpty = projection.pinned.length === 0 && projection.sections.every((section) => section.rows.length === 0);
  const emptyText = emptyMessage ?? (filtered ? NO_SESSIONS_FILTERED_TEXT : NO_SESSIONS_YET_TEXT);
  const visibleCount = projection.pinned.length + projection.sections.reduce((total, section) => total + section.rows.length, 0);

  const closeConfig = () => setConfigOpen(false);
  const openInGrid = () => {
    const ids = [...projection.pinned.map((session) => session.id)];
    for (const section of projection.sections) {
      for (const session of section.rows) {
        if (ids.length >= 6) break;
        ids.push(session.id);
      }
    }
    sessionActions.openSessionsInGrid(ids);
    if (onOpenInGrid) {
      onOpenInGrid(ids);
      return;
    }
    if (typeof window !== 'undefined') {
      window.history.pushState({}, '', '/grid');
      window.dispatchEvent(new PopStateEvent('popstate'));
    }
  };

  const pinnedCollapsed = collapsedSectionIds.includes('pinned');

  const rowShared = {
    onSelect: onSelectSession,
    onArchive: onArchiveSession,
    onDelete: onDeleteSession,
  };
  const describeSession = (session: SessionRecord) =>
    resolveSessionDetailDescription(session, detailFields, repositoryNames, workspaceNames);

  const stopHeaderPointer = (event: MouseEvent) => {
    event.stopPropagation();
  };

  return (
    <div className={cx('relative flex flex-col', className)} data-sidebar-session-list="">
      {showHeader ? (
        <div className="group relative flex items-center pl-4 pr-3">
          <h3 id="sidebar-sessions-heading" className="sr-only">
            {SESSIONS_SECTION_LABEL}
          </h3>
          <span
            aria-hidden="true"
            className="flex-1 text-caption leading-caption font-medium text-muted"
          >
            {SESSIONS_SECTION_LABEL}
          </span>
          <div className="flex items-center" onPointerDown={stopHeaderPointer}>
            {showNewSessionButton ? (
              <button
                type="button"
                data-testid="sidebar-new-session"
                aria-label="New session"
                className="flex size-7 shrink-0 items-center justify-center rounded-medium text-muted hover:bg-button-invisible-hover hover:text-default focus-visible:outline-focus-default focus-visible:outline-2 focus-visible:outline-offset-1"
                onClick={() => onNewSession?.()}
              >
                <PlusIcon />
              </button>
            ) : null}
            <button
              type="button"
              data-testid="sidebar-session-configuration"
              data-session-config-trigger=""
              aria-label="Sessions"
              aria-expanded={configOpen}
              className="flex size-7 shrink-0 items-center justify-center rounded-medium text-muted hover:bg-button-invisible-hover hover:text-default focus-visible:outline-focus-default focus-visible:outline-2 focus-visible:outline-offset-1"
              onClick={() => setConfigOpen((open) => !open)}
            >
              <SlidersIcon />
            </button>
          </div>
          {configOpen ? (
            <SessionsConfigMenu
              state={sessionStore.getState()}
              visibleCount={visibleCount}
              sectionIds={[
                ...(projection.pinned.length > 0 ? ['pinned'] : []),
                ...projection.sections.map((section) => section.id),
              ]}
              onClose={closeConfig}
              onOpenInGrid={openInGrid}
            />
          ) : null}
        </div>
      ) : null}

      <SessionLoadErrorBanner error={loadError} loading={loading} />

      <ul role="presentation" className="m-0 flex list-none flex-col px-2 py-0">
        {projection.pinned.length > 0 ? (
          <li role="presentation" className="group mt-4 block first:mt-0">
            <section aria-labelledby="sidebar-sessions-pinned-heading">
              <div className="flex items-center justify-between pl-2 pr-1">
                <SessionSectionHeader
                  label={PINNED_SECTION_LABEL}
                  headingId="sidebar-sessions-pinned-heading"
                  expanded={!pinnedCollapsed}
                  onToggle={() => sessionActions.toggleSectionCollapsed('pinned')}
                />
              </div>
              {!pinnedCollapsed ? (
                <ul aria-labelledby="sidebar-sessions-pinned-heading" role="group" className="m-0 list-none p-0">
                  {projection.pinned.map((session) => (
                    <SessionRow
                      key={session.id}
                      session={session}
                      onSelect={rowShared.onSelect}
                      onArchive={rowShared.onArchive}
                      onDelete={rowShared.onDelete}
                      description={describeSession(session)}
                    />
                  ))}
                </ul>
              ) : null}
            </section>
          </li>
        ) : null}

        {viewMode === 'flat'
          ? projection.sections.map((section) =>
              section.rows.map((session) => (
                <SessionRow
                  key={session.id}
                  session={session}
                  onSelect={rowShared.onSelect}
                  onArchive={rowShared.onArchive}
                  onDelete={rowShared.onDelete}
                  description={describeSession(session)}
                />
              )),
            )
          : renderFlatRows(
              projection.sections,
              collapsedSectionIds,
              rowShared,
              describeSession,
              viewMode === 'grouped',
            )}

        {loaded && isEmpty ? (
          <li role="presentation" className="pl-4 pr-3 pt-2 pb-4 text-body-ui text-muted">
            {emptyText}
          </li>
        ) : null}
      </ul>
    </div>
  );
}

export function SessionList(props: SessionsSectionProps) {
  return <SessionsSection {...props} />;
}
