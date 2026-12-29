# 46 — 第二轮 UI 交互修复（UI Fixes, Round 2）

本领域记录第二轮用户反馈截图对应的 UI 修复，重点是 R2-03“GitHub 风格自定义下拉选择组件”。

## 1. 问题依据

- 用户截图 #4：设置页 "Active model" 下拉使用原生 `<select>`，展开后是系统默认灰条菜单，与 GitHub Primer 风格不符。
- 原版 bundle 的 `select-Djt5DwYM.js` 基于 Base UI `Select` 实现：触发器是 `<button>`，弹层是 portal 渲染的 `role="listbox"`，带选中勾选、键盘导航与 `surface-floating` 浮层表面，不使用原生 `<select>` 弹出层。
- 重建版旧 `frontend/src/components/ui/Select.tsx` 弹层渲染在触发器父容器内（`absolute top-full`），会被设置弹窗的 `overflow` 裁切，且缺少上下方向键/Home/End/Enter 键盘处理和 `aria-activedescendant`。

## 2. R2-03 实现

文件：

- `frontend/src/components/ui/Select.tsx`
- `frontend/src/features/settings/SettingsControls.tsx`（`SettingsSelect` 内部改用 `Select`）

### 2.1 组件形态

- 触发器：`<button role="combobox" aria-haspopup="listbox" aria-expanded aria-controls aria-activedescendant>`，支持 `id`、`aria-label` / `ariaLabel`、`aria-describedby` / `describedBy`、`aria-labelledby`、`disabled`、`className`、`placeholder`、`size`（`small` 28px / `medium` 32px / `large` 40px）。
- 弹层：`createPortal(..., document.body)`，`position: fixed`，`role="listbox"`，`z-context-menu`（80，高于 Dialog 的 `z-dialog` 50，低于 toast stack），`surface-floating` + `rounded-large` + `shadow-[var(--shadow-floating-border-medium)]`。
- 定位：打开时用 `useLayoutEffect` 读取触发器 `getBoundingClientRect()`，弹层宽度不小于触发器、限制在视口内（边距 8px），下方空间不足时翻转到上方，`maxHeight` 取 320px 与可用空间的较小值；监听 `scroll`（capture）与 `resize` 重新定位，弹层内部滚动不触发重定位。
- 选中项：左侧勾选图标（或 `leadingVisual`），`data-selected="true"` 命中 `bg-control-transparent-selected`；键盘/悬停项 `data-highlighted` 命中 `bg-control-transparent-hover`；禁用项 `data-disabled` 不响应键盘与点击，鼠标移动不会高亮。
- 关闭：点击选择、Escape、Tab、点击外部（`document` mousedown 且不在触发器或弹层内）。

### 2.2 键盘与可访问性

导出的纯函数（供测试直接 import）：

- `findEnabledIndex(options, from, step)`：从 `from` 起按 `step` 循环查找第一个未禁用项，跳过禁用项，全部禁用或空列表返回 -1。
- `resolveSelectKeyDown(options, { open, activeIndex }, key)`：关闭态 `ArrowDown`/`ArrowUp`/`Enter`/`Space` 返回 `{type:'open'}`；打开态 `ArrowDown`/`ArrowUp`/`Home`/`End` 返回 `{type:'move', index}`（跳过禁用项并循环），`Enter`/`Space` 返回 `{type:'commit', index}`，`Escape`/`Tab` 返回 `{type:'close'}`，其余 `{type:'none'}`。

组件行为：

- 打开时激活项初始为当前选中项（若可用），否则第一个可用项。
- 焦点保持在触发器上，弹层 `role="option"` 通过 `aria-activedescendant` 关联；选项 `onMouseDown preventDefault` 防止点击选项时触发器失焦。
- 激活项变化时 `scrollIntoView({ block: 'nearest' })` 保证在弹层可视范围内。
- Escape 关闭时 `stopPropagation()`，避免连带关闭外层设置 Dialog。

### 2.3 样式类来源

所有 class 均取自原版预编译 CSS（`frontend/src/styles/original/app-base.part*.css`）已存在的 utility，例如：

- `data-popup-open:bg-control-transparent-selected`、`data-disabled:bg-control-disabled`、`data-disabled:border-control-disabled`、`data-[selected=true]:bg-control-transparent-selected`、`data-highlighted:bg-control-transparent-hover`、`hover:bg-control-transparent-hover`、`focus-visible:outline-focus-default`、`focus-visible:outline-2`、`data-popup-open:rotate-180`。
- 旧代码中不存在的 `data-[popup-open]:bg-control-selected-rest` / `aria-expanded:bg-control-selected-rest` 已被替换。

## 3. SettingsSelect 兼容层

`SettingsSelectProps` 保持 `label` / `value` / `options` / `onChange` / `describedBy` / `className` / `disabled` / `id`，内部渲染 `Select`，所有既有设置视图与 `modelProviders` 调用点无需改动。原生 `<select>` 不再出现在设置控件中（其他功能模块自身的 `<select>` 不在本次范围）。

## 4. 相关任务

- R2-01：Composer 弹层 portal 定位（`frontend/src/features/composer/ComposerMenu.tsx`）。
- R2-02：设置弹窗滚动修复。
- R2-04：`modelProviders` Active model 改用 `@/components/ui/Select`（依赖本组件的 `id` / `ariaLabel` / `describedBy` 属性）。

## 5. 验证

- `npx tsc --noEmit -p frontend/tsconfig.json` 通过。
- 纯函数 `findEnabledIndex` / `resolveSelectKeyDown` 以 `tsx` 冒烟验证跳过禁用项、循环、Home/End/Enter/Escape/无关按键行为。
