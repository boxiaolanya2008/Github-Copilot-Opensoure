# 58 — 第五轮视觉 QA：斜杠命令菜单、工具卡片与底部 Composer（R5-19）

本文件是第五轮（R5-19）的视觉 QA 记录：针对用户截图 #11（`/` 命令菜单重叠）与 #12（`View .` / `list_dir` / `Create index.html`
工具卡片与底部 composer 遮挡），给出对照原版 bundle 字符串与源码的 QA 清单与期望、基于真实后端 RPC 的实测截图与 DOM 测量、
通过项/失败项与仍未覆盖的内容。截图、种子脚本、采集脚本与原始 DOM 报告位于 `docs/qa/round5/`。

> 用户截图 #11 / #12 来自主对话，并未随仓库保存；本文件按任务描述复述其内容，不把推断当作截图实测。
> 本任务**不修改** `frontend/`、`backend/`、`shared/` 下任何源码，只记录当前分支基线的真实表现。

## 1. 采集环境与方法

- 被测代码：分支 `feat/r5-19-visual-qa5`，基线 `acd8f38`（= 任务开始时的 `master`）。
- 数据注入（不修改主仓库源码）：
  - `docs/qa/round5/seed-round5.mjs` 在临时目录 `C:/Users/31702/AppData/Local/Temp/r5qa` 创建示例工作区
    （`README.md`、`src/app.ts`）与临时 SQLite 库 `qa.db`，向 `records` 表写入 1 个假 GitHub 账户
    （`acct_r5_qa` / `@qa-viewer`，占位 token）、1 个工作区（`ws_r5_qa`，指向示例工作区）与 1 个会话
    `sess_r5_tools`：
    - 6 轮填充问答（让时间线超出视口，可滚动）；
    - 用户消息 `Inspect this folder and create a landing page at index.html.`；
    - 思考消息（`kind: 'thought'`，`durationMs: 1800`）；
    - 工具调用 `view`，参数 `{ "path": "." }`，结果 `README.md\nsrc/\n`；
    - 工具调用 `list_dir`，参数 `{ "path": "." }`，结果同上；
    - 工具调用 `write`，参数 `{ "file_path": "index.html", "content": "<!doctype html>…" }`，结果 `Created index.html`；
    - 助手文本 `Created \`index.html\` with a minimal landing page.`。
  - 前端通过真实 `get_session_state` / `list_session_messages` / `list_sessions` / `workspaces.*` RPC 读取这些数据，
    卡片组件本身未被 mock 或替换。没有配置 LLM provider，因此对话页底部固定显示
    `No model provider configured. Add an API key in Settings → Model providers.` 提示条（真实空配置状态）。
- 服务与端口（避开主仓库 5173/7801）：
  - 后端：`PORT=7804 DB_PATH="C:/Users/31702/AppData/Local/Temp/r5qa/qa.db" GITHUB_OAUTH_CLIENT_ID=qa-placeholder-client-id GITHUB_OAUTH_CLIENT_SECRET=qa-placeholder-secret npx tsx backend/src/index.ts`。
  - 前端：`cd frontend && BACKEND_PORT=7804 npx vite --port 5183 --strictPort`。
- 截图：Edge headless（`--headless=new`）1600×1000，CDP 驱动（`docs/qa/round5/capture-round5.mjs`，Node 24 全局
  `WebSocket`，无新增依赖），记录 `Runtime.exceptionThrown` 与 `console.error`。两个阶段（`new-slash`、`chat-tools`）
  控制台错误均为 0 条（见 `report.json` 的 `consoleErrors`）。
- 输入注入：在 `/new` 与对话页通过 CDP 用原生 `HTMLTextAreaElement.value` setter 写入 `/`、`/mo`、`/rev` 并派发
  `input` 事件，触发真实的 React 受控输入与菜单渲染；按 Enter 使用合成 `keydown` 事件验证键盘选择。
- Electron 桌面外壳：**未覆盖**。本分支基线上没有 Electron 壳（无 `scripts/desktop.mjs`、无 electron 依赖，
  `node_modules` 只有 `electron-to-chromium`）。远端存在 `feat/r5-16-desktop-dev-scripts`（R5-16，开发启动器把桌面设为
  默认），但该启动器依赖壳任务提供的 `scripts/desktop.mjs`，且未合入本基线；本轮没有验证 Electron 窗口启动或默认
  桌面运行时，全部截图均为浏览器（Edge headless）模式。

## 2. 原版 bundle 依据（期望来源）

### 2.1 斜杠命令菜单（原版 rich composer typeahead）

- 命令注册表在 `assets/useWebSocketTransport-B_zITPWP.js`：条目形如
  `{ id: 'review', command: '/review', label: 'Run code review', description: 'Review changes in the current session. ', action, keywords }`；
  重建端 `frontend/src/features/composer/slashCommands.ts` 的命令/描述取自该注册表。
- 弹出菜单实现在 `assets/CopilotRefStatusProvider-DFnc2lLY.js`：
  - 锚定编辑器，`align: 'start'`、`side: 'top'`（`anchor-bottom` 时为 `bottom`）、`positionMethod: 'fixed'`、
    `collisionAvoidance: { side: 'flip', align: 'shift', fallbackAxisSide: 'none' }`；
  - 弹层带 `data-rich-composer-typeahead-menu`，类名含 `!max-w-[calc(100vw-1rem)] max-h-(--available-height)`（高度受
    可用空间约束，超出时内部滚动），宽度条件为 `w-[220px]` 或调用方传入宽度；
  - 内部列表 `role="listbox"`（带 `aria-label`、`aria-controls`/`aria-activedescendant`），选项为
    `role="option"`、`data-typeahead-option-index`、`aria-selected`，选项行内边距 `px-2.5 py-1.5`，高亮用
    `bg-control-transparent-hover`，选中态 `aria-selected`。
- 期望：每个选项的命令名与描述完整落在自身行高度内，行与行不重叠；菜单高度受可用高度约束时内部滚动；菜单浮在
  composer 上方（有间距、不遮挡输入框），不被侧栏或容器裁剪；过滤后列表收敛且同样不重叠；键盘上下箭头/Enter 可用。

### 2.2 工具卡片标题与原版规则

- `assets/useWebSocketTransport-B_zITPWP.js` 的 `Yme(e, t)` 决定工具标题：
  - `view` / `read`：`View ${dme(path)}`，其中 `dme(p) = p.split('/').pop() || p`（取 basename；路径为 `.` 时就是 `View .`）；
  - `edit` / `str_replace_editor` / `create` / `write`：先得 `Edit ${basename}`，再由 `d5e` 在 `file-create` 卡片上把
    `Edit ` 前缀替换为 `Create `（得到 `Create index.html`）；
  - `bash` / `powershell`：`description` 或 `Running command`；`glob` / `rg` / `grep` / `search`：`Search "pattern"`；
  - 其它未知工具（含字面量 `list_dir`，bundle 中无该工具的内置规则）：回退到 `pa(...).label` → `Vme(name)`，把
    `_`/`-` 替换为空格并把首词首字母大写，因此 `list_dir` 的原版期望标题是 **`List dir`**（通用卡片），不是原样
    `list_dir`，也不是 `View .`。
- 对话布局：原版 conversation chunk `useConversationTaskOpener-Bff7rtj7.js` 中状态区类名同样是
  `conversation-status-area pointer-events-auto mx-auto w-full max-w-[800px] … pl-5`，composer/提示条覆盖在对话滚动区
  底部（`pointer-events-auto` 会拦截指针事件）；原版另有 `--conversation-composer-scrollbar-inset` 等滚动条/覆盖层
  变量。期望：展开靠近底部的工具卡片时，卡片内容仍可读、可点击，不被 composer / 提示条遮挡（展开后对话应保持
  卡片在 composer 上方可见，或预留随内容/覆盖层变化的空间）。

## 3. 截图清单与实测观察

全部截图位于 `docs/qa/round5/`（1600×1000）；DOM 测量原始数据见 `docs/qa/round5/report.json`。

| 截图 | 路由 / 操作 | 实测观察 | 结论 |
|---|---|---|---|
| `slash-menu-new.png` | `/new`，输入 `/` | 42 个选项（home 面过滤）；菜单 rect (558,8)–(1322,465)，764×457，`position: fixed`、`z-index: 80`，`role="listbox"`、`aria-label="Slash commands"`，底部距 composer 顶（y=468）4px；**每行实际高 28px，而内容高 42px（命令 22 + 描述 20）**，42/42 行内容溢出，41 处相邻行重叠——下一行命令名压在上一行描述上，整屏文字互相叠压 | **失败（复现 #11）** |
| `slash-menu-filter-mo.png` | `/new`，输入 `/mo` | 6 个选项（`/remote` `/memory` `/interactive` `/plan` `/model` `/models`）；菜单 764×326（未被可用高度压缩），行高 50px，0 行溢出、0 处相邻行重叠；标题与描述上下排列清晰 | 通过（反证：仅高度受限时出现重叠） |
| `slash-menu-chat.png` | `/chats/sess_r5_tools`，输入 `/` | 59 个选项（chat 面）；菜单 (561,8)–(1315,924)，754×916，底边距 composer 顶（y=927）3px；59/59 行溢出，58 处相邻行重叠，菜单几乎占满视口且文字严重叠压 | **失败（复现 #11）** |
| `tools-collapsed-bottom.png` | `/chats/sess_r5_tools` 滚动到底部（折叠态） | 时间线 `View .`、`View .`、`Create index.html +12` 三张卡片；末卡 rect y=687..707，composer 区域顶 y=873（composer 输入框 y=927..970），底部占位 `conversation-bottom-spacer` 高 184px（y=816..1000）；末卡底边距覆盖区顶 166px，无重叠 | 通过（折叠态不遮挡） |
| `tool-view-dot-expanded.png` | 滚动到底部后展开 `View .`（`view` 工具） | `view-tool-call` / `file-read`；卡片 y=647..831（高 184），显示路径 `.`、`2 lines`、`README.md`/`src/`、`Started/Lines/Output` 元信息；与 composer 区域（顶 873）重叠 0px | 通过 |
| `tool-create-expanded.png` | 保持 scrollTop=432 不动，展开底部 `Create index.html` | `edit-tool-call` / `file-create`；卡片 y=851..1286（高 435），composer 区域 y=873..1000 → 与覆盖区重叠 **127px（= 覆盖区全高）**，卡片有 413px 落在覆盖区顶以下，文件内容中段被 `No model provider…` 提示条（873..916）、composer（927..970）和状态行盖住，截图可见 `<!doctype html>` 等内容从提示条/输入框后面露出；`body.scrollHeight` 由 1388 增到 1967，但 `scrollTop` 保持 432，未自动滚动 | **失败（复现 #12 遮挡）** |
| `tool-create-expanded-bottom.png` | 手动滚到底部（scrollTop=1011） | 卡片 y=272..707，完整可见，与 composer 区域重叠 0px；内容：`index.html`、`+12 -0`、12 行 HTML 带 `+` 前缀、`Output Created index.html`、`Started` 等 | 通过（手动滚动可绕开） |
| `tool-list-dir-expanded.png` | 展开 `list_dir` 对应的第二张卡片并滚动到它 | 第二张卡片以 `view-tool-call` 渲染，标签 `View .`（与上一条 `view` 卡片外观完全相同），展开内容与 `view .` 相同（路径 `.`、2 lines、README.md/src/、Output）；既不是用户截图中的原样 `list_dir`，也不是原版期望的通用卡片 `List dir`。此时下方仍展开的 `Create index.html` 卡片被底部提示条与 composer 盖住（`<main>`、`</body>` 等内容在提示条/输入框后露出），再次印证遮挡 | 偏差（见 §5） |

## 4. 可执行 QA 核对清单

每项含：路由 / 操作步骤 / 期望 / 实测 / 截图。`[x]` 通过；`[ ]` 失败、偏差或未覆盖。

### 4.1 斜杠命令菜单（用户截图 #11）

- [ ] `/new` → 输入 `/`；期望：42 个选项的命令名与描述在各自行内上下排列、互不重叠（行高 ≥ 内容高 42px），超出可用高度时菜单内部滚动；实测：42/42 行溢出（行高 28px < 内容 42px），41 处相邻行重叠；截图 `slash-menu-new.png`。
- [x] `/new` → 输入 `/mo`；期望：过滤后列表收敛且不重叠；实测：6 个选项、行高 50px、0 溢出、0 重叠；截图 `slash-menu-filter-mo.png`。
- [ ] `/chats/sess_r5_tools` 输入框输入 `/`；期望：同上（59 个选项不重叠）；实测 59/59 行溢出、58 处相邻行重叠，菜单 754×916 占满视口；截图 `slash-menu-chat.png`。
- [x] 菜单定位：期望浮在 composer 上方且不被裁剪；实测 `position: fixed`、`z-index: 80`，`/new` 下菜单底 465 / composer 顶 468（4px 间距），对话页底 924 / 顶 927（3px 间距），菜单左/右与 composer 对齐（`/new` 558..1322 vs 557..1323）；无裁剪。
- [x] 键盘：`/new` 输入 `/rev` 后按 Enter；期望选中首项并插入命令；实测 textarea 值变为 `/review `，菜单关闭（`report.json` `checks.newSlash.keyboardSelect`）。
- [ ] 箭头键（ArrowDown/ArrowUp）+ Escape：实现存在于 `MessageComposer.tsx`，本轮未逐键实测。
- [ ] 高度受限场景下的根因（记录，不在本任务修改源码）：`ComposerMenu.tsx` 内部列表容器是 `flex min-h-0 flex-1 flex-col overflow-y-auto`，选项 `<button>` 作为列向 flex 子项默认 `flex-shrink: 1`，当列表总高超过 `maxHeight`（`/new` 456px、对话页 916px）时被压到 `min-h-7` = 28px，内部 `flex-col` 内容（命令 22px + 描述 20px = 42px）溢出到相邻行；`/mo` 只有 6 项（300px）未触发压缩，因此显示正常。

### 4.2 工具卡片与底部 Composer（用户截图 #12）

- [x] `/chats/sess_r5_tools` 折叠态滚到底部；期望：末张卡片底边位于 composer 覆盖区之上；实测末卡 y=687..707，覆盖区顶 873，间距 166px；截图 `tools-collapsed-bottom.png`。
- [x] 展开 `View .`（`view` 卡片，参数 `path: "."`）；期望：标签 `View .`，展开显示路径、行数与目录内容，不被遮挡；实测 `view-tool-call` / `file-read`，y=647..831，与覆盖区重叠 0px；截图 `tool-view-dot-expanded.png`。
- [x] `Create index.html` 标签与内容；期望：`Create index.html`、`file-create`，展开显示新增行与 HTML 内容、输出；实测 `edit-tool-call` / `file-create`、`+12`，展开有 `index.html`、`+12 -0`、12 行带 `+` 内容、Output；见 `tool-create-expanded-bottom.png`。
- [ ] 底部展开 `Create index.html`（不手动滚动）；期望：展开后的卡片不被底部 composer/提示条遮挡（自动滚动或预留空间）；实测卡片 851..1286 与覆盖区 873..1000 重叠 127px（覆盖区全高），413px 落在覆盖区顶以下，未自动滚动；截图 `tool-create-expanded.png`。
- [x] 手动滚动到底部后，同一展开卡片完整可见（y=272..707），重叠 0px；截图 `tool-create-expanded-bottom.png`（仅作为绕开方式记录）。
- [ ] `list_dir` 卡片；期望（原版 `Vme`）：通用卡片标题 `List dir`；实测：被 `toolRegistry.tsx` 别名到 `ReadFileTool`，渲染成第二张 `View .`（`view-tool-call`），与上一条 `view .` 完全重复；展开内容同为路径 `.` / `2 lines` / `README.md`、`src/`；用户截图中的原样 `list_dir` 在该基线已不再出现；截图 `tool-list-dir-expanded.png`。
- [x] 尺寸/布局基准：conversation 滚动体与底部覆盖区布局与第四轮一致——`conversation-bottom-spacer` 184px、composer 覆盖区 127px（提示条 43 + 间距 + 输入框 43 + 状态行）；折叠内容在最底部时无遮挡（见上）。
- [ ] 展开 `Create index.html` 后点击被覆盖区域中的链接/按钮：未单独实测；`conversation-status-area` 为 `pointer-events-auto`，覆盖区域内的卡片内容指针事件被拦截。

### 4.3 桌面壳（可选）

- [ ] Electron 外壳：基线无 `scripts/desktop.mjs` 与 electron 依赖，未启动窗口；`npm run dev`/桌面默认运行时未验证（由 R5-14/R5-15/R5-16 分支负责）。本轮视觉采集全部在 Edge headless 浏览器模式（1600×1000）完成。

## 5. 仍存差异与未覆盖项

1. **斜杠菜单在高度受限时行重叠（失败，复现 #11）**：`/new` 未过滤 42 项、对话页 59 项时，选项行被 flex 压缩到 28px，命令名与描述互相叠压；根因在 `frontend/src/features/composer/ComposerMenu.tsx` 的菜单项未禁止收缩（或内层列表容器使用 flex 列布局）。过滤到 6 项时不触发，说明修复方向明确（如给选项加 `shrink-0` 或改为非收缩布局）；本任务不改源码，留给 `w5-slash-menu` 等实现者。
2. **底部展开工具卡片被 composer/提示条遮挡（失败，复现 #12）**：在底部点击展开最后一张 `Create index.html` 后，卡片新增高度向下长到覆盖区下面且不自动滚动；需要展开时保证可见（滚动到卡片/预留空间/调整覆盖层交互），本任务不改源码。折叠态与手动滚到底部均无遮挡。
3. **`list_dir` 标签与卡片类型偏差**：重建端把 `list_dir` 别名到 `ReadFileTool`，显示 `View .`，与同会话上一条 `view .` 重复；原版对未知 `list_dir` 的通用标题是 `List dir`；用户截图 #12 中的原样 `list_dir` 在当前基线不会出现。是否改为通用卡片或专用目录卡片需实现者按原版决定。
4. **菜单宽度**：当前菜单与 composer 等宽（764px）；原版 typeahead 弹层在部分场景为 `w-[220px]`、否则使用调用方宽度。此项未判定为缺陷，仅记录差异待对照原版截图确认。
5. **未覆盖**：菜单 ArrowUp/ArrowDown/Escape、鼠标悬停与点击选项；深色主题与窄视口；bash / search / mcp / diff 等其它工具卡片（第四轮已覆盖）；展开卡片内部滚动与文件预览跳转；`list_dir` 之外未知工具的通用标题；Electron 桌面壳与默认桌面运行时。
6. **区域设置观察**：展开卡片的 `Started` 时间戳按系统区域显示为 `2026年12月30日 17:00:03`（英文界面下混入中文日期），来源 `formatFullTimestamp` 的 Intl 默认 locale；仅记录，不属于 #11/#12 范围。

## 6. 复现命令

```bash
# 1) 种子数据（仅写入临时目录）
node docs/qa/round5/seed-round5.mjs "C:/Users/31702/AppData/Local/Temp/r5qa"

# 2) 临时后端（占位 OAuth 环境变量，不触碰主仓库 .env / app.db）
PORT=7804 DB_PATH="C:/Users/31702/AppData/Local/Temp/r5qa/qa.db" \
  GITHUB_OAUTH_CLIENT_ID=qa-placeholder-client-id GITHUB_OAUTH_CLIENT_SECRET=qa-placeholder-secret \
  npx tsx backend/src/index.ts

# 3) 前端 dev server
cd frontend && BACKEND_PORT=7804 npx vite --port 5183 --strictPort

# 4) 采集
node docs/qa/round5/capture-round5.mjs http://localhost:5183 docs/qa/round5
```
