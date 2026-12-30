# PLAN — 桌面端应用宣传片制作（Promo Video，2026-12-30）

> 上一版计划归档于 [PLAN-v3-archive.md](PLAN-v3-archive.md)；对应规格归档于 [SPEC-v3-archive.md](SPEC-v3-archive.md)。

## 目标

为用户重建的桌面端应用（Electron + 本地 Node 后端 + React 前端）制作一支可直接发布的宣传短片：

1. 通过 `npm start` 启动真实的桌面端程序（Electron 窗口 + 自动启动的本地后端），不另起一套网页替身。
2. 在真实应用内完成一段有说服力的操作演示：登录后首页 → 新建会话 → 输入提示词 → 模型流式回复（含工具调用卡片/思考块）→ 侧栏会话/工作区 → 设置与模型 Provider → PR/Issue 视图等。
3. 全程录屏并合成为成片：真实操作画面 + 片头/片尾 + 字幕（功能标注、中文旁白可选）+ 平滑镜头感（缓慢推拉/高亮框/光标提示）。
4. 输出到固定目录（默认 `promo-output/`），提供一键复现命令与说明文档。

## 约束与事实基础

- 桌面壳 `desktop/main.cjs` 支持 `--remote-debugging-port` 透传（`scripts/desktop.mjs ... -- <electron args>`），因此可用 CDP 附着到真实 Electron 窗口做输入/截图/录帧，无需 puppeteer/playwright。
- 系统无 ffmpeg；`npm view ffmpeg-static` 可达，ffmpeg 二进制可从 GitHub Release 下载（ffmpeg-win32-x64.gz，约 29 MB）。合成与音频（系统 TTS `Microsoft Huihui Desktop` zh-CN）可用 ffmpeg 完成。
- 演示用 LLM：不依赖外部真实模型/网络/账号。脚本在本地起一个 OpenAI 兼容的 mock LLM（SSE 流式，按脚本返回中文文案 + 可选的 `read_file`/`write_file` 工具调用，制造工具卡片与 diff 卡片），并把演示用 SQLite 数据库（含 GitHub 账号、workspace、mock provider）指向该 mock，避免污染用户真实数据库。
- 录帧方式：CDP `Page.startScreencast` 逐帧 JPEG 或按时间采样 `Page.captureScreenshot`；以 1600×1000（或 1920×1080）窗口、固定帧率（15–30 fps）落盘，再由 ffmpeg 编码为 H.264 MP4（兼容浏览器/剪辑软件）。
- 现有 `docs/qa/round9-final/capture-round9-final.mjs` 提供可复用的 CDP + mock 栈模式，但新脚本面向录宣传片，独立放在 `scripts/promo/`。

## 架构与分工

新增子系统 `scripts/promo/`（登记为 `docs/subsystems/99-promo-video.md`）：

| 模块 | 文件 | 职责 |
|---|---|---|
| 编排入口 | `scripts/promo/index.mjs` | CLI：`--out`、`--fps`、`--keep-temp`、`--no-audio` 等；顺序执行准备 → 启动 → 录制 → 合成 → 清理 |
| 演示环境 | `scripts/promo/demo-env.mjs` | 创建临时目录、生成/复制演示 SQLite（账号、workspace、provider 指向 mock）、写示例工作区文件；不触碰用户真实 DB |
| Mock LLM | `scripts/promo/mock-llm.mjs` | 本地 OpenAI 兼容 SSE 服务：按预设脚本逐字输出中文回复，支持工具调用（list_dir/read_file/write_file），带可配置延迟以贴合字幕节奏 |
| 桌面启动 | `scripts/promo/launch-desktop.mjs` | 以 `npm start -- --remote-debugging-port=<p>` 启动真实桌面端（`scripts/desktop.mjs` → Electron），通过 `/json/list` 取得 CDP 目标；就绪等待与退出清理 |
| CDP 客户端 | `scripts/promo/cdp.mjs` | 连接 Electron 调试目标，封装 `send`/`evaluate`/`click`/`type`/`scroll`/`screenshot`/`startScreencast` |
| 录制/操控 | `scripts/promo/record.mjs` | 按分镜时间轴执行动作并落帧（`Page.startScreencast` 或截图序列）、记录每帧时间戳 |
| 分镜脚本 | `scripts/promo/storyboard.mjs` | 声明式分镜数组：`{ at, action, caption, highlight, zoom }`；便于用户改文案/顺序/节奏 |
| 合成 | `scripts/promo/compose.mjs` | 定位或下载 ffmpeg（缓存到 `scripts/promo/.cache/`，gitignore）；帧序列 → 视频；叠加片头/片尾/字幕/高亮；可选 TTS 旁白与背景音乐 |
| 叠加层资源 | `scripts/promo/assets/` | 片头/片尾 SVG、字幕样式、字体路径（Windows 微软雅黑回退）、可选 bgm |
| 文档与测试 | `docs/subsystems/99-promo-video.md`、`scripts/promo/README.md`、`tests/promo-script.test.ts` | 子系统登记、使用说明、对分镜/帧/命令构造的纯函数单测 |

分工（单 worker 可顺序完成，文件互不重叠）：
- T1 基础设施：`demo-env.mjs`、`mock-llm.mjs`、`launch-desktop.mjs`、`cdp.mjs`、`index.mjs` 骨架（含端口探测、`--user-data-dir` 隔离、真实 DB 不变断言）。
- T2 分镜与录制：`storyboard.mjs`、`record.mjs`，覆盖片头/首页/新建会话/输入/流式回复/工具卡片/侧栏切换/模型设置/片尾（不依赖远程 GitHub API，无 Pulls 段）。
- T3 合成：`compose.mjs`、`assets/`、ffmpeg 获取与缓存、片头片尾与字幕、TTS 旁白（可选）。
- T4 文档/测试/验证：`docs/subsystems/99-promo-video.md`、`scripts/promo/README.md`、根 README/README-ZH/CHANGELOG 更新、`tests/promo-script.test.ts`、实际跑一次 `npm run promo` 产出 MP4 并校验时长/分辨率/帧数。

## 分镜（初版，共 38s，录制 1280×800 窗口；细则见 SPEC §5）

1. 片头（0–2.5s）：应用名 + 标语（合成层叠加，画面淡入）。
2. 首页/侧栏（2.5–6.5s）：真实 Electron 窗口，登录态首页；高亮侧栏会话/工作区；字幕「工作区 · 会话 · 仓库，一屏掌握」。
3. 新建会话（6.5–10.5s）：点击 New session，聚焦 composer；字幕「新建会话，即刻开始」。
4. 输入提示词（10.5–15s）：逐字输入中文提示词，Enter 发送。
5. 流式回复（15–25s）：mock LLM 流式输出中文 + 工具调用卡片（list_dir / read_file / write_file diff）+ 完成态；字幕「流式输出 · 工具调用 · 实时 diff」。
6. 侧栏切换（25–29s）：点击预置会话，切到会话详情；字幕「会话与工作区，随时切换」。
7. 模型设置（29–34s）：头像/设置 → Model providers → 高亮 provider 表单；字幕「任意 OpenAI / Anthropic 兼容模型」。
8. 片尾（34–38s）：合成层叠加片尾 + 「npm start 即刻体验」+ 仓库/许可。
   - 不设 Pulls 段（占位 token 无法访问真实 GitHub API）。

## 验收标准

- `npm run promo`（或 `node scripts/promo/index.mjs`）一条命令完成：启动真实桌面端（Electron 进程可见）、操控并录制、输出 `promo-output/promo.mp4`（H.264 + yuv420p，≥1280×720，时长 30–40s，有音轨或明确 `--no-audio` 说明）。
- 录制画面来自真实 Electron 窗口（不是 mock 页面/静态截图拼接），包含真实的流式回复与至少一个工具调用卡片。
- 不修改/不污染 `backend/data/app.db` 与 `%APPDATA%/copilot-rebuild/data/app.db`；演示库/Electron userData 只写临时目录；脚本可重复运行（幂等清理临时目录、结束 Electron/后端进程）。
- 文档：`docs/subsystems/99-promo-video.md` 登记并在 `docs/INDEX.md` 可查；`scripts/promo/README.md` 说明用法/参数/自定义分镜；根 README/README-ZH/CHANGELOG 有入口说明。
- 单测：`tests/promo-script.test.ts` 覆盖分镜解析/时间轴/ffmpeg 参数构造等纯函数，`npm test` 相关用例通过；`npm run typecheck` 不受影响。

## 风险与对策

- CDP 帧率不稳：优先 `Page.startScreencast`（逐帧 ack、写盘异步解耦）+ 时间戳重采样到固定 fps（重复帧填补空档），帧数不足时回退 `Page.captureScreenshot` 定时采样。
- 中文字体渲染：使用系统 `C:/Windows/Fonts/msyh.ttc`（微软雅黑）并在 ffmpeg drawtext 中指定 `fontfile`；缺失时回退 `segoeui.ttf` + 英文文案。
- ffmpeg 下载失败：`compose.mjs` 先查 `PATH`/`FFMPEG_PATH`/`scripts/promo/.cache/ffmpeg.exe`，再下载；下载/校验失败报错并提示 `FFMPEG_PATH`，不静默产出半成品。
- 真实后端端口冲突（7801 已被占用）：启动前探测并顺延 +10 选空闲端口（`COPILOT_DESKTOP_PORT`），不连用户已有后端。
- Electron 单实例锁：以 `--user-data-dir=<temp>/userdata` 隔离 userData 与单实例锁；若仍被拦截导致实例退出，报错提示先关闭正在运行的桌面端，不自动杀用户进程。
