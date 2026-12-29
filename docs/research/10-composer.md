# 10 — Composer 与 NewSessionPage 调研（redo-10）

> 来源：`github-app-no-soure/files/github-exe-extracted/assets/`（只读数据）与参考截图
> `github-app-no-soure/files/ui-ws-chat.png`。

## 1. 原版切片清单

| 文件 | 作用 |
|---|---|
| `composer-DIv7Hazy.js`（270 KB） | PromptComposer 主体：box 布局、mode 色调（`FQt`）、add-context 菜单、slash/mention、附件、send/stop、footer slot 与 mode/model 选择器 |
| `composer-extras-D4rKYh1Y.js`（410 KB） | Lexical 富文本扩展、typeahead 菜单渲染、粘贴/图片/代码块处理 |
| `composer-CoBxeWEg.css` | composer 辅助类（`_box_15krb_17`、`_row_15krb_18`、fit 类） |
| `composer-extras-C8inzfFZ.css` | rich-composer 内容样式（`rich-composer-*` 等） |
| `NewSessionComposer-1icX4weC.js` | Home/New 表面包装：`compact: true`、`noShadow: true`、`presentation: default/combined`、`showRepoSelector: false`、`showEnvironmentPicker: false`、`surface: 'chat'`、`footerStartContent` |
| `autocomplete-DlcKLosG.js` / `AutocompleteItem-CEEZz2ss.js` | 自动补全列表与 item 结构 |
| `attachment-staging-BqTZ_d2V.js` | 附件暂存：图片 mime 白名单、视频扩展名、50MB 丢弃上限、剪贴板读取 |
| `autogrow-height-C4GuVzLx.js` | textarea 自动增高 |
| `skill-mentions-DTq9Cg5z.js` | `@` 技能提及 |
| `charterGoal-BnUiRCF7.js` / `useAutoTiersComposerAction-DiKlATef.js` / `isComposerInShellMode-B56V2vA9.js` / `composerMarkdownEscapes-jtlU8eLA.js` | 目标提示、auto tier 动作、shell 模式判定、markdown 转义 |
| `ui-ws-chat.png` | 原版 `/new` 截图基准（1600×1000） |

## 2. 文案（逐字来自 bundle）

来自 `useWebSocketTransport-B_zITPWP.js`：

- 模式标签：`iG = { interactive: 'Interactive', plan: 'Plan', autopilot: 'Autopilot' }`
- 模式说明：`AQt = { interactive: 'Step-by-step collaboration', plan: 'Plan first, execute when ready', autopilot: 'End-to-end execution without interruption' }`
- 会话内占位：`jQt = { interactive: 'Ask anything…', plan: 'Plan a task…', autopilot: 'Delegate a task…' }`
- 表面占位 `MQt`：
  - `home`：`Ask anything or paste a URL. Use / for commands, & sessions, # issues…` / `Plan a task or paste a URL. …` / `Delegate a task or paste a URL. …`
  - `chat`：`Ask anything. Use / for commands or & for sessions…` / `Plan a task. …` / `Delegate a task. …`
  - `workspace`：`Ask anything. Use / for commands, @ files, & sessions, # issues…`（以及 plan/autopilot）
  - `cloud-workspace`：`… / Delegate a cloud task. Use / for commands, & sessions, # issues…`
  - `folder-workspace`：`Ask anything. Use / for commands, & sessions, @ files…`（以及 plan/autopilot）
- `aG(mode, surface, placeholder, steer)`：显式 placeholder > `Steer this session…` > 表面占位 > 会话占位
- `PQt`：把 `, @ files` 改写为 `, @ for files` 等

来自 `composer-DIv7Hazy.js`：

- 触发器标题 `th`：`@` → `Repository file or folder…`，`#` → `Issue or pull request…`，`&` → `Session…`
- 添加菜单：按钮 aria-label `Add context & more`；菜单项 `Files…`、`Folder…`
- 发送/停止：`Send message` / `Send` / `Stop` / `Run shell command`（`CopilotRefStatusProvider-DFnc2lLY.js` 的 `ls` 组件）
- 模式标签映射 `ol`：`Computer` / `Cloud`；`Shell` 标记；`Save`

来自 `newSessionModelDefaultTelemetry` 相关模型选择：默认项 `Default` + 描述 `Use the default model`（`useWebSocketTransport` 的 `IYt`/`LYt`）。

## 3. 原版 DOM / class 结构

### 3.1 外层与 box

- 根 wrapper：`data-command-context="prompt-composer"`，class `w-full pt-0`
- 盒体：`data-prompt-composer-v2=""`（同时 `data-command-context`），class：
  - `relative flex min-w-0 flex-col [min-inline-size:0]`
  - `bg-default transition-[border-color] duration-100 rounded-large`
  - 模式色调（`FQt`）：`border border-[color:var(--mode-<mode>-muted)]`；聚焦 `outline-1 -outline-offset-1 outline-[var(--mode-<mode>)]`；抬起 `surface-edge [--surface-edge-color:var(--mode-<mode>-muted)] shadow-depth-small`；拖入 `ring-2 ring-[color:var(--mode-<mode>)]`
  - `home` 表面 `z-20`，聚焦 `z-raised`，禁用 `bg-control-disabled`
- 外层放大 `relative z-raised has-[[data-rich-composer-typeahead-menu]]:z-popup`

### 3.1.1 Home 表面外壳（`HomeView-ChwOEFyF.js` 的 `Li` 组件）

```html
<div class="relative in-data-[home-background]:home-glass-composer">
  <div aria-hidden="true" class="pointer-events-none absolute inset-0 rounded-large bg-muted in-data-[home-background]:home-glass-surface"></div>
  <div class="relative z-raised has-[[data-rich-composer-typeahead-menu]]:z-popup">
    <div data-command-context="prompt-composer" class="w-full pt-0">
      <!-- box + footer -->
    </div>
  </div>
</div>
```

- 该 `bg-muted` 绝对层铺满整个 composer（box + footer 行），所以 box 下方的 `Computer / Chat ｜ Default / Interactive`
  呈现为与输入框同宽的浅灰圆角条（截图实测 rgb(247,248,248)，无边框，底边 y≈548，底部圆角）。
- 仅当祖先带 `data-home-background`（自定义壁纸）时才应用 `home-glass-*` 变体；默认无壁纸时不设置该属性，条带颜色即 `--background-color-muted`（main CSS 映射为 `#f7f8f8`）。
- box 为 `bg-default` 白色 + `rounded-large`，压在灰条之上。

### 3.2 内部分区

- `data-box-start`：`mr-0.5 flex h-7 shrink-0 items-center self-end`，放 `+` 按钮（invisible small，图标 16）
- 输入区：`relative min-w-0 flex-1`；占位符：`pointer-events-none absolute top-1 left-1 truncate text-control-placeholder select-none`
- `data-prompt-composer-trailing-actions`：`ml-auto flex h-7 shrink-0 items-center self-end gap-2 pl-1`
  - `data-prompt-composer-input-actions`：`flex items-center gap-2`
- 发送/停止按钮（compact treatment，`CopilotRefStatusProvider-DFnc2lLY.js` 的 `ls`）：
  - 外按钮：`group relative flex shrink-0 ... rounded-full border border-transparent text-on-emphasis transition-... focus-visible:z-raised focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-focus-default disabled:cursor-not-allowed disabled:opacity-50 aria-disabled:...` + `size-7 bg-transparent`
  - 内圆：`flex items-center justify-center shrink-0 rounded-full text-on-emphasis shadow-button-default-rest group-disabled:shadow-none group-aria-disabled:shadow-none size-6` + `transition-[filter] duration-150 ... will-change-[filter] bg-emphasis`（停止态换 `transition-colors` + `bg-emphasis group-hover:bg-neutral-emphasis group-active:bg-emphasis`）
  - 停止图标：`size-2 rounded-[1.5px] bg-current forced-colors:bg-[ButtonText] forced-colors:forced-color-adjust-none`
- footer（box 之外、同级）：`flex items-center justify-between gap-2 pt-1 pb-[5px] pr-2 pl-2`（最小版 `gap-y-0`）
  - start：`flex min-w-0 items-center gap-1`
  - end：`ml-auto flex max-w-full items-center justify-end gap-1`
- 附件 chip：`flex h-6 min-w-0 shrink items-center gap-1 rounded-medium bg-control-transparent-hover pr-1 pl-2 text-body-small text-default`

### 3.3 Slash 命令

`useWebSocketTransport-B_zITPWP.js` 中逐条抽取的 59 条命令（`command`、`label`、`description`、`surfaces`）全部落入
`slashCommands.ts`，含 `/review`、`/mcp`、`/rubber-duck`、`/clear`、`/fork`、`/fleet`、`/orchestrate`、`/spawn`、
`/pr-stack`、`/init`、`/plan`、`/model`、`/sandbox` 等；`surface === 'home'` 时过滤显式限定非 home 表面的条目。

## 4. 原版 Home（`/new`）布局（HomeView-ChwOEFyF.js + 截图测量）

- 根：`div.relative.h-full[data-home-view][data-home-background]`，内含 `h1.sr-only` 文案 `New`
- 滚动容器：`relative flex h-full flex-col overflow-y-auto[data-home-scroll-container]`
- 顶部 sticky 拖拽条（占位 44px，对应截图 50vh 偏移）
- 内容：`flex flex-1 flex-col px-8`
  - 居中提示容器：`mx-auto flex w-full max-w-4xl flex-col items-center @container pt-[calc(50vh-4.75rem)] has-[[data-home-banner]]:pt-[calc(50vh-6.25rem)]`
  - 内部 `pointer-events-auto w-full` → `section.relative.mx-auto.w-full.max-w-[766px]`
  - invertocat 锚点：`data-invertocat-anchor`（原版为 GLB 3D 画布 `invertocat-DxRBW3af.glb`；重建用灰度 GitHub mark SVG 静态占位，颜色 `#606265`）
  - 底部声明：`mt-auto pt-8` → `p.text-center.text-body-small.text-muted.pb-8`，内容 `GitHub Copilot uses AI. Check for mistakes.`，内层 `span.home-glass-footer-line > span.inline-block`
- 截图实测（1600×1000）：logo 64×63 @ (908..971, 356..418)，灰度 rgb(96,98,101)；box x≈556..1318（宽≈762 ≈ `max-w-[766px]`）、y≈468..511（高 44）；box 聚焦态描边/边框 rgb(108,112,116)（`--mode-interactive` = `--base-display-color-gray-5` = `#6c7074`，中性灰，非蓝色），上方有 `shadow-depth-small` 渐变；占位符字形 y≈485..497，颜色 rgb(178,176,176)；placeholder 左侧存在光标竖线（自动聚焦）；灰条 y≈511..548；footer 文本 y≈522..537；声明 y≈955；发送按钮为 24px 圆形，禁用态 rgb(148,148,149)（`bg-emphasis` + `opacity-50`）。

## 5. 重建取舍

- 原版输入框基于 Lexical 富文本编辑器；重建使用原生 textarea + 绝对定位占位符，保留相同 `data-prompt-composer-v2`、
  `data-box-start`、`data-prompt-composer-trailing-actions`、`data-prompt-composer-input-actions` 节点与全部原版 class。
- 原版 3D Invertocat 画布不引入 WebGL，改为内联 GitHub mark SVG（同一占位尺寸/位置）。
- 原版 `Enter to send · Shift+Enter for new line` 并非 bundle 字面文案（bundle 使用快捷键组件渲染 `Enter`/`Mod+Enter`），
  按编排契约保留为 `title` + `sr-only` 提示，不影响截图视觉。
- CSS 变量（`--n-*` 系列）在原版由主题 JS 注入；重建在发送按钮内联回退 `var(--bgColor-emphasis, #25292e)` 与
  `var(--fgColor-onEmphasis, #fff)`，确保浅色主题下与原版灰色圆形发送按钮一致。
- `/new` 保留 `autoFocus`（与原版截图一致：有光标且聚焦描边为中性灰 `#6c7074`）；不使用浏览器默认 focus 样式，`composerBoxToneClass` 的
  `outline-[var(--mode-interactive)]` 为中性灰，因此不会出现蓝色 focus 环。
- box 行内边距取 `px-2 py-1.5`（原版单行高 44px，重建 43px，占位符字形 y 485..497 与截图一致）；footer `pt-1 pb-1.5` 使灰条底边 y≈548 与原版一致。
