# 29 — 后端核心调研（bundle 证据）

来源：`github-app-no-soure/files/github-exe-extracted/assets/` 中的
`useWebSocketTransport-B_zITPWP.js`、`wsInvoke-CTJjqfni.js`、`tauri-compat-C4PMOC9T.js`、
`tauri-compat-SrNRcmqA.js`、`stores-core-B9-ANKEp.js`、`launch-CI2b2JVZ.js`（只读数据，仅取协议形状，不复制混淆标识符）。

## 1. 传输层（wsInvoke / useWebSocketTransport）

- `wsInvoke-CTJjqfni.js` 仅做聚合再导出：`wsInvoke`、`WsCommandError`、`WsInvokeTimeoutError`、`WsTransportUnavailableError`、
  `clearPendingWsInvokes`、`handleCommandResult`。
- `useWebSocketTransport-*` 是 4 MB 的公共依赖块，内含请求-响应与事件分发：
  - 每个请求带 `request_id`；响应以 `request_id` 关联，成功形如 `{ request_id, data }`，失败形如
    `{ request_id, error, error_code, data: null }`（redo-04 的 `server.ts` 实现，本成员不改）。
  - 服务端推送事件带 `type` 与可选 `request_id`/`session_id`，例如 `session_event`、`session_created`、
    `session_deleted`、`session_resumed`、`session_resume_cancelled`、`session_resume_failed`、`session_sync_warning`、
    `workspace_list`、`session_list`、`session_history`、`session_history_preview`、`session_history_chunk`、
    `error`、`error_with_policy_helper`、`notification_callback`、`notification_state`。
  - `stores-core` 按事件类型分类统计（`workspace_list`/`session_list`/`session_resumed`/`session_history*`/`session_event`
    归为带会话语义的事件，其余归 `other`）。
- 断线后指数退避重连并重发排队命令属于前端 client（redo-04），后端只需保持连接与按帧处理。

## 2. 应用状态命令（app 领域，bundle 实测命令名）

`stores-core-B9-ANKEp.js` 的启动流程直接调用以下 RPC（命令名为 snake_case，与 SPEC v2 一致）：

| 命令 | 参数 | 返回 / 语义 |
|---|---|---|
| `bootstrap_app_state` | 可选 `{ legacyAppearance?: Record<string,string>, legacyWebviewSettings?: Record<string,string> }` | `{ values: Record<string,string>, userSettings, checksStorageBootstrap, graphicsCompatibilityMode }` |
| `get_app_state` | 无 | 诊断面板读取的当前 app state（`healthCheckView-*.js` 与 `get_healthcheck` 并行调用） |
| `set_app_state_value` | `{ key, value }`（`value` 为字符串，类似 localStorage 值） | 写入单个键；无返回值 |
| `set_app_state_value_merged` | `{ key, value, baseValue }`（三者均为字符串，内容常为 JSON） | 返回服务端合并后的字符串（调用方 `JSON.parse` 结果） |
| `set_app_state_value_if_unchanged` | `{ key, expectedValue, value }`（CAS） | `{ applied: boolean, value: string \| null }` |

细节证据：

- 启动调用处：`let i={...Object.keys(t).length>0&&{legacyAppearance:t},...r&&{legacyWebviewSettings:n}}, a=Object.keys(i).length?await e(\`bootstrap_app_state\`,i):await e(\`bootstrap_app_state\`)`。
- 启动返回消费：`On(a.checksStorageBootstrap)`、`pr=a.graphicsCompatibilityMode`、遍历 `Object.entries(a.values)` 恢复本地值、
  `xr(a.userSettings ?? null)`。
- 旧本地键：appearance 组为 `a11y-settings`、`home-background`、`canvas-appearance`、`theme-settings-v2`、
  `ui-zoom-level-v2`、`landmark-navigation-tip`；webview 组为 `agent-merge-settings`、`archived-session-retention`、
  `auto-clean-settings`、`default-agent-settings`、`image-generation-settings`、`session-lifecycle-settings`、
  `terminal-settings`、`voice-mode-settings`。
- `checksStorageBootstrap` 由 `Tn(e)` 校验：`schemaVersion === 1`；`status` 只能是 `unregistered`、`unavailable`
  （带 `reason`、`deliveryMode: none | freshNetwork`）、`ready`。浏览器重建环境无原生启动策略，取
  `{ schemaVersion: 1, status: 'unregistered' }` 即可被 `On` 接受。
- `set_app_state_value_merged` 的调用样例：`value = JSON.stringify({ state: o, version: 2 })`，
  `baseValue = JSON.stringify({ state: s, version: 2 })`，返回字符串被 `JSON.parse` 后与本地状态比较，
  因此服务端需要做对象级合并并保留双方字段。
- `set_app_state_value_if_unchanged` 调用方校验响应 `typeof applied === 'boolean'` 且
  `value === null || typeof value === 'string'`，不匹配时本地走冲突分支。

## 3. Tauri 兼容层（tauri-compat）

`tauri-compat-SrNRcmqA.js` / `tauri-compat-C4PMOC9T.js` 提供原生窗口能力（`invokeTauri`、`isTauri`、
剪贴板读写、文件/目录对话框、外部链接打开、AppCanvas/Session 窗口、退出确认与重启、`getAppVersion`、
`getOsNameAndVersion` 等）。纯 Web 重建下这些能力由前端 `lib/native.ts`（redo-36）用浏览器 API 模拟，
后端只关心 `isTauri` 分支以外仍走 WS 的命令；原生专属命令不在本成员命令模块中注册。

## 4. 启动脚本（launch）

`launch-CI2b2JVZ.js` 为 800 KB 的启动编排块，负责缓存预热与路由前初始化；不包含后端实现，
仅确认后端唯一对外入口仍是 WebSocket flat envelope。未在本成员范围反编译其内部逻辑。

## 5. 后端基线约束

- `backend/src/index.ts` 通过 `readdirSync(commands)` 动态 `import` 每个 `*.ts` 并调用
  `registerCommands(registry, deps)`；命令模块互相独立，重复注册由 `CommandRegistry` 抛错。
- `server.ts` 与 `registry.ts` 由 T08 拥有；本成员保持 `RegisterFn`/deps 形状。
- `node:sqlite` 的 `DatabaseSync` 是唯一持久化入口，表 `kv(key,value)` 与 `records(collection,id,data,updated_at)`。

## 6. v3 核对（T28，2026-12-29）

- `get_websocket_info`（原版 `useWebSocketTransport-B_zITPWP.js`：`let t=await mt(\`get_websocket_info\`); ... t.port / t.token / t.renderer_token`）
  v3 前缺失；现已注册在 `backend/src/commands/core.ts`，`index.ts` 的 `CommandDeps` 增加 `port`、`token` 字段（由 `server.port` 与
  `WS_TOKEN` 注入），返回 `{ port, token, renderer_token }`。
- `bootstrap_app_state` / `set_app_state_value` 在 bundle 中经包装函数发送，未出现在 `shared/src/commands.ts` 的 733 条常量里，
  但 `commands/app.ts` 已注册，形状与 §2 表一致。
- 按 `docs/RUNTIME-SPEC.md` §6，v3 已删除全部演示 seed：`backend/src/seed.ts` 仅返回 `{ seeded:false, version:3, inserted:{} }`，
  `shared/src/mock/**` 清空；首次启动数据库为空。
- `backend/src/commands/files.ts` 为无其他任务归属的公共文件命令模块（8 条），依赖 `backend/src/workspace/fs.ts`（T15）。
