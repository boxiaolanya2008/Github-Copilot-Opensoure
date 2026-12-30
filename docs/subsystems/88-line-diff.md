# 88 — Line diff 与流式 diff 辅助（R8-19）

Owned paths: `frontend/src/features/conversation/lineDiff.ts`, `tests/line-diff.test.ts`,
`docs/research/88-line-diff.md`.

## Purpose

提供与框架无关的行级 diff 与流式增量 diff 辅助，供 Write/Edit 工具卡片和流式写入展示复用；
输出模型对齐原版 `DiffViewer-DRsaPty8.js` 的增删/上下文行与 `@@` hunk 头。调研依据见
`docs/research/88-line-diff.md`。

## Exports

| Export | Signature | Behavior |
|---|---|---|
| `DiffLine` | `{ type: 'add' \| 'del' \| 'context' \| 'hunk'; text: string; oldLineNumber?: number; newLineNumber?: number }` | 单行 diff 记录；`hunk` 行为 `@@ -a,b +c,d @@` 文本，无行号。 |
| `computeLineDiff` | `(oldText, newText, options?) => DiffLine[]` | Myers 最短编辑脚本行级 diff。`oldText === ''` 时新文件全部为 `add`；默认输出全部上下文行，传 `contextLines` 时只保留变更附近上下文并加 `hunk` 头。 |
| `countDiffStats` | `(lines) => { added: number; removed: number }` | 统计 `add` / `del` 行数，忽略 `context` 与 `hunk`。 |
| `computeStreamingDiff` | `(previousLines: string[], partialNewText: string) => { lines: DiffLine[]; stats }` | 流式新建文件：`previousLines` 冻结为前缀（`add`，行号 1..n），按序追加 partial 中超出前缀的新行，前缀永不重排。 |
| `splitDiffLines` | `(text: string) => string[]` | 与 `WriteFileTool.tsx` 一致的行拆分：CRLF/CR 归一化为 LF，去掉末尾换行产生的空串。 |
| `LineDiffOptions` | `{ contextLines?, oldStartLine?, newStartLine?, maxEditDistance? }` | 起始行号默认 1；`contextLines` 未设置时输出完整 diff；`maxEditDistance` 默认 1000。 |

## Behavior notes

- 编辑顺序：同位置先 `del` 后 `add`；`context` 行同时带 `oldLineNumber` 与 `newLineNumber`，
  `del` 仅带旧行号，`add` 仅带新行号，编号连续。
- hunk 分组：变更行间距 `<= 2 * contextLines + 1` 时合并为同一 hunk；无变更时返回空数组。
  hunk 头格式 `@@ -start,count +start,count @@`（count 为 1 时省略逗号，改 hunk 无旧行时旧侧从
  已越过的旧行数开始，如新文件 `@@ -0,0 +1,2 @@`）。
- 性能保护：old/new 任一侧字符数超过 1,000,000 时返回提示行
  `Diff too large; showing new content only` + 新内容逐行 `context`（对齐原版 `G`/`Y`/`J`）；
  Myers 超过 `maxEditDistance` 时退化为整文件 `del` 后 `add`。
- 无第三方依赖，不使用 `shared/src/domain/git.ts` 的 unified patch 类型，两者互不影响。

## Verification

```
npx tsc --noEmit -p frontend/tsconfig.json
npx vitest run tests/line-diff.test.ts
```
