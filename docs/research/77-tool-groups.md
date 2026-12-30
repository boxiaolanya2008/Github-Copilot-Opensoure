# 77 — 工具调用分组（Tool Call Groups）调研（R8-06）

## 原版依据

反编译目录：`github-app-no-soure/files/github-exe-extracted/assets/`

- `Conversation-DTjFx5aJ.js`
  - `Eu`（`Q.memo`，`data-testid="tool-call-group"`）— 工具组容器。
    - 成员汇总：`m = r.flatMap(ku)`（`single` / `view-group` 实体）；`h = m.some(Au)`（有 `running`）；
      `g = m.filter(ju).length`（`failed` 数）；`_ = r.filter(Mu).length`（`single` + `view-group` 计数）。
    - 增删统计：遍历 `m`，跳过 `status === 'failed'`，`k += L(e).insertions`、`A += L(e).deletions`；
      渲染 `<ri insertions={k} deletions={A} size="ui" />`（`DiffStat-CjerlshW.js`）。
    - 折叠面板：`<go data-testid="tool-call-group" open={M} onOpenChange={N} pinBottom={h}
      maxHeightClassName="" scrollEnabled={false} keepMounted={x||y>0} trigger={ie} triggerTrailing={H}>`
      （`go` = `CO`，位于 `useConversationTaskOpener-Bff7rtj7.js`）。
    - 状态/图标：非 priorities / scheduled-tasks 变体使用 `<qi iconSize="size-3.5" className="shrink-0"
      data-testid="tool-call-group-status-icon" />`；`qi` 在 `accordion-BKLkmnUX.js` 中导出为 `q`：
      `flex items-center transition-[rotate] duration-150 ease-out motion-reduce:transition-none text-muted
      group-data-panel-open:rotate-90` + ChevronRight 图标（`_`）。即组头左侧的折叠 chevron，展开时旋转 90°。
    - 组头内容：`ie = [chevron, 文案 span.min-w-0.truncate, DiffStat]`。
  - `su` — 组头文案生成（props `summary`, `memberCount`, `isRunning`）：
    - bash 分支：`t = bashDescriptions[0]?.trim() ? pu(desc) : "Ran " + mu(command)`；`i = max(0, memberCount - 1)`；
      `i === 0` → `t`；否则 `${t} and ${i} other tool call${i===1?'':'s'}`。
    - 非 bash 分支：`e = uu(summary)`（折叠后的工具摘要段）；空 → `Used ${memberCount} ${memberCount===1?'tool':'tools'}`；
      `<= 4` 段 → `gu(e)` 文本（`a and b` / `a, b, and c` / `a, b, c, and d`）；
      `> 4` 段 → 前 4 段（`lu` 文本 `join(", ")`）+ `, and ${o} other tool${o===1?'':'s'}`。
    - `_u(text, fallback, isRunning)`：运行中（`a`）时用 `min-w-0 truncate` 的滚动动画文本；静态时普通 `<span>`。
    - `du`：`count` 段把数字渲染为 `text-disabled`；`fu` 生成 `Edit a.ts` / `Read a.ts and b.ts` 等文件摘要。
  - `L2`（`useConversationTaskOpener-Bff7rtj7.js`）— 组展开状态机（`{shouldOpen, isLast, forceOpen}`）：
    - 初始 `open = shouldOpen || forceOpen`；`forceOpen` 变为 true → 立即展开；
    - `shouldOpen` 变为 true → 展开；`shouldOpen` 变为 false 且非末行且之前展开且用户未手动切换 → 收起；
    - 用户点击切换后 `manual` 标记阻止自动收起；`forceOpen` true→false 不自动收起（保留已完成的结果）。
    - 注意：工具组默认在历史记录中为收起，运行中/强制展开时展开。
  - `CO`（`go`）— 面板 DOM：
    - 触发按钮 class：`flex w-full cursor-pointer items-center gap-2 text-left text-body-ui leading-body-ui
      text-muted hover:text-default`（`+ aT()`，Accordion trigger 的 `group` 语义）；
    - trailing 容器：`flex items-center gap-1`；
    - 面板内容：`max-h-[min(40vh,14rem)]`（工具组传入 `maxHeightClassName=""` 覆盖）+ 树状缩进
      `ml-[6.5px] border-l border-muted pt-2 pl-4`，内层 `flex flex-col gap-2`。
  - `Bu` — 时间线列表：`tool-call-list-show-earlier` 按钮（`Show {V} earlier tool calls`，`ChevronRight` 12px）、
    每个工具项 `data-testid="tool-call-list-item"` / `data-tool-call-list-item-key`，末项 `marginBottom: 0`，
    其余 `8px`。
- `DiffStat-CjerlshW.js` — `DiffStat`：`inline-flex items-center gap-1 whitespace-nowrap`，`size="ui"` 为
  `text-body-ui leading-body-ui`；`insertions > 0` 渲染 `<span class="text-success">+N</span>`，
  `deletions > 0` 渲染 `<span class="text-danger">-N</span>`，均为 0 时返回 `null`。
- `sessionDisclosure-CTf4nkfc.js` — 仅用于侧栏嵌套 session 的 hover 展开按钮
  （`Expand/Collapse nested sessions`，`action-list` 图标按钮，`onToggleCollapse` 由父级 store 持有），
  **不参与工具组折叠**。工具组展开状态由 `L2` 的本地 state 管理（每个组实例内持久到下次 props 变化）。

## 统计数含义（+N）

原版 `+N` 不是工具输出行数或调用次数，而是该组内**非 failed** 工具调用产生的 diff 插入行数之和
（`L(e).insertions`），与 `-N` 删除行数成对、颜色为 `text-success` / `text-danger`。
本次重建中 `toolCallDiffStats` 优先读取 result/结构化字段（`insertions|additions|linesAdded` 与
`deletions|linesRemoved`），其次从 result 的 unified diff 文本（含 `@@` 或 `diff --git`）统计 `+/-` 行，
再次从 edit 的 `old_string`/`new_string` 与 create 的 `content` 行数推算；failed / error 工具计 0。

## 重建差异与决定

- 重建组的触发条件为「连续 tool 消息（tool_call 与 tool_result 合并后）数量 >= 2」；单个工具消息保持直接
  渲染（不包裹组头），与原版单工具卡片（如单独 Git status）一致。
- 组头文案采用原版 bash 分支格式：`<首个工具标题> and <N> other tool call(s)`（`N = 成员数 - 1`，单工具省略
  `and ...`），无标题时退回 `Used N tool(s)`。原版非 bash 多段摘要（`uu`/`gu`/`hu`）的跨工具合并文案未完整
  复刻；首个工具标题按 ToolCallRow 的词汇表生成（`List dir: <dir|workspace root>`、`View <file>`、
  `Edit/Create <file>`、`Searched <pattern>`、`Ran \`<cmd>\`` 或 `description`、humanize 工具名）。
- 组展开状态用模块级 `Map<sessionId:groupId, boolean>` 持久化（跨卸载/流式重渲染保留），运行中自动展开；
  原版 `sessionDisclosure` 实际是侧栏嵌套 session 控件，这里不借用其 DOM，只采用相同的「父级控件持有展开
  状态、点击按钮切换」语义。
- 树状结构使用本地等效实现（原版面板类 `ml-[6.5px] border-l border-muted pt-2 pl-4`），未 import 尚未合入
  本分支的 `ConversationTreeLine`。
- 保留原时间线的 `Show N earlier tool calls`（`maxVisibleToolCalls`，默认 50）逻辑与测试文案，改为在展开
  的组面板内显示。
