# 67 — 账户菜单（Account Menu）调研

> 来源（只读数据）：`github-app-no-soure/files/github-exe-extracted/assets/`
> 主要切片：`App-CadoFbyw.js`（侧栏底部 `SidebarUserFooterRow`（`I8`）、`zie` 页脚组合、`rse` 用户菜单弹层）、`sidebarStore-B3Txerv4.js`、`store-BUnuLOjE.js`（`Share feedback` 引用）。
> 样式：`App-qt0aIhk0.css`、`styles/original/app-sidebar.css`、`styles/original/sidebar-section.css`、`styles/original/app-base.part1.css`（`.surface-floating` / `.z-context-menu` / `.z-raised`）、`styles/original/github-theme.part1.css`（深色主题浮层）。
> 重建实现：`frontend/src/features/accountMenu/AccountMenu.tsx`、`CloudAccountSection.tsx`；`frontend/src/features/auth/AccountSwitcherMenu.tsx`；只读接入：`frontend/src/shell/SidebarFooter.tsx`。
> 修复：R7-02（截图 #16：侧栏底部账户菜单向下展开被裁剪/滚出屏幕）。

## 1. 原版依据

### 1.1 侧栏底部（`App-CadoFbyw.js`）

- `SidebarUserFooterRow`（`I8.displayName = 'SidebarUserFooterRow'`）：触发按钮
  `flex h-7 w-full items-center gap-2 rounded-medium px-1 text-left text-body-ui text-default transition-colors hover:bg-control-transparent-hover outline-focus-default focus:z-raised focus-visible:outline-2 focus-visible:-outline-offset-1`，
  内含 `Avatar`（`size: 20`）与截断用户名 `span.min-w-0.flex-1.truncate`。
- `zie`（页脚组合）：
  - 用户行 `aria-label="${userName}, open user menu"`；
  - 右侧图标按钮（Share feedback、Settings，`variant: invisible`、`size: small`、图标 `size: 16`）；
  - 外层 `<nav data-sidebar-footer="" aria-label="User profile and settings" className="shrink-0 pl-2 pr-3 pb-2">`，内层 `div.group.flex.items-center.gap-0`。
- 用户菜单调用：`<rse user={v} projectId={Mt} activeAccountId={r} side="top" align="start" sideOffset={4} availableUpdate={kt} trigger={i} />`。
  **`side: "top"` 明确向上展开，`align: "start"` 与触发按钮左对齐，`sideOffset: 4`。**

### 1.2 用户菜单弹层（`rse`，`App-CadoFbyw.js`）

- 容器：`SettingsMenu/Popover`（Base UI `Root` + `Trigger` + `Positioner` + `Popup`），**通过 Positioner 渲染到 body 下的独立层**，不受侧栏滚动容器裁剪。
- `Popup` 属性：`align={align}`、`side={side}`、`sideOffset={sideOffset}`、`className="w-[248px] min-w-[248px] max-w-[248px]"`。
- 内容顺序：
  - 账户头部 `data-testid="user-menu-account"`：`Avatar size 28`、`@login`（`text-caption leading-[18px] font-semibold text-default`）、用量/状态行（`text-caption leading-[18px] text-muted`）；
  - `Manage accounts`（`icon: y_`，子菜单内宽 `w-[248px] min-w-[248px] max-w-[248px]`）；
  - `Manage sessions`（`icon: cg`）;
  - `Theme` 子菜单（`icon: Eg`，`side: "right"`）与 `Open themes settings`（`icon: Nh`）；
  - `Keyboard shortcuts`（`icon: v_`）；
  - 更新提示条（`View release` / `Restart to update`，`variant: accent`）；
  - `Health check`（`icon: x_`）、`What's new`（`icon: pg`）、`About`（`icon: Zg`）、`Help center`（`icon: Wh`）；
  - 分隔线后 `Sign out`（`variant: danger`，`icon: Bg`）。
- 菜单项在 Base UI 中通过 `icon` 属性渲染左侧 16px 图标，宽度固定 248px。

### 1.3 样式（`styles/original/app-sidebar.css`、`sidebar-section.css`）

- `app-sidebar.css`：`[data-sidebar-row]` 行样式、`[data-sidebar-scroll-mask]` 渐变遮罩、`[data-sidebar-scroll-fade-size]`，**未定义 `data-sidebar-footer` 的本地下拉定位样式**；原版方向完全由弹层的 `side="top"` 决定。
- `sidebar-section.css`：仅含 `._rawContent_tihso_16 .rich-composer-paragraph:has(>br[data-lexical-managed-linebreak])`（与账户菜单无关）。
- `app-base.part1.css`：`.surface-floating { background-color: var(--background-color-floating) }`、`.z-context-menu { z-index: var(--z-index-context-menu) }`、`.z-raised { z-index: var(--z-index-raised) }`；`github-theme.part1.css` 对 `.surface-floating` 深色主题覆盖。

## 2. 重建现状与问题

- `AccountMenu.tsx` 旧实现：弹层 `absolute top-full z-context-menu mt-1 w-[300px]`，相对触发容器向下展开（`top-full`）。侧栏底部空间不足时菜单向下溢出，被外层/视口裁剪（截图 #16）。
- 宽度 300px 与原版 248px 不一致；账户头部 32px 头像、`text-body-ui` 与原文 `text-caption leading-[18px]` 不一致；菜单项无左侧图标。
- 触发按钮为 `px-2 py-1.5` + 24px 头像，与原版 `h-7 px-1` + 20px 头像不一致。
- `AccountSwitcherMenu.tsx`（`features/auth`）同样使用 `absolute top-full`，存在向下展开问题。
- `CloudAccountSection.tsx` 无下拉弹层（仅内联按钮与内联展开 `CloudBrowserLogin`），不涉及方向问题。

## 3. 修复方案（R7-02）

1. `AccountMenu`：
   - 弹层改为 `createPortal(..., document.body)` + `position: fixed`（`left` + 优先 `bottom`），以触发按钮 `getBoundingClientRect()` 定位到按钮上方 `4px`，`align="start"` 左对齐、`align="end"` 右对齐；左右夹取到视口内（8px 边距）。
   - 向上空间不足且下方空间足够时自动翻转到按钮下方；`resize` 与捕获阶段 `scroll` 时重算位置；菜单首次渲染用 `visibility: hidden` 避免闪烁。
   - 宽度对齐原版 `w-[248px] min-w-[248px] max-w-[248px]`；`data-side="top"`、`data-align` 标记；保留 `data-testid="account-menu"`，账户头部对齐 `data-testid="user-menu-account"`（同时保留 `data-account-menu-github`）。
   - 触发按钮对齐原版：`h-7 px-1 gap-2`、`hover:bg-control-transparent-hover`、20px 头像、`aria-label="@login, open user menu"`。
   - 菜单项补齐左侧 16px 图标（Sign in/Sign in with GitHub in browser/Get started → `ArrowUpRightIcon`，Set up Copilot → `PlusIcon`，Manage accounts → `SettingsIcon`，Sign out → `CloseIcon`）；已登录 Sign out of GitHub 使用 `danger` 变体并与上方分隔。
   - 点击外部判定同时检查触发容器与 portal 菜单，避免 portal 内点击被误判关闭。
2. `AccountSwitcherMenu`：同样改为 `createPortal` + `fixed` 向上定位（`w-[280px]`，`data-side="top"`，越界夹取与空间不足翻转，外部点击同时检查 portal）。
3. 导出 API 不变：`AccountMenuProps`、`CloudAccountSectionProps`、`AccountSwitcherMenuProps` 类型与默认值保持兼容。

## 4. 差异说明

- 原版菜单项包含 Theme 子菜单、Keyboard shortcuts、Health check、What's new、About、Help center、更新提示等（由命令系统与 `availableUpdate` 驱动）；重建项目尚无对应命令/状态，保留现有业务项（Cloud account 区块、Sign in/Sign out、Set up Copilot、Get started、Manage accounts、Sign out of GitHub），仅按原版补齐结构与图标。
- 原版使用 Base UI Positioner（自动翻转/避让）；重建项目无该依赖，以 `createPortal` + `fixed` 手动实现等价的上方锚定、视口夹取与空间不足翻转。
- `CloudAccountSection` 为设置页区块，无弹层，未改动行为。
