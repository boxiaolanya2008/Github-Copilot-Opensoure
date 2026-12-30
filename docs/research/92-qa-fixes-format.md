# R92 调研 — 工具卡片 Started 时间格式统一与 Create/Write 复制按钮（R8-24）

源切片目录（只读数据）：`github-app-no-soure/files/github-exe-extracted/assets/`。
本文件记录第八轮 R8-15 QA 遗留项（`docs/research/85-visual-qa-round8.md`）的原版依据与修复方案。

## 1. 原版依据

| 源文件 | 关键位置 | 内容与结论 |
|---|---|---|
| `time-ago-format-1OEl4uEw.js` | 全文（导出 `t`，别名 `Ng`） | 原版 Started 格式化函数 `h(e,{dateOnly})`：日期 `{month:'short',day:'numeric',year:'numeric'}` + 时间 `{hour:'numeric',minute:'2-digit',hour12:true}`，locale 固定 `en-US`。实现用 UTC 构造 `new Date(0)` 再写入本地年月日时分秒，配合 `timeZone:'UTC'` 的格式化器，等价于按本地时间输出 `Dec 31, 2026 · 3:11 AM`；构造失败时回退 `toLocaleDateString('en-US')` + `toLocaleTimeString('en-US')` |
| `useConversationTaskOpener-Bff7rtj7.js` | `qie(e,t,n,r)` | 工具卡片 meta：`Started` 使用 `Ng(startedAt)`（上述 `h`），`Duration` 使用 `Mie(c-o)`，`Output` 使用 `US(bytes)` |
| `StartupPermissionPrompt-B3VSX06M.js` | `mn` / `rr` 头部操作区 | 卡片头为 `flex justify-between gap-3 items-center`，右侧操作区为 `flex shrink-0 items-center gap-1`；复制按钮为通用图标按钮，`aria-label`/`title` 在 `Copy …` 与 `Copied` 之间切换 |
| `useConversationTaskOpener-Bff7rtj7.js` | `_$` / `rr` | Create 卡片（`edit-tool-call`，`data-a11y-chat-announcement="file-create"`）头显示 `Create <path>` 与 `+N` 增量统计，卡片头为文件名 + 右侧操作区 |

## 2. QA 遗留问题

1. **时间格式不统一**：`format.ts` 的 `formatFullTimestamp` 使用 `Intl.DateTimeFormat(undefined, …)`，随系统
   locale 变为中文格式 `2026年12月31日 3:11:24`，且带秒；`ToolCardShell.tsx` 另有本地 `formatStartedValue` 输出
   `Dec 31, 2026 · 3:11 AM`。结果 Bash 卡片与 View/Create 卡片 Started 不一致。
2. **Create/Write 卡片缺复制按钮**：`WriteFileTool.tsx` 卡片头只有文件名与 `+N` 统计，无复制内容操作；View 卡片
   已有 `view-copy-button`，Bash 卡片有 `Copy output`。

## 3. 修复方案

| 改动 | 说明 |
|---|---|
| `format.ts` | 新增导出 `formatStartedTimestamp(value)`，逐行移植原版 `time-ago-format` 的 `h`：`en-US` 固定 locale、`hour12:true`、本地时间 UTC 构造 + `timeZone:'UTC'` 格式化，输出 `Dec 31, 2026 · 3:11 AM`；无效/缺省值返回 `''`。`formatFullTimestamp` 委托给它，保持既有调用方（MessageBubble / ModelChangeRow）为 en-US 且无秒 |
| `ToolCardShell.tsx` | 删除本地 `DateTimeFormat`，`formatStartedValue` 改为调用 `formatStartedTimestamp`（空串转 `null`），与 View/Write 共用同一函数 |
| `ViewTool.tsx` | Started 条目改用 `formatStartedTimestamp`，空值不输出 |
| `WriteFileTool.tsx` | Started 条目改用 `formatStartedTimestamp`；卡片头右侧操作区新增 `data-testid="write-copy-button"` 复制按钮，复用 `useClipboard`，复制完整文件内容（`content`），`aria-label`/`title` 为 `Copy file contents` / `Copied`，成功时图标切换为 `CheckIcon`；复用 `ToolCardShell` 已通过 CSS 校验的按钮类串，不引入新类名 |

## 4. 测试契约与验证

- 保留：`edit-tool-call` / `view-tool-call` / `data-disclosure-row-button` / `tool-call-meta` / `view-copy-button` /
  `tool-card-copy` / `tool-card-meta` 等全部 testid 与导出。
- 验证命令：`npx tsc --noEmit -p frontend/tsconfig.json`；
  `npx vitest run tests/conversation-tools.test.ts tests/conversation-components.test.ts tests/conversation-css.test.ts`。
- 结果：tsc 通过；3 个测试文件 39 通过 / 17 跳过，无新增缺失 CSS 类。
