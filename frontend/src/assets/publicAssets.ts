// Static public asset paths copied verbatim from github-exe-extracted/ into frontend/public/.
// Paths keep the original URLs so the original CSS and bundle strings resolve unchanged.

export const FONT_SANS =
  '-apple-system, BlinkMacSystemFont, "Segoe UI", "Noto Sans", Helvetica, Arial, sans-serif, "Apple Color Emoji", "Segoe UI Emoji"';
export const FONT_SANS_DISPLAY =
  '"Mona Sans", -apple-system, BlinkMacSystemFont, "Segoe UI", "Noto Sans", Helvetica, Arial, sans-serif, "Apple Color Emoji", "Segoe UI Emoji"';
export const FONT_MONO =
  '"Monaspace Neon", ui-monospace, SFMono-Regular, "SF Mono", Menlo, Consolas, "Liberation Mono", monospace';

export const APP_ICON_IDS = [
  'alacritty',
  'android-studio',
  'clion',
  'cursor',
  'foot',
  'ghostty',
  'gnome-terminal',
  'goland',
  'hyper',
  'intellij-ce',
  'intellij',
  'iterm',
  'kitty',
  'konsole',
  'powershell-core',
  'powershell',
  'pycharm-ce',
  'pycharm',
  'rider',
  'rubymine',
  'sublime-text',
  'tabby',
  'terminal',
  'terminator',
  'tilix',
  'vscode-insiders',
  'vscode',
  'warp',
  'webstorm',
  'wezterm',
  'windows-terminal',
  'xcode',
  'xfce-terminal',
  'zed',
] as const;

export type AppIconId = (typeof APP_ICON_IDS)[number];

const APP_ICON_SVG_IDS: ReadonlySet<string> = new Set(['vscode', 'vscode-insiders']);

export function appIconUrl(id: string): string {
  const normalized = id.toLowerCase().replace(/\s+/g, '-');
  const ext = APP_ICON_SVG_IDS.has(normalized) ? 'svg' : 'png';
  return `/app-icons/${normalized}.${ext}`;
}

export const CANVAS_ICON_NAMES = [
  'browser',
  'editor',
  'excel',
  'gists',
  'powerpoint',
  'terminal',
  'word',
] as const;

export type CanvasIconName = (typeof CANVAS_ICON_NAMES)[number];

export function canvasIconUrl(name: string): string {
  const ext = name === 'browser' || name === 'editor' || name === 'gists' || name === 'terminal' ? 'png' : 'svg';
  return `/canvas-icons/${name}.${ext}`;
}

export const CONNECTOR_ICON_NAMES = [
  'atlassian',
  'google-docs',
  'google-drive',
  'google-sheets',
  'google-slides',
  'linear',
  'onedrive',
  'vercel',
] as const;

export type ConnectorIconName = (typeof CONNECTOR_ICON_NAMES)[number];

export function connectorIconUrl(name: string): string {
  return `/connector-icons/${name}.svg`;
}

export const MCP_ICON_NAMES = [
  'apify',
  'azure-devops',
  'azure',
  'bright-data',
  'chroma',
  'chrome-devtools',
  'context7',
  'datadog',
  'dbhub',
  'desktop-commander',
  'elasticsearch',
  'fabric',
  'figma',
  'firecrawl',
  'foundry',
  'github',
  'markitdown',
  'microsoft-learn',
  'mongodb',
  'neon',
  'netdata',
  'nextjs-devtools',
  'notion',
  'nuget',
  'nuxt',
  'paper',
  'playwright',
  'power-bi',
  'sentry',
  'serena',
  'sketch',
  'slack',
  'stripe',
  'supabase',
  'tavily',
  'terraform',
  'unity',
] as const;

const MCP_ICON_SVG_NAMES: ReadonlySet<string> = new Set(['foundry', 'power-bi']);

export function mcpIconUrl(name: string): string {
  const ext = MCP_ICON_SVG_NAMES.has(name) ? 'svg' : 'png';
  return `/mcp-icons/${name}.${ext}`;
}

export const MODEL_PROVIDERS = [
  'anthropic',
  'azure',
  'deepseek',
  'foundry-local',
  'github',
  'google',
  'microsoft',
  'microsoft-foundry',
  'moonshot',
  'ollama',
  'openai',
  'windows',
  'xai',
] as const;

export type ModelProviderId = (typeof MODEL_PROVIDERS)[number];
export type ColorTone = 'light' | 'dark';

export function modelIconUrl(provider: string, tone: ColorTone): string | null {
  const normalized = provider.toLowerCase().replace(/\s+/g, '-');
  return (MODEL_PROVIDERS as readonly string[]).includes(normalized) ? `/model-icons/${normalized}-${tone}.svg` : null;
}

export const UNIVERSE_CONNECTOR_ICONS = [
  'airtable',
  'amplitude',
  'apify',
  'atlassian',
  'azure-data-explorer',
  'bitly',
  'canva',
  'cloudflare',
  'composio',
  'grafana',
  'launchdarkly',
  'linear',
  'lucid',
  'miro',
  'neon',
  'netlify',
  'notion',
  'postman',
  'sentry',
  'slack',
] as const;

const UNIVERSE_CONNECTOR_PNG: ReadonlySet<string> = new Set(['canva', 'postman', 'sentry']);

export function universeConnectorIconUrl(name: string): string {
  const ext = UNIVERSE_CONNECTOR_PNG.has(name) ? 'png' : 'svg';
  return `/universe-connectors/${name}.${ext}`;
}

export const UNIVERSE_IMAGES = [
  'green',
  'orange',
  'pink',
  'purple',
  'violet',
  'mona',
  'image-generation-reference',
  'image-generation-result',
] as const;

export function universeImageUrl(name: string): string {
  return `/images/universe/${name}.png`;
}

export const FEATURED_ASSETS = [
  'azure-devops-icon.svg',
  'azure-icon.svg',
  'azure-sre-agent-featured-card.png',
  'azure-sre-agent-icon.png',
  'azureskills-featured-card.png',
  'figma-featured-card.png',
  'foundry-featured-card.svg',
  'grill-me-icon.png',
  'grillme-featured-card.png',
  'impeccable-featured-card.png',
  'jira-icon.svg',
  'playwright-featured-card.png',
  'playwright-icon.png',
  'security-featured-card.png',
  'security-icon.png',
  'web-design-guidelines-icon.png',
  'workiq-featured-card.png',
] as const;

export function featuredAssetUrl(file: string): string {
  return `/featured-assets/${file}`;
}

export const TRAY_ICONS: Record<ColorTone, string> = {
  light: '/icons/tray-icon-light.png',
  dark: '/icons/tray-icon.png',
};

export const FIRST_PAINT_THEME = {
  storageKey: 'copilot.first-paint-theme.v2',
  backgroundProperty: '--first-paint-background',
  scriptUrl: '/first-paint-theme.js',
  styleUrl: '/first-paint-theme.css',
} as const;

export const FAVICON_URL = '/favicon.png';
