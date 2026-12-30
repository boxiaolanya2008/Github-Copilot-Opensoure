import { useState, type ComponentType, type CSSProperties, type SVGProps } from 'react';
import { SESSION_COMMANDS, type SetSessionModeResponse } from '@shared/domain/sessions';
import { wsInvoke } from '@/protocol/client';
import { ComposerMenu, ComposerMenuItem } from './ComposerMenu';
import { CheckIcon } from './composerIcons';
import {
  APPROVE_ALL_LABEL,
  MODE_DESCRIPTIONS,
  MODE_LABELS,
  MODE_MENU_CHEVRON,
  MODE_MENU_FOOTER_HEIGHT,
  MODE_MENU_ITEM_MIN_HEIGHT,
  MODE_MENU_PANEL_PADDING_X,
  MODE_MENU_RADIUS,
  MODE_MENU_TITLE,
  MODE_MENU_TITLE_HEIGHT,
  MODE_MENU_WIDTH,
  MODE_ORDER,
  TOOL_PERMISSIONS_LABEL,
  joinClassNames,
  modeAriaLabel,
} from './composerStrings';
import type { ComposerMode } from './types';

type IconProps = SVGProps<SVGSVGElement> & { size?: number };

function iconProps({ size = 16, ...rest }: IconProps): SVGProps<SVGSVGElement> {
  return {
    width: size,
    height: size,
    viewBox: '0 0 16 16',
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: 1.5,
    strokeLinecap: 'round',
    strokeLinejoin: 'round',
    'aria-hidden': true,
    ...rest,
  };
}

function InteractiveModeIcon(props: IconProps) {
  return (
    <svg {...iconProps(props)}>
      <path d="M2.75 3.75h10.5v6.5H6.5l-3 2.25v-2.25h-.75z" />
    </svg>
  );
}

function PlanModeIcon(props: IconProps) {
  return (
    <svg {...iconProps(props)}>
      <path d="M3 4.25h10M3 8h10M3 11.75h6.5" />
      <path d="M11.25 11.25 12.5 12.5l2-2.75" />
    </svg>
  );
}

function AutopilotModeIcon(props: IconProps) {
  return (
    <svg {...iconProps(props)}>
      <path d="M8.75 2.25 3.5 9h3.75l-.5 4.75L12 7H8.25z" />
    </svg>
  );
}

const MODE_ICONS: Record<ComposerMode, ComponentType<IconProps>> = {
  interactive: InteractiveModeIcon,
  plan: PlanModeIcon,
  autopilot: AutopilotModeIcon,
};

export interface ModeMenuPanelProps {
  mode: ComposerMode;
  modes?: ComposerMode[];
  onModeChange: (mode: ComposerMode) => void;
  onToolPermissionsClick?: () => void;
  disabled?: boolean;
  className?: string;
  style?: CSSProperties;
}

const PANEL_PADDING: CSSProperties = {
  paddingLeft: MODE_MENU_PANEL_PADDING_X,
  paddingRight: MODE_MENU_PANEL_PADDING_X,
};
const TITLE_ROW_STYLE: CSSProperties = { height: MODE_MENU_TITLE_HEIGHT };
const OPTION_ROW_STYLE: CSSProperties = {
  minHeight: MODE_MENU_ITEM_MIN_HEIGHT,
  paddingTop: 12,
  paddingBottom: 12,
};
const FOOTER_DIVIDER_STYLE: CSSProperties = {
  borderTop: '1px solid var(--border-color-muted, var(--shadow-border-ring-color, #d1d9e0))',
  marginTop: 4,
};
const FOOTER_BUTTON_STYLE: CSSProperties = { minHeight: MODE_MENU_FOOTER_HEIGHT };
const MODE_PANEL_STYLE: CSSProperties = {
  width: MODE_MENU_WIDTH,
  borderRadius: MODE_MENU_RADIUS,
};
const MODE_PANEL_CONTENT_STYLE: CSSProperties = { paddingTop: 0, paddingBottom: 0 };

// Reusable Mode menu body (user reference 图29/图30) shared by the composer footer trigger and the
// conversation status bar: title, radio options with check mark + description, and the Tool permissions footer.
export function ModeMenuPanel({
  mode,
  modes = MODE_ORDER,
  onModeChange,
  onToolPermissionsClick,
  disabled = false,
  className,
  style,
}: ModeMenuPanelProps) {
  return (
    <div
      data-testid="mode-menu-panel"
      className={joinClassNames('flex w-full flex-col', className)}
      style={{ ...PANEL_PADDING, ...style }}
    >
      <div
        className="flex items-center text-caption font-medium text-muted"
        style={TITLE_ROW_STYLE}
        aria-hidden="true"
      >
        {MODE_MENU_TITLE}
      </div>
      <div role="group" aria-label={MODE_MENU_TITLE} className="flex flex-col">
        {modes.map((modeOption) => {
          const checked = modeOption === mode;
          return (
            <ComposerMenuItem
              key={modeOption}
              data-testid={`mode-option-${modeOption}`}
              role="menuitemradio"
              ariaChecked={checked}
              active={checked}
              disabled={disabled}
              description={MODE_DESCRIPTIONS[modeOption]}
              leadingVisual={checked ? <CheckIcon size={16} /> : <span className="inline-block size-3.5" />}
              style={OPTION_ROW_STYLE}
              onSelect={() => onModeChange(modeOption)}
            >
              {MODE_LABELS[modeOption]}
            </ComposerMenuItem>
          );
        })}
      </div>
      <div style={FOOTER_DIVIDER_STYLE}>
        <button
          type="button"
          role="menuitem"
          data-testid="mode-tool-permissions"
          disabled={disabled}
          onClick={(event) => {
            event.preventDefault();
            if (!disabled) onToolPermissionsClick?.();
          }}
          className="flex w-full cursor-pointer items-center justify-between rounded-medium border-0 bg-transparent px-2 text-body-ui text-default hover:bg-control-transparent-hover focus:outline-none focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-focus-default disabled:pointer-events-none disabled:opacity-60"
          style={FOOTER_BUTTON_STYLE}
        >
          <span className="truncate">{TOOL_PERMISSIONS_LABEL}</span>
          <span className="flex shrink-0 items-center gap-1 text-muted">
            <span>{APPROVE_ALL_LABEL}</span>
            <span aria-hidden="true">{MODE_MENU_CHEVRON}</span>
          </span>
        </button>
      </div>
    </div>
  );
}

export interface ComposerModeMenuProps {
  mode: ComposerMode;
  modes?: ComposerMode[];
  onModeChange: (mode: ComposerMode) => void;
  disabled?: boolean;
  className?: string;
  sessionId?: string;
  persist?: boolean;
  align?: 'start' | 'end';
  side?: 'top' | 'bottom';
  triggerVariant?: 'default' | 'text';
  offsetX?: number;
  onToolPermissionsClick?: () => void;
  onPersistError?: (error: unknown, attempted: ComposerMode, previous: ComposerMode) => void;
  'aria-label'?: string;
}

// Mirrors original `set_session_mode` send: optimistic local switch, rollback when the transport rejects it.
export async function persistSessionMode(sessionId: string, mode: ComposerMode): Promise<SetSessionModeResponse> {
  return wsInvoke<SetSessionModeResponse>(SESSION_COMMANDS.setSessionMode, { session_id: sessionId, mode });
}

// Reconstruction of composer-DIv7Hazy.js `pg`/`mg`: mode button + "Mode" radio menu with the original
// Interactive / Plan / Autopilot labels and descriptions from useWebSocketTransport (iG/AQt/r_).
export function ComposerModeMenu({
  mode,
  modes = MODE_ORDER,
  onModeChange,
  disabled = false,
  className,
  sessionId,
  persist,
  align = 'end',
  side = 'top',
  triggerVariant = 'default',
  offsetX = 0,
  onToolPermissionsClick,
  onPersistError,
  'aria-label': triggerAriaLabel,
}: ComposerModeMenuProps) {
  const [open, setOpen] = useState(false);
  const ModeIcon = MODE_ICONS[mode] ?? InteractiveModeIcon;
  const shouldPersist = persist ?? Boolean(sessionId);

  const handleSelect = (nextMode: ComposerMode) => {
    setOpen(false);
    if (disabled || nextMode === mode) return;
    const previous = mode;
    onModeChange(nextMode);
    if (!sessionId || !shouldPersist) return;
    void persistSessionMode(sessionId, nextMode).catch((error: unknown) => {
      onModeChange(previous);
      onPersistError?.(error, nextMode, previous);
    });
  };

  const handleToolPermissions = () => {
    setOpen(false);
    onToolPermissionsClick?.();
  };

  return (
    <div className={joinClassNames('relative', className)}>
      <button
        type="button"
        data-testid="composer-mode-button"
        data-mode={mode}
        data-trigger-variant={triggerVariant}
        aria-label={triggerAriaLabel ?? modeAriaLabel(mode)}
        aria-haspopup="menu"
        aria-expanded={disabled ? undefined : open}
        disabled={disabled}
        title={disabled ? triggerAriaLabel ?? modeAriaLabel(mode) : undefined}
        onClick={() => setOpen((value) => !value)}
        className="flex h-7 cursor-pointer items-center gap-1 rounded-medium border-0 bg-transparent px-2 text-body-small text-default hover:bg-control-transparent-hover focus:outline-none focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-focus-default disabled:pointer-events-none disabled:opacity-60"
      >
        {triggerVariant === 'default' ? <ModeIcon size={16} className="shrink-0" /> : null}
        <span className="truncate">{MODE_LABELS[mode]}</span>
        {triggerVariant === 'text' ? <span aria-hidden="true">▾</span> : null}
      </button>
      <ComposerMenu
        open={open && !disabled}
        onClose={() => setOpen(false)}
        side={side}
        align={align}
        offsetX={offsetX}
        autoFocus
        ariaLabel={MODE_MENU_TITLE}
        style={MODE_PANEL_STYLE}
        contentStyle={MODE_PANEL_CONTENT_STYLE}
      >
        <ModeMenuPanel
          mode={mode}
          modes={modes}
          disabled={disabled}
          onModeChange={handleSelect}
          onToolPermissionsClick={handleToolPermissions}
        />
      </ComposerMenu>
    </div>
  );
}
