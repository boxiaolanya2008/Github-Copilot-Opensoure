# Subsystem 94 — Model Providers UI (R9-A-07)

第九轮 A 域对模型提供商设置表单对齐与 Refresh catalog 选模型流程的调整。调研记录见
[../research/94-model-providers.md](../research/94-model-providers.md)；后端命令与存储见
[41-llm-providers.md](41-llm-providers.md)。

## Files

| Path | Role |
|---|---|
| `frontend/src/features/modelProviders/index.tsx` | 表单第一行对齐（Display name / Add model provider 两列，描述整行）；Refresh catalog 成功打开对话框；确认写回 `modelsText` |
| `frontend/src/features/modelProviders/ModelCatalogDialog.tsx` | 可勾选模型对话框（搜索、默认全选、Select all / Clear all、Cancel / Add selected models） |
| `frontend/src/features/modelProviders/catalogSelection.ts` | 纯函数 `filterCatalogModels` / `selectAllModels` / `applyCatalogSelection` / `toggleModelSelection` |
| `frontend/src/features/modelProviders/README.md` | 模块说明 |
| `tests/r9a-model-providers.test.ts` | 纯函数单测 + 源码结构/文案断言 |

## Form contract

- 网格 class：`grid grid-cols-1 gap-x-4 gap-y-3 @md:grid-cols-2 @md:items-start`。
- 两列容器：`flex min-w-0 flex-col gap-1`；label：`flex h-5 items-center text-body-small font-medium text-default`；控件：`h-8 w-full`。
- `LLM_PROVIDER_DESCRIPTIONS[form.kind]` 位于网格外整行（`data-testid="model-provider-kind-description"`）。
- 新增 data-testid：`model-provider-field-name`、`model-provider-name-input`、`model-provider-field-kind`。

## Dialog contract

- 触发：`Refresh catalog` → `list_provider_models`；成功更新 `catalogModels`，不直接改 `modelsText`。
- 根元素 `data-testid="model-catalog-dialog"`（Dialog title `Browse catalog`）。
- `model-catalog-search` placeholder `Search models…`，过滤大小写不敏感。
- `model-catalog-count` 显示 `{selected} of {total} selected`；`model-catalog-select-all` / `model-catalog-clear-all` 作用于当前筛选结果。
- 每个模型一个 `model-catalog-item` checkbox，默认全选；空筛选显示 `No models match the filter.`。
- `model-catalog-cancel` 关闭且不改 `Models`；`model-catalog-confirm` 调用 `applyCatalogSelection(catalog, selected)`，按 catalog 顺序去重后写回 `modelsText`。

## Acceptance

- `npx vitest run tests/r9a-model-providers.test.ts` 通过。
- `npx tsc --noEmit -p frontend/tsconfig.json` 无报错。
