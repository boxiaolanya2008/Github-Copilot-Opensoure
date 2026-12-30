# 57 — 桌面端构建配置（调研）

## 来源切片

| 文件 | 用途 |
|---|---|
| `frontend/vite.config.ts` | 现有 Vite 配置：`base` 默认 `/`、`@`/`@shared` 别名、开发代理 `/ws` → `127.0.0.1:${BACKEND_PORT \|\| 7801}` |
| `frontend/index.html` | 根文档：`/favicon.png`、`/first-paint-theme.js`、`/first-paint-theme.css`、`/src/main.tsx`；`#startup-loader` 启动占位 |
| `frontend/public/README.md` | public 目录按原版路径逐字复制（`app-icons/`、`canvas-icons/`、`assets/` 等），组件以根绝对路径引用（如 `/app-icons/cursor.png`） |
| `scripts/dev.mjs` | 并行启动 backend（7801）与 frontend（5173），`--frontend-only` / `--backend-only` |
| 原版 `github-exe-extracted/index.html` | 生产构建产物：`href="/favicon.png"`、`src="/first-paint-theme.js"`、`/assets/index-*.js` 等全部是根绝对路径（原版由 Tauri/自定义协议或 http 根提供，不直接走 `file://`） |
| 原版 `github-exe-extracted/first-paint-theme.js` | 不依赖任何资源路径；只读 `localStorage["copilot.first-paint-theme.v2"]` 并设置 `data-theme-tone` / `--first-paint-background`。重建版 `frontend/public/first-paint-theme.js` 与之语义一致 |
| 原版 `assets/App-qt0aIhk0.css` 等 | 原版 CSS 内含 `url(/assets/...woff2)`、`url(/canvas-icons/word.svg)` 等根绝对地址，重建版 `frontend/src/styles/original/` 忠实保留 |

## 构建模式与开关

`frontend/vite.config.ts` 依据环境变量切换 `base`：

| 变量 | 值 | 效果 |
|---|---|---|
| `BUILD_TARGET` | `desktop` | `base = './'`（相对路径，可用 `DESKTOP_BASE` 覆盖） |
| `ELECTRON` | `true` / `1` | 同上，等价开关 |
| `DESKTOP_BASE` | `./` 或 `/` | 仅桌面构建生效，覆盖桌面 `base`；默认 `./`。桌面壳用 http 静态服务器 + SPA fallback 时传 `/`（见集成约定） |
| `DESKTOP_OUT_DIR` | 目录路径 | 仅桌面构建生效，覆盖 `build.outDir`（默认 `dist`，相对 `frontend/`） |
| 未设置 | — | 与原行为一致：`base = '/'`，`outDir = 'dist'`，`assetsDir = 'assets'`，web/开发模式不受影响 |

`build.assetsDir` 固定为 `assets`，`emptyOutDir: true`。开发服务器（`vite` / `scripts/dev.mjs`）不读取这些构建开关，代理配置保持不变。

桌面构建后 Vite 会把 `index.html` 中所有根绝对引用改写为相对路径（实测输出 `./favicon.png`、`./first-paint-theme.js`、`./first-paint-theme.css`、`./assets/index-*.js`、`./assets/index-*.css`），JS chunk 之间的动态 import 也按相对路径生成，因此入口与代码分割在 `file://` 下可加载。

## 构建脚本：`scripts/desktop-build.mjs`

```
node scripts/desktop-build.mjs [--skip-build] [--out <dir>] [--base "./"|"/"] [--rewrite-css] [--strict]
```

1. 以 `BUILD_TARGET=desktop ELECTRON=true`（以及 `DESKTOP_OUT_DIR=<out>`、`DESKTOP_BASE=<base>`）执行 `npm run build -w frontend`。
2. 校验 `dist/index.html`：
   - `base = './'`（默认）时 `src` / `href` 不得以 `/` 开头（否则 `file://` 下指向盘符根）；`//`、`scheme:`、`#` 跳过；
   - `base = '/'` 时允许根绝对引用，但对应文件必须在 `dist` 中存在；
   - 每个本地相对引用必须在 `dist` 中实际存在。任一项失败 → 退出码 1（fatal）。
3. 扫描 `dist/**/*.css` 中的 `url(/...)`：
   - 统计根绝对引用数量；目标文件不存在于 `dist` 时逐个告警（公共资源缺失）；
   - `--rewrite-css` 时把能解析到 `dist` 中实际文件的 `url(/x)` 改写为相对当前 CSS 的路径（`dist/assets/*.css` → `../x`），只改 dist 产物，不改 `frontend/src/styles/original` 源文件。
4. 扫描 `dist/**/*.js` 中形如 `"/assets/`、`"/icons/`、`"/model-icons/` 等公共资源根绝对字符串（重建版 `frontend/src/assets/publicAssets.ts` 与若干组件仍然如此拼路径），汇总文件数与出现次数并告警。
5. 检查 public 目录是否已复制进 dist（`app-icons`、`canvas-icons`、`connector-icons`、`featured-assets`、`icons`、`images`、`mcp-icons`、`model-icons`、`universe-connectors`、`assets`）。
6. 默认退出码：0（仅告警）；`--strict` 时存在任何告警即退出 1；参数错误退出 2。`--skip-build` 只做校验。

实测（本轮）：`dist/index.html` 5 个本地引用全部为 `./` 相对路径且存在；CSS 24 个文件共 81 处 `url(/...)`（KaTeX/Monaspace 字体、`canvas-icons`、`corner-down-left` 等，全部可在 `dist` 中解析）；JS 1 个文件 19 处根绝对公共资源字符串。`--rewrite-css --skip-build --strict` 可把 81 处 CSS 引用改写为 `../...` 相对路径，但 JS 字符串告警仍在，因此桌面壳需要自定义协议（见下）。

## file:// 资源注意点

| 资源 | 现状 | `file://` 下行为 | 处理 |
|---|---|---|---|
| 入口 HTML 引用、chunk、CSS | Vite `base: './'` 自动相对化 | 正常 | 无需额外处理 |
| CSS `url(/assets/...)`、`url(/canvas-icons/...)` | 源文件忠实原版保留根绝对路径 | 解析到盘符根，失效 | `--rewrite-css` 改写 dist；或走 `app://` 协议 |
| 运行时字符串（`publicAssets.ts`、`OfficeCanvasHost`、`HolographicMona`、`YearInReview*`、`OnboardingWaveCanvas` 的 `.glb` 等） | 代码里写死 `/...` | 解析到盘符根，失效 | R5-14 用主进程 http 静态服务器 + `--base=/` 即可（推荐）；或 Electron 注册自定义协议 `app://` 把 `/` 映射到 dist 根（`FRONTEND_URL=app://app/index.html`）；或在壳层注入 base 前缀 |
| `BrowserRouter`（`frontend/src/main.tsx`） | 使用 History API | `file://` 下刷新/深链失败 | 桌面壳用自定义协议 + SPA fallback（所有路径回退 `index.html`）即可保留 BrowserRouter；若必须 `file://`，需在壳层使用 hash 路由或将 `window.location` 重写为 `#/...`，由 R5-14 的桌面壳决定，本轮不改路由源码 |
| 原版 `first-paint-theme.js/.css` | public 静态文件，无外部依赖 | 正常（相对引用） | — |

## 与桌面壳（`scripts/desktop.mjs` / `desktop/main.cjs`，R5-14）的集成约定

R5-14 的实际实现（`desktop/main.cjs`、分支 `feat/r5-14-desktop-electron`）在 `FRONTEND_URL` 未设置时，由主进程 `startStaticServer()` 在 `127.0.0.1:<随机端口>` 上托管 `frontend/dist`：静态文件直出，无扩展名路径回退 `index.html`（SPA fallback），`index.html` 响应 `no-cache`。前端不走 `file://`。据此约定：

- 产物目录：`desktop/main.cjs` 读取 `COPILOT_DESKTOP_DIST_DIR`，默认 `frontend/dist`——与 `node scripts/desktop-build.mjs` 默认输出一致。`scripts/desktop.mjs` 在 `frontend/dist/index.html` 缺失时自动执行 `npm run build`（web 构建，base `/`），`--no-build` 可跳过。若用 `--out <dir>` 输出到其它目录，需要同步设置 `COPILOT_DESKTOP_DIST_DIR`。
- `base` 选择：
  - 推荐直接 `node scripts/desktop-build.mjs --base=/`（等价 `DESKTOP_BASE=/`）：静态服务器在 http 根路径提供 dist，深链刷新（`/chats/<id>` → 回退 `index.html`）时 `/assets/*` 仍可解析，根绝对公共资源 `/icons/...`、CSS `url(/...)` 与 BrowserRouter 全部正常；
  - 默认 `./`（桌面构建开关未指定 `--base` 时）在静态服务器的根入口（`/`）下可用，但若在深链路径刷新，相对 `./assets/*` 会解析到 `/chats/assets/*` 而 404，仅适合作为 file:// / `app://` 加载的默认产物；
  - 纯 `file://` 加载（`FRONTEND_URL=file://.../index.html`）：必须配合默认 `./` + `--rewrite-css`，运行时公共资源字符串与 History 路由仍受限，不推荐。
- `FRONTEND_URL`：开发模式为 `http://localhost:5173`（`scripts/desktop.mjs --dev` 启动 `scripts/dev.mjs` 后传入）；生产模式可留空使用内置静态服务器，也可显式指定（如 `app://app/index.html` 自定义协议）。`COPILOT_DESKTOP_FRONTEND_URL` 为等价备用变量。
- 端口约定：开发模式下前端 5173 经 Vite 代理 `/ws` 到后端 7801；生产模式下主进程 spawn 后端并等待端口就绪，静态服务器附加 `?ws_port=&ws_token=` 告知前端连接目标（`BACKEND_PORT`/`PORT` 默认 7801，`WS_TOKEN` 默认 `dev-token`）。
- 构建前置：如需桌面产物校验，在打包前执行 `node scripts/desktop-build.mjs --base=/`（或默认 `./`）；校验失败（退出码非 0）时不应继续打包。`scripts/desktop.mjs` 默认的 `npm run build` 只做 web 构建，不运行本校验。

## 验证命令

```
npm run build                               # web 构建保持默认（base '/'），通过
node scripts/desktop-build.mjs              # 桌面构建（base ./）+ 路径校验，退出 0，报告 2 条告警
node scripts/desktop-build.mjs --base=/     # 桌面构建（base /，配合 R5-14 静态服务器深链刷新），退出 0
node scripts/desktop-build.mjs --skip-build # 仅校验现有 dist
node scripts/desktop-build.mjs --help       # 用法说明
```

类型检查：`frontend/tsconfig.json` 的 `include` 只有 `src` 与 `../shared/src`，`vite.config.ts` 不在 `tsc --noEmit` 覆盖范围内（构建期由 Vite 的 esbuild 处理和类型加载验证）；它只使用 `node:path` 与 `process.env`，未新增依赖。`scripts/desktop-build.mjs` 为纯 ESM，只依赖 Node 内置模块。
