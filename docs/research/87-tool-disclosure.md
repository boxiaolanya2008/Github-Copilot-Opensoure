# 87 — 工具调用组 / 思考行折叠状态持久化调研（R8-18）

> 来源（只读数据）：`github-app-no-soure/files/github-exe-extracted/assets/`
> - `Conversation-DTjFx5aJ.js`：工具调用组 `Eu`（`data-testid="tool-call-group"`、`tool-call-list-item`、`tool-call-list-show-earlier`）、工具组展开状态 hook `Go`（定义在 `useConversationTaskOpener-Bff7rtj7.js` 的 `L2`）、`reasoning` 行 `Gl`、`toolGroupStates` 诊断快照。
> - `useConversationTaskOpener-Bff7rtj7.js`：`function L2({shouldOpen, isLast, forceOpen})` — 工具组披露状态机。
> - `reasoningVisibilityStore-B0G3N629.js`：`reasoning-visibility` 持久化 store（version 4）与 `conversation.reasoning.collapsed` 首次展开跟踪。
> - `sessionDisclosure-CTf4nkfc.js`：工作区侧栏嵌套会话的展开/折叠按钮（`Expand/Collapse nested sessions`），不是工具组状态；仅确认其不承担工具组持久化。
> 重建文件：`frontend/src/features/conversation/toolDisclosureStore.ts`、`frontend/src/features/conversation/reasoningVisibility.ts`、`tests/tool-disclosure.test.ts`。

## 1. 原版工具组披露状态机（`L2` / `Go`）

原版 `Eu`（tool-call-group）调用：

```js
Go({ shouldOpen: false, forceOpen: C, isLast: i })
```

`L2` 的语义（去混淆后）：

- 初始 `open = shouldOpen || forceOpen`。
- 记录上一次的 `shouldOpen`、`isLast`、`forceOpen`，以及 `userToggled`（用户是否手动切换过）与 `wasOpen`（自动打开过的基线）。
- `forceOpen` 从 false 变为 true：立即展开并标记 `wasOpen`。
- `forceOpen` 从 true 变为 false 时不自动折叠（用户仍看到内容）。
- `shouldOpen` / `isLast` 变化且未被用户手动切换（`!userToggled`）：
  - `shouldOpen` 为 true：展开并标记 `wasOpen`；
  - `isLast` 从 true 变为 false 且此前自动打开过：折叠（新工具组出现后，旧组自动收起）。
- `onOpenChange(next)`：`userToggled = true` 后设置 `open`，此后自动规则不再覆盖用户选择。

也就是说原版：
1. 最新的工具组（`isLast`）随进行中的回复展开；
2. 后续工具组出现时，前一个自动展开的组自动折叠；
3. 用户一旦手动切换，该组状态被“钉住”（仅组件生命周期内，React state，不落盘、刷新后丢失）；
4. `forceOpen`（如推理/工具可见性强制展开）优先级最高。

`toolGroupStates` 仅是滚动诊断属性（`JSON.stringify(T)`），不是持久化。

## 2. 原版思考行可见性存储（`reasoningVisibilityStore-B0G3N629.js`）

- 存储 key：`reasoning-visibility`，`version: 4`。
- state：`{ isVisible: true, hasExpandedReasoning: false, markReasoningExpanded() }`。
- `partialize` 只持久化 `{ isVisible: true, hasExpandedReasoning }`。
- `migrate` / `merge` 都使用 `o(e)` = `typeof e === 'object' && e.hasExpandedReasoning === true`，即：
  - 旧版本或损坏载荷回退为 `hasExpandedReasoning: false`；
  - 恢复时持久化的 `hasExpandedReasoning` 覆盖当前内存状态；
  - `isVisible` 恒为 `true`。
- 设置项 `conversation.reasoning.collapsed` 默认 `true`（`shared/src/domain/settings.ts`）；用户首次把 `collapsed` 设为 `false` 时调用 `markReasoningExpanded()`。
- 思考行（`Gl`）折叠状态是会话级 `useState` 覆盖设置默认值；仅 `hasExpandedReasoning` 全局标记需要持久化，用于控制首次快捷键提示是否显示（展开过后不再提示 `Ctrl+Alt+R` / `Ctrl+T`）。

## 3. 重建实现与差异

### 3.1 `toolDisclosureStore.ts`（新建）

原版工具组状态不落盘；重建按 R8-18 需求在保留原版默认规则的前提下增加 localStorage 持久化：

- 存储 key：`tool-disclosure`，`version: 1`，载荷 `{ state: { sessions: { [sessionId]: { [groupKey]: boolean } } }, version }`。
- `sessionId` 缺失/空串归入全局桶 `''`；不同 session 完全隔离。
- 读取容错：非 JSON、缺字段、非布尔值一律忽略；无 session 映射时视为空。

默认策略 `resolveToolGroupExpanded(options)`（优先级从高到低）：

1. 已持久化的用户选择（`true`/`false`）——对应用户 `toggled` 钉住语义，跨渲染/刷新保持；
2. `forceOpen: true`；
3. `shouldOpen: true`；
4. `running: true`（组内仍有运行中工具时自动展开，对应原版 `isLast` 进行中自动展开）；
5. `isLast: true`（当前最新工具组自动展开，对应原版 `isLast`）；
6. 否则折叠（组完成后按规则折叠）。

调用方（`ToolCallGroup.tsx`）只需传入 `{ sessionId, groupKey, running, isLast, forceOpen, shouldOpen }`，不要自己维护本地展开 state。

导出契约：

| 导出 | 说明 |
|---|---|
| `useToolGroupExpanded(options)` / `useToolGroupExpanded(sessionId, groupKey, options?)` | React hook，返回 `[expanded, setExpanded]`；通过 `useSyncExternalStore` 订阅变更 |
| `setToolGroupExpanded(sessionId, groupKey, expanded, storage?)` | 写入并通知；返回写入值 |
| `getToolGroupExpanded(sessionId, groupKey, storage?)` | 读取显式持久化值，未记录返回 `undefined` |
| `resolveToolGroupExpanded(options, storage?)` | 按默认策略计算最终展开态 |
| `toggleToolGroupExpanded(sessionId, groupKey, options?, storage?)` | 基于当前解析值取反并持久化 |
| `clearToolGroupExpanded(sessionId, groupKey, storage?)` | 清除单组显式状态（回退默认规则） |
| `reset(sessionId?, storage?)` | 清除某个 session 或全部记录并通知 |
| `subscribe(listener)` | 订阅变更，返回取消函数 |
| `readToolDisclosure` / `writeToolDisclosure` / `normalizeToolDisclosure` | 纯函数读写与规范化 |

差异说明：原版仅在被视为最新组时自动展开并随新组出现折叠；重建把“显式用户选择”持久化到 `tool-disclosure`，其余自动规则保持原版语义。`running` 与 `isLast` 都作为自动展开条件，调用方应优先传 `running`（最后一个组且已结束仍保持展开与原版 `isLast` 一致）。

### 3.2 `reasoningVisibility.ts`（对齐原版）

保留全部既有导出（`REASONING_VISIBILITY_STORAGE_KEY`、`REASONING_VISIBILITY_VERSION=4`、`REASONING_COLLAPSED_SETTING_KEY`、`DEFAULT_REASONING_VISIBILITY`、`normalizeReasoningVisibility`、`readReasoningVisibility`、`writeReasoningVisibility`、`hasExpandedReasoning`、`markReasoningExpanded`、`subscribeReasoningExpansion`、`isReasoningCollapsedByDefault`、`installReasoningExpandedTracking`），新增：

- `setReasoningExpanded(expanded, storage?)`：写入并通知，返回是否变化；
- `toggleReasoningExpanded(storage?)`：取反并返回新的展开状态；
- `resetReasoningVisibility(storage?)`：清回默认（version 4 载荷），原值展开过时通知订阅者。

与原版一致：默认 `{ isVisible: true, hasExpandedReasoning: false }`；载荷 version 4；迁移/合并只接受 `hasExpandedReasoning === true`；`markReasoningExpanded` 幂等（已展开返回 `false` 不重复通知）。

## 4. 验证

```
npx tsc --noEmit -p frontend/tsconfig.json
npx vitest run tests/tool-disclosure.test.ts
```

测试注入内存 storage（`getItem`/`setItem`）覆盖：默认折叠、运行中/最新/强制展开、持久化用户选择覆盖自动规则、切换与单组清除、session 隔离与全局桶、reset、损坏载荷恢复、订阅通知、思考行默认值/版本 4/切换/迁移容错。
