# 104 — Swarm 工作台现代化重构（SW5 设计规范）

任务：SW5 T1（worker `design`，分支 `feat/sw5-design`）。范围：只产出设计规范与评审记录
（`docs/research/104-swarm-redesign.md`、`docs/subsystems/104-swarm-redesign.md`）并更新
`frontend/src/features/swarm/README.md`；不改前端/后端/共享/样式源码。子系统登记沿用
`docs/subsystems/102-swarm-orchestration.md`（slug `swarm-orchestration`），本文件是 SW5 的视觉与交互规范。

依据：用户原话与两张截图（`b0116e8d268a2d349edf.jpg` 当前缺陷图、`2b4f58ed0bf06759203f.png` 顶部栏图标样式）、
登录页参考（`D:\tmp\session-images\turn01-img01.jpg`，风格源：`frontend/src/features/auth/AuthWaveBackdrop.tsx`、
`AuthBrandShell.tsx`）、`frontend/src/features/swarm/**`、`frontend/src/pages/ChatDetailPage.tsx`、
`frontend/src/features/rightPanel/RightPanel.tsx`、`frontend/src/features/conversation/**`。

## 0. 用户要求逐条对照

| 用户原话 | 当前问题（截图证据） | SW5 目标 |
|---|---|---|
| 「侧边栏做了重复的」 | `SwarmWorkbench` 左侧 `swarm-overview-sidebar` 与主窗口侧栏并列，形成双栏；agent 列表又被 `SwarmPanel`/`SwarmAgentStrip` 在别处重复渲染 | 删除 `swarm-overview-sidebar`；agent 概览改为页签下一行紧凑状态条（非侧栏、非卡片） |
| 「还多做了 swarm 入口，去掉」 | 右侧栏 `RightPanel` 有 `right-panel-swarm-tab`（Swarm 页签）；`ChatDetailPage` 头部有文字按钮 `chat-swarm-toggle`（"Swarm"）；`SwarmDrawer.tsx` 的 `SwarmTab` 是第三个流程图入口 | 三处重复入口全部移除；不新增任何 Swarm 按钮入口，`/swarm` 命令与会话自带 `swarmId` 自动打开工作台 |
| 「流程图界面到底需要几个，按图片来」 | 顶部 `swarm-nav-graph`、`RightPanel` 的 `SwarmTab`（`swarm-tab-graph`）、`SwarmPanel` 内嵌图（`swarm-panel-graph`）三处 | 只保留一个：顶部 `swarm-nav-graph`（Flow graph）页签全宽的 `SwarmGraph`（`swarm-graph-view`） |
| 「查看模型输出的组件直接用主智能体那套」 | 子代理 chat 自造气泡（`RELATION_CLASSES` 圆角底色块）+ 大段黄色横幅 system 卡片，和主时间线观感割裂 | `SwarmAgentChat` 用 `ConversationTimeline` + `MessageBubble`/`MarkdownLite`/`ToolCallRow` 渲染映射后的消息 |
| 「别再无脑用卡片，用现代化设计」 | 每项 agent 都是带圆角/底色的块；大块白色空面板；边框卡片堆叠 | 扁平列表行 + 细线分隔 + 状态色点 + 淡渐变背景；整页无缝浅背景 |
| 「按 [Image #2] 的样式改界面」 | 头部多出文字 "Swarm" 按钮 | 头部只留 `Run`（`DEFAULT_SMALL_BUTTON_CLASS` 图标按钮）与 `RightPanelToggle`（面板图标），紧凑图标排列 |
| 「用 4 个编排…每个子代理完成后截屏发给设计子代理，设计子代理告诉它哪里要改」 | — | T1 作为评审方，对 layout/output/ux 三份截图逐一给出修改清单（见第 6 节评审记录） |

## 1. 视觉基调（取自登录页与 Image #2）

- 底色：`var(--background-color-default)`，整页无卡片容器；区域之间用 `1px solid var(--border-color-muted)` 细线分隔，不用阴影、不用大圆角外框。
- 强调：主色渐变只做**淡底**，不铺大色块——`linear-gradient(135deg, color-mix(in srgb, var(--true-color-blue) 10%, transparent), transparent 60%)`；选中行/选中页签用 `color-mix` 8%–12% 的蓝色底或现有 `bg-control-transparent-selected`。
- 状态色只用色点 + 徽标文字，不用整行底色：
  - running → `var(--true-color-blue)`（既有 `bg-accent-emphasis`）
  - done → `var(--true-color-green)`（`bg-success-emphasis`）
  - error → `var(--true-color-red)`（`bg-danger-emphasis`）
  - idle / aborted → `var(--true-color-neutral)`（`bg-neutral-muted`）
- 字体与间距沿用既有 token 类：`text-body-ui` / `text-body-small` / `text-body-medium`、`border-muted`、`bg-default`、`bg-muted`、`rounded-small`、`rounded-medium`。
- 图标风格参考 Image #2：顶部 `Run` 是带浅描边的方形图标按钮，面板切换是纯图标按钮；界面中不出现多余的文字型入口按钮。
- 动效克制：仅 hover/selected 的 `transition-colors`；不使用位移、弹跳动画。

## 2. 布局层级（唯一 layout）

```text
ChatDetailPage
└─ header: 标题…… [Run(图标)] [面板切换(图标)]            ← 无 Swarm 文字按钮
└─ SwarmWorkbench (data-testid="swarm-workbench")
   ├─ nav  swarm-navbar (role=tablist, h-9, 底部 1px 细线)
   │    ├─ swarm-nav-chat   "Chat"
   │    └─ swarm-nav-graph  "Flow graph"                  ← 全应用唯一流程图入口
   ├─ overview strip (细线分隔的一行/可换行状态条，data-testid 见下)
   │    ├─ swarm-panel-title / swarm-panel-status / swarm-panel-agent-count / swarm-stop
   │    ├─ swarm-panel-summary（Running/Done/Error/Idle/Aborted 计数，色点+数字）
   │    └─ swarm-agent-strip（role=listbox，横向可滚动或换行的扁平 agent 行）
   │         └─ swarm-agent-item-<id>（色点 + 名字 + 状态徽标 + 角色/模型 + 错误或末条消息）
   └─ 视图区 (flex-1)
        ├─ tab=graph → swarm-graph-view > SwarmGraph（全宽唯一流程图）
        ├─ tab=chat 且选中子代理 → swarm-agent-result
        │     ├─ 头部：swarm-agent-chat-back-to-main「Back to main chat」+ 名字/角色/状态
        │     ├─ SwarmArtifactPreview（HTML 产物，无边框、无缝浅底）
        │     └─ SwarmAgentChat（复用主时间线组件，底部输入栏）
        └─ tab=chat 且选中 Main/未选 → swarm-main-pane > mainChat（唯一 MessageComposer 对主会话）
```

硬性约束：

1. `swarm-overview-sidebar` 必须消失（不再出现在 DOM、不再被测试断言）。
2. `RightPanel` 不再有 `right-panel-swarm-tab`、`SwarmTab` import 与 `swarmView` 状态；`SwarmDrawer.tsx` 的 `SwarmTab` 仅可作为旧测试兼容导出存在，不得被任何页面渲染。
3. `SwarmPanel` 的 `graph` prop 不再由工作台传入；内嵌图（`swarm-panel-graph`）只保留给组件级测试，生产布局只有 `swarm-graph-view` 一处。
4. `ChatDetailPage` 不再渲染 `chat-swarm-toggle`；`/swarm` 命令（`onSwarmCommand`）、会话 `swarmId`、`copilot:swarm-open` / `OPEN_SWARM_AGENT_EVENT` 仍自动打开工作台。
5. 全页唯一 `MessageComposer` 位于主对话；子代理只在 `SwarmAgentChat` 内自有输入栏，不额外增加第二个主 composer。

保留的 `data-testid` 契约（不因重构丢失）：
`swarm-workbench`、`swarm-navbar`、`swarm-nav-chat`、`swarm-nav-graph`、`swarm-graph-view`、`swarm-graph`、
`swarm-graph-node-<id>`、`swarm-graph-edge-<from>-<to>`、`swarm-panel-title`、`swarm-panel-status`、
`swarm-panel-agent-count`、`swarm-stop`、`swarm-panel-summary`、`swarm-panel-count-<status>`、`swarm-agent-strip`、
`swarm-agent-item-<id>`（含 `data-agent-depth`、`data-status`、`aria-selected`）、`swarm-agent-status-dot-<id>`、
`swarm-agent-status-<id>`（`data-swarm-status`）、`swarm-agent-error-<id>`、`swarm-agent-last-message-<id>`、
`swarm-agent-model-<id>`、`swarm-agent-result`、`swarm-agent-chat-back-to-main`、`swarm-main-pane`、
`swarm-agent-chat`、`swarm-agent-input`、`swarm-agent-send`、`swarm-agent-back`、
`swarm-artifact-preview`、`swarm-artifact-frame`、`swarm-artifact-empty`、`swarm-artifact-reload`。
新增的紧凑概览条可加 `swarm-overview-strip`（可选），不得恢复 `swarm-overview-sidebar`。

## 3. 非卡片现代化视觉细则

- **概览条**：`display:flex; flex-wrap:wrap; align-items:stretch; border-bottom:1px solid var(--border-color-muted)`，背景
  `linear-gradient(180deg, color-mix(in srgb, var(--true-color-blue) 6%, transparent), transparent)`；内部各段用
  `border-right` 细线分隔而不是各自成卡。
- **agent 行**：`button` 扁平行，`border-radius` 不高于 `rounded-small`（8px），默认透明底；hover 用
  `var(--background-color-control-transparent-hover)`（或 `color-mix` 4% 蓝）；选中（`aria-selected="true"`）用
  `color-mix(in srgb, var(--true-color-blue) 12%, transparent)` + 左 2px 蓝色竖线（inset box-shadow 或 border-left）。
  行内不用独立边框、不用阴影。深层子代理用 `padding-left` 递进（`INDENT_CLASSES`），不用嵌套卡片。
- **状态徽标**：`StatusBadge` 保持既有 tone，尺寸不放大；错误原因用 `text-danger` 小字，不加底色条。
- **空态**：直接居中文字（`text-muted`），不加虚线框、不加大卡片；文案保持
  `No HTML output yet. Generated files appear here when the agent finishes.`。
- **流程图**：无重阴影、无逐节点卡片描边堆叠；连线细（1–1.5px），节点用 `rx=10–12` 的浅底矩形 + 状态色点/细描边，
  选中节点用 2px 主色描边 + 淡蓝渐变填充；缩放按钮 `+ − Reset` 为透明描边小按钮。
- **class 使用规则**：swarm 目录内不得新增任意值 Tailwind class（`s08` 有 class hygiene 测试）；需要新样式时用
  内联 `style` 或复用现有类；不改 `frontend/src/styles/original/**`。

## 4. 子代理模型输出：复用主智能体组件

`SwarmAgentChat` 不再自造气泡，而是把 `SwarmChatMessage[]` 映射为 `ConversationMessage[]` 后交给
`ConversationTimeline` 渲染：

| Swarm 消息 | ConversationMessage 映射 |
|---|---|
| `kind: 'user'` | `role: 'user'`，`content` 为原文 |
| `kind: 'broadcast'` | `role: 'user'`，`content` 前缀 `[Broadcast] `（或保留发送者标签行） |
| `kind: 'assistant'` | `role: 'assistant'`，正文走 `MessageBubble` + `MarkdownLite` |
| `kind: 'system'` | `role: 'system'`，`kind: 'error'`（error 文案）/普通系统行；不再用整宽黄色横幅卡片 |
| `kind: 'tool'` | `role: 'tool'`，`kind: 'tool_call'`，`content` 解析为 `arguments`/`result` 后由 `ToolCallRow` 渲染，未知结构降级为文本 |

- 发送者信息（self / parent / child / other）以时间线里的小字标签或 `MessageBubble` 内容头部一行呈现，不再用底色块区分关系。
- `streaming` 绑定 `agent.status === 'running'`，`sessionId` 传子代理 sessionId（若有）。
- 错误仍展示 `swarm-agent-error`（agent 级错误条，在 header 下方，细线 + 文字，不用黄色大卡片）。
- 外层保留 `swarm-agent-chat`、header（标题/状态/`swarm-agent-chat-subtitle`）、底部输入栏
  `swarm-agent-input` / `swarm-agent-send` / `swarm-agent-back`；旧 `swarm-agent-message` 断言改为主组件的
  `conversation-message-row` / `conversation-message-body`（或在包装层保留兼容标记）。
- 主时间线的工具卡片、流式指示、复制/编辑按钮行为不因复用而改变（不破坏 `conversation-components` / `conversation-css` 测试）。

## 5. 交互规范

1. **打开**：输入 `/swarm …` 后自动进入工作台并默认 Chat 页签；带 `swarmId` 的会话进入页面自动显示工作台。
2. **页签**：`Chat` / `Flow graph` 点击切换，`aria-selected` 同步；切换不丢滚动位置（Chat 视图保持主对话滚动容器挂载或记忆位置）。
3. **点击 agent 行**：Main/根代理 → 切回 Chat 并显示 `mainChat`；子代理 → 切到 Chat 并显示 `swarm-agent-result`（产物预览 + 子代理时间线）。
4. **Flow graph 节点**：点击节点选中对应 agent（与概览条选中态同步）；点根节点返回主对话；选中子代理后保持在 Flow graph，切到 Chat 即进入该 agent 结果视图。
5. **返回主对话**：`Back to main chat`（`swarm-agent-chat-back-to-main`）清空选中，回到 `mainChat`；Esc 在子代理视图中同样返回。
6. **子代理发消息**：输入框 Enter 发送，Shift+Enter 换行；发送后聚焦保持；禁用态只在非 running/done 或缺少 swarmId 时处理。
7. **键盘与焦点**：概览条 `role=listbox` 支持 Tab 聚焦每行、Enter/Space 选中；页签支持左右方向键切换；可见焦点环 `focus-visible:outline-focus-default`。
8. **错误可见**：失败 agent 在概览行与结果视图 header 均显示错误原因；无错误原因回退 `Agent stopped with an error.`。

## 6. 成员分工与评审闭环（按用户「4 个编排，不要 QA/计划」）

| 成员 | 范围 | 交付 |
|---|---|---|
| `design`（T1，本文件） | 规范 + 截图评审 | 本文件、子系统、swarm README；逐张截图给修改清单 |
| `layout`（T2） | `SwarmWorkbench` 去重复侧栏、紧凑概览条、单一流程图、`RightPanel`/`SwarmDrawer` 去重复入口 | 代码 + `sw5-layout-*.png` 截图 |
| `output`（T3） | `SwarmAgentChat` 复用主时间线、agent 列表/条/图/产物预览去卡片化 | 代码 + `sw5-output-*.png` 截图 |
| `ux`（T4） | `ChatDetailPage` 去文字 Swarm 入口、`/swarm` 自动打开、键盘/焦点/滚动交互 | 代码 + `sw5-ux-*.png` 截图 |

评审流程：成员在 board 发 `@design` + 截图绝对路径 → `design` 实际读图 → 回 `@成员名` 具体修改清单
（布局/间距/颜色/组件/缺失项）→ 成员修改复截 → `design` 复核 → 全部通过后 `design` `[done]`。

### 6.1 截图评审记录

（由 `design` 在收到各成员截图后逐条追加：日期、截图、结论、修改点、复核结果。）

#### 2027-01-02 · layout（T2）· 第 1 轮 · 待修改

截图（主仓库 `docs/qa/round19/screens/`）：`sw5-layout-01-chat.png`、`sw5-layout-02-agent-chat.png`、
`sw5-layout-03-flow-graph.png`。

通过项：无 `swarm-overview-sidebar`；顶部仅 `Chat` / `Flow graph` 两页签；右侧面板无 Swarm 页签；概览带包含标题/状态/计数/
Stop swarm/agent 列表；Flow graph 全宽唯一；子代理视图有 `Back to main chat`、产物预览、子代理聊天；状态色点保留。

修改清单（第 1 轮）：

1. **概览带 agent 行仍有卡片感**（01/02/03 顶部）：每项是带浅底、约 1/3 宽的等分块，尾部留出空白列。改为无边框扁平行：
   默认透明，仅选中行淡蓝渐变 + 左 2px 主色竖线，hover 才浅底；宽度按内容自适应（`flex: 0 1 auto; max-width` 约 280px），不等分留白。
2. **角色文案重复**（01/02/03）：`Sub-agent sub-agent` 出现两次。`role` 为 `sub-agent` / `agent`（与 Main/Sub 标签重复）时不渲染，
   默认 `Sub-agent` / `Main agent`；有真实 role（`coordinator`、`researcher`）才拼接显示。
3. **概览带高度偏高**（01）：计数行（Running 0 / Done 2 …）与 `SwarmGraph` 图例重复。压成单行 header（标题 + 状态徽标 + agent 数量 +
   色点计数 + Stop swarm），agent 行在其下，`border-bottom` 细线分隔，不要圆角外框。
4. **子代理视图空态产物预览占大半屏**（02）：无 HTML 产物时预览区收成一行空态提示（`No HTML output yet…`，细线分隔、无边框卡片），
   `SwarmAgentChat` `flex-1` 占满；有产物时才预览 `flex-1` + 聊天 `max-h-72`。与 `output` 的 `SwarmArtifactPreview` 空态可被 className 控制联动。
5. **Flow graph 画布未铺满且仍有外框卡片**（03）：点阵画布嵌在圆角描边容器内，下方大片空白。`SwarmGraph` 撑满可用高度
   （`flex-1`、`min-height:0`），去掉画布外框圆角描边（全出血点阵）；顶部计数图例与概览带重复，删掉数量或整行图例，只留 `+ − Reset` 靠右。
6. **Flow graph 节点右侧 `>` 无操作含义**（03）：删除或改选中态指示；节点 `rx≈10` 浅底 + 状态色点，选中节点 2px 主色描边 + 淡渐变。

另记：01 主对话头部仍有文字 `Swarm` 按钮（`chat-swarm-toggle`），属 `ux` T4 范围，不计在 layout。

复核要求：改完重截（同名覆盖或 `sw5-layout-r2-*.png`）后在 board `@design` 通知。

#### 2027-01-02 · ux（T4）· 第 1 轮 · 头部入口通过，待合并 layout 后复截

截图（主仓库 `docs/qa/round19/screens/`）：`sw5-ux-01-slash-swarm-menu.png`、`sw5-ux-02-swarm-panel.png`、
`sw5-ux-02b-swarm-agent-chat.png`、`sw5-ux-02c-swarm-workbench-graph.png`（T4 分支叠加 master 旧 `SwarmWorkbench` 截取）。

通过项：01 中 `/swarm` 斜杠目录含 `Start orchestration mode with multiple sub-agents. Accepts a message after the command.`
与 `/swarm-stop`，输入后自动进入工作台；02/02b/02c 头部右上只剩 Run 图标按钮 + 面板切换图标（符合 Image #2），
无文字 `Swarm` 入口、无 `chat-swarm-toggle`；`Swarm started` 提示条与 Dismiss 保留；主对话仅一个 composer。

非 T4 范围（遗留，由 layout T2 处理，不计在 ux）：左侧 `swarm-overview-sidebar`、右侧 `RightPanel` 的 Agent graph 重复
流程图、子代理 chat 气泡卡片、主对话头部 `Main · coordinator · Done` 旧横幅。

修改清单（T4 范围）：

1. 合并 `feat/sw5-layout`（或 master 上 T2 合入后）在新工作台上重截 4 张同名截图，确认头部 Run + 面板图标在
   `swarm-overview-band` 布局下仍然对齐（不因概览带出现而移位/被遮挡）。
2. 交互自测补充（代码层面确认即可，截屏无法体现）：子代理视图中 Esc 返回 `mainChat`；页签左右方向键可切换；
   点击概览带 agent 行后焦点落在结果视图且不丢主对话滚动位置；`/swarm` 输入框发送后输入焦点清空并进入工作台。
3. 01 中 `/swarm` 目录项下的 `Start orchestration...` 说明较长，建议保持单行截断（`truncate`），避免菜单高度挤压。
4. 02 主对话顶部 `Main · coordinator · Done` 旧横幅如仍由 `ChatDetailPage` 渲染请删除（若是 `SwarmWorkbench` 内部则留给 layout，并在 board 注明归属）。

复核要求：重截后在 board `@design` 通知。

#### 2027-01-02 · ux（T4）· 第 2 轮 · 01 通过，02/02b/02c 与合并布局不符，需重新截取

截图（主仓库 `docs/qa/round19/screens/`，15:47:46 覆盖）：`sw5-ux-01-slash-swarm-menu.png`、`sw5-ux-02-swarm-panel.png`、
`sw5-ux-02b-swarm-agent-chat.png`、`sw5-ux-02c-swarm-workbench-graph.png`。

通过项：01 已显示合并后的 `swarm-overview-band` 新布局（单行 header + agent 扁平行、无左 `swarm-overview-sidebar`、斜杠目录
单行截断、右上 Run 图标 + 面板图标、主对话唯一 composer）。分支代码核对：`feat/sw5-ux` 的 `ChatDetailPage.tsx` 含
`ArrowLeft/ArrowRight`（限定 `swarm-navbar` 内）、`Escape`、`setSwarmFocusRequest`；无 `chat-swarm-toggle`。

不通过项：02/02b/02c 仍显示旧布局——左侧 `swarm-overview-sidebar`、右侧 `RightPanel` 的 `Agent graph` / 被截断的 `Sw…` 页签、
主对话顶部 `Main · coordinator · Done` 旧横幅、子代理气泡卡片，与 01 不是同一版界面；与「基于 layout+ux 组合 worktree 截取」的说明不符
（`feat/sw5-ux` 分支本身不含 layout 改动：其 `RightPanel.tsx` 仍含 `SwarmTab`、`SwarmWorkbench.tsx` 仍含 `swarm-overview-sidebar`）。
判断为 02/02b/02c 截图取自未合并 layout 的构建或主仓库服务。

修改清单（第 2 轮）：

1. 用同时包含 `feat/sw5-layout`（`6e03268`）与 `feat/sw5-ux`（`94c05d7`）的同一 worktree 重截 02/02b/02c，确认三张图中
   无 `swarm-overview-sidebar`、右栏无 `Agent graph`/`Sw…` 页签、顶部为 `swarm-overview-band`。
2. 02 的 `Main · coordinator · Done` 横幅已确认在 `SwarmWorkbench.tsx`（layout），由 layout 删除；若 layout 分支尚未更新，
   以合并后的最终截图为准。
3. 截图脚本若加载的是主仓库 `docs/qa/round19` 服务，请改为在组合 worktree 内启动并截图，避免混用两套构建。

复核要求：重截 02/02b/02c 后在 board `@design` 通知。

**更正（2027-01-02 16:00）：** 按 `ux` 说明重新读取主仓库绝对路径 `sw5-ux-02-swarm-panel.png`、`sw5-ux-02b-swarm-agent-chat.png`、
`sw5-ux-02c-swarm-workbench-graph.png` 后，三张确为合并后的新布局：左侧 `swarm-overview-sidebar` 已消失、顶部为
`swarm-overview-band`（Main/researcher 扁平行）、右栏只剩 Files/Changes/Terminal/Context 无 Agent graph、右上 Run 图标 + 面板图标。
上一轮判断系读取到旧缓存图片所致，撤回「02/02b/02c 不通过」。T4 复核通过。
状态（16:05）：`ux` 已 `[done]`（PR #640，commit 400d6fd；测试 s15/s19/s11/sw5-ux 103 passed，tsc 通过）。
截图中仍可见的 `Main · coordinator · Done` 横幅（layout c533d28 已删，待合入）、`Sub-agent sub-agent` 重复（output）、
空态预览大空白（output 3f62702 已改紧凑）与子代理气泡卡片（output 旧 SwarmAgentChat）分别归属 layout/output，不计在 ux。

#### 2027-01-02 · output（T3）· 第 1 轮 · 方向正确，需修改

截图（主仓库 `docs/qa/round19/screens/`）：`sw5-output-02-panel.png`、`sw5-output-02b-agent-chat.png`、`sw5-output-02c-graph.png`
（取自 `feat/sw5-output`，其基线为 master 旧 `SwarmWorkbench`，所以截图里仍见左侧 `swarm-overview-sidebar`、右侧 `Agent graph`/`Sw…`
页签、头部文字 `Swarm` 按钮——这些属 layout，不计在 output）。

通过项：02 汇总行/agent 行已去圆角卡片感（浅分隔 + 状态色点 + 淡渐变选中）；02b 子代理消息改为扁平文本行（无自造气泡圆角块），
输入栏保留 `Send message to researcher`；02c 节点改为浅底 + 细绿描边 + 淡渐变，状态色点保留，`+ − Reset` 靠右。

修改清单（T3 范围）：

1. **`SwarmAgentChat` 标题重复**（02b）：顶部先一行 `researcher` + `Done` 徽标，下面又一行 `researcher · sub-agent · Done`。合并为单行：
   名字 + 角色（重复值不显示，如 `sub-agent`）+ 状态徽标；删除重复副标题行，或把 `swarm-agent-chat-subtitle` 用于真实 role/model
   信息而不是重述名字与状态。
2. **`Sub-agent sub-agent` 仍重复**（02/02b 左侧列表与 02 概览）：属 `SwarmAgentList`/`SwarmAgentStrip`（output 文件）。`role` 与
   `sub-agent` / `agent` / `Main agent` 等占位值重复时不渲染 role，只显示 `Sub-agent` / `Main agent`；真实 role 才拼接。
3. **`SwarmAgentChat` 消息缺少主时间线的行内边距/间距观感**（02b）：子代理消息文本与 header 左对齐但垂直间距比主对话紧，
   多条消息（user/assistant/tool）出现时请对照主对话 `ConversationTimeline` 的 `gap`/上下留白，不要压成一行紧贴 header。
4. **图例重复**（02c）：`SwarmGraph` 顶部 `2 agents  Running (0) Done (2) …` 与概览带计数重复，且右侧面板也再放一份。给 `SwarmGraph`
   增加 `hideLegend?: boolean`（或默认隐藏数量行）让工作台关闭图例，只保留 `+ − Reset`；同时 `SwarmGraph` 根节点去掉圆角外框
   （全出血点阵，`flex:1; min-height:0` 撑满 `swarm-graph-view`，删除外层 `borderRadius:8` 边框）。
5. **节点右上角 `>`**（02c）：无操作含义，删除；选中节点改 2px 主色描边 + 淡蓝渐变（当前只有绿色状态描边，无选中态视觉）。
6. **空态产物预览要能收起**（02b，之前 #21 已对齐）：`SwarmArtifactPreview` 空态需支持紧凑模式（外层 `flex: 0 0 auto`、细线提示行、
   无边框卡片），由 `SwarmWorkbench` 在无产物时传入 className 或 `compact`；本轮截图仍是 `flex-1` 大空白（部分因 layout 未接入），
   请确认组件侧已提供可覆盖入口并在 PR 说明用法给 `@layout`。
7. **未覆盖的状态截图**：本轮三张图未出现 error / tool 消息。请补一张含失败子代理与工具调用的子代理聊天截图（`sw5-output-error-*.png`），
   确认 `system` `Error:` → 主对话错误行样式（非黄色整宽卡片）、`tool` → `ToolCallRow` 折叠行、父子代理发送者标签行样式。

另：`feat/sw5-output` 在 origin 上未找到（可能尚未 push），完成后请 push 并同步 PR 编号。

复核要求：修改后合并 `feat/sw5-layout` 重截 `sw5-output-r2-*.png` 并在 board `@design` 通知。

**进展（16:02，bd4d217 / 3f62702，重读主仓库 `sw5-output-02-panel.png`、`sw5-output-02b-agent-chat.png`、`sw5-output-02c-graph.png`）：**
通过项：`SwarmArtifactPreview` 空态已收为单行细线提示（02b 顶部一行 `No HTML output yet…`，无大空白）；`SwarmGraph` 图例行已移除（只留
`− 100% + Reset`）、画布全出血点阵带淡蓝径向底、节点 `>` 已删除、选中节点有 2px 主色描边 + 淡渐变（右栏图 researcher 选中态可见）。
未通过/待办（仍属 output）：第 1 项 `SwarmAgentChat` 标题仍两行重复（02b：顶部 `researcher` + `Done`，下一行 `researcher · sub-agent · Done`）；
第 2 项 `Sub-agent sub-agent` 在两处仍重复（02/02b 列表项与右栏底部）；第 3 项子代理消息与 header 间距仍偏紧；第 7 项 error/tool 状态截图仍未提供。
这三张仍基于 master 旧 `SwarmWorkbench`（左侧 `swarm-overview-sidebar`、右栏 `Agent graph`、头部文字 `Swarm`），合并 `feat/sw5-layout` 后需重截 `sw5-output-r2-*.png`。

**第 2 轮（16:08，合并 layout c533d28 + ux 400d6fd）· 需修改（第 4 次）：**
截图：`sw5-output-r2-agent-chat.png`、`sw5-output-r2-graph.png`、`sw5-output-error-agent-chat.png`、`sw5-output-error-graph.png`。

通过项：合并后工作台为新布局（无左 sidebar、右栏无 Agent graph、头部无文字 Swarm）；空态预览收为一行；Flow graph 全出血铺满、无外框、
无图例重复、节点无 `›`、顶部仅 `− 100% + Reset`；错误态下 agent 行与节点显示红色 Error 状态及原因文案，错误信息完整可见
（`[model_call] LLM request failed: Invalid API key (401 Unauthorized)`）。

仍未通过（output 范围，连续第 2 轮未改）：

1. **`SwarmAgentChat` 标题仍两行重复**：`sw5-output-r2-agent-chat.png` 与 `sw5-output-error-agent-chat.png` 中，header 在汇总标题下方
   先是 `researcher` + `Done` 徽标，下一行仍是 `researcher · sub-agent · Done`（错误态 `researcher · sub-agent · Error`）。上一轮 #29 第 1 点、
   #39 第 1 点已两次指出。请删掉第二行或把副标题限制为真实 role/model（占位 role `sub-agent` 不渲染）。
2. **错误态仍有整宽黄色横幅卡片**（`sw5-output-error-agent-chat.png` y≈370–405）：`system` error 内容被渲染成通栏黄色背景条
   （`swarm-agent-error` 顶部条已红字显示原因，下方消息区又出现黄色整宽块）。规范要求 system Error 走主时间线 `ConversationErrorRow`
   的柔和错误行（淡红/无整宽黄底），且顶部错误条与消息内错误行不要重复两遍同样的完整文案——顶部条给简短原因（截断单行），
   消息区保留一行可读错误。
3. **tool 消息仍未验证**：4 张截图均无 tool 调用。请补一张含 `spawn_subagent`/工具调用消息的子代理聊天截图
   （`sw5-output-tool-agent-chat.png`），确认走 `ToolCallRow` 折叠行样式，而不是普通文本。

已记录到 §6.1。修正 1、2 并补 3 的截图后在 board `@design` 通知（可覆盖 `sw5-output-r2-*.png` 或新增 `sw5-output-r3-*.png`）。

#### 2027-01-02 · layout（T2）· 第 2 轮 · 大部分通过，剩 3 项

截图：`sw5-layout-r2-01-chat.png`、`sw5-layout-r2-02-agent-chat.png`、`sw5-layout-r2-03-flow-graph.png`（`feat/sw5-layout` fd402b7）。

通过项：01/02/03 概览带 agent 行已无边框/无列分隔线，选中行淡蓝渐变 + 左 2px 主色竖线，宽度自适应；role 去重生效
（`Main agent · coordinator` / `Sub-agent`）；计数压成单行；`data-testid="swarm-artifact-slot"` 已加；无 `swarm-overview-sidebar`、
顶部仅两页签、右栏无 Swarm 页签。

剩余修改（第 2 轮）：

1. **`Main · coordinator · Done` 旧横幅仍在**（r2-01 概览带下方、主对话标题上方一行；r2-02 子代理视图无）。这是 `SwarmWorkbench.tsx`
   的 `agentFocus` 段（T2 范围），请删除整段——信息在概览带与结果视图 header 已有，不要重复。
2. **空态产物预览仍占约 30% 高度**（r2-02，y≈230–480）：`swarm-artifact-slot` 虽 `shrink-0`，但子组件 `SwarmArtifactPreview`
   的 `flex-1`/`minHeight:240` 把 slot 撑高。在 output 收紧紧凑空态前，workbench 侧用 `data-has-artifact="false"` 时给 slot
   `max-height: 56px; overflow: hidden` 兜底（或仅在 slot 内渲染一行空态文案而不挂载完整预览框），保证子代理聊天 `flex-1` 占满。
   output 修好后可去掉兜底。
3. **Flow graph 画布下方仍留白**（r2-03，画布止于 y≈760）：`SwarmGraph` 根容器未吃满 `flex-1`（`height:100%`/`min-height:0` 由
   output 的 `SwarmGraph.tsx` 决定）。workbench 侧可再确认 `swarm-graph-view` 为 `flex flex-col` 且 `SwarmGraph` 外层 `flex-1 min-h-0`；
   其余（图例行、圆角外框、`>`）已交 `@output`，合并后出一版最终图。

复核要求：修完 1、2 并等 output 合并后重截 `sw5-layout-r3-*.png` 后通知。
进展：`layout` 已报 c533d28 删除 `agentFocus` 横幅（board #35）；`output` 已报 3f62702 把 `SwarmArtifactPreview` 空态改紧凑（board #33），
待合并后以 r3 截图复核 2、3 项。

**第 3 轮（16:05，`feat/sw5-layout` c533d28 + `feat/sw5-output` bd4d217 合并 worktree）· 通过：**
截图 `sw5-layout-r3-01-chat.png` / `-02-agent-chat.png` / `-03-flow-graph.png`。
01：概览带单行 header（标题/Running/2 agents/色点计数/Stop swarm）+ 无边框扁平行（`Main agent · coordinator` 选中淡蓝渐变 + 左竖线、
`Sub-agent`），主对话上方 `Main · coordinator · Done` 横幅已删除，无左 `swarm-overview-sidebar`，右栏仅 Files/Changes/Terminal/Context。
02：`Back to main chat` + `researcher` + `Sub-agent` + `Done` 单行；空态产物预览收为一行细线提示；子代理聊天 `flex-1` 占满底部输入栏。
03：Flow graph 全宽全出血点阵画布铺满高度、顶部仅 `− 100% + Reset`、节点无 `>`。
残留非 T2 项：02 中 `SwarmAgentChat` 自身第二行 `researcher · sub-agent · Done`（output，已在 #39 给 output）；01 标题行右侧文字
`Swarm` 按钮来自该 worktree 未合并 ux 分支，`ux` 已删除 `chat-swarm-toggle`，合并后消失。
结论：T2 通过，可 `[done]`。

## 7. 验收清单

- [ ] DOM 中不存在 `swarm-overview-sidebar`；无左/右重复侧栏。
- [ ] `RightPanel` 无 `right-panel-swarm-tab`、无 `SwarmTab` 渲染；`ChatDetailPage` 无 `chat-swarm-toggle` 文字按钮；头部只有 Run 图标与面板切换图标。
- [ ] 全应用只有一个流程图界面：`swarm-nav-graph` → `swarm-graph-view` → `SwarmGraph`。
- [ ] 顶部只有 `swarm-nav-chat` 与 `swarm-nav-graph` 两个页签。
- [ ] 概览条/agent 行/空态/流程图/产物预览无明显卡片堆叠（无大圆角外框、无重阴影），使用细线分隔、淡渐变与状态色点，颜色来自现有 `--true-color-*` / `--background-color-*` tokens。
- [ ] `SwarmAgentChat` 由 `ConversationTimeline` 渲染，消息含用户/助手/工具/系统时分别匹配主对话组件形态。
- [ ] 点击 Main 返回主对话；点击子代理直达其时间线与产物预览；Flow graph 节点点击选中；Esc/键盘可操作。
- [ ] `/swarm` 命令仍能启动并自动打开工作台；`/swarm-stop` 与 Stop swarm 可用。
- [ ] 保留第 2 节列出的全部 `data-testid`；`s08` class hygiene 测试通过（无新增任意值 class）。
- [ ] 目标测试通过：`tests/sw4-workbench.test.ts`、`tests/sw4-artifact.test.ts`、`tests/sw4-swarm-errors.test.ts`、`tests/sw3-swarm-panel-graph.test.ts`、`tests/s10-swarm-wire.test.ts`、`tests/s08-swarm-panel.test.ts`、`tests/s15-swarm-integration.test.ts`、`tests/s19-swarm-regression.test.ts`、`tests/s11-swarm-i18n.test.ts`、`tests/conversation-components.test.ts`、`tests/conversation-css.test.ts`；`npx tsc --noEmit -p frontend/tsconfig.json` 通过。
- [ ] 三份成员截图（layout/output/ux）均已评审并由 `design` 复核通过。

## 8. 验证命令（文档侧）

```bash
npx vitest run tests/s14-swarm-docs.test.ts tests/r7-conventions.test.ts tests/r8-conventions.test.ts
```
