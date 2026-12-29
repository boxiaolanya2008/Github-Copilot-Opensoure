# features/home — 首页

首页 `/` 的原版 HomeView 还原：Invertocat 静态标识、首页 composer 槽位、壁纸层、页脚、可选横幅与 onboarding 清单。

## 文件

- `HomeView.tsx` — 根视图（`data-home-view`、`data-home-scroll-container`、`data-home-prompt-container`），测量 Invertocat 相对 composer 的位置，读取 `appearance.wallpaper.selection` 壁纸，复用 `MessageComposer surface="home"`，挂载 `HomeWorkSections` 与页脚。
- `HomeOnboardingChecklist.tsx` — “Get started” 清单：真实完成状态、进度条、Completed 折叠、Dismiss（`home-onboarding-checklist-dismissed`，关闭时提示 `Checklist hidden` / `You can restore it anytime from settings.` + `Open settings`）。
- `HomeWorkSections.tsx` — 首页真实数据区：快捷操作与 Recent / Sessions / Workspaces / Repositories 四个区块。
- `homeData.ts` — `useHomeData`：从 session/workspace/repository/account store 与 `recent-items` 汇总真实数据。
- `HomeSectionHeader.tsx` — 区块标题原语（label / description / action / count / wrapActions）。
- `HomeBanners.tsx` — 横幅基座、Slack MCP 推荐、模型促销样式。
- `icons.tsx` — 内联 SVG 图标。

## 边界

- 无假数据：空态显示真实空文案；未登录 GitHub 时 Repositories 区块引导去 Settings。
- 页面组件 `frontend/src/pages/HomePage.tsx` 直接渲染 `HomeView`。
