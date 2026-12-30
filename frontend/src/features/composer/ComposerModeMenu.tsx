import { useState, type ComponentType, type SVGProps } from 'react';
import { SESSION_COMMANDS, type SetSessionModeResponse } from '@shared/domain/sessions';
import { wsInvoke } from '@/protocol/client';
import { ComposerMenu, ComposerMenuItem } from './ComposerMenu';
import { CheckIcon } from './composerIcons';
import {
  MODE_DESCRIPTIONS,
  MODE_LABELS,
  MODE_MENU_TITLE,
  MODE_ORDER,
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

  return (
    <div className={joinClassNames('relative', className)}>
      <button
        type="button"
        data-testid="composer-mode-button"
        data-mode={mode}
        aria-label={triggerAriaLabel ?? modeAriaLabel(mode)}
        aria-haspopup="menu"
        aria-expanded={disabled ? undefined : open}
        disabled={disabled}
        title={disabled ? triggerAriaLabel ?? modeAriaLabel(mode) : undefined}
        onClick={() => setOpen((value) => !value)}
        className="flex h-7 cursor-pointer items-center gap-1 rounded-medium border-0 bg-transparent px-2 text-body-small text-default hover:bg-control-transparent-hover focus:outline-none focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-focus-default disabled:pointer-events-none disabled:opacity-60"
      >
        <ModeIcon size={16} className="shrink-0" />
        <span className="truncate">{MODE_LABELS[mode]}</span>
      </button>
      <ComposerMenu
        open={open && !disabled}
        onClose={() => setOpen(false)}
        side={side}
        align={align}
        ariaLabel={MODE_MENU_TITLE}
        className="w-64"
      >
        <div className="px-2 pt-0.5 pb-1 text-caption font-medium text-muted" aria-hidden="true">
          {MODE_MENU_TITLE}
        </div>
        <div role="group" aria-label={MODE_MENU_TITLE}>
          {modes.map((modeOption) => {
            const checked = modeOption === mode;
            return (
              <ComposerMenuItem
                key={modeOption}
                role="menuitemradio"
                ariaChecked={checked}
                active={checked}
                description={MODE_DESCRIPTIONS[modeOption]}
                leadingVisual={checked ? <CheckIcon size={16} /> : <span className="inline-block size-3.5" />}
                onSelect={() => handleSelect(modeOption)}
              >
                {MODE_LABELS[modeOption]}
              </ComposerMenuItem>
            );
          })}
        </div>
      </ComposerMenu>
    </div>
  );
}
