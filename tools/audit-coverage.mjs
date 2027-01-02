#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

function resolveExtractedDir() {
  const candidates = [
    process.env.COPILOT_EXTRACTED_DIR,
    path.join(ROOT, 'github-app-no-soure', 'files', 'github-exe-extracted'),
    path.resolve(ROOT, '..', 'github-copilot-opensoure', 'github-app-no-soure', 'files', 'github-exe-extracted'),
    path.resolve(ROOT, '..', 'github-app-no-soure', 'files', 'github-exe-extracted'),
  ].filter(Boolean);
  for (const candidate of candidates) {
    if (fs.existsSync(path.join(candidate, '_report.json'))) return candidate;
  }
  return candidates[1];
}

const EXTRACTED = resolveExtractedDir();
const ASSETS_DIR = path.join(EXTRACTED, 'assets');
const REPORT_PATH = path.join(EXTRACTED, '_report.json');
const RESEARCH_DIR = path.join(ROOT, 'docs', 'research');
const SUBSYSTEMS_DIR = path.join(ROOT, 'docs', 'subsystems');
const COVERAGE_PATH = path.join(ROOT, 'docs', 'COVERAGE.md');
const INDEX_PATH = path.join(ROOT, 'docs', 'INDEX.md');

const DOMAINS = [
  [1, 'core-shell', '核心入口与壳层'],
  [2, 'routing-navigation', '路由与导航 / 命令面板'],
  [3, 'styles-assets', 'CSS / 字体 / 媒体与 UI 基础件'],
  [4, 'ws-protocol', 'WebSocket flat 协议（前后端）'],
  [5, 'state-layer', '状态层与全局 store / 通用 hooks'],
  [6, 'settings', '设置与偏好'],
  [7, 'auth-onboarding', '登录 / 引导 / 账户'],
  [8, 'chats-sessions', '会话列表 / Grid / 会话 RPC'],
  [9, 'conversation', '会话详情 / 对话时间线'],
  [10, 'composer', 'Composer 输入框 / NewSession'],
  [11, 'workspaces', '工作区'],
  [12, 'terminal', '终端'],
  [13, 'git-diff', 'Git / Diff 视图'],
  [14, 'pull-requests', 'Pull Requests'],
  [15, 'work-items', 'Issues / My Work / Inbox'],
  [16, 'repositories', '仓库与代码浏览'],
  [17, 'viewers', '文件查看器 / 编辑器'],
  [18, 'canvas', 'Spaces 画布宿主 / 3D 场景'],
  [19, 'workflows-cloud', '工作流 / 云项目 / 软件工厂 / Takeoff'],
  [20, 'extensions-mcp', '扩展 / MCP / 技能 / 连接器'],
  [21, 'voice-dispatch', '语音与 Dispatch'],
  [22, 'notifications', '通知 / toast / 弹层 / tooltip'],
  [23, 'home-search', '首页 / 最近 / 全局搜索'],
  [24, 'diagnostics-dashboard', '年度回顾 / 产品更新 / 诊断 / Dashboard'],
  [25, 'browser-media', '浏览器预览与媒体'],
  [26, 'markdown-charts', 'Markdown 渲染与图表（Mermaid / KaTeX / Vega）'],
  [27, 'i18n', '国际化与格式化（含 locale）'],
  [28, 'flags-telemetry', '遥测 / 特性开关 / 实验'],
  [29, 'backend-core', '后端核心与 SQLite 持久化'],
  [30, 'backend-commands', '后端原版命令面'],
  [31, 'session-engine', '后端会话流式引擎（通用纯函数/工具归此）'],
  [32, 'activity-security-pulse', '活动 / 安全 / 脉冲页面'],
  [33, 'github-data', 'GitHub 数据层 / 后端 PR·Issue·仓库命令'],
  [34, 'office-gists', '办公文档画布 / Gist / Invertocat'],
  [35, 'spaces-widgets', '空间与小组件'],
  [36, 'native-desktop', '原生桌面仿真层'],
  [37, 'testing', '测试与验证基建'],
  [38, 'mock-data', 'Mock 数据与种子工厂'],
  [39, 'docs-audit', '文档与资产覆盖审计'],
  [40, 'visual-qa', '原版视觉 QA（图标 / 字体 / 主题 / 语法目录）'],
  [41, 'llm-providers', '模型提供商 / LLM'],
  [42, 'get-started', 'Get Started 独立引导页'],
  [43, 'cloud-auth', '云端浏览器认证与 kcool.work API'],
  [44, 'cloud-ui', '云端界面（项目 / 工作流 / Takeoff / Dreaming / 工厂）'],
  [45, 'auth-pages', '独立登录与引导页'],
  [46, 'ui-fixes', 'UI 交互修复（composer 弹层 / 设置滚动 / 下拉组件）'],
  [47, 'visual-qa-round2', '第二轮视觉 QA'],
  [48, 'account-menu', '账户菜单与云端账户分区'],
  [49, 'oauth-login', 'GitHub OAuth 浏览器登录（统一配置）'],
  [50, 'auth-gate', '登录门禁（RequireAuth）'],
  [51, 'folder-picker', '原生文件夹选择器'],
  [52, 'visual-qa-round3', '第三轮视觉 QA'],
  [54, 'conversation-ui', '对话区组件完整还原'],
  [55, 'visual-qa-round4', '第四轮视觉 QA'],
  [56, ['conversation-tools', 'bash-card', 'tool-card-shell'], '对话工具卡片与斜杠菜单还原（第五轮）'],
  [57, 'desktop-shell', 'Electron 桌面壳与桌面构建/启动（第五轮）'],
  [58, 'visual-qa-round5', '第五轮视觉 QA'],
  [59, 'sse', 'SSE 事件流（后端 /events + 前端 sseClient，与 WS 合并）'],
  [60, 'sidebar-workspaces', '侧栏 Sessions 按工作区分组与工作区切换'],
  [61, 'mode', '会话中切换模式（Autopilot / Interactive 等）'],
  [62, 'context', '上下文用量底栏与弹层'],
  [63, 'full-audit', '第六轮全量审计报告'],
  [64, 'visual-qa-round6', '第六轮视觉 QA'],
  [65, 'composer-controls', '第六轮 Composer 控件与指定工作区新建会话（多文件按编号归入）'],
  [66, 'login-persist', '登录持久化（cookie / Electron partition / SQLite 恢复）'],
  [67, 'account-menu', '账户菜单向上展开'],
  [68, ['remove-projects', 'thinking'], '移除 Projects 分区与思考过程显示修复'],
  [69, 'tool-results', '移除工具下方重复结果行'],
  [70, 'composer-controls', 'Composer 底栏可点击控件（工作区 / 模型 / 模式 / 上下文）与指定工作区新建会话'],
  [71, 'system-prompt', '原版系统提示词提取与接入'],
  [72, 'desktop-default', '默认桌面端启动（网页版仅 --web）'],
  [73, 'worktree-cleanup', 'worktree 清理脚本'],
  [74, ['streaming-tool-args', 'tool-stream-frontend', 'tool-stream-backend'], '流式工具参数增量（后端 + 前端）'],
  [75, 'write-diff-live', '写入/编辑文件逐行实时 diff'],
  [76, 'sse-smooth', 'SSE 逐 token 平滑输出（no-buffer / flush / rAF）'],
  [77, 'tool-groups', '工具调用分组头与折叠'],
  [78, 'tree-line', '时间线左侧连接线与工序节点'],
  [79, 'view-card', 'View 卡片（语法高亮 + 行号 + footer meta + 复制）'],
  [80, 'bash-card', 'Bash / PowerShell 卡片'],
  [81, 'tool-code-view', 'ToolCodeView 代码视图组件'],
  [82, ['tool-card-shell', 'tool-shell'], '工具卡片外壳 ToolCardShell'],
  [83, 'tool-titles', '工具卡片标题与 Thought for 行'],
  [84, ['smooth-render', 'smooth-message'], '流式消息平滑渲染'],
  [85, 'visual-qa-round8', '第八轮视觉 QA'],
  [86, ['original-tool-ui', 'original-research'], '原版工具卡片 UI 调研'],
  [87, ['tool-disclosure', 'disclosure-state'], '工具卡片折叠状态管理'],
  [88, 'line-diff', '行 diff 算法（lineDiff）'],
  [89, ['streaming-ui', 'stream-tests'], '流式 UI 与第八轮流式测试'],
  [94, ['auth-ui-redesign', 'login-redesign', 'model-providers-ui', 'settings-sidebar', 'session-status-bar'], '第九轮 A 域：登录重设计 / 模型提供商 / 设置侧栏 / 状态栏'],
  [95, 'r9b-conversation-composer', '第九轮 B 域：对话与输入栏'],
  [96, 'r9c-pr-titlebar', '第九轮 C 域：PR 页签与桌面标题栏'],
  [98, 'r10-status-effort-context', '第十轮：状态栏菜单（Model/Effort/Context）/ Tokens 缓存命中率 / 会话偏好透传 / @ 不预置 / OAuth 自定义区块'],
  [101, 'r18-edits-context-tokens', '第十八轮：供应商自定义请求头 / 工作区右键删除与菜单图标 / 会话菜单图标 / 上下文弹层间距 / Pulse 旁 token 箭头 / 消息细节 / 编辑消息回退代码 / 删除状态栏 Retry'],
  [102, 'swarm-orchestration', '子代理自动调用与通话（无编排模式）'],
  [103, 'swarm-tools-mcp', '子代理工具与 MCP 风格调用协议'],
  [104, 'swarm-redesign', '子代理入口与输出顺序设计（去编排模式/流程图）'],
].map(([id, slug, title]) => ({
  id,
  code: String(id).padStart(2, '0'),
  slugs: Array.isArray(slug) ? slug : [slug],
  title,
  member: `redo-${String(id).padStart(2, '0')}`,
}));

const STATIC_HASH_PATTERN = /^\/assets\/([A-Z0-9]{8})-[A-Za-z0-9_-]{8}\.js$/;
const CHUNK_HASH_SUFFIX = /-([A-Za-z0-9_-]{8})\.js$/;

function baseNameFromKey(key) {
  const file = key.slice(key.lastIndexOf('/') + 1);
  if (!file.endsWith('.js')) return file;
  return file.replace(CHUNK_HASH_SUFFIX, '').replace(/\.js$/, '');
}

function buildImportGraph() {
  const graph = new Map();
  if (!fs.existsSync(ASSETS_DIR)) return graph;
  const refPattern = /["'`]\.\/([A-Za-z0-9_.-]+\.js)["'`]/g;
  for (const file of fs.readdirSync(ASSETS_DIR)) {
    if (!file.endsWith('.js')) continue;
    const source = fs.readFileSync(path.join(ASSETS_DIR, file), 'utf8');
    const refs = new Set();
    let match;
    refPattern.lastIndex = 0;
    while ((match = refPattern.exec(source))) refs.add(match[1]);
    if (refs.size) graph.set(file, [...refs]);
  }
  return graph;
}

function buildImporterMap(graph) {
  const importers = new Map();
  for (const [file, refs] of graph) {
    for (const ref of refs) {
      if (!importers.has(ref)) importers.set(ref, new Set());
      importers.get(ref).add(file);
    }
  }
  return importers;
}

const contentCache = new Map();

function readAsset(file) {
  if (!contentCache.has(file)) {
    contentCache.set(file, fs.readFileSync(path.join(ASSETS_DIR, file), 'utf8'));
  }
  return contentCache.get(file);
}

function detectSpecialContent(key) {
  const file = key.slice(key.lastIndexOf('/') + 1);
  const source = readAsset(file);
  if (/"tokenColors"/.test(source)) return 'theme';
  if (/"scopeName"|"patterns"\s*:\s*\[/.test(source) && /JSON\.parse/.test(source)) return 'syntax';
  if (/token:\s*function|startState:\s*function|tokenBase\b|languageData:\{commentTokens|addition:`inserted`|import\{[^}]*\}from"\.\/simple-mode-|^function e\(e\)\{return RegExp\(/.test(source)) return 'syntax';
  if (/var e=\[`\d/.test(source) || /=\[`0004,/.test(source)) return 'locale';
  if (/data:font\/(woff2?|ttf)/.test(source)) return 'font';
  return null;
}

function collectSyntaxNames(keys) {
  const names = new Set();
  for (const key of keys) {
    if (!key.startsWith('/assets/') || !key.endsWith('.js')) continue;
    if (STATIC_HASH_PATTERN.test(key)) continue;
    const kind = detectSpecialContent(key);
    if (kind === 'syntax' || kind === 'theme') names.add(baseNameFromKey(key));
  }
  return names;
}

const ICON_DIRS = new Set(['app-icons', 'canvas-icons', 'connector-icons', 'icons', 'mcp-icons', 'model-icons', 'universe-connectors']);
const MEDIA_DIRS = new Set(['images', 'featured-assets']);
const STATIC_ICON_FILES = /^\/(favicon\.png|vite\.svg)$/;
const METADATA_FILES = new Set(['/.build-fingerprint', '/license-notices.json']);
const FONT_EXT = /\.(woff2?|ttf|otf|eot)$/i;

const WORKER_DOMAINS = [
  [/mermaid|markdown/i, 26],
  [/checksPrStorage|reviewTimeline/i, 14],
  [/diffSearch/i, 13],
  [/fileMentionSearch/i, 17],
  [/syntax/i, 40],
  [/widgetSearch/i, 35],
  [/loader/i, 5],
];

const VENDOR_DOMAINS = [
  [/^dist-js/, 36],
  [/^dist/, 17],
  [/terminal/i, 12],
  [/^vendor-mermaid$|^vendor-markdown$|^vendor-elk$|^vendor-d3-scale$|^vendor-dompurify$|^katex$|^rehype-katex$|^remark-strip-html-comments$/, 26],
  [/^vendor-3d$/, 18],
];

const RULES = [
  [10, /^(attachment-staging|autogrow-height|assisteddefault)$/],
  [17, /^(codefileeditor|codefileeditorimpl|markdownfileeditor|fileviewbanner|vieweroutputpane|directorypickertree|truncatedpath|file-label|filementionssearch|findinworkspace|find-in-workspace|findinview|usefindinviewtarget|usefindscopeadapters|usegotofileworkersearch|useindexingrequestoutcome|filelinerangetipstore|findinworkspacepreferencesstore|find-in-workspace-match-contexts|appbuiltinfilefindboundary)$/],

  [40, /^(themestore|themecolorresolver|themeappearancechange|themerefreshscheduler|resolvedcsscolor|usecolormode|themecolorswatches|thememodecontrol|firstpainttheme|firstpaintthemesync|motionpreference|shikitheme|syntax\.worker|code-highlight)$/],

  [34, /(office|docx|wordeditor|wordreveal|pptx|univer|invertocat|gist(?!er|ry))/],
  [18, /(canvas|litescene|minigame|vendor-3d|appcanvas|appextension|extensioncanvas|widgetcanvas|mcpappcanvas|mcpapplaunch)/],

  [26, /(mermaid|markdown|katex|vega|chart(?!er)|remark|rehype|documentpreview|inlinechart|streamingmarkdown|splitprogressive)/],
  [26, /^(pie-|info-|radar-|packet-|architecture-|flowchart|treeview-|interactive|build|unavailablechartengine|.*diagram-.*|.*definition-.*|railroad|gitgraph|cose-bilkent|dagre|sizecapture-|cynefin|wardley|eventmodeling|swimlanes|treemap)/],

  [5, /^(vendor-react|vendor-uuid|floating-ui|modifiers\.esm|immer|tslib\.es6|rolldown-runtime|react|leva\.esm|^store$|stores-core)$/],
  [1, /^(app|index|main|appoutletcontextprovider|useappoutletcontext|shell|shelluistore|useshellui|deferredshellviews|lazycomponent|deferredcomponent|secondarywindowchrome|devinstancelabel|devinstancebanner|frontendstartup|appupdate|appdistribution|feedbackconfig|launch|category-header-shell)$/],

  [2, /^(router|guardednavigate|command-palette|commandmenuitems|paletteitems|usecommand|usecommandshortcuts|keybindingsstore|menu|menu-search-field|menu-shortcut-claims|menuhandle|f6nav|settingsdeeplinkfocus|redirectlandmarkfocus|tabfocuscontext|usepageactive|ownerprofilenavigation|projectpullrequestnavigation|repositorycommitnavigation|workflownavigation|breadcrumbs|tabs-nav|view-header|secondarywindownavigation|usesecondarywindownavigation|opencontextmenufromkeyboard|history)$/],

  [4, /^(wsinvoke|usewebsocket|remote-ahp-transport|gptlivetransport|app-bridge)/],

  [6, /(settings|setting|managedpolic|agencyinfo|useenvironment|usestoredstring|permissionmodesync|accessibilitydisplayoptions|accessibilitypreferencerows|a11y|managedsupportlink|environment-option|environment-picker)/],

  [7, /^(account|addaccountdialog|manageaccountsbutton|onboarding|unifiedprojectonboarding|startuppermissionprompt|useazurecliaccountsetup|useonboardingrecommendation)/i],

  [8, /^(chatsview|chatpanel|chatpanelresizehandle|chatsessionshell|chatsessionslot|sessiongridview|sessionwindowview|sidebar|sidebar-section|sidebararchiveicon|recentworkspacesview|recentitemsstore|computesessionmatches|sessionstatusmodel|sessiondisclosure|sessiondebuglogs|requestedsessiondeletion|knownlocalsession|remotesessiondiscovery|spacessessioncontext|pendingworkspacesessionrequest|openagentchild|opennewagentfromtray|usechatsessiontitlemenu|usesessioncaptureswitch|usesessionmodelinfo)$/],

  [9, /^(conversation|conversationloading|workspaceagentconversationtab|chatfacts|chattitlestyles|conversationingest|largeconversationperfdebug|usermessagepresentation|transcriptcopycontextmenu|useconversationpanecontroller|useconversationtaskopener|outputreviewoverlay|chartergoal)/],
  [9, /^conversationloading/],

  [10, /^(composer|composer-contract|composer-extras|autocomplete|autocompleteitem|skill-mentions|textselectionmenuitems|reasoningvisibilitystore|useautotierscomposeraction|usetargetslashcommands|newsession|newsessioncomposer|iscomposerinshellmode)$/],

  [11, /(workspace)/],

  [12, /(terminal)/],

  [13, /^(diff|diffhorizontal|diffstat|diffrendershared|difffindtargetcontroller|diffsurface|diffviewer|diffsearch)/],

  [14, /^(workspacepr|useagentownedprworkspaceids|projectprcleanup)$/],
  [9, /^(transcriptcopycontextmenu|outputreviewoverlay|standalonesessionpanel)$/],
  [14, /(pullrequest|pull-request|prcomment|prshellprobes|providerpr|providerpullrequest|workspacepr|projectprcleanup|prassessment|checks-pill|checksprstorage|reviewtimeline|useagentownedprworkspaceids|openpullrequesturl)/],

  [15, /(issue|inbox|mywork|workitem|pendingdecision)/],

  [16, /(repositor|repopicker|repo-selector|repoinit|repoadd|repodialog|userepo|connectedrepos|^repo|ownerpage|ownerpaths|rightpanelownercontext|repositoryowner|commitreference|validatebranch|branch-label|branchprefix|codeowners)/],

  [19, /(workflow|cloud|softwarefactor|takeoff|dream|factory|project|resourcecommand|automat|cron|describecron|runheaderstatus|rfb|computerstatus|visualidentityiconpicker)/],

  [20, /(extension|mcp|skill|connector|plugin|marketplace|comments-plugin)/],

  [21, /(voice|dispatch)/],

  [22, /^(toast|notification|notifications|dialog|dialog-backdrop|alert-dialog|confirmation-dialog|about-dialog|credits-dialog|license-notices-dialog|performance-report-dialog|session-recovery-dialog|copilothealthcheckdialog|yearinreviewdialog|reorderviewsdialog|installcanvasextensiondialog|spacewidgetsourceinstalldialog|create-issue-dialog|dialogdescription|popover|popoverinforow|agentdescriptiontooltip|destination-tooltip|tooltip|shareditemactionsmenu|shareditemactionsmenutypes|notificationsoundkeepalive|openinappitemcontent|timeline-picker|environment-picker-helpers|empty-state|error-state|inline-banner|toaststore)$/],

  [23, /^(home|homesectionheader|homeprereleasenudgebanner|homelayoutpreview|homebannerfocus|homepromptanchor|usehome|search|searchresults|workflowsearch|palette|customizefeeds|customizeregistry|previewcardhandle)/],

  [24, /(yearinreview|productupdate|diagnostic|health|dashboard|platformdata|webviewdiagnostics|processdiagnostics|performance|perf-timeline|mainthreadjank|renderermemory|savediagnostics|rendererfreezeheartbeat|graphicsslowness|countbackgroundtasks)/],

  [25, /^(browser|webview|video|image|thumbnail|media|proxiedimage|useproxiedimage|usebrowserpreview)/],

  [27, /^(en-us|en-gb|elapsedtime|format|time-ago|time-until|abbreviate-number|truncated-number|useelapsedlabel|stringifylocale|i18n)/],

  [28, /(experiment|expflags|featureflag|telemetry|staffaudience|modelcatalogfeatureflags|enabledexperimentsregistry|userexperimentssnapshot|resourcesubscriptionexposure|useappfeaturehighlightcampaigns)/],

  [32, /^(activityticker|securityview|pulse|repositorypulse)/],

  [33, /(github|copilot-avatar|holographic|openexternalurlfeedback|useopeninapplookups|copilotrefstatusprovider|mycopilotroute)/],

  [35, /^(spaceview|spacewidget|spacecontrib|spaces|deploymentswidget|widgetsearch)/],

  [36, /(tauri|native|downloadblob|window|usezoom|tray|dpi|desktop|installproductioncontextmenublocker|readonlytextselectioncontextmenu|transcriptcopycontextmenu|^event$)/],
  [36, /^(copy|usecopy)/],

  [3, /^(settingsstyles|chattitlestyles|floatingconversationbuttonstyles|workflowheaderclasses|mediabackgroundclassname|selectioncheckboxrevealclassnames|imagepreviewbuttonsclassname|heading-styles|actionlisttypography|model-provider-icons|button|button-group|input|select|select-panel|field|fieldsetrootcontext|field-requirement|checkbox-group|radio|slider|segmented-control|table|table-v2|accordion|collapsible|tree-view|treeindent|toolbar-trigger|label|avatar|status-badge|counter-label|icon-button|link|action-list|skeleton|spinner|progress|scrollfade|icons|inlinecopyable|inlineeditabletext|panelemptystate|selectionactionbar|animate|use-animate|use-transform|animated-beam|dontaskagaincheckbox)$/],
  [5, /^(animatepresence|levapanel|esm)$/],

  [5, /^use[a-z]/],
  [5, /store/],
  [31, /./],
];

const CATEGORY_LABELS = {
  'js-view': 'JS 视图/组件',
  'js-state': 'JS 状态/store/通用 hook',
  vendor: 'vendor 依赖',
  worker: 'Web Worker',
  syntax: '语法（Shiki grammar / CodeMirror mode）',
  theme: '主题（Shiki theme / 主题引导）',
  locale: 'locale 数据',
  css: 'CSS',
  icon: '图标',
  font: '字体',
  media: '媒体/图片',
  'hash-chunk': '哈希命名 chunk',
  html: 'HTML 入口',
  metadata: '非代码元数据',
  unknown: '未知',
};

function classifyNonAssetEntry(key) {
  if (METADATA_FILES.has(key)) return { domain: null, category: 'metadata' };
  const first = key.split('/').filter(Boolean)[0];
  if (ICON_DIRS.has(first) || STATIC_ICON_FILES.test(key)) return { domain: 40, category: 'icon' };
  if (MEDIA_DIRS.has(first)) return { domain: 3, category: 'media' };
  if (key === '/index.html' || key === '/blank.html') return { domain: 1, category: 'html' };
  if (key === '/first-paint-theme.css') return { domain: 3, category: 'css' };
  if (key === '/first-paint-theme.js') return { domain: 40, category: 'theme' };
  return { domain: null, category: 'unknown' };
}

function classifyNamedChunk(key, ctx) {
  const file = key.slice(key.lastIndexOf('/') + 1);
  const base = baseNameFromKey(key);
  const lower = base.toLowerCase();

  if (file.includes('.worker')) {
    for (const [re, domain] of WORKER_DOMAINS) if (re.test(base)) return { domain, category: 'worker' };
    return { domain: 37, category: 'worker' };
  }
  if (lower.startsWith('vendor-') || lower.startsWith('dist') || ['floating-ui.dom', 'floating-ui.react-dom', 'react', 'immer', 'leva.esm', 'modifiers.esm', 'tslib.es6', 'rolldown-runtime', 'katex', 'rehype-katex', 'remark-strip-html-comments'].includes(lower)) {
    for (const [re, domain] of VENDOR_DOMAINS) if (re.test(lower)) return { domain, category: 'vendor' };
    return { domain: 5, category: 'vendor' };
  }
  const special = detectSpecialContent(key);
  if (special === 'syntax') return { domain: 40, category: 'syntax' };
  if (special === 'theme') return { domain: 40, category: 'theme' };
  if (special === 'locale') return { domain: 27, category: 'locale' };
  if (special === 'font') return { domain: 3, category: 'font' };
  if (ctx.syntaxNames.has(base)) return { domain: 40, category: 'syntax' };

  for (const [domain, re] of RULES) {
    if (re.test(lower)) {
      const category = /^use[a-z]|store/.test(lower) ? 'js-state' : 'js-view';
      return { domain, category };
    }
  }
  return { domain: null, category: 'js-view' };
}

function classifyAsset(key, ctx) {
  if (key.endsWith('.css')) return { domain: 3, category: 'css' };
  if (FONT_EXT.test(key)) return { domain: 3, category: 'font' };
  if (!key.endsWith('.js')) return { domain: 3, category: 'media' };
  if (STATIC_HASH_PATTERN.test(key)) {
    return { domain: ctx.hashDomain(key.slice(key.lastIndexOf('/') + 1)), category: 'hash-chunk' };
  }
  return classifyNamedChunk(key, ctx);
}

function resolveHashChunks(keys, importerMap) {
  const syntaxNames = collectSyntaxNames(keys);
  const probeCtx = { syntaxNames, hashDomain: () => null };
  const namedDomain = new Map();
  const hashFiles = [];
  for (const key of keys) {
    if (!key.startsWith('/assets/') || !key.endsWith('.js')) continue;
    const file = key.slice(key.lastIndexOf('/') + 1);
    if (STATIC_HASH_PATTERN.test(key)) hashFiles.push(file);
    else namedDomain.set(file, classifyNamedChunk(key, probeCtx).domain);
  }
  const hashImporters = new Map(hashFiles.map((f) => [f, [...(importerMap.get(f) || [])].sort()]));
  const hashDomain = new Map();
  let changed = true;
  while (changed) {
    changed = false;
    for (const file of hashFiles) {
      if (hashDomain.has(file)) continue;
      const votes = new Map();
      for (const imp of hashImporters.get(file) || []) {
        const domain = namedDomain.get(imp) ?? hashDomain.get(imp) ?? null;
        if (domain != null) votes.set(domain, (votes.get(domain) || 0) + 1);
      }
      if (votes.size) {
        const best = [...votes.entries()].sort((a, b) => b[1] - a[1])[0][0];
        hashDomain.set(file, best);
        changed = true;
      }
    }
  }
  for (const file of hashFiles) if (!hashDomain.has(file)) hashDomain.set(file, null);
  return { hashFiles, hashDomain, hashImporters };
}

function scanDocs(dir, pattern) {
  const found = new Map();
  if (!fs.existsSync(dir)) return found;
  for (const file of fs.readdirSync(dir).sort()) {
    const m = file.match(pattern);
    if (!m) continue;
    const numericId = Number(m[1]);
    const slugPart = file.replace(/\.md$/i, '').replace(/^\d{2,3}[-_.]/, '');
    const slugMatches = DOMAINS.filter((d) => d.slugs.includes(slugPart));
    const sameId = DOMAINS.filter((d) => d.id === numericId);
    const matched = sameId.find((d) => d.slugs.includes(slugPart)) ?? slugMatches[0] ?? sameId[0];
    const id = matched ? matched.id : numericId;
    if (!found.has(id)) found.set(id, []);
    found.get(id).push(file);
  }
  return found;
}

function audit() {
  const report = JSON.parse(fs.readFileSync(REPORT_PATH, 'utf8'));
  const entries = report.report.map((e) => e.key);
  const graph = buildImportGraph();
  const importerMap = buildImporterMap(graph);
  const { hashFiles, hashDomain, hashImporters } = resolveHashChunks(entries, importerMap);
  const ctx = {
    syntaxNames: collectSyntaxNames(entries),
    hashDomain: (file) => hashDomain.get(file) ?? null,
  };

  const domainStats = new Map(DOMAINS.map((d) => [d.id, { total: 0, categories: {} }]));
  const perDomainAssets = new Map(DOMAINS.map((d) => [d.id, []]));
  const categoryStats = {};
  const unclassified = [];
  const metadata = [];

  for (const key of entries) {
    const result = key.startsWith('/assets/') ? classifyAsset(key, ctx) : classifyNonAssetEntry(key);
    const { domain, category } = result;
    categoryStats[category] = (categoryStats[category] || 0) + 1;
    if (domain == null) {
      if (category === 'metadata') metadata.push(key);
      else unclassified.push({ key, category });
      continue;
    }
    const stat = domainStats.get(domain);
    if (!stat) {
      unclassified.push({ key, category, reason: `unknown domain ${domain}` });
      continue;
    }
    stat.total += 1;
    stat.categories[category] = (stat.categories[category] || 0) + 1;
    perDomainAssets.get(domain).push(key);
  }

  const researchDocs = scanDocs(RESEARCH_DIR, /^(\d{2,3})[-_.].*\.md$/i);
  const subsystemDocs = scanDocs(SUBSYSTEMS_DIR, /^(\d{2,3})[-_.].*\.md$/i);

  const domains = DOMAINS.map((d) => {
    const r = researchDocs.get(d.id) || [];
    const s = subsystemDocs.get(d.id) || [];
    const stat = domainStats.get(d.id);
    const status = r.length && s.length ? 'complete' : r.length || s.length ? 'partial' : 'missing';
    return {
      ...d,
      assets: stat.total,
      categories: stat.categories,
      status,
      research: r,
      subsystem: s,
      keys: perDomainAssets.get(d.id).sort(),
    };
  });

  const hashChunks = hashFiles.map((file) => ({
    key: `/assets/${file}`,
    domain: hashDomain.get(file) ?? null,
    importers: hashImporters.get(file) || [],
  }));
  const uncoveredHashChunks = hashChunks.filter((c) => c.domain == null);

  return {
    generatedAt: new Date().toISOString().slice(0, 10),
    source: { report: 'github-app-no-soure/files/github-exe-extracted/_report.json' },
    totals: {
      entries: entries.length,
      ok: report.ok,
      fail: report.fail,
      totalComp: report.totalComp,
      totalRaw: report.totalRaw,
      assigned: entries.length - unclassified.length - metadata.length,
      unclassified: unclassified.length,
      metadata: metadata.length,
    },
    categories: Object.fromEntries(Object.entries(categoryStats).sort((a, b) => b[1] - a[1])),
    domains,
    unclassified,
    metadata: metadata.sort(),
    hashChunks,
    uncoveredHashChunks,
    docs: {
      research: Object.fromEntries([...researchDocs.entries()].sort((a, b) => a[0] - b[0])),
      subsystems: Object.fromEntries([...subsystemDocs.entries()].sort((a, b) => a[0] - b[0])),
    },
  };
}

function renderMarkdown(result) {
  const lines = [];
  const lastCode = String(Math.max(...result.domains.map((d) => d.id))).padStart(2, '0');
  lines.push('# COVERAGE — 资产到领域覆盖矩阵（v2 忠实还原）');
  lines.push('');
  lines.push('由 `node tools/audit-coverage.mjs --write` 生成；数据来源 `github-app-no-soure/files/github-exe-extracted/_report.json`。');
  lines.push(`生成日期：${result.generatedAt}。`);
  lines.push('');
  lines.push('## 总计');
  lines.push('');
  lines.push('| 指标 | 数值 |');
  lines.push('|---|---|');
  lines.push(`| 提取资产条目 | ${result.totals.entries}（ok ${result.totals.ok} / fail ${result.totals.fail}） |`);
  lines.push(`| 已归类到 R01–R${lastCode} | ${result.totals.assigned} |`);
  lines.push(`| 非代码元数据 | ${result.totals.metadata} |`);
  lines.push(`| 未归类 | ${result.totals.unclassified} |`);
  lines.push(`| 原始大小（raw / comp） | ${result.totals.totalRaw} / ${result.totals.totalComp} 字节 |`);
  lines.push('');
  lines.push('## 类别统计');
  lines.push('');
  lines.push('| 类别 | 说明 | 数量 |');
  lines.push('|---|---|---|');
  for (const [cat, count] of Object.entries(result.categories)) {
    lines.push(`| \`${cat}\` | ${CATEGORY_LABELS[cat] || cat} | ${count} |`);
  }
  lines.push('');
  lines.push(`## 领域矩阵（R01–R${lastCode}）`);
  lines.push('');
  lines.push('| ID | 成员 | 领域 | research | subsystem | 文档状态 | 资产数 | 类别分布 |');
  lines.push('|---|---|---|---|---|---|---|---|');
  for (const d of result.domains) {
    const r = d.research.length ? d.research.map((f) => `\`docs/research/${f}\``).join('<br>') : '—';
    const s = d.subsystem.length ? d.subsystem.map((f) => `\`docs/subsystems/${f}\``).join('<br>') : '—';
    const cats = Object.entries(d.categories)
      .sort((a, b) => b[1] - a[1])
      .map(([k, v]) => `${k}:${v}`)
      .join(', ') || '—';
    lines.push(`| R${d.code} | ${d.member} | ${d.title} | ${r} | ${s} | ${d.status} | ${d.assets} | ${cats} |`);
  }
  lines.push('');
  lines.push(`## 哈希命名 chunk（${result.hashChunks.length} 个纯哈希分块，经导入关系归类）`);
  lines.push('');
  lines.push('| chunk | 解析领域 | 直接引用方数量 | 直接引用方 |');
  lines.push('|---|---|---|---|');
  for (const c of result.hashChunks) {
    lines.push(`| \`${c.key}\` | ${c.domain ? `R${String(c.domain).padStart(2, '0')}` : '未归类'} | ${c.importers.length} | ${c.importers.slice(0, 4).join(', ') || '—'} |`);
  }
  lines.push('');
  lines.push(`未解析哈希 chunk：${result.uncoveredHashChunks.length}`);
  lines.push('');
  lines.push('## 未归类清单');
  lines.push('');
  if (!result.unclassified.length) {
    lines.push(`无。全部 ${result.totals.entries} 条资产均已归类（其中 ${result.totals.metadata} 条非代码元数据另列）。`);
  } else {
    lines.push('| 条目 | 类别 | 原因 |');
    lines.push('|---|---|---|');
    for (const u of result.unclassified) lines.push(`| \`${u.key}\` | ${u.category} | ${u.reason || '未匹配规则'} |`);
  }
  lines.push('');
  lines.push('## 非代码元数据');
  lines.push('');
  for (const m of result.metadata) lines.push(`- \`${m}\``);
  lines.push('');
  lines.push('## 文档状态汇总');
  lines.push('');
  const complete = result.domains.filter((d) => d.status === 'complete').length;
  const partial = result.domains.filter((d) => d.status === 'partial').length;
  const missing = result.domains.filter((d) => d.status === 'missing').length;
  lines.push(`- 领域文档：complete ${complete} / partial ${partial} / missing ${missing}（共 ${result.domains.length}）`);
  lines.push(`- docs/research 编号文件数：${Object.keys(result.docs.research).length}；docs/subsystems 编号文件数：${Object.keys(result.docs.subsystems).length}`);
  lines.push('');
  lines.push('## 归类规则摘要');
  lines.push('');
  lines.push('- 非 `/assets/` 条目：图标目录（app-icons/canvas-icons/connector-icons/icons/mcp-icons/model-icons/universe-connectors、favicon.png、vite.svg）→ R40；images/featured-assets → R03；`index.html`/`blank.html` → R01；`first-paint-theme.css` → R03；`first-paint-theme.js` → R40；`.build-fingerprint`、`license-notices.json` → 非代码元数据。');
  lines.push('- `/assets/` 静态资源：CSS → R03；字体（woff/woff2/ttf）→ R03；png/jpg/gif/svg/glb/mp4 媒体 → R03；内嵌 base64 字体的 JS chunk → R03。');
  lines.push('- `/assets/*.js`：按内容识别 Shiki grammar / CodeMirror legacy mode → R40、Shiki theme → R40、locale 数据表 → R27；`.worker` 按 worker 名称归属；`vendor-*` 与基础库按依赖归属（CodeMirror `dist-*` → R17，Tauri `dist-js-*` → R36，`vendor-3d` → R18，Mermaid/Markdown 依赖 → R26）；其余按领域关键字规则映射到 R01–R40（通用 hook/store → R05，UI 基础件 → R03，未命中者归 R31 通用工具）。');
  lines.push('- 纯哈希命名 chunk（`/assets/[A-Z0-9]{8}-*.js`）通过导入关系做迭代不动点解析：由已归类 chunk 的引用方向投票归类；双哈希命名（如 `pieDiagram-XXX-YYY.js`）按去尾哈希后的名称规则归类。');
  lines.push('');
  return lines.join('\n');
}

function renderIndex(result) {
  const lines = [];
  const lastCode = String(Math.max(...result.domains.map((d) => d.id))).padStart(2, '0');
  const exists = (rel) => fs.existsSync(path.join(ROOT, rel));
  const href = (rel) => rel.replace(/^docs\//, '');
  const docCell = (rel, label) => (exists(rel) ? `[${label}](${href(rel)})` : `\`${rel}\``);
  const docState = (rel) => (exists(rel) ? 'present' : 'missing');
  lines.push('# 文档索引（v2 忠实还原）');
  lines.push('');
  lines.push('本文件由 `node tools/audit-coverage.mjs --write-index` 依据磁盘实际文件生成。');
  lines.push('状态规则：`complete` = `docs/research/NN-*.md` 与 `docs/subsystems/NN-*.md` 均存在；`partial` = 仅其一存在；`missing` = 均不存在。');
  lines.push('资产覆盖矩阵与统计见 [COVERAGE.md](COVERAGE.md)。');
  lines.push('');
  lines.push('## 跨领域文档');
  lines.push('');
  lines.push('| ID | 文档 | 状态 | 说明 |');
  lines.push('|---|---|---|---|');
  lines.push(`| S00 | ${docCell('docs/research/ASSET-INVENTORY.md', 'research/ASSET-INVENTORY.md')} | ${docState('docs/research/ASSET-INVENTORY.md')} | 从 \`_report.json\` 提取的 ${result.totals.entries} 条原始资产清单 |`);
  lines.push(`| S90 | ${docCell('docs/COVERAGE.md', 'COVERAGE.md')} | ${docState('docs/COVERAGE.md')} | 资产到领域覆盖矩阵、类别统计、哈希 chunk 解析、未归类清单（\`tools/audit-coverage.mjs\`） |`);
  lines.push(`| S91 | ${docCell('docs/ISSUES.md', 'ISSUES.md')} | ${docState('docs/ISSUES.md')} | Issue 记录 |`);
  lines.push(`| S92 | ${docCell('docs/PR.md', 'PR.md')} | ${docState('docs/PR.md')} | Pull Request 记录 |`);
  lines.push(`| S93 | ${docCell('docs/PLAN.md', 'PLAN.md')} | ${docState('docs/PLAN.md')} | v2 还原计划与 R01–R40 分工（含 S41 LLM Providers / S42 Get Started / S43–S47 第二轮收敛 / S48–S52 第三轮收敛 / S54–S55 第四轮收敛 / S56–S58 第五轮收敛 / S59–S65 第六轮收敛 / S66–S73 第七轮收敛 / S74–S89 第八轮收敛） |`);
  lines.push(`| S94 | ${docCell('docs/SPEC.md', 'SPEC.md')} | ${docState('docs/SPEC.md')} | v2 保真契约与线协议规格 |`);
  lines.push('');
  lines.push(`## 领域登记表（S01–S${lastCode}）`);
  lines.push('');
  lines.push('| ID | 成员 | 领域 | 状态 | research | subsystem |');
  lines.push('|---|---|---|---|---|---|');
  for (const d of result.domains) {
    const r = d.research.length ? d.research.map((f) => `[research/${f}](research/${f})`).join('<br>') : '—';
    const s = d.subsystem.length ? d.subsystem.map((f) => `[subsystems/${f}](subsystems/${f})`).join('<br>') : '—';
    lines.push(`| S${d.code} | ${d.member} | ${d.title} | ${d.status} | ${r} | ${s} |`);
  }
  lines.push('');
  const complete = result.domains.filter((d) => d.status === 'complete').length;
  const partial = result.domains.filter((d) => d.status === 'partial').length;
  const missing = result.domains.filter((d) => d.status === 'missing').length;
  lines.push(`汇总（生成日期 ${result.generatedAt}）：complete ${complete} / partial ${partial} / missing ${missing}。`);
  lines.push('');
  return lines.join('\n');
}

function renderText(result) {
  const lines = [];
  lines.push(`entries=${result.totals.entries} assigned=${result.totals.assigned} metadata=${result.totals.metadata} unclassified=${result.totals.unclassified}`);
  lines.push('categories:');
  for (const [cat, count] of Object.entries(result.categories)) lines.push(`  ${cat}: ${count}`);
  lines.push('domains:');
  for (const d of result.domains) lines.push(`  R${d.code} ${d.member} ${d.title}: assets=${d.assets} status=${d.status}`);
  lines.push(`hashChunks=${result.hashChunks.length} unresolved=${result.uncoveredHashChunks.length}`);
  if (result.unclassified.length) {
    lines.push('unclassified:');
    for (const u of result.unclassified) lines.push(`  ${u.key} [${u.category}] ${u.reason || ''}`);
  }
  return lines.join('\n');
}

const args = process.argv.slice(2);
const result = audit();

if (args.includes('--json')) {
  process.stdout.write(JSON.stringify(result, null, 2) + '\n');
} else if (args.includes('--markdown')) {
  process.stdout.write(renderMarkdown(result));
} else {
  process.stdout.write(renderText(result) + '\n');
}

if (args.includes('--write')) {
  fs.writeFileSync(COVERAGE_PATH, renderMarkdown(result), 'utf8');
  if (!args.includes('--json') && !args.includes('--markdown')) {
    process.stdout.write(`wrote ${path.relative(ROOT, COVERAGE_PATH)}\n`);
  }
}

if (args.includes('--write-index')) {
  fs.writeFileSync(INDEX_PATH, renderIndex(result), 'utf8');
  process.stdout.write(`wrote ${path.relative(ROOT, INDEX_PATH)}\n`);
}
