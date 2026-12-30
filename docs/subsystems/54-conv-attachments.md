# Subsystem 54 · 消息附件与资源引用芯片（R4-14）

## 1. 职责与文件

| 路径 | 职责 |
|---|---|
| `frontend/src/features/conversation/Attachments.tsx` | `MessageAttachments`：消息附件缩略图条（图片/视频，最多 4 个 + `+N more attachments`）、文件/目录/链接附件芯片（图标、文件名、大小、行号 `Lx`/`Lx-Ly`、外链、复制路径/链接、不可用态）、图片预览与视频预览对话框 |
| `frontend/src/features/conversation/ResourceChips.tsx` | `ResourceChips`：PR / issue / gist / 仓库 / 文件 / URL 资源引用胶囊（状态图标、仓库名、`#编号`、标题、外链图标、`Copy link`、不可用态） |
| `docs/research/54-conv-attachments.md` | 原版依据（chunk 与类名/文案）与差异记录 |

两份组件均自包含类型与内联 SVG 图标，不修改 `conversation/icons.tsx`、`MessageBubble.tsx` 与 `conversation/index.ts`。

## 2. 导出契约

### `Attachments.tsx`

```ts
export type ConversationAttachmentKind = 'file' | 'image' | 'video' | 'directory' | 'gist' | 'pr' | 'issue' | 'url' | (string & {});
export interface ConversationAttachmentLineRange { start: number; end?: number }
export interface ConversationAttachment {
  id?: string; name?: string; path?: string; kind?: ConversationAttachmentKind;
  size?: number; url?: string; mime?: string; thumbnail?: string;
  lineRange?: ConversationAttachmentLineRange; unavailable?: boolean; isQuote?: boolean;
}
export interface MessageAttachmentsProps { attachments: ConversationAttachment[]; className?: string }
export function MessageAttachments(props: MessageAttachmentsProps): JSX.Element | null;
export function formatAttachmentSize(size: number | undefined): string | null;
```

- `kind` 缺省时由 `mime` 推断（`image/*` → image，`video/*` → video），`directory` 保留，其余为 `file`。
- 展示名：`name` → `path` 末段 → `attachment`。
- 媒体条：最多 4 个 `!size-12` 缩略图；第 5 个起折叠为 `+{n}` + sr-only ` more attachments`；图片加载失败回落占位块并从计数移除。
- 外链：`url` 或 `path` 为 `http(s):` / `mailto:` 时渲染 `<a target="_blank" rel="noreferrer noopener">`，aria-label `Open attachment {name}`。
- 复制：存在 `path` 提供 `Copy path`，否则存在 `url` 提供 `Copy link`，成功后 title 短暂变为 `Copied`。
- 不可用态：`unavailable === true`，或既无 `path`/`url` 又无 `thumbnail`（图片/视频）时为不可用：`text-muted` 样式、`aria-disabled="true"`、可见 `Unavailable`。
- 预览：图片使用 `features/media` 的 `ImagePreview`；视频使用内联 `<video controls>` 对话框，Esc 或点击背景关闭。

### `ResourceChips.tsx`

```ts
export type ConversationResourceKind = 'file' | 'issue' | 'pr' | 'gist' | 'repo' | 'url';
export interface ConversationResourceRef {
  kind: ConversationResourceKind; label: string; uri?: string; title?: string;
  number?: number; repo?: string; state?: string; stateReason?: string; unavailable?: boolean;
}
export interface ResourceChipsProps { resources: ConversationResourceRef[]; className?: string }
export function ResourceChips(props: ResourceChipsProps): JSX.Element | null;
```

- 行容器 `flex flex-wrap gap-2 justify-start`；多个不同 `repo` 时才显示仓库名（`max-w-[10rem] truncate text-muted`）。
- PR/issue：状态图标 + 仓库名 + `#number` + 标题；状态文案 `open|merged|closed|draft|completed|not planned`，`not_planned` 显示 `Not planned`。
- aria-label：`{repo} {Pull request|Issue} #{number}: {title}. Opens in a new browser tab.`；无外链时去掉后半句；不可用时追加 `. Unavailable`。
- 外链：`uri` 为 http(s)/mailto 时为 `<a target="_blank" rel="noreferrer noopener">` 并带 `Copy link` 复制按钮；无外链时渲染 `<span>`。
- 不可用态：`unavailable === true` → `text-muted` 胶囊、`aria-disabled="true"`、sr-only `Unavailable`，无外链与复制按钮。

## 3. 验证

```bash
npx tsc --noEmit -p frontend/tsconfig.json
```
