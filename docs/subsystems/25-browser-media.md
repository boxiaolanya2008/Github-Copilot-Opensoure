# 25 浏览器预览与媒体子系统

## 1. 职责

- 浏览器预览面板：多标签、地址栏导航、后退/前进/刷新、与 Agent 共享开关、预览配色、缩放选项、查找浮层、空态/错误条、iframe 预览或摘要卡。
- 媒体组件：图片/音频/视频文件预览、视频封装、全屏图片灯箱、缩略图、媒体网格、代理图片 URL 规范化、媒体预览背景。

## 2. 共享契约 `shared/src/domain/browser.ts`

### 2.1 命令（snake_case）

| 常量键 | 命令名 | 参数 | 返回 |
|---|---|---|---|
| `listTabs` | `browser_list_tabs` | `{}` | `{ tabs: BrowserTab[] }` |
| `openTab` | `browser_open_tab` | `{ url?, title?, faviconUrl? }` | `{ tab, tabs }` |
| `closeTab` | `browser_close_tab` | `{ id }` | `{ closed: true, tabs }` |
| `navigate` | `browser_navigate` | `{ id, url, title? }` | `{ tab, tabs }` |
| `history` | `browser_history` | `{ id, action?: 'back' \| 'forward' \| 'reload' }` | `{ tab, tabs, history, historyIndex, canGoBack, canGoForward }` |

错误：参数缺失 `error_code: invalid_params`；标签不存在 `not_found`（消息 `This browser tab is closed.`）；URL 非法 `invalid_url`（消息为原版文案，如 `This isn't a valid URL.`、`Only http, https, and file URLs can open here.`）。

### 2.2 数据模型 `BrowserTab`

`id`、`label`（`browser-preview-<id>`）、`title`、`url`、`faviconUrl`、`faviconPng`、`faviconVersion`、`loading`、`isSharedWithAgent`、`colorScheme`（`light | dark | system`）、`zoom`（0.75–2）、`history: BrowserHistoryEntry[]`、`historyIndex`、`createdAt`、`updatedAt`。

### 2.3 导出函数

- `toBrowserPreviewLabel(id)` / `getBrowserIdFromPreviewLabel(label)` / `browserIdFromUrlOrLabel(value)`
- `normalizeBrowserInput(input)`：原版 `Ee` 逻辑（保留已有 scheme、`::1` 补 `http://[::1]`、本地主机补 `http://`、其余补 `https://`）
- `validateBrowserUrl(url)`、`isValidBrowserUrl(url)`、`browserUrlErrorMessage(code)`、`checkBrowserInput(input)` → `{ ok, url?, message? }`
- `sanitizeBrowserUrlForPreview(url)`、`isPreviewableHttpUrl(url)`
- `isLocalHostname(url)`、`isLocalHostnameCandidate(host)`
- `sanitizeFilePathToFileUrl(path)`、`fileUrlToLocalPath(url)`
- `createBrowserTab(params)`、`deriveTitleFromUrl(url)`、`canGoBack(tab)`、`canGoForward(tab)`、`navigateBrowserTab(tab, url, title?)`、`applyBrowserHistoryAction(tab, action)`
- 常量：`BROWSER_PREVIEW_LABEL_PREFIX`、`BROWSER_URL_ERROR_MESSAGES`、`DEFAULT_BROWSER_ZOOM`、`BROWSER_ZOOM_MIN`、`BROWSER_ZOOM_MAX`、`BROWSER_LOCAL_HOST_SUFFIX`

## 3. 后端 `backend/src/commands/browser.ts`

`registerCommands(registry, { db, broadcast })`，存储：SQLite `records` 表，collection `browser_tabs`，`id` 为标签 id，`data` 为 `BrowserTab` JSON，`updated_at` 为 ISO 时间。所有变更广播 `{ type: 'browser_tabs_changed', tabs }`。

- `browser_open_tab`：可选 `url` 经 `checkBrowserInput` 归一化并校验；未带 URL 创建空标签。
- `browser_navigate`：归一化/校验 URL，截断前进历史并追加新历史项。
- `browser_history`：无 `action` 返回历史快照；`back`/`forward`/`reload` 更新 `url/title/historyIndex` 并持久化。
- `browser_close_tab`：删除记录，返回剩余标签。

## 4. 前端 `frontend/src/features/browserPreview/`

| 文件 | 导出 | 说明 |
|---|---|---|
| `browserPreviewStore.ts` | `browserPreviewStore`、`useBrowserPreviewState`、`getActiveBrowserTab`、`NAVIGATION_RECOVERY` | `createStore` 状态：`tabs/activeTabId/loading/initialized/online/error`；动作：`refreshTabs/openTab/closeTab/navigate/history/selectTab/updateTab/setZoom/setColorScheme/toggleSharedWithAgent/setError/reset`。RPC 失败时本地回退（`online=false`）并维护本地标签；监听 `browser_tabs_changed` 事件同步。 |
| `BrowserPanel.tsx` | `BrowserPanel({ browserId?, className?, onOpenInBrowser? })` | 原版 DOM/class：`@container/browser-toolbar` 工具栏（Back/Forward/Reload/地址栏/Shared/配色/Options、`data-browser-find-overlay` 查找浮层 `role="dialog"`）、错误条、`@container` 内容区。无标签或无 URL 渲染 `Browse the web` 空态；`file:` URL 渲染 `This page needs a dev server`；`http(s)` 在 `browser-preview-native-host` section 中渲染 iframe；失败显示 `Preview unavailable` + `Open in browser`。不渲染原版 bundle 中不存在的标签条文案。 |
| `BrowserTabIcon.tsx` | `BrowserTabIcon({ faviconUrl, faviconPng, faviconVersion, fallbackIcon })` | 原版逻辑：base64 PNG 或代理 URL，`className="size-4 rounded-[2px] object-contain"`，失败回退。 |
| `BrowserEmptyState.tsx` | `BrowserEmptyState({ title, description, icon, action, animateIcon, size })` | 复刻原版 `PanelEmptyState` 结构/class，支持 `animateIcon`（`browser-empty-icon-float`）。 |
| `icons.tsx` | 图标组件 | 本地 SVG 图标（Back/Forward/Reload/Close/Plus/ShareAgent/Check/Sun/Moon/Globe/Options/Search/BrowserDefault）。 |
| `README.md` | 模块说明 | 文件清单与职责。 |
| `index.ts` | 统一导出 | — |

工具栏与原版一致的英文文案：`Enter a URL`、`URL`、`Back`、`Forward`、`Reload`、`Reload preview page`、`Share browser tab with agent`、`Unshare browser tab from agent`、`Shared`、`Preview color scheme`、`Light preview theme`、`Dark preview theme`、`Browser options`、`Find in page`、`Previous match`、`Next match`、`Close find`、`Zoom out`、`Zoom in`、`Reset to 100%`、`Hard reload`、`Open GitHub links in app`、`Browse the web`、`Enter a URL in the address bar.`、`This page needs a dev server`、`Preview unavailable`、`Unable to open preview.`、`Open in browser`、`Check the address or use Back or Reload to recover.`

## 5. 前端 `frontend/src/features/media/`

| 文件 | 导出 | 说明 |
|---|---|---|
| `Video.tsx` | `Video`（forwardRef） | 原版卸载清理与 `src` 属性同步语义。 |
| `VideoPlayer.tsx` | `VideoPlayer({ src, name?, controls?, autoPlay?, loop?, muted?, className?, onOpenInDefaultApp? })` | `data-testid="video-preview-background"`，加载失败显示 `Couldn't play this video.` 与 `Open in default app`；视频类 `max-h-[calc(100vh-160px)] max-w-[calc(100vw-160px)] rounded-medium`。 |
| `ImagePreview.tsx` | `ImagePreview({ open, src, name?, alt?, onOpenChange, onCopyImage?, onDownload?, onOpenInDefaultApp?, onPrevious?, onNext?, hasPrevious?, hasNext? })` | Portal 灯箱：`!bg-image-preview-backdrop`、`data-image-preview-dialog`、`data-testid="image-preview-viewport"`、`image-preview-image`、`imagePreviewButtonsClassName`；缩放 25%–400%（`Zoom out`/`Zoom in`/`${percent}% zoom`）、`Close preview`、`Copy image`、`Download`、`Previous ${label}`/`Next ${label}`、`Open in default app`；sr-only 操作说明；键盘 Esc/←/→/+/−/0/1，双击图片适应窗口。 |
| `Thumbnail.tsx` | `Thumbnail({ src?, alt?, kind?, width?, height?, eager?, className?, fallback?, onClick? })` | 图像缩略图 `checkerboard rounded-small shadow-[0_0_0_1px_var(--border-color-default)]` + `object-cover`；视频显示播放徽标；加载失败回退 `fallback`。 |
| `MediaGrid.tsx` | `MediaGrid({ items, className?, emptyState?, onSelect? })` | 自适应网格 `grid-cols-[repeat(auto-fill,minmax(9rem,1fr))]`；图片点击打开 `ImagePreview` 并支持上一张/下一张；空态 `No media`。 |
| `MediaFilePreview.tsx` | `MediaFilePreview({ kind, src, filePath, onError?, contentClassName?, overlay? })`、`ImageFilePreview({ src, filePath, onCopyImage? })` | 对应原版 `file-content-image/audio/video` 节点与 `data-testid`；音频 `w-[90%]`、图片/视频 `max-h-[90%] max-w-[90%]`。 |
| `useProxiedImageSrc.ts` | `resolveUserAttachmentUrl`、`getProxiedImageSrc`、`useProxiedImageSrc`、`useProxiedMediaSrc` | 重写 `private-user-images.githubusercontent.com` 附件 URL；浏览器端无 Tauri 代理时直接返回。 |
| `mediaBackground.ts` | `MEDIA_BACKGROUND_OPTIONS`、`MEDIA_BACKGROUND_SWATCH_CLASS`、`getMediaBackgroundOption`、`getMediaBackgroundClassName` | 原版 `Auto/Light/Dark/Checkerboard` 四项与类名映射。 |
| `imagePreviewButtonsClassName.ts` | `imagePreviewButtonsClassName` | 原样复制的按钮样式字符串。 |
| `icons.tsx` | 图标组件 | 本地 SVG 图标。 |
| `README.md` | 模块说明 | 文件清单与职责。 |
| `index.ts` | 统一导出 | — |

## 6. 依赖与边界

- 仅依赖 `@shared/domain/browser`、`@/protocol/client`、`@/lib/store`、`@/features/media`（`BrowserTabIcon` 内部使用 `useProxiedImageSrc`）及 React。
- 不依赖 `components/ui`（由 redo-40 维护），不修改原版 CSS 文件。
- 与工作区/标签条（redo-11 WorkspaceView）集成方式：在面板位置渲染 `<BrowserPanel />` 即可；`frontend/src/features/browserPreview/BrowserPanel.tsx` 自带可选标签条，传 `showTabs={false}` 可还原原版单标签面板结构。
- 文件预览（redo-17 viewers）可按扩展名选用 `MediaFilePreview` / `ImageFilePreview`。

## 7. 验证

- `npx tsc --noEmit -p shared`：本领域无错误。
- `npx tsc --noEmit -p backend`：本领域无错误。
- `npx tsc --noEmit -p frontend`：本领域无错误。
- 后端冒烟（临时端口 7819 + `DB_PATH=:memory:`）：`browser_list_tabs` → `browser_open_tab {url:'example.com'}` 归一为 `https://example.com`、label `browser-preview-...`；`browser_navigate ftp://x` 返回 `error_code=invalid_url` 与原版消息；`browser_navigate` 追加历史；`browser_history back/forward` 切换；`browser_close_tab` 后列表为空。
