import { useEffect, useRef, useState, type ComponentType, type SVGProps } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { cx } from '@/lib/utils';
import { SIDEBAR_NAV_ITEMS, activeSidebarNavItemId, type SidebarNavItemId } from '@/router/navConfig';
import { PATHS } from '@/router/paths';
import { SIDEBAR_NAV_ITEM_CLASS } from './classes';
import {
  BlocksIcon,
  CircleDotIcon,
  ClockIcon,
  EllipsisIcon,
  GitPullRequestIcon,
  LayoutDashboardIcon,
  PlusIcon,
  ShieldIcon,
  SlidersIcon,
  SparklesIcon,
  UserRoundIcon,
} from './icons';
import { sidebarActions, useSidebarStore } from './sidebarStore';

type NavIcon = ComponentType<SVGProps<SVGSVGElement> & { size?: number }>;

export interface SidebarNavItem {
  id: SidebarNavItemId;
  label: string;
  icon: NavIcon;
  path: string;
  commandId: string;
}

const NAV_ICONS: Record<SidebarNavItemId, NavIcon> = {
  home: PlusIcon,
  'my-copilot': SparklesIcon,
  pulls: GitPullRequestIcon,
  issues: CircleDotIcon,
  security: ShieldIcon,
  spaces: LayoutDashboardIcon,
  workflows: ClockIcon,
  extensions: BlocksIcon,
};

const GET_STARTED_PATH = PATHS.getStarted;
const ONBOARDING_PATH = PATHS.onboarding;

const NAV_ITEMS: SidebarNavItem[] = SIDEBAR_NAV_ITEMS.map((item) => ({
  id: item.id,
  label: item.label,
  icon: NAV_ICONS[item.id],
  path: item.path,
  commandId: item.commandId,
}));

interface SidebarNavButtonProps {
  item: SidebarNavItem;
  selected: boolean;
  onSelect: () => void;
  extraContentProps?: Record<string, string>;
}

function SidebarNavButton({ item, selected, onSelect, extraContentProps }: SidebarNavButtonProps) {
  const Icon = item.icon;
  return (
    <li className="flex min-w-0 items-center">
      <button
        type="button"
        data-sidebar-nav-item={item.id}
        data-command={item.commandId}
        aria-current={selected ? 'page' : undefined}
        data-selected={selected}
        className={SIDEBAR_NAV_ITEM_CLASS}
        onClick={onSelect}
        {...extraContentProps}
      >
        <div
          data-leading-visual="true"
          className={cx(
            'flex size-5 shrink-0 items-center justify-center text-muted',
            selected ? 'text-default' : 'text-muted',
          )}
        >
          <Icon size={16} />
        </div>
        <span>{item.label}</span>
      </button>
    </li>
  );
}

export interface SidebarNavProps {
  signedIn?: boolean;
  onEditSidebar: (trigger: HTMLElement | null) => void;
}

export function SidebarNav({ signedIn = true, onEditSidebar }: SidebarNavProps) {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const hiddenNavItems = useSidebarStore((state) => state.hiddenNavItems);
  const [moreOpen, setMoreOpen] = useState(false);
  const [editing, setEditing] = useState(false);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const activeId = activeSidebarNavItemId(pathname);
  const hidden = new Set(hiddenNavItems);
  const visibleItems = NAV_ITEMS.filter((item) => !hidden.has(item.id));
  const overflowItems = NAV_ITEMS.filter((item) => hidden.has(item.id));
  const editTriggerRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (!moreOpen) return;
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target;
      if (!(target instanceof Node)) return;
      if (menuRef.current?.contains(target) || triggerRef.current?.contains(target)) return;
      setMoreOpen(false);
      setEditing(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      setMoreOpen(false);
      setEditing(false);
      triggerRef.current?.focus();
    };
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [moreOpen]);

  const openOverflowItem = (item: SidebarNavItem) => {
    setMoreOpen(false);
    navigate(item.path);
  };

  if (!signedIn) {
    return (
      <nav aria-labelledby="quick-links-heading" className="select-none">
        <h3 id="quick-links-heading" className="sr-only">
          Quick links
        </h3>
        <ul className="px-2">
          <li className="flex min-w-0 items-center">
            <button
              type="button"
              data-testid="sidebar-nav-sign-in"
              className={SIDEBAR_NAV_ITEM_CLASS}
              onClick={() => navigate(PATHS.signIn)}
            >
              <div
                data-leading-visual="true"
                className="flex size-5 shrink-0 items-center justify-center text-muted"
              >
                <UserRoundIcon size={16} />
              </div>
              <span>Sign in</span>
            </button>
          </li>
        </ul>
      </nav>
    );
  }

  return (
    <nav aria-labelledby="quick-links-heading" className="select-none">
      <h3 id="quick-links-heading" className="sr-only">
        Quick links
      </h3>
      <ul className="px-2">
        {visibleItems.map((item) => (
          <SidebarNavButton
            key={item.id}
            item={item}
            selected={activeId === item.id}
            onSelect={() => navigate(item.path)}
          />
        ))}
        <li className="flex min-w-0 items-center">
          <button
            type="button"
            data-testid="sidebar-get-started"
            aria-current={pathname === GET_STARTED_PATH ? 'page' : undefined}
            data-selected={pathname === GET_STARTED_PATH}
            className={SIDEBAR_NAV_ITEM_CLASS}
            onClick={() => navigate(GET_STARTED_PATH)}
          >
            <div
              data-leading-visual="true"
              className={cx(
                'flex size-5 shrink-0 items-center justify-center text-muted',
                pathname === GET_STARTED_PATH ? 'text-default' : 'text-muted',
              )}
            >
              <SparklesIcon size={16} />
            </div>
            <span>Get started</span>
          </button>
        </li>
        <li className="flex min-w-0 items-center">
          <button
            type="button"
            data-testid="sidebar-onboarding"
            data-command="navigation.onboarding"
            aria-current={pathname === ONBOARDING_PATH ? 'page' : undefined}
            data-selected={pathname === ONBOARDING_PATH}
            className={SIDEBAR_NAV_ITEM_CLASS}
            onClick={() => navigate(ONBOARDING_PATH)}
          >
            <div
              data-leading-visual="true"
              className={cx(
                'flex size-5 shrink-0 items-center justify-center text-muted',
                pathname === ONBOARDING_PATH ? 'text-default' : 'text-muted',
              )}
            >
              <UserRoundIcon size={16} />
            </div>
            <span>Onboarding</span>
          </button>
        </li>
        {overflowItems.length > 0 ? (
          <li className="relative flex min-w-0 items-center">
            <button
              ref={triggerRef}
              type="button"
              tabIndex={0}
              aria-haspopup="menu"
              aria-expanded={moreOpen}
              data-selected={false}
              className={SIDEBAR_NAV_ITEM_CLASS}
              onClick={() => {
                setMoreOpen((open) => !open);
                setEditing(false);
              }}
            >
              <div
                data-leading-visual="true"
                className="flex size-5 shrink-0 items-center justify-center text-muted text-muted"
              >
                <EllipsisIcon size={16} />
              </div>
              <span>More</span>
            </button>
            {moreOpen ? (
              <div
                ref={menuRef}
                role="menu"
                className="absolute right-2 top-full z-50 mt-1 w-52 rounded-medium border border-default bg-default p-1 shadow-small"
              >
                {editing ? (
                  <div aria-label="Sidebar items" role="group">
                    <div className="flex items-center gap-2 px-2 py-1.5 text-body-small font-semibold text-default">
                      <SlidersIcon size={16} />
                      <span>Edit sidebar</span>
                    </div>
                    {NAV_ITEMS.map((item) => {
                      const Icon = item.icon;
                      const checked = !hidden.has(item.id);
                      return (
                        <button
                          key={item.id}
                          type="button"
                          role="switch"
                          aria-label={`${item.label}, sidebar item`}
                          aria-checked={checked}
                          className="flex w-full min-w-0 items-center gap-2 rounded-medium px-2 py-1.5 text-left text-body-ui leading-body-ui text-default hover:bg-control-transparent-hover"
                          onClick={() => sidebarActions.setNavItemVisible(item.id, !checked)}
                        >
                          <span className="flex size-5 shrink-0 items-center justify-center text-muted">
                            <Icon size={16} />
                          </span>
                          <span className="min-w-0 flex-1 truncate">{item.label}</span>
                          <span
                            aria-hidden="true"
                            className={cx(
                              'inline-flex h-4 w-7 shrink-0 items-center rounded-full border transition-colors',
                              checked
                                ? 'justify-end border-accent-emphasis bg-accent-emphasis'
                                : 'justify-start border-muted bg-muted',
                            )}
                          >
                            <span className="mx-0.5 size-3 rounded-full bg-default" />
                          </span>
                        </button>
                      );
                    })}
                  </div>
                ) : (
                  <>
                    {overflowItems.map((item) => {
                      const Icon = item.icon;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          role="menuitem"
                          data-command={item.commandId}
                          aria-current={activeId === item.id ? 'page' : undefined}
                          className="grid w-full min-w-0 grid-cols-[auto_1fr] items-center gap-1.5 rounded-[6px] px-2 py-1.5 text-left text-body-ui leading-body-ui text-default hover:bg-control-transparent-hover"
                          onClick={() => openOverflowItem(item)}
                        >
                          <span className="flex size-5 shrink-0 items-center justify-center text-muted">
                            <Icon size={16} />
                          </span>
                          <span>{item.label}</span>
                        </button>
                      );
                    })}
                    <hr className="mx-4 my-1 border-b border-muted" />
                    <button
                      ref={editTriggerRef}
                      type="button"
                      role="menuitem"
                      className="grid w-full min-w-0 grid-cols-[auto_1fr] items-center gap-1.5 rounded-[6px] px-2 py-1.5 text-left text-body-ui leading-body-ui text-default hover:bg-control-transparent-hover"
                      onClick={() => {
                        setEditing(true);
                        onEditSidebar(editTriggerRef.current);
                      }}
                    >
                      <span className="flex size-5 shrink-0 items-center justify-center text-muted">
                        <SlidersIcon size={16} />
                      </span>
                      <span>Edit sidebar...</span>
                    </button>
                  </>
                )}
              </div>
            ) : null}
          </li>
        ) : null}
      </ul>
    </nav>
  );
}
