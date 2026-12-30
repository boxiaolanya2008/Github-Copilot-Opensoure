# 54 — 消息附件与资源引用芯片（R4-14）

第四轮新增 `frontend/src/features/conversation/Attachments.tsx` 与 `ResourceChips.tsx`，还原会话消息里的图片/视频缩略图、
文件/目录/链接附件芯片，以及 GitHub PR / issue / gist / 仓库 / 文件 / URL 资源引用芯片。子系统登记见
`docs/subsystems/54-conv-attachments.md`，会话渲染整体见 `docs/research/09-conversation.md`。

## 1. 原版依据

| 原版 chunk | 内容 |
|---|---|
| `useConversationTaskOpener-Bff7rtj7.js` | 消息气泡渲染主体：`J7`/`Txe`/`Sxe`（媒体缩略图条）、`Gve`（用户气泡 + 附件 chips + 引用 chips）、`ave`/`ove`（GitHub 引用行）、`Cve`/`wve`（富文本内联 attachment / copilotRef 芯片）、`Pve`（附件打开与错误文案）、`nve`/`rve`（状态与类型标签） |
| `mode-anchor-AKxFoJr1.js` | 通用 token 芯片 `Zn`（`variant: attachment/reference`，基类 `Wn`、`le=` label 类、`[data-inline-composer-token]`）与 `Sr`（tooltip 文案） |
| `CopilotRefStatusProvider-DFnc2lLY.js` | 附件右键菜单文案：`Preview text` / `Preview image` / `Open file` / `Reveal in …` / `Copy path` / `Copy link` / `Open on GitHub` / `Copy page URL`；富文本芯片 `Zi` 与附件节点 `data-prompt-attachment-node` |
| `gistAttachment-zaLcJ6-U.js` | gist 引用附件的 `extension_context` 结构（`kind: 'gist'`，`url`/`description`/`visibility`/`files`，文本截断 500/200/50 与 `…`） |
| `providerPullRequestAttachment-AOmXTP9L.js` / `providerPullRequestAttachment-gD3v_ch8.js` | PR 附件与 `openProviderPullRequestInApp` 应用内打开 |
| `resourceCommandActions-VHSAx17P.js` | `github_reference` 资源动作：`Open on GitHub`、`Copy link`、生成 `resource_action` 来源的 composer 引用；PR/issue 的工作区创建动作 |
| `attachment-staging-BqTZ_d2V.js` | 附件基础规则：图片 mime 白名单 `image/png|jpeg|gif|webp`、视频 mime/扩展名、非空路径去重、280 字符/3 行截断、50 MB 上限 |
| `officeToolCallProgress-Bdnbf8S2.js` | 工具调用标题归一化与进度 headline 解析（与附件芯片无直接渲染关系，仅核对未复用） |

## 2. 原版实测结构与文案

### 2.1 媒体缩略图（`J7` → `Txe` → `Sxe`）

- 仅渲染 `mte(e)` 为真且未判定不可用的图片/视频附件；最多显示 `K7 = 4` 个缩略图，其余折叠为
  `+{n}` + `<span class="sr-only"> more attachments</span>`（`text-caption leading-caption text-muted`）。
- 容器：`flex items-center gap-2 pt-2`，外层 `overflow-hidden` 动画包裹（高度 0 ↔ 56px；本还原版无 framer-motion，
  直接渲染行，不带进出场动画）。
- 缩略图：`!size-12 shrink-0`、`rounded-small`，图片 `object-cover`；视频叠加播放按钮；
  点击打开图片/视频预览（原版 `openPreview` / `openVideoPreview`，本还原版复用 `features/media` 的 `ImagePreview`，
  视频用内联 `<video controls>` 对话框）。
- 图片提前加载（`wxe` 隐藏预加载 `<img>`），加载失败的附件不计入可见数量；原版只有在 `available===true` 时才计入 `+N`，
  本还原版以“未被标记失败”的可见条目计数。

### 2.2 消息附件芯片（`Gve` flowItems / `wve` 富文本内联）

- 非富文本消息的附件行：`flex flex-wrap justify-end gap-2`（本还原版默认 `justify-start`，由调用方 `className` 覆盖）；
  chip 基类 `flex items-center gap-1 rounded-medium border border-muted bg-default px-2 py-1 text-body-small text-default`，
  可点击时加 `transition-colors hover:bg-control-transparent-hover`。
- 图标容器 `flex size-3.5 shrink-0 items-center justify-center text-muted`，图标 14px（目录 `text-accent`，文件 14px `lucide`）；
  label 截断 `max-w-[240px] truncate`；行号 `text-done font-normal`，格式 `L{start}` / `L{start}-L{end}`（`Dxe`）。
- 富文本内联芯片（`wve`）：`Jh` 即 `Zn` 的 `variant="attachment"`，基类 `Wn`：
  `my-0 inline-flex h-5 max-w-full cursor-default items-center gap-1 rounded-small bg-transparent p-0 align-baseline font-medium no-underline hover:bg-muted`，
  leading visual 为 12px 图标或 `size-full rounded-small object-cover` 图片，label `max-w-[240px]`；sr-only 状态文案
  `. Open image preview.` / `. Open directory.` / `. Open quoted message.` / `. Open file.`。
- 引用附件（quoted / pasted text，`Hve`）：`flex items-center gap-2 rounded-medium border border-muted bg-default px-2 py-1 text-body-small text-default`，
  aria-label `${name}. Open quoted message.` 或 `${name}. Open pasted text.`。
- 原版打开错误提示（`Pve`）：`Attachment cannot be opened` / `This attachment has no file path.`（error toast）。

### 2.3 资源引用芯片（`ave` / `ove` / `Cve`）

- 行容器：`flex flex-wrap gap-2 justify-start`（用户气泡为 `justify-end`）；仓库名仅在同一条消息里出现多个不同
  `repoFullName` 时显示（`showRepoName`）。
- PR / issue 芯片 `<a>` 基类：
  `group inline-flex max-w-full cursor-default items-center gap-1.5 rounded-full border border-default bg-default px-2.5 py-1.5 text-body-small font-medium text-default transition-colors hover:bg-control-transparent-hover focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-focus-default`。
- 子元素顺序：状态图标（14px）→ 仓库名 `max-w-[10rem] truncate text-muted` → 编号 `shrink-0 text-muted`（`#N`）→
  标题 `truncate` → 可选 `· View {n}` → 外链图标（12px `shrink-0 text-muted opacity-60 transition-opacity group-hover:opacity-100`）。
- aria-label 格式：`{repo} {Pull request|Issue|Discussion|Project} #{number}: {title}. Opens in a new browser tab.`；
  当引用由侧栏内联打开时去掉 `Opens in a new browser tab.`。无效/缺失引用（`isMissing`）使用 `tone: muted`，文案 `Unavailable`。
- 类型与状态文案：`rve` → `Pull request` / `Discussion` / `Project` / 默认 `Issue`；`nve` → `not_planned` 映射 `Not planned`，
  其余首字母大写（空值 `Open`）；`ive` → `closed` 用 `text-muted`，否则 `text-accent`。
- 右键/菜单文案：`Open on GitHub`（aria `Open on GitHub. Opens in a new browser tab.`）、`Copy link`、`Copy path`、
  `Open file`、`Preview image`、`Preview text`、`Copy page URL`；复制成功提示 `Copied`。

## 3. 还原版契约

### 3.1 `Attachments.tsx`

- `export function MessageAttachments({ attachments, className }: MessageAttachmentsProps)`；
- `ConversationAttachment`：`id?`, `name?`, `path?`, `kind?`（`file|image|video|directory|gist|pr|issue|url|string`）,
  `size?`, `url?`, `mime?`, `thumbnail?`, `lineRange?: { start; end? }`, `unavailable?`, `isQuote?`；
- 另导出 `formatAttachmentSize(size)`、`MessageAttachmentsProps`、`ConversationAttachmentKind`、`ConversationAttachmentLineRange`；
- 空数组成员返回 `null`；媒体（image/video）进入缩略图条（最多 4 + `+N more attachments`），其余进入芯片行；
  `path` 或 `url` 为 http(s) 时渲染外链 `<a target="_blank" rel="noreferrer noopener">`，aria-label `Open attachment {name}`；
  有 `path`/`url` 时在芯片右侧提供复制按钮（aria-label `Copy path` / `Copy link`，成功后 title `Copied` 1.5s）；
- `unavailable === true`，或文件/图片/视频/目录既无 `path` 也无 `url`（且图片/视频无 `thumbnail`）时进入无效态：
  `text-muted` 芯片、`aria-disabled="true"`、可见 `Unavailable` 文案；
- 图片缩略图点击打开 `features/media` 的 `ImagePreview`，视频打开内联 `<video controls>` 对话框（Esc/背景点击关闭），
  缩略图加载失败时回落为 `!size-12` 占位块并通知父组件将其从可见计数移除；
- 文件大小按 B / KB / MB / GB / TB 格式化（≥10 取整，<10 保留 1 位小数）。

### 3.2 `ResourceChips.tsx`

- `export function ResourceChips({ resources, className }: ResourceChipsProps)`；
- `ConversationResourceRef`：`kind: 'file'|'issue'|'pr'|'gist'|'repo'|'url'`, `label`, `uri?`, `title?`, `number?`,
  `repo?`, `state?`, `stateReason?`, `unavailable?`；
- 芯片沿用原版 `ave` 的 `<a>` 类串、元素顺序与 aria-label 规则；`uri` 为 http(s)/mailto 时外链（`target="_blank"`
  `rel="noreferrer noopener"`）并附带 `Copy link` 复制按钮（无 `uri` 或非外链时不渲染外链）；
- 图标：PR（open=`text-accent`、merged=`text-done`、closed=`text-danger`）、issue（open=`text-accent`、closed/completed=`text-danger`、
  not planned=`text-muted`）、gist / repo / file / url（`text-accent`）；
- 无效态 `unavailable === true`：`text-muted` 胶囊、`aria-disabled="true"`、sr-only `Unavailable`，不渲染外链与复制按钮。

## 4. 与原版的差异

- 无 Tauri：`Open file` / `Reveal in …` 对应的本机文件系统调用不存在，文件附件不提供打开动作，只保留复制路径；
  原版右键菜单改为芯片旁显式复制按钮，复制成功用 `Copied` title 反馈而非 toast。
- 原版图标来自统一 `icons-BkU4bVZY.js`（lucide / GitHub octicons）；两份新组件内自带所需的最小内联 SVG，未改
  `conversation/icons.tsx`（不在本轮 files_owned 内）。
- 原版媒体条进出场动画（framer-motion，56px↔0）与隐藏预加载 `<img>` 未还原；改用直接渲染与 `loading="lazy"`。
- 原版 gist/PR 附件的 `extension_context` 专用渲染与 `openProviderPullRequestInApp` 应用内 PR 面板路由未接入，本轮以
  `ResourceChips` 的 `gist` / `pr` 通用芯片表达，链接直接打开 GitHub 外链。
- `MessageBubble`、`conversation/index.ts` 不在本轮 files_owned 内，未改动；两个组件由后续集成在消息渲染处挂载。
- 视频预览为内联对话框，不是原版的独立视频预览器；图片预览复用 `features/media/ImagePreview`（已含缩放/下载/复制）。
