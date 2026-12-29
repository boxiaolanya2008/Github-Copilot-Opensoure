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
- 弹层：光标前 token 以 `/`、`@`、`#`、`&` 开头时显示；`ArrowUp`/`ArrowDown` 切换、`Enter`/`Tab` 插入、`Esc` 关闭。
- 附件：`+` 菜单（`Files…` / `Folder…`）、拖拽进入高亮（`ring-2`）、粘贴图片；超 50MB 或读取失败跳过。
- 视觉：外层使用原版 Home 外壳 `relative in-data-[home-background]:home-glass-composer` + `absolute inset-0 rounded-large bg-muted in-data-[home-background]:home-glass-surface` 灰底条（footer 因此呈浅灰圆角条）；box 使用原版 `data-prompt-composer-v2` 与 `composerBoxToneClass()`（模式色 `border-[color:var(--mode-*-muted)]`、聚焦 `outline-1 -outline-offset-1 outline-[var(--mode-*)]`、抬起 `surface-edge shadow-depth-small`、拖入 `ring-2`）。输入行 `px-2 py-1.5`、footer `flex flex-wrap items-center justify-between gap-x-3 gap-y-2 pt-1 pb-1.5 pr-2 pl-2`。

### 3.2 `NewSessionPage`

- 路由：`/new`（`frontend/src/router/routes.tsx` 已接入默认导出）。
- 布局：与原版 HomeView 一致的 `data-home-view` / `data-home-scroll-container` / `data-home-prompt-container` /
  `data-invertocat-anchor` 结构，容器 `max-w-4xl pt-[calc(50vh-4.75rem)]`，composer `max-w-[766px]`，底部声明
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
- 原版 CSS：`App-qt0aIhk0.css`、`main-DsiH8pLb.css`、`composer-CoBxeWEg.css`、`composer-extras-C8inzfFZ.css`

## 6. v3 功能补全（feat-09）

- 真实模型列表：`useComposerModels({ models?, sessionId? })` 在未传 `models` 时调用 `list_session_models`（有 `sessionId` 时）或 `list_models`，再尝试 `get_active_model` 选中激活模型；响应兼容 `{ models: [...] }` / `{ catalog }` / 数组，条目可为字符串或 `{ id, model, displayName, providerName, description, isDefault }`。已删除原 `FALLBACK_MODELS`（`Default` 假模型）：无模型时按钮显示 `No models configured`，菜单提示 `No models configured. Add an API key in Settings → Model providers.` 并在提供 `onOpenSettings` 时显示 `Open Settings`；加载失败显示错误与 `Retry`。
- 工作区选择：新增 props `workspaceId`、`onWorkspaceChange`、`workspacePicker?: ReactNode`。优先渲染传入的 `workspacePicker`；否则用 `import.meta.glob('/src/features/workspacePicker/index.{tsx,ts}')` 动态加载 `WorkspacePicker({ value, onChange, className? })`（feat-11）；模块不存在时回退到内置下拉（`composer-workspace-button`、`data-testid="composer-workspace-button"`），通过 `useWorkspaceOptions` 调 `list_workspaces`（兼容 `workspaces.list`）列出真实工作区，含 `No workspace`、加载/错误/空态提示。
- 错误与停止：新增 `error` prop（`composer-error`，`role="alert"`）；`busy && onStop` 时发送按钮切换为 Stop（原有行为保留）。
- `MessageComposer` 新增 `sessionId`、`selectedModelId`、`onModelChange`、`onOpenSettings` props；`ComposerModelOption` 增加 `providerName?`，新增 `ComposerWorkspaceOption`、`WorkspacePickerProps` 类型；`index.tsx` 再导出 `useComposerModels`、`fetchComposerModels`、`normalizeModelOption`、`extractActiveModelId`、`useWorkspaceOptions`、`fetchWorkspaceOptions`、`normalizeWorkspaceOptions`。
- 已删除 `FALLBACK_ENVIRONMENTS` 假 `Computer` 环境项：未传 `environments` 时环境选择器不渲染；传入时按真实选项显示。
- 测试：`npx tsc --noEmit -p frontend` 本 feature 0 错误；Vite transform 通过（缺失的 workspacePicker 目录不阻塞 glob）。
