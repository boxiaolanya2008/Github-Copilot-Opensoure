# S72 子系统：默认桌面启动（desktop-default，R7-08）

> 目标：每次启动默认只启动桌面端（Electron），网页模式仅在显式参数或脚本时启用。
> 相关文档：[docs/research/72-desktop-default.md](../research/72-desktop-default.md)、
> [docs/subsystems/57-desktop-shell.md](57-desktop-shell.md)、
> [docs/research/57-desktop-runtime.md](../research/57-desktop-runtime.md)。

## 1. 文件

| 文件 | 职责 |
|---|---|
| `package.json` | 启动脚本入口：`dev`/`start`/`desktop`/`desktop:dev` 默认桌面；新增 `dev:desktop`、`dev:web`、`start:web` |
| `scripts/dev.mjs` | 开发入口分发：默认桌面；`--web`/`--preview`/`--frontend-only`/`--backend-only` 为显式网页模式；`--preview` 负责构建检查并启动 `vite preview` + 后端 |
| `scripts/dev-desktop.mjs` | 桌面开发启动器：复用或启动后端 7801 + Vite 5173，就绪后启动 Electron 加载 `FRONTEND_URL`；不打开浏览器 |
| `scripts/desktop.mjs` | Electron 桌面启动入口：检查/按需构建 `frontend/dist`（源码 mtime 新鲜度），启动 Electron；`--dev` 委托开发模式，`--web` 显式网页预览 |
| `scripts/desktop-build.mjs` | 桌面前端构建与 dist 校验（`BUILD_TARGET=desktop`、`base: './'`、CSS/JS 绝对路径检查）；新增 `--if-stale` |
| `desktop/main.cjs` | Electron 主进程（归 `w7-login-persist`，本任务只读审查）：自动启动后端、内置静态服务器加载 `frontend/dist`，无回退浏览器逻辑 |

## 2. 行为契约

- `npm start` / `npm run desktop`：桌面生产模式。Electron 启动前若 `frontend/dist/index.html` 不存在或
  任一前端/共享源码文件比它新，则执行 `npm run build`；随后 `electron .`，由主进程 `ensureBackend()`
  启动/复用后端并用内置静态服务器加载 dist。不调用系统浏览器。
- `npm run dev`：桌面开发模式，`scripts/dev.mjs` → `scripts/dev-desktop.mjs` → 后端 + Vite + Electron。
  Vite 不开启 `server.open`，不自动打开浏览器。
- 网页模式仅在以下显式入口启用：`npm run dev:web`、`npm run start:web`、`npm run dev -- --web`、
  `node scripts/dev.mjs --web`、`node scripts/desktop.mjs --web`、`--frontend-only`/`--backend-only`。
- `start:web` 使用 `vite preview`（默认 4173，可由 `FRONTEND_PORT` 覆盖）托管构建后的前端，后端使用
  `start:backend`（非 watch），不启动 Electron。
- `desktop/main.cjs` 仅对页面主动请求的外部 http(s) 链接调用 `shell.openExternal`，不存在启动失败时回退
  打开系统浏览器的路径。

## 3. 验证

```bash
node --check scripts/dev.mjs scripts/dev-desktop.mjs scripts/desktop.mjs scripts/desktop-build.mjs
npx vitest run tests/desktop-shell.test.ts
node scripts/dev.mjs --help
node scripts/desktop.mjs --help
npm run build
```

已执行结果：四个脚本语法检查通过；`tests/desktop-shell.test.ts` 13 tests passed；`--help` 输出符合启动矩阵；
`npm run build` 成功。本机 `node_modules/electron` 无二进制，未实际拉起桌面窗口。
