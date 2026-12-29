export const BRAND = {
  productName: 'GitHub Copilot',
  shortName: 'Copilot',
  vendor: 'GitHub',
  desktopTitle: 'GitHub Copilot',
  colorAccent: '#2f81f7',
  colorSuccess: '#1a7f37',
  colorAttention: '#9a6700',
  colorDanger: '#cf222e',
} as const;

export const FONT_STACKS = {
  sans: "-apple-system, BlinkMacSystemFont, 'Segoe UI', 'Noto Sans', Helvetica, Arial, sans-serif",
  display: "'Mona Sans', -apple-system, BlinkMacSystemFont, 'Segoe UI', 'Noto Sans', Helvetica, Arial, sans-serif",
  mono: "'Monaspace Neon', 'Cascadia Code', 'Fira Code', ui-monospace, SFMono-Regular, Menlo, Consolas, monospace",
} as const;

export type FontStackName = keyof typeof FONT_STACKS;

export interface BrandFontFace {
  family: string;
  weight: number;
  style: 'normal' | 'italic';
  sourceFiles: readonly string[];
  format: 'woff2' | 'woff';
  usage: 'display' | 'monospace';
}

export const BRAND_FONT_FACES: readonly BrandFontFace[] = [
  {
    family: 'Mona Sans',
    weight: 500,
    style: 'normal',
    sourceFiles: ['mona-sans-latin-500-normal-D4gjcAEH.woff2', 'mona-sans-latin-500-normal-B6hf8f-Q.woff'],
    format: 'woff2',
    usage: 'display',
  },
  {
    family: 'Monaspace Neon',
    weight: 400,
    style: 'normal',
    sourceFiles: [
      'MonaspaceNeon-Regular-BTlmhXO_.woff2',
      'monaspace-neon-latin-400-normal-BZtV1wRa.woff2',
      'monaspace-neon-latin-400-normal-DVFelWsN.woff',
    ],
    format: 'woff2',
    usage: 'monospace',
  },
  {
    family: 'Monaspace Neon',
    weight: 500,
    style: 'normal',
    sourceFiles: [
      'MonaspaceNeon-Medium-CoRMgiw1.woff2',
      'monaspace-neon-latin-500-normal-DCChELAx.woff2',
      'monaspace-neon-latin-500-normal-Mk1UqFzK.woff',
    ],
    format: 'woff2',
    usage: 'monospace',
  },
  {
    family: 'Monaspace Neon',
    weight: 600,
    style: 'normal',
    sourceFiles: [
      'MonaspaceNeon-SemiBold-oPLmOQdg.woff2',
      'monaspace-neon-latin-600-normal-BVZIHbcX.woff2',
      'monaspace-neon-latin-600-normal-De8kyBBo.woff',
    ],
    format: 'woff2',
    usage: 'monospace',
  },
  {
    family: 'Monaspace Neon',
    weight: 700,
    style: 'normal',
    sourceFiles: [
      'MonaspaceNeon-Bold-D6_aKW3c.woff2',
      'monaspace-neon-latin-700-normal-liCHvTJ-.woff2',
      'monaspace-neon-latin-700-normal-Dt0-VHyh.woff',
    ],
    format: 'woff2',
    usage: 'monospace',
  },
  {
    family: 'Monaspace Neon',
    weight: 400,
    style: 'italic',
    sourceFiles: [
      'MonaspaceNeon-Italic-C-bm2Wu4.woff2',
      'monaspace-neon-latin-400-italic-C9u9eioB.woff2',
      'monaspace-neon-latin-400-italic-uOUW6bwF.woff',
    ],
    format: 'woff2',
    usage: 'monospace',
  },
];

export const CANVAS_ICON_NAMES = ['browser', 'editor', 'excel', 'gists', 'powerpoint', 'terminal', 'word'] as const;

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

export const UNIVERSE_CONNECTOR_NAMES = [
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

export const MODEL_PROVIDER_IDS = [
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

export type ModelProviderId = (typeof MODEL_PROVIDER_IDS)[number];
export type ModelIconVariant = 'light' | 'dark';

export function modelIconName(provider: ModelProviderId, variant: ModelIconVariant): string {
  return `${provider}-${variant}`;
}

export const MODEL_PROVIDER_LABELS: Record<ModelProviderId, string> = {
  anthropic: 'Anthropic',
  azure: 'Azure',
  deepseek: 'DeepSeek',
  'foundry-local': 'Foundry Local',
  github: 'GitHub',
  google: 'Google',
  microsoft: 'Microsoft',
  'microsoft-foundry': 'Microsoft Foundry',
  moonshot: 'Moonshot',
  ollama: 'Ollama',
  openai: 'OpenAI',
  windows: 'Windows',
  xai: 'xAI',
};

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

export const APP_ICON_NAMES = [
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

export const FEATURED_ASSET_NAMES = [
  'azure-devops-icon',
  'azure-icon',
  'azure-sre-agent-featured-card',
  'azure-sre-agent-icon',
  'azureskills-featured-card',
  'figma-featured-card',
  'foundry-featured-card',
  'grill-me-icon',
  'grillme-featured-card',
  'impeccable-featured-card',
  'jira-icon',
  'playwright-featured-card',
  'playwright-icon',
  'security-featured-card',
  'security-icon',
  'web-design-guidelines-icon',
  'workiq-featured-card',
] as const;

export const UNIVERSE_IMAGE_NAMES = [
  'green',
  'orange',
  'pink',
  'purple',
  'violet',
  'mona',
  'image-generation-reference',
  'image-generation-result',
] as const;

export const TRAY_ICON_NAMES = ['tray-icon', 'tray-icon-light'] as const;

export function toDisplayLabel(assetName: string): string {
  return assetName
    .split('-')
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');
}

export function isModelProviderId(value: string): value is ModelProviderId {
  return (MODEL_PROVIDER_IDS as readonly string[]).includes(value);
}
