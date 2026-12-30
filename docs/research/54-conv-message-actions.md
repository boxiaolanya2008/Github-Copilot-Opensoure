# R54 调研 — 消息操作行与剪贴板（MessageActions）

源切片目录：`github-app-no-soure/files/github-exe-extracted/assets/`（只读数据）。
本文件记录原版消息操作行的 DOM/class、逐字文案、交互时序与重建映射决策。

## 1. 来源切片

| 源文件 | 大小 | 内容与结论 |
|---|---:|---|
| `useConversationTaskOpener-Bff7rtj7.js` | 1,664,933 B | 助手消息操作行 `g6`（`Copy assistant message` / `Copy response`、`Retry` / `Retry with a different model`、`More response actions` / `More options`、`Share as secret gist`、`Fork session from response`）、用户消息操作行 `Hhe`（`data-testid="user-message-actions"`、`Copy user message` / `Copy`、`Edit message` / `Edit`、`Remove queued message, …`）、自动模型反馈 `H8`（`How did … work for you?`、`… worked well`、`… didn't work well`、`Help us improve …`、`Skip`、`Send feedback`） |
| `composer-extras-D4rKYh1Y.js` | — | 复制图标按钮 `mo`（导出 `pn`，在会话 chunk 中别名 `tb`）：`Copied` 状态 1500ms 后 200ms 复位、`aria-label` 和 tooltip 复制后变为 `Copied`、空值禁用、失败提示 `Couldn't copy` / `Try selecting it and copying manually.` |
| `button-group-C7CH_e9N.js` | 76,627 B | 操作菜单原语 `cp`（Root）/ `ap`（Trigger）/ `sp`（Content）/ `hp`（Item/Title），基于 floating-ui positioner + portal，菜单项 `role="menuitem"` |
| `icon-button-CHW5tZGH.js` | — | 图标按钮 `pg`（`size="xsmall"`、`variant="invisible"`），`text-muted`、hover/focus 使用 `bg-control-transparent-hover` |
| `action-list-CgTfXmlt.js` | 9,811 B | 通用 action list（`Item`/`LinkItem`/`LeadingVisual`/`TrailingVisual`），不是消息操作行，仅作样式参考 |
| `actionListTypography-Cd38PHPx.js` | 52 B | 仅导出 `text-body-ui leading-body-ui` |
| `sessionDisclosure-CTf4nkfc.js` | 1,199 B | 嵌套会话展开按钮（`Expand nested sessions` / `Collapse nested sessions`），与消息操作行无关 |
| `copyTextWithToast-ggvoBAgj.js` | — | 复制成功 toast 标题 `Copied`，失败标题 `Copy failed` / `Couldn't copy to clipboard.` |

## 2. 原版助手操作行（`g6`）

### 2.1 显隐条件

- `ie = !suppressStandardActions && isFinalAssistantActionRow && !isSystemPrompt && !(hasSystemNotification && !hasContent)`：只有「最终助手行」才显示标准操作。
- 流式进行中不是最终行，操作行不渲染；另有 `reserveSpace` 分支输出 `div[data-assistant-action-reserved-space][aria-hidden="true"].-mt-1.h-5` 占位。
- 复制按钮 `oe = ie && copyableContent.trim().length > 0`，内容为空时不渲染。
- 整行若没有任何动作且未预留空间则返回 `null`。
- 操作容器 class（逐字）：

```text
flex items-center gap-1 transition-opacity duration-150 pointer-events-none opacity-0
group-hover/message:pointer-events-auto group-hover/message:opacity-100
group-focus-within/message:pointer-events-auto group-focus-within/message:opacity-100
has-[[aria-expanded=true]]:pointer-events-auto has-[[aria-expanded=true]]:opacity-100
has-[[aria-pressed=true]]:pointer-events-auto has-[[aria-pressed=true]]:opacity-100
```

外层包装：`div.-mt-1.flex.items-center.gap-2` > `div.flex.min-w-0.items-center.gap-1`，顺序为
`成本按钮`、`书签`、`侧聊快捷入口（sr-only）`、`Copy`、`成本详情`、`Retry`、`More 菜单`、`时间戳`。

### 2.2 复制按钮（`tb` → `composer-extras` `mo`）

- 调用：`{value: () => text, ariaLabel: 'Copy assistant message', description: 'Copy response', size: 'xsmall', getClipboardData, getClipboardHtml}`。
- 用户消息：`ariaLabel: originLabel ? \`Copy ${originLabel.toLowerCase()} message\` : 'Copy user message'`，`description: 'Copy'`，`size: 'xsmall'`。
- 点击后：`navigator.clipboard` 写入（原版为 tauri 剪贴板封装）；成功后 `Copied` 状态 1500ms（`uo=1500`），之后 200ms 复位；图标切换为对勾；`aria-label` 与 tooltip 在复制期间变为 `Copied`。
- 空值：按钮 `disabled`；失败：`Couldn't copy. Try selecting it and copying manually.`（toast 标题 `Couldn't copy`，描述 `Try selecting it and copying manually.`），并通过 aria-live 公告。
- 源码位置：`useConversationTaskOpener-Bff7rtj7.js` 偏移约 1117674；`composer-extras-D4rKYh1Y.js` 中 `uo=1500`、`fo='Couldn't copy'`、`po='Try selecting it and copying manually.'`。

### 2.3 重试（`Qpe` / `Zpe`）

- 触发：`pg type="button" size="xsmall" variant="invisible" icon={hm} aria-label="Retry" description="Retry with a different model"`，上报事件 `session.response_retry_icon_clicked`。
- 原版点击后打开模型选择 popover，底部按钮文案 `Retry response`（`Vg size="small" variant="default"`）；确认后按 `session.response_retry_submitted` 重试。
- 失败文案：`Couldn't retry this response. Try again.`。
- 源码位置：`useConversationTaskOpener-Bff7rtj7.js` 偏移约 1109224。

### 2.4 更多菜单（`Qe`）

- 仅 `He = !suppressStandardActions && (copyable || forkable)` 时渲染触发器：
  `pg type="button" size="xsmall" variant="invisible" icon={Um} aria-label="More response actions" description="More options"`。
- portal 菜单（`button-group` 的 `cp/ap/sp/hp`，浮层定位 + portal）包含：
  - `Share as secret gist`（`hp`，`lre` 图标，禁用条件 `C`）
  - 分叉项：`Fork session from response` / `Fork chat from response`（标题为 `hp.Title`）
- 源码位置：`useConversationTaskOpener-Bff7rtj7.js` 偏移约 1119070。

### 2.5 时间戳与书签

- 时间戳在操作容器末尾：`Response sent` 上下文，`max-w-72 shrink truncate rounded-tiny! text-body-small text-muted`；已有 `MessageBubble.tsx` 渲染，新组件不重复。
- 书签：`Bookmark to timeline` / `Remove bookmark from timeline`（`aria-pressed`），不在本次 `MessageActionsProps` 契约内。

## 3. 原版用户操作行（`Hhe`）

- 容器：`data-testid="user-message-actions"`，class
  `mt-1 flex items-center transition-opacity duration-150 pointer-events-none opacity-0 group-hover/message:… group-focus-within/message:…` + `justify-end`；内部 `span.relative.inline-flex.items-center.gap-1`。
- 操作：
  - 复制：`aria-label` 为 `Copy user message`（或 `Copy ${origin.toLowerCase()} message`），`description` 为 `Copy`。
  - 移除排队消息：`aria-label="Remove queued message, ${content.trim() || 'attachment-only message'}"`，`description="Remove"`。
  - 编辑：`pg type="button" size="xsmall" variant="invisible" icon={Qp} aria-label="Edit message" description="Edit" data-edit-message-button`。
- 时间戳与 `Pending` 位于气泡左侧 `right-full mr-2`（由 `MessageBubble.tsx` 渲染）。

## 4. 原版反馈（`H8`）

- 提问：`How did ${name} work for you?`
- 赞：`pg size="small" variant="invisible"… aria-label="${name} worked well" aria-pressed={positive} aria-disabled={submitted} description="${name} worked well"`。
- 踩：`aria-label="${name} didn't work well"`，`aria-pressed`，点击打开 popover（允许书面反馈时）：
  - 标题 `Help us improve ${name}`（附 `Staff` 徽标）
  - textarea `aria-label` 与 placeholder 均为 `What could ${name} have done better? (optional)`，`min-h-24 w-full resize-none rounded-medium border border-default bg-default px-3 py-2 text-[13px]`
  - 按钮 `Skip`（default small）与 `Send feedback`（primary small，type=submit）
- 提交/跳过/点赞后：toast/公告 `Thanks for the feedback.`，按钮进入已提交禁用态。
- 原版该反馈组件用于自动模型切换提示行；标准助手行 `g6` 本身不渲染反馈按钮。

## 5. 重建映射

| 原版 | 重建文件 |
|---|---|
| `tb` / `mo`（复制按钮与 1500ms Copied） | `frontend/src/features/conversation/useClipboard.ts` + `MessageActions.tsx` 内复制按钮 |
| `g6` 操作行 | `MessageActions.tsx`（assistant） |
| `Hhe` 用户操作行 | `MessageActions.tsx`（user，`onEdit` 驱动编辑按钮） |
| `Qpe` 重试触发器 | `MessageActions.tsx` `onRetry` |
| `cp/ap/sp/hp` 更多菜单 | `MessageActions.tsx` 内 portal 菜单（`onShareAsGist` / `onFork` 驱动） |
| `H8` 反馈 | `MessageActions.tsx` 内赞/踩与反馈 popover（`onFeedback` 回调） |

## 6. 与 MessageBubble 的边界

`MessageBubble.tsx` 不在本次 files_owned 内，保持只读；新组件可直接嵌入 `group/message` 行内，继续复用其 `data-testid="assistant-message-actions"` / `user-message-actions` 与时间戳。代码块内的 `Copy code` / `Copy ${language} code` 属于 markdown 代码块渲染器（`useIssueResourceSubscription-C7Emj6xJ.js` 中的代码块复制按钮），不在消息操作行内。

## 7. 与原版的差异（如实记录）

- 重试点击直接调用 `onRetry`，未重建原版模型选择 popover 与 `Retry response` 确认按钮（依赖会话模型选择器，属于其它领域）。
- 反馈按钮对所有助手消息渲染，并默认 `assistantName="Copilot"`；原版 `H8` 仅在自动模型反馈提示行有条件出现。`onFeedback` 为可选回调。
- 更多菜单只在提供 `onShareAsGist` / `onFork` 回调时渲染；原版菜单项依赖 gist/fork RPC，重建组件不内置 RPC。
- 复制失败用行内 `role="alert"` 的 sr-only 文本公告，未接入 `notifications` toast 存储。
- tooltip 使用原生 `title` 属性承载逐字文案，未重建 `tooltip-C0RqIly-` 浮层；`aria-label` 与 `title` 文案逐字对齐原版。
