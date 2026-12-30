# R72 调研：每次启动默认只启动桌面端（Electron）

任务 R7-08：用户要求“每次启动都默认启动桌面端，不要启动网页版了”。本调研核对仓库现有的
`npm start` / `npm run desktop` / `npm run dev` 行为，补齐桌面构建新鲜度检查与显式网页脚本，并记录
`desktop/main.cjs` 是否存在回退打开浏览器的问题（只读审查，不修改该文件）。

## 1. 现状核对（改动前）

| 入口 | 改动前实际行为 | 结论 |
|---|---|---|
| `npm start` | `node scripts/desktop.mjs`：检查 Electron → 若 `frontend/dist/index.html` 缺失则 `npm run build` → `electron .`。`desktop/main.cjs` 自动启动/复用后端（`ensureBackend`），生产模式用内置静态 HTTP 服务器（`127.0.0.1` 随机端口）加载 `frontend/dist`，再用 Electron `BrowserWindow` 打开 | 默认桌面端；但仅在 `dist/index.html` **缺失**时才构建，源码更新后仍用旧 dist |
| `npm run desktop` | 同 `npm start` | 默认桌面端；同上旧 dist 问题 |
| `npm run desktop:dev` | `node scripts/desktop.mjs --dev` → 委托 `scripts/dev.mjs` → `scripts/dev-desktop.mjs` → 后端 7801 + Vite 5173 + `node scripts/desktop.mjs`（`FRONTEND_URL=http://localhost:5173`）→ Electron 加载 Vite 地址 | 默认桌面开发模式；每次都会启动新的后端/Vite，端口已占用时会失败 |
| `npm run dev` | `node scripts/dev.mjs`，无模式参数时默认桌面模式，同上 | 默认桌面端；未自动打开浏览器 |
| `npm run dev -- --web` | 后端 7801 + Vite 5173，不启动 Electron | 显式网页开发模式 |
| `npm run start:backend` | 仅后端 | 显式服务模式 |
| `dev:web` / `start:web` | 不存在 | 缺失显式网页脚本 |

`scripts/dev.mjs` 原先已把桌面作为默认模式，Vite 配置（`frontend/vite.config.ts`）未设置 `server.open`，
因此网页开发模式也不会自动拉起系统浏览器；不过没有 `dev:web` / `start:web` 直接入口。

### `desktop/main.cjs` 审查（只读，未修改）

- 生产路径：`FRONTEND_URL` 为空时，先确认 `frontend/dist/index.html` 存在，缺失时只创建窗口并用
  `data:text/html` 页面提示运行 `npm run build`，**没有** `shell.openExternal('http://localhost...')`
  或回退到系统浏览器的分支。
- 开发路径：`FRONTEND_URL` 存在时 `win.loadURL(frontendUrl)`，仍加载在 Electron 窗口内，不打开外部浏览器。
- `setWindowOpenHandler` / `will-navigate` 仅在页面请求外部 `http(s)` 链接（新窗口或跨源导航）时调用
  `shell.openExternal(url)`；`copilot:open-external` IPC 也只用于前端显式请求打开外链
  （如 GitHub 登录/文档链接）。这些属于桌面应用正常的外链行为，不是“启动时回退网页版”。
- 结论：`desktop/main.cjs` 无回退打开浏览器问题，无需转交修复。

## 2. 本次改动

### 2.1 默认入口保持不变并收紧桌面构建新鲜度

- `package.json`：`dev`、`start`、`desktop`、`desktop:dev` 均指向桌面启动链路；`start` 仍为
  `node scripts/desktop.mjs`。
- `scripts/desktop.mjs`：
  - `frontend/dist/index.html` 缺失，或 `frontend/src`、`frontend/public`、`shared/src`、
    `frontend/index.html`、`frontend/vite.config.ts`、`frontend/package.json`、`shared/package.json`、
    根 `package.json` 中任一文件修改时间晚于 `dist/index.html` 时，先执行 `npm run build` 再启动 Electron。
  - `--no-build` 可跳过硬性检查；`FRONTEND_URL` 存在（开发模式）时不构建，由 Vite 提供页面。
  - 生产模式仍由 `desktop/main.cjs` 的内置静态服务器加载 `frontend/dist`，不会打开系统浏览器。
  - 新增 `--web`：显式委托 `scripts/dev.mjs --web --preview`（网页模式不需要 Electron），与原有
    `dev.mjs --web` 兼容。
- `scripts/desktop-build.mjs`：新增 `--if-stale`，仅供需要相对路径 `dist` 的桌面构建/验证场景按源码
  mtime 判断是否跳过构建；默认行为不变。

### 2.2 显式网页脚本

- `dev:web`：`node scripts/dev.mjs --web` — 后端 7801 + Vite 5173，不启动 Electron，不自动打开浏览器。
- `start:web`：`node scripts/dev.mjs --web --preview` — 后端 7801 + 构建后的前端（`vite preview` 4173）。
  `scripts/dev.mjs` 新增 `--preview`：若 `frontend/dist` 缺失或过期则先 `npm run build`，再启动
  `npm run preview -w frontend -- --port 4173 --strictPort` 与 `start:backend`；不启动 Electron。
- `dev:desktop`：`node scripts/dev.mjs --desktop` — 显式声明桌面开发模式（与默认相同）。
- 原有 `npm run dev -- --web`、`--frontend-only`、`--backend-only` 保持兼容，均走网页模式。

### 2.3 桌面开发启动器

- `scripts/dev-desktop.mjs`：启动前先探测端口，若后端 7801 或 Vite 5173 已在监听则复用，避免重复启动
  导致端口冲突；随后仍按原流程等待就绪并启动 Electron 加载 `FRONTEND_URL=http://localhost:5173`。
  不打开系统浏览器。

## 3. 启动矩阵（改动后）

| 命令 | 模式 | 进程 | 是否打开系统浏览器 |
|---|---|---|---|
| `npm start` / `npm run desktop` | 桌面（生产） | 按需构建 `frontend/dist` → Electron（主进程自动启动/复用后端，内置静态服务器加载 dist） | 否 |
| `npm run dev` / `npm run dev -- --desktop` / `npm run dev:desktop` | 桌面（开发） | 后端 7801 + Vite 5173 + Electron 窗口（加载 Vite 地址） | 否 |
| `npm run desktop:dev` / `node scripts/desktop.mjs --dev` | 桌面（开发） | 委托 `scripts/dev.mjs` | 否 |
| `npm run dev:web` / `npm run dev -- --web` / `node scripts/dev.mjs --web` | 网页（开发，显式） | 后端 7801 + Vite 5173 | 否（手动打开 http://localhost:5173） |
| `npm run start:web` / `node scripts/desktop.mjs --web` | 网页（预览，显式） | 按需构建 `frontend/dist` → 后端 7801 + `vite preview` 4173 | 否（手动打开 http://localhost:4173） |
| `npm run dev -- --frontend-only` / `--backend-only` | 网页（显式） | 仅 Vite / 仅后端 | 否 |
| `npm run dev:frontend` | 仅 Vite | Vite 5173 | 否 |
| `npm run dev:backend` / `npm run start:backend` | 仅后端 | 后端 7801 | 否 |
| `node scripts/desktop.mjs --no-build` | 桌面 | Electron（跳过构建新鲜度检查；dist 缺失则报错退出） | 否 |
| `node scripts/desktop-build.mjs [--if-stale]` | 桌面构建验证 | Vite 桌面目标（`BUILD_TARGET=desktop`, `base: './'`）+ dist 检查 | 否 |

## 4. 验证

```bash
node --check scripts/dev.mjs scripts/dev-desktop.mjs scripts/desktop.mjs scripts/desktop-build.mjs
node scripts/dev.mjs --help
node scripts/desktop.mjs --help
node scripts/dev-desktop.mjs --help
npm run build
npx vitest run tests/desktop-shell.test.ts
```

验证结果：

- `node --check` 四个脚本全部通过。
- `node scripts/dev.mjs --help` 输出桌面默认说明与 `--web` / `--preview` 选项，退出码 0。
- `node scripts/desktop.mjs --help` 输出 `--dev` / `--web` / `--no-build` 选项，退出码 0。
- `node scripts/dev-desktop.mjs --help` 输出桌面开发启动器说明，退出码 0。
- `npm run build` 成功生成 `frontend/dist`（Vite 6.4.6，535 modules）。
- `npx vitest run tests/desktop-shell.test.ts`：13 tests passed。
- `npm run preview -w frontend -- --help` 确认 `vite preview` 参数转发有效。

未在本环境实际拉起 Electron 窗口：`node_modules/electron` 未下载二进制（无 `path.txt`/`dist`），
脚本静态检查与前端构建已验证；`npm start` 在该环境会按设计提示安装 Electron。
