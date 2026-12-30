# S81 子系统 — 工具代码/差异渲染（ToolCodeView，R8-10）

实现文件：`frontend/src/features/conversation/ToolCodeView.tsx`、`frontend/src/features/conversation/toolHighlight.ts`
调研记录：`docs/research/81-tool-code-view.md`
关联文档：`docs/subsystems/09-conversation.md`、`docs/subsystems/69-tool-results.md`、`docs/subsystems/13-git-diff.md`

## 1. 职责

- 提供可复用的代码/差异渲染组件，供 View / Bash / Write / Edit 等工具卡片嵌入，避免各卡片各自拼 diff 行与高亮。
- 轻量、零新增依赖的语法高亮：HTML/XML、PowerShell、Bash/Shell、JSON、TS/TSX/JS/JSX、CSS、Markdown、Diff，未知语言回退 plaintext。
- 视觉严格对齐原版：语法 token 使用 `--syntax-color-*` 变量；diff 行使用 `diff-surface.css` 的 `.diff-row*` / `.diff-cell*` 与 `text-diffBlob-*` 类；滚动条使用原版 `--app-scrollbar-thumb-color` 细滚动条。
- 支持行号（可选、起始行号可配、sticky 固定）、复制按钮（Copy/Copied）、最大高度滚动、流式新增行过渡。

## 2. 导出契约

`toolHighlight.ts`：

```ts
export type SyntaxTokenType =
  | 'plain' | 'punctuation' | 'comment' | 'keyword' | 'string' | 'number' | 'constant'
  | 'type' | 'function' | 'tag' | 'property' | 'variable' | 'operator' | 'regexp'
  | 'invalid' | 'diff-add' | 'diff-del' | 'diff-hunk';
export interface SyntaxToken { type: string; text: string }
export function tokenizeCode(code: string, language: string): Array<{ type: string; text: string }>;
export function normalizeLanguage(language: string | undefined): CanonicalLanguage;
export function tokenClassName(type: string): string;
export function tokenColorVar(type: string): string | null;
```

- `tokenizeCode` 保证输出 token 顺序拼接后严格等于输入 `code`（覆盖每个字符，含换行与空白）；空串返回 `[]`。
- 语言别名归一：`ts/typescript/mts/cts/js/javascript/mjs/cjs → ts`；`tsx/jsx → tsx`；`sh/shell/zsh/shellscript/console → bash`；`ps1/pwsh/psm1/psd1 → powershell`；`htm/xml/svg/xhtml/vue → html`；`scss/less → css`；`md/mdx → markdown`；`patch → diff`；其余 → `plaintext`。

`ToolCodeView.tsx`：

```ts
export interface DiffLine {
  type: 'add' | 'del' | 'context' | 'hunk';
  text: string;
  oldLineNumber?: number;
  newLineNumber?: number;
}
export interface ToolCodeViewProps {
  code?: string;
  language?: string;
  showLineNumbers?: boolean;
  startLine?: number;
  diffLines?: DiffLine[];
  className?: string;
  maxHeightClassName?: string;
  streaming?: boolean;
  onCopy?: () => void;
}
export function ToolCodeView(props: ToolCodeViewProps): JSX.Element;
```

默认值：`code = ''`、`showLineNumbers = false`、`startLine = 1`、`maxHeightClassName = 'max-h-72'`、`streaming = false`。
传入 `diffLines`（数组，可为空数组）即进入 diff 模式，忽略 `code`；否则为代码模式。
`onCopy` 仅在剪贴板写入成功后调用（组件自身始终负责复制，`onCopy` 为通知回调）。

## 3. Token 类型与 CSS 类/颜色对照

| token type | 原版 CSS 类（viewers.css 约定） | 颜色变量 | 说明 |
|---|---|---|---|
| `plain` | `tok-plain`（文本直接输出，不包 span） | 默认前景 | 普通文本、空白、换行 |
| `punctuation` | `tok-punctuation` | `--syntax-color-default` | `{}()[];,.:` 等 |
| `comment` | `tok-comment` | `--syntax-color-comment` | `//`、`/* */`、`#`、`<!-- -->`、`<# #>` |
| `keyword` | `tok-keyword` | `--syntax-color-keyword` | 语言关键字、CSS at-rule、Markdown 标题 |
| `string` | `tok-string` | `--syntax-color-string` | 字符串、模板字面量、Markdown 行内/围栏代码 |
| `number` | `tok-number` | `--syntax-color-constant` | 数字/带单位数值 |
| `constant` | `tok-number` | `--syntax-color-constant` | `true/false/null`、实体 `&amp;`、颜色 hex、CLI 参数 |
| `type` | `tok-type` | `--syntax-color-entity` | 类型名、首字母大写标识、PowerShell `[Type]`、Markdown 粗斜体/链接 |
| `function` | `tok-function` | `--syntax-color-entity` | 函数调用、shell 内建命令、PowerShell cmdlet |
| `tag` | `tok-tag` | `--syntax-color-tag` | HTML/JSX 标签、CSS 选择器/伪类 |
| `property` | `tok-property` | `--syntax-color-variable` | 对象键名、HTML 属性、CSS 属性、PowerShell 参数 `-Path` |
| `variable` | `tok-property` | `--syntax-color-variable` | `$VAR`、`${VAR}`、PowerShell `$x` |
| `operator` | `tok-operator` | `--syntax-color-keyword` | 运算符、重定向符、PowerShell 比较运算符 |
| `regexp` | `tok-regexp` | `--syntax-color-regexp` | 保留（当前 tokenizer 未产出） |
| `invalid` | `tok-invalid` | `--syntax-color-invalid` | 保留 |
| `diff-add` | `tok-diff-add` | `--text-color-diffBlob-addSign` | `diff` 语言下 `+` 前缀 |
| `diff-del` | `tok-diff-del` | `--text-color-diffBlob-delSign` | `diff` 语言下 `-` 前缀 |
| `diff-hunk` | `tok-diff-hunk` | `--syntax-color-diff-hunk` | `diff` 语言下 `@@` 行 |

渲染时每个非 plain token 输出 `<span className={tokenClassName(type)} style={{ color: 'var(<colorVar>, var(--text-color-default))' }}>`；
因颜色直接取自原版 CSS 变量，不依赖 `viewers.css` 是否被当前页面加载。

### diff 行 class 对照（直接复用 `diff-surface.css`）

| `DiffLine.type` | 行 class | 行号/前缀 | 强调条 |
|---|---|---|---|
| `add` | `diff-row diff-row-code diff-row-add` | `.diff-cell-old` / `.diff-cell-new` / `.diff-cell-sign` 显示 `+`，`text-diffBlob-addSign` | `.diff-row-add:before` 3px `--background-color-diffBlob-additionNum` |
| `del` | `diff-row diff-row-code diff-row-del` | 显示 `-`，`text-diffBlob-delSign` | `.diff-row-del:before` 3px `--background-color-diffBlob-deletionNum` |
| `context` | `diff-row diff-row-code diff-row-ctx` | 前缀空白，行号 `--text-color-diffBlob-lineNum` | 无 |
| `hunk` | `diff-row diff-row-hunk` | `.diff-cell-hunk` 跨全列，文本原样 | 无（背景 `--background-color-diffBlob-hunkLine`） |

## 4. 行为说明

- **代码模式**：`tokenizeCode` 后按 `\n` 拆成分行 token；末尾换行不额外产生空行；空行以 `minHeight: 20px` 保持行高。
  每一行 `data-code-line=""`，行号存在时附带 `data-line-number`。
- **行号**：`showLineNumbers` 为真时渲染左列（宽 48px，sticky 固定，`.diff-cell-old` 样式），文本为 `startLine + index`，`aria-hidden` 且不可选中。
- **diff 模式**：行容器使用 `.diff-row` 的原始 grid 布局（old 48px / new 48px / sign 24px / text 1fr），字号 12px、行高 20px、等宽字体；行号缺省输出空串。
- **流式**：`streaming` 为真时新挂载的行执行 150ms `opacity` + `translateY(2px)` 过渡；检测到 `prefers-reduced-motion: reduce` 时跳过；根节点 `data-streaming="true"`。
- **复制**：工具栏按钮 `data-testid="tool-code-view-copy"`，可见文案 `Copy` / `Copied`，`aria-label` 与 `title` 为 `Copy code` / `Copied`；复制内容：代码模式为 `code` 原文，diff 模式为按行拼接（add 加 `+`、del 加 `-`、hunk/context 原样）；使用 `useClipboard`（1.5s 后复原）。
- **滚动**：滚动容器 `data-testid="tool-code-view-scroll"`，可聚焦（`tabIndex=0`），应用 `maxHeightClassName`、`[scrollbar-width:thin]`、`[scrollbar-color:var(--app-scrollbar-thumb-color)_transparent]` 及 webkit 细滚动条类；横向内容以 `minWidth: max-content` 撑开。
- **工具栏**：左侧语言标签（diff 模式为 `Diff`，代码模式用 `formatLanguage(language)`），右侧复制按钮；根节点 `data-testid="tool-code-view"`、`data-mode="code" | "diff"`。

## 5. 用法示例

```tsx
import { ToolCodeView } from './ToolCodeView';

<ToolCodeView code={content} language="tsx" showLineNumbers startLine={12} maxHeightClassName="max-h-96" />

<ToolCodeView
  diffLines={[
    { type: 'hunk', text: '@@ -1,2 +1,2 @@' },
    { type: 'context', text: 'const a = 1;', oldLineNumber: 1, newLineNumber: 1 },
    { type: 'del', text: 'const b = 2;', oldLineNumber: 2 },
    { type: 'add', text: 'const b = 3;', newLineNumber: 2 },
  ]}
  streaming
/>
```

## 6. 验证命令

```bash
npx tsc --noEmit -p frontend/tsconfig.json
npx vitest run tests/conversation-tools.test.ts tests/conversation-components.test.ts
```
