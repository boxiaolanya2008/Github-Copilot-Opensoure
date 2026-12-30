# 56 — 对话区 / 工具卡片 / 斜杠菜单 CSS class 审计（R5-13）

关联任务：R5-13（`feat/r5-13-conv-css-audit`）。本文件对照原版 bundle 与重建项目 `frontend/src/features/conversation/**`、
`frontend/src/features/composer/**`、`frontend/src/pages/ChatDetailPage.tsx` 使用的 CSS class，列出重建代码引用但
`frontend/src/styles/original/**` 中**不存在**的类、原版存在但重建缺省的关键布局属性，并给出截图 #11（文字重叠）与
截图 #12（卡片样式不符）的 CSS 根因和按优先级排序的修复建议。本任务只做审计/测试/文档，不修改组件代码。

## 1. 对照来源

| 来源 | 路径 | 用途 |
|---|---|---|
| 原版对话 bundle | `github-app-no-soure/files/github-exe-extracted/assets/Conversation-DTjFx5aJ.js` | 对话时间线、消息气泡、工具卡片、`data-testid="conversation-body"` 等 class |
| 原版 composer bundle | `.../assets/composer-DIv7Hazy.js`、`NewSessionComposer-1icX4weC.js` | 输入框、模式/模型菜单、斜杠命令 |
| 原版菜单/壳层 | `.../assets/button-group-C7CH_e9N.js`、`App-CadoFbyw.js` | 菜单弹层 `rounded-large surface-floating bg-clip-padding`、菜单项高亮 `before:` 伪元素 |
| 原版样式 | `frontend/src/styles/original/app-base.part1–8.css`、`github-theme.part1–2.css`、`composer.css`、`composer-extras.css`、`diff-surface.css`、`diff-viewer.css`、`index.css` | 判断 class 是否真正生成、其 `line-height` / `display` / `padding` / `position` / `z-index` 声明 |
| 重建源码 | `frontend/src/features/conversation/*.tsx`、`frontend/src/features/composer/*.tsx`、`frontend/src/pages/ChatDetailPage.tsx`、`frontend/src/shell/classes.ts` | 当前使用的 class |

方法：重建项目**没有自己的 Tailwind 构建**，`frontend/src/main.tsx` 直接 `import './styles/original/index.css'`，即原版 bundle
编译产物。因此原版 bundle 未生成过的工具类（新变体、新任意值、新透明度）在运行期不存在，对应 `className` 完全无效。
测试 `tests/conversation-css.test.ts` 在 node 中扫描上述源文件的 class 字符串字面量，逐个在原版 CSS 中按转义选择器匹配。

## 2. 关键前提：原版 CSS 是预编译产物

- 原版 CSS 中确实存在大量工具类：`text-body-ui`、`leading-body-ui`、`text-body-medium`、`text-body-small`、
  `text-caption`、`text-code-block`、`leading-code-block`、`rounded-large/medium/small/compact`、`bg-default`、`bg-muted`、
  `border-muted`、`surface-floating`、`surface-overlay`、`shadow-floating-medium/small`、`z-base/z-raised/z-popup/
  z-context-menu/z-dialog`、`before:z-underlay`、`data-highlighted:before:z-underlay`、`group-hover/message:opacity-100` 等。
- 字体尺寸与行高是**分离**的工具类：`.text-body-ui { font-size: var(--text-body-ui) }` 只设字号，不加 `leading-*`
  时行高继承 `html { line-height: 1.5 }`（`app-base.part1.css:1305`）。原版约定是 `text-body-ui leading-body-ui`、
  `text-caption leading-caption` 成对使用；重建组件有 159 处 `text-body-ui/text-body-small/text-caption` 未同行写 `leading-*`
  （多数仍在 `leading-*` 祖先或可接受继承 1.5 的文本上，但工具卡片标题行、状态 chip、muted 说明行需要逐个核对）。
- `--leading-body-ui` 是绝对长度 `1.25rem`（不是无单位倍数），祖先行高不会改变它；父级未设时回落到 1.5。
- 原版 JS 用 `data-*` 属性（`data-testid`、`data-highlighted`、`data-visible`、`data-conversation-empty-state` 等）驱动样式，
  语义名（`conversation-header`、`user-message-bubble`、`tool-call-row`、`diff-content` 等）多数是 `data-testid` 或
  `data-selection-boundary` 值，**不是** CSS 类；重建代码把它们当 `className` 使用时不会命中任何规则。

## 3. 逐组件对照表

| 组件（文件） | 重建使用的关键 class | 原版对应（bundle / CSS） | 原版 CSS 是否存在 | 布局属性缺失 / 被覆盖 / 备注 |
|---|---|---|---|---|
| 会话头部（`ChatDetailPage.tsx`） | `flex h-11 shrink-0 items-center`；标题 `min-w-0 flex-1`；动作区 `absolute top-0 right-0 z-40 flex h-11 items-center gap-1 pr-2` | 原版头部同样 `h-11`，但动作区与标题通过 `pr-*` / 网格分栏避免覆盖 | 存在 | 标题容器没有为绝对定位的动作区预留右侧内边距，长会话标题会伸到 Run / 面板开关按钮下方（截图 #11 候选根因之一） |
| 无模型提示条（`ChatDetailPage.tsx`） | `mb-2 flex ... rounded-large border border-muted bg-default px-3 py-2 text-body-ui text-default` | 原版提示条 | 存在 | `text-body-ui` 未配 `leading-body-ui`，多行时行高继承 1.5 而非 1.25rem |
| 发送错误条（`ChatDetailPage.tsx`） | `mb-2 ... rounded-large border border-danger bg-default ... text-body-ui text-danger` | 原版红色边框用 `border-danger-emphasis` / `border-danger-muted`（`app-base.part2.css:5038,5042`） | **`border-danger` 不存在** | `.border` 只设 `border-style/width`，颜色取决于 `--tw-border-style` 与 currentColor；无专用危险边框色，卡片边框与设计不符（截图 #12 候选） |
| 滚动容器（`ChatDetailPage.tsx`） | `peer relative min-h-0 flex-1 overflow-y-auto focus-visible:outline-none`，`data-testid="conversation-body"` | 原版 `data-testid="conversation-body"` 同义 | 存在 | 正常 |
| 底部 composer 浮层（`ChatDetailPage.tsx`） | `pointer-events-none absolute inset-x-0 bottom-0 z-20`；状态区 `conversation-status-area` | 原版 `conversation-status-area` 是语义 hook，不是 CSS 类 | `conversation-status-area` 无 CSS | 无规则（无副作用）；底部 spacer 固定 184px，内容渐高时可能与 composer 重叠 |
| 消息行（`MessageBubble.tsx`） | `group/message my-2 flex w-full justify-end` / `group/message flex w-full justify-start` | 原版 `group/message` 行 | 存在 | 正常 |
| 用户气泡 | `w-fit max-w-full text-body-medium font-normal rounded-large px-3 py-2.5 ml-auto bg-muted`；pending `border-overlay border-overlay-dashed bg-default opacity-75` | 原版用户气泡 `rounded-large bg-muted px-3 py-2.5` | 存在（`border-overlay-dashed` 存在） | 正常 |
| 助手正文（`MessageBubble.tsx` MARKDOWN_ROOT_CLASS） | `min-w-0 wrap-anywhere !text-body-medium !leading-[1.5] [&>*]:my-0 ...` | 原版 `prose` 容器 + `text-body-medium` 行高 1.5（`composer-extras.css` `.agent-transcript-text`） | 全部存在 | 正常；注意 `[&>*]:my-0` 覆盖了 `.prose` 的段落外边距，这是有意对齐原版紧凑排版 |
| 消息操作条 | `transition-opacity duration-150 pointer-events-none opacity-0 group-hover/message:pointer-events-auto group-hover/message:opacity-100 ...` | 原版相同 | 存在 | 正常 |
| 空态（`ConversationEmptyState.tsx` / `ConversationTimeline.tsx`） | mark 容器 `opacity-0 animate-onboarding-word-reveal`；提示容器 `absolute mt-16 max-w-xl px-4`；提示 `prose text-body-ui text-muted text-center ...` | 原版空态位于 `data-conversation-empty-state` 的 `w-full pt-[10px] pb-6` 流式布局内 | 存在 | 提示用 `absolute` 且无定位四边，脱离文档流后按静态位置放置；父级 `flex flex-col items-center` 没有 `relative`，依赖滚动容器的 `relative`。提示较长或 mark 动画完成隐藏时会与 mark/相邻区域视觉重叠（截图 #11 候选） |
| 时间线工具列表（`ConversationTimeline.tsx`） | `tool-list`、`tool-call-list` 等语义名 | 原版使用 data 属性 + 工具卡片 | 语义类无 CSS | 无布局属性（不影响显示，仅测试钩子） |
| 通用工具行（`ToolCallRow.tsx`） | TRIGGER `flex w-full cursor-pointer items-center gap-2 text-left text-body-ui leading-body-ui text-muted`；命令预览 `h-[1lh] ... font-mono text-code-inline`；状态 chip `text-caption tabular-nums` | 原版对话工具行 `text-body-ui leading-body-ui`，`h-[1lh]` 存在 | 存在 | 状态 chip 的 `text-caption` 未配 `leading-caption`，继承 1.5 而非 1.3333；chip 与标题 `h-[1lh]` 对齐时基线会偏移 1–2px |
| BashTool / SearchTools / ReadFileTool / WriteFileTool / EditFileTool / McpToolCard / PlanToolCard | 复用 `TRIGGER_CLASS`、`rounded-medium border border-muted bg-default`、`text-code-block leading-code-block font-mono` | 原版卡片表面 `rounded-large surface-floating` 或 `border border-muted bg-default` | 存在 | 卡片表面未使用 `surface-floating` / `shadow-floating-small`，与截图 #12 “卡片样式不符”相关（扁平、无浮层描边） |
| DiffToolCard | 根容器 `diff-content max-h-96 overflow-auto`；`data-testid="diff-tool-surface"` | `diff-content` 是原版 `data-selection-boundary="diff-content"` 的取值（见 `features/diff/DiffSurface.tsx:182`），`diff-surface.css` 只定义 `.diff-row` / `.diff-cell` 等 | **`diff-content` 不存在** | 作为 className 无效；行号/文本栅格依赖 `.diff-row`（`display:grid; font-size:12px; line-height:20px`），容器没有 selection boundary 属性，diff 卡片内文本无统一行高与选区边界 |
| ConversationFilePreview | `sticky left-0 shrink-0 select-none bg-[var(--background-color-diffBlob-normalNum)] text-right text-muted` | 原版写作 `bg-[color:var(--background-color-diffBlob-normalNum)]` 或 `bg-diffBlob-normalNum`（`app-base.part3.css:284,922`） | **该任意值写法不存在** | 行号列背景透明，diff/代码预览时行号与代码列底色不一致，看起来像文本错位重叠（截图 #12 候选） |
| Attachments | 图片遮罩 `pointer-events-none absolute inset-0 ... bg-default/30`；预览 `fixed inset-0 z-50 ... bg-image-preview-backdrop p-6` | 原版遮罩只用 `bg-default/20/40/50/55/60/80`；图片预览背景是 `!bg-image-preview-backdrop`（`app-base.part3.css:132`） | **`bg-default/30`、`bg-image-preview-backdrop` 不存在** | 附件上的状态蒙层与全屏图片预览背景透明，图片预览时底层对话文字直接透出叠在预览上（截图 #11 “文字重叠”最直接根因） |
| MessageActions | `disabled:pointer-events-none disabled:opacity-50 aria-disabled:pointer-events-none aria-disabled:opacity-50` | 原版 CSS 只有裸 `.pointer-events-none`，没有任何 `disabled:` / `aria-disabled:` pointer-events 变体 | **`disabled:pointer-events-none`、`aria-disabled:pointer-events-none` 不存在** | 禁用按钮仍可拦截点击（`opacity-50` 存在，仍会变淡），点击命中错误元素 |
| McpElicitationDialog | 背板 `absolute inset-0 bg-black/40`；面板 `max-h-[70vh] w-[min(32rem,calc(100vw-2rem))] ... rounded-large border border-default bg-default shadow-floating-medium` | 原版遮罩用 `bg-black/15` 或 `bg-black/25`；原版对话框宽度用 `w-96/w-80` + `max-w-[calc(100vw-2rem)]` | **`bg-black/40`、`w-[min(32rem,calc(100vw-2rem))]` 不存在** | 背板完全透明（底层对话文字与弹窗文字叠加，截图 #11）；宽度约束失效，宽屏下面板可能撑满或内容宽度异常（截图 #12） |
| PermissionPrompt | `relative z-dialog flex w-full max-w-[420px] ... rounded-large surface-overlay text-default shadow-large` | 原版浮层阴影用 `shadow-floating-medium` / `shadow-floating-large` | **`shadow-large` 不存在** | 权限弹窗失去阴影，与背景融为一体（截图 #12 卡片样式不符） |
| Composer 根 / 输入框（`MessageComposer.tsx`） | 根 `relative`；输入区 `relative z-raised has-[[data-rich-composer-typeahead-menu]]:z-popup`；`data-prompt-composer-v2`、`grid grid-cols-[auto_minmax(0,1fr)_auto] items-end gap-1 px-2 py-1.5`；textarea `block w-full resize-none border-0 bg-transparent px-1 py-1 text-body-medium text-default` | 原版 `data-prompt-composer-v2` + `data-prompt-composer-input-region` 同一套网格；`composerBoxToneClass` 的 `border` / `border-[color:var(--mode-*-muted)]` / `outline-1 -outline-offset-1` / `surface-edge shadow-depth-small` 均存在 | 存在 | textarea 用 `text-body-medium`（0.875rem）而原版 composer 输入行使用 `text-body-ui leading-body-ui` 或 `!text-body-medium` 配 1.5；未设 `leading-body-ui`，placeholder 绝对定位 `top-1 right-2 left-1 text-body-medium` 与 textarea 行高不同步时会出现占位符与输入文字上下错位 |
| 斜杠菜单 / 提及菜单（`ComposerMenu.tsx`） | 弹层 `z-context-menu flex min-w-48 flex-col rounded-large surface-floating bg-clip-padding px-1 py-2 shadow-[var(--shadow-floating-border-medium)]`；内层 `group/menu-popup ... overflow-y-auto overscroll-contain px-0.5 py-1`；菜单项 `group/item text-body-ui leading-body-ui rounded-medium flex min-h-7 w-full ... px-2 py-1`，高亮 `data-highlighted:before:absolute ... before:z-underlay before:rounded-medium before:bg-control-transparent-hover` | `button-group-C7CH_e9N.js`：弹层 `rounded-large surface-floating bg-clip-padding px-1 py-2`；菜单项 `text-body-ui leading-body-ui grid/grid-cols-[0.875rem_1fr_auto] min-h-7 rounded-medium px-2 py-1`，高亮 `hover/focus-visible/data-highlighted: before:z-underlay before:bg-control-transparent-hover`（`app-base.part5/6` 有对应选择器） | 全部存在 | 位置全部由 JS `getBoundingClientRect` + `position:fixed; zIndex:80` 计算（`ComposerMenu.tsx:143-157`） | 定位逻辑硬编码 `side="top"`（`MessageComposer.tsx` 所有菜单调用），无可用空间检测/翻转；锚点 `<span className="absolute inset-0">` 相对最近定位祖先铺满整块（斜杠菜单锚点是整个 composer 根），`rect.top` 取的是容器顶而非光标行，菜单会向上盖住输入区或与上方消息文字重叠（截图 #11 候选）；原版使用 floating-ui `side`/`available-height` 自适应。另外菜单项 `style` 里内联写了一组颜色/圆角/阴影回退变量，与 `surface-floating` 叠加时以 `surface-floating` 令牌为准，内联 `borderRadius` 覆盖 `rounded-large`（12px 常量）需核对与 `--border-radius-large` 一致 |
| 菜单项 / 底部工作区/模型/模式按钮 | `flex h-7 ... rounded-medium border-0 bg-transparent px-2 text-body-small text-default hover:bg-control-transparent-hover` | 原版按钮 `h-7 px-2 text-body-small`；`text-body-small` 单独使用（继承 1.5 行高，原版同样写法） | 存在 | 正常 |
| 右侧面板 / 其他 | `RightPanel` 等不在本次对话/斜杠审计范围 | — | — | — |

## 4. 失效类清单（重建引用，原版 CSS 未生成）

以下 11 个类在原版预编译 CSS 中不存在（`tests/conversation-css.test.ts` 以白名单锁定，新增即失败）：

| 失效类 | 使用位置 | 原版可用替代 | 后果 |
|---|---|---|---|
| `bg-image-preview-backdrop` | `Attachments.tsx:422` | `!bg-image-preview-backdrop`（`app-base.part3.css:132`） | 图片预览背景透明，底层文字透出 |
| `bg-default/30` | `Attachments.tsx:254` | `bg-default/20` 或 `bg-default/40`（`app-base.part3.css`） | 附件状态蒙层透明 |
| `bg-black/40` | `McpElicitationDialog.tsx:1406` | `bg-black/25`（原版仅生成 `/15`、`/25`） | 对话框背板透明，文字叠加 |
| `border-danger` | `ChatDetailPage.tsx:343` | `border-danger-emphasis` 或 `border-danger-muted`（`app-base.part2.css:5038,5042`） | 错误条边框色不受控 |
| `shadow-large` | `PermissionPrompt.tsx:103` | `shadow-floating-medium` 或 `shadow-floating-large`（`app-base.part4.css:637`） | 权限弹窗无阴影 |
| `w-[min(32rem,calc(100vw-2rem))]` | `McpElicitationDialog.tsx:1420` | `w-96 max-w-[calc(100vw-2rem)]`（原版 `max-w-[calc(100vw-2rem)]` 存在） | 对话框宽度不受控 |
| `bg-[var(--background-color-diffBlob-normalNum)]` | `ConversationFilePreview.tsx:305` | `bg-[color:var(--background-color-diffBlob-normalNum)]` 或 `bg-diffBlob-normalNum` | 行号列背景透明 |
| `diff-content` | `DiffToolCard.tsx:552` | 作为属性 `data-selection-boundary="diff-content"`（参考 `features/diff/DiffSurface.tsx:182`），而非 className | className 无任何规则 |
| `aria-[invalid=true]:border-danger` | `McpElicitationDialog.tsx:572` | `aria-[invalid=true]:border-danger-emphasis` / `border-danger-muted`（原版仅生成 `border-danger-emphasis`、`border-danger-muted`，无裸 `border-danger`） | 表单校验失败时输入框无红色边框 |
| `disabled:pointer-events-none` | `MessageActions.tsx` 等多处 | 原版无此变体，需删除并通过逻辑禁用或不依赖该变体 | 禁用态仍拦截点击 |
| `aria-disabled:pointer-events-none` | `MessageActions.tsx` 等多处 | 同上 | 同上 |

## 5. 截图 #11（文字重叠）的 CSS 根因

按证据强度排序：

1. **模态/预览背景类未生成**：`McpElicitationDialog` 的 `bg-black/40`、`Attachments` 的 `bg-image-preview-backdrop` 与
   `bg-default/30` 在原版 CSS 中都不存在。背板完全透明，弹窗/预览内容直接叠在底层对话文字上，视觉上就是两层文字重叠。
2. **斜杠菜单锚点与固定 `side="top"`**：`ComposerMenu` 通过 `position:fixed + zIndex:80` 手动定位，锚点
   `<span className="absolute inset-0">` 在斜杠 typeahead 处相对整个 composer 根铺满，而 `MessageComposer` 所有菜单硬编码
   `side="top"`、`maxHeight:320`，不检测视口/上方剩余空间。首页态或输入框位于底部时菜单必然压住输入区文字。
3. **空态提示 `absolute mt-16` 脱离文档流**：`ConversationEmptyState`/`ConversationTimeline.EmptyState` 的提示容器
   `absolute mt-16 max-w-xl px-4` 没有定位四边，父级无 `relative`，定位参照滚动容器；mark 动画结束被设为 `opacity:1`
   仍占位，提示与 mark 的相对位置只靠 `mt-16` 常量维持，字体/缩放变化时重叠。
4. **头部标题未给绝对定位动作区留空间**：`ChatDetailPage` 标题 `min-w-0 flex-1` 无 `pr-*`，动作区
   `absolute top-0 right-0 z-40 h-11`；长标题被按钮覆盖。
5. **Diff 预览行号列背景缺失**：`bg-[var(...)]` 语法错误导致行号列透明，行号与代码文本看起来左右挤压/重叠。

## 6. 截图 #12（卡片样式不符）的 CSS 根因

1. **系统性原因**：重建前端直接加载原版预编译 CSS，任何“新写”的工具类都不会被生成。上表 10 个失效类就是全部差异来源；
   除此之外重建组件引用到的原版工具类（测试中 `KNOWN_MISSING_CLASSES` 之外）均能在原版 CSS 命中。
2. **卡片表面/描边走样**：权限弹窗 `shadow-large` 缺失 → 无阴影；MCP 对话框 `bg-black/40` 背板缺失且宽度 class 失效 →
   尺寸与层次都不对；发送错误条 `border-danger` 缺失；工具卡片多用 `border border-muted bg-default` 而非原版
   `rounded-large surface-floating shadow-floating-small`，显得扁平。
3. **行高不一致**：`text-body-ui` / `text-caption` 只设 font-size，未配 `leading-body-ui` / `leading-caption` 的标题行、
   状态 chip（`text-caption`）、提示条继承 1.5，而原版对应位置是 1.25rem / 1.3333，卡片内文字基线偏移。
4. **菜单弹层内联样式覆盖**：`ComposerMenu` 的 `style` 同时写 `borderRadius`、`boxShadow`、`backgroundColor`、`border`，
   与 `rounded-large surface-floating bg-clip-padding shadow-[...]` 的令牌体系并行；令牌主题切换（github-theme）时内联回退值
   与 `surface-floating` 实际令牌不一致会导致卡片底色/圆角/阴影偏差。
5. `diff-content` 作为 className 无效：diff 卡片内没有 `.diff-row` 的字号 12px/行高 20px 兜底时，行号与文本列高不一致。

## 7. 修复清单（按优先级，供其他 worker 使用）

P0（直接对应截图 #11 / #12，且改动最小）：

1. `frontend/src/features/conversation/Attachments.tsx:422`：`bg-image-preview-backdrop` → `!bg-image-preview-backdrop`；
   第 254 行 `bg-default/30` → `bg-default/20` 或 `bg-default/40`。
2. `frontend/src/features/conversation/McpElicitationDialog.tsx:1406`：`bg-black/40` → `bg-black/25`；
   第 1420 行 `w-[min(32rem,calc(100vw-2rem))]` → `w-96 max-w-[calc(100vw-2rem)]`。
3. `frontend/src/pages/ChatDetailPage.tsx:343`：`border-danger` → `border-danger-emphasis`；头部标题容器补 `pr-24`（或把动作区改为
   非绝对定位的 flex 子项），避免长标题与按钮重叠。
4. `frontend/src/features/conversation/PermissionPrompt.tsx:103`：`shadow-large` → `shadow-floating-medium`。
5. `frontend/src/features/conversation/ConversationFilePreview.tsx:305`：
   `bg-[var(--background-color-diffBlob-normalNum)]` → `bg-[color:var(--background-color-diffBlob-normalNum)]`（或 `bg-diffBlob-normalNum`）。
6. `frontend/src/features/conversation/DiffToolCard.tsx:552`：去掉 `className="diff-content"`，改为
   `data-selection-boundary="diff-content"`。

P1（交互/布局）：

7. `frontend/src/features/conversation/MessageActions.tsx`（及同类）：移除不存在的 `disabled:pointer-events-none`、
   `aria-disabled:pointer-events-none`，禁用文案/复制按钮保持 `disabled` 属性即可。
8. `frontend/src/features/composer/MessageComposer.tsx` + `ComposerMenu.tsx`：按视口空间决定 `side`（空间不足时翻转），
   斜杠 typeahead 菜单锚点改为输入行/光标位置的矩形，避免 `absolute inset-0` 铺满整个 composer；或直接移除内联
   `backgroundColor/borderRadius/boxShadow` 回退，统一用 `surface-floating` 令牌。
9. `frontend/src/features/conversation/ConversationEmptyState.tsx` / `ConversationTimeline.tsx`：空态提示容器改为流式
   `mt-4`（去掉 `absolute`），或给父级 `relative` 并用 `absolute top-full` 明确锚定在 mark 下方。

P2（视觉一致性）：

10. 工具卡片表面按原版补 `surface-floating shadow-floating-small`（或至少 `rounded-large`），与截图 #12 对齐。
11. 为 `text-caption` 状态 chip、`text-body-ui` 提示条补 `leading-caption` / `leading-body-ui`。
12. 本审计白名单同步收回：每修掉一个失效类，从 `tests/conversation-css.test.ts` 的 `KNOWN_MISSING_CLASSES` 删掉一行。

## 8. 验证

```bash
npx vitest run tests/conversation-css.test.ts
```

测试内容：原版关键工具类存在性；扫描对话/斜杠菜单/会话页源码中全部 class 字面量，断言缺失集合等于
`KNOWN_MISSING_CLASSES`（11 项）；断言每个失效类都在本文件有记录；断言本文件与子系统文档记录本轮（R9-B-07）审计。

## 9. 第九轮（R9-B-07）class 合规审计与同步（2026-12-30）

审计基线：`origin/master` `42286d3`（首次审计基线 `8dbc5de`；两者在扫描范围内无差异，已合入第九轮 B 域 R9-B-01/02/03/04/05/06/08/09 与 A 域 R9-A-09 的实现）。
扫描范围：`tests/conversation-css.test.ts` 覆盖的 `frontend/src/features/conversation/*.tsx`、
`frontend/src/features/composer/*.tsx`、`frontend/src/pages/ChatDetailPage.tsx`；本轮新增的 `DirectoryTree.tsx`、
`LibraryMenu.tsx`、`fileTypeIcons.tsx` 由目录全量枚举自动纳入扫描。`frontend/src/styles/original/**` 未被修改。

### 9.1 校验结果

| 命令 | 结果 |
|---|---|
| `node tools/css-verify.mjs` | PASS — 23/23 identical, 0 different（`frontend/src/styles/original/**` 与 git `css-baseline` 语义一致，未改动任何 CSS 文件） |
| `npx vitest run tests/conversation-css.test.ts` | 6 passed（原版关键类存在性、缺失集合等于白名单、白名单无过期项、失效类文档化、子系统文档登记） |
| `KNOWN_MISSING_CLASSES` | 仍为 11 项，本轮未新增、未删除；原 11 项仍全部被源码引用（stale 断言通过），§4 的替代方案继续有效 |

结论：本轮新增的 class 全部命中原版预编译 CSS，没有需要登记到 `KNOWN_MISSING_CLASSES` 的新失效类，也没有因修复旧类而需要收缩白名单。测试文件补充了对本文件与子系统文档出现 `R9-B-07` 标记的断言，保证后续文档同步。

### 9.2 本轮新增 class 清单（均存在于 `frontend/src/styles/original/**`）

按本轮引入这些 class 的组件分组；每个 token 都按 §1 的转义选择器规则在原版 CSS 中匹配成功。

| 组件 / 文件 | 本轮新增 class |
|---|---|
| `ConversationStatusBar.tsx`（R9-A-09） | `!gap-0` `!gap-y-0` `!p-0` `[&>div]:px-1` `[&>div]:py-2` `bg-attention-emphasis` `bg-danger-emphasis` `bg-neutral-emphasis` `bg-success-emphasis` `bottom-full` `cursor-pointer` `data-popup-open:bg-control-transparent-hover` `divide-subtle` `divide-y` `focus-visible:-outline-offset-1` `left-0` `max-h-[calc(100vh-2rem)]` `max-w-none` `mb-2` `mx-2` `overflow-y-auto` `w-48` `w-80` `z-overlay` `surface-floating` `shadow-[var(--shadow-floating-border-medium)]` `rounded-large` `rounded-full` `size-7` |
| `LibraryMenu.tsx`（R9-B-05） | `after:-left-0.5` `after:-translate-y-1/2` `after:absolute` `after:bg-accent-emphasis` `after:content-[""]` `after:h-5` `after:rounded-full` `after:top-1/2` `after:w-1` `bg-clip-padding` `bg-control-transparent-hover` `bg-transparent` `border-0` `cursor-pointer` `fixed` `focus-visible:outline-2` `focus-visible:outline-focus-default` `focus-visible:outline-offset-1` `font-medium` `gap-2` `hidden` `hover:underline` `inset-0` `items-baseline` `items-center` `justify-between` `leading-body-small` `min-h-0` `min-h-8` `min-w-0` `min-w-48` `outline-none` `overflow-y-auto` `overscroll-contain` `p-0` `p-2` `pb-1` `pointer-events-none` `px-2.5` `py-1.5` `relative` `right-0.5` `rounded-full` `rounded-large` `rounded-medium` `rounded-small` `select-none` `shrink-0` `surface-floating` `text-accent` `text-body-small` `text-caption` `text-default` `text-left` `text-muted` `top-0` `transition-colors` `truncate` `w-2` `w-full` `z-context-menu` |
| `MessageComposer.tsx`（R9-B-06） | `gap-1.5` `hover:underline` `justify-between` `leading-none` `max-w-40` `mb-1` `right-14` `rounded-small` `text-accent` `text-body-ui` |
| `DirectoryTree.tsx`（R9-B-03） | `border-muted` `border-t` `cursor-pointer` `duration-150` `ease-out` `flex` `flex-1` `flex-col` `focus-visible:outline-2` `focus-visible:outline-focus-default` `font-mono` `gap-2` `hover:text-default` `inline-flex` `items-center` `leading-code-block` `min-w-0` `overflow-auto` `pr-0.5` `px-3` `py-0.5` `py-1.5` `relative` `shrink-0` `text-body-small` `text-code-block` `text-default` `text-muted` `transition-transform` `truncate` |
| `DiffToolCard.tsx` / `FileChangesTool.tsx`（R9-B-08） | `bg-default` `bg-muted` `border` `border-b` `border-l` `border-muted` `break-all` `flex-1` `flex-col` `font-mono` `leading-code-block` `max-h-96` `min-w-0` `ml-[6.5px]` `ml-auto` `mt-1` `overflow-auto` `overflow-hidden` `pl-4` `pr-3` `px-3` `py-1.5` `py-2` `rounded-medium` `select-text` `text-body-small` `text-code-block` `text-danger` `text-disabled` `truncate` `whitespace-pre-wrap` |
| `ToolCardShell.tsx` / `ToolCallGroup.tsx`（R9-B-04） | `grid` `transition-[grid-template-rows]` `duration-200` `ease-out` `motion-reduce:transition-none` `min-h-0` `overflow-hidden` `transition-transform` `duration-150` `rotate-90`（均已随原版 CSS 存在，与 `toolDisclosureStore` 的展开时序配合） |
| 其它 | R9-B-01（`ChatDetailPage.tsx`、`useConversationScroll.ts`）与 R9-B-02（时间线/消息行组件）未引入原版 CSS 之外的新 class；原有滚动圆按钮与图标尺寸类均在原版 CSS 命中 |

说明：本轮新增的 `data-testid` / `data-*` 语义钩子（如 `directory-listing`、`directory-tree`、`diff-tool-header`、`diff-tool-surface`、`status-context-ring`、`status-context-popover`、`composer-chips`、`background-activity-pill`、`artifact-files-pill`、`library-menu`、`custom-scrollbar-thumb` 等）不是 CSS 类，不参与 class 校验、也没有对应样式规则；符合 §2「原版用 data 属性驱动样式」的约定。

后续维护：若组件 owner 修复 §4 中任一失效类，需同步从 `KNOWN_MISSING_CLASSES` 删除该 token 并更新 §4 表格与本节结果；新增任何不在原版 CSS 中的工具类会使 `tests/conversation-css.test.ts` 失败，必须先在此处登记替代方案/原因再加入白名单。不得通过修改 `frontend/src/styles/original/**` 解决。
