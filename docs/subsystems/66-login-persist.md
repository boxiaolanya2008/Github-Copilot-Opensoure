# 66 — 登录持久化（subsystem）

R7-01 新增/修改的登录持久化子系统：让 GitHub 登录状态在重启 Electron、刷新浏览器后保持。
调研依据与根因分析见 `docs/research/66-login-persist.md`。

## 范围

| 文件 | 职责 |
|---|---|
| `frontend/src/lib/authPersistence.ts`（新建） | cookie + localStorage 双层持久化会话提示：读写、过期清理、清理 API |
| `frontend/src/stores/accountStore.ts` | 启动读取持久化账户 id；账户列表落库/空列表清理；登出 `reset()` 清理客户端持久化 |
| `frontend/src/router/RequireAuth.tsx` | 未加载时显示 Loading；`SignInGate` 在存在持久化会话时等待账户加载，避免闪回 `/sign-in` |
| `frontend/src/pages/SignInPage.tsx` | `finishSignIn` 时再次持久化当前默认账户 |
| `backend/src/github/auth.ts` | kv `auth.last_account_id` 记录最近登录/默认账户；`getActiveStoredAccount` 恢复依据；清空账户时删除该 kv |
| `backend/src/commands/accounts.ts` | 既有登录/登出/默认账户命令复用上述持久化；`logout_github` 清后端账户与最后账户 kv |
| `desktop/main.cjs` | 持久 session partition `persist:copilot`；默认 `DB_PATH` 固定到 `app.getPath('userData')/data/app.db` |

## 客户端存储契约

- Cookie：`copilot_last_account`，值为 `encodeURIComponent(JSON.stringify(session))`，属性
  `Path=/; Max-Age=2592000; SameSite=Lax`（30 天）。
- localStorage：key `copilot.auth.lastAccount`，值为同一 JSON。
- `session` 结构：`{ accountId: string, login: string, kind: AccountKind, savedAt: number, expiresAt: number }`。
- 读取顺序：localStorage → cookie；任一层过期自动清除，最终无有效值返回 `null`。
- 安全：只保存非敏感的账户标识与登录名，不保存 token（token 仅在后端 SQLite）。

## 后端存储契约

- 既有 records collection `accounts` 不变（含 token，仅本地 SQLite）。
- 新增 kv `auth.last_account_id`（字符串）：最近一次登录/切换默认的账户 id。
- `getActiveStoredAccount(db)`：默认账户 → 最后账户 → 第一条。
- `clearStoredAccounts(db)`：删除全部账户记录 + 删除 `auth.last_account_id`。
- `removeStoredAccount(db, id)`：删除后重新归一默认账户并把最后账户指向剩余默认账户；无剩余则删除 kv。

## Electron 契约

- `BrowserWindow` 使用 `webPreferences.partition = 'persist:copilot'`，session/cookie 持久化到
  `app.getPath('userData')/Partitions/copilot`。
- `resolveDbPath()`：`process.env.DB_PATH` 优先；否则 `app.getPath('userData')/data/app.db`；
  `spawnBackend()` 以 `DB_PATH` 传给 tsx/npm 后端进程。
- 前端仍可通过 `FRONTEND_URL` 指向 Vite 开发服务；cookie 的 host 级作用域在开发/桌面模式下各自独立。

## 行为

- 登录成功（OAuth / 设备码 / PAT）→ 后端 upsert 账户并记录 `auth.last_account_id` → 广播/返回账户列表
  → 前端 `applyAccountsPayload` → `setAccounts` 写入 cookie + localStorage。
- 重启/刷新 → `accountStore` 初始化读取持久化账户 id → 路由等待 `accountsLoaded`（有持久化会话时
  `/sign-in` 也显示 Loading）→ `list_accounts` 返回 SQLite 账户 → 恢复登录界面。
- 后端 `list_accounts` 返回空且加载完成 → `setAccounts([])` 清除失效持久化 → 正常进入登录流程。
- 退出登录 / `github_logout_success` / `signOutAll` → 后端清账户与 kv；前端 `reset()` 清 cookie、
  localStorage 与内存状态。

## 验证命令

```bash
npx tsc --noEmit -p frontend/tsconfig.json
npx tsc --noEmit -p backend/tsconfig.json
npx vitest run tests/auth-gate.test.ts tests/login-gate-flow.test.ts tests/account-store-auth.test.ts
```

结果：TypeScript 通过；3 个指定测试文件共 38 项全部通过（另有 `tests/desktop-shell.test.ts` 13 项通过）。
