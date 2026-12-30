# R57 调研：桌面运行时与开发启动矩阵（Electron shell / dev launcher）

范围：把仓库的开发/启动入口从“默认网页版”收敛为“默认桌面模式”，网页版保留为显式选项。
相关脚本：`scripts/dev.mjs`（入口分发）、`scripts/dev-desktop.mjs`（桌面开发启动器）、
`scripts/desktop.mjs`（Electron 壳主入口，由桌面壳任务提供，约定接口 `node scripts/desktop.mjs [--dev]`）。
前端/后端的端口约定沿用现有实现：后端默认 `PORT=7801`，Vite 默认 `5173` 并把 `/ws` 代理到 `backendPort`。

## 1. 原版依据

原版为 Tauri 桌面应用（见 `docs/research/36-native-layer.md`：`isTauri()`、`getCurrentWindow()`、原生标题栏、
缩放、剪贴板、外部链接、更新流程等），不存在“浏览器网页版”作为交付形态；重建项目为便于本地调试与视觉对照
保留了 Vite 网页模式（`frontend/vite.config.ts` 对 `file:` 协议与 5173 端口有特判，浏览器预览走 WS 直连）。
因此默认入口必须进入桌面模式，`--web` 仅作开发/调试用的显式旁路。

## 2. 启动矩阵

| 命令 | 模式 | 进程 | 说明 |
|---|---|---|---|
| `npm run dev` | 桌面（默认） | 后端 7801 + Vite 5173 + Electron | `scripts/dev.mjs` 无模式参数时调用 `scripts/dev-desktop.mjs` |
| `npm run dev -- --desktop` | 桌面 | 同上 | 显式声明默认行为 |
| `npm run dev -- --web` | 网页 | 后端 7801 + Vite 5173 | 纯浏览器调试，不启动 Electron |
| `npm run dev -- --frontend-only` | 网页 | 仅 Vite 5173 | 兼容旧参数：出现 `--frontend-only` 自动走网页模式（隐含 `--web`） |
| `npm run dev -- --backend-only` | 网页 | 仅后端 7801 | 兼容旧参数（隐含 `--web`） |
| `node scripts/dev.mjs --help` | — | 无 | 打印模式说明后退出 0 |
| `node scripts/dev-desktop.mjs` | 桌面 | 后端 7801 + Vite 5173 + Electron | 桌面开发启动器直跑 |
| `node scripts/dev-desktop.mjs --frontend-only` | 桌面 | Vite 5173 + Electron | 不启动后端（后端需已在 7801 运行） |
| `node scripts/dev-desktop.mjs --no-wait` | 桌面 | 三者同时启动 | 跳过就绪等待，立即拉起 Electron |
| `node scripts/dev-desktop.mjs --help` | — | 无 | 打印桌面启动器帮助 |
| `node scripts/desktop.mjs [--dev]` | 桌面壳 | Electron | 由壳任务实现；`--dev` 读取 `FRONTEND_URL` 加载开发服务器 |
| `npm run dev:backend` / `npm run dev:frontend` | 单服务 | 后端 / Vite | 保持不变，供单独调试或测试编排复用 |
| `npm run start` | 生产后端 | 后端 | 保持不变 |
| `npm run build` + 桌面壳 | 生产桌面 | Electron 加载 `frontend/dist` | 壳任务负责；开发启动器不参与打包 |

## 3. 桌面开发启动器（`scripts/dev-desktop.mjs`）流程

1. **解析参数**：`--frontend-only`（跳过后端）、`--no-wait`（跳过就绪探测）、`--help`/`-h`。
2. **启动子进程**（`cwd` 为仓库根，`npm run dev:backend` / `npm run dev:frontend`，输出加 `[backend] ` / `[frontend] ` 前缀转发）：
   - 后端进程监听 `127.0.0.1:7801`（可由环境变量 `PORT` 覆盖，与 `frontend/vite.config.ts` 的 `BACKEND_PORT` 对应）；
   - Vite 进程监听 `5173`（可由 `FRONTEND_PORT` 覆盖）。
3. **就绪探测**（最长 60s，300ms 间隔）：
   - 后端：TCP 连接 `127.0.0.1:<PORT>` 或 `localhost:<PORT>`；
   - 前端：HTTP GET `http://localhost:<FRONTEND_PORT>`，状态码存在且 < 500 视为就绪。
   超时后打印警告并保持两个服务运行（不启动 Electron），方便排查。
4. **启动 Electron**：
   - 优先 `node scripts/desktop.mjs`（不带 `--dev`；服务由本启动器托管，`--dev` 会再调 `scripts/dev.mjs` 造成递归），
     环境变量 `FRONTEND_URL=http://localhost:5173`；壳主进程 `desktop/main.cjs` 已实现：设置了 `FRONTEND_URL` 时跳过
     构建与静态服务器直接加载该地址，并复用已在 7801 监听的后端；
   - 若 `scripts/desktop.mjs` 不存在但已安装 `electron` 依赖（`node_modules/electron/path.txt` 或
     `node_modules/electron/dist/electron(.exe)`）且根 `package.json` 有 `main` 入口，则直接启动
     `<electron 二进制> <package.main>`；
   - 两者都没有：打印明确提示（期望 `scripts/desktop.mjs` 或 electron 依赖 + main 入口），
     **前端/后端继续运行**，用户 Ctrl+C 退出。
5. **退出清理**：任一子进程异常退出触发整体关闭；`SIGINT`/`SIGTERM` 时：
   - Windows 用 `taskkill /pid <pid> /T /F` 杀掉 npm→tsx/vite 整个进程树；
   - 非 Windows 对子进程组发 `SIGTERM`（`detached: true` + `process.kill(-pid)`）。
   Electron 正常关闭（退出码 0）则连带关闭前后端并以 0 退出；Electron 崩溃码原样透传。

## 4. 入口分发（`scripts/dev.mjs`）

- `--help`/`-h`：打印模式矩阵（桌面默认、`--web`、`--frontend-only`、`--backend-only`），退出 0。
- 模式判定：`--web` 或任一旧参数（`--frontend-only`/`--backend-only`）→ 网页模式；否则桌面模式。
- 桌面模式：`spawn(node, scripts/dev-desktop.mjs, { stdio: 'inherit' })`，转发 `SIGINT`/`SIGTERM`，透传退出码。
- 网页模式：保持原有逻辑（`npm run dev:backend` + `npm run dev:frontend`，管道转发输出，SIGTERM 关闭）。
- 改动保持向后兼容：旧脚本/文档里的 `--frontend-only`、`--backend-only` 行为不变，只是不再是无参数默认路径。

## 5. 环境变量

| 变量 | 默认 | 使用方 | 说明 |
|---|---|---|---|
| `PORT` | `7801` | backend、dev-desktop | 后端监听端口 |
| `BACKEND_PORT` | `7801` | `frontend/vite.config.ts` | Vite `/ws` 代理目标端口，需与 `PORT` 一致 |
| `FRONTEND_PORT` | `5173` | dev-desktop | Vite 端口探测与 `FRONTEND_URL` 组装 |
| `FRONTEND_URL` | `http://localhost:5173` | `scripts/desktop.mjs` | 桌面壳 `--dev` 加载地址，由 dev-desktop 注入 |
| `ELECTRON_DISABLE_SECURITY_WARNINGS` | `1` | Electron 进程 | 默认关闭开发期安全警告噪音（可覆盖） |

## 6. 与桌面壳任务的衔接

- 壳任务负责 `scripts/desktop.mjs` 与 Electron 依赖/打包配置；本任务只约定接口 `node scripts/desktop.mjs [--dev]`
  并注入 `FRONTEND_URL`，不修改 `package.json`。
- 合并 R5-16 后 `scripts/dev.mjs` 默认即桌面模式：`scripts/desktop.mjs --dev` 如仍自行 `spawn scripts/dev.mjs`
  并在就绪后再开一次 Electron，会出现“递归启动 + 双窗口”。正确语义：
  - `dev-desktop.mjs` 托管后端/Vite，调用 `node scripts/desktop.mjs`（不带 `--dev`）+ `FRONTEND_URL`，壳只负责开窗口；
  - 独立执行 `node scripts/desktop.mjs --dev` 时，只应把 `scripts/dev.mjs` 当作入口并透传其退出码（窗口由
    `dev.mjs → dev-desktop.mjs → desktop.mjs(FRONTEND_URL)` 打开），不得再另行拉起 Electron。
- 壳任务若在 `package.json` 增加 `dev:desktop` 脚本，其目标应为 `node scripts/dev-desktop.mjs`（或 `node scripts/dev.mjs --desktop`）；
  `dev` 保持 `node scripts/dev.mjs` 即默认桌面模式。
- WebSocket 通道：Electron 加载 `http://localhost:5173` 时，`/ws` 由 Vite 代理至 7801；若壳直接加载 `dist` 或 `file:`，
  由前端 `protocol/client.ts` 的现有分支处理直连 `ws://127.0.0.1:7801`。
