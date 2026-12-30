# S56 子系统 — 对话区 CSS class 审计（R5-13）

关联文档：`docs/research/56-conversation-css.md`（逐组件对照表、失效类清单、截图 #11/#12 根因与修复优先级）。
验证测试：`tests/conversation-css.test.ts`。本子系统只包含审计文档与文本断言测试，不改组件代码。

## 1. 职责

- 对照原版 bundle（`Conversation-DTjFx5aJ.js`、`composer-DIv7Hazy.js`、`button-group-C7CH_e9N.js`）与
  `frontend/src/styles/original/**`，核对重建对话组件（`features/conversation/**`）、composer（`features/composer/**`）、
  会话页（`pages/ChatDetailPage.tsx`）使用的 CSS class。
- 锁定“重建引用但原版预编译 CSS 未生成”的 11 个失效类，防止新增。
- 为其他 worker 提供按优先级排序的修复清单。

## 2. 结论速览

- 重建前端直接加载原版预编译 CSS（`frontend/src/main.tsx`），不存在自身 Tailwind 构建，新写的工具类/变体/任意值不会生成。
- 失效类：`bg-image-preview-backdrop`、`bg-default/30`、`bg-black/40`、`border-danger`、`shadow-large`、
  `w-[min(32rem,calc(100vw-2rem))]`、`bg-[var(--background-color-diffBlob-normalNum)]`、`diff-content`、
  `aria-[invalid=true]:border-danger`、`disabled:pointer-events-none`、`aria-disabled:pointer-events-none`。
- 截图 #11 文字重叠：透明背板（`bg-black/40`、`bg-image-preview-backdrop`、`bg-default/30` 未生效）、斜杠菜单固定 `side="top"`
  与铺满式锚点、空态提示 `absolute mt-16`、头部标题未给绝对定位动作区留边距。
- 截图 #12 卡片样式不符：`shadow-large`/`border-danger`/对话框宽度类缺失，工具卡片缺少 `surface-floating` 表面，
  `text-body-ui`/`text-caption` 未配 `leading-*` 导致行高继承 1.5，菜单内联样式与 `surface-floating` 令牌并行。

## 3. 契约与测试

`tests/conversation-css.test.ts`：

- `KNOWN_MISSING_CLASSES`：11 个失效类的唯一白名单；扫描源码得到的缺失集合必须与之相等（新增失效类 → 失败；修掉后未删白名单 → 失败）。
- 每个白名单类必须在 `docs/research/56-conversation-css.md` 中出现。
- 断言原版关键工具类（`text-body-ui`、`leading-body-ui`、`surface-floating`、`before:z-underlay`、
  `data-highlighted:before:z-underlay` 等）在 `frontend/src/styles/original/**` 中存在。
- 断言本文件存在且包含 `# S56` 与调研文档/测试路径。

## 4. 限制

- 只覆盖 `features/conversation/*.tsx`、`features/composer/*.tsx`、`pages/ChatDetailPage.tsx` 的 string 字面量 class；
  由 `shell/classes.ts` 等外部常量注入的 class 未在本测试扫描范围（已在原版 CSS 人工核对，所引用类均存在）。
- 未修改组件源码；修复由对应组件 owner 按调研文档 §7 执行，修复后同步收缩 `KNOWN_MISSING_CLASSES`。

## 5. 第九轮（R9-B-07）同步结果

- 审计基线 `origin/master` `42286d3`（与首次基线 `8dbc5de` 相比扫描范围内无变化），覆盖本轮 B 域 R9-B-01/02/03/04/05/06/08/09 与 A 域 R9-A-09 合并后的
  `features/conversation/*.tsx`、`features/composer/*.tsx`、`pages/ChatDetailPage.tsx`；新增 `DirectoryTree.tsx`、
  `LibraryMenu.tsx`、`fileTypeIcons.tsx` 自动纳入扫描。
- `node tools/css-verify.mjs`：PASS，23/23 identical，`frontend/src/styles/original/**` 与 `css-baseline` 语义一致（未修改 CSS 文件）。
- `npx vitest run tests/conversation-css.test.ts`：6 passed；`KNOWN_MISSING_CLASSES` 仍为 11 项，本轮新增 class 全部命中
  原版预编译 CSS，无新增失效类，无需登记新白名单项；详细新增 class 清单见 `docs/research/56-conversation-css.md` §9。
- 测试新增断言：本文件与调研文档必须出现 `R9-B-07` 标记，防止后续文档与白名单脱节。
