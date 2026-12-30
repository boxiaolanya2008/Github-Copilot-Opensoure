# 94 — 模型提供商表单对齐与 Refresh catalog 选模型对话框（调研 + 实现记录）

> 关联任务：R9-A-07（第九轮 A 域）。原版数据来源：`ModelProvidersSettingsView-DLdCJG2h.js`（只读数据）与既有调研
> [41-llm-providers.md](41-llm-providers.md)。

## 1. 问题（用户图2 / 图9）

- 图2：`Add model provider` 表单第一行两列不对齐。`Display name` 使用 `SettingsTextInput`（label 无固定行高，input 为
  `py-1.5`），右侧提供商下拉使用 `Select` medium（`h-8`），且描述文字混在网格同一列内，导致 label 与控件 top/height 不一致。
- 图9：`Refresh catalog` 成功后直接覆盖 `Models` 文本域，无法筛选/勾选要添加的模型。

## 2. 原版文案

原版模型目录过滤（41 号调研 §1.3）：`Browse catalog`、`Search models…`、`No models match the filter.`、
`Refresh catalog` / `Refreshing…`、`Add model`。本轮按 SPEC 新增/沿用的对话框文案：

| 位置 | 文案 |
|---|---|
| 对话框标题 | `Browse catalog` |
| 搜索占位 / aria-label | `Search models…` / `Search models` |
| 批量选择 | `Select all` / `Clear all` |
| 计数 | `{selected} of {total} selected` |
| 空筛选 | `No models match the filter.` |
| 底部按钮 | `Cancel` / `Add selected models` |

## 3. 实现

### 3.1 表单对齐（`frontend/src/features/modelProviders/index.tsx`）

- 网格：`grid grid-cols-1 gap-x-4 gap-y-3 @md:grid-cols-2 @md:items-start`（横向间距 16px）。
- 两列：`flex min-w-0 flex-col gap-1`，`Display name` 与 `Add model provider` 两个 label 均
  `flex h-5 items-center text-body-small font-medium text-default`。
- 控件同高：`Display name` 使用原生 input `h-8 w-full`（与 `Select` medium `h-8` 一致），provider 下拉 `className="w-full"`。
  两列 top 由相同的 h-5 label + gap-1 决定，高度均为 32px，横向间距 16px 无重叠。
- 提供商描述（`LLM_PROVIDER_DESCRIPTIONS[form.kind]`）移出网格，作为整行 `<p data-testid="model-provider-kind-description">`。
- 新增 data-testid：`model-provider-field-name`、`model-provider-name-input`、`model-provider-kind-description`。

### 3.2 选模型对话框

- 纯函数 `catalogSelection.ts`：
  - `filterCatalogModels(models, query)`：trim + 小写子串匹配，空查询返回全部。
  - `selectAllModels(models)`：去重后返回全部模型（默认全选）。
  - `toggleModelSelection(selected, model)`：不修改入参的单勾选切换。
  - `applyCatalogSelection(catalog, selected)`：按 catalog 原顺序输出去重后的换行文本。
- `ModelCatalogDialog.tsx`：基于共享 `Dialog`，打开时重置搜索并默认全选；搜索框 `model-catalog-search`；
  计数 `model-catalog-count`；`model-catalog-select-all`（当前筛选结果全选并禁用当筛选结果已全选）/ `model-catalog-clear-all`；
  列表项 `model-catalog-item`（checkbox）；空筛选显示 `No models match the filter.`；`model-catalog-cancel` 关闭不改
  `Models`，`model-catalog-confirm` 按原顺序写回 `modelsText` 后关闭。
- `Refresh catalog` 成功（无 `result.error`）只打开对话框，不再立即覆盖 `modelsText`；失败仍通过 `formError` 提示。

## 4. 验证

- `npx vitest run tests/r9a-model-providers.test.ts`
- `npx tsc --noEmit -p frontend/tsconfig.json`
