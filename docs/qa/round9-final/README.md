# docs/qa/round9-final — 第九轮视觉终验采集（R9-D-04）

只读源码的视觉终验证据：种子脚本、CDP 采集脚本、`report.json` 与截图。逐项结论、源码证据、残余差异与未覆盖项在
`docs/research/97-visual-final.md`，子系统说明在 `docs/subsystems/97-visual-final.md`。

采集对象：master `659a9ee` 的只读 `git archive` 快照（已包含第九轮全部 A/B/C/D 合并与第十轮 R10-01…R10-07 合并）。
截图均为 1600×1000 Edge headless 截图（`pulls-1180.png` 为 1180×900）；后端为 QA 临时 SQLite（`<tmp>/r9finalqa`），
GitHub / 模型端点为本脚本自带 mock，不访问外网，也不触碰仓库 `backend/data/app.db`。

## Screenshots

| File | Route / action | Notes |
|---|---|---|
| `signin-light.png` | `/sign-in`（无账号库） | 440px 品牌卡片、Octocat 32px、可见 h1 `Sign in to GitHub`、主 CTA `Sign in with device code`、波浪背景、`Other sign-in options` 折叠 |
| `signin-dark.png` | `/sign-in`（prefers-color-scheme: dark） | `html[data-theme-tone="dark"]` |
| `signin-more-options.png` | 展开 `Other sign-in options` | 浏览器登录、企业云、Cloud sign-in 收在次要区域 |
| `device-code.png` | 点击主 CTA → mock GitHub 设备码 | `ABCD-1234`、三步 Copy code / Open GitHub / Authorize、状态 `Copying code to clipboard…`（headless 剪贴板被拒） |
| `settings-sidebar.png` | `/settings` | 22 行 h-8、图标 16px、gap-2、组内 34px / 跨组 40px |
| `model-provider-form.png` | Settings → Model providers → Add provider | Display name 与 provider Select top/height 差 0/0、间距 16px；描述移出网格 |
| `model-catalog-dialog.png` | 点击 Refresh catalog | 5/5 全选、Search models…、Select all / Clear all / Cancel / Add selected models |
| `model-catalog-filtered.png` | 搜索 `mini` | 2 项（gpt-4o-mini、o3-mini） |
| `model-catalog-cleared.png` | 过滤态 Clear all | 可见 2 项取消（计数 3 of 5） |
| `status-bar-context.png` | 会话页点圆环 | `status-context-popover`：`Context 1% 128K`（种子无 token usage） |
| `status-bar-model-menu.png` | 会话页点模型按钮 | 一级菜单：Model / Effort / Context |
| `status-bar-model-submenu.png` | 点一级 `Model` | 搜索框 `Search models` + 4 个 menuitemradio（✓ gpt-4o-mini） |
| `chat.png` | `/chats/sess_r9_chat` | 状态栏、消息行、输入栏、黑色圆形发送按钮 |
| `chat-tools-expanded.png` | 展开工具分组 + List dir + Create | 目录树 11 节点、`Create index.html +93`、元信息与单一复制控件 |
| `chat-scrolled-up.png` | `/chats/sess_r9_scroll` 向上滚动后 | 滚轮后 scrollTop 2400 不回顶，显示 `Scroll to bottom` 圆按钮 |
| `composer-library.png` | 深链会话输入 `@` | Library 弹出但 0 项（`No results found.`，无 active workspace） |
| `composer-library-workspace.png` | 先访问工作区再 SPA 进会话输入 `@` | 11 项含文件夹与 css/ts/image/json/md 类型图标、自定义滚动条 |
| `pulls.png` | `/pulls`（1600×1000） | 头部 Create 按钮、搜索框与 Open/Closed/Merged/All 页签分区无重叠 |
| `pulls-1180.png` | `/pulls`（1180×900） | 搜索框 661px、页签 199px、间隙 8px、无溢出 |

## Reports

| File | Content |
|---|---|
| `report.json` | `commit`、`servers`、`checks.signIn`（登录/设备码）、`checks.main`（侧栏、provider 表单、目录对话框、会话、状态栏弹层/菜单/子菜单、动画、目录树/Create、输入栏、Library 深链与工作区、滚动、PR 列表 1600/1180 与页签切换）、`consoleErrors`（五阶段均为空） |

## Capture commands

```bash
# 1) 种子（可选，采集脚本会自动调用；只写 <qaDir>）
node docs/qa/round9-final/seed-round9.mjs "C:/Users/<user>/AppData/Local/Temp/r9finalqa"

# 2) 一键采集（自启动 mock GitHub 7990 / mock LLM 7991 / backend 7931+7932 / Vite 5461+5462 / headless Edge）
node docs/qa/round9-final/capture-round9-final.mjs docs/qa/round9-final

# 3) 对只读快照采集并写入 commit 号
QA_REPO_ROOT="C:/Users/<user>/AppData/Local/Temp/r9snapshot" QA_COMMIT=659a9ee \
QA_DIR="C:/Users/<user>/AppData/Local/Temp/r9finalqa" \
node docs/qa/round9-final/capture-round9-final.mjs <outDir>
```

`seed-round9.mjs` 写入：

- `qa.db`：账号 `acct_r9_qa`（qa-viewer）；工作区 `ws_r9_1t` → `<qaDir>/1t-code`（`README.md`、`package.json`、`tsconfig.json`、`src/app.ts`、`src/features/parser.ts`、`src/styles/app.css`、`assets/logo.png`）；provider `prov_r9_qa`（openai，baseUrl `http://127.0.0.1:7991/v1`，4 个模型）。
- `sess_r9_chat`：9 条消息（user、thought 20s、list_dir 嵌套路径、view、bash、write index.html 93 行、含单换行与连续空行的 assistant 文本、edit、assistant 文本）。
- `sess_r9_scroll`：60 条交替 user/assistant 文本，用于滚轮回顶检查。
- `qa-noaccount.db`：同结构但不含账号，用于渲染 `/sign-in` 与设备码流程。

## Known limitations

- 用户图 1–16 原图不在仓库中，见 `docs/research/97-visual-final.md` §4。
- headless Edge 偶发 `Input.dispatchMouseEvent` / `Page.captureScreenshot` 超时，且 rAF 要等绘制帧：滚动用页面内 `WheelEvent` + `scrollBy`，动画在截图后补测 `1fr`；`CDP timeout` 仅出现在采集日志。
- headless 剪贴板被拒，设备码未采到 Open GitHub / 等待授权 / 授权完成状态。
- 真实 Electron 桌面窗口未启动，标题栏双击为源码 + `tests/r9c-titlebar.test.ts` 证据。
