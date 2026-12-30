# 88 — Line diff 调研（R8-19）

原版依据（只读反编译资源 `github-app-no-soure/files/github-exe-extracted/assets`）：

- `DiffViewer-DRsaPty8.js`
  - `K(e,t,n=1,r=1)` 是行级 diff 入口：对 old/new 两段文本逐行生成行记录，类型为
    `addition`（sign `+`）、`deletion`（sign `-`）、`context`（sign 空格）；每条记录携带
    `oldLine`、`newLine`、`rowIndex`、`id`，用于渲染行号列与虚拟滚动 key。
  - 行级算法来源是导入自 `useWebSocketTransport` 的 `eit as a`（jsdiff 的 `diffLines`
    一类 API）：`K` 中直接 `for (let n of a(e,t))` 遍历 change 对象，再通过 `W(n.value)`
    取每个 change 的行列表，用 `n.added` / `n.removed` 判断增删。
  - `G(e,t)` 性能保护：只有当 `e.length <= 1e6 && t.length <= 1e6`（字符数）时才做行级 diff；
    超过上限时走 `Y()` + `J(t)` 回退：先插入一条 `Diff too large; showing new content only`
    提示行，再把新内容每一行按 `context` 展示（不标增删）。
  - `q(e,t)` 折叠上下文：保留距离变更不超过 `contextLines` 的上下文行，连续未选中的上下文
    超过 1 行时折叠成 `${a} unchanged lines omitted` 的占位行；单行未选中时原样保留。
  - `J(e,t=1)`：纯新增/回退场景下，从起始行号 `t` 起把每一行都作为 `context` 输出。
  - 空 oldContent（新建文件）走 `K` 时所有行都是 `addition`，行号 `newLine` 从 `startLine` 递增。
  - 渲染层：`+` / `-` 行使用 `bg-diffBlob-addLine` / `bg-diffBlob-delLine`、`text-diffBlob-addSign` /
    `text-diffBlob-delSign`，`+`/`-` 连续区间带 `data-diff-change-start` / `data-diff-change-end` 大纲。
- `diffRenderShared-CM_26_rf.js`
  - 不做行级拆分，只负责 intraline（词级）高亮：按 `intralineOp`（`deletion` / `insertion`）
    把一行文本切成 token 段，并在同一 `intralineOp` 连续时合并。
  - `u(e)` 把符号归一为 `+` / `-` / 空格，`d(e,t)` 按符号返回行/符号/行号/强调条 class。
  - 结论：行级 diff（本模块负责）与 intraline 高亮是两层，本模块输出行与行号即可供上层再做词级高亮。
- 重建项目现状
  - `frontend/src/features/conversation/WriteFileTool.tsx`：仅把文件内容按行拆成 `+` 行
    （新建文件不需要旧内容），`splitLines` 规则为替换 `\r\n` 后按 `\n` 切分并去掉末尾空串。
  - `frontend/src/features/conversation/EditFileTool.tsx`：内置一个 LCS 动态规划
    `computeDiff`，最多取前 600 行，行类型为 `same | add | remove`，未导出。
  - `shared/src/domain/git.ts`：已有 `computeLineDiff` / `buildHunks` / `formatUnifiedDiff`，
    数据结构是 `kind/sign/oldLine/newLine`（null 表示无），偏向 unified patch 生成与解析。

## 设计决定

1. 在 `frontend/src/features/conversation/lineDiff.ts` 提供独立、无依赖的行级 diff，供
   Write/Edit 卡片与流式写入复用；不改动 `shared/src/domain/git.ts` 的既有契约。
2. 行匹配与 Myers 算法一致（最短编辑脚本，O((N+M)D) 时间），输出顺序遵循原版 `K`：
   同一位置先 `del` 后 `add`，未变行为 `context`。
3. 性能保护对齐原版字符上限 1e6：超限时输出原版等价提示行
   `Diff too large; showing new content only` + 新内容全部按 `context` 行展示；
   另设 `maxEditDistance`（默认 1000），编辑距离超限时退化为整文件 `del` + `add`，避免病态输入拖慢 UI。
4. 上下文/hunk 为可选：默认返回完整 diff（全部 context 行，对应原版 `K` 的未折叠行集）；
   传 `contextLines` 时按原版 `q` 的分组规则（变更间距 ≤ `2 * context + 1` 合并）裁剪，
   并输出 `@@ -a,b +c,d @@` hunk 头，便于卡片按 hunk 折叠展示。
5. 流式写入是“新建文件逐行追加”场景：`computeStreamingDiff(previousLines, partialNewText)`
   把已展示的完整行原样冻结为前缀（行号不变、顺序不变），只把 partial 中超出前缀的新行按序追加，
   避免 partial 每次增长导致已渲染行重排或闪烁。

## 限制

- 行级比较精确匹配（不做空白忽略、不按词高亮）；intraline 高亮仍由上层另行处理。
- 不做文件头（`diff --git` / `---` / `+++`）生成，这由 `shared/src/domain/git.ts` 负责。
- `computeStreamingDiff` 假定 `previousLines` 是调用方已确认展示的完整行；若上游把未完成的
  半行当作前缀传入，该半行会按原样冻结，需要调用方只在换行后推进 `previousLines`。
- 超过 1e6 字符或编辑距离超限的 diff 是保底展示，不是精确差异。
