# R25 调研：浏览器预览与媒体（browserPreview / media）

来源目录：`github-app-no-soure/files/github-exe-extracted/assets/`（只读数据）。目标：从压缩产物中抽取原版组件的 DOM 结构、class 名、英文文案、URL 校验逻辑与后端命令语义，并在主目录还原。

## 1. 来源切片

| chunk | 大小 | 归属与用途 |
|---|---:|---|
| `BrowserPanel-D_GV3D68.js` | 274 KB | 原版浏览器面板与文件预览宿主：`BrowserPanel` 工具栏/空态/错误条/媒体文件预览（图片、音频、视频）、`PanelEmptyState` 用法、媒体背景选项、图片预览旋转/拷贝等 |
| `BrowserTabIcon-B6XaEyNK.js` | 0.8 KB | 标签 favicon 图标：`data:image/png;base64,...` 或代理 URL，失败回退 `fallbackIcon` |
| `browserPreview-B_Oc9nsP.js` | 137 KB | URL 归一化/校验/错误文案、预览标签前缀 `browser-preview-`、原生预览命令封装（`create_browser_preview`、`navigate_browser_preview_url`、`reload_browser_preview`、`close_browser_preview`、`get_browser_preview_history`、`set_browser_preview_bounds`、`wait_for_browser_preview_page_load`、`read_browser_preview_page`、`run_browser_preview_agent_action` 等） |
| `browserPreview-C_-BVOxC.js` | 131 B | 转发导出：`getBrowserIdFromPreviewLabel`、`syncBrowserPreviewAppZoom` |
| `browserPreviewCleanup-Dg8FwCql.js` | 1.2 KB | 孤儿预览清理：`cleanup_orphaned_browser_previews`，启动后 250ms/1000ms 与 pagehide/beforeunload 触发 |
| `browserPreviewFileLinks-CliEq3Zr.js` | 13 KB | 预览内文件链接打开/重命名/迁移逻辑 |
| `browserPreviewPage-C-49zHip.js` | 1.1 KB | 页面观察订阅：`{browserId, revision, available, url, title, faviconUrl, faviconPng}` |
| `useBrowserPreviewLayoutSignal-DDCg_dZP.js` | 10 KB | 原生 webview 布局信号、几何/裁剪/遮挡计算 |
| `nativeWebviewOcclusion-DneiV7h7.js` | 1.9 KB | 原生 webview 遮挡判断：`data-tab-dragging`、`data-panel-resizing`、`[data-base-ui-portal]`、`[data-native-webview-occluder]`、`copilot:native-webview-occlusion-change` |
| `Video-BBnajs58.js` | 1 KB | `Video` 组件：卸载时 `pause()`、`removeAttribute('src')`、`load()`；src 通过 `setAttribute` 同步 |
| `Thumbnail-BrH5VqpY.js` | 40 KB | 缩略图/预览卡片：图片占位、HTML `srcDoc` 缩略 iframe（`pointer-events-none absolute top-0 left-0 origin-top-left border-0 bg-white`）、表格/补丁/Markdown 紧凑渲染；图片缩略图 `size-full rounded-small object-cover border-0 border-overlay border-overlay-pure` |
| `imagePreviewButtonsClassName-BBMsMBvG.js` | 345 B | 图片预览对话框按钮类名字符串（原样复用） |
| `mediaBackgroundClassName-C_Eu_K0L.js` | — | 媒体背景类名映射：`auto:''`、`light:bg-media-preview-light`、`dark:bg-media-preview-dark`、`checkerboard:bg-default bg-[length:16px_16px] bg-[conic-gradient(...)]` |
| `PanelEmptyState-BWyqGZ7i.js` | 4.2 KB | 浏览器/面板空态结构（被 `BrowserPanel` 以 `Ka` 引用） |
| `autogrow-height-C4GuVzLx.js`（图片预览部分） | 95 KB | 全屏图片/视频预览框：`!bg-image-preview-backdrop`、`image-preview-image`、`data-testid="image-preview-viewport"`、缩放/上一张/下一张/复制/下载按钮与 `imagePreviewButtonsClassName` |
| `useProxiedImageSrc-CZHddhH8.js` | 8.3 KB | 代理媒体地址、私有附件 URL 规范化（`private-user-images.githubusercontent.com` → `github.com/user-attachments/assets/<uuid>`）、`useProxiedMediaSrc` 返回值 `{src, mediaType, loading, onError}` |

> 注意：`browser-mSo3F_VA.js` / `browser-BoI1BzKi.js` 是 `js-yaml` 的 `browser` 入口，与浏览器预览无关，未纳入。

## 2. 原版抽取结论

### 2.1 预览标签与 URL 校验（`browserPreview-B_Oc9nsP.js`）

- 标签前缀：`browser-preview-`；`toPreviewLabel(id) = 'browser-preview-' + id`；`getBrowserIdFromPreviewLabel(label)` 去前缀，空串返回 `null`。
- 输入归一化（`Ee`）：trim；为空返回 `''`；已有 `http(s)://`、`file:` 或任意 `scheme://` 原样保留；`::1[:port]` 前补 `http://` 并加方括号；主机是 localhost / `*.localhost` / `127.x.x.x` 时补 `http://`，否则补 `https://`。
- 校验（`De`）：

| 错误码 | 原版文案（逐字） |
|---|---|
| `invalid-url` | `This isn't a valid URL.` |
| `unsupported-scheme` | `Only http, https, and file URLs can open here.` |
| `unsupported-host` | `Host names can only use letters, numbers, dots, and hyphens.` |
| `credentials` | `URLs with a username or password can't open here.` |

- 企业策略/未审批错误判定：消息以 `was blocked by enterprise policy.` 或 `was not approved.` 结尾。
- `sanitizeBrowserUrlForPreview`：无效 URL 返回 `about:blank`；`[::1]` 归一为 `localhost`。
- 文件 URL 工具：Windows 盘符路径 → `file:///<Drive>/...`（各段 `encodeURIComponent`），`file://` 反解本地路径时拒绝 `//`、`\\\\` 前缀与 UNC host。

### 2.2 BrowserPanel 结构（`BrowserPanel-D_GV3D68.js`）

根节点：`<div className="flex h-full flex-col">`。

工具栏外层：`<div className="@container/browser-toolbar border-overlay border-overlay-b border-overlay-muted grid shrink-0 grid-cols-1">`；内部工具栏 `<div data-browser-toolbar className="col-start-1 row-start-1 flex min-h-11 min-w-0 flex-wrap items-center gap-2 px-2 py-1.5 [[data-browser-find-overlay]~&]:invisible">`。查找浮层带 `data-browser-find-overlay` 且位于工具栏前面（同网格单元，`col-start-1 row-start-1`），工具栏通过 `[[data-browser-find-overlay]~&]:invisible` 被隐藏。

工具栏子项顺序与文案：

1. 加载中 URL 占位：`<div className="min-w-24 flex-1 truncate rounded-compact bg-muted px-2.5 py-1 text-caption text-muted" data-selectable="true" title={url}>`
2. 后退按钮 `aria-label="Back"`
3. 前进按钮 `aria-label="Forward"`
4. 刷新按钮 `aria-label` 为 `Reload preview page`（空态）或 `Reload`
5. 地址栏 `<input type="text" placeholder="Enter a URL" aria-label="URL" autoComplete="off" autoCorrect="off" autoCapitalize="off" spellCheck={false}>`，class：`min-w-24 flex-1 appearance-none rounded-compact border-0 bg-muted px-2.5 py-1 text-caption text-default placeholder:text-control-placeholder focus:outline-2 focus:-outline-offset-1 focus:outline-borderColor-accent-emphasis`
6. 与 Agent 共享按钮：`data-testid="browser-shared-with-agent-toggle"`；未共享 `aria-label="Share browser tab with agent"` + `aria-pressed="false"`；共享后 `aria-label="Unshare browser tab from agent"` + `aria-pressed="true"`，显示勾选图标与文案 `Shared`（`text-success`）。提示文案：`The agent can read and interact with this tab. Click to unshare.` / `Share this browser tab so the agent can read and interact with it.`
7. 预览配色：`aria-label="Preview color scheme"`，两个选项 `Light preview theme` / `Dark preview theme`（原版只在已有 URL 且非空态时出现）
8. 浏览器选项菜单按钮 `aria-label="Browser options"`，菜单项：`Find in page`、`Zoom out`、`Zoom in`、`Reset to 100%`、`Hard reload`、`Open GitHub links in app`；缩放范围 75%–200%
9. Pick & Polish / Design 模式（依赖原生设计检查，桌面端特性；还原版未启用原生 inspector，文档记录于此）

错误条（`Zl`）：

```html
<div class="shrink-0 border-b border-danger-muted bg-danger-muted px-3 py-2 text-caption text-danger" data-selectable="true">
  <p class="break-words">{message}</p>
  <p>{recovery}</p>
</div>
```

导航失败恢复文案：`Check the address or use Back or Reload to recover.`

内容区：

- 外层 `@container flex min-h-0 flex-1 flex-col` → `flex min-h-0 min-w-0 flex-1 flex-col @min-[640px]:flex-row` → 视口 `relative min-h-0 min-w-0 flex-1`。
- 原生宿主 `<section aria-label="Browser preview content" className="absolute inset-0 bg-default" data-testid="browser-preview-native-host" data-browser-preview-id data-browser-preview-url>`；还原版以 `<iframe className="block size-full border-0">` 承载可预览 URL。
- 空态（`PanelEmptyState`）标题 `Browse the web`，描述 `Enter a URL in the address bar.`；组件结构：外层 `flex h-full items-center justify-center px-6`、内层 `flex flex-col items-center py-10 text-center`、标题 `mt-4 text-title-small font-semibold text-default`、描述 `mt-0.5 max-w-md text-balance text-body-ui text-muted`。
- Pick & Polish 空态：`Use Pick & Polish to refine your frontend` / `Enter a local dev URL, then press <kbd> to pick elements and polish them live.`
- 本地文件需 dev server：`data-testid="browser-preview-unsupported-local-file-state"`，标题 `This page needs a dev server`，描述 `This page loads server-root assets, which can't run from a local file. Run it with a dev server (for example Vite) to preview it.`（该文件路径下无服务器根资源时提示）
- 预览不可用：标题 `Preview unavailable`，描述 `Unable to open preview.`，按钮 `Open in browser`
- 被应用 UI 覆盖时的占位：`data-testid="browser-preview-covered-text-state"` → `Preview temporarily covered by app UI`
- 其他原版字符串：`Browser preview is only available in the desktop app.`、`Preview color scheme`、`Couldn't share browser tab`、`This browser tab is not attached to an active session.`、`Only local browser preview URLs can be shared with the agent.`、`Couldn't change page zoom`、`Page zoom is unavailable`、`Page zoom is unavailable.`

### 2.3 BrowserTabIcon（`BrowserTabIcon-B6XaEyNK.js`）

```tsx
const [failed, setFailed] = useState(null);
const proxied = useProxiedImageSrc(faviconPng ? undefined : faviconUrl);
const src = faviconPng ? `data:image/png;base64,${faviconPng}` : proxied;
const isFailed = src && failed?.url === src && failed.version === faviconVersion;
if (src && !isFailed) return <img src={src} alt="" className="size-4 rounded-[2px] object-contain" draggable={false} referrerPolicy="no-referrer" onError={...} />;
return fallbackIcon;
```

### 2.4 媒体文件预览（`BrowserPanel-D_GV3D68.js` 内）

- 公共容器：`relative flex min-h-0 flex-1 items-center justify-center overflow-hidden ${contentClassName}`。
- 图片：`<img src alt={filePath} style={{maxWidth:'90%',maxHeight:'90%'}} className="max-h-[90%] max-w-[90%] object-contain" data-testid="file-content-image">`；可叠加右上角复制图片按钮容器 `absolute top-2 right-2 z-10 flex h-7 items-center rounded-full border border-muted surface-floating px-1.5 shadow-floating-small`（`aria-label="Copy image"`）。
- 音频：`<audio controls preload="metadata" aria-label="Audio preview: ${filePath}" className="w-[90%]" data-testid="file-content-audio">`。
- 视频：自定义 `Video` 封装，`controls`、`max-h-[90%] max-w-[90%]`、`aria-label="Video preview: ${filePath}"`、`data-testid="file-content-video"`。
- 媒体预览背景选项：`Auto` / `Light` / `Dark` / `Checkerboard`，`role="radiogroup" aria-label="Preview background"`，色块 `size-4 shrink-0 rounded-full forced-color-adjust-none forced-colors:border-[CanvasText]`。
- 不可用文案：`Media previews are only available in the desktop app.`、`Media previews are not supported.`、`This image could not be previewed.`。
- 灯箱图片预览（`autogrow-height-C4GuVzLx.js`）：
  - 背景 `!bg-image-preview-backdrop`（`data-image-preview-transition-backdrop`）
  - 对话框 `data-image-preview-dialog` `data-open`，类名拼接 `imagePreviewButtonsClassName` 与 `!overflow-visible !transition-none !w-[calc(100vw-120px)] !max-w-[calc(100vw-120px)] !max-h-[calc(100vh-120px)]`
  - 视口 `data-testid="image-preview-viewport"`，类 `relative isolate size-full min-h-0`
  - 图片 `image-preview-image block size-full object-contain focus-visible:outline-2 focus-visible:outline-focus-default focus-visible:-outline-offset-2`，`draggable={false}`，`tabIndex={0}`
  - 底部工具条 `absolute left-1/2 flex -translate-x-1/2 items-center gap-1 rounded-full bg-image-preview-control/70 p-1 text-image-preview-control`
  - 关闭按钮 `!absolute rounded-full shadow-floating-small`，`aria-label="Close preview"`
  - 操作：`Copy image`、`Download`、`Download image`、`Previous image`/`Next image`（原版 `Previous ${label}`）、`Zoom in`、`Zoom out`、`Fit to window`、`${O}% zoom`；无障碍提示：`Scroll or drag to pan. Pinch or hold Control or Command while scrolling to zoom. Double-click to fit. Press + or - to zoom in or out, 0 to fit the window, or 1 for 100%. When zoomed in, use the arrow keys to pan.`
  - 视频预览：`Loading video…`、`Couldn't play this video.`、`Open in default app`，`data-testid="video-preview-background"`，视频类 `max-h-[calc(100vh-160px)] max-w-[calc(100vw-160px)] rounded-medium`。
  - 下载失败：`Couldn't download image` / `The image could not be saved. Please try again.` / `Couldn't download media` / `The media could not be saved. Please try again.`

### 2.5 Video 组件（`Video-BBnajs58.js`）

卸载清理：元素加入 WeakSet，微任务中若仍标记为脱离则 `pause()`、`removeAttribute('src')`、`load()`；`src` 变更时 `setAttribute('src', src)`，`src === undefined` 时 `removeAttribute('src')`。

### 2.6 缩略图（`Thumbnail-BrH5VqpY.js`）

- 图片缩略图：`imageShape` 计算尺寸；类 `checkerboard rounded-small shadow-[0_0_0_1px_var(--border-color-default)]`，有固定尺寸时 `size-full rounded-small object-cover border-0 border-overlay border-overlay-pure`，否则 `max-h-full max-w-full min-h-12 min-w-12 object-contain`；未加载完成加 `invisible`；外层 `flex size-full items-center justify-center p-2`。
- HTML 缩略 iframe：`title`、`srcDoc`、`sandbox=""`、`referrerPolicy="no-referrer"`、`tabIndex={-1}`、`aria-hidden="true"`、`pointer-events-none absolute top-0 left-0 origin-top-left border-0 bg-white`，宽高 `calc(100% / scale)` 与 `transform: scale(scale)`；外层 `absolute inset-0 overflow-hidden`，`data-html-preview="frame" | "fallback"`。
- 占位：图片 `my-2 flex h-24 items-center justify-center rounded-medium border border-muted bg-muted px-2 text-caption text-muted`；标题 `flex size-full flex-col px-3 pt-3` + `truncate text-body-ui font-semibold text-default`。
- 文件类型集合：`image | pdf | mermaid | diagram | chart | markdown | delimited | table | html | patch | word | spreadsheet | slides | office | plain | text | other | none`。

### 2.7 代理图片（`useProxiedImageSrc-CZHddhH8.js`）

- 私有附件地址重写：`https://private-user-images.githubusercontent.com/.../<uuid>.<ext>` → `https://github.com/user-attachments/assets/<uuid>`。
- 原版桌面端通过 `resolve_user_attachment` 命令解析视频/图片附件并代理；浏览器还原版无 Tauri 后端，直接返回规范化 URL。
- Hook 返回：`useProxiedImageSrc(src)`（字符串）与 `useProxiedMediaSrc(src, opts)`（`{src, mediaType, loading, onError}`）。

### 2.8 原生预览命令（桌面端，记录供对照）

`create_browser_preview`、`close_browser_preview`、`navigate_browser_preview_url`、`reload_browser_preview`、`get_browser_preview_history`、`navigate_browser_preview_history`、`get_browser_preview_page`、`read_browser_preview_page`、`wait_for_browser_preview_page_load`、`set_browser_preview_bounds`、`set_browser_preview_visibility`、`set_browser_preview_color_scheme`、`browser_preview_zoom`、`cancel_browser_preview_navigation`、`cleanup_orphaned_browser_previews`、`register_browser_preview_local_file`、`configure_browser_preview_find`、`start_browser_preview_inspect`、`stop_browser_preview_inspect`、`set_browser_preview_inspect_visuals`、`set_browser_preview_agent_access`、`run_browser_preview_agent_action`、`evaluate_browser_preview_javascript`、`highlight_browser_preview_element`、`reset_browser_preview_cursor`、`set_browser_preview_shortcut_bindings`、`set_browser_preview_transparent`、`update_browser_preview_github_links`、`probe_browser_use_node`、`probe_browser_use_extension`、`open_browser_use_extension_install_page`、`open_browser_page`。

这些依赖 Tauri 原生 webview。Web 还原版按本任务契约以 WebSocket 命令 `browser_list_tabs` / `browser_open_tab` / `browser_close_tab` / `browser_navigate` / `browser_history` 实现标签持久化与导航历史，并用 iframe 承载 `http(s)` 预览。

## 3. 原版 CSS 复用

`frontend/src/styles/original/` 的 Tailwind 产物已包含本领域所用工具类（`bg-default`、`bg-muted`、`rounded-compact`、`bg-image-preview-backdrop`、`image-preview-image`、`bg-media-preview-light/dark`、`text-image-preview-control`、`bg-done-muted`、`text-done`、`checkerboard`、`surface-floating`、`shadow-floating-small` 等），无需新增样式文件；所有组件严格沿用上表类名。

## 4. 还原文件清单

- `shared/src/domain/browser.ts`：类型、命令常量、URL 归一化/校验/文案、标签/历史纯函数。
- `backend/src/commands/browser.ts`：5 个浏览器命令，SQLite `records` 表 collection `browser_tabs` 持久化，变更广播 `browser_tabs_changed`。
- `frontend/src/features/browserPreview/`：`browserPreviewStore.ts`、`BrowserPanel.tsx`、`BrowserTabIcon.tsx`、`BrowserEmptyState.tsx`、`icons.tsx`、`index.ts`。
- `frontend/src/features/media/`：`Video.tsx`、`VideoPlayer.tsx`、`ImagePreview.tsx`、`Thumbnail.tsx`、`MediaGrid.tsx`、`MediaFilePreview.tsx`、`useProxiedImageSrc.ts`、`mediaBackground.ts`、`imagePreviewButtonsClassName.ts`、`icons.tsx`、`index.ts`。
