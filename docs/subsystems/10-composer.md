# 10 — Composer 与 NewSessionPage（子系统文档）

## 1. 范围

- 前端 `frontend/src/features/composer/**`：原版 PromptComposer 的忠实重建（非 Lexical 版本）
- 前端 `frontend/src/pages/NewSessionPage.tsx`：路由 `/new` 的原版新会话界面
- 调研记录：[docs/research/10-composer.md](../research/10-composer.md)

## 2. 模块结构

| 文件 | 职责 |
|---|---|
| `features/composer/index.tsx` | 公开导出：`MessageComposer`、类型、`SLASH_COMMANDS`、`MODE_LABELS` 等 |
| `features/composer/MessageComposer.tsx` | 输入框主体：textarea 自动增高、发送/停止、`/` `@` `#` `&` 弹层、添加菜单、附件、模式/模型/环境选择 |
| `features/composer/ComposerMenu.tsx` | 悬浮菜单容器与菜单项（外部点击/Esc 关闭）；表面/滚动区/项 class 逐字取自原版 `button-group-C7CH_e9N.js`（`rounded-large surface-floating bg-clip-padding px-1 py-2 shadow-[var(--shadow-floating-border-medium)]`、`group/menu-popup`、`data-highlighted:before:z-underlay` 高亮、`data-menu-description` 描述） |
| `features/composer/composerStrings.ts` | 原版文案表（占位符、模式、菜单标签）与模式 border/outline 类构造 |
| `features/composer/slashCommands.ts` | 原版 59 条斜杠命令注册表与过滤 |
| `features/composer/mentions.ts` | 触发器 token 识别、提及候选过滤、token 替换 |
| `features/composer/attachments.ts` | 附件读取与校验（图片/视频 mime、50MB 上限、data URL） |
| `features/composer/useAutoGrow.ts` | textarea 自动增高 hook |
| `features/composer/composerIcons.tsx` | 内联 SVG 图标 |
| `features/composer/types.ts` | 组件 Props 与数据类型 |
| `pages/NewSessionPage.tsx` | `/new` 页：居中 invertocat 占位 + `MessageComposer` + 底部声明；提交后 `create_session` 并跳转 `/chats/:id` |

## 3. 契约

### 3.1 `MessageComposer`

```ts
MessageComposer({
  onSend(text, attachments?),
  disabled?,
  models?,          // ComposerModelOption[]
  initialValue?,
  placeholder?,
  surface? = 'home',
  mode? / onModeChange?,
  autoFocus?,
  busy? / onStop?,
  mentionItems?,
  environments? / selectedEnvironmentId? / onEnvironmentChange?,
  repositoryLabel? = 'Chat',
  footerStart?,
  minRows? = 1,
  showFooter? = true,
  className?,
  hintText?,
})
```

- 发送规则：`Enter` 发送（IME 组合态忽略），`Shift+Enter` 换行；空白文本不发送；发送后清空文本与附件。
- 弹层：光标前 token 以 `/`、`@`、`#`、`&` 开头时显示；`/` 过滤 `slashCommands.ts`（59 条）；`@`/`#`/`&` 只在传入 `mentionItems` 时列出真实候选，未传时不展示自造条目。`ArrowUp`/`ArrowDown` 切换、`Enter`/`Tab` 插入、`Esc` 关闭。
- 附件：`+` 菜单（`Files…` / `Folder…`）、拖拽进入高亮（`ring-2`）、粘贴图片；超 50MB 或读取失败跳过。
- 环境：`environments` 未传时默认 `DEFAULT_ENVIRONMENT_OPTIONS = [{ id: 'local', label: 'Computer' }]`（原版 `ol()` 将本地环境显示为 `Computer`）。
- 视觉：仅 `surface === 'home'` 时输出原版 Home 外壳 `relative in-data-[home-background]:home-glass-composer` + 兄弟节点 `absolute inset-0 rounded-large bg-muted in-data-[home-background]:home-glass-surface` 灰底条（footer 因此呈浅灰圆角条），home box 内首节点为 `span[data-invertocat-anchor].pointer-events-none.absolute.inset-x-0.top-0.h-12`；chat 表面无灰底。
- box：原版 `data-prompt-composer-v2` + `composerBoxToneClass()`（模式色 `border-[color:var(--mode-*-muted)]`、聚焦 `outline-1 -outline-offset-1 outline-[var(--mode-*)]`、抬起 `surface-edge shadow-depth-small`、拖入 `ring-2`）。输入行 `group/box-row relative grid min-h-0 min-w-0 flex-1 grid-cols-[auto_minmax(0,1fr)_auto] items-end gap-1 px-2 py-1.5` + `[&>[data-box-start]]:col-start-1 [&>[data-prompt-composer-trailing-actions]]:col-start-3` 及 stacked 变体；`data-box-start` 为 `relative mr-0.5 flex h-7 shrink-0 items-center self-end`；输入 wrapper `relative col-start-2 row-start-1 min-w-0 flex-1 cursor-text self-center group-data-stacked/box-row:col-span-full`；占位符 `pointer-events-none absolute top-1 right-2 left-1 truncate text-body-medium text-control-placeholder select-none group-data-stacked/box-row:left-2`。
- footer：折叠 grid 容器 `relative grid overflow-hidden transition-[grid-template-rows,opacity] duration-200 ease-out`（`style={{ gridTemplateRows: '1fr', opacity: 1 }}`）→ `min-h-0 min-w-0` → `flex items-center justify-between gap-2 pt-1 pb-[5px] pr-2 pl-2`；start `flex min-w-0 items-center gap-1`，end `ml-auto flex max-w-full items-center justify-end gap-1`。默认 footer 展示工作区下拉、环境下拉（`Computer`）与 `Chat` 仓库按钮；传入 `footerStart` 时替换 start 区域（`NewSessionPage` 传 `WorkspacePicker`）。

### 3.2 `NewSessionPage`

- 路由：`/new`（`frontend/src/router/routes.tsx` 已接入默认导出）。
- 布局：与原版 HomeView 一致的 `data-home-view` / `data-home-scroll-container` / `data-home-prompt-container` 结构，
  静态 logo 为 `data-testid="static-invertocat"`（滚动锚点 `data-invertocat-anchor` 由 composer box 内 span 提供），
  容器 `max-w-4xl pt-[calc(50vh-4.75rem)]`，composer `max-w-[766px]`，底部声明
  `GitHub Copilot uses AI. Check for mistakes.`。默认无壁纸，根节点不设置 `data-home-background`（原版仅在有壁纸时设置）。
- 占位符：`Ask anything or paste a URL. Use / for commands, & sessions, # issues…`（末尾单字符 U+2026），来自
  `SURFACE_PLACEHOLDERS.home.interactive`。
- 聚焦：`autoFocus` 打开；聚焦描边 `outline-[var(--mode-interactive)]` 解析为 `#6c7074` 中性灰（与 `ui-ws-chat.png`
  的 1px 边框 rgb(108,112,116) 及光标一致），不是蓝色 focus 环。
- 模型列表：挂载时 `wsInvoke('list_models')`（5s 超时，失败静默保留 `Default` 选项）。
- 提交：`wsInvoke('create_session', { cwd: '/', session_type: 'general_chat', mode, prompt, attachments?, request_id, client_request_id, readable_working_directory: true, permission_mode: 'manual', permission_mode_inherited: true })`（15s 超时）。
  - 成功：读取 `session_id`（或 `session.id`），`navigate('/chats/<id>', { state: { initialPrompt, attachments } })`。
  - 失败：`role="alert"` 显示错误信息，并通过 `draftRestore` + `key` 重挂载 composer 恢复输入文本，不丢失用户输入。

## 4. 验证

- 切片类型检查：`npx tsc --noEmit`（临时缩窄 tsconfig 仅含 composer 切片与依赖）无错误；全量 `npx tsc --noEmit -p frontend`
  当前仅受其他成员进行中的文件阻塞。
- class 校验：切片中所有 Tailwind/原版 class token 均存在于 `frontend/src/styles/original/*.css`（脚本逐项核对）。
- 视觉对照：独立 Vite 预览渲染 `NewSessionPage` 截图与 `github-app-no-soure/files/ui-ws-chat.png` 对齐（box 46px 高、
  logo 64px 灰 `#606265`、占位符/模式行/声明文案一致、禁用态灰色圆形发送按钮）。
- 辅助函数 smoke：`findComposerTrigger`、`applyTriggerSelection`、`filterSlashCommands`、`filterMentionItems`、`resolveComposerPlaceholder`、`composerBoxToneClass` 经 `tsx` 运行验证。

## 5. 依赖

- `frontend/src/protocol/client.ts`（`wsInvoke`）
- `shared/src/domain/sessions.ts`（`CreateSessionResponse`）
- 后端 `create_session`（`backend/src/commands/sessions.ts`，redo-08）与 `list_models`（`backend/src/commands/core.ts`，redo-30）
- 原版 CSS：`App-qt0aIhk0.css`、`main-DsiH8pLb.css`、`composer.css`（原 `composer-CoBxeWEg.css`）、`composer-extras.css`（原 `composer-extras-C8inzfFZ.css`）

## 6. v3 功能补全（feat-09）

- 真实模型列表：`useComposerModels({ models?, sessionId? })` 在未传 `models` 时调用 `list_session_models`（有 `sessionId` 时）或 `list_models`，再尝试 `get_active_model` 选中激活模型；响应兼容 `{ models: [...] }` / `{ catalog }` / 数组，条目可为字符串或 `{ id, model, displayName, providerName, description, isDefault }`。已删除原 `FALLBACK_MODELS`（`Default` 假模型）：无模型时按钮显示 `No models configured`，菜单提示 `No models configured. Add an API key in Settings → Model providers.` 并在提供 `onOpenSettings` 时显示 `Open Settings`；加载失败显示错误与 `Retry`。
- 工作区选择：新增 props `workspaceId`、`onWorkspaceChange`、`workspacePicker?: ReactNode`。优先渲染传入的 `workspacePicker`；否则用 `import.meta.glob('/src/features/workspacePicker/index.{tsx,ts}')` 动态加载 `WorkspacePicker({ value, onChange, className? })`（feat-11）；模块不存在时回退到内置下拉（`composer-workspace-button`、`data-testid="composer-workspace-button"`），通过 `useWorkspaceOptions` 调 `list_workspaces`（兼容 `workspaces.list`）列出真实工作区，含 `No workspace`、加载/错误/空态提示。
- 错误与停止：新增 `error` prop（`composer-error`，`role="alert"`）；`busy && onStop` 时发送按钮切换为 Stop（原有行为保留）。
- `MessageComposer` 新增 `sessionId`、`selectedModelId`、`onModelChange`、`onOpenSettings` props；`ComposerModelOption` 增加 `providerName?`，新增 `ComposerWorkspaceOption`、`WorkspacePickerProps` 类型；`index.tsx` 再导出 `useComposerModels`、`fetchComposerModels`、`normalizeModelOption`、`extractActiveModelId`、`useWorkspaceOptions`、`fetchWorkspaceOptions`、`normalizeWorkspaceOptions`。
- 测试：`npx tsc --noEmit -p frontend` 本 feature 0 错误；Vite transform 通过（缺失的 workspacePicker 目录不阻塞 glob）。

## 7. T14 对照 bundle 补齐

- 环境选择器默认值：原版本地环境固定为 `Computer`（`ol()`），故未传 `environments` 时渲染 `[{ id: 'local', label: 'Computer' }]`，不再隐藏（feat-09 曾误删）。
- `@`/`#`/`&` 提及：删除 `defaultMentionItems` 自造候选；`mentionItems` 未传时列表为空，仅保留原版 section 标题（`Repository file or folder…` / `Issue or pull request…` / `Session…`）。
- 外壳与 DOM：见 §3.1 视觉条目；`NewSessionPage` 静态 logo 改为 `data-testid="static-invertocat"`。
- 未实现的原版能力（无对应后端）：添加菜单 `Create` / `Connect apps` / `@` `&` 引用 / `Agent` / OneDrive、Google Drive 分组；模型菜单 `Default model` runtime default 勾选项；agent 选择器。
- 详细对照记录见 [docs/research/10-composer.md](../research/10-composer.md) §6。

## 8. R2-01 Composer 弹层定位于顶层

- `ComposerMenu` 不再用 `absolute` 相对触发按钮的 `relative` 包裹层定位，而是在原位置渲染零尺寸锚点 `<span aria-hidden className="pointer-events-none absolute inset-0">`，菜单本体经 `createPortal` 挂到 `document.body`，以 `position: fixed` + `z-index: 80`（同 `z-context-menu`）依据锚点 `getBoundingClientRect()` 定位。
- `side="top"` 时菜单底边位于锚点上方 4px（`bottom = innerHeight - rect.top + 4`），`maxHeight = rect.top - 12`，因此向上展开的菜单位于输入栏上方、不被 composer 容器 `overflow` 裁切或叠在输入栏内；`side="bottom"` 时位于锚点下方 4px。
- `align="start"` 左对齐锚点左边（夹到视口 8px 边距），`align="end"` 右对齐锚点右边；`anchorWidth` 使菜单宽度等于锚点宽度（`/` `@` 补全弹层使用，配合 `max-w-[766px]`）。
- 窗口 `resize` 与捕获阶段 `scroll` 时重新计算位置；外部 `pointerdown`（菜单与锚点父元素之外）与 `Escape` 关闭；`role`/`aria-label` 及 `surface-floating` 等原版 class 保持不变。
- `MessageComposer` 的 composer box `onBlur` 额外忽略焦点落入 `[data-composer-menu]`（弹层已不在 box DOM 内），避免点击弹层项时输入框失焦先关闭弹层。
- 验证：`npx tsc --noEmit -p frontend/tsconfig.json`。
