# 78 — 时间线树状连接线与 Thinking 行对齐调研（R8-07）

> 只读来源：`github-app-no-soure/files/github-exe-extracted/assets/`
> 主要切片：`Conversation-DTjFx5aJ.js`（`Gl` 思考行、`Ad`/`jd` agent-loop rail、`zd` rail 头、`xd`/`Cd` 步骤列表、`wd` 嵌套项）、`sessionDisclosure-CTf4nkfc.js`、`useConversationTaskOpener-Bff7rtj7.js`、`useConversationTaskOpener-Fs_o9AXK.css`；
> 样式：`frontend/src/styles/original/app-base.part1.css`、`part2.css`、`part8.css`。
> 重建文件：`frontend/src/features/conversation/ConversationTreeLine.tsx`（新建）、`ThoughtRow.tsx`、`ReasoningBlock.tsx`。

## 1. 原版结构

### 1.1 思考行（`Gl`，`Conversation-DTjFx5aJ.js`）

- 根节点：`data-testid="assistant-reasoning-progress"`、`data-a11y-chat-announcement="reasoning"`、`data-a11y-announcement-id`、`data-a11y-chat-announcement-copy`、`data-streaming`（仅进行中）。
- 触发按钮：由 `jc`（disclosure row）渲染，`data-testid="assistant-reasoning-toggle"`，图标为 `<Nn size={12} className="text-muted" />`（思考气泡，非 spinner；hover/focus 或展开时切换为 chevron）。
- 文案：进行中为 `Thinking`（`Wl` shimmer），完成后为 `hi(startedAt, completedAt)` → 重建为 `Thought for <n>s`。进行中且折叠时追加 `·` + 首行摘要（`kr`，`text-disabled`）；5 秒后显示 `S to expand` 快捷键提示（`conversation.reasoning.toggle`）。
- 展开体：`data-testid="assistant-reasoning-body"`、`data-selectable="true"`，内容容器 `div className="ml-[6.5px] border-l border-muted pl-4"`，内部 `ma`（Markdown）渲染推理文本。
- 无内容（trim 后长度为 0）返回 `null`。

### 1.2 Agent loop rail（`Ad` / `jd`，同文件）

原版把同一轮里的 assistant 步骤折叠成一条左侧 rail：

- 根节点：`data-testid="agent-loop"`、`data-agent-loop-design="rail"`、`data-agent-loop-state`（`live`/`settled`）、`data-agent-loop-settling`、`data-agent-loop-id`、`data-entities`。
- 线宿主：`<div aria-hidden="true" className="relative" style={{ overflowX: 'visible', overflowY: 'clip' }} />`；布局 hook `Sc(containerRef, overlayRef, rowIds, !settling, reducedMotion)` 按 `data-row-id` 测量各步骤行位置后在宿主内绘制竖线（CSS 中没有任何 `[data-agent-loop*]` 静态规则，说明原版竖线由运行时测量绘制）。
- rail 头（`zd`）：`button className="group/head relative flex h-5 max-w-full cursor-pointer items-center rounded-[6px] border-0 bg-transparent p-0 pl-5.5 text-left text-muted ..."`；chevron `absolute top-1 left-px flex size-3`（12px，中心 7px），展开时 `rotate-90`；收起且 live 时在 `left-0 size-3.5` 显示进度指示。
- 步骤列表（`xd`/`Cd`）：`<ol aria-label="Steps" className="m-0 list-none p-0">`，行 `li className={Ro}` > `div.relative.min-h-0`；可折叠步骤行按钮 `group/line relative flex h-[26px] w-full min-w-0 cursor-pointer items-center gap-2 border-0 bg-transparent pr-1.5 pl-5.5 text-left text-body-medium leading-body-ui text-muted ...`。
- 嵌套项（`wd`）：`className="flex flex-col gap-4 pt-1 pb-3 pl-5.5"`（`under="loop"`）或 `pl-11`（`under="line"`）。

### 1.3 其他两处线索（非时间线连接线）

- `sessionDisclosure-CTf4nkfc.js`：工作区嵌套会话的展开/收起按钮，`absolute bottom-0 top-0 z-raised my-auto size-5 ...`，通过 `disclosureLeftPx` 控制左偏移——是侧栏树节点的控件定位，不是 transcript 竖线。
- `useConversationTaskOpener-Bff7rtj7.js` / `.css`：只含 `_rail-sweep_` 扫光动画与 `.f` 折叠渐变，无连接线边框。

### 1.4 原版 CSS 规则（`frontend/src/styles/original`）

- `app-base.part1.css`：`.pointer-events-none`、`.absolute`、`.top-0`、`.bottom-0`、`.left-\[6\.5px\] { left: 6.5px }`、`.left-\[7\.5px\]`、`.left-\[3px\]`、`.ml-\[6\.5px\] { margin-left: 6.5px }`。
- `app-base.part2.css`：`.border-l { border-left-width: var(--edge-width,1px) }`、`.border-muted`、`.border-default`、`.w-px`。
- `app-base.part8.css`：`[data-conversation-row-layout]` 网格（`--conversation-row-content-width: 45.25rem`、`--conversation-row-breakout-width: 69.25rem`，`grid-column: content-start/content-end`）及 `[data-wide-content-expanded]` 的 breakout 规则；重建的 `ConversationTimeline` 每行外层使用 `pr-6 pl-5`（gutter 20px）。
- 没有独立的 tree/connector CSS 类；唯一静态竖线规则是思考展开体的 `border-l border-muted` 与 `launch.css` 的 `._work_... { border-left: 1px solid var(--border-color-muted); margin-left: 6.5px; padding: .5rem 0 0 1rem }`（与 `ml-[6.5px] border-l border-muted pl-4` 同一几何）。

## 2. 几何对齐推导

| 元素 | 尺寸/偏移 | 中心线 |
|---|---|---|
| 思考图标容器 `size-3.5`（14px），位于行内容左缘 | 0..14px | 7px |
| 原版展开体竖线 `ml-[6.5px] border-l`（1px） | 6.5..7.5px | 7px |
| rail 头 chevron `left-px size-3`（12px） | 1..13px | 7px |
| 文案起点：`size-3.5` + `gap-2`（8px） | 22px | 等于原版 `pl-5.5` = 22px |

结论：时间线竖线必须落在相对行内容左缘 `left: 6.5px` 的 1px `border-l border-muted` 上，才能同时与思考行图标中心（7px）、展开体竖线（7px）和 rail 头 chevron 中心对齐；行内文案缩进 `pl-5.5`（或 icon + `gap-2`）保持 22px。

## 3. 重建实现

- 新增 `ConversationTreeLine.tsx`：
  - `CONVERSATION_TREE_LINE_CLASS = 'pointer-events-none absolute top-0 bottom-0 left-[6.5px] w-0 border-l border-muted'`。
  - `<ConversationTreeLine active? className? />` 渲染 `div[aria-hidden][data-conversation-tree-line][data-active?]`；`active` 只打 `data-active` 标记，颜色保持 `border-muted`（与原版一致，原版竖线不随 live/settled 变色，进度反馈由行内 `Working`/shimmer 承担）。
  - 绝对定位依赖最近的 `relative` 祖先：`top-0 bottom-0` 使其随容器内容高度自适应，从顶部一直延伸到底部。
- `ThoughtRow.tsx` / `ReasoningBlock.tsx`：
  - 根 `assistant-reasoning-progress` 增加 `relative`，为可选 `treeLine` 提供定位上下文。
  - `ReasoningActivityRowProps` / `ThoughtRowProps` / `ReasoningBlockProps` 新增可选 `treeLine?: boolean`、`treeLineClassName?: string`；为 true 时在按钮之前渲染 `<ConversationTreeLine active={isActive} className={treeLineClassName} />`（DOM 顺序在按钮前，按钮内图标为 `relative` 后绘制，线从图标下方穿过）。
  - 保留原有 R7-04 reasoning 契约：`Thinking`/`Thought for Ns`、`data-testid`、`data-standalone-reasoning`、`data-entities="reasoning"`、`reasoning_delta`/`reasoning` 事件字段解析不变，展开体仍为 `ml-[6.5px] border-l border-muted pl-4`。
  - 思考行按钮 `gap-2` + `size-3.5` 图标 = 文案起点 22px，与原版 `pl-5.5` 一致；无需额外缩进。

## 4. 与原版的差异

- 原版 rail 竖线是 `Sc` 测量 `data-row-id` 行后程序化绘制；重建为声明式 `border-l` 绝对定位 div，高度由父容器（分组 wrapper）决定，无需 ResizeObserver。对纯静态/流式追加分组外观等价，但不绘制原版 live 进度的 `Id` 淡入进度行。
- 原版 agent-loop 分组（`agent-loop`、`steps`、嵌套 `wd`、rail 头摘要 `Worked`/耗时/增删行）属于更上层的 loop 建模，本轮未重建；`ConversationTreeLine` 提供基础竖线原语，供 `ConversationTimeline`（R8-06）在分组 wrapper 上接入。
- `active` 标记仅暴露 `data-active` 属性，不改变边框颜色；若后续需要 live 强调，可在 CSS 中以 `[data-conversation-tree-line][data-active]` 覆盖。
- 原版 `ConversationTimeline` 行使用 `pr-6 pl-5` gutter（20px）；若把 `ConversationTreeLine` 放在包含该 padding 的外层 wrapper 上，需要传 `className="left-[26.5px]"`（20 + 6.5）；若放在内容列（padding 之内）的 `relative` 容器上则默认 `left-[6.5px]` 即可对齐图标中心。推荐后者。
