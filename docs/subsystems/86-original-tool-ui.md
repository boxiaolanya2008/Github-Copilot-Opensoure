# 子系统 86 — 原版工具卡片/分组/连接线/流式 diff 还原基准（Original Tool UI Reference）

## 职责

第八轮（R8）工具界面还原的只读基准文档：从原版反编译 bundle 与样式表提取工具卡片外壳、折叠/展开机制、工具标题与元信息格式、工具分组头、连接线、思考行、代码高亮与 diff 表面的逐字依据，供实现成员（R8-08/09/10/11/12/15/18/19/20/14）与 QA 核对。本子系统不包含运行时代码，仅文档。

## 文件

| 文件 | 说明 |
|---|---|
| `docs/research/86-original-tool-ui.md` | 完整调研基准：已读 chunk 列表、设计令牌与颜色解析、卡片外壳 DOM 树与 class、`MT`/`sT`/`nr`/`rr` 折叠与 diff 卡片、工具行 testid 与标题规则、元信息（Started/Duration/Output/Stored output/Sandbox）与字节/日期/时长格式、分组头生成 `su` 逐字文案、`tool-call-group` 面板、思考行 `Thinking`/`Thought for Ns`、连接线 `Jfe` 与左侧竖线模式、代码高亮、diffRenderShared 常量与 diff-surface 规则、截图 #20/#21/#22 元素来源表、各实现任务要点与未确认项 |
| `docs/subsystems/86-original-tool-ui.md` | 本文件：子系统登记与引用方式 |

## 对外契约（文档基准）

- 原版来源文件：`StartupPermissionPrompt-B3VSX06M.js`（`mn` 卡片、`un` 折叠按钮、`Jt` 折叠面板、`rr` diff 卡片、`nr` 文件名标签）、`useConversationTaskOpener-Bff7rtj7.js`（工具行、`qie`/`UD` 元信息、`Jfe` 连接线、`CO` 面板、`sO`/`h$`/`g$`/`bce`/`Qce` 标题）、`Conversation-DTjFx5aJ.js`（`Eu` 分组、`su` 分组头、`Gl` 思考行、`Bu` 列表）、`ConversationLoadingRow-DKNSjd_p.js`（`Thought for Ns`）、`ActivityTicker-gwpex6Wx.js`（时长格式）、`formatBytes-CoNO5eYi.js`（字节格式）、`time-ago-format-1OEl4uEw.js`（日期格式）、`DiffStat-CjerlshW.js`（`+N`/`-M`）、`diffRenderShared-CM_26_rf.js`、`DiffSurfaceV4-CsyEUOfd.js`、`code-highlight-CFoHpn_e.js`、`sessionDisclosure-CTf4nkfc.js`、`useWebSocketTransport-B_zITPWP.js`（工具名归一化、日期解析、非空判定）。
- 样式来源：`frontend/src/styles/original/app-base.part1..8.css`（令牌与原子类）、`diff-surface.css`、`diff-viewer.css`、`conversation-task-opener.css`、`useConversationTaskOpener-Fs_o9AXK.css`、`StartupPermissionPrompt-t9wv_ozH.css`。
- 关键基准值：卡片 `rounded-medium`（`.5rem`）+ `border-muted` + `bg-default`；页脚 `tool-call-meta` 为 `dl flex flex-wrap gap-x-4 gap-y-1 border-t border-muted px-3 py-2 text-body-small text-muted`；折叠 200ms `grid-template-rows 0fr↔1fr`，`data-collapsible-panel-clip-state=open|closed`；连接线 `left-[6.5px] w-px border-l border-muted` 与内容缩进 `ml-[6.5px] border-l border-muted pl-4`；时长 `<1s` 为 `Nms`、`<60s` 为 0.1 位小数秒（≥600 记 `1m 0s`）；字节 `<1024` 为 `N B`，否则 `1 位小数 KB/MB/GB/TB`；日期 `Dec 30, 2026 · 7:11 PM`；思考行 `Thinking` / `Thought for Ns`（`max(1, floor((completedAt-startedAt)/1000))`）。
- 分组头：`<首项> and N other tool calls`（bash：`capitalize(description)` 或 `Ran <命令首行 ≤60 字符>`）；≤4 项按 `A, B and C` 拼接；`+N` 为分组非失败成员 insertions 汇总（`text-success`），`-M` 为 deletions 汇总（`text-danger`）。
- 未确认项集中记录在调研文档第 11 节（截图 #20/#21/#22 原图不在仓库、分级色阶未静态定义、`List dir`/`Git status` 标题模板未逐字定位）。

## 引用方

- R8-08 工具分组、R8-09 连接线、R8-10 ToolCodeView、R8-11 卡片外壳/页脚、R8-12 标题、R8-14 文案（i18n）、R8-15 视觉 QA、R8-18 折叠状态持久化、R8-19 行 diff、R8-20 流式状态 UI。
