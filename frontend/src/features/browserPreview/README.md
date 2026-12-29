# features/browserPreview

原版浏览器预览面板：工具栏（后退/前进/刷新/地址栏/与 Agent 共享/预览配色/选项菜单/查找浮层）、错误条、空态与 iframe 预览宿主。

- 入口：`index.ts`
- `BrowserPanel.tsx`：面板结构、工具栏与内容区；`Enter a URL`、`Browse the web`、`This page needs a dev server`、`Preview unavailable` 等文案逐字取自 bundle。
- `BrowserTabIcon.tsx`：标签图标（`faviconPng` base64 或代理 URL，失败回退 `fallbackIcon`）。
- `BrowserEmptyState.tsx`：原版 `PanelEmptyState` 结构/class。
- `browserPreviewStore.ts`：标签状态、WS 命令调用（`browser_list_tabs` / `browser_open_tab` / `browser_close_tab` / `browser_navigate` / `browser_history`）与 `browser_tabs_changed` 事件同步。
- `icons.tsx`：本地 SVG 图标。

样式全部复用 `frontend/src/styles/original/` 的原版 CSS 类与变量，不新增 CSS。子系统文档见 `docs/subsystems/25-browser-media.md`。
