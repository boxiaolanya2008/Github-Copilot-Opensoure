#!/usr/bin/env node
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { basename, dirname, extname, join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const SOURCE_ROOT = join(ROOT, 'github-app-no-soure');
const EXTRACTED = join(SOURCE_ROOT, 'files', 'github-exe-extracted');
const REPORT_PATH = join(EXTRACTED, '_report.json');

const DOMAINS = [
  { id: '01', slug: 'core-shell', title: '核心入口与壳层', member: 'worker-01' },
  { id: '02', slug: 'routing', title: '路由与导航', member: 'worker-02' },
  { id: '03', slug: 'design-system', title: '设计系统与 UI 基础件', member: 'worker-03' },
  { id: '04', slug: 'transport', title: 'WebSocket 传输协议', member: 'worker-04' },
  { id: '05', slug: 'state', title: '状态层与全局 store', member: 'worker-05' },
  { id: '06', slug: 'settings', title: '设置与偏好', member: 'worker-06' },
  { id: '07', slug: 'auth', title: '登录 / 引导 / 账户', member: 'worker-07' },
  { id: '08', slug: 'chats', title: '会话与聊天', member: 'worker-08' },
  { id: '09', slug: 'composer', title: '输入框与对话渲染', member: 'worker-09' },
  { id: '10', slug: 'workspaces', title: '工作区', member: 'worker-10' },
  { id: '11', slug: 'terminal', title: '终端', member: 'worker-11' },
  { id: '12', slug: 'git-diff', title: 'Git 与 Diff 视图', member: 'worker-12' },
  { id: '13', slug: 'canvas', title: '画布平台', member: 'worker-13' },
  { id: '14', slug: 'pulls', title: 'Pull Requests', member: 'worker-14' },
  { id: '15', slug: 'work-items', title: 'Issues / My Work / Inbox', member: 'worker-15' },
  { id: '16', slug: 'repositories', title: '仓库与代码浏览', member: 'worker-16' },
  { id: '17', slug: 'viewers', title: '代码 / Markdown 查看与编辑', member: 'worker-17' },
  { id: '18', slug: 'cloud-projects', title: '云项目', member: 'worker-18' },
  { id: '19', slug: 'workflows', title: '工作流 / 自动化 / 软件工厂', member: 'worker-19' },
  { id: '20', slug: 'extensions', title: '扩展 / MCP / 技能 / 连接器', member: 'worker-20' },
  { id: '21', slug: 'voice', title: '语音与 Dispatch', member: 'worker-21' },
  { id: '22', slug: 'notifications', title: '通知、toast 与全局弹层', member: 'worker-22' },
  { id: '23', slug: 'home-search', title: '首页 / 最近 / 全局搜索', member: 'worker-23' },
  { id: '24', slug: 'misc-features', title: '年度回顾 / 产品更新 / 诊断', member: 'worker-24' },
  { id: '25', slug: 'browser-media', title: '浏览器预览与媒体', member: 'worker-25' },
  { id: '26', slug: 'markdown-charts', title: 'Markdown 渲染与图表', member: 'worker-26' },
  { id: '27', slug: 'i18n', title: '国际化与格式化', member: 'worker-27' },
  { id: '28', slug: 'flags-telemetry', title: '遥测 / 特性开关 / 实验', member: 'worker-28' },
  { id: '29', slug: 'backend-core', title: '后端核心与 SQLite 持久化', member: 'worker-29' },
  { id: '30', slug: 'agent-engine', title: 'Agent 会话流式引擎', member: 'worker-30' },
  { id: '31', slug: 'shared-core', title: '共享领域核心', member: 'worker-31' },
  { id: '32', slug: 'activity-security', title: '活动 / 安全 / 脉冲页面', member: 'worker-32' },
  { id: '33', slug: 'github-data', title: 'GitHub 数据层与 API 客户端', member: 'worker-33' },
  { id: '34', slug: 'office-canvases', title: '办公文档画布', member: 'worker-34' },
  { id: '35', slug: 'spaces', title: '空间与小组件', member: 'worker-35' },
  { id: '36', slug: 'native-layer', title: '原生桌面仿真层', member: 'worker-36' },
  { id: '37', slug: 'testing', title: '测试与验证基建', member: 'worker-37' },
  { id: '38', slug: 'mock-data', title: 'Mock 数据与种子工厂', member: 'worker-38' },
  { id: '39', slug: 'docs-audit', title: '文档与资产覆盖审计', member: 'worker-39' },
  { id: '40', slug: 'assets-themes', title: '图标 / 字体 / 主题 / 语法目录', member: 'worker-40' },
];

const DOMAIN_BY_ID = new Map(DOMAINS.map((d) => [d.id, d]));

const DOMAIN_RULES = [
  // 传输协议
  ['04', /usewebsocket|wsinvoke|gptlivetransport|remote-ahp-transport|websocket/],
  // 状态基础设施
  ['05', /stores?-core|^store(-|$)|^stores(-|$)|^schemas$|immer|^event(s)?$|^core(-|$)|^sidebarstore$|usestoredstring|usecontrolled|subscribesetting|^history$/],
  // 路由与导航
  ['02', /router|guardednavigate|breadcrumbs|workflownavigation|f6nav|usecommandshortcuts|keybindingsstore|menu-shortcut-claims|^usecommand$|command-palette|commandmenuitems|paletteitems|quickopenconnectedrepos|workspacefilepath|ownerpaths|softwarefactorypaths|appcanvaspaths|appoutletcontext|useappoutletcontext|useactiveagentworkspaces|openagentchild|landmarknavigationtipstore|secondarywindownavigation|^scan(-|$)/],
  // 终端（先于会话规则，避免 terminal-session 落入 08）
  ['11', /terminal|vendor-terminal|useTerminalRenderer|lib-r-/],
  // 国际化与格式化
  ['27', /formatbytes|formatelapsed|formathumantime|formatusersearchlabel|abbreviate-number|truncated-number|time-ago|time-until|useelapsedlabel|adddays|issameday|stringifylocale|^locale|i18n|elapsedtimestore/],
  // 代码 / Markdown 编辑器与查找
  ['17', /codefileeditor|markdownfileeditor|directorypickertree|fileviewbanner|truncatedpath|file-label|filelinerangetip|usegotofileworkersearch|findinworkspace|findinviewtarget|findinworkspacepreferencesstore|find-in-workspace|usefindin|useregisterfindfocustarget|usefindscopeadapters|filementions|tree-view|treeView|vieweroutputpane|openinaperform|inlinecopyable|inlineeditabletext|markdowncommentsurfacecontext/],
  // 输入框相关早于 Markdown 规则（composerMarkdownEscapes 等）
  ['09', /composer|skill-mentions/],
  // 图表 / Markdown / Mermaid / KaTeX / 公式与图表引擎
  ['26', /mermaid|diagram|flowchart|gantt|mindmap|sankey|treemap|radar|quadrant|wardley|cynefin|ishikawa|kanban|^architecture-|railroad|venn|packet|xychart|swimlanes|gitgraph|c4diagram|blockdiagram|requirement|journey|timeline-|^pie-|^stateDiagram|^classDiagram|^erDiagram|^sequenceDiagram|^infoDiagram|vega|inlinechart|unavailablechartengine|valueaxis|valuetopercent|katex|lazymarkdown|lazyKatex|rehype-katex|remark-strip|vendor-markdown|gemoji|emojidictionary|useemojify|markdown|comments-plugin|code-highlight|vendor-d3-scale|vendor-3d|vendor-uuid|vendor-dompurify|vendor-elk|beautiful-mermaid|^interactive-|^mermaid\.core$|^markdown-toolbar$|streamingmarkdownblocks|splitprogressivemarkdown|markdownrenderer|markdownDocumentHistory|documentpreviewmarkdown|markdownclipboard|markdowncommentmappings|beautifulmermaid\.worker|loader\.worker|^lib(-|$)/],
  // 办公画布
  ['34', /officecanvas|office-|univerworkbook|pptx|docx|wordeditor|invertocat|gistscanvas|gistscanvasstate|extensiongists|projectvisualidentityicons|visualidentityiconpicker|gistattachment|gistsync|^office$|spreadsheet|usegerdocxwrites|officebytesnapshots|officecanvtelemetry|officetoolcallprogress/],
  // 浏览器预览与媒体
  ['25', /browserpanel|browsertabicon|browserpreview|usebrowserpreviewlayoutsignal|nativewebviewocclusion|webviewnetworkrouting|webviewrequests|webviewwindow|^webview$|^video$|^thumbnail$|imagepreviewbuttonsclassname|imageshape|mediabackgroundclassname|useproxiedimagesrc|usecachedimagesrc|^image(-|$)|^browser(-|$)/],
  // 空间与小组件
  ['35', /^space|^spaces-|widgetcanvas|widgetsearch|deploymentswidget|spacesession/],
  // 画布平台
  ['13', /appcanvas|canvasloadinglabel|canvassessionhandoff|extensioncanvas|previewcardhandle|appbuiltincanvas|appbuiltinfilefindboundary|extensioncanvasbudget|extensioncanvaswebviewcleanup|installcanvasextension|mcpappcanvas|mcpapplaunchcanvas|appextensioncanvases|canvasappearance/],
  // Pull Requests
  ['14', /pullrequest|pulls|prshellprobes|pull-request-status-icon|prassessment|checksprstorage|checks-pill|publishtogithub|projectprcleanup|projectpullrequestnavigation|providerprui|prcommentref|openpullrequesturl|providerpullrequestattachment|providercreatefrom|workspaceprouverview|workspaceprrepository|useagentownedprworkspaceids|reviewtimeline|checkspr|useissueresourcesubscription/],
  // My Work / Issues / Inbox
  ['15', /issueoverview|mywork|mycopilotroute|create-issue|shareditemactionsmenu|selectionactionbar|ownerpage|repositoryworkitem|repositorynewissueaction|cloudprojectinbox|sessioninboxstore|activityticker|inboxitemstatus|issue-?label|issuetypecolor|ownerprofilenavigation|useinboxdetailprefetch|useselectionactionbar|selectioncheckbox/],
  // 仓库与代码浏览
  ['16', /repository|remoterepository|repopicker|repoaddfailure|repoinitdialog|createrepodialog|repovisibility|repositoryavailabilityoptions|repositorygroupmenucolors|repositorypicker|repo-selector|providerrepositorypage|projectrepositorysources|userepositorycode|userepositorydisplaynames|userepositoryowner|userepositoryrepoitems|userepositoryvisibility|userepoconfigactions|repositorycommitnavigation|projectrepository/],
  // 云项目
  ['18', /cloudproject|renamecloudproject|usecloudproject|usedefaultaccountquota|cloudworkflowtooloptions|usecloudprojects/],
  // 工作流 / 自动化 / 软件工厂
  ['19', /workflow|automation|dreaming|dreamrun|usedreaming|takeoff|factory|projectshell|projecttemplate|projectidentity|projectprofile|projectsettings|projectwindow|projectopen|^project$|describeCron|cron|workflowuipreferencesstore\[?\]?|^project-/],
  // 扩展 / MCP / 技能 / 连接器
  ['20', /extensionsview|mcpsettings|mcp|extension|pendingmarketplace|accessibleconnector|connector|usecatalogueaccount|skill|skills|plugin|projectplugin|usecustomize|customizefeeds|customizeregistry|marketplace|useproject|useinventoryrequest/],
  // 语音与 Dispatch
  ['21', /voice|dispatch|usevoiceinputdevices|usevoicedictationlanguageavailable/],
  // 通知 / toast / 弹层
  ['22', /toast|notificationsound|notificationsettings|alert-dialog|confirmation-dialog|dialogdescription|popoverinforow|dontaskagain|aria-live|useannounce|usedontaskagain|usecommentimageupload|feedbackconfig|markdowncommentsurfacecontext|openexternalurlfeedback/],
  // 首页 / 最近 / 全局搜索
  ['23', /homeview|homelayout|homesection|homeprerelease|usehomebackground|recentworkspaces|recentitemsstore|searchresultsannouncer|homebanner|homepromptanchor|^search/],
  // 年度回顾 / 产品更新 / 诊断
  ['24', /yearinreview|productupdateslides|about-dialog|healthcheck|healthcheckreport|healthcheckview|diagnostics|platformdatadiagnostics|processdiagnostics|webviewdiagnostics|webviewdiagnosticsactivity|devinstancebanner|holographicmona|credits-dialog|license-notices-dialog|performance-report|savediagnosticssnapshot|performanceprofilecapture|mainthreadjankrecorder|renderermemoryattribution|rendererfreezeheartbeat|perftimeline|perf-timeline|visualsnapshot|debugdetails|development|developer|minigames?|minigameMode|ready|largeconversationperfdebug|graphicsslowness|reactscan|bippy/],
  // 原生桌面仿真层
  ['36', /tauri|window|usezoom|^dpi|iselement|focus|silentdrag|openexternalurl|copyandtoast|copytextwithtoast|usecopy|downloadblob|appupdate|appdistribution|devinstancelabel|developerbuild|contextmenublocker|selectallguard|dragdrop|caretrangefrompoint|offscreen|virtualizerrange|^clamp|usestablevalue|usedelayedvisibility|usedebounce|usepageactive|readonlytextselection|textselectionmenuitems|secondarywindow|windows|motionpreference|usemotion|useprefersreducedmotion|keyboardactivation|inputmodality|tabfocus|redirectlandmark|applyfocus|hasactivetextselection|tray|nativefiledrop|nativeguest|^app-bridge$|^log$|logger|logfmt|windowoverlaystore|platform/],
  // 遥测 / 特性开关 / 实验
  ['28', /featureflag|enabledexperiments|expflags|experiment|staffaudience|featurehighlight|pageviewtelemetry|telemetry|onboardingchecklisttracking|modelcatalogfeatureflags|usedashboardflagstate|userExperiments/],
  // 设置与偏好
  ['06', /settingsview|settingsrow|settingssection|settingssections|settingscommit|settingsdeeplink|settingsstyles|useenvironmentsettings|environment-picker|environment-option|use-environment|use-effective-env|a11ysettingsstore|accessibility|agentmergesettingsstore|branchprefixsettingsstore|developersettingsstore|findinworkspacepreferencesstore|workflowuipreferencesstore|memorysettingsstore|terminalsettingsstore|notificationsoundstore|keepawakestore|primaryinteractionsurfacestore|windowoverlaystore|usestoredstring|subscribesetting|usecontrolled|managedpolicy|permissionmodestore|permissionmodesync|quotawarningstore|presentationpolicy|appearancesettings|networksettings|notificationssettings|environmentsettings|experimentalsettings|companiondevices|computeruse|providersettings/],
  // 登录 / 引导 / 账户
  ['07', /accountauth|accountdevice|accountmanaged|accountsettings|addaccountdialog|manageaccounts|unifiedprojectonboarding|onboardingstore|onboardingwave|useazurecli|usecatalogueaccount|startupper|startuppermission|trustedbygithub|githubtitle|wordreveal|holographicmona|useagencyinfo|enterprise-validate-url|managedsupport|agencysettings|managedsupportlink|managedpolic|assisteddefault|readiness|agency/],
  // 会话与聊天
  ['08', /chatsview|chatsession|chatpanel|chatsession|conversation|session|chatfacts|chattitle|standalonesession|sessionwindow|usechatsessiontitlemenu|useconversationpanecontroller|conversationingest|computesessionmatches|floatingconversation|pendingworkspacesession|requestedsessiondeletion|usessionsessioncapture|sesioncapture|session-recovery/],
  // 输入框与对话渲染
  ['09', /composer|newsessioncomposer|autocomplete|autowgrow|autogrow-height|skill-mentions|attachment-staging|useautotiers|agentdescriptiontooltip|reasoningvisibility|chargergoal|chartergoal|gistattachment|iscomposer|usebodymarkdown|usetargetslashcommands|prompt?$|prompt/],
  // 工作区
  ['10', /workspace|workspaceview|workspacerightdrawer|workspacediffview|workspacehoverpreview|workspaceprouverview|workspaceagentconversation|rightpanel|normalize-workspace-type|splitworkspacecontextmenuapps|usework|splitworkspace/],
  // Git 与 Diff
  ['12', /diff|git-|validatebranch|commitreference|resolvegithubreferencekind|diffsearch/],
  // 后端核心与持久化
  ['29', /^(launch|build|platform|rfb|run)([-.]|$)|^dist(-|$)|^dist-js|^lib$|^lib-r/],
  // Agent 引擎
  ['30', /conversationtaskopener|agentloopdesign|sessionstatusmodel|missioncontrol|modelprovider|modelcatalog|modelstore|^model|usechatmodel|usesessionmodelinfo|agentmerge|agent|pendingdecision|countbackgroundtasks/],
  // 共享核心
  ['31', /formatErrorMessage|verif|^helpers$|^pagination$|keyedset|^normalize|^resolve|^path$|^registry$|^constants$|^types?$|^weight(-|$)|^visibility(-|$)|^detailpresentation(-|$)/],
  // 活动 / 安全 / 脉冲
  ['32', /activityticker|securityview|pulse|dashboardviewtab|security/],
  // GitHub 数据层
  ['33', /github|resourcecommand|resourcesubscription|repositorydatacache|useissueresourcesubscription|commitreferencevalidation|repositoryavailability|quickopenconnectedrepos|^github-host|^githubweburl/],
  // 设计系统与 UI 基础件
  ['03', /^(button|icon-button|input|textarea|field|fieldset|select|select-panel|dialog|dialog-backdrop|tooltip|menu|menu-search|context-menu|popover|avatar|spinner|skeleton|accordion|scrollfade|checkbox|slider|radio|progress|collapsible|segmented|table|tabs|label|link|status-badge|inline-banner|empty-state|error-state|action-list|actionlisttypography|toolbar-trigger|view-header|panel-emptystate|counter-label|brand|logo|icons|heading|floating-ui|animate|use-animate|use-transform|selectioncheckbox|treeindent|tablist|filter-pill|filtermatch|mode-anchor|scrollableblock|reobserve|viewport|design|typography|styles|row|list$)|theme|color|usecolormode|useinlineformescape|usefieldvalidation|column-resize-handle|usedescribedby/],
  // 通用 hooks 与工具（无专属领域时归入原生/仿真层）
  ['36', /^use[a-z0-9]|opencontextmenu|^currenttarget(-|$)/],
  // 壳层
  ['01', /^(app|main|index|project|dashboard)$|^app-|^main-|^index-|frontendstartup|firstpaint|devinstancelabel|tauriunlisten|focuseditable|reactstrictmode|installproductioncontextmenu|selectallguard|lazycomponent|deferredcomponent|deferredshellviews|scheduleidleprefetch|app-bridge|sidebarstore|shelluistore|useshellui|category-header-shell|copilot-avatar|floatingconversationbuttonstyles|targethighlight/],
];

const DOMAIN_RULES_I = DOMAIN_RULES.map(([id, re]) => [id, new RegExp(re.source, 'i')]);

const VENDOR_NAMES = new Set([
  'react', 'reactscan', 'reactscanDevLoader', 'tslib.es6', 'rolldown-runtime', 'floating-ui.dom',
  'floating-ui.react-dom', 'leva.esm', 'levaleva', 'AnimatePresence', 'liteScene', 'esm', 'winreg',
]);

const assetContentCache = new Map();

function readAssetContent(relKey) {
  if (!assetContentCache.has(relKey)) {
    assetContentCache.set(relKey, readFileSync(join(EXTRACTED, relKey.replace(/^\//, '')), 'utf8'));
  }
  return assetContentCache.get(relKey);
}

const HASH_CHUNK_KEY_RE = /^\/assets\/[A-Z0-9]{8}-[A-Za-z0-9_-]+\.js$/;

function stripHash(fileName) {
  const ext = extname(fileName);
  let base = fileName.slice(0, fileName.length - ext.length);
  const m = base.match(/^(.*)-[A-Za-z0-9_-]{8}$/);
  if (m && m[1].length > 0) base = m[1];
  return base;
}

function parseReexportShim(content) {
  const m = content.trim().match(/^import\{[a-z]+ as [a-z]+\}from"\.\/([A-Za-z0-9_-]+\.js)";export\{[a-z]+ as ([A-Za-z0-9_$]+)\};?$/);
  if (!m) return null;
  return { target: m[1], exported: m[2] };
}

function detectSyntaxChunk(content) {
  const trimmed = content.trim();
  if (/^var e=\[`\d/.test(trimmed) || /\[\`\d{3,4},\d{3,4},/.test(content.slice(0, 600))) {
    return 'js-locale';
  }
  if (/^import\{[a-z] as [a-z]\}from"\.\/[a-z]{2,3}(-[a-zA-Z0-9]+)*-[A-Za-z0-9_-]{8}\.js";export\{[a-z] as [a-z]\};?$/.test(trimmed)) {
    return 'js-locale';
  }
  if (content.includes('"tokenColors"') || /"colors":\{"activityBar/.test(content)) return 'js-theme';
  if (/"displayName":"[^"]+"[\s\S]{0,400}?"(patterns|scopeName|fileTypes)"/.test(content) || (content.includes('"displayName"') && content.includes('"scopeName"'))) {
    return 'js-syntax';
  }
  if (/Object\.freeze\(JSON\.parse\(`\{"(foldingStartMarker|name)"/.test(content) && /"patterns":\[/.test(content)) {
    return 'js-syntax';
  }
  if (/from"\.\/simple-mode-/.test(content)) return 'js-syntax';
  if (/(startState|copyState|skipToEnd|indent:\s*function|token:\s*function)/.test(content) && /token|stream/.test(content)) return 'js-syntax';
  return null;
}

function classifyJs(fileName, content) {
  const base = stripHash(fileName);
  const lower = fileName.toLowerCase();
  const baseLower = base.toLowerCase();

  const syntaxCategory = detectSyntaxChunk(content);
  if (syntaxCategory) {
    const category = syntaxCategory;
    const legacy = category === 'js-syntax' && !/"displayName":/.test(content);
    return { domain: '40', category: legacy ? 'js-legacy-syntax' : category, reason: `content:${category}` };
  }

  const shim = parseReexportShim(content);
  if (shim) {
    const targetPath = join(EXTRACTED, 'assets', shim.target);
    if (existsSync(targetPath)) {
      const targetContent = readFileSync(targetPath, 'utf8');
      if (detectSyntaxChunk(targetContent)) {
        return { domain: '40', category: 'js-syntax', reason: 'content:reexport-syntax' };
      }
    }
  }

  if (/\.worker-[A-Za-z0-9_-]+\.js$/.test(fileName)) {
    const workerDomain =
      /beautifulmermaid|markdown|loader|documentpreview/i.test(fileName) ? '26'
        : /checkspr|reviewtimeline/i.test(fileName) ? '14'
        : /diffsearch/i.test(fileName) ? '12'
        : /filementions/i.test(fileName) ? '09'
        : /widgetsearch/i.test(fileName) ? '35'
        : /syntax/i.test(fileName) ? '40'
        : null;
    if (workerDomain) return { domain: workerDomain, category: 'js-worker', reason: 'worker:name' };
    return { domain: workerDomain, category: 'js-worker', reason: 'worker:name' };
  }

  if (lower.startsWith('vendor-')) {
    const vendorDomain =
      /vendor-react/.test(lower) ? '01'
        : /vendor-terminal/.test(lower) ? '11'
        : /vendor-mermaid|vendor-elk|vendor-d3-scale|vendor-3d|vendor-uuid|vendor-dompurify/.test(lower) ? '26'
        : /vendor-markdown/.test(lower) ? '26'
        : '40';
    return { domain: vendorDomain, category: 'js-vendor', reason: 'vendor:name' };
  }

  if (lower.startsWith('dist-') || VENDOR_NAMES.has(base) || /^nsis-|^modifiers\.esm/.test(lower)) {
    return { domain: '40', category: 'js-vendor', reason: 'vendor:dist' };
  }
  if (/^const e=Uint8Array\.from\(atob\(/.test(content.slice(0, 80))) {
    return { domain: '40', category: 'js-vendor', reason: 'vendor:wasm-binary' };
  }
  if (/mona-sans/.test(lower)) {
    return { domain: '40', category: 'js-vendor', reason: 'vendor:font-module' };
  }

  for (const [domainId, re] of DOMAIN_RULES_I) {
    if (re.test(lower) || re.test(baseLower)) {
      let category = 'js-component';
      if (/store|stores-core|schema|immer|persist|flag|usestored|usecontrolled|subscribesetting/i.test(base)) category = 'js-state';
      return { domain: domainId, category, reason: `rule:${domainId}` };
    }
  }

  // 纯哈希命名的 Mermaid 内部图块通过依赖导入判断
  if (/vendor-mermaid|mermaid\.core|beautiful-mermaid/.test(content.slice(0, 4000))) {
    return { domain: '26', category: 'js-mermaid', reason: 'content:imports-mermaid' };
  }
  if (/from"\.\/dist-|from"\.\/vendor-/.test(content.slice(0, 2000))) {
    return { domain: '40', category: 'js-vendor', reason: 'content:imports-vendor' };
  }
  return { domain: null, category: 'js-unclassified', reason: 'none' };
}

function classifyCss(fileName) {
  const lower = fileName.toLowerCase();
  const rules = [
    ['32', /activityticker/],
    ['12', /diffsurface|diffviewer/],
    ['17', /markdownfileeditor/],
    ['07', /startuppermissionprompt/],
    ['34', /univerworkbook/],
    ['24', /yearinreview/],
    ['26', /comments-plugin|katex/],
    ['09', /composer/],
    ['29', /launch/],
    ['19', /^run-/],
    ['01', /^app-|^main-|sidebar-section/],
    ['30', /usecolversationtaskopener|conversationtaskopener/],
    ['10', /useworkspaceremotehost|workspaceremotehost/],
    ['21', /voiceintroscript/],
    ['11', /vendor-terminal/],
    ['03', /button-group/],
  ];
  for (const [domainId, re] of rules) if (re.test(lower)) return { domain: domainId, category: 'css', reason: `css:${domainId}` };
  return { domain: '03', category: 'css', reason: 'css:default' };
}

function classifyDirectoryAsset(relKey, fileName) {
  const lower = fileName.toLowerCase();
  if (relKey.startsWith('/app-icons/')) return { domain: '40', category: 'icon', reason: 'dir:app-icons' };
  if (relKey.startsWith('/canvas-icons/')) return { domain: '40', category: 'icon', reason: 'dir:canvas-icons' };
  if (relKey.startsWith('/connector-icons/')) return { domain: '40', category: 'icon', reason: 'dir:connector-icons' };
  if (relKey.startsWith('/icons/')) return { domain: '40', category: 'icon', reason: 'dir:icons' };
  if (relKey.startsWith('/images/')) return { domain: '40', category: 'media', reason: 'dir:images' };
  if (relKey.startsWith('/mcp-icons/')) return { domain: '40', category: 'icon', reason: 'dir:mcp-icons' };
  if (relKey.startsWith('/model-icons/')) return { domain: '40', category: 'icon', reason: 'dir:model-icons' };
  if (relKey.startsWith('/universe-connectors/')) return { domain: '40', category: 'icon', reason: 'dir:universe-connectors' };
  if (relKey.startsWith('/featured-assets/')) return { domain: '40', category: 'media', reason: 'dir:featured-assets' };
  if (relKey === '/license-notices.json') return { domain: null, category: 'data-legal', reason: 'legal', nonCode: true };
  if (relKey === '/.build-fingerprint') return { domain: null, category: 'build-meta', reason: 'build-meta', nonCode: true };
  if (relKey === '/index.html' || relKey === '/blank.html') return { domain: '01', category: 'html', reason: 'shell:html' };
  if (relKey === '/first-paint-theme.css' || relKey === '/first-paint-theme.js') return { domain: '03', category: relKey.endsWith('.css') ? 'css' : 'js-component', reason: 'theme:first-paint' };
  if (relKey === '/favicon.png' || relKey === '/vite.svg') return { domain: '40', category: 'icon', reason: 'static:root-icon' };
  if (lower.endsWith('.js')) return null;
  return null;
}

function classifyExtractedAsset(entry) {
  const relKey = entry.key;
  const fileName = basename(relKey);
  const ext = extname(fileName).toLowerCase();

  if (HASH_CHUNK_KEY_RE.test(relKey)) {
    return { domain: null, category: 'js-hash-chunk', reason: 'hash-name', isHashChunk: true };
  }

  const dirResult = classifyDirectoryAsset(relKey, fileName);
  if (dirResult) return dirResult;

  if (relKey.startsWith('/assets/')) {
    if (ext === '.css') return classifyCss(fileName);
    if (ext === '.js') {
      const content = readAssetContent(relKey);
      const result = classifyJs(fileName, content);
      if (result.domain) return result;
      if (/overview-artwork/.test(fileName)) return { domain: '23', category: 'media', reason: 'media:home-artwork' };
      if (/invertocat/.test(fileName)) return { domain: '34', category: 'media', reason: 'media:brand' };
      if (/invitation/.test(fileName)) return { domain: '07', category: 'media', reason: 'media:invitation' };
      if (/mona-cooking/.test(fileName)) return { domain: '07', category: 'media', reason: 'media:mona' };
      return result;
    }
    if (['.woff', '.woff2', '.ttf'].includes(ext)) return { domain: '40', category: 'font', reason: 'font' };
    if (['.png', '.jpg', '.jpeg', '.gif', '.svg', '.webp', '.glb', '.mp4'].includes(ext)) {
      if (/overview-artwork/.test(fileName)) return { domain: '23', category: 'media', reason: 'media:home-artwork' };
      if (/invertocat/.test(fileName)) return { domain: '34', category: 'media', reason: 'media:brand' };
      if (/invitation/.test(fileName)) return { domain: '07', category: 'media', reason: 'media:invitation' };
      if (/mona-cooking/.test(fileName)) return { domain: '07', category: 'media', reason: 'media:mona' };
      return { domain: '40', category: 'media', reason: 'media:assets' };
    }
    if (ext === '.js' || ext === '.css') return { domain: null, category: 'unclassified', reason: 'other-asset' };
    return { domain: null, category: 'unclassified', reason: 'other-asset' };
  }

  if (['.woff', '.woff2', '.ttf'].includes(ext)) return { domain: '40', category: 'font', reason: 'font' };
  if (['.png', '.jpg', '.jpeg', '.gif', '.svg', '.webp', '.glb', '.mp4'].includes(ext)) return { domain: '40', category: 'media', reason: 'media' };
  if (ext === '.js') return classifyJs(fileName, readAssetContent(relKey));
  if (ext === '.css') return classifyCss(fileName);
  if (ext === '.html') return { domain: '01', category: 'html', reason: 'shell:html' };
  if (ext === '.json') return { domain: null, category: 'data', reason: 'json' };
  return { domain: null, category: 'unclassified', reason: 'other' };
}

function walkFiles(dir, filter = () => true) {
  if (!existsSync(dir)) return [];
  const out = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walkFiles(full, filter));
    else if (filter(full)) out.push(full);
  }
  return out;
}

function classifyAuxiliary(relPath) {
  const p = relPath.split(sep).join('/');
  if (p === 'files/github-exe-extracted/_report.json') return { group: 'audit-index', domain: '39', note: '提取报告，1854 条目清单' };
  if (p === 'files/assets_list.json') return { group: 'audit-index', domain: '39', note: '扫描脚本产出的偏移清单' };
  if (/^files\/(render_test|scan_assets|serve_extracted|unpack_assets|package(-lock)?\.json)/.test(p)) return { group: 'probe-script', domain: '37', note: '源 bundle 探测/服务/解包脚本' };
  if (/^files\/ui-.*\.png$/.test(p)) return { group: 'probe-screenshot', domain: '37', note: '探测脚本浏览器截图' };
  if (p.startsWith('files/edge-profile') || p.startsWith('files/node_modules')) return { group: 'runtime-artifact', domain: null, note: '浏览器配置/依赖缓存，非应用代码' };
  if (p.startsWith('files/transcript-images')) return { group: 'runtime-artifact', domain: null, note: '运行时对话图片缓存' };
  if (p === 'workspace.yaml' || p === 'events.jsonl' || p === 'session.db' || p.startsWith('checkpoints') || p.startsWith('inuse.') || p.includes('.workspace-fork.lock')) {
    return { group: 'runtime-artifact', domain: null, note: '工作区运行态数据，非应用代码' };
  }
  if (p.startsWith('research/')) return { group: 'runtime-artifact', domain: null, note: '源目录研究残留' };
  if (p === 'files/package.json' || p === 'files/package-lock.json') return { group: 'probe-script', domain: '37', note: '探测脚本依赖清单' };
  return { group: 'other-source', domain: null, note: '未归类辅助文件' };
}

function loadReport() {
  const report = JSON.parse(readFileSync(REPORT_PATH, 'utf8'));
  return report.report || [];
}

function extractImportSpecifiers(content) {
  const names = new Set();
  for (const m of content.matchAll(/(?:from|import\()\s*["']\.\/([^"']+\.js)["']/g)) names.add(m[1]);
  for (const m of content.matchAll(/["'](?:assets\/|\.\/)?([A-Za-z0-9_@.+-]+\.js)["']/g)) names.add(m[1]);
  return names;
}

function extractExportNames(content) {
  const blocks = [...content.matchAll(/export\s*\{([^}]*)\}/g)];
  if (blocks.length === 0) return [];
  const names = blocks[blocks.length - 1][1]
    .split(',')
    .map((part) => part.trim().split(/\s+as\s+/).pop().replace(/[^A-Za-z0-9_$]/g, ''))
    .filter(Boolean);
  return [...new Set(names)];
}

function buildImporterIndex(entries) {
  const keyByName = new Map();
  for (const entry of entries) keyByName.set(basename(entry.key), entry.key);
  const importers = new Map();
  for (const entry of entries) {
    if (!entry.key.endsWith('.js')) continue;
    const content = readAssetContent(entry.key);
    for (const spec of extractImportSpecifiers(content)) {
      const targetKey = keyByName.get(spec) || keyByName.get(basename(spec));
      if (!targetKey || targetKey === entry.key) continue;
      if (!importers.has(targetKey)) importers.set(targetKey, new Set());
      importers.get(targetKey).add(entry.key);
    }
  }
  return importers;
}

function auditExtracted() {
  const entries = loadReport();
  const domainStats = new Map(DOMAINS.map((d) => [d.id, { count: 0, samples: [], byCategory: {} }]));
  const categories = {};
  const unclassified = [];
  const nonCode = [];
  const vendorSamples = [];
  const syntaxSamples = [];
  const classByKey = new Map();
  const hashEntries = [];

  for (const entry of entries) {
    const result = classifyExtractedAsset(entry);
    classByKey.set(entry.key, result);
    if (result.isHashChunk) {
      hashEntries.push(entry);
      continue;
    }
    const category = result.category || 'unclassified';
    categories[category] = (categories[category] || 0) + 1;
    if (result.domain) {
      const stat = domainStats.get(result.domain);
      stat.count += 1;
      stat.byCategory[category] = (stat.byCategory[category] || 0) + 1;
      if (stat.samples.length < 4) stat.samples.push(entry.key);
    } else if (result.nonCode) {
      nonCode.push({ path: entry.key, category, reason: result.reason });
    } else {
      unclassified.push({ path: entry.key, category, reason: result.reason });
    }
    if (category === 'js-vendor' && vendorSamples.length < 12) vendorSamples.push(entry.key);
    if ((category === 'js-syntax' || category === 'js-legacy-syntax') && syntaxSamples.length < 8) syntaxSamples.push(entry.key);
  }

  const importerIndex = buildImporterIndex(entries);
  const hashKeySet = new Set(hashEntries.map((entry) => entry.key));
  const importerKeysByHash = new Map();
  for (const entry of hashEntries) {
    importerKeysByHash.set(entry.key, [...(importerIndex.get(entry.key) || [])].filter((k) => k !== entry.key));
  }
  const resolvedHashDomain = new Map();
  const domainOfImporter = (importerKey) => {
    if (hashKeySet.has(importerKey)) return resolvedHashDomain.get(importerKey) || null;
    return classByKey.get(importerKey)?.domain || null;
  };
  const tallyDomains = (importerKeys) => {
    const domains = {};
    let unassigned = 0;
    for (const importerKey of importerKeys) {
      const domain = domainOfImporter(importerKey);
      if (domain) domains[domain] = (domains[domain] || 0) + 1;
      else unassigned += 1;
    }
    return { domains, unassigned };
  };

  let changed = true;
  while (changed) {
    changed = false;
    for (const entry of hashEntries) {
      if (resolvedHashDomain.has(entry.key)) continue;
      const { domains } = tallyDomains(importerKeysByHash.get(entry.key));
      const ranked = Object.entries(domains).sort((a, b) => b[1] - a[1]);
      if (ranked[0] && ranked[0][1] > (ranked[1] ? ranked[1][1] : 0)) {
        resolvedHashDomain.set(entry.key, ranked[0][0]);
        changed = true;
      }
    }
  }

  const hashChunks = [];
  for (const entry of hashEntries) {
    const importers = importerKeysByHash.get(entry.key);
    const { domains: importerDomains, unassigned: unassignedImporters } = tallyDomains(importers);
    const assignedDomain = resolvedHashDomain.get(entry.key) || null;
    let status = 'uncovered';
    if (assignedDomain) status = 'covered';
    else if (Object.keys(importerDomains).length > 0) status = 'ambiguous';
    const content = readAssetContent(entry.key);
    const exports = extractExportNames(content);
    const meaningfulExports = exports.filter((name) => name.length >= 2);
    const role = meaningfulExports.length > 0
      ? `Mermaid 图块实现（导出 ${meaningfulExports.join('、')}）`
      : 'Mermaid 共享运行时工具（单字母导出，被多个图块复用）';

    const hashChunk = {
      path: entry.key,
      assignedDomain,
      status,
      importerCount: importers.length,
      importerDomains,
      unassignedImporters,
      importerSamples: importers.slice(0, 8).map((k) => basename(k)),
      exports: exports.slice(0, 16),
      role,
    };
    hashChunks.push(hashChunk);

    categories['js-hash-chunk'] = (categories['js-hash-chunk'] || 0) + 1;
    if (assignedDomain) {
      const stat = domainStats.get(assignedDomain);
      stat.count += 1;
      stat.byCategory['js-hash-chunk'] = (stat.byCategory['js-hash-chunk'] || 0) + 1;
      if (stat.samples.length < 4) stat.samples.push(entry.key);
    } else {
      unclassified.push({ path: entry.key, category: 'js-hash-chunk', reason: status });
    }
  }
  hashChunks.sort((a, b) => a.path.localeCompare(b.path));

  const unclassifiedByReason = {};
  for (const item of unclassified) {
    unclassifiedByReason[item.reason] = (unclassifiedByReason[item.reason] || 0) + 1;
  }

  return {
    total: entries.length,
    categories,
    domainStats,
    unclassified,
    nonCode,
    unclassifiedByReason,
    vendorSamples,
    syntaxSamples,
    hashChunks,
    importerIndex,
  };
}

function auditAuxiliary() {
  const files = walkFiles(SOURCE_ROOT, (full) => {
    const rel = relative(SOURCE_ROOT, full).split(sep).join('/');
    return !rel.startsWith('files/github-exe-extracted/') && !rel.startsWith('files/node_modules/');
  });
  const groups = {};
  const items = [];
  for (const full of files) {
    const rel = relative(SOURCE_ROOT, full).split(sep).join('/');
    const aux = classifyAuxiliary(rel);
    groups[aux.group] = (groups[aux.group] || 0) + 1;
    items.push({ path: rel, ...aux });
  }
  // 依赖缓存单独计数，不逐文件展开
  const nodeModulesDir = join(SOURCE_ROOT, 'files', 'node_modules');
  let nodeModulesCount = 0;
  if (existsSync(nodeModulesDir)) nodeModulesCount = walkFiles(nodeModulesDir).length;
  return { total: files.length + nodeModulesCount, groups, items, nodeModulesCount };
}

function checkDocs() {
  return DOMAINS.map((d) => {
    const researchRel = `docs/research/${d.id}-${d.slug}.md`;
    const subsystemRel = `docs/subsystems/${d.id}-${d.slug}.md`;
    const researchExists = existsSync(join(ROOT, researchRel));
    const subsystemExists = existsSync(join(ROOT, subsystemRel));
    return { ...d, researchRel, subsystemRel, researchExists, subsystemExists };
  });
}

function buildReport() {
  const extracted = auditExtracted();
  const auxiliary = auditAuxiliary();
  const docs = checkDocs();

  const domains = DOMAINS.map((d) => {
    const stat = extracted.domainStats.get(d.id);
    const doc = docs.find((x) => x.id === d.id);
    const status = doc.researchExists && doc.subsystemExists ? 'complete' : doc.researchExists || doc.subsystemExists ? 'partial' : 'missing';
    return {
      ...d,
      sourceAssets: stat.count,
      samples: stat.samples,
      byCategory: stat.byCategory,
      researchExists: doc.researchExists,
      subsystemExists: doc.subsystemExists,
      researchPath: doc.researchRel,
      subsystemPath: doc.subsystemRel,
      docStatus: status,
    };
  });

  const actualExtractedFiles = walkFiles(EXTRACTED).length;
  const assignedCount = [...extracted.domainStats.values()].reduce((sum, stat) => sum + stat.count, 0);
  const uncoveredHashChunks = extracted.hashChunks.filter((chunk) => chunk.status !== 'covered');
  return {
    generatedAt: new Date().toISOString(),
    sourceRoot: 'github-app-no-soure',
    extracted: {
      reportEntries: extracted.total,
      actualFilesOnDisk: actualExtractedFiles,
      categories: extracted.categories,
      assignedCount,
      unclassifiedCount: extracted.unclassified.length,
      unclassified: extracted.unclassified,
      nonCode: extracted.nonCode,
      unclassifiedByReason: extracted.unclassifiedByReason,
      vendorSamples: extracted.vendorSamples,
      syntaxSamples: extracted.syntaxSamples,
      hashChunkCount: extracted.hashChunks.length,
      hashChunks: extracted.hashChunks,
      uncoveredHashChunks,
    },
    domains,
    docStatusCounts: {
      complete: domains.filter((d) => d.docStatus === 'complete').length,
      partial: domains.filter((d) => d.docStatus === 'partial').length,
      missing: domains.filter((d) => d.docStatus === 'missing').length,
    },
    auxiliary: {
      total: auxiliary.total,
      groups: auxiliary.groups,
      nodeModulesCount: auxiliary.nodeModulesCount,
      items: auxiliary.items,
    },
  };
}

function formatImporterDomains(importerDomains) {
  const entries = Object.entries(importerDomains).sort((a, b) => b[1] - a[1]);
  if (entries.length === 0) return '—';
  return entries.map(([domain, count]) => `${domain}×${count}`).join(' ');
}

function renderHuman(report) {
  const lines = [];
  lines.push('资产覆盖审计');
  lines.push(`报告条目: ${report.extracted.reportEntries} | 磁盘文件: ${report.extracted.actualFilesOnDisk} | 领域归属: ${report.extracted.assignedCount}`);
  lines.push('--- 类目计数 ---');
  for (const [key, value] of Object.entries(report.extracted.categories).sort((a, b) => b[1] - a[1])) {
    lines.push(`${key.padEnd(18)} ${value}`);
  }
  lines.push('--- 领域覆盖 ---');
  for (const d of report.domains) {
    lines.push(`${d.id} ${d.slug.padEnd(20)} assets=${String(d.sourceAssets).padStart(4)} docs=${d.docStatus.padEnd(8)} research=${d.researchExists ? 'Y' : 'N'} subsystem=${d.subsystemExists ? 'Y' : 'N'}`);
  }
  lines.push(`文档状态: complete=${report.docStatusCounts.complete} partial=${report.docStatusCounts.partial} missing=${report.docStatusCounts.missing}`);
  lines.push(`纯哈希命名 chunk: ${report.extracted.hashChunkCount} | 已按导入关系归属: ${report.extracted.hashChunkCount - report.extracted.uncoveredHashChunks.length} | 未覆盖: ${report.extracted.uncoveredHashChunks.length}`);
  for (const chunk of report.extracted.hashChunks) {
    lines.push(`  ${chunk.status.padEnd(9)} ${chunk.path} -> ${chunk.assignedDomain || '—'} (importers=${chunk.importerCount} [${formatImporterDomains(chunk.importerDomains)}], exports=${chunk.exports.slice(0, 4).join(',') || '—'})`);
  }
  lines.push(`非代码元数据: ${report.extracted.nonCode.map((x) => x.path).join(', ') || '(无)'}`);
  lines.push(`未归类/未覆盖资产: ${report.extracted.unclassifiedCount}`);
  for (const item of report.extracted.unclassified.slice(0, 120)) lines.push(`  - ${item.path} [${item.category}/${item.reason}]`);
  if (report.extracted.unclassified.length > 120) lines.push(`  ... 其余 ${report.extracted.unclassified.length - 120} 条`);
  lines.push('--- 辅助文件 ---');
  lines.push(`总数: ${report.auxiliary.total} (node_modules ${report.auxiliary.nodeModulesCount})`);
  for (const [g, c] of Object.entries(report.auxiliary.groups)) lines.push(`${g.padEnd(20)} ${c}`);
  return lines.join('\n');
}

function renderMarkdown(report) {
  const lines = [];
  lines.push(`报告条目 ${report.extracted.reportEntries} / 磁盘文件 ${report.extracted.actualFilesOnDisk}`);
  lines.push('');
  lines.push('### 类目计数');
  lines.push('');
  lines.push('| 类目 | 数量 |');
  lines.push('|---|---:|');
  for (const [key, value] of Object.entries(report.extracted.categories).sort((a, b) => b[1] - a[1])) lines.push(`| ${key} | ${value} |`);
  lines.push('');
  lines.push('### 覆盖矩阵');
  lines.push('');
  lines.push('| 领域 | 成员 | 源资产数 | 示例资产 | research | subsystem | 状态 |');
  lines.push('|---|---|---:|---|---|---|---|');
  for (const d of report.domains) {
    const samples = d.samples.slice(0, 3).map((s) => `\`${basename(s)}\``).join('、') || '—';
    const research = d.researchExists ? `\`${d.researchPath}\`` : '缺失';
    const subsystem = d.subsystemExists ? `\`${d.subsystemPath}\`` : '缺失';
    lines.push(`| ${d.id} ${d.title} | ${d.member} | ${d.sourceAssets} | ${samples} | ${research} | ${subsystem} | ${d.docStatus} |`);
  }
  lines.push('');
  lines.push('### 纯哈希命名 chunk（56）');
  lines.push('');
  lines.push('| chunk | 导入方 | 导入领域分布 | 导出 | 归属领域 | 角色 | 状态 |');
  lines.push('|---|---:|---|---|---|---|---|');
  for (const chunk of report.extracted.hashChunks) {
    const exports = chunk.exports.filter((x) => x.length >= 2);
    const exportText = exports.length > 0 ? exports.join('、') : chunk.exports.slice(0, 4).join('、');
    lines.push(`| \`${basename(chunk.path)}\` | ${chunk.importerCount} | ${formatImporterDomains(chunk.importerDomains)} | ${exportText || '—'} | ${chunk.assignedDomain || '—'} | ${exports.length > 0 ? 'Mermaid 图块' : 'Mermaid 共享工具'} | ${chunk.status} |`);
  }
  lines.push('');
  lines.push(`未归类 ${report.extracted.unclassifiedCount} 条；非代码元数据 ${report.extracted.nonCode.length} 条。`);
  return lines.join('\n');
}

const args = process.argv.slice(2);
const report = buildReport();
if (args.includes('--json')) {
  process.stdout.write(JSON.stringify(report, null, 2) + '\n');
} else if (args.includes('--markdown')) {
  process.stdout.write(renderMarkdown(report) + '\n');
} else {
  console.log(renderHuman(report));
}
