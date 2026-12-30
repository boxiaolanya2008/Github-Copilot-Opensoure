# S97 · 第九轮视觉终验（visual-final QA）

> 对应任务 R9-D-04。只读源码的视觉终验子系统：提供可重复执行的 headless Edge 采集环境（临时 SQLite 种子 + mock GitHub / mock LLM + 双 QA backend + 双 Vite）与逐项测量报告。
> 结论与逐项数据见 `docs/research/97-visual-final.md`；原始数据与截图见 `docs/qa/round9-final/`。

## 1. 组成

| 文件 | 职责 |
|---|---|
| `docs/qa/round9-final/seed-round9.mjs` | 在 `<qaDir>` 写入 `qa.db`（1 个 GitHub 账号、1 个工作区 `ws_r9_1t` 含嵌套文件、会话 `sess_r9_chat` 9 条消息含 93 行写入、`sess_r9_scroll` 60 条消息、1 个本地 provider `prov_r9_qa` 指向 mock LLM 7991）与 `qa-noaccount.db`（无账号，用于 `/sign-in`）。不触碰 `backend/data/app.db`。 |
| `docs/qa/round9-final/capture-round9-final.mjs` | 单命令编排采集：mock GitHub（7990：`/login/device/code`、`/login/oauth/access_token`、`/issues`、`/user`）与 mock LLM（7991：`/v1/models` 5 个模型）；backend 7931/7932（`GITHUB_WEB_BASE_URL`/`GITHUB_API_BASE_URL` 指向 mock）；Vite 5461/5462（`--host 127.0.0.1`）；headless Edge CDP（`--window-size=1600,1000`），auth 与 main 各用一个浏览器实例；输出截图与 `report.json`。 |
| `docs/qa/round9-final/report.json` | 全部测量值（含 `commit`、`servers`、`checks.signIn`、`checks.main`、`consoleErrors`）。 |
| `docs/qa/round9-final/*.png` | 22 张 1600×1000（`pulls-1180.png` 为 1180×900）截图：登录浅/深/更多选项、设备码、设置侧栏、provider 表单、目录对话框×3、状态栏弹层/一级菜单/模型子菜单、会话页、工具展开、Library 深链/工作区、滚动、PR 页 1600/1180。 |
| `docs/research/97-visual-final.md` | 逐项结果、源码证据、残余差异、未覆盖项、结论。 |

## 2. 环境变量与命令

```bash
# 1) 生成临时种子（也可省略，采集脚本会自动调用）
node docs/qa/round9-final/seed-round9.mjs "C:/Users/<user>/AppData/Local/Temp/r9finalqa"

# 2) 采集（自启动全部服务；默认校验当前 checkout）
node docs/qa/round9-final/capture-round9-final.mjs docs/qa/round9-final

# 对一个只读快照采集并记录提交号
QA_REPO_ROOT="C:/Users/<user>/AppData/Local/Temp/r9snapshot" \
QA_COMMIT=659a9ee \
QA_DIR="C:/Users/<user>/AppData/Local/Temp/r9finalqa" \
node docs/qa/round9-final/capture-round9-final.mjs <outDir>
```

- 环境变量：`QA_REPO_ROOT`（被采集的 checkout，默认脚本上三级目录）、`QA_COMMIT`（写入 `report.json.commit`）、`QA_DIR`（临时 QA 目录，默认 `<tmp>/r9finalqa`）、`QA_SKIP_AUTH=1`（跳过 auth 阶段，调试用）。
- 端口固定：mock GitHub 7990、mock LLM 7991、auth backend/vite 7931/5461、main backend/vite 7932/5462。运行前需确保端口空闲。
- 依赖：Node 24（`node:sqlite`、全局 `WebSocket`、`fetch`）、`node_modules/tsx/dist/cli.mjs`、`node_modules/vite/bin/vite.js`、Edge（`msedge.exe`）。被采集的 checkout 需要可用的 `node_modules`（worktree 可用 junction 指向主仓库 `node_modules`）。
- 脚本结束时会 `taskkill /T /F` 各子进程；若被外部超时强杀，需要手动清理 7931/7932/5461/5462 监听进程。

## 3. 测量契约（`report.json` 顶层结构）

- `checks.signIn.checks.idle`：`pageTestId`/`shellTestId`/`cardRect`/`h1`/`primary`/`detailsMore`/`browserLoginInMore`/`octocat`/`wave`；`darkTone`；`moreOpened`；`clickPrimary`（记录是否走 `sign-in-primary-device`）；`deviceCode`（`hasCode`、`viewTestIds`、`steps[1..3]`、`card`、`statusText`）。
- `checks.main.checks.sidebar`：22 行 `items`（`rowRect`/`rowClass`/`iconSlotRect`/`iconSlotClass`/`iconRect`/`labelRect`/`gap`）、`rowPitchDeltas`、`heights`、`iconSizes`。
- `checks.main.checks.providerForm`：`displayInputRect`/`selectRect`/`topDiff`/`heightDiff`/`horizontalGap`/`descriptionRect`/`descriptionInGridCell`/`descriptionBelowGrid`/`descriptionOverlapsSelect`/`gridClass`。
- `checks.main.checks.catalog*`：`catalogDefault`（`itemCount`/`checkedCount`/`countText`/`searchPlaceholder`/`itemTexts`）、`catalogFiltered`、`catalogAfterClearAll`、`catalogAfterSelectAll`、`catalogCancel`（`dialogClosed`/`modelsValue`）、`catalogReopened`、`catalogAfterClearAllUnfiltered`、`catalogConfirm`。
- `checks.main.checks.chat`：状态栏 `barText`/`barTestIds`/`bodyHasUuidLike`/`noModelText`、`copyButtons`、`assistantActionCount`、`rowCount`、`times`、`thought`、`groups`、`assistantParagraphs`（`br`/`p`/`emptyParas`）。
- `checks.main.checks.contextPopover` / `modelMenu` / `modelSubmenu`：弹层与菜单的 `role`、`text`、`rect`、菜单项与 `aria-checked`。
- `checks.main.checks.animation`：`before`/`at40`/`at120`/`at570`/`at970`/`closing60`/`closedAfter`/`gridRulePresent`；`animationAfterPaint`（绘制帧后的 inline/computed rows）。
- `checks.main.checks.afterExpand` / `createCardAfter` / `createCopyButtons`：目录树节点与文本、`+N` 统计、复制控件。
- `checks.main.checks.composer`：textarea aria-label、placeholder、`composer-mention-button`/`composer-voice-button`、`chips`；`libraryMenuDirect`（深链）与 `libraryMenuWorkspace`（先开工作区再 SPA 进会话，11 项含 `iconKind`）。
- `checks.main.checks.scroll*`：`scrollSetup`、`scrollAfterWheelDown`、`scrollAfterReveal`（回到最新按钮）、`scrollStability`、`scrollAtBottom`。
- `checks.main.checks.pulls` / `pullsNarrow` / `pullTabClick`：header/search/tabs/create 矩形、两两 `overlap*`、`overflowViewport`、`pageScrollWidth`、列表项与页签切换结果。
- `consoleErrors`：按阶段记录 `Runtime.exceptionThrown` 与 `console.error`。

## 4. headless 环境注意事项（测量伪影，不是产品缺陷）

- 无头 Edge 在页面空闲时不产生绘制帧：依赖 `requestAnimationFrame` 的展开收尾（`expand-finish`）和滚动后的 `onScroll` 回填可能延迟到下一次 `Page.captureScreenshot` 之后才体现。脚本因此在动画测量前 `Page.startScreencast` 并应答 `Page.screencastFrameAck`，并在截图后补测 `animationAfterPaint`；滚动按钮在截图后补测 `scrollAfterReveal`。
- CDP `Input.dispatchMouseEvent(mouseWheel)` 与 `Page.captureScreenshot` 在该环境偶发 30 s 不返回；脚本对截图使用 10 s 超时 + 3 次重试，滚动改用页面内 `WheelEvent` + `scrollBy` 驱动并如实记录。`report.json` 中的 `CDP timeout` 仅出现在采集日志，不影响已完成字段。
- headless 剪贴板写入被拒：设备码复制停在复制中状态并显示 `Couldn't copy the code automatically`。
- 种子会话没有 token usage、后台任务或产物：状态栏弹层的 Tokens 行、输入栏 Background/Artifacts 胶囊不会出现，需另备种子或由 R10 采集脚本覆盖。

## 5. 边界与所有权

- 本子系统只新增 `docs/qa/round9-final/**`、`docs/research/97-visual-final.md`、`docs/subsystems/97-visual-final.md`；不修改 `frontend/`、`backend/`、`shared/`、`desktop/`、`tools/`、`docs/INDEX.md`、`docs/COVERAGE.md`。
- 被采集的 `QA_REPO_ROOT` 应为只读快照：脚本不写入 checkout，只读取其 `frontend/`、`backend/`、`node_modules`。采集期间不要让被采集目录发生 git 合并/Vite HMR 更新（否则页面会重载，CDP 命令可能超时）。
- 与相邻文档：A 域视觉 QA 见 `docs/qa/round9-auth/` 与 `docs/research/94-visual-qa.md`；B 域集成清单见 `docs/qa/round9/README.md` 与 `docs/research/95-r9b-conversation-composer.md`；C 域实现与测试见 `docs/research/96-r9c-pr-titlebar.md`；回归见 `docs/research/97-r9d-verification.md`；第十轮采集见 `docs/qa/round10/`。
- `docs/INDEX.md` / `tools/audit-coverage.mjs` 的 DOMAINS 未包含本文件（97 序号已被 `97-r9d-verification.md`、`97-round9-summary.md` 使用，登记表由文档收尾任务独占），如需登记由协调者统一处理。
