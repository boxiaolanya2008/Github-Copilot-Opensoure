# 29 — 后端核心与 SQLite 持久化（子系统）

拥有文件：`backend/src/index.ts`、`backend/src/db.ts`、`backend/src/seed.ts`、`backend/src/commands/app.ts`、`backend/src/commands/core.ts`、`backend/src/commands/files.ts`。
`backend/src/server.ts`、`backend/src/registry.ts` 属于 T08，本子系统不修改其接口。

## 模块职责

| 文件 | 职责 |
|---|---|
| `backend/src/db.ts` | 打开 `node:sqlite` 数据库、建表建索引、KV 助手、通用 JSON 记录存储助手 |
| `backend/src/seed.ts` | 启动种子钩子；v3 按 `docs/RUNTIME-SPEC.md` §6 不再写入任何虚拟/演示数据，直接返回 `{ seeded: false, version: 3, inserted: {} }` |
| `backend/src/commands/app.ts` | 应用状态 RPC：`bootstrap_app_state`、`get_app_state`、`set_app_state_value`、`set_app_state_value_merged`、`set_app_state_value_if_unchanged` |
| `backend/src/commands/core.ts` | 连通性/版本探针（`ping`、`version`、`get_server_info`）与原版传输信息命令 `get_websocket_info` |
| `backend/src/commands/files.ts` | 工作区文件命令（`list_dir`/`read_file`/`write_file`/`delete_file`/`rename_file`/`search_files`/`create_dir`/`resolve_file`），委托 `backend/src/workspace/fs.ts` |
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

其他领域命令直接 `import { listRecords, getRecord, upsertRecord, deleteRecord } from '../db'` 读写各自 collection，无需自建表。

### 当前使用的 collection / kv key（v3 真实数据）

| 存储 | 写入方 | 说明 |
|---|---|---|
| `records.accounts` | `commands/accounts.ts` | GitHub 账户（含本地 token） |
| `records.model_providers` | `commands/providers.ts` / `backend/src/llm/storage.ts` | LLM 提供商（`id/name/kind/baseUrl/apiKey/models/enabled`） |
| `records.workspaces` | `commands/workspaces.ts` | 本地打开的目录 / clone 的工作区 |
| `records.sessions`、`records.messages` | `commands/sessions.ts`、`engine/index.ts` | 会话与消息 |
| `kv['app_state:values']` | `commands/app.ts` | `Record<string,string>` 应用状态 |
| `kv['app_state:legacy_imported']` | `commands/app.ts` | 旧本地值是否已导入 |
| `kv['core:instance_id']` | `commands/core.ts` | 实例 UUID |
| `kv['active_model']` | `commands/providers.ts` | 当前模型 `providerId::model` |
| `kv['session_read_states']`、`kv['session_read_visibility']` | `commands/sessions.ts` | 会话已读状态 |

首次启动数据库为空（无任何 seed 记录）；前端渲染真实空态/登录引导/模型配置引导。

## Seed（`seedDatabase(db)`）

- v3 起为无操作：返回 `{ seeded: false, version: SEED_VERSION (3), inserted: {} }`，不写任何表。
- 历史：v1/v2 曾写入 18 个演示集合（accounts/repositories/sessions/pull_requests/...），v3 已按
  `docs/RUNTIME-SPEC.md` §6 全部删除（`shared/src/mock/**` 同步清空）。`index.ts` 仅在 `seed.seeded === true`
  时打印 seed 汇总，因此正常启动不会输出 seed 日志。
- 保留该模块是为了启动链路 `openDatabase → seedDatabase → startServer → loadCommands` 的接口稳定。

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

## core 命令（`backend/src/commands/core.ts`）

| 命令 | 返回 `data` |
|---|---|
| `ping` | `{ pong: true, ts, instance_id }` |
| `version` | `{ name: 'GitHub Copilot', version, protocol_version: 1, node, started_at }` |
| `get_server_info` | `{ instance_id, name, version, protocol_version, started_at, methods[] }` |
| `get_websocket_info` | `{ port, token, renderer_token }`（原版 `useWebSocketTransport` 启动时读取；重建后端返回实际监听端口与 token） |

## index.ts 生命周期

1. 读 `PORT`（默认 `DEFAULT_WS_PORT=7801`）、`WS_TOKEN`（默认 `dev-token`）、`DB_PATH`（默认 `backend/data/app.db`）。
2. `openDatabase` → `seedDatabase` → `startServer` → 按文件名排序动态加载 `commands/*.ts`。
3. `loadCommands` 传入 `CommandDeps = { db, broadcast, connectionCount, port, token }`；单个命令模块 import 或注册失败只记录错误并跳过，不阻断其余命令加载。
4. 启动日志：`[backend] ws://127.0.0.1:<port>?token=<token> db=<path> modules=<n> methods=<n>`，`modules` 为成功注册的命令模块数
   （当前 27 个模块文件，`methods` 为全部注册命令数）。
5. `SIGINT`/`SIGTERM` 触发 `close()`（关闭 WS 服务与数据库，幂等）后退出；`bootstrap()` 返回 `{ port, close }` 供测试使用。

## 验证

- `npx tsc --noEmit -p shared/tsconfig.json && npx tsc --noEmit -p backend/tsconfig.json`：通过。
- 冒烟：`PORT=7811 DB_PATH=<临时库> npx tsx backend/src/index.ts` 启动成功，日志无 seed 汇总；`bootstrap_app_state` /
  `set_app_state_value*` / `get_websocket_info` 形状符合上表；同一库二次启动保持幂等（空库仍为空）。
