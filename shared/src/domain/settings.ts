export type SettingSectionId =
  | 'general'
  | 'appearance'
  | 'accessibility'
  | 'notifications'
  | 'terminal'
  | 'network'
  | 'developers'
  | 'experiments';

export interface SettingSectionMeta {
  id: SettingSectionId;
  title: string;
  description: string;
  keywords: string[];
}

export const SETTING_SECTIONS: readonly SettingSectionMeta[] = [
  {
    id: 'general',
    title: 'General',
    description: 'Updates, storage, confirmations and session defaults.',
    keywords: ['updates', 'storage', 'confirmations', 'sessions', 'verbosity'],
  },
  {
    id: 'appearance',
    title: 'Appearance',
    description: 'Theme, palette, zoom and graphics mode.',
    keywords: ['theme', 'dark', 'light', 'palette', 'zoom', 'high contrast', 'color vision', 'graphics'],
  },
  {
    id: 'accessibility',
    title: 'Accessibility',
    description: 'Motion, contrast, keyboard shortcuts, announcements and screen reader options.',
    keywords: ['a11y', 'motion', 'keyboard', 'screen reader', 'announcements', 'toast', 'underlines'],
  },
  {
    id: 'notifications',
    title: 'Notifications',
    description: 'Sounds, volume and GitHub notification reasons.',
    keywords: ['sound', 'volume', 'desktop', 'mentions', 'reviews', 'assignments'],
  },
  {
    id: 'terminal',
    title: 'Terminal',
    description: 'Terminal appearance, font and WebGL rendering.',
    keywords: ['font', 'webgl', 'terminal theme', 'shell'],
  },
  {
    id: 'network',
    title: 'Network & privacy',
    description: 'Proxy routing, diagnostics, Streamer Mode and telemetry.',
    keywords: ['proxy', 'privacy', 'streamer mode', 'telemetry', 'diagnostics'],
  },
  {
    id: 'developers',
    title: 'Developers',
    description: 'Debug tools, panels and internal overlays.',
    keywords: ['debug', 'react scan', 'leva', 'mona', 'system prompt', 'banners'],
  },
  {
    id: 'experiments',
    title: 'Experiments',
    description: 'Experiment inspector filters and persisted flag overrides.',
    keywords: ['flags', 'feature flags', 'exp', 'inspector', 'overrides'],
  },
];

export const THEME_MODES = ['system', 'light', 'dark'] as const;
export type ThemeMode = (typeof THEME_MODES)[number];

export const THEME_NAMES = ['GitHub', 'GitHub Dimmed'] as const;
export type ThemeName = (typeof THEME_NAMES)[number];

export const THEME_COLOR_MODES = ['default', 'dim', 'high-contrast', 'colorblind'] as const;
export type ThemeColorMode = (typeof THEME_COLOR_MODES)[number];

export const COLOR_VISION_PROFILES = [
  { value: 'none', label: 'No adjustment', description: 'Keep the palette original colors.' },
  { value: 'protanopia', label: 'Red color blind', description: 'Reds look dark or blend with greens.' },
  { value: 'deuteranopia', label: 'Green color blind', description: 'Greens look dark or blend with reds.' },
  { value: 'tritanopia', label: 'Blue-yellow color blind', description: 'Blues blend with greens; yellows with pinks.' },
  { value: 'legacy', label: 'Legacy color blind setting', description: 'Honors the previous color blind setting.' },
] as const;

export const GRAPHICS_MODES = [
  { value: 'default', label: 'Default', description: 'Use the recommended rendering mode.' },
  { value: 'gpu', label: 'GPU accelerated', description: 'Prefer hardware acceleration for drawing.' },
  { value: 'compatibility', label: 'Compatibility', description: 'Use software rendering when graphics artifacts appear.' },
] as const;

export const ZOOM_LEVELS = [0.75, 0.9, 1, 1.1, 1.25, 1.5, 1.75, 2] as const;
export const MIN_ZOOM = 0.75;
export const MAX_ZOOM = 2;

export const FIND_POSITIONS = ['topLeft', 'topCenter', 'topRight', 'bottomLeft', 'bottomCenter', 'bottomRight'] as const;
export type FindPosition = (typeof FIND_POSITIONS)[number];

export const CONVERSATION_VERBOSITIES = ['minimal', 'balanced', 'detailed'] as const;
export type ConversationVerbosity = (typeof CONVERSATION_VERBOSITIES)[number];

export const UPDATE_CHANNELS = ['stable', 'prerelease', 'nightly'] as const;

export const REDUCE_MOTION_OPTIONS = [
  { value: 'system', label: 'System', description: 'Follow the operating system reduced-motion preference.' },
  { value: 'always', label: 'Always', description: 'Disable app animations and transitions.' },
  { value: 'never', label: 'Never', description: 'Ignore the system reduced-motion preference.' },
] as const;

export const DIFFERENTIATE_WITHOUT_COLOR_OPTIONS = [
  { value: 'system', label: 'System' },
  { value: 'on', label: 'Always' },
  { value: 'off', label: 'Never' },
] as const;

export const ANNOUNCEMENT_CATEGORIES = [
  { key: 'reasoning', slug: 'reasoning', label: 'Reasoning' },
  { key: 'toolCalls', slug: 'tool-calls', label: 'Tool calls' },
  { key: 'codeSearch', slug: 'code-search', label: 'Code search' },
  { key: 'fileRead', slug: 'reading-files', label: 'Reading files' },
  { key: 'fileCreate', slug: 'creating-files', label: 'Creating files' },
  { key: 'fileEdit', slug: 'editing-files', label: 'Editing files' },
  { key: 'cliCommand', slug: 'cli-commands', label: 'Running CLI commands' },
  { key: 'cliExit', slug: 'cli-exit', label: 'CLI commands finish running' },
  { key: 'modelChange', slug: 'model-change', label: 'Changing models and agents' },
  { key: 'compaction', slug: 'compaction', label: 'Compacting the conversation' },
] as const;

export type AnnouncementKey = (typeof ANNOUNCEMENT_CATEGORIES)[number]['key'];
export type AnnouncementPreferences = Record<AnnouncementKey, boolean>;

export const DEFAULT_ANNOUNCEMENTS: AnnouncementPreferences = {
  reasoning: true,
  toolCalls: true,
  codeSearch: false,
  fileRead: false,
  fileCreate: false,
  fileEdit: false,
  cliCommand: false,
  cliExit: true,
  modelChange: false,
  compaction: true,
};

export const TOAST_DURATION_OPTIONS = [
  { value: 5000, label: '5 seconds' },
  { value: 10000, label: '10 seconds' },
  { value: 30000, label: '30 seconds' },
  { value: 60000, label: '1 minute' },
  { value: 300000, label: '5 minutes' },
  { value: 600000, label: '10 minutes' },
  { value: 1800000, label: '30 minutes' },
  { value: 0, label: 'Indefinite' },
] as const;

export const NOTIFICATION_REASONS = [
  { reason: 'assign', slug: 'assign', label: 'Assignments', description: 'Issues and pull requests assigned to you.' },
  { reason: 'mention', slug: 'mention', label: 'Mentions', description: 'Issues and pull requests where you are mentioned.' },
  { reason: 'review_requested', slug: 'review-requested', label: 'Review requests', description: 'Pull requests where your review is requested.' },
  { reason: 'author', slug: 'author', label: 'Authored items', description: 'Activity on issues and pull requests you created.' },
  { reason: 'comment', slug: 'comment', label: 'Comments', description: 'Activity on issues and pull requests you commented on.' },
  { reason: 'manual', slug: 'manual', label: 'Subscribed', description: 'Activity on issues and pull requests you subscribed to.' },
  { reason: 'state_change', slug: 'state-change', label: 'State changes', description: 'Issues and pull requests whose state changed.' },
  { reason: 'subscribed', slug: 'subscribed', label: 'Watched repositories', description: 'Activity on issues and pull requests in repositories you watch.' },
  { reason: 'team_mention', slug: 'team-mention', label: 'Team mentions', description: 'Issues and pull requests where your team is mentioned.' },
] as const;

export type GithubNotificationReason = (typeof NOTIFICATION_REASONS)[number]['reason'];

export const DEFAULT_NOTIFICATION_REASONS: readonly GithubNotificationReason[] = ['assign', 'mention', 'review_requested'];

export const NOTIFICATION_SOUND_OPTIONS = [
  { value: 'builtin:none', label: 'None' },
  { value: 'builtin:success', label: 'Success' },
  { value: 'builtin:notification', label: 'Notification' },
  { value: 'builtin:error', label: 'Error' },
  { value: 'system:default', label: 'System default' },
] as const;

export type NotificationSound = { type: 'builtin' | 'system' | 'custom'; value: string };

export const TERMINAL_FONT_STACK =
  'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, "Liberation Mono", "Courier New", monospace';

export const TERMINAL_FONT_OPTIONS = [
  { value: '', label: 'Default monospace', monospace: true },
  { value: 'ui-monospace', label: 'System monospace', monospace: true },
  { value: 'Cascadia Code', label: 'Cascadia Code', monospace: true },
  { value: 'Fira Code', label: 'Fira Code', monospace: true },
  { value: 'Courier New', label: 'Courier New', monospace: true },
  { value: 'Georgia', label: 'Georgia', monospace: false },
] as const;

export const PROXY_MODES = [
  { value: 'system', label: 'System settings', description: 'Use the operating system proxy configuration.' },
  { value: 'none', label: 'No proxy', description: 'Send requests directly without a proxy.' },
  { value: 'manual', label: 'Manual', description: 'Route runtime requests through a specific HTTP proxy.' },
] as const;
export type ProxyMode = (typeof PROXY_MODES)[number]['value'];

export const EXPERIMENT_ROLES = ['current', 'dev', 'staff_gh', 'staff_msft', 'all_users'] as const;
export const EXPERIMENT_PLATFORMS = ['current', 'macos', 'linux', 'windows'] as const;

export const DEVELOPER_DEBUG_TOOLS = [
  { key: 'reactScan', settingKey: 'developer.reactScan', label: 'React Scan', description: 'Highlight components that re-render too often.' },
  { key: 'instanceBanner', settingKey: 'developer.instanceBanner', label: 'Instance banner', description: 'Show the development instance banner at the top of the workspace.' },
  { key: 'sessionWarmupStatus', settingKey: 'developer.sessionWarmupStatus', label: 'Session warmup status', description: 'Show session warmup progress and timing details.' },
  { key: 'levaPanel', settingKey: 'developer.levaPanel', label: 'Leva panel', description: 'Expose live design-token controls in a floating panel.' },
  { key: 'monaPanel', settingKey: 'developer.monaPanel', label: 'Mona panel', description: 'Show internal debug readouts in a side panel.' },
  { key: 'systemPrompt', settingKey: 'developer.systemPrompt', label: 'System prompt', description: 'Inspect assembled system prompts for sessions.' },
  { key: 'earlyAccessBanner', settingKey: 'developer.earlyAccessBanner', label: 'Early access banner', description: 'Show the early access banner in the home view.' },
  { key: 'featureHighlights', settingKey: 'developer.featureHighlights', label: 'Feature highlights', description: 'Enable feature highlight campaigns.' },
  { key: 'voiceControlIntro', settingKey: 'developer.voiceControlIntro', label: 'Voice control intro card', description: 'Show the voice control introduction card.' },
  { key: 'azureDevopsExtension', settingKey: 'developer.azureDevopsExtension', label: 'Azure DevOps integration', description: 'Enable the Azure DevOps extension provider.' },
  { key: 'diskSpaceBanner', settingKey: 'developer.diskSpaceBanner', label: 'Disk space banner', description: 'Warn when free disk space is low.' },
] as const;

export type SettingValueKind =
  | 'boolean'
  | 'number'
  | 'string'
  | 'enum'
  | 'nullable-string'
  | 'nullable-boolean'
  | 'string-list'
  | 'boolean-map'
  | 'record';

export interface SettingSpec {
  key: string;
  section: SettingSectionId;
  kind: SettingValueKind;
  defaultValue: unknown;
  values?: readonly string[];
  min?: number;
  max?: number;
}

export const SETTING_SPECS: readonly SettingSpec[] = [
  { key: 'updates.autoUpdate', section: 'general', kind: 'boolean', defaultValue: true },
  { key: 'updates.channel', section: 'general', kind: 'enum', values: UPDATE_CHANNELS, defaultValue: 'stable' },
  { key: 'workspace.storageLocation', section: 'general', kind: 'string', defaultValue: '' },
  { key: 'workspace.find.position', section: 'general', kind: 'enum', values: FIND_POSITIONS, defaultValue: 'topRight' },
  { key: 'window.trayMenu', section: 'general', kind: 'boolean', defaultValue: true },
  { key: 'window.closeToTray', section: 'general', kind: 'boolean', defaultValue: true },
  { key: 'sessions.defaultAgent', section: 'general', kind: 'nullable-string', defaultValue: null },
  { key: 'sessions.imageWatermark', section: 'general', kind: 'boolean', defaultValue: false },
  { key: 'conversation.verbosity', section: 'general', kind: 'enum', values: CONVERSATION_VERBOSITIES, defaultValue: 'balanced' },
  { key: 'conversation.reasoning.collapsed', section: 'general', kind: 'boolean', defaultValue: true },
  { key: 'confirmations.skipArchiveSession', section: 'general', kind: 'boolean', defaultValue: false },
  { key: 'confirmations.skipDeleteSession', section: 'general', kind: 'boolean', defaultValue: false },
  { key: 'confirmations.skipDeleteChat', section: 'general', kind: 'boolean', defaultValue: false },
  { key: 'confirmations.skipDeleteView', section: 'general', kind: 'boolean', defaultValue: false },
  { key: 'confirmations.skipDeleteMarkdownComment', section: 'general', kind: 'boolean', defaultValue: false },
  { key: 'confirmations.skipCloseTerminal', section: 'general', kind: 'boolean', defaultValue: false },
  { key: 'confirmations.skipEditMessage', section: 'general', kind: 'boolean', defaultValue: false },
  { key: 'confirmations.skipRetryResponse', section: 'general', kind: 'boolean', defaultValue: false },

  { key: 'appearance.theme.mode', section: 'appearance', kind: 'enum', values: THEME_MODES, defaultValue: 'system' },
  { key: 'appearance.theme.name', section: 'appearance', kind: 'enum', values: THEME_NAMES, defaultValue: 'GitHub' },
  { key: 'appearance.theme.colorMode', section: 'appearance', kind: 'enum', values: THEME_COLOR_MODES, defaultValue: 'default' },
  { key: 'appearance.theme.highContrast', section: 'appearance', kind: 'boolean', defaultValue: false },
  {
    key: 'appearance.theme.colorVisionProfile',
    section: 'appearance',
    kind: 'enum',
    values: COLOR_VISION_PROFILES.map((profile) => profile.value),
    defaultValue: 'none',
  },
  { key: 'appearance.theme.image', section: 'appearance', kind: 'nullable-string', defaultValue: null },
  { key: 'appearance.graphicsMode', section: 'appearance', kind: 'enum', values: GRAPHICS_MODES.map((mode) => mode.value), defaultValue: 'default' },
  { key: 'appearance.zoom', section: 'appearance', kind: 'number', min: MIN_ZOOM, max: MAX_ZOOM, defaultValue: 1 },

  { key: 'accessibility.keyboardShortcuts', section: 'accessibility', kind: 'boolean', defaultValue: true },
  { key: 'accessibility.shiftTabCyclesModes', section: 'accessibility', kind: 'boolean', defaultValue: false },
  { key: 'accessibility.interactionHints', section: 'accessibility', kind: 'boolean', defaultValue: true },
  {
    key: 'accessibility.differentiateWithoutColor',
    section: 'accessibility',
    kind: 'enum',
    values: DIFFERENTIATE_WITHOUT_COLOR_OPTIONS.map((option) => option.value),
    defaultValue: 'system',
  },
  { key: 'accessibility.reduceMotion', section: 'accessibility', kind: 'enum', values: REDUCE_MOTION_OPTIONS.map((option) => option.value), defaultValue: 'system' },
  { key: 'accessibility.showUnderlines', section: 'accessibility', kind: 'boolean', defaultValue: false },
  { key: 'accessibility.screenReaderTranscriptMode', section: 'accessibility', kind: 'boolean', defaultValue: false },
  { key: 'accessibility.announcements', section: 'accessibility', kind: 'boolean-map', defaultValue: DEFAULT_ANNOUNCEMENTS },
  {
    key: 'accessibility.errorToastDurationMs',
    section: 'accessibility',
    kind: 'number',
    values: TOAST_DURATION_OPTIONS.map((option) => String(option.value)),
    defaultValue: 10000,
  },
  {
    key: 'accessibility.announcementToastDurationMs',
    section: 'accessibility',
    kind: 'number',
    values: TOAST_DURATION_OPTIONS.map((option) => String(option.value)),
    defaultValue: 5000,
  },
  { key: 'accessibility.hideNavigationHint', section: 'accessibility', kind: 'boolean', defaultValue: false },
  { key: 'accessibility.pointerOnHover', section: 'accessibility', kind: 'boolean', defaultValue: false },

  { key: 'notifications.sound.enabled', section: 'notifications', kind: 'boolean', defaultValue: true },
  { key: 'notifications.sound.volume', section: 'notifications', kind: 'number', min: 0, max: 1, defaultValue: 0.5 },
  { key: 'notifications.sound.selected', section: 'notifications', kind: 'string', defaultValue: 'builtin:success' },
  { key: 'notifications.sound.needsInput', section: 'notifications', kind: 'string', defaultValue: 'builtin:notification' },
  { key: 'notifications.github.reasons', section: 'notifications', kind: 'string-list', defaultValue: [...DEFAULT_NOTIFICATION_REASONS] },
  { key: 'notifications.cloudProjects.needsYou', section: 'notifications', kind: 'boolean', defaultValue: true },

  { key: 'appearance.terminal.mode', section: 'terminal', kind: 'enum', values: THEME_MODES, defaultValue: 'system' },
  { key: 'terminal.fontFamily', section: 'terminal', kind: 'nullable-string', defaultValue: null },
  { key: 'terminal.webgl', section: 'terminal', kind: 'nullable-boolean', defaultValue: null },

  { key: 'network.proxyMode', section: 'network', kind: 'enum', values: PROXY_MODES.map((mode) => mode.value), defaultValue: 'system' },
  { key: 'network.proxyUrl', section: 'network', kind: 'string', defaultValue: '' },
  { key: 'network.diagnosticsRecording', section: 'network', kind: 'boolean', defaultValue: true },
  { key: 'privacy.streamerMode', section: 'network', kind: 'boolean', defaultValue: false },
  { key: 'privacy.telemetryEnabled', section: 'network', kind: 'boolean', defaultValue: false },

  { key: 'developer.reactScan', section: 'developers', kind: 'boolean', defaultValue: false },
  { key: 'developer.instanceBanner', section: 'developers', kind: 'boolean', defaultValue: true },
  { key: 'developer.sessionWarmupStatus', section: 'developers', kind: 'boolean', defaultValue: true },
  { key: 'developer.levaPanel', section: 'developers', kind: 'boolean', defaultValue: false },
  { key: 'developer.monaPanel', section: 'developers', kind: 'boolean', defaultValue: false },
  { key: 'developer.systemPrompt', section: 'developers', kind: 'boolean', defaultValue: false },
  { key: 'developer.earlyAccessBanner', section: 'developers', kind: 'boolean', defaultValue: false },
  { key: 'developer.featureHighlights', section: 'developers', kind: 'boolean', defaultValue: true },
  { key: 'developer.voiceControlIntro', section: 'developers', kind: 'boolean', defaultValue: true },
  { key: 'developer.azureDevopsExtension', section: 'developers', kind: 'boolean', defaultValue: false },
  { key: 'developer.diskSpaceBanner', section: 'developers', kind: 'boolean', defaultValue: true },

  { key: 'experiments.inspectorEnabled', section: 'experiments', kind: 'boolean', defaultValue: false },
  { key: 'experiments.showStaffOnly', section: 'experiments', kind: 'boolean', defaultValue: false },
  { key: 'experiments.showAllPlatforms', section: 'experiments', kind: 'boolean', defaultValue: false },
  { key: 'experiments.showMetadata', section: 'experiments', kind: 'boolean', defaultValue: false },
  { key: 'experiments.viewAsRole', section: 'experiments', kind: 'enum', values: EXPERIMENT_ROLES, defaultValue: 'current' },
  { key: 'experiments.viewAsPlatform', section: 'experiments', kind: 'enum', values: EXPERIMENT_PLATFORMS, defaultValue: 'current' },
  { key: 'experiments.overrides', section: 'experiments', kind: 'record', defaultValue: {} },
];

const SPEC_BY_KEY = new Map<string, SettingSpec>(SETTING_SPECS.map((spec) => [spec.key, spec]));

export const SETTING_DEFAULTS: Readonly<Record<string, unknown>> = Object.freeze(
  Object.fromEntries(SETTING_SPECS.map((spec) => [spec.key, cloneSettingValue(spec.defaultValue)])),
);

export function cloneSettingValue<T>(value: T): T {
  if (value === null || typeof value !== 'object') return value;
  return JSON.parse(JSON.stringify(value)) as T;
}

export function getSettingSpec(key: string): SettingSpec | undefined {
  return SPEC_BY_KEY.get(key);
}

export function isKnownSettingKey(key: string): boolean {
  return SPEC_BY_KEY.has(key);
}

export function getSettingSection(key: string): SettingSectionId | null {
  return SPEC_BY_KEY.get(key)?.section ?? null;
}

export function getSettingKeysForSection(section: SettingSectionId): string[] {
  return SETTING_SPECS.filter((spec) => spec.section === section).map((spec) => spec.key);
}

export function getSectionMeta(section: SettingSectionId): SettingSectionMeta {
  return SETTING_SECTIONS.find((entry) => entry.id === section) ?? SETTING_SECTIONS[0];
}

export function readSettingValue(settings: Readonly<Record<string, unknown>>, key: string): unknown {
  if (Object.prototype.hasOwnProperty.call(settings, key) && settings[key] !== undefined) return settings[key];
  return SETTING_DEFAULTS[key];
}

export function resolveTheme(mode: ThemeMode | string | null | undefined, systemPrefersDark: boolean): 'light' | 'dark' {
  if (mode === 'light' || mode === 'dark') return mode;
  return systemPrefersDark ? 'dark' : 'light';
}

export function clampZoom(zoom: number): number {
  if (!Number.isFinite(zoom)) return 1;
  return Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, zoom));
}

export function formatZoomPercent(zoom: number): string {
  return `${Math.round(clampZoom(zoom) * 100)}%`;
}

export function parseNotificationSound(value: string): NotificationSound {
  if (value.startsWith('system:')) return { type: 'system', value: value.slice(7) };
  if (value.startsWith('custom:')) return { type: 'custom', value: value.slice(7) };
  if (value.startsWith('builtin:')) return { type: 'builtin', value: value.slice(8) || 'none' };
  return { type: 'builtin', value: 'none' };
}

export function formatNotificationSound(sound: NotificationSound): string {
  const normalized = sound.value || (sound.type === 'builtin' ? 'none' : '');
  return `${sound.type}:${normalized}`;
}

export function buildTerminalCssFontStack(family: string | null | undefined): string {
  const trimmed = typeof family === 'string' ? family.trim() : '';
  if (!trimmed) return TERMINAL_FONT_STACK;
  const escaped = trimmed.replace(/[\n\r\f]/g, ' ').replaceAll('\\', '\\\\').replaceAll('"', '\\"');
  return `"${escaped}", ${TERMINAL_FONT_STACK}`;
}

export function formatDurationMs(ms: number): string {
  const option = TOAST_DURATION_OPTIONS.find((entry) => entry.value === ms);
  if (option) return option.label;
  if (ms <= 0) return 'Indefinite';
  if (ms < 60000) return `${Math.round(ms / 1000)} seconds`;
  return `${Math.round(ms / 60000)} minutes`;
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isSerializableValue(value: unknown): boolean {
  if (value === null) return true;
  const kind = typeof value;
  if (kind === 'string' || kind === 'boolean') return true;
  if (kind === 'number') return Number.isFinite(value);
  if (Array.isArray(value)) return value.every(isSerializableValue);
  if (isPlainObject(value)) return Object.values(value).every(isSerializableValue);
  return false;
}

function rejectValue(spec: SettingSpec): never {
  const allowed = spec.values && spec.values.length > 0 ? ` (${spec.values.join(', ')})` : '';
  throw new Error(`Invalid value for ${spec.key}${allowed}`);
}

export function coerceSettingValue(key: string, value: unknown): unknown {
  const spec = SPEC_BY_KEY.get(key);
  if (!spec) {
    if (!isSerializableValue(value)) throw new Error(`Setting ${key} must be a JSON-serializable value`);
    return value;
  }

  switch (spec.kind) {
    case 'boolean': {
      if (typeof value !== 'boolean') rejectValue(spec);
      return value;
    }
    case 'number': {
      if (typeof value !== 'number' || !Number.isFinite(value)) rejectValue(spec);
      if (spec.values && !spec.values.includes(String(value))) rejectValue(spec);
      if (spec.min !== undefined && value < spec.min) rejectValue(spec);
      if (spec.max !== undefined && value > spec.max) rejectValue(spec);
      return value;
    }
    case 'string': {
      if (typeof value !== 'string') rejectValue(spec);
      return value;
    }
    case 'enum': {
      if (typeof value !== 'string' || (spec.values && !spec.values.includes(value))) rejectValue(spec);
      return value;
    }
    case 'nullable-string': {
      if (value === null) return null;
      if (typeof value !== 'string') rejectValue(spec);
      return value;
    }
    case 'nullable-boolean': {
      if (value === null || typeof value === 'boolean') return value;
      rejectValue(spec);
    }
    case 'string-list': {
      if (!Array.isArray(value) || value.some((entry) => typeof entry !== 'string')) rejectValue(spec);
      const allowedReasons = key === 'notifications.github.reasons' ? new Set<string>(NOTIFICATION_REASONS.map((entry) => entry.reason)) : null;
      const unique = new Set<string>();
      for (const entry of value as string[]) {
        if (allowedReasons && !allowedReasons.has(entry)) rejectValue(spec);
        unique.add(entry);
      }
      return [...unique].sort();
    }
    case 'boolean-map': {
      if (!isPlainObject(value)) rejectValue(spec);
      const defaults = spec.defaultValue as Record<string, boolean>;
      const normalized: Record<string, boolean> = { ...defaults };
      for (const [entryKey, entryValue] of Object.entries(value)) {
        if (!(entryKey in defaults) || typeof entryValue !== 'boolean') rejectValue(spec);
        normalized[entryKey] = entryValue;
      }
      return normalized;
    }
    case 'record': {
      if (!isPlainObject(value) || !isSerializableValue(value)) rejectValue(spec);
      if (key === 'experiments.overrides') {
        const normalized: Record<string, boolean> = {};
        for (const [entryKey, entryValue] of Object.entries(value)) {
          const flagName = entryKey.trim();
          if (!flagName || typeof entryValue !== 'boolean') rejectValue(spec);
          normalized[flagName] = entryValue;
        }
        return normalized;
      }
      return value;
    }
  }
}
