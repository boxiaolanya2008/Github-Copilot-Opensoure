# 29 — 后端核心与 SQLite 持久化（子系统）

拥有文件：`backend/src/index.ts`、`backend/src/db.ts`、`backend/src/seed.ts`、`backend/src/commands/app.ts`。
`backend/src/server.ts`、`backend/src/registry.ts` 属于 redo-04，本子系统不修改其接口。

## 模块职责

| 文件 | 职责 |
|---|---|
| `backend/src/db.ts` | 打开 `node:sqlite` 数据库、建表建索引、KV 助手、通用 JSON 记录存储助手 |
| `backend/src/seed.ts` | 幂等写入演示数据（版本标记 `seed:version`）与 `app_state:values` 默认值 |
| `backend/src/commands/app.ts` | 应用状态 RPC：`bootstrap_app_state`、`get_app_state`、`set_app_state_value`、`set_app_state_value_merged`、`set_app_state_value_if_unchanged` |
| `backend/src/index.ts` | `bootstrap()`：读 `PORT`/`WS_TOKEN`/`DB_PATH`、打开 DB、执行 seed、启动 WS 服务、动态加载 `commands/*.ts`、日志、优雅退出 |

## 数据库

`openDatabase(path?)`：

- 默认路径 `backend/data/app.db`（可用 `DB_PATH` 覆盖，`':memory:'` 为内存库），自动创建父目录；开启 WAL。
- 表结构：
  - `kv(key TEXT PRIMARY KEY, value TEXT)`：任意 JSON 值（`JSON.stringify` 存储）。
  - `records(collection TEXT, id TEXT, data TEXT, updated_at TEXT, PRIMARY KEY (collection, id))`：通用文档集合。
  - 索引 `records_collection_idx(collection)`。

### db.ts 导出

```ts
openDatabase(path?: string): DatabaseSync
readKv<T>(db, key, fallback: T): T
writeKv(db, key, value): void
deleteKv(db, key): boolean
listRecords<T>(db, collection): T[]            // 按 updated_at, id 升序，返回 data 反序列化结果
getRecord<T>(db, collection, id): T | undefined
upsertRecord<T>(db, collection, id, data): void // updated_at = 当前 ISO 时间
deleteRecord(db, collection, id): boolean
countRecords(db, collection): number
listCollections(db): string[]
```

其他领域命令直接 `import { listRecords, getRecord, upsertRecord, deleteRecord } from '../db'` 即可读写各自 collection，无需自建表。

## Seed（`seedDatabase(db)`）

- 幂等：`readKv(db, 'seed:version', 0) >= SEED_VERSION(3)` 时直接返回 `{ seeded: false }`；否则逐条检查
  `getRecord` 不存在才 `upsertRecord`（不覆盖已有记录），再补写缺失的 `app_state:values` 默认键，最后写入版本号。
- 领域形状集合来自 `shared/src/mock/backendRecords.ts` 的 `createBackendSeedRecords()`：`pull_requests`（8 条
  `PullRequestDetail`）、`issues`（12 条 `IssueDetail`，labels 为 `{name,color}` 对象、内嵌 comments）、`work_items`（6 条
  `SavedWorkView`）、`inbox_items`（7 条 `InboxItem`）、`notifications`（9 条 `NotificationRecord`）、`extensions`（12 条
  `ExtensionItem`），id 统一 `owner/repo#number`（PR/Issue）。
- v1→v2 迁移：删除 v1 冲突旧记录（旧 `issues`/`pull_requests` id、`notifications`、`extensions`、`workflows`、`spaces` 等），
  把缺少 `workspaceType` 的旧 `workspaces` 种子记录替换为 `WorkspaceSummary` 形状。
- v2→v3 迁移：删除 v2 手写 `pull_requests`/`issues` 种子 id 后改用桥接数据；`ws_awesome_agents` 的悬空 `pullRequest` 置空。
  （`spaces`/`workflows`/`workflow_runs` 等仍由对应领域命令在空集合时播种，seed 不写入。）
- 返回 `{ seeded, version, inserted: Record<collection, count> }`，`index.ts` 启动时打印汇总。
- 写入的集合（18 个）：

| 集合 | 条数 | 说明 / 关键引用 |
|---|---|---|
| `accounts` | 2 | `acc_octocat`（激活）、`acc_mona` |
| `repositories` | 3 | `repo_octocat_copilot-desktop`、`repo_octocat_copilot-docs`、`repo_github_awesome-agents` |
| `workspaces` | 3 | `ws_copilot_desktop`、`ws_copilot_docs`、`ws_awesome_agents`（WorkspaceSummary 形状，关联 repositoryId/sessionId/projectId） |
| `sessions` | 4 | `sess_001..004`（workspaceId/repositoryId/accountId/model/status） |
| `session_messages` | 8 | `msg_001..008`，字段 `sessionId`、`role`、`content`、`createdAt` |
| `pull_requests` | 8 | 桥接 `PullRequestDetail`（open/merged/draft，`octocat/copilot-desktop#12` 等） |
| `issues` | 12 | 桥接 `IssueDetail`（10 open / 2 closed） |
| `work_items` / `inbox_items` | 6 / 7 | 桥接 My Work 视图与 Inbox 项 |
| `notifications` | 9 | 桥接 `NotificationRecord` |
| `extensions` | 12 | 桥接 `ExtensionItem`（mcp/connector/skill/plugin/canvas） |
| `models` | 4 | `auto`（默认）、`claude-sonnet-4.5`、`gpt-5`、`gpt-5-mini` |
| `feature_flags` | 5 | key 形如 `copilot.agent_mode`、`canvas.enabled` |
| `projects` | 2 | `proj_desktop`、`proj_agents`（引用 repositoryIds/workspaceIds） |
| `templates` | 2 | |
| `gists` | 1 | |
| `activity` | 3 | |

- `kv` 中的 `app_state:values` 为 `Record<string, string>`，预置 bundle 实测的 14 个旧本地键默认值
  （`a11y-settings`、`theme-settings-v2`、`default-agent-settings`、`terminal-settings` 等，值为 JSON 字符串）。

## app 命令（`backend/src/commands/app.ts`）

- 状态存储：kv 键 `app_state:values`（字符串映射）；`app_state:legacy_imported` 防止旧本地值重复导入。
- `bootstrap_app_state`：首次调用时把参数 `legacyAppearance` / `legacyWebviewSettings` 中尚未存在的键并入 `values`；
  返回 `{ values, userSettings: null, checksStorageBootstrap: { schemaVersion: 1, status: 'unregistered' }, graphicsCompatibilityMode: false }`。
- `get_app_state`：返回与 bootstrap 相同结构的状态快照（供诊断页）。
- `set_app_state_value`：`key` 必须非空字符串、`value` 必须字符串；写入并广播 `{ type: 'app_state_value', key, value }`，返回 `null`。
- `set_app_state_value_merged`：以已存值（无则 `baseValue`）为基准深合并 `value` 的 JSON 对象；任一方非 JSON 对象时直接采用 `value`；
  写回并返回合并后的字符串。
- `set_app_state_value_if_unchanged`：比较 `values[key] ?? null === expectedValue`，一致才写入（`value` 可为 `null` 表示删除），
  返回 `{ applied: true, value }`，否则 `{ applied: false, value: 当前值 }`。
- 参数错误抛 `Error` 并带 `code = 'invalid_params'`，由 `server.ts` 转为 `{ request_id, error, error_code, data: null }`。

## index.ts 生命周期

1. 读 `PORT`（默认 `DEFAULT_WS_PORT=7801`）、`WS_TOKEN`（默认 `dev-token`）、`DB_PATH`（默认 `backend/data/app.db`）。
2. `openDatabase` → `seedDatabase` → `startServer` → 按文件名排序动态加载 `commands/*.ts`。
3. 单个命令模块 import 或注册失败只记录错误并跳过，不阻断其余命令加载。
4. 启动日志：`[backend] ws://127.0.0.1:<port>?token=<token> db=<path> modules=<n> methods=<n>`，
   首次 seed 追加 `[backend] seeded v<version> <collection>:<count>,...`。
5. `SIGINT`/`SIGTERM` 触发 `close()`（关闭 WS 服务与数据库，幂等）后退出；`bootstrap()` 返回 `{ port, close }` 供测试使用。

## 验证

- `npx tsc --noEmit -p backend`：通过（关注本子系统 4 个文件，无错误）。
- 冒烟：`PORT=7811 DB_PATH=<临时库> npx tsx backend/src/index.ts` 启动成功，日志显示 `modules=2 methods=17` 与 seed 汇总；
  用 WS 客户端验证：`bootstrap_app_state` 返回 4 个字段与 14 个 values；`set_app_state_value` / `_merged`（`{a:1}` + `{b:2}` → `{a:1,b:2}`）/
  `_if_unchanged`（不匹配 `applied:false`、匹配 `applied:true`）、`get_app_state`、未知命令 `unknown_command`、空 key `invalid_params` 均符合预期，
  并收到 `app_state_value` 广播；同一库二次启动不再执行 seed（幂等）。
