import type { ComposerEnvironmentOption, ComposerMode, ComposerSurface } from './types';

// The original environment picker always lists the local machine, labelled Computer (ol() in composer-DIv7Hazy.js).
export const DEFAULT_ENVIRONMENT_OPTIONS: ComposerEnvironmentOption[] = [{ id: 'local', label: 'Computer' }];

// Placeholder/copy strings copied verbatim from assets/useWebSocketTransport-B_zITPWP.js (iG, AQt, jQt, MQt, aG).

export const MODE_LABELS: Record<ComposerMode, string> = {
  interactive: 'Interactive',
  plan: 'Plan',
  autopilot: 'Autopilot',
};

export const MODE_DESCRIPTIONS: Record<ComposerMode, string> = {
  interactive: 'Step-by-step collaboration',
  plan: 'Plan first, execute when ready',
  autopilot: 'End-to-end execution without interruption',
};

export const MODE_ORDER: ComposerMode[] = ['interactive', 'plan', 'autopilot'];

// Original mode menu (composer-DIv7Hazy.js `pg`/`mg`, useWebSocketTransport iG/AQt/r_).
export const MODE_MENU_TITLE = 'Mode';
export const TOOL_PERMISSIONS_LABEL = 'Tool permissions';
export const APPROVE_ALL_LABEL = 'Approve all';
export const MODE_MENU_CHEVRON = '›';
export const MODE_SHORTCUT_ID = 'prompt-composer.mode.cycle';

// Round-15 dp geometry (user reference 图41): 272px wide, 12px radius, 12px total horizontal inset
// (6px shared menu shell plus 6px panel inset), 24px title, 48px option rows, 36px footer; matches the
// status bar model/context submenus.
export const MODE_MENU_WIDTH = 272;
export const MODE_MENU_RADIUS = 12;
export const MODE_MENU_PANEL_PADDING_X = 6;
export const MODE_MENU_TITLE_HEIGHT = 24;
export const MODE_MENU_ITEM_MIN_HEIGHT = 48;
export const MODE_MENU_FOOTER_HEIGHT = 36;
export const MODE_MENU_TITLE_FONT_SIZE = 12;
export const MODE_MENU_ITEM_TITLE_FONT_SIZE = 12;
export const MODE_MENU_ITEM_DESCRIPTION_FONT_SIZE = 11;
export const MODE_MENU_EDGE_OFFSET = 8;

export function modeAriaLabel(mode: ComposerMode, disabledTooltip?: string): string {
  const label = `Mode: ${MODE_LABELS[mode]}`;
  return disabledTooltip ? `${label}, ${disabledTooltip}` : label;
}

// Mirrors original OQt: cycles through r_ = [interactive, plan, autopilot].
export function cycleComposerMode(mode: ComposerMode, modes: ComposerMode[] = MODE_ORDER): ComposerMode {
  if (modes.length === 0) return mode;
  const index = modes.indexOf(mode);
  return modes[(index + 1) % modes.length];
}

export const DEFAULT_PLACEHOLDERS: Record<ComposerMode, string> = {
  interactive: 'Ask anything…',
  plan: 'Plan a task…',
  autopilot: 'Delegate a task…',
};

export const SURFACE_PLACEHOLDERS: Record<ComposerSurface, Record<ComposerMode, string>> = {
  home: {
    interactive: 'Ask anything or paste a URL. Use / for commands, & sessions, # issues…',
    plan: 'Plan a task or paste a URL. Use / for commands, & sessions, # issues…',
    autopilot: 'Delegate a task or paste a URL. Use / for commands, & sessions, # issues…',
  },
  chat: {
    interactive: 'Ask anything. Use / for commands or & for sessions…',
    plan: 'Plan a task. Use / for commands or & for sessions…',
    autopilot: 'Delegate a task. Use / for commands or & for sessions…',
  },
  workspace: {
    interactive: 'Ask anything. Use / for commands, @ files, & sessions, # issues…',
    plan: 'Plan a task. Use / for commands, @ files, & sessions, # issues…',
    autopilot: 'Delegate a task. Use / for commands, @ files, & sessions, # issues…',
  },
  'cloud-workspace': {
    interactive: 'Ask anything. Use / for commands, & sessions, # issues…',
    plan: 'Plan a task. Use / for commands, & sessions, # issues…',
    autopilot: 'Delegate a cloud task. Use / for commands, & sessions, # issues…',
  },
  'folder-workspace': {
    interactive: 'Ask anything. Use / for commands, & sessions, @ files…',
    plan: 'Plan a task. Use / for commands, & sessions, @ files…',
    autopilot: 'Delegate a task. Use / for commands, & sessions, @ files…',
  },
};

export function resolveComposerPlaceholder(
  mode: ComposerMode,
  surface: ComposerSurface,
  explicitPlaceholder?: string,
  steer = false,
): string {
  if (explicitPlaceholder) return explicitPlaceholder;
  if (steer) return 'Steer this session…';
  return SURFACE_PLACEHOLDERS[surface]?.[mode] ?? DEFAULT_PLACEHOLDERS[mode];
}

export const HINT_TEXT = 'Enter to send · Shift+Enter for new line';

export const MENTION_SECTION_TITLES = {
  '@': 'Repository file or folder…',
  '#': 'Issue or pull request…',
  '&': 'Session…',
} as const;

export function mentionSectionTitle(trigger: '/' | '@' | '#' | '&'): string {
  if (trigger === '/') return '';
  return MENTION_SECTION_TITLES[trigger];
}

export const ADD_CONTEXT_LABEL = 'Add context & more';
export const ADD_MENU_FILES = 'Files…';
export const ADD_MENU_FOLDER = 'Folder…';
export const ADD_MENU_LIBRARY = 'Repository file or folder…';
export const MENTION_FILE_BUTTON_LABEL = 'Repository file or folder…';

export const LIBRARY_TITLE = 'Library';
export const LIBRARY_LOADING = 'Loading Library…';
export const LIBRARY_EMPTY = 'No results found.';
export const LIBRARY_RETRY = 'Try again.';
export const LIBRARY_ERROR = "Couldn't load Library files. Retry.";

export const BACKGROUND_CHIP_LABEL = 'Background';
export const ARTIFACTS_CHIP_LABEL = 'Artifacts';
export const SHOW_BACKGROUND_TASKS_LABEL = 'Show background tasks';
export const HIDE_BACKGROUND_TASKS_LABEL = 'Hide background tasks';
export const SHOW_ARTIFACT_FILES_LABEL = 'Show artifact files';

export const VOICE_BUTTON_LABEL = 'Start voice recording';
export const VOICE_BUTTON_TITLE = 'Start voice recording';

// Verbatim chip pill class from useConversationTaskOpener-Bff7rtj7.js `e4`.
export const COMPOSER_CHIP_PILL_CLASS =
  'flex items-center gap-1.5 whitespace-nowrap rounded-full px-3 py-1 text-body-ui leading-body-ui text-default [&>span:not(.text-caption)]:-translate-y-[0.5px] focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-focus-default';
export const COMPOSER_CHIP_COUNT_CLASS = 'text-caption tabular-nums text-muted';
export const COMPOSER_CHIP_SHELL_CLASS = 'overflow-hidden rounded-full border border-muted bg-default';

// Original composer pills only render when there is at least one entry (useConversationTaskOpener `Rt`/`At`).
export function shouldShowComposerChip(count?: number): boolean {
  return typeof count === 'number' && count > 0;
}

export const SEND_LABEL = 'Send message';
export const SEND_DESCRIPTION = 'Send';
export const STOP_LABEL = 'Stop';
export const RUN_SHELL_COMMAND_LABEL = 'Run shell command';

export const ATTACHMENT_DROP_LABEL = 'Drop files to attach';

export interface ComposerModeTone {
  borderMuted: string;
  edge: string;
  outline: string;
  ring: string;
  dropEdge: string;
}

export const MODE_TONES: Record<ComposerMode | 'shell', ComposerModeTone> = {
  interactive: {
    borderMuted: 'border-[color:var(--mode-interactive-muted)]',
    edge: '',
    outline: 'outline-[var(--mode-interactive)]',
    ring: 'ring-[color:var(--mode-interactive)]',
    dropEdge: '[--surface-edge-color:var(--mode-interactive)]',
  },
  plan: {
    borderMuted: 'border-[color:var(--mode-plan-muted)]',
    edge: '[--surface-edge-color:var(--mode-plan-muted)]',
    outline: 'outline-[var(--mode-plan)]',
    ring: 'ring-[color:var(--mode-plan)]',
    dropEdge: '[--surface-edge-color:var(--mode-plan)]',
  },
  autopilot: {
    borderMuted: 'border-[color:var(--mode-autopilot-muted)]',
    edge: '[--surface-edge-color:var(--mode-autopilot-muted)]',
    outline: 'outline-[var(--mode-autopilot)]',
    ring: 'ring-[color:var(--mode-autopilot)]',
    dropEdge: '[--surface-edge-color:var(--mode-autopilot)]',
  },
  shell: {
    borderMuted: 'border-[color:var(--mode-shell-muted)]',
    edge: '[--surface-edge-color:var(--mode-shell-muted)]',
    outline: 'outline-[var(--mode-shell)]',
    ring: 'ring-[color:var(--mode-shell)]',
    dropEdge: '[--surface-edge-color:var(--mode-shell)]',
  },
};

export function joinClassNames(...parts: Array<string | false | null | undefined>): string {
  return parts.filter(Boolean).join(' ');
}

// Mirrors FQt in assets/useWebSocketTransport-B_zITPWP.js (composer box border/outline by mode).
export function composerBoxToneClass(options: {
  mode: ComposerMode;
  isFocusWithin: boolean;
  isRaised: boolean;
  isDropTarget: boolean;
}): string {
  const tone = MODE_TONES[options.mode];
  const raised = options.isRaised ? `surface-edge ${tone.edge} shadow-depth-small` : '';
  const focused = options.isFocusWithin ? `outline-1 -outline-offset-1 ${tone.outline}` : '';
  const dropped = options.isDropTarget ? `ring-2 ${tone.ring}` : '';
  return joinClassNames('border', tone.borderMuted, raised, focused, dropped);
}
