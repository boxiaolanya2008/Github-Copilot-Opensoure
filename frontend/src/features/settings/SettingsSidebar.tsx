import { useMemo, useState } from 'react';
import { SETTINGS_TABS, SETTINGS_SECTION_META, type SettingsTabMeta } from '@shared/domain/settings';
import { CloseIcon, SearchIcon, SettingsTabIcon } from './SettingsIcons';

export interface SettingsAccountSummary {
  name: string;
  avatarUrl: string;
}

export interface SettingsSidebarProps {
  activeTab: string;
  onSelectTab: (tab: string) => void;
  onSkipToContent: () => void;
  user?: SettingsAccountSummary;
}

function matchesQuery(tab: SettingsTabMeta, query: string): boolean {
  if (!query) return true;
  const tokens = query.toLowerCase().trim().split(/\s+/).filter(Boolean);
  if (tokens.length === 0) return true;
  const haystack = [
    tab.label,
    tab.keywords,
    ...tab.sectionIds.flatMap((id) => {
      const meta = SETTINGS_SECTION_META[id];
      return meta ? [meta.title, meta.description ?? ''] : [];
    }),
  ]
    .join(' ')
    .toLowerCase();
  return tokens.every((token) => haystack.includes(token));
}

export function SettingsSidebar({ activeTab, onSelectTab, onSkipToContent, user }: SettingsSidebarProps) {
  const [query, setQuery] = useState('');
  const visibleTabs = useMemo(() => SETTINGS_TABS.filter((tab) => matchesQuery(tab, query)), [query]);
  const visibleItems = useMemo(
    () =>
      visibleTabs.map((tab, index) => ({
        tab,
        startsGroup: index > 0 && visibleTabs[index - 1].group !== tab.group,
      })),
    [visibleTabs],
  );
  const accountLabel = user?.name ?? '';
  const hasAccount = Boolean(accountLabel || user?.avatarUrl);

  return (
    <nav aria-label="Settings" className="flex min-h-0 w-[240px] shrink-0 flex-col border-r border-muted pt-3 select-none">
      {hasAccount && user && (
        <button
          type="button"
          onClick={() => onSelectTab('account')}
          aria-label={`${accountLabel || 'Account'}, open account settings`}
          className="mx-3 mb-2 flex h-11 cursor-pointer items-center gap-2.5 rounded-medium px-2 py-2 text-left hover:bg-control-transparent-hover focus-visible:outline-2 focus-visible:-outline-offset-1 focus-visible:outline-focus-default"
        >
          <span className="flex size-7 shrink-0 items-center justify-center overflow-hidden rounded-full bg-muted text-body-small font-semibold text-default">
            {user.avatarUrl ? (
              <img className="size-full object-cover" alt="" width={28} height={28} src={user.avatarUrl} />
            ) : (
              <span aria-hidden="true">{(accountLabel || 'G').slice(0, 1).toUpperCase()}</span>
            )}
          </span>
          <span className="min-w-0 flex-1 truncate text-body-small font-medium text-default">
            {accountLabel || 'Account'}
          </span>
        </button>
      )}
      <div className="px-3 pb-3">
        <div className="relative">
          <span
            aria-hidden="true"
            className="pointer-events-none absolute left-2 top-1/2 z-10 flex size-5 -translate-y-1/2 items-center justify-center text-muted"
          >
            <SearchIcon size={16} />
          </span>
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search settings…"
            aria-label="Search settings"
            role="searchbox"
            autoComplete="off"
            autoCorrect="off"
            autoCapitalize="off"
            spellCheck={false}
            className="w-full rounded-medium border border-control-rest bg-default py-1.5 pr-8 pl-[34px] text-body-ui text-default placeholder:text-control-placeholder focus:outline-borderColor-accent-emphasis focus:outline-2 focus:-outline-offset-1"
          />
          {query && (
            <button
              type="button"
              className="absolute top-1/2 right-1.5 flex -translate-y-1/2 items-center justify-center rounded-full p-0.5 text-muted transition-colors hover:bg-control-transparent-hover hover:text-default"
              onClick={() => setQuery('')}
              aria-label="Clear search"
            >
              <CloseIcon size={14} />
            </button>
          )}
        </div>
      </div>
      <div className="relative">
        <button
          type="button"
          onClick={onSkipToContent}
          className="sr-only !absolute focus-visible:not-sr-only focus-visible:inset-x-3 focus-visible:top-0 focus-visible:border focus-visible:border-muted focus-visible:bg-overlay focus-visible:px-2 focus-visible:py-1.5 focus-visible:shadow-medium"
        >
          Skip to settings content
        </button>
      </div>
      <ul
        role="listbox"
        aria-label="Settings"
        data-settings-nav-scroll=""
        className="min-h-0 flex-1 space-y-0.5 overflow-y-auto overscroll-contain px-2 pb-4"
      >
        {visibleItems.map(({ tab, startsGroup }) => {
          const active = tab.tab === activeTab;
          const Icon = SettingsTabIcon[tab.tab as keyof typeof SettingsTabIcon];
          return (
            <li key={tab.tab} role="presentation" className={`first:mt-0${startsGroup ? ' mt-2' : ''}`}>
              <button
                type="button"
                role="option"
                aria-selected={active}
                aria-current={active ? 'true' : undefined}
                onClick={() => onSelectTab(tab.tab)}
                className={`flex h-8 w-full items-center gap-2 rounded-medium px-2 text-left text-body-ui transition-colors ${
                  active
                    ? 'bg-control-transparent-selected text-default'
                    : 'text-default hover:bg-control-transparent-hover'
                } focus-visible:outline-2 focus-visible:-outline-offset-1 focus-visible:outline-focus-default`}
              >
                <span
                  className={`flex size-4 shrink-0 items-center justify-center ${active ? 'text-default' : 'text-muted'}`}
                >
                  {Icon ? <Icon size={16} /> : null}
                </span>
                <span className="min-w-0 flex-1 truncate">{tab.label}</span>
                {tab.badge && (
                  <span className="shrink-0 rounded-full bg-muted px-1.5 py-px text-caption text-muted">{tab.badge}</span>
                )}
              </button>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

export default SettingsSidebar;
