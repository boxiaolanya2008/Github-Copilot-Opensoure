# S92 子系统 — 工具卡片时间格式与 Create 复制按钮（R8-24）

实现文件：`frontend/src/features/conversation/format.ts`、`ToolCardShell.tsx`、`ViewTool.tsx`、`WriteFileTool.tsx`
调研记录：`docs/research/92-qa-fixes-format.md`
依赖：`frontend/src/features/conversation/useClipboard.ts`、`frontend/src/features/conversation/icons.tsx`

## 1. 职责

- 统一工具卡片 `Started` 时间格式为原版 en-US 输出 `Dec 31, 2026 · 3:11 AM`，与系统 locale 无关。
- 为 Create/Write 卡片提供复制文件内容操作，与 View/Bash 卡片行为一致。

## 2. 数据契约

- `format.ts` 导出 `formatStartedTimestamp(value: string | number | null | undefined): string`：
  有效时间返回 `Mon D, YYYY · h:mm AM/PM`（本地时间、en-US、`hour12`），无效或缺省返回 `''`。
- `formatFullTimestamp(createdAt)` 保留原名并委托 `formatStartedTimestamp`。
- `ToolCardShell.tsx` 导出 `formatStartedValue(value): string | null`，空串转 `null`。
- `WriteFileTool.tsx` 新增按钮 `data-testid="write-copy-button"`：
  `aria-label`/`title` 为 `Copy file contents`，复制成功后 1.5s 内为 `Copied` 与 `CheckIcon`。

## 3. 渲染规则

- `Started` meta 在 `ToolCardShell`、`ViewTool`、`WriteFileTool` 中均调用 `formatStartedTimestamp`；
  `format.ts` 内用 `new Date(0)` 写入本地字段配合 `timeZone:'UTC'` 的 `Intl.DateTimeFormat('en-US', …)`，
  与原版 `time-ago-format` 的 `h` 一致；构造失败回退 `toLocaleDateString/toLocaleTimeString('en-US')`。
- Create 卡片头：文件名在左，右侧 `flex shrink-0 items-center gap-2` 内依次为 `+N` 统计（非运行中且行数 > 0）
  与复制按钮；按钮类串与 `ToolCardShell` 的 `COPY_BUTTON_CLASS` 相同，不新增原版样式表不存在的类。

## 4. 边界情况

| 场景 | 行为 |
|---|---|
| `startedAt/createdAt` 缺省或非法字符串 | 不输出 `Started` meta |
| 运行中 / 流式的 Write 卡片 | 仍显示复制按钮，复制当前已解析内容，不显示 `+N` |
| 复制失败（无剪贴板权限） | `useClipboard` 保持原提示行为，图标不切换为 `CheckIcon` |
| 非本地时区系统 | `Started` 始终按本地时间呈现 en-US 格式，不随系统 locale 变为中文 |
