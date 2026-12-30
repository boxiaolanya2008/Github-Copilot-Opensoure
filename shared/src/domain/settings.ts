export type SettingPrimitive = string | number | boolean | null;

export type SettingValue =
  | SettingPrimitive
  | SettingPrimitive[]
  | { [key: string]: SettingValue };

export interface SettingsMap {
  [key: string]: SettingValue;
}

export interface SettingsSnapshot {
  values: SettingsMap;
  settings?: SettingsMap;
  revision: number;
}

export interface UpdateSettingParams {
  key: string;
  value: SettingValue;
}

export interface ResetSettingParams {
  key: string;
}

export interface SettingChangedEvent {
  type: 'setting_changed';
  key: string;
  value: SettingValue;
  revision: number;
}

export interface SettingResetEvent {
  type: 'setting_reset';
  key: string;
  value: SettingValue;
  revision: number;
}

export const SETTINGS_RPC = {
  getSettings: 'get_settings',
  updateSetting: 'update_setting',
  resetSetting: 'reset_setting',
} as const;

export const PROXY_RPC = {
  get: 'get_proxy_credential',
  save: 'save_proxy_credential',
  remove: 'delete_proxy_credential',
} as const;

const SENSITIVE_SETTING_KEY_PATTERN = /(api[-_.]?key|token|secret|password|passwd|credential|authorization)/i;
const OAUTH_OVERRIDE_SETTING_KEYS = new Set(['github.oauthClientSecret']);

export function isSensitiveSettingKey(key: string): boolean {
  if (OAUTH_OVERRIDE_SETTING_KEYS.has(key)) return false;
  return SENSITIVE_SETTING_KEY_PATTERN.test(key);
}

export interface ProxyCredentialInput {
  proxy: string;
  username: string;
  password: string;
  browser: boolean;
}

export interface ProxyCredentialSummary {
  proxy: string;
  username: string;
  browser: boolean;
}

export const SETTINGS_STORAGE_KEY = 'copilot:settings';
export const FIRST_PAINT_THEME_KEY = 'copilot.first-paint-theme.v2';

export const ANNOUNCEMENT_KEYS = [
  'reasoning',
  'toolCalls',
  'codeSearch',
  'fileRead',
  'fileCreate',
  'fileEdit',
  'cliCommand',
  'cliExit',
  'modelChange',
  'compaction',
] as const;

export type AnnouncementKey = (typeof ANNOUNCEMENT_KEYS)[number];

export const TOAST_DURATION_OPTIONS: ReadonlyArray<{ value: number; label: string }> = [
  { value: 5000, label: '5 seconds' },
  { value: 10000, label: '10 seconds' },
  { value: 30000, label: '30 seconds' },
  { value: 60000, label: '1 minute' },
  { value: 300000, label: '5 minutes' },
  { value: 600000, label: '10 minutes' },
  { value: 1800000, label: '30 minutes' },
  { value: 0, label: 'Indefinite' },
];

export type AppearanceMode = 'light' | 'dark' | 'system';
export type ThemePaletteName = 'GitHub' | 'GitHub Dimmed';
export type ThemeColorMode = 'light' | 'dark';
export type ThemeTone = 'light' | 'dark';

export interface ThemeVariantMap {
  light: { default: string; 'high-contrast': string };
  dark: { default: string; 'high-contrast': string };
}

export const THEME_PALETTES: Record<ThemePaletteName, ThemeVariantMap> = {
  GitHub: {
    light: { default: 'light', 'high-contrast': 'light_high_contrast' },
    dark: { default: 'dark', 'high-contrast': 'dark_high_contrast' },
  },
  'GitHub Dimmed': {
    light: { default: 'light', 'high-contrast': 'light_high_contrast' },
    dark: { default: 'dark_dimmed', 'high-contrast': 'dark_dimmed_high_contrast' },
  },
};

export const THEME_PALETTE_NAMES: ThemePaletteName[] = ['GitHub', 'GitHub Dimmed'];

export function normalizeThemePalette(name: unknown): ThemePaletteName {
  return name === 'GitHub Dimmed' ? 'GitHub Dimmed' : 'GitHub';
}

export interface ResolvedTheme {
  palette: ThemePaletteName;
  colorMode: ThemeColorMode;
  tone: ThemeTone;
  themeName: string;
  highContrast: boolean;
  colorVisionProfile: string;
}

export function resolveTheme(input: {
  palette?: unknown;
  mode?: unknown;
  highContrast?: unknown;
  colorVisionProfile?: unknown;
  prefersDark?: boolean;
}): ResolvedTheme {
  const palette = normalizeThemePalette(input.palette);
  const requestedMode: AppearanceMode =
    input.mode === 'light' || input.mode === 'dark' || input.mode === 'system' ? input.mode : 'system';
  const prefersDark =
    input.prefersDark ??
    (typeof window !== 'undefined' && typeof window.matchMedia === 'function'
      ? window.matchMedia('(prefers-color-scheme: dark)').matches
      : false);
  const colorMode: ThemeColorMode = requestedMode === 'system' ? (prefersDark ? 'dark' : 'light') : requestedMode;
  const highContrast = input.highContrast === true;
  const themeName = THEME_PALETTES[palette][colorMode][highContrast ? 'high-contrast' : 'default'];
  return {
    palette,
    colorMode,
    tone: colorMode,
    themeName,
    highContrast,
    colorVisionProfile: typeof input.colorVisionProfile === 'string' ? input.colorVisionProfile : 'none',
  };
}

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

export type NotificationReason = (typeof NOTIFICATION_REASONS)[number]['reason'];

const defaultAnnouncements: Record<AnnouncementKey, boolean> = {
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

const defaults = {
  'accessibility.announcementToastDurationMs': 5000,
  'accessibility.announcements': defaultAnnouncements as SettingsMap,
  'accessibility.differentiateWithoutColor': 'system',
  'accessibility.errorToastDurationMs': 10000,
  'accessibility.hideNavigationHint': false,
  'accessibility.interactionHints': true,
  'accessibility.keyboardShortcuts': true,
  'accessibility.pointerOnHover': false,
  'accessibility.reduceMotion': 'system',
  'accessibility.screenReaderTranscriptMode': false,
  'accessibility.shiftTabCyclesModes': false,
  'accessibility.showUnderlines': false,
  'appearance.theme.name': 'GitHub',
  'appearance.theme.image': null,
  'appearance.theme.mode': 'system',
  'appearance.theme.colorMode': 'default',
  'appearance.theme.highContrast': false,
  'appearance.theme.colorVisionProfile': 'none',
  'appearance.terminal.mode': 'system',
  'appearance.zoom': 1,
  'appearance.graphicsMode': 'default',
  'general.launchAtLogin': false,
  'general.onboardingChecklist': true,
  'github.oauthClientId': '',
  'telemetry.enabled': false,
  'confirmations.skipArchiveSession': false,
  'confirmations.skipDeleteSession': false,
  'confirmations.skipDeleteChat': false,
  'confirmations.skipDeleteView': false,
  'confirmations.skipDeleteMarkdownComment': false,
  'confirmations.skipCloseTerminal': false,
  'confirmations.skipEditMessage': false,
  'confirmations.skipRetryResponse': false,
  'conversation.verbosity': 'balanced',
  'conversation.reasoning.collapsed': true,
  'updates.autoUpdate': true,
  'updates.channel': 'stable',
  'workspace.find.position': 'topRight',
  'workspace.storageLocation': '',
  'window.closeToTray': true,
  'window.trayMenu': true,
  'privacy.streamerMode': false,
  'notifications.sound.enabled': true,
  'notifications.sound.volume': 0.5,
  'notifications.sound.selected': 'builtin:success',
  'notifications.sound.needsInput': 'builtin:notification',
  'notifications.github.reasons': ['assign', 'mention', 'review_requested'],
  'notifications.cloudProjects.needsYou': true,
  'sessions.defaultAgent': null,
  'sessions.defaultModel': 'latest-used',
  'sessions.instructions': '',
  'sessions.cliSessionsDays': 30,
  'sessions.autoApprove': 'assisted',
  'sessions.prAssessment': true,
  'sessions.commitAttribution': true,
  'sessions.memoryEnabled': true,
  'sessions.remoteControl': 'off',
  'sessions.branchPrefix': '%username%-',
  'sessions.worktreeLocationMode': 'global',
  'sessions.worktreeLocation': '',
  'sessions.keepAwake': true,
  'sessions.keepAwakeGracePeriodMinutes': 35,
  'sessions.imageWatermark': false,
  'sessions.agentMerge.replyByline': true,
  'sessions.agentMerge.rememberedActions.addressReviews': true,
  'sessions.agentMerge.rememberedActions.fixCi': true,
  'sessions.agentMerge.rememberedActions.resolveConflicts': true,
  'sessions.agentMerge.rememberedActions.mergePr': false,
  'sessions.agentMerge.allowFileAccessOutsidePr': true,
  'sessions.agentMerge.limitNetworkAccess': false,
  'sessions.agentMerge.instructions.common': '',
  'sessions.agentMerge.instructions.reviews': '',
  'sessions.agentMerge.instructions.ci': '',
  'sessions.agentMerge.instructions.conflicts': '',
  'sessions.lifecycle.archiveAfterDays': null,
  'sessions.lifecycle.deleteAfterDays': null,
  'terminal.fontFamily': null,
  'terminal.webgl': null,
  'computerUse.enabled': true,
  'computerUse.browserUse': false,
  'voice.pushToTalk': false,
  'voice.pauseMedia': true,
  'voice.inputDevice': 'default',
  'voice.dictationLanguage': 'auto',
  'voice.model': 'nemotron',
} as const;

export type SettingKey = keyof typeof defaults;

export const SETTING_DEFAULTS: Record<string, SettingValue> = defaults as unknown as Record<string, SettingValue>;

export function defaultSettingValue(key: string): SettingValue {
  const value = SETTING_DEFAULTS[key];
  if (value === undefined) return null;
  return structuredCloneSafe(value);
}

const SETTING_STRING_ENUMS: Record<string, readonly string[]> = {
  'appearance.theme.name': THEME_PALETTE_NAMES,
  'appearance.theme.mode': ['system', 'light', 'dark'],
  'appearance.theme.colorVisionProfile': ['none', 'protanopia', 'deuteranopia', 'tritanopia'],
  'appearance.terminal.mode': ['system', 'light', 'dark'],
  'updates.channel': ['stable', 'prerelease', 'nightly'],
  'workspace.find.position': ['topLeft', 'topCenter', 'topRight', 'bottomLeft', 'bottomCenter', 'bottomRight'],
  'notifications.sound.selected': ['builtin:success', 'builtin:notification', 'none'],
  'notifications.sound.needsInput': ['builtin:success', 'builtin:notification', 'none'],
  'conversation.verbosity': ['minimal', 'balanced', 'detailed'],
  'sessions.defaultModel': ['latest-used', 'preferred'],
  'sessions.autoApprove': ['manual', 'assisted', 'allow-all'],
  'sessions.remoteControl': ['off', 'export', 'on'],
  'sessions.worktreeLocationMode': ['global', 'inside', 'sibling'],
  'accessibility.reduceMotion': ['system', 'always', 'never'],
  'accessibility.differentiateWithoutColor': ['system', 'on', 'off'],
};

const NULLABLE_SETTING_TYPES: Record<string, 'string' | 'number' | 'boolean'> = {
  'appearance.theme.image': 'string',
  'terminal.fontFamily': 'string',
  'terminal.webgl': 'boolean',
  'sessions.defaultAgent': 'string',
  'sessions.lifecycle.archiveAfterDays': 'number',
  'sessions.lifecycle.deleteAfterDays': 'number',
};

export interface SettingValidationResult {
  ok: boolean;
  value?: SettingValue;
  code?: string;
  error?: string;
}

function reject(code: string, error: string): SettingValidationResult {
  return { ok: false, code, error };
}

export function coerceSettingValue(key: string, raw: unknown): SettingValidationResult {
  if (isSensitiveSettingKey(key)) {
    return reject('sensitive_setting_key', 'Secrets are not stored in settings. Use the dedicated credential command instead.');
  }
  if (raw === undefined || typeof raw === 'function' || typeof raw === 'symbol' || typeof raw === 'bigint') {
    return reject('invalid_setting_value', 'Invalid setting value.');
  }
  const hasDefault = Object.prototype.hasOwnProperty.call(SETTING_DEFAULTS, key);
  if (!hasDefault) {
    if (raw === null || typeof raw === 'string' || typeof raw === 'boolean') return { ok: true, value: raw };
    if (typeof raw === 'number' && Number.isFinite(raw)) return { ok: true, value: raw };
    return reject('invalid_setting_value', 'Unknown settings accept only string, number, boolean, or null values.');
  }
  const defaultValue = SETTING_DEFAULTS[key];
  if (defaultValue === null) {
    if (raw === null) return { ok: true, value: null };
    const expected = NULLABLE_SETTING_TYPES[key];
    if (expected === 'string' && typeof raw === 'string') return { ok: true, value: raw };
    if (expected === 'number' && typeof raw === 'number' && Number.isFinite(raw)) return { ok: true, value: raw };
    if (expected === 'boolean' && typeof raw === 'boolean') return { ok: true, value: raw };
    return reject('invalid_setting_value', `Setting ${key} expects ${expected ?? 'a primitive'} or null.`);
  }
  if (typeof defaultValue === 'boolean') {
    if (typeof raw === 'boolean') return { ok: true, value: raw };
    if (raw === 'true' || raw === 'false') return { ok: true, value: raw === 'true' };
    return reject('invalid_setting_value', `Setting ${key} expects a boolean.`);
  }
  if (typeof defaultValue === 'number') {
    const numeric = typeof raw === 'number' ? raw : typeof raw === 'string' && raw.trim() !== '' ? Number(raw) : NaN;
    if (!Number.isFinite(numeric)) return reject('invalid_setting_value', `Setting ${key} expects a number.`);
    if (key === 'appearance.zoom' && (numeric < 0.75 || numeric > 2)) {
      return reject('invalid_setting_value', 'Zoom must be between 0.75 and 2.');
    }
    if (key === 'notifications.sound.volume' && (numeric < 0 || numeric > 1)) {
      return reject('invalid_setting_value', 'Volume must be between 0 and 1.');
    }
    return { ok: true, value: numeric };
  }
  if (typeof defaultValue === 'string') {
    if (typeof raw !== 'string') return reject('invalid_setting_value', `Setting ${key} expects a string.`);
    const allowed = SETTING_STRING_ENUMS[key];
    if (allowed && !allowed.includes(raw)) {
      return reject('invalid_setting_value', `Setting ${key} must be one of: ${allowed.join(', ')}.`);
    }
    return { ok: true, value: raw };
  }
  if (Array.isArray(defaultValue)) {
    if (!Array.isArray(raw) || !raw.every((item) => typeof item === 'string')) {
      return reject('invalid_setting_value', `Setting ${key} expects an array of strings.`);
    }
    if (key === 'notifications.github.reasons') {
      const valid = new Set<string>(NOTIFICATION_REASONS.map((reason) => reason.reason));
      const filtered = [...new Set(raw.filter((item) => valid.has(item)))].sort();
      return { ok: true, value: filtered };
    }
    return { ok: true, value: [...raw] };
  }
  if (typeof defaultValue === 'object') {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
      return reject('invalid_setting_value', `Setting ${key} expects an object.`);
    }
    if (key === 'accessibility.announcements') {
      const source = raw as Record<string, unknown>;
      const next: SettingsMap = { ...defaultAnnouncements };
      for (const announcementKey of ANNOUNCEMENT_KEYS) {
        const candidate = source[announcementKey];
        if (typeof candidate === 'boolean') next[announcementKey] = candidate;
      }
      return { ok: true, value: next };
    }
    return reject('invalid_setting_value', `Setting ${key} does not accept object values.`);
  }
  return reject('invalid_setting_value', 'Invalid setting value.');
}

function structuredCloneSafe<T>(value: T): T {
  if (value === null || typeof value !== 'object') return value;
  return JSON.parse(JSON.stringify(value)) as T;
}

export type SettingsTabGroup = 'main' | 'advanced' | 'customize';

export interface SettingsTabMeta {
  tab: string;
  label: string;
  keywords: string;
  badge?: string;
  group: SettingsTabGroup;
  sectionIds: string[];
}

export const SETTINGS_TABS: SettingsTabMeta[] = [
  { tab: 'general', label: 'General', keywords: 'general preferences', group: 'main', sectionIds: ['general-about', 'general-auto-update', 'general-workspace-location', 'general-theme', 'general-launch-at-login', 'general-tray-menu', 'general-delete-chat-confirmation', 'general-delete-view-confirmation', 'general-delete-markdown-comment-confirmation', 'general-find-in-workspace-position', 'general-notification-sound', 'recent-model-history', 'general-streamer-mode', 'general-onboarding-checklist', 'general-home-background'] },
  { tab: 'updates', label: 'Updates', keywords: 'updates update check download install release notes version channel auto update github releases', group: 'main', sectionIds: ['general-about', 'general-auto-update', 'updates-release-notes'] },
  { tab: 'notifications', label: 'Notifications', keywords: 'notifications github desktop alerts automatic cleanup mark done grace period', group: 'main', sectionIds: ['notifications-desktop'] },
  { tab: 'account', label: 'Accounts', keywords: 'account login', group: 'main', sectionIds: ['account-github-com', 'account-github-enterprise', 'account-github-enterprise-server'] },
  { tab: 'github', label: 'GitHub', keywords: 'github oauth client id personal access token pat sign in device flow', group: 'main', sectionIds: ['github-oauth-client', 'github-pat-signin'] },
  { tab: 'managed-settings', label: 'Managed settings', keywords: 'managed settings organization enterprise policy diagnostics', group: 'main', sectionIds: ['managed-settings-account', 'managed-policies-access', 'managed-policies-permissions', 'managed-policies-models', 'managed-policies-features', 'managed-policies-plugins', 'managed-policies-mcp', 'managed-policies-sandbox', 'managed-policies-telemetry', 'managed-policies-other'] },
  { tab: 'sessions', label: 'Sessions', keywords: 'sessions defaults instructions auto approve agent merge remote keep awake delete', group: 'main', sectionIds: ['sessions-default-model', 'sessions-manage-sessions', 'sessions-verbosity', 'sessions-cli-sessions', 'sessions-default-agent', 'sessions-instructions', 'sessions-image-generation-watermark', 'sessions-auto-approve', 'sessions-assisted-approval-instructions', 'sessions-extension-consents', 'sessions-pr-assessment', 'sessions-agent-merge-instructions', 'sessions-agent-merge-byline', 'sessions-commit-attribution', 'sessions-memory', 'sessions-remote-default', 'sessions-remote-discovery', 'sessions-branch-prefix', 'sessions-worktree-location', 'sessions-cloud-sandbox-image', 'sessions-keep-awake', 'sessions-delete-confirmation', 'sessions-archive-confirmation', 'sessions-close-terminal-confirmation', 'sessions-edit-message-confirmation', 'sessions-retry-response-confirmation', 'sessions-session-lifecycle'] },
  { tab: 'themes', label: 'Themes', keywords: 'themes graphics color palette mode dark light system linux compatibility rendering terminal webgl gpu', group: 'main', sectionIds: ['themes-palette', 'themes-mode', 'themes-terminal', 'themes-graphics-compatibility'] },
  { tab: 'accessibility', label: 'Accessibility', keywords: 'accessibility display font size scale pointer cursor motion animation keyboard shortcuts hotkeys remap bindings', group: 'main', sectionIds: ['accessibility-display', 'accessibility-notifications', 'accessibility-announcements', 'accessibility-keyboard-shortcuts-toggle', 'accessibility-keyboard', 'accessibility-conversation-transcript'] },
  { tab: 'voice', label: 'Voice dictation', keywords: 'voice dictation transcription microphone mic whisper shortcut audio record', group: 'main', sectionIds: ['voice-mode-input-device', 'voice-mode-shortcut', 'voice-mode-recording-behavior', 'voice-mode-pause-media', 'voice-mode-models', 'voice-mode-language'] },
  { tab: 'computer-use', label: 'Computer Use', keywords: 'computer use screen display mouse keyboard control mcp permissions accessibility recording', badge: 'Preview', group: 'main', sectionIds: ['computer-use-prerequisites', 'computer-use-general', 'computer-use-app-permissions', 'computer-use-browser-use'] },
  { tab: 'network', label: 'Network', keywords: 'network proxy sign in username password basic authentication 407 corporate', group: 'main', sectionIds: ['network-proxy-sign-in', 'network-diagnostics'] },
  { tab: 'companion-devices', label: 'Companion devices', keywords: 'companion devices hardware integrations', group: 'main', sectionIds: ['experimental-stream-deck-pairing'] },
  { tab: 'model-providers', label: 'Model providers', keywords: 'model providers bring your own model providers openai azure anthropic ollama foundry local provider api endpoint custom model key token bearer', group: 'main', sectionIds: ['model-providers-providers', 'model-providers-models'] },
  { tab: 'cloud-projects', label: 'Cloud Projects', keywords: 'cloud projects takeoff agents hosted inbox needs you cap', badge: 'Preview', group: 'main', sectionIds: ['cloud-projects-connection', 'cloud-projects-autonomy', 'cloud-projects-inbox', 'cloud-projects-environments', 'cloud-projects-connectors', 'cloud-projects-notifications'] },
  { tab: 'experimental', label: 'Experimental', keywords: 'experimental labs experiments features beta preview early access', group: 'advanced', sectionIds: ['experimental-experiments'] },
  { tab: 'exp-flags', label: 'ExP & settings', keywords: 'exp flags experiments assignments treatment temporary override force on off baseline hidden enterprise managed settings policies policy organization copilot access plan mdm', badge: 'Dev', group: 'advanced', sectionIds: ['exp-flags-inspector'] },
  { tab: 'environments', label: 'Environments', keywords: 'environments remote agent host ahp protocol websocket connect reconnect connected available unavailable sandbox mission control probe', group: 'advanced', sectionIds: ['environments-list', 'environments-add', 'environments-ssh'] },
  { tab: 'agency', label: 'Agency', keywords: 'agency mode ado azure devops', badge: 'Staff', group: 'advanced', sectionIds: ['agency-settings'] },
  { tab: 'developers', label: 'Debug tools', keywords: 'developer debug tools telemetry usage events', badge: 'Dev', group: 'advanced', sectionIds: ['developers-debug-tools', 'developers-telemetry', 'developers-copilot-quota', 'developers-previews'] },
  { tab: 'mcp-servers', label: 'MCP servers', keywords: 'customize extensions integrations mcp model context protocol servers connectors tools data sources external local http sse', group: 'customize', sectionIds: [] },
  { tab: 'plugins', label: 'Plugins', keywords: 'customize extensions integrations installed plugins enable disable update uninstall marketplaces catalogs browse add remove', group: 'customize', sectionIds: [] },
  { tab: 'skills', label: 'Skills', keywords: 'customize extensions integrations personal local copilot claude agents builtin default bundled slash commands enable disable', group: 'customize', sectionIds: [] },
];

export const SETTINGS_SECTION_META: Record<string, { title: string; description?: string }> = {
  'general-about': { title: 'About' },
  'general-auto-update': { title: 'Automatically check for updates', description: 'Check for new versions in the background. When off, you can still check manually at any time.' },
  'updates-release-notes': { title: 'Release notes', description: 'Notes published with the latest GitHub release.' },
  'general-workspace-location': { title: 'Storage location', description: 'Where repositories are stored.' },
  'general-theme': { title: 'Current theme', description: "Customize the app's color palette." },
  'general-launch-at-login': { title: 'Start on system start' },
  'general-tray-menu': { title: 'Show in system tray' },
  'general-delete-chat-confirmation': { title: 'Delete chats without confirmation', description: 'Skip the confirmation dialog when deleting chats.' },
  'general-delete-view-confirmation': { title: 'Delete My work views without confirmation', description: 'Skip the confirmation dialog when deleting My work views.' },
  'general-delete-markdown-comment-confirmation': { title: 'Delete Markdown comments without confirmation', description: 'Skip the confirmation dialog when deleting Markdown comments and their replies.' },
  'general-find-in-workspace-position': { title: 'Find in workspace position', description: 'Position of the find-in-workspace dialog when active.' },
  'general-notification-sound': { title: 'Enable sound', description: 'Play sounds when a session needs attention and when you dictate.' },
  'session-complete-sound': { title: 'Session complete sound', description: "Sound when a session's task is complete." },
  'needs-input-sound': { title: 'Needs input sound', description: 'Sound when a session needs your input.' },
  volume: { title: 'Volume', description: 'Adjust notification volume.' },
  'general-streamer-mode': { title: 'Streamer Mode', description: 'Disable staff and developer experiments and hide internal model names and account usage details while sharing your screen. Changes require an app restart.' },
  'recent-model-history': { title: 'Recent model history', description: 'Reset the last-used and recent model history used by the model picker.' },
  'general-onboarding-checklist': { title: 'Getting started checklist', description: 'Show the getting started checklist on the home screen.' },
  'general-home-background': { title: 'Wallpaper', description: 'Choose a local wallpaper for Home. A matching theme is applied on this device.' },
  'network-proxy-sign-in': { title: 'Proxy sign-in', description: 'Sign in to a proxy that asks for a username and password. The password is kept in your system keychain.' },
  'network-diagnostics': { title: 'Network diagnostics', description: 'Inspect network requests and connection status. Webview requests are recorded only when the runtime network stack is on.' },
  'notifications-desktop': { title: 'Desktop notifications', description: 'Choose which GitHub notifications show a desktop notification' },
  'sessions-default-model': { title: 'Default model for new sessions', description: 'Choose whether new sessions use the latest model selected in any session or a preferred model. An organization default can override this setting for Copilot models.' },
  'sessions-manage-sessions': { title: 'Manage sessions', description: 'Open the full sessions table to browse, rename, archive, or delete sessions and free up disk space.' },
  'sessions-verbosity': { title: 'Verbosity', description: 'Choose how much detail sessions show in the conversation view.' },
  'sessions-cli-sessions': { title: 'Show Copilot CLI Session', description: "Include sessions created by the Copilot CLI in the sidebar. Only sessions from repositories and folders you've added to the app appear. Choose how far back to surface them, or turn this off to hide CLI-created sessions entirely." },
  'sessions-default-agent': { title: 'Default agent', description: 'Start new sessions with this agent automatically. A per-session pick or /agent still overrides it for that session.' },
  'sessions-instructions': { title: 'Instructions', description: 'App-managed and file-backed preferences that apply across repositories.' },
  'sessions-image-generation-watermark': { title: "Add 'Made with AI' label to generated images", description: 'Applies to newly generated and edited images.' },
  'sessions-auto-approve': { title: 'Tool permissions', description: 'Choose when new local sessions ask before running tools.' },
  'sessions-assisted-approval-instructions': { title: 'Assisted approval instructions', description: 'Guide how Assisted reviews tool calls in local sessions. These instructions are shared with the Copilot CLI. Changes apply when a session starts. Running sessions keep their current instructions.' },
  'sessions-extension-consents': { title: 'Always-allowed plugin extensions', description: 'Plugin extensions you always allow. They load without asking in Interactive mode. Use the menu beside Revoke to allow an extension in assisted Autopilot. Revoke one to be asked again.' },
  'sessions-pr-assessment': { title: 'Agent assessment', description: 'Generate and update agent assessments in pull request descriptions. Repositories can override this preference.' },
  'sessions-agent-merge-instructions': { title: 'Agent merge instructions', description: 'Guide how Agent Merge handles reviews, CI failures, and conflicts.' },
  'sessions-agent-merge-byline': { title: 'Agent merge reply attribution', description: 'Append a short attribution line to the replies agent merge posts when it resolves review comments, noting they were made automatically by the GitHub Copilot app.' },
  'sessions-commit-attribution': { title: 'Commit attribution', description: 'Include a Co-authored-by trailer in commit messages written by Copilot.' },
  'sessions-memory': { title: 'Memory', description: 'Let Copilot store and recall preferences and repository facts. Applies to new and resumed local sessions.' },
  'sessions-remote-default': { title: 'New sessions remote access', description: 'Choose the default remote access for new sessions.' },
  'sessions-remote-discovery': { title: 'Remote session history', description: 'Choose how recently a session must have been updated to be automatically added from a connected environment.' },
  'sessions-branch-prefix': { title: 'Default branch prefix', description: 'Prefix added to generated branch names. Use %username% for your GitHub login.' },
  'sessions-worktree-location': { title: 'Worktree location', description: 'Choose where new worktrees are stored.' },
  'sessions-cloud-sandbox-image': { title: 'Sandbox image override', description: 'New Cloud sandbox sessions boot this image instead of the default (blank).' },
  'sessions-keep-awake': { title: 'Keep awake' },
  'grace-period': { title: 'Extra time after a session goes idle', description: 'Useful if you expect to come back soon, especially between remote turns.' },
  'include-agent-merge': { title: 'Include Agent merge', description: 'Keep this computer awake while Agent merge monitors a pull request, including while waiting for checks or reviews. Ends when monitoring stops.' },
  'sessions-delete-confirmation': { title: 'Delete sessions without confirmation', description: 'Skip the confirmation dialog when deleting sessions.' },
  'sessions-archive-confirmation': { title: 'Archive sessions without confirmation', description: 'Skip the confirmation dialog when archiving sessions.' },
  'sessions-close-terminal-confirmation': { title: 'Close terminals without confirmation', description: 'Skip the confirmation dialog when closing terminals.' },
  'sessions-edit-message-confirmation': { title: 'Edit messages without confirmation', description: 'Skip the confirmation dialog when editing a message rewinds the conversation, which can also restore workspace files.' },
  'sessions-retry-response-confirmation': { title: 'Retry responses without confirmation', description: 'Skip the confirmation dialog when retrying a response rewinds the conversation, which can also restore workspace files.' },
  'sessions-session-lifecycle': { title: 'Session cleanup', description: "Automatically archive and delete sessions linked to merged pull requests after they've been inactive." },
  'archive-merged-sessions': { title: 'Archive merged sessions', description: 'Move inactive sessions to archive after their pull request has been merged.' },
  'delete-archived-sessions': { title: 'Delete archived sessions', description: 'Permanently delete archived sessions after this amount of time. This also deletes workflow runs.' },
  'computer-use-prerequisites': { title: 'Prerequisites', description: 'Grant the macOS permissions required for Computer Use.' },
  'computer-use-general': { title: 'Enable Computer Use', description: 'Allow sessions to request control of apps and windows when needed.' },
  'computer-use-app-permissions': { title: 'Always allowed apps', description: 'Apps you always allow can be controlled without asking. Removing an app asks again next time.' },
  'computer-use-browser-use': { title: 'Enable Browser Use', description: 'Allow sessions to control your signed-in Chrome or Edge through the GitHub Copilot extension.' },
  webgl: { title: 'Terminal WebGL rendering', description: 'Use your graphics card to draw embedded terminals. Turn it off if you see display problems. Changes apply immediately.' },
  'themes-mode': { title: 'Mode', description: 'Light or dark appearance.' },
  'themes-terminal': { title: 'Terminal appearance', description: "Customize the terminal's mode independently from the app." },
  'themes-graphics-compatibility': { title: 'Graphics mode', description: 'Choose how the app draws its window. Try another mode if the app feels slow, uses a lot of CPU or has display problems. Requires a full app restart.' },
  'themes-palette': { title: 'Palettes', description: 'Choose your colors.' },
  'accessibility-display': { title: 'Display', description: 'Adjust zoom, contrast, cursor behavior, color distinctions, and motion.' },
  zoom: { title: 'Zoom', description: 'Scale the whole interface for larger text and controls.' },
  'reduce-motion': { title: 'Reduce motion', description: 'Follow your operating system or always or never reduce app animations.' },
  'high-contrast': { title: 'High contrast', description: 'Strengthen text, borders, and controls.' },
  'color-filters': { title: 'Color filters', description: 'Adjust colors for color blindness.' },
  'show-pointer-on-hover': { title: 'Show pointer on hover', description: 'Use a pointer cursor over buttons and links.' },
  'show-underlines': { title: 'Show underlines', description: 'Make links easier to distinguish from surrounding text.' },
  'differentiate-without-color': { title: 'Differentiate without color', description: 'Choose whether switches show On/Off labels, I/O symbols and whether charts use texture.' },
  'accessibility-notifications': { title: 'Notifications', description: 'Control which notifications appear and how long they are displayed.' },
  'error-duration': { title: 'Error duration', description: 'Problems that require immediate attention.' },
  'announcement-duration': { title: 'Announcement duration', description: "Updates that don't require immediate attention." },
  'navigation-hint': { title: 'Show navigation hint', description: 'Display a tip about using F6 after multiple Tab key presses.' },
  'accessibility-announcements': { title: 'Announcements', description: 'Control what content is announced by a screen reader.' },
  'accessibility-keyboard-shortcuts-toggle': { title: 'Keyboard', description: 'Control whether the app responds to keyboard shortcuts.' },
  'use-keyboard-shortcuts': { title: 'Use keyboard shortcuts', description: 'Enable or disable all keyboard shortcuts.' },
  'cycle-agent-modes': { title: 'Cycle agent modes with Shift + Tab', description: 'Sets Copilot to Interactive, Plan, or Autopilot. Requires Use keyboard shortcuts enabled.' },
  'accessibility-keyboard': { title: 'Keyboard shortcuts', description: 'View and remap shortcuts for every command.' },
  'accessibility-conversation-transcript': { title: 'Conversation transcript', description: 'Adjust how conversation content behaves with screen readers.' },
  'model-providers-providers': { title: 'Providers', description: 'Bring your own API keys to use model providers beyond Copilot.' },
  'model-providers-models': { title: 'Models' },
  'account-github-com': { title: 'GitHub.com', description: 'Personal and enterprise accounts on github.com.' },
  'account-github-enterprise': { title: 'GitHub Enterprise Cloud (*.ghe.com)', description: 'Connect your enterprise account to access repositories on ghe.com.' },
  'account-github-enterprise-server': { title: 'GitHub Enterprise Server', description: 'Connect your self-hosted server to access repositories and issues. Copilot requires a GitHub.com or Enterprise Cloud account.' },
  'managed-policies-access': { title: 'Your Copilot access', description: 'Your plan and the Copilot policies that GitHub reports for you.' },
  'github-oauth-client': { title: 'GitHub OAuth', description: 'GitHub OAuth sign-in is configured by the app (or by the GITHUB_OAUTH_CLIENT_ID and GITHUB_OAUTH_CLIENT_SECRET environment variables). Settings only hold an optional custom OAuth App override for this device.' },
  'github-pat-signin': { title: 'Sign in with a personal access token', description: 'Connect a GitHub account with a personal access token. The token is verified with GitHub and stored only in the local app database; it is never returned to the interface.' },
  'experimental-experiments': { title: 'Experiments' },
  'voice-mode-input-device': { title: 'Input device', description: 'Choose which microphone Voice dictation should use when recording.' },
  'test-microphone': { title: 'Test microphone', description: 'Check microphone input and play back a short recording.' },
  'voice-mode-shortcut': { title: 'Shortcut', description: 'Keyboard shortcut to activate voice transcription.' },
  'voice-mode-recording-behavior': { title: 'Push to talk', description: 'Hold the shortcut to record. Release to stop and transcribe.' },
  'voice-mode-pause-media': { title: 'Pause media during voice dictation', description: 'Pause playing media while voice dictation records and resume it afterward.' },
  'voice-mode-models': { title: 'Transcription models', description: 'Choose an English-only or multilingual model for private, on-device transcription.' },
  'voice-mode-language': { title: 'Dictation language', description: 'Choose a language or use Auto to detect it. Applies to your next recording.' },
  'cloud-projects-connection': { title: 'Connection', description: "Authorize access to your repositories so work can continue while you're away." },
  'cloud-projects-autonomy': { title: 'Autonomy', description: 'What projects may do by default without asking you: the code they ship and the changes they make to their own automations.' },
  'cloud-projects-inbox': { title: 'Inbox', description: "How many items appear in each project's Inbox before the rest are deferred." },
  'cloud-projects-environments': { title: 'Environments', description: 'Where automations can run, shared by all your projects.' },
  'cloud-projects-connectors': { title: 'Connectors', description: 'Connect external services once to use them across your projects.' },
  'cloud-projects-notifications': { title: 'Notifications', description: 'Show a desktop notification when a project needs you. Applies to this device only.' },
  'developers-debug-tools': { title: 'Debug tools', description: 'Developer utilities for profiling and previewing app behavior.' },
  'developers-telemetry': { title: 'Share anonymous usage telemetry', description: 'Record anonymous usage events in the local app database so recent activity can be inspected. Events are never sent to an external server.' },
  'developers-copilot-quota': { title: 'Copilot quota', description: 'Override the Copilot plan, entitlement, and upgrade eligibility to preview quota banner states.' },
  'developers-previews': { title: 'Previews and tuning', description: 'Preview app surfaces and tune developer-only overrides.' },
  channel: { title: 'Update channel', description: 'Choose stable releases or opt into prerelease builds.' },
  'close-to-tray': { title: 'Keep running when window is closed', description: 'When you close the window, keep GitHub Copilot running in the system tray instead of quitting. Sessions keep running in the background.' },
  mode: { title: 'Terminal appearance', description: 'Choose terminal appearance: System, Light, or Dark.' },
  font: { title: 'Terminal font', description: 'Set the font used for embedded terminals.' },
  'interaction-hints': { title: 'Interaction hints', description: 'Announce keys to press for atypical interactions.' },
  reasoning: { title: 'Reasoning' },
  'tool-calls': { title: 'Tool calls' },
  'code-search': { title: 'Code search' },
  'reading-files': { title: 'Reading files' },
  'creating-files': { title: 'Creating files' },
  'editing-files': { title: 'Editing files' },
  'cli-commands': { title: 'Running CLI commands' },
  'cli-exit': { title: 'CLI commands finish running' },
  'model-change': { title: 'Changing models and agents' },
  compaction: { title: 'Compacting the conversation' },
  'screen-reader-transcript-mode': { title: 'Stabilize transcript for screen readers', description: 'Turn this on if your screen reader jumps to new content while a response streams. It keeps earlier messages stable and can use more memory in long conversations.' },
  common: { title: 'Common Agent Merge instructions' },
  reviews: { title: 'Review feedback instructions' },
  ci: { title: 'CI failure instructions' },
  conflicts: { title: 'Conflict resolution instructions' },
  'managed-settings-account': { title: 'Account', description: 'Settings from your organization and this device. Read-only here.' },
  'managed-policies-permissions': { title: 'Permissions', description: 'When sessions must ask before they run commands, use files or access the network.' },
  'managed-policies-models': { title: 'Models', description: 'The model and effort that new conversations start with.' },
  'managed-policies-features': { title: 'Features', description: 'Settings for features that your organizations manage.' },
  'managed-policies-plugins': { title: 'Plugins', description: 'Plugins and marketplaces that you can use.' },
  'managed-policies-mcp': { title: 'MCP servers', description: 'MCP servers that sessions can start.' },
  'managed-policies-sandbox': { title: 'Sandbox', description: 'Restrictions for commands that run in the sandbox.' },
  'managed-policies-telemetry': { title: 'Usage data', description: 'Usage data that the app sends to your organization.' },
  'managed-policies-other': { title: 'Other settings', description: "Settings that your organizations manage but this version of the app can't describe." },
  'experimental-stream-deck-pairing': { title: 'Stream Deck', description: 'Pair the Stream Deck plugin to control Copilot.' },
  'agency-settings': { title: 'Agency settings' },
  'voice-mode-unsupported': { title: 'Voice dictation' },
  'microphone-permissions': { title: 'Microphone permissions', description: 'Allow desktop apps to access your microphone in Settings. ' },
  'environments-list': { title: 'Environments', description: 'Connect and manage environments where Copilot can run agent sessions.' },
  'environments-add': { title: 'Add Agent Host Protocol host', description: 'Connect to an existing Agent Host Protocol WebSocket endpoint.' },
  'environments-ssh': { title: 'Add SSH host', description: 'Connect a Linux, macOS, or Windows machine through your OpenSSH configuration.' },
  'exp-flags-inspector': { title: 'ExP flags', description: 'Inspect App ExP assignments and temporarily override their boolean input.' },
  'react-scan': { title: 'React Scan' },
  'instance-banner': { title: 'Instance banner' },
  'session-warmup-status': { title: 'Session warmup status' },
  'leva-panel': { title: 'Leva panel' },
  'mona-panel': { title: 'Mona panel' },
  'system-prompt': { title: 'System prompt' },
  'early-access-banner': { title: 'Early access banner' },
  'feature-highlights': { title: 'Feature highlights' },
  'voice-control-intro': { title: 'Voice control intro card' },
  'azure-devops-extension': { title: 'Azure DevOps integration', description: 'Inspect the app-owned descriptor and activate live provider metadata.' },
  'disk-space-banner': { title: 'Disk space banner' },
  'terminal-renderer-status': { title: 'Terminal renderer status', description: 'Show whether each terminal is using WebGL or the DOM renderer.' },
  'browser-screenshot-diagnostics': { title: 'Browser screenshot diagnostics' },
  'discovery-banners': { title: 'Discovery banners' },
  'quota-entitlement': { title: 'Quota entitlement' },
  'quota-usage-level': { title: 'Quota usage level' },
  'can-upgrade-plan': { title: 'Can upgrade plan' },
  'premium-has-quota': { title: 'Premium has_quota' },
  'access-type-sku': { title: 'Access type SKU' },
  'additional-budget-cap': { title: 'Additional budget cap (AIC)' },
  'alert-reference': { title: 'Alert reference' },
  'line-range-tip': { title: 'Line range tip' },
  'diff-row-cache-budget': { title: 'Diff row cache budget' },
  'loading-screen': { title: 'Loading screen' },
  'onboarding-preview': { title: 'Onboarding preview' },
  'auto-delete-toast': { title: 'Auto-delete toast' },
  'needs-you': { title: 'Needs you' },
};
