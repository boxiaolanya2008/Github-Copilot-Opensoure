# Subsystem 56 — 斜杠命令菜单（SlashCommandMenu）

Composer 内输入 `/` 触发的命令建议弹出层。按原版 bundle 的 typeahead 弹出层（`CopilotRefStatusProvider-DFnc2lLY.js` `ic`/`cc`/`oc`/`ac`/`ec` 与 `skill-mentions-DTq9Cg5z.js` `zr`）还原 DOM、class、字号/行高、间距、选中态与键盘导航。原版依据与根因分析见 `docs/research/56-slash-menu.md`。

## 文件

| 路径 | 作用 |
|---|---|
| `frontend/src/features/composer/SlashCommandMenu.tsx` | 斜杠菜单弹出层：portal 定位、listbox/option、单行命令名 + 描述 + 徽标、选中 accent 条、隐藏原生滚动条 + 定制 thumb、空态、键盘导航 |
| `frontend/src/features/composer/MessageComposer.tsx` | `/` 触发时渲染 `SlashCommandMenu`，选项来自 `filterSlashCommands(query, surface)`；mention/其它菜单不变 |
| `frontend/src/features/composer/slashCommands.ts` | 命令注册表与过滤（数据由 R5-10 维护，本任务不改） |
| `docs/research/56-slash-menu.md` | 原版符号/偏移/字符串与 CSS 行号依据、根因、差异 |
| `docs/subsystems/56-slash-menu.md` | 本文档 |

## 导出契约

```ts
export interface SlashCommandOption {
  key: string;
  command: string;      // 形如 "/review"
  description: string;  // 原版 command.description
  badge?: string;       // "Prompt" | "Command" | "Skill" | undefined
  query?: string;       // 当前 "/" 后的查询，用于匹配高亮
}

export interface SlashCommandMenuProps {
  open: boolean;
  options: SlashCommandOption[];
  activeIndex: number;
  onActiveIndexChange: (index: number) => void;
  onSelect: (option: SlashCommandOption) => void;
  onClose: () => void;
  className?: string;
}

export function SlashCommandMenu(props: SlashCommandMenuProps): JSX.Element | null;
```

## DOM 与样式

```text
[portal → body]
div[data-composer-menu][data-rich-composer-typeahead-menu][role=dialog]
  position: fixed; z-index: 80; max-width: calc(100vw - 1rem)
  class: z-context-menu flex min-w-48 flex-col rounded-large surface-floating bg-clip-padding p-2 text-default
  (inline fallback: 背景/文字/边框/圆角/阴影)
  div.relative.flex.min-h-0.flex-col
    div[role=listbox][aria-label="Slash command, skill, and MCP suggestions"]
      class: relative min-h-0 overflow-y-auto overscroll-contain outline-none
      style: maxHeight = min(288, 可用高度); scrollbarWidth = none
      div[role=option][aria-selected][data-typeahead-option-index]
        class: relative flex w-full min-h-8 shrink-0 items-start gap-2 rounded-medium
               px-2.5 py-1.5 text-left text-body-small leading-body-small outline-none select-none
        selected: + bg-control-transparent-hover after:absolute after:top-1/2 after:-left-0.5
                    after:h-5 after:w-1 after:-translate-y-1/2 after:rounded-full
                    after:bg-accent-emphasis after:content-[""]
        span.flex.min-w-0.flex-1.items-center.gap-2.text-body-small
          span.shrink-0.font-semibold.text-default        → "/" + 命令名（匹配 mark 高亮）
          span[data-typeahead-option-description].min-w-0.flex-1.truncate.text-muted → 描述
          span.shrink-0.text-body-small.text-muted        → 徽标（可选）
      空态：div.px-2.5.py-1.5.text-body-small.text-muted → "No results found."
    div[data-testid=custom-scrollbar-thumb][aria-hidden=true]
      class: pointer-events-none absolute right-0.5 top-0 z-20 w-2 rounded-full transition-colors
      style: height / translateY / opacity；背景 var(--app-scrollbar-thumb-color, rgba(110,118,129,.4))
```

关键约束：

- 行容器同时具备非零 `leading-body-small` 与 `min-h-8`、`shrink-0`，在 flex 列容器或长列表下都不会被压缩，命令名与描述不会重叠。
- 名称、描述各自是独立元素（`description` 元素带 `data-typeahead-option-description`、`text-muted`、`truncate`），单行内联排列与原版 `zr` 一致。
- 面板外层 `data-composer-menu` 让 `MessageComposer` 的 blur 逻辑识别焦点进入菜单；`data-rich-composer-typeahead-menu` 触发原版 `has-[[data-rich-composer-typeahead-menu]]:z-popup` 层级提升。

## 行为

- 打开：`MessageComposer` 在 `/` 触发（`trigger.kind === 'command'`）时挂载 `SlashCommandMenu`；原版 `filterSlashCommands` 过滤排序在 `slashCommands.ts`。
- 定位：复用 `computeComposerMenuPosition`（`side='top'`, `align='start'`, `anchorWidth`），固定定位 portal 到 `document.body`，随窗口 `resize`/`scroll` 重算；锚点为组件内 `pointer-events-none absolute inset-0` 的零尺寸 marker。
- 鼠标：`onPointerMove` 更新 activeIndex；`onMouseDown preventDefault` 保持输入框焦点；`onClick` 选中并插入 `${command} `。
- 键盘（组件内 document capture `keydown`）：`ArrowDown`/`ArrowUp` 循环高亮，`Enter`/`Tab` 选中，`Escape` 关闭并聚焦输入框；忽略 `isComposing` 与已 preventDefault 的事件。无选项时 Enter/Tab 不拦截（交回 `MessageComposer` 的提交/斜杠命令逻辑）。
- 滚动：活动项变化时自动滚入可视区；定制 thumb 按 `clientHeight/scrollHeight/scrollTop` 计算高度与位移，无溢出时隐藏；原生滚动条通过 `scrollbarWidth: none` 隐藏。
- 高亮：查询串（去掉 `/`）在命令名与描述中大小写不敏感匹配并以 `mark.rounded-small.bg-accent-muted.text-accent` 标出。

## 与原版的已知差异

- 改两行结构为原版单行结构；原版无分组标题、无左侧图标列（触发符为名称前缀 `/`）。
- 原版无匹配时隐藏弹出层；本实现显示 `No results found.`。
- 描述使用 `truncate` 替代原版跑马灯 `Marquee`。
- 徽标仅在注册表提供 `action`/`isSkill`/`isClientCommand`/`badge` 元数据时显示。
- 虚拟列表（`@tanstack/react-virtual` 固定 32px 行高）未引入；使用内容自适应行高 + 显式 `min-h-8`，在 50+ 条命令下同样保持滚动性能与不重叠。

## R5-22 复核补充

- `ComposerMenuItem`（`ComposerMenu.tsx`，用于 `@`/`#`/`&` mention 等两行菜单项）class 增加 `shrink-0`：作为 flex 列滚动容器子项不再被压缩，保持 `min-h-7` 与 `leading-body-ui` 内容高度，超出菜单 `maxHeight` 时由容器自身滚动。
- 斜杠菜单行保持原版单行结构与 `shrink-0`/`min-h-8`/`leading-body-small`；真实浏览器实测（52/57 项，1600×1000）行高恒为 32px、相邻行重叠 0、内容越出 0，列表在 288px 上限内滚动。详见 `docs/research/56-slash-menu.md` §5。
