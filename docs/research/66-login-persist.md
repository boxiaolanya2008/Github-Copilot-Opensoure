# 66 — 登录持久化（R7-01：重启/刷新后保持 GitHub 登录）

第七轮修复“登录过 GitHub 但不会保存用户状态，每次都要重新登录”的问题。对应子系统文档见
`docs/subsystems/66-login-persist.md`。

## 1. 原版依据（只读数据）

原版 bundle 位于 `github-app-no-soure/files/github-exe-extracted/assets`（只读，不提交）。检索
`cookie` / `localStorage` / `sessionStorage` / `credentials` / `remember` / `accounts_list` / `login_succeeded` / `persist` 得到：

| 原版 chunk | 观察到的实现 | 含义 |
|---|---|---|
| `useWebSocketTransport-B_zITPWP.js` | `w1.persist.hasHydrated()`、`w1.persist.onFinishHydration(n)`、`w1.getState().retainAccounts(t)`；在 `accounts_list` / `accounts_changed` 事件里更新 `t = e.accounts.map(e => e.id)` 并调用 `retainAccounts` | 原版多个 store 使用 zustand `persist` 中间件持久化到客户端存储；账户相关缓存以账户 id 为索引，启动时等待 hydration 后再按账户列表裁剪/恢复 |
| `useWebSocketTransport-B_zITPWP.js` | `case 'accounts_list': ... t.setAccounts(n.accounts, n.gist_sharing_unavailable_reason)`；`accounts_list` / `accounts_changed` 事件同步账户列表 | 账户列表由后端 `list_accounts` 作为权威来源；前端只负责恢复和展示 |
| `App-CadoFbyw.js`（启动流程片段） | 启动后依次请求 `list_repositories`、`list_general_chat_sessions`、`list_projects`、`list_activity`、`get_storage_location` 等；`dr.persist.hasHydrated() ? n() : dr.persist.onFinishHydration(n)` | 启动时先恢复持久化状态，同时向后端拉取权威数据，二者都完成后才进入正常界面 |
| 全部 assets | 未发现 `document.cookie` 字面量（`grep -o "document\.cookie" *.js` 无结果） | 原版桌面端依赖 Electron 持久 session 与后端存储；重建项目在浏览器/随机端口下需要显式 cookie + localStorage 兜底 |

结论：原版登录态能跨重启保持，靠的是「后端持久化账户 + 客户端持久化 store + 启动时先 hydrate 再拉取」。
重建项目此前只做了第一步（后端 SQLite），前端与 Electron 层缺失持久化。

## 2. 根因诊断

1. **Electron 主进程数据库路径不可靠**：`desktop/main.cjs` 原先把 `DB_PATH` 默认指向
   `resolve(repoRoot, 'backend', 'data', 'app.db')`。开发态在仓库内可写，但打包后 `repoRoot` 位于
   `resources/app.asar` 内（只读/随升级替换），SQLite 写入失败或落在非持久位置，账户与 token 重启即丢失。
2. **Electron 没有使用持久 session partition，且前端存储按随机端口隔离**：静态前端由
   `startStaticServer` 监听端口 `0`，每次启动得到不同的 `http://127.0.0.1:<port>`。`localStorage` 的源
   包含端口，因此重启后必然丢失；`BrowserWindow` 未显式指定 `partition`，也没有写入任何 cookie。
3. **`accountStore` 纯内存、启动恢复只依赖一次 WS 往返**：`accountsLoaded` 初始为 `false`，
   页面加载后靠 `requestAccountsList()` 拉取；若请求失败/超时，`RequireAuth` 的兜底
   `catch(() => setAuthLoaded())` 会把 `accountsLoaded` 置为 `true` 且账户为空，而
   `deriveAuthFlags` 得到 `authRequired: true`，随后渲染 `<Navigate to="/sign-in">`。
   同时 `/sign-in` 的 `SignInGate` 在 `accountsLoaded === false` 时直接渲染 `SignInPage`，
   已登录用户访问 `/sign-in` 或刷新时会先闪一下登录页再跳回首页。
4. **退出登录只清内存与后端**：`handleLogout` 清 SQLite 账户并广播事件，前端 `reset()` 只清内存；
   没有清除任何客户端持久化的登录提示。若只加客户端持久化而不清理，退出后刷新会被旧 cookie 误判。
5. **后端没有记录“最近登录账户”**：`getActiveStoredAccount` 只按 `isDefault` 取，重建后若默认标记
   缺失只能落到 `accounts[0]`，无法按最后登录账户恢复。

## 3. 持久化方案

### 3.1 后端（`backend/src/github/auth.ts`、`backend/src/commands/accounts.ts`）

- 账户与 token 继续保存在 SQLite `records.accounts`（WAL，启动时 `list_accounts` 直接读取并恢复）。
- 新增 kv `auth.last_account_id`：
  - `upsertAccountFromIdentity` / `setDefaultStoredAccount` 成功后写入最后账户 id；
  - `getActiveStoredAccount` 的选择顺序：`isDefault` → 最后账户 id → 第一条；
  - `removeStoredAccount` 删除后重选最后账户；`clearStoredAccounts`（`logout_github`）同时删除该 kv。
- `logout_github` 仍调用 `clearStoredAccounts(db)` 清空全部后端账户并广播 `github_logout_success` /
  空 `accounts_changed`，保证前端退出后后端也没有可恢复的登录态。

### 3.2 Electron 主进程（`desktop/main.cjs`）

- `BrowserWindow.webPreferences.partition = 'persist:copilot'`：使用独立的持久 session partition，
  由 Electron 写入 `userData/Partitions/copilot`，cookie 跨重启保留。
- `resolveDbPath()`：未显式设置 `DB_PATH` 时固定到 `app.getPath('userData')/data/app.db`，不再指向
  仓库/安装资源目录或随机临时目录；`spawnBackend()` 把它作为 `DB_PATH` 传给后端。

### 3.3 前端持久化模块（`frontend/src/lib/authPersistence.ts`）

- 写入位置：cookie `copilot_last_account` + `localStorage['copilot.auth.lastAccount']`，值保存
  `{ accountId, login, kind, savedAt, expiresAt }`，TTL 30 天（`AUTH_PERSISTENCE_TTL_MS`）。
- Cookie 使用 `Path=/; SameSite=Lax; Max-Age=...`，不依赖端口，因此可在 Electron 每次随机端口重启后
  继续命中；localStorage 用于同源正常场景的首选读取。
- 读取顺序：localStorage（过期自动移除）→ cookie（过期自动清除）→ `null`；遇到损坏 JSON 静默清理。
- API：`readPersistedAuth(now?)`、`writePersistedAuth(account, now?)`、`clearPersistedAuth()`、
  `hasPersistedAuthSession(now?)`；在 `window`/`document`/`localStorage` 不可用时安全降级为 no-op。

### 3.4 前端状态层与路由（`accountStore.ts`、`RequireAuth.tsx`、`SignInPage.tsx`）

- `accountStore` 模块初始化时调用 `readPersistedAuth()`，把 `persistedAccountId` 放入初始状态；
  - `setAccounts` 收到后端账户列表后：有默认/匹配账户则写入持久化并记录 `persistedAccountId`；
    账户列表为空时清除持久化（后端权威判定为未登录）；
  - `githubUserFromAccounts(accounts, persistedAccountId)` 在缺少 `isDefault` 时优先匹配最后账户；
  - `reset()`（登出、`github_logout_success`、`signOutAll`）调用 `clearPersistedAuth()`，同时清 cookie
    与 localStorage。
- `RequireAuth`：保持 `!accountsLoaded` 时显示 `Loading…`，避免未加载就跳 `/sign-in`。
- `SignInGate`：`accountsLoaded` 且已登录 → 跳回来源页或首页；若尚未加载但存在持久化会话，渲染
  `Loading…` 而不是先渲染 `SignInPage`，消除已登录用户刷新 `/sign-in` 时的登录页闪回。
- `SignInPage.finishSignIn()`：点击 `Continue as @login` 时再次把当前默认账户写入持久化，确保
  OAuth/设备码/已有账户继续入口都落实持久化。

## 4. 验收

自动化：

```bash
npx tsc --noEmit -p frontend/tsconfig.json
npx tsc --noEmit -p backend/tsconfig.json
npx vitest run tests/auth-gate.test.ts tests/login-gate-flow.test.ts tests/account-store-auth.test.ts
```

- 前端/后端 TypeScript 均通过。
- 上述 3 个测试文件 38 个测试全部通过（含 `desktop-shell.test.ts` 额外 13 个也通过）。
- `authPersistence` 手工脚本验证：写入后可读、清空 localStorage 后仍能通过 cookie 恢复（模拟随机端口
  重启）、`clearPersistedAuth` 后读取为 `null`。

手动验收（Electron / 浏览器）：

1. 启动 Electron（`npm run desktop`）并用 GitHub 登录；确认 `userData/data/app.db` 存在且包含账户，
   `userData/Partitions/copilot` 下存在 cookie/session 数据。
2. 完全退出 Electron 后重新启动：应用直接进入已登录界面，不出现 `/sign-in`；顶栏/侧栏显示上次账户。
3. 浏览器（`npm run dev`）登录后在已登录页面刷新：保持登录；直接刷新 `/sign-in` 时先显示
   `Loading…` 然后回到首页，不闪登录表单。
4. 退出登录：`userData` 中账户记录被清空，`copilot_last_account` cookie 与
   `localStorage['copilot.auth.lastAccount']` 均被清除；重启后停在登录页。
5. 清除 cookie 与 localStorage 后重启：后端仍保留账户时由 `list_accounts` 恢复登录；后端账户也已清空时
   才要求重新登录。
