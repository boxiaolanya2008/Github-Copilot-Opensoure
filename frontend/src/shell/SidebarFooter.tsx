import type { CSSProperties } from 'react';
import { useNavigate } from 'react-router-dom';
import { GHOST_ICON_BUTTON_CLASS, SIDEBAR_FOOTER_USER_ROW_CLASS } from './classes';
import { MessageCircleHeartIcon, SettingsIcon } from './icons';
import type { SidebarUser } from './useSidebarData';

export interface SidebarFooterProps {
  user: SidebarUser;
}

const AVATAR_STYLE = { '--avatar-size': '20px', fontSize: 9 } as CSSProperties;

export function SidebarFooter({ user }: SidebarFooterProps) {
  const navigate = useNavigate();
  const userName = user.name;

  return (
    <nav
      data-sidebar-footer=""
      aria-label="User profile and settings"
      className="shrink-0 pl-2 pr-3 pb-2"
      data-f6-nav=""
      tabIndex={-1}
    >
      <div className="group flex items-center gap-0">
        <div className="min-w-0 flex-1">
          <button
            type="button"
            className={SIDEBAR_FOOTER_USER_ROW_CLASS}
            aria-label={`${userName}, open user menu`}
            tabIndex={0}
            aria-haspopup="menu"
            aria-expanded={false}
            onClick={() => navigate('/settings')}
          >
            <span className="relative flex shrink-0 items-center">
              <span
                className="relative inline-flex size-(--avatar-size) items-center justify-center overflow-hidden bg-muted align-middle font-semibold text-default"
                data-component="Avatar"
                style={AVATAR_STYLE}
              >
                {user.avatarUrl ? (
                  <img className="object-cover" alt="" width={20} height={20} src={user.avatarUrl} />
                ) : (
                  <span aria-hidden="true">{(userName || 'G').slice(0, 1).toUpperCase()}</span>
                )}
              </span>
            </span>
            <span className="min-w-0 flex-1 truncate">{userName}</span>
          </button>
        </div>
        <div className="flex shrink-0 items-center">
          <button
            type="button"
            className={GHOST_ICON_BUTTON_CLASS}
            aria-label="Share feedback"
            data-testid="sidebar-feedback-button"
            tabIndex={0}
            aria-haspopup="dialog"
            aria-expanded={false}
          >
            <span aria-hidden="true" className="flex items-center justify-center">
              <MessageCircleHeartIcon size={16} />
            </span>
          </button>
          <button
            type="button"
            className={GHOST_ICON_BUTTON_CLASS}
            aria-label="Settings, Ctrl + Comma"
            data-command="app.settings.open"
            onClick={() => navigate('/settings')}
          >
            <span aria-hidden="true" className="flex items-center justify-center">
              <SettingsIcon size={16} />
            </span>
          </button>
        </div>
      </div>
    </nav>
  );
}
