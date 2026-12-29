import { between, createSeededRandom, daysAgo, titleCaseSlug } from './helpers';
import type {
  MockConnector,
  MockConnectorStatus,
  MockExtension,
  MockExtensionsCatalog,
  MockMcpServer,
  MockSkill,
} from './types';

interface ConnectorSeed {
  slug: string;
  name: string;
  publisher: string;
  category: string;
  description: string;
  status: MockConnectorStatus;
  scopes: string[];
  icon: string;
}

const CONNECTOR_SEEDS: ConnectorSeed[] = [
  { slug: 'atlassian', name: 'Atlassian', publisher: 'Atlassian', category: 'Project management', description: '把 Jira 事务与 Confluence 页面带入会话和 Space 小组件。', status: 'authorization_required', scopes: ['read:jira-work', 'read:confluence-content'], icon: '/connector-icons/atlassian.svg' },
  { slug: 'google-docs', name: 'Google Docs', publisher: 'Google', category: 'Documents', description: '在 Copilot 中读取与总结 Google 文档内容。', status: 'connected', scopes: ['documents.readonly'], icon: '/connector-icons/google-docs.svg' },
  { slug: 'google-drive', name: 'Google Drive', publisher: 'Google', category: 'Documents', description: '搜索 Drive 中的文件并将其作为会话上下文引用。', status: 'connected', scopes: ['drive.readonly', 'drive.file'], icon: '/connector-icons/google-drive.svg' },
  { slug: 'google-sheets', name: 'Google Sheets', publisher: 'Google', category: 'Documents', description: '读取电子表格范围并把数据整理成图表或摘要。', status: 'disconnected', scopes: ['spreadsheets.readonly'], icon: '/connector-icons/google-sheets.svg' },
  { slug: 'google-slides', name: 'Google Slides', publisher: 'Google', category: 'Documents', description: '提取演示文稿大纲并生成幻灯片要点。', status: 'disconnected', scopes: ['presentations.readonly'], icon: '/connector-icons/google-slides.svg' },
  { slug: 'linear', name: 'Linear', publisher: 'Linear', category: 'Project management', description: '查看与创建 Linear 事务，同步迭代进度。', status: 'connected', scopes: ['read', 'write'], icon: '/connector-icons/linear.svg' },
  { slug: 'onedrive', name: 'OneDrive', publisher: 'Microsoft', category: 'Documents', description: '关联 OneDrive 文件并在会话中引用。', status: 'disconnected', scopes: ['files.read'], icon: '/connector-icons/onedrive.svg' },
  { slug: 'vercel', name: 'Vercel', publisher: 'Vercel', category: 'Developer tools', description: '跟踪 Vercel 部署状态、分支与项目健康度。', status: 'connected', scopes: ['deployments:read', 'projects:read'], icon: '/connector-icons/vercel.svg' },
  { slug: 'airtable', name: 'Airtable', publisher: 'Airtable', category: 'Data', description: '查询 Airtable 基表中的记录并展示为列表。', status: 'disconnected', scopes: ['data.records:read'], icon: '/universe-connectors/airtable.svg' },
  { slug: 'amplitude', name: 'Amplitude', publisher: 'Amplitude', category: 'Analytics', description: '查看产品事件趋势与同期群指标。', status: 'disconnected', scopes: ['analytics.read'], icon: '/universe-connectors/amplitude.svg' },
  { slug: 'apify', name: 'Apify', publisher: 'Apify', category: 'Automation', description: '触发 Actor 并读取抓取结果数据集。', status: 'disconnected', scopes: ['actors:run', 'datasets:read'], icon: '/universe-connectors/apify.svg' },
  { slug: 'azure-data-explorer', name: 'Azure Data Explorer', publisher: 'Microsoft', category: 'Data', description: '运行只读 KQL 查询并展示最多 50 行结果。', status: 'disconnected', scopes: ['kusto.read'], icon: '/universe-connectors/azure-data-explorer.svg' },
  { slug: 'bitly', name: 'Bitly', publisher: 'Bitly', category: 'Marketing', description: '创建短链接并查看点击统计。', status: 'disconnected', scopes: ['links:read', 'links:write'], icon: '/universe-connectors/bitly.svg' },
  { slug: 'canva', name: 'Canva', publisher: 'Canva', category: 'Design', description: '从 Canva 设计稿生成营销文案与预览摘要。', status: 'disconnected', scopes: ['design:read'], icon: '/universe-connectors/canva.png' },
  { slug: 'cloudflare', name: 'Cloudflare', publisher: 'Cloudflare', category: 'Developer tools', description: '跟踪 Pages 与 Workers 部署、回滚与密钥变更。', status: 'connected', scopes: ['workers:read', 'pages:read'], icon: '/universe-connectors/cloudflare.svg' },
  { slug: 'composio', name: 'Composio', publisher: 'Composio', category: 'Automation', description: '通过统一工具网关调用已授权的第三方应用。', status: 'disconnected', scopes: ['tools:execute'], icon: '/universe-connectors/composio.svg' },
  { slug: 'grafana', name: 'Grafana', publisher: 'Grafana Labs', category: 'Observability', description: '查询仪表盘面板与告警规则状态。', status: 'disconnected', scopes: ['dashboards:read'], icon: '/universe-connectors/grafana.svg' },
  { slug: 'launchdarkly', name: 'LaunchDarkly', publisher: 'LaunchDarkly', category: 'Developer tools', description: '查看并切换 Feature Flag 的发布比例。', status: 'disconnected', scopes: ['flags:read', 'flags:write'], icon: '/universe-connectors/launchdarkly.svg' },
  { slug: 'lucid', name: 'Lucidchart', publisher: 'Lucid', category: 'Design', description: '导入架构图并提取节点关系。', status: 'disconnected', scopes: ['documents:read'], icon: '/universe-connectors/lucid.svg' },
  { slug: 'miro', name: 'Miro', publisher: 'Miro', category: 'Design', description: '读取白板便签与线框图，生成行动计划。', status: 'disconnected', scopes: ['boards:read'], icon: '/universe-connectors/miro.svg' },
  { slug: 'neon', name: 'Neon', publisher: 'Neon', category: 'Developer tools', description: '查看 Postgres 分支、计算端点与连接信息。', status: 'disconnected', scopes: ['projects:read'], icon: '/universe-connectors/neon.svg' },
  { slug: 'netlify', name: 'Netlify', publisher: 'Netlify', category: 'Developer tools', description: '跟踪站点部署与预览链接。', status: 'disconnected', scopes: ['sites:read'], icon: '/universe-connectors/netlify.svg' },
  { slug: 'notion', name: 'Notion', publisher: 'Notion', category: 'Documents', description: '搜索 Notion 页面与数据库并生成摘要。', status: 'pending', scopes: ['read_content', 'search'], icon: '/universe-connectors/notion.svg' },
  { slug: 'postman', name: 'Postman', publisher: 'Postman', category: 'Developer tools', description: '读取集合与环境变量，生成接口调用示例。', status: 'disconnected', scopes: ['collections:read'], icon: '/universe-connectors/postman.png' },
  { slug: 'sentry', name: 'Sentry', publisher: 'Sentry', category: 'Observability', description: '跟踪错误量、受影响用户与未解决 Issue。', status: 'disconnected', scopes: ['org:read', 'project:read'], icon: '/universe-connectors/sentry.png' },
  { slug: 'slack', name: 'Slack', publisher: 'Slack', category: 'Communication', description: '查看频道更新、未读消息并发送摘要。', status: 'connected', scopes: ['channels:history', 'chat:write'], icon: '/universe-connectors/slack.svg' },
];

const MCP_SEEDS: Array<[slug: string, name: string, publisher: string, description: string, iconExt: 'png' | 'svg']> = [
  ['apify', 'Apify', 'Apify', 'Run Actors and fetch dataset items.', 'png'],
  ['azure-devops', 'Azure DevOps', 'Microsoft', 'Work with repositories, pipelines, and boards.', 'png'],
  ['azure', 'Azure', 'Microsoft', 'Manage Azure resources and run read-only queries.', 'png'],
  ['bright-data', 'Bright Data', 'Bright Data', 'Collect structured web data through managed proxies.', 'png'],
  ['chroma', 'Chroma', 'Chroma', 'Query vector collections and manage embeddings.', 'png'],
  ['chrome-devtools', 'Chrome DevTools', 'Google', 'Inspect pages, network requests, and console logs.', 'png'],
  ['context7', 'Context7', 'Upstash', 'Fetch up-to-date library documentation on demand.', 'png'],
  ['datadog', 'Datadog', 'Datadog', 'Query monitors, logs, metrics, and incidents.', 'png'],
  ['dbhub', 'DBHub', 'Bytebase', 'Run SQL against supported relational databases.', 'png'],
  ['desktop-commander', 'Desktop Commander', 'Community', 'Control local files and terminals on the desktop.', 'png'],
  ['elasticsearch', 'Elasticsearch', 'Elastic', 'Search indices and inspect cluster health.', 'png'],
  ['fabric', 'Microsoft Fabric', 'Microsoft', 'Explore lakehouses, warehouses, and semantic models.', 'png'],
  ['figma', 'Figma', 'Figma', 'Read design files, frames, and component metadata.', 'png'],
  ['firecrawl', 'Firecrawl', 'Mendable', 'Crawl and scrape websites into clean markdown.', 'png'],
  ['foundry', 'AI Foundry', 'Microsoft', 'Connect to models and agents hosted in Azure AI Foundry.', 'svg'],
  ['github', 'GitHub', 'GitHub', 'Manage repositories, issues, pull requests, and Actions.', 'png'],
  ['markitdown', 'MarkItDown', 'Microsoft', 'Convert documents to markdown for analysis.', 'png'],
  ['microsoft-learn', 'Microsoft Learn', 'Microsoft', 'Search official Microsoft documentation and training.', 'png'],
  ['mongodb', 'MongoDB', 'MongoDB', 'Query collections and inspect schema samples.', 'png'],
  ['neon', 'Neon', 'Neon', 'Manage projects, branches, and query Neon Postgres.', 'png'],
  ['netdata', 'Netdata', 'Netdata', 'Inspect real-time infrastructure metrics and alerts.', 'png'],
  ['nextjs-devtools', 'Next.js DevTools', 'Vercel', 'Inspect routes, build output, and runtime diagnostics.', 'png'],
  ['notion', 'Notion', 'Notion', 'Search pages and databases in your Notion workspace.', 'png'],
  ['nuget', 'NuGet', 'Microsoft', 'Look up packages, versions, and vulnerability data.', 'png'],
  ['nuxt', 'Nuxt', 'NuxtLabs', 'Inspect Nuxt modules, routes, and build hints.', 'png'],
  ['paper', 'Paper', 'Community', 'Read and annotate local PDF documents.', 'png'],
  ['playwright', 'Playwright', 'Microsoft', 'Drive a browser for end-to-end checks and screenshots.', 'png'],
  ['power-bi', 'Power BI', 'Microsoft', 'Query datasets and inspect report metadata.', 'svg'],
  ['sentry', 'Sentry', 'Sentry', 'Query issues, events, and release health.', 'png'],
  ['serena', 'Serena', 'Community', 'Semantic code retrieval and editing over LSP.', 'png'],
  ['sketch', 'Sketch', 'Sketch', 'Inspect design documents and symbols.', 'png'],
  ['slack', 'Slack', 'Slack', 'Read channels and post messages to Slack.', 'png'],
  ['stripe', 'Stripe', 'Stripe', 'Inspect customers, payments, and subscriptions.', 'png'],
  ['supabase', 'Supabase', 'Supabase', 'Manage projects, tables, and edge functions.', 'png'],
  ['tavily', 'Tavily', 'Tavily', 'Search the web with an LLM-ready search API.', 'png'],
  ['terraform', 'Terraform', 'HashiCorp', 'Inspect providers, state, and registry modules.', 'png'],
  ['unity', 'Unity', 'Unity', 'Query scenes, assets, and editor diagnostics.', 'png'],
];

const ENABLED_MCP_SLUGS = new Set(['github', 'context7', 'playwright', 'sentry', 'notion']);
const HTTP_MCP_SLUGS = new Set(['github', 'notion', 'figma', 'supabase', 'sentry', 'stripe']);

function buildMcpServers(): MockMcpServer[] {
  return MCP_SEEDS.map(([slug, name, publisher, description, iconExt]) => {
    const random = createSeededRandom(`mcp:${slug}`);
    const isHttp = HTTP_MCP_SLUGS.has(slug);
    const toolCount = between(random, 4, 24);
    const server: MockMcpServer = {
      id: `mcp-${slug}`,
      slug,
      name,
      description,
      publisher,
      transport: isHttp ? 'http' : 'stdio',
      icon: `/mcp-icons/${slug}.${iconExt}`,
      enabled: ENABLED_MCP_SLUGS.has(slug),
      toolCount,
    };
    if (isHttp) {
      server.url = `https://mcp.${slug.replace(/-/g, '')}.example.com/mcp`;
    } else {
      server.command = 'npx';
      server.args = ['-y', `@modelcontextprotocol/server-${slug}`];
    }
    return server;
  });
}

function buildConnectors(): MockConnector[] {
  return CONNECTOR_SEEDS.map((seed) => {
    const connector: MockConnector = {
      id: `conn-${seed.slug}`,
      slug: seed.slug,
      name: seed.name,
      description: seed.description,
      publisher: seed.publisher,
      category: seed.category,
      icon: seed.icon,
      status: seed.status,
      scopes: seed.scopes,
      enabled: seed.status === 'connected',
    };
    if (seed.status === 'connected') {
      connector.account = 'octocat@github.com';
      connector.connectedAt = daysAgo(30 + (seed.slug.length % 20), 2);
    }
    return connector;
  });
}

function buildSkills(): MockSkill[] {
  return [
    {
      id: 'skill-code-review',
      slug: 'code-review',
      name: 'Code Review',
      description: '按严重程度审查当前改动，指出缺陷、安全问题与可简化之处。',
      publisher: 'GitHub',
      scope: 'builtin',
      version: '1.2.0',
      slashCommand: '/review',
      argumentHint: '[low|medium|high]',
      enabled: true,
    },
    {
      id: 'skill-test-generator',
      slug: 'test-generator',
      name: 'Test Generator',
      description: '为选定模块生成针对性的单元测试并运行。',
      publisher: 'GitHub',
      scope: 'builtin',
      version: '1.0.3',
      slashCommand: '/tests',
      argumentHint: '[file-or-module]',
      enabled: true,
    },
    {
      id: 'skill-pr-description',
      slug: 'pr-description',
      name: 'PR Description',
      description: '根据分支差异起草 Pull Request 标题与说明。',
      publisher: 'GitHub',
      scope: 'builtin',
      version: '1.1.0',
      slashCommand: '/describe-pr',
      argumentHint: '',
      enabled: true,
    },
    {
      id: 'skill-security-review',
      slug: 'security-review',
      name: 'Security Review',
      description: '检查改动中的注入、XSS、越权与敏感信息泄露风险。',
      publisher: 'GitHub',
      scope: 'builtin',
      version: '0.9.4',
      slashCommand: '/security-review',
      argumentHint: '[path]',
      enabled: true,
    },
    {
      id: 'skill-changelog-writer',
      slug: 'changelog-writer',
      name: 'Changelog Writer',
      description: '从提交记录整理用户可读的 CHANGELOG 条目。',
      publisher: 'octocat',
      scope: 'user',
      version: '1.0.0',
      slashCommand: '/changelog',
      argumentHint: '[from-tag]',
      enabled: true,
    },
    {
      id: 'skill-1t-code-conventions',
      slug: '1t-code-conventions',
      name: '1t-code Conventions',
      description: '遵循仓库 AGENTS.md 的约定：领域命名、无垃圾注释、子模块 README。',
      publisher: '1Titan',
      scope: 'project',
      version: '2.1.0',
      slashCommand: '/conventions',
      argumentHint: '',
      enabled: true,
    },
    {
      id: 'skill-mock-seed',
      slug: 'mock-seed',
      name: 'Mock Seed',
      description: '按领域工厂生成确定性种子数据，并检查外键引用一致性。',
      publisher: '1Titan',
      scope: 'project',
      version: '1.0.0',
      slashCommand: '/seed',
      argumentHint: '[factory-name]',
      enabled: true,
    },
    {
      id: 'skill-excel-analyst',
      slug: 'excel-analyst',
      name: 'Excel Analyst',
      description: '分析工作簿公式与数据透视表，给出图表建议。',
      publisher: 'GitHub',
      scope: 'plugin',
      version: '1.3.2',
      slashCommand: '/excel',
      argumentHint: '[sheet-name]',
      enabled: false,
    },
  ];
}

function buildExtensions(): MockExtension[] {
  const drafts: Array<[string, string, string, string, 'extension' | 'plugin', boolean, boolean, string]> = [
    ['excel-agent', 'Excel Agent', 'GitHub', '在 Copilot 中创建、分析与导出 Excel 工作簿画布。', 'extension', true, true, '/canvas-icons/excel.svg'],
    ['word-agent', 'Word Agent', 'GitHub', '起草与润色 Word 文档，支持分节与批注。', 'extension', true, true, '/canvas-icons/word.svg'],
    ['powerpoint-agent', 'PowerPoint Agent', 'GitHub', '从大纲生成演示文稿并调整版式。', 'extension', true, true, '/canvas-icons/powerpoint.svg'],
    ['azure-sre-agent', 'Azure SRE Agent', 'Microsoft', '接入 Azure 资源健康信号，辅助故障排查。', 'plugin', false, false, '/featured-assets/azure-sre-agent-icon.png'],
    ['playwright', 'Playwright Browser Tools', 'Microsoft', '为会话提供页面导航、截图与元素检查工具。', 'plugin', true, true, '/featured-assets/playwright-icon.png'],
    ['web-design-guidelines', 'Web Design Guidelines', 'GitHub', '审查界面可访问性与视觉规范。', 'plugin', true, false, '/featured-assets/web-design-guidelines-icon.png'],
    ['security-pack', 'Security Pack', 'GitHub', '代码扫描、密钥检测与依赖建议的可视化面板。', 'plugin', false, false, '/featured-assets/security-icon.png'],
    ['grill-me', 'Grill Me', 'Community', '用追问帮助你澄清需求后再动手实现。', 'plugin', false, false, '/featured-assets/grill-me-icon.png'],
  ];
  return drafts.map(([slug, name, publisher, description, kind, installed, enabled, icon], index) => ({
    id: `ext-${slug}`,
    slug,
    name,
    description,
    publisher,
    kind,
    icon,
    installed,
    enabled,
    version: `0.${(index % 5) + 2}.${(index * 7) % 10}`,
    category: kind === 'plugin' ? 'Workflow' : 'Documents',
    tags: [kind === 'plugin' ? 'plugin' : 'office', ...name.toLowerCase().split(' ')],
    marketplaceSource: 'github',
  }));
}

export function createExtensionCatalogMock(): MockExtension[] {
  return buildExtensions();
}

export function createMcpServersMock(): MockMcpServer[] {
  return buildMcpServers();
}

export function createSkillsMock(): MockSkill[] {
  return buildSkills();
}

export function createConnectorsMock(): MockConnector[] {
  return buildConnectors();
}

export function createExtensionsCatalogMock(): MockExtensionsCatalog {
  return {
    extensions: createExtensionCatalogMock(),
    mcpServers: createMcpServersMock(),
    skills: createSkillsMock(),
    connectors: createConnectorsMock(),
  };
}

export function connectorDisplayName(slug: string): string {
  const seed = CONNECTOR_SEEDS.find((item) => item.slug === slug);
  return seed?.name ?? titleCaseSlug(slug);
}
