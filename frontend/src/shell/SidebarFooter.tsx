import type { CSSProperties } from 'react';
import { useNavigate } from 'react-router-dom';
import { AccountMenu } from '@/features/accountMenu';
import { PATHS } from '@/router/paths';
import { GHOST_ICON_BUTTON_CLASS, SIDEBAR_FOOTER_USER_ROW_CLASS } from './classes';
import { MessageCircleHeartIcon, SettingsIcon, UserRoundIcon } from './icons';
import type { SidebarUser } from './useSidebarData';

export interface SidebarFooterProps {
  user: SidebarUser;
  signedIn?: boolean;
}

const AVATAR_STYLE = { '--avatar-size': '20px', fontSize: 9 } as CSSProperties;

export function SidebarFooter({ user, signedIn: signedInProp }: SidebarFooterProps) {
  const navigate = useNavigate();
  const signedIn = signedInProp ?? user.signedIn;

  return (
    <nav
      data-sidebar-footer=""
      data-signed-in={signedIn}
      aria-label="User profile and settings"
      className="shrink-0 pl-2 pr-3 pb-2"
      data-f6-nav=""
      tabIndex={-1}
    >
      <div className="group flex items-center gap-0">
        {signedIn ? (
          <>
            <AccountMenu className="min-w-0 flex-1" align="start" />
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
                onClick={() => navigate(PATHS.settings)}
              >
                <span aria-hidden="true" className="flex items-center justify-center">
                  <SettingsIcon size={16} />
                </span>
              </button>
            </div>
          </>
        ) : (
          <div className="min-w-0 flex-1">
            <button
              type="button"
              className={SIDEBAR_FOOTER_USER_ROW_CLASS}
              aria-label="Sign in to GitHub"
              data-testid="sidebar-sign-in"
              tabIndex={0}
              data-signed-in={false}
              onClick={() => navigate(PATHS.signIn)}
            >
              <span className="relative flex shrink-0 items-center">
                <span
                  className="relative inline-flex size-(--avatar-size) items-center justify-center overflow-hidden bg-muted align-middle"
                  data-component="Avatar"
                  style={AVATAR_STYLE}
                >
                  <UserRoundIcon size={14} className="text-muted" />
                </span>
              </span>
              <span className="min-w-0 flex-1 truncate">Sign in</span>
            </button>
          </div>
        )}
      </div>
    </nav>
  );
}
