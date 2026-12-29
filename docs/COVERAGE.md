# 资产覆盖审计（COVERAGE）

本文件由 `node tools/audit-coverage.mjs` 的审计结果生成，记录 `github-app-no-soure/files/github-exe-extracted/`
全部提取资产到 40 个还原领域的归属、纯哈希命名 chunk 的导入/导出反查结果、每个领域的文档就绪状态，
以及未覆盖/待补清单。

- 提取报告条目：1854 | 磁盘文件：1855（1854 条记录 + `_report.json`）
- 已归属领域：1852 | 非代码元数据：2 | 未归类：0
- 纯哈希命名 chunk：56（路径匹配 `/assets/[A-Z0-9]{8}-*.js`）；按导入/导出关系归属 56，未覆盖 0
- 领域文档状态：complete 40 / partial 0 / missing 0
- 辅助文件：2968（含 `files/node_modules` 20 个；运行时产物 2934、探测脚本/配置 8、探测截图 5、审计索引 1）
- 审计时间：2026-12-29

## 类目计数

| 类目 | 数量 |
|---|---:|
| js-component（视图/组件/模块） | 892 |
| js-syntax（Shiki 语法与语法 re-export） | 235 |
| icon（图标目录） | 136 |
| js-legacy-syntax（CodeMirror 语法模式） | 99 |
| js-locale（语言包/CLDR 数据） | 79 |
| font（woff/woff2/ttf） | 76 |
| js-vendor（`vendor-*`/`dist-*`/第三方库） | 70 |
| js-theme（主题） | 65 |
| js-state（store/schema/状态辅助） | 56 |
| js-hash-chunk（纯哈希命名 chunk，按导入关系归属） | 56 |
| media（图片/3D/视频） | 47 |
| css | 23 |
| js-worker（Web Worker） | 11 |
| js-mermaid（Mermaid 图块包装） | 5 |
| html | 2 |
| build-meta（`.build-fingerprint`） | 1 |
| data-legal（`license-notices.json`） | 1 |
| **合计** | **1854** |

## 覆盖矩阵

| 领域 | 成员 | 源资产数 | 示例资产 | research | subsystem | 状态 |
|---|---|---:|---|---|---|---|
| 01 核心入口与壳层 | worker-01 | 23 | `main-DsiH8pLb.css`、`targetHighlight-BDFaQGEm.js`、`vendor-react-D4abNuAh.js` | `docs/research/01-core-shell.md` | `docs/subsystems/01-core-shell.md` | complete |
| 02 路由与导航 | worker-02 | 25 | `router-CRF5z5Cx.js`、`appCanvasPaths-Dz5gpmJ8.js`、`landmarkNavigationTipStore-mILAqir_.js` | `docs/research/02-routing.md` | `docs/subsystems/02-routing.md` | complete |
| 03 设计系统与 UI 基础件 | worker-03 | 86 | `useDescribedById-ZbMg8VcX.js`、`themeAppearanceChange-CElw14eC.js`、`table-DwpauELM.js` | `docs/research/03-design-system.md` | `docs/subsystems/03-design-system.md` | complete |
| 04 WebSocket 传输协议 | worker-04 | 7 | `gptLiveTransport-B9B1_as1.js`、`useWebSocketDebugSnapshot-COt_aZaS.js`、`remote-ahp-transport-BV2kGXI8.js` | `docs/research/04-transport.md` | `docs/subsystems/04-transport.md` | complete |
| 05 状态层与全局 store | worker-05 | 14 | `sidebarStore-B3Txerv4.js`、`useStoredString-kDEBbC4u.js`、`history-Dvu-hv27.js` | `docs/research/05-state.md` | `docs/subsystems/05-state.md` | complete |
| 06 设置与偏好 | worker-06 | 37 | `settingsCommit-Bf-bUwJP.js`、`SessionsSettingsView-CXUZDQcI.js`、`settingsSections-BTvW3YLw.js` | `docs/research/06-settings.md` | `docs/subsystems/06-settings.md` | complete |
| 07 登录 / 引导 / 账户 | worker-07 | 27 | `ManagedSupportLink-COh1GsoE.js`、`enterprise-validate-url-BXMm3pvi.js`、`assistedDefault-CCbE9zmN.js` | `docs/research/07-auth.md` | `docs/subsystems/07-auth.md` | complete |
| 08 会话与聊天 | worker-08 | 32 | `ChatsView-D3Xu1TvN.js`、`SessionGridView-C6fMpyig.js`、`useSessionCaptureSwitch-BwpOY5ZZ.js` | `docs/research/08-chats.md` | `docs/subsystems/08-chats.md` | complete |
| 09 输入框与对话渲染 | worker-09 | 20 | `composerMarkdownEscapes-jtlU8eLA.js`、`skill-mentions-DTq9Cg5z.js`、`AgentDescriptionTooltip-DXLUsCfr.js` | `docs/research/09-composer.md` | `docs/subsystems/09-composer.md` | complete |
| 10 工作区 | worker-10 | 20 | `useWorkspaceRemoteHostPresentation-ClE0VVjx.js`、`WorkspaceRightDrawer-BJmf-12z.js`、`rightPanelResize-OgYtOQmN.js` | `docs/research/10-workspaces.md` | `docs/subsystems/10-workspaces.md` | complete |
| 11 终端 | worker-11 | 15 | `vendor-terminal-DkTCHfhq.css`、`TerminalPaneImpl-BbHotnC8.js`、`lib-r-1M2Q5r.js` | `docs/research/11-terminal.md` | `docs/subsystems/11-terminal.md` | complete |
| 12 Git 与 Diff 视图 | worker-12 | 12 | `diffFindTargetController-E45O6PHm.js`、`validateBranchName-MwqRVyrK.js`、`DiffSurfaceV4-BGsAOV3i.css` | `docs/research/12-git-diff.md` | `docs/subsystems/12-git-diff.md` | complete |
| 13 画布平台 | worker-13 | 20 | `appBuiltinCanvases-Dyg6obXP.js`、`AppBuiltinFileFindBoundary-Cu-gBNAO.js`、`canvasSessionHandoff-D1KC1rYl.js` | `docs/research/13-canvas.md` | `docs/subsystems/13-canvas.md` | complete |
| 14 Pull Requests | worker-14 | 23 | `useWorkspacePrRepositoryPath-CWOeyS83.js`、`PrAssessmentSettingsSection-CiLrQ7dc.js`、`prShellProbes-gNKs3-UP.js` | `docs/research/14-pulls.md` | `docs/subsystems/14-pulls.md` | complete |
| 15 Issues / My Work / Inbox | worker-15 | 29 | `MyWorkDetailPane-D4ieOzy5.js`、`issue-label-46BJytEa.js`、`sharedItemActionsMenuTypes-CRROKv_D.js` | `docs/research/15-work-items.md` | `docs/subsystems/15-work-items.md` | complete |
| 16 仓库与代码浏览 | worker-16 | 37 | `RepoVisibilityField-DCZseq-b.js`、`ProviderRepositoryPage-BkBj6vfA.js`、`RepoPicker-CM_PD66F.js` | `docs/research/16-repositories.md` | `docs/subsystems/16-repositories.md` | complete |
| 17 代码 / Markdown 查看与编辑 | worker-17 | 24 | `MarkdownCommentSurfaceContext-6HLTq9hN.js`、`ViewerOutputPane-H1zWRpY8.js`、`tree-view-W1s7oWzl.js` | `docs/research/17-viewers.md` | `docs/subsystems/17-viewers.md` | complete |
| 18 云项目 | worker-18 | 16 | `CloudProjectSettingsView-D7n4OHC_.js`、`cloudProjectMemoryCache-CJG4BGYt.js`、`CloudProjectRecoveryNoticePreviewControls-BJFAXKJ8.js` | `docs/research/18-cloud-projects.md` | `docs/subsystems/18-cloud-projects.md` | complete |
| 19 工作流 / 自动化 / 软件工厂 | worker-19 | 74 | `CronHelpText-CKIBZih3.js`、`WorkflowSearchResultsAnnouncer-C0YmQ9zm.js`、`workflowUiPreferencesStore-6HJ5Sl4P.js` | `docs/research/19-workflows.md` | `docs/subsystems/19-workflows.md` | complete |
| 20 扩展 / MCP / 技能 / 连接器 | worker-20 | 30 | `pluginUpdateSettingsStore-CljMEduc.js`、`skills-CNWbsiVA.js`、`accessibleConnector-DUeXT42S.js` | `docs/research/20-extensions.md` | `docs/subsystems/20-extensions.md` | complete |
| 21 语音与 Dispatch | worker-21 | 20 | `DispatchVoice-CNeqr2mJ.js`、`voiceDock-DrjYBdmt.js`、`voiceModeStore-DiYSWE9P.js` | `docs/research/21-voice.md` | `docs/subsystems/21-voice.md` | complete |
| 22 通知、toast 与全局弹层 | worker-22 | 18 | `notificationSoundKeepAlive-DBf_P0Qw.js`、`copyTextWithToast-ggvoBAgj.js`、`DialogDescription-BLtFDFNd.js` | `docs/research/22-notifications.md` | `docs/subsystems/22-notifications.md` | complete |
| 23 首页 / 最近 / 全局搜索 | worker-23 | 12 | `overview-artwork-light-CUwZ5Vd9.png`、`RecentWorkspacesView-uTwt-1A8.js`、`SearchResultsAnnouncer-C31XW7W4.js` | `docs/research/23-home-search.md` | `docs/subsystems/23-home-search.md` | complete |
| 24 年度回顾 / 产品更新 / 诊断 | worker-24 | 38 | `saveDiagnosticsSnapshot-BCRwikL5.js`、`WebViewDiagnosticsView-BXVaSXn_.js`、`graphicsSlownessPrompt-CfUPlH-v.js` | `docs/research/24-misc-features.md` | `docs/subsystems/24-misc-features.md` | complete |
| 25 浏览器预览与媒体 | worker-25 | 25 | `Video-BBnajs58.js`、`image-au0IH9JF.js`、`webview-D4ERLmsC.js` | `docs/research/25-browser-media.md` | `docs/subsystems/25-browser-media.md` | complete |
| 26 Markdown 渲染与图表 | worker-26 | 178 | `interactive-D-81zW1v.js`、`lib-DFUCNXz8.js`、`InlineChartImpl-DJO7_589.js`（含 56 个 Mermaid 哈希 chunk） | `docs/research/26-markdown-charts.md` | `docs/subsystems/26-markdown-charts.md` | complete |
| 27 国际化与格式化 | worker-27 | 14 | `elapsedTimeStore-DhTfit0j.js`、`isSameDay-BVKniz-k.js`、`time-until-DVEIbrGJ.js` | `docs/research/27-i18n.md` | `docs/subsystems/27-i18n.md` | complete |
| 28 遥测 / 特性开关 / 实验 | worker-28 | 18 | `enabledExperimentsRegistry-Cl2juhGs.js`、`newSessionModelDefaultTelemetry-DNJPnsUu.js`、`useAppFeatureHighlightCampaigns-DGc67UNh.js` | `docs/research/28-flags-telemetry.md` | `docs/subsystems/28-flags-telemetry.md` | complete |
| 29 后端核心与 SQLite 持久化 | worker-29 | 7 | `run-Cjy2ISyz.js`、`run-DkIZtJt9.js`、`build-BuMhxpZu.js` | `docs/research/29-backend-core.md` | `docs/subsystems/29-backend-core.md` | complete |
| 30 Agent 会话流式引擎 | worker-30 | 10 | `missionControlStatusDescription-jtCd_XAg.js`、`pendingDecisionItem-lY1Pcc3C.js`、`pendingDecisionNavigationStore-B8oxwSVg.js` | `docs/research/30-agent-engine.md` | `docs/subsystems/30-agent-engine.md` | complete |
| 31 共享领域核心 | worker-31 | 12 | `detailPresentation-BVqc3-CM.js`、`path-hmkIDW5w.js`、`resolveAriaLabelledBy-nEwj2HRp.js` | `docs/research/31-shared-core.md` | `docs/subsystems/31-shared-core.md` | complete |
| 32 活动 / 安全 / 脉冲页面 | worker-32 | 3 | `DashboardViewTab-CsOgsK8M.js`、`ActivityTicker-DW8PNh-p.css`、`SecurityView-vc4MKZ_e.js` | `docs/research/32-activity-security.md` | `docs/subsystems/32-activity-security.md` | complete |
| 33 GitHub 数据层与 API 客户端 | worker-33 | 6 | `resourceSubscriptionExposure-DQoT23my.js`、`resourceSubscriptionExposure-B0KgIAot.js`、`github-host-Dr8XXotU.js` | `docs/research/33-github-data.md` | `docs/subsystems/33-github-data.md` | complete |
| 34 办公文档画布 | worker-34 | 24 | `gistsCanvasState-B0J765qU.js`、`UniverWorkbookCanvas-CloOBRRW.css`、`invertocat-DxRBW3af.glb` | `docs/research/34-office-canvases.md` | `docs/subsystems/34-office-canvases.md` | complete |
| 35 空间与小组件 | worker-35 | 11 | `SpaceView-DiEXaOeI.js`、`SpaceWidgetSourceInstallDialog-oS_UuBcE.js`、`deploymentsWidget-DfThP_d9.js` | `docs/research/35-spaces.md` | `docs/subsystems/35-spaces.md` | complete |
| 36 原生桌面仿真层 | worker-36 | 94 | `virtualizerRange-W2vybZ3z.js`、`windowResizing-64qW5Ylu.js`、`useSandboxEligibility-Bmm-ehIu.js` | `docs/research/36-native-layer.md` | `docs/subsystems/36-native-layer.md` | complete |
| 37 测试与验证基建 | worker-37 | 0 | —（对应 `files/` 下 8 个探测脚本与配置） | `docs/research/37-testing.md` | `docs/subsystems/37-testing.md` | complete |
| 38 Mock 数据与种子工厂 | worker-38 | 0 | —（复用 shared mock 与图标/连接器目录） | `docs/research/38-mock-data.md` | `docs/subsystems/38-mock-data.md` | complete |
| 39 文档与资产覆盖审计 | worker-39 | 0 | —（对应 `_report.json` 与 `files/assets_list.json`） | `docs/research/39-docs-audit.md` | `docs/subsystems/39-docs-audit.md` | complete |
| 40 图标 / 字体 / 主题 / 语法目录 | worker-40 | 791 | `fur-CcIOY8A9-tJv2icDr.js`、`gruvbox-dark-medium-BPjhmG05.js`、`textile-CyzeGT9J.js` | `docs/research/40-assets-themes.md` | `docs/subsystems/40-assets-themes.md` | complete |

状态说明：`complete` = research 与 subsystem 文档均存在；`partial` = 只有其中一份；`missing` = 两份都缺失。
当前 40 个领域文档全部就绪；重跑 `node tools/audit-coverage.mjs` 可实时确认。

## 纯哈希命名 chunk 专项分析（56）

反查方法：扫描 `/assets/*.js` 的 `import ... from "./X.js"`、动态 `import("./X.js")` 与 `assets/X.js` 预加载引用，
构建「被导入 chunk → 导入方列表」反向索引；对纯哈希命名 chunk 统计导入方所属领域，并按迭代不动点把
「被其他哈希 chunk 导入」的依赖传递计入。56 个 chunk 全部收敛到 **26 Markdown 渲染与图表（Mermaid 渲染器内部实现）**：
其中 33 个是具体图种实现（`MermaidRendererImpl` 按需加载），23 个是被多个图块复用的共享运行时工具。

| chunk | 导入方 | 导入领域分布 | 导出 | 归属领域 | 角色 | 状态 |
|---|---:|---|---|---|---|---|
| `2DXBBFLN-CpY9VC7U.js` | 1 | 26×1 | railroad | 26 | Mermaid 图块 | covered |
| `46IJ22JX-DjqS0sBq.js` | 1 | 26×1 | block | 26 | Mermaid 图块 | covered |
| `4TTDE5I4-CpBbdh4q.js` | 1 | 26×1 | xychart | 26 | Mermaid 图块 | covered |
| `4UF3HTLV-Dse2ukf3.js` | 1 | 26×1 | info | 26 | Mermaid 图块 | covered |
| `5THPTBWS-Ce_hS451.js` | 3 | 26×3 | t | 26 | Mermaid 共享工具 | covered |
| `7WLXJQOR-D6QVYUu9.js` | 4 | 26×4 | t | 26 | Mermaid 共享工具 | covered |
| `AAXQQPKT-h_FeGXad.js` | 1 | 26×1 | state | 26 | Mermaid 图块 | covered |
| `AKE5O7KZ-CKcmZngr.js` | 1 | 26×1 | cynefin | 26 | Mermaid 图块 | covered |
| `BNMLP6AG-C_Bc7xm_.js` | 1 | 26×1 | er | 26 | Mermaid 图块 | covered |
| `DKTLEL5E-DciMwFJ1.js` | 30 | 26×30 | a、i、n、o | 26 | Mermaid 共享工具 | covered |
| `DR6PKOQU-ZhcyrnXo.js` | 1 | 26×1 | sankey | 26 | Mermaid 图块 | covered |
| `E4RJ7UJB-DTQCTUhh.js` | 1 | 26×1 | wardley | 26 | Mermaid 图块 | covered |
| `EJ5KOXYD-CO3Nf6p0.js` | 6 | 26×5 22×1 | t | 26 | Mermaid 共享工具 | covered |
| `ELSXBIJH-CaGpgQO0.js` | 6 | 26×6 | i、n、r、t | 26 | Mermaid 共享工具 | covered |
| `ERTIBQVS-Dij-axOQ.js` | 1 | 26×1 | radar | 26 | Mermaid 图块 | covered |
| `F653G4FO-M_FtaGFj.js` | 1 | 26×1 | agentflow | 26 | Mermaid 图块 | covered |
| `FKCDD66M-D_A5wn_D.js` | 8 | 26×8 | i、n、r、t | 26 | Mermaid 共享工具 | covered |
| `FP7KDXVC-DfJ__ksq.js` | 1 | 26×1 | timeline | 26 | Mermaid 图块 | covered |
| `FT5I3RHX-DpdKNF5e.js` | 1 | 26×1 | eventmodeling | 26 | Mermaid 图块 | covered |
| `FTXIJQGB-CggtIYAM.js` | 3 | 26×3 | n、t | 26 | Mermaid 共享工具 | covered |
| `G3MDBVQH-BZmnMkFw.js` | 3 | 26×3 | t | 26 | Mermaid 共享工具 | covered |
| `GUJTEFZK-DPEFMf5Q.js` | 23 | 26×22 22×1 | a、i、n、o | 26 | Mermaid 共享工具 | covered |
| `GY35JXOZ-DGSIjZ2o.js` | 1 | 26×1 | treemap | 26 | Mermaid 图块 | covered |
| `H5EEJPP2-BCKW_O8f.js` | 1 | 26×1 | swimlane | 26 | Mermaid 图块 | covered |
| `HWDLEDTA-B3aKDPG5.js` | 19 | 26×19 | a、c、d、i | 26 | Mermaid 共享工具 | covered |
| `JZWSX6AR-B64OzG35.js` | 9 | 26×9 | a、i、n、o | 26 | Mermaid 共享工具 | covered |
| `KQOEJWJY-D-kJZ0RY.js` | 7 | 26×7 | n、r、t | 26 | Mermaid 共享工具 | covered |
| `KS3BB3KE-BLBs0xNy.js` | 1 | 26×1 | mindmap | 26 | Mermaid 图块 | covered |
| `KXJRRZHI-BWKwVO3n.js` | 1 | 26×1 | venn | 26 | Mermaid 图块 | covered |
| `MFVI5XKI-DEXW6zl4.js` | 3 | 26×3 | t | 26 | Mermaid 共享工具 | covered |
| `MWY2J62P-bkiTqPve.js` | 1 | 26×1 | sequence | 26 | Mermaid 图块 | covered |
| `MXGNCBL2-YIR0c-kk.js` | 1 | 26×1 | journey | 26 | Mermaid 图块 | covered |
| `N2QHACHQ-CclFJ1sa.js` | 4 | 26×4 | n、t | 26 | Mermaid 共享工具 | covered |
| `N6DAJLIZ-CQuoBy7h.js` | 3 | 26×3 | n、r、t | 26 | Mermaid 共享工具 | covered |
| `ND66TM4A-BFiLn1jT.js` | 38 | 26×37 22×1 | a、i、n、o | 26 | Mermaid 共享工具 | covered |
| `NU5M23IW-DoyDa6Nw.js` | 1 | 26×1 | packet | 26 | Mermaid 图块 | covered |
| `NV4XNBIS-DirGm2wa.js` | 1 | 26×1 | flowchart | 26 | Mermaid 图块 | covered |
| `OGLU4SIR-_J0yOiiy.js` | 1 | 26×1 | gitGraph | 26 | Mermaid 图块 | covered |
| `OUNS5N76-CC5QrDzX.js` | 1 | 26×1 | usecase | 26 | Mermaid 图块 | covered |
| `PU4ISKXV-CXEO9hhp.js` | 1 | 26×1 | architecture | 26 | Mermaid 图块 | covered |
| `PUZGS23X-B_vVIH4v.js` | 4 | 26×4 | t | 26 | Mermaid 共享工具 | covered |
| `Q3IYVLG5-CisM49Et.js` | 1 | 26×1 | requirement | 26 | Mermaid 图块 | covered |
| `QYHQDLKZ-CpkdBEJq.js` | 1 | 26×1 | classDiagram | 26 | Mermaid 图块 | covered |
| `RVARI57O-CgA1WoRv.js` | 3 | 26×3 | t | 26 | Mermaid 共享工具 | covered |
| `RZSVICHU-CsryxVW6.js` | 42 | 26×42 | a、c、d、f | 26 | Mermaid 共享工具 | covered |
| `UEXXS2NB-Bblo5Sd4.js` | 4 | 26×4 | n、t | 26 | Mermaid 共享工具 | covered |
| `UHTQJXKL-BXxBPIgG.js` | 1 | 26×1 | kanban | 26 | Mermaid 图块 | covered |
| `URA2L2QI-DS_it0zI.js` | 8 | 26×8 | a、i、n、o | 26 | Mermaid 共享工具 | covered |
| `UXCHDUKG-CkszdNjj.js` | 1 | 26×1 | ishikawa | 26 | Mermaid 图块 | covered |
| `VKNV3BUX-CTR27CTb.js` | 1 | 26×1 | treeView | 26 | Mermaid 图块 | covered |
| `VMV7XPHP-BgeCwgCA.js` | 14 | 26×14 | a、c、d、f | 26 | Mermaid 共享工具 | covered |
| `WEVWDWVA-Q2ANvKKe.js` | 3 | 26×3 | i、n、r、t | 26 | Mermaid 共享工具 | covered |
| `XRRJ35LF-aUr7QzVp.js` | 1 | 26×1 | pie | 26 | Mermaid 图块 | covered |
| `YFKBLVVN-DuxS7UAI.js` | 1 | 26×1 | gantt | 26 | Mermaid 图块 | covered |
| `YHRE5QGZ-CGzMe634.js` | 1 | 26×1 | c4 | 26 | Mermaid 图块 | covered |
| `ZF3OVT4B-CWy_UWp2.js` | 1 | 26×1 | quadrantChart | 26 | Mermaid 图块 | covered |

## 未覆盖 / 待补

### 未覆盖文件

- **0 个。** 56 个纯哈希 chunk 全部通过导入/导出反查归入 26（Mermaid 渲染与图表），每个 chunk 至少有 1 个导入方；
  没有无导入方（孤儿）或导入领域并列（歧义）的 chunk。全量 1854 条资产中，1852 条归属领域、2 条为非代码元数据。

### 待补与注意事项

1. **56 个 Mermaid 哈希 chunk 的显式归属**：它们来自 `vendor-mermaid` 内部的按需图种实现与共享运行时，由
   `MermaidRendererImpl-*.js` 直接或间接加载。按导入关系归 worker-26（Markdown 渲染与图表）的 Mermaid 范畴；
   worker-26 的任务书仅以「mermaid* 轻量参考」提及，建议在 26 的实现说明中显式认领，避免后续维护误判为无主文件。
2. **3 个跨领域共享工具**：`EJ5KOXYD-CO3Nf6p0.js`（26×5、22×1）、`GUJTEFZK-DPEFMf5Q.js`（26×22、22×1）、
   `ND66TM4A-BFiLn1jT.js`（26×37、22×1）除 Mermaid 渲染链外还被 `useCommentImageUpload-*.js`（22 通知/评论图片上传）导入。
   主引用方为 26，不构成无主文件；重构评论图片上传或 Mermaid 渲染器时需留意这对共享块。
3. **图种包装 shim**：`vendor-mermaid` 的具名图种（`sequenceDiagram-*`、`flowchart`、`katex-*` 等）为 re-export shim，
   已按「目标 chunk 是否为语法块」区分处理：Mermaid/KaTeX shim 归 26，语法别名 shim（如 `javascript-BRzqD9BA.js` → jsonld）
   归 40。该修正使 40 减少 29 条、26 增加 29 条（含 56 个哈希 chunk 后 26 共 178 条）。
4. **文档缺口**：0（40/40 complete）。
5. **非代码元数据（2）**：`/license-notices.json`（data-legal）、`/.build-fingerprint`（build-meta）。

## 辅助文件（提取目录之外）

| 分组 | 数量 | 说明 |
|---|---:|---|
| runtime-artifact | 2934 | `files/edge-profile*`（2922）、`files/transcript-images` 5、`workspace.yaml`、`events.jsonl`、`session.db`、`checkpoints/index.md`、`inuse.2812.*`、`.workspace-fork.lock` 等运行态数据 |
| probe-script | 8 | `files/` 下 `render_test.js`、`render_test_ws.js`、`render_test_ws_proxy.js`、`scan_assets.js`、`serve_extracted.js`、`unpack_assets.js`、`package.json`、`package-lock.json`（归 worker-37） |
| probe-screenshot | 5 | `files/ui-browser-test.png`、`ui-ws-*.png` 探测截图 |
| audit-index | 1 | `files/assets_list.json`（归 worker-39） |
| 依赖缓存（单独计数） | 20 | `files/node_modules` 文件数 |

此外 `github-app-no-soure/files/github-exe-extracted/_report.json` 本身为提取报告清单（1854 条记录之外的 1 个文件），
与 `files/assets_list.json` 同属审计索引。

## 结论

1. 1854 条提取资产中 1852 条落入 40 个领域或静态目录，2 条为非代码元数据，未归类 0 条。
2. 56 个纯哈希命名 chunk 经导入/导出反查全部归属 26（Mermaid 渲染）：33 个图种实现（railroad、block、xychart、state、
   sankey、sequence、classDiagram、gantt、c4、flowchart 等）+ 23 个共享运行时工具；无孤儿、无歧义。
3. 语言包（79）、主题（65）、Shiki 语法（235）、CodeMirror 语法模式（99）、图标（136）、字体（76）、媒体（47）
   统一归 worker-40 静态目录范畴；`vendor-react` 归 01、`vendor-terminal` 归 11、`vendor-mermaid`/`vendor-markdown`/
   `vendor-elk` 等归 26，其余 `vendor-*`/`dist-*` 归 40。
4. 37/38/39 在提取目录内无独占资产，分别对应 `files/` 探测脚本、shared mock 数据、`_report.json` 与 `assets_list.json`。
5. 40 个领域的 research 与 subsystem 文档全部就绪；重跑 `node tools/audit-coverage.mjs` 即可刷新统计与未覆盖清单。
