# 子系统 21：语音（Voice）与 Dispatch

## 1. 职责

语音听写与语音控制的共享契约、后端持久化、React 状态层与界面（全部真实能力，无模拟数据）：

- Voice dictation 设置（模型目录、听写语言、输入设备、麦克风权限/测试、录音模式、快捷键）
- 真实语音识别：优先使用浏览器 Web Speech API（`SpeechRecognition` / `webkitSpeechRecognition`），麦克风状态/设备枚举/电平/录音测试使用 `navigator.mediaDevices` 与 `AudioContext`；浏览器不支持时明确提示不支持，不伪造转写结果
- Voice control 浮层（`VoiceControlPanel`）：识别到的真实文本会写入 `voice_history` 并在界面内执行匹配到的可交互元素；无匹配时提示
- Copilot Dispatch（`DispatchPanel`）：解析导航命令并实际触发浏览器路由跳转；匹配不到时提示，不返回假回答；无 coordinator 连接时明确说明
- Dispatch voice（`DispatchVoice`）与调试面板 `VoiceInspectorPanel`

## 2. 文件

| 文件 | 说明 |
|---|---|
| `shared/src/domain/voice.ts` | 语音/Dispatch 类型、RPC 名常量、事件名、设置默认值、32 种听写语言、导航目标表 `DISPATCH_NAVIGATION_TARGETS` 与解析函数 `matchDispatchNavigation`、模型体积/名称格式化 |
| `backend/src/commands/voice.ts` | 全部语音/Dispatch RPC 命令；SQLite kv 持久化设置/可选模型配置/真实历史/trace；广播 `voice_state`、`dispatch_state` |
| `frontend/src/stores/voiceStore.ts` | `createStore` 状态：设置（localStorage 持久化 + 后端同步 + `settingsError`）、模型/切换/删除错误、麦克风权限状态、真实设备、语言、录音会话、控制浮层状态、Dispatch 状态（默认无 coordinator/digest） |
| `frontend/src/features/voice/voiceService.ts` | WS RPC 直连（无本地模拟 fallback）；真实浏览器麦克风枚举/权限/电平/录音测试（`testVoiceInputDevice`）；Web Speech API 适配与错误文案映射 |
| `frontend/src/features/voice/VoiceControlPanel.tsx` | 语音控制浮层：全局快捷键（push-to-talk/轻点驻留）、pill 状态文案、真实音量条、DOM 目标点击与危险动作确认、20s 倒计时；识别文本经 `voice_transcribe` 持久化 |
| `frontend/src/features/voice/VoiceSettingsSection.tsx` | Voice dictation 设置分区：模型空态/错误态、真实输入设备、麦克风权限状态与请求、真实麦克风测试（实时电平 + 录音回放）、Push to talk、Pause media、快捷键 |
| `frontend/src/features/voice/VoiceShortcutEditor.tsx` | 快捷键录制/重置 |
| `frontend/src/features/voice/DispatchPanel.tsx` | Dispatch 弹窗（对照 `DispatchPanel-NFHYYaM_.js`）：标题/Close、说明文案、Dispatch voice、Coordinator 选择（占位 `Select a coordinator`，无 coordinator 显示 `Open My Copilot or a Project to view its sessions here.`）、表单（`Dispatch message` / 占位 `What’s running?` / `Ask Dispatch`）、notice/error、确认区（`Yes, confirm` / `Cancel`）、Live digest/Latest coordinator reply preview/Newest results；`reply` → `No action proposed. Try naming the action and its target.`，`get_digest` → `The live digest is shown below.`，`send_to_coordinator` 确认后调 `dispatch_send_to_coordinator` → `Sent to the coordinator.`，失败追加 `Check the conversation before confirming again.` |
| `frontend/src/features/voice/DispatchVoice.tsx` | Dispatch voice（对照 `DispatchVoice-CNeqr2mJ.js`）：`Dispatch sends mic audio to OpenAI using your API key…`、无 provider 文案 `Add an OpenAI API key in Settings → Model providers to start voice.`、OpenAI provider/GPT Live model ID、状态 `Connecting/Listening/Processing/Speaking`、`Enable audio`、`You:` / `Dispatch:`、`useAnnounce` 播报 |
| `frontend/src/features/voice/VoiceInspectorPanel.tsx` | 语音命令调试检查器（对照 `VoiceInspectorPanel-B4rqYsoz.js`）：`Voice inspector` 标题、`N of 50`、`Copy all summaries`/`Copy all records`/`Clear`、列表 `Voice commands, newest first`、详情头部时间+id+`Copy summary`/`Copy full record`、`Words/Mode/Ended by/Waited/Spoke for/Started/Trace` 行、`Partial transcripts` 表（空态 `No partial transcripts.`）、复制 toast `Copied`/`Could not copy` |
| `frontend/src/features/voice/README.md` | 本模块说明 |
| `frontend/src/features/voice/voiceDecision.ts` | `data-voice-decision` / `data-voice-request` 属性读写 |
| `frontend/src/features/voice/voiceDock.ts` | 浮层停靠布局计算（`data-voice-dock`） |
| `frontend/src/features/voice/voiceIntro.ts` | intro/示例文案常量 |
| `frontend/src/features/voice/index.ts` | 导出各组件及工具 |

## 3. 线协议

请求帧复用 flat envelope：`{ type, request_id, ...params }`。

### 3.1 语音命令

| 命令 | 参数 | 返回 / 行为 |
|---|---|---|
| `is_voice_supported` | — | `false`（后端无语音识别引擎；识别在浏览器用 Web Speech API 完成） |
| `list_voice_transcription_models` / `voice_list_models` | — | `VoiceModel[]`：仅返回 kv 中真实配置的模型，默认为空 `[]` |
| `download_voice_transcription_model` | `{modelId}` | 模型不在配置中报 `voice_model_not_found`；存在时因无下载源报 `voice_model_download_unavailable` |
| `delete_voice_transcription_model` | `{modelId}` | 模型不在配置中报 `voice_model_not_found`；存在时因无模型源报 `voice_model_delete_unavailable` |
| `list_voice_input_devices` | — | `[]`（真实输入设备由浏览器 `enumerateDevices()` 提供） |
| `test_voice_input_device` | `{inputDeviceId}` | 报错 `voice_device_test_browser_only`（测试在浏览器中完成） |
| `voice_microphone_status` / `request_voice_microphone_access` / `open_voice_microphone_preferences` | — | 报错 `voice_microphone_browser_only`（浏览器管理麦克风权限） |
| `list_voice_keyboard_languages` | — | 32 种 BCP-47 听写语言代码 |
| `start_voice_transcription_session` | `VoiceSessionStartParams` | `VoiceSessionStartResult`（不要求模型；`modelAlias` 可为 `null`）；同一时间仅允许一个 owner 的会话 |
| `stop_voice_transcription_session` | `{sessionId?}` | `{sessionId, stopped:true}`；会话不存在报 `voice_session_not_found` |
| `voice_transcribe`（别名） | `{sessionId?, text?, durationMs?}` | `{text, isFinal, modelAlias, language}`：仅当 `text` 非空时规范化为真实转写文本并写入 `voice.history`，广播 `voice_state` |
| `get_voice_settings` | — | `{settings, models, state}` |
| `set_voice_settings` | `Partial<VoiceSettingsSnapshot>` | `{settings}`；`model:null` 或 `''` 清空；字符串模型必须已配置且已下载，否则报 `voice_model_not_found` / `voice_model_unavailable` |
| `voice_history`（别名） | — | `VoiceHistoryEntry[]`：真实识别产生的记录，初始为空 |
| `voice_start_session` / `voice_stop_session`（别名） | 同上 | 同上 |

### 3.2 语音控制

| 命令 | 参数 | 返回 / 行为 |
|---|---|---|
| `voice_control_decide` | `{request}` | 报错 `voice_control_unavailable`（无服务端模型；语音命令在浏览器端执行） |
| `voice_control_warm_decide` | — | `{warmed:false}` |
| `voice_control_append_trace` | `{line}` | `{ok:boolean}`（最多保留 200 行） |
| `voice_control` | — | 当前 `VoiceStateSnapshot` 并广播 `voice_state` |

### 3.3 Dispatch

| 命令 | 参数 | 返回 / 行为 |
|---|---|---|
| `dispatch_decide` / `voice_decision` | `{coordinatorId,text,context}` | `DispatchAction`（见下） |
| `dispatch_send_to_coordinator` | `{coordinatorId,text}` | 报错 `dispatch_coordinator_unavailable`（无真实 coordinator 传输） |
| `dispatch_voice_claim_microphone` | — | `{leaseId,owner:'dispatch',active,expiresAt,granted}` |
| `dispatch_voice_release_microphone` | `{leaseId?}` | `{released:true}` |
| `dispatch_voice_lease_status` | — | `DispatchVoiceLease` |
| `dispatch_voice_create_session` | `{providerId,modelId}` | `DispatchVoiceSession` |
| `session_dispatch_state` | 任意 | `{ok:true}` 并广播 `session_dispatch_state` |
| `get_main_session_transcript` / `main_session_transcript` | — | 主会话转录记录（`voice.main_transcript`，默认空） |

`dispatch_decide` 规则（文本为空或超过 4 KiB 报 `invalid_request`）：

- `stop` / `stop dispatch` → `{tool:'stop'}`
- `digest` / `what's running` → `{tool:'get_digest'}`
- `switch to <coordinator>`（匹配传入 `context.coordinators`）→ `{tool:'retarget', coordinator}`
- `open <session>`（匹配传入 `context.sessions`）→ `{tool:'open', id, label}`
- `choose <choice>`（匹配传入 `context.answerable`）→ `{tool:'answer_pending', ...}`
- 导航命令（`matchDispatchNavigation`，见 3.4）→ `{tool:'navigate', id, path, label}`
- 其余 → `{tool:'reply'}`（对应原版 `dispatch_decide` 的 `reply` 工具；不返回假回答）

### 3.4 Dispatch 导航命令

`DISPATCH_NAVIGATION_TARGETS` 定义可识别的目标，规范化规则：转小写、去首尾标点/引号、去 `please`、去前导动词（`open` / `go to` / `go` / `goto` / `show` / `launch` / `navigate to` / `switch to` / `take me to`）、去前导 `the`、去结尾 `page|view|screen|tab|panel`。示例：

| 指令 | 目标路径 |
|---|---|
| `open settings` / `go to settings` | `/settings` |
| `new session` / `new chat` / `start a new session` | `/new` |
| `go to pulls` / `open pull requests` | `/pulls` |
| `go to issues` / `open the issues page` | `/issues` |
| `open my work` | `/mywork` |
| `open inbox` | `/inbox` |
| `go home` | `/` |
| `open dashboards` | `/spaces` |
| `open extensions` / `customize` | `/extensions` |
| `show automations` | `/workflows` |
| `go to security` | `/security` |
| `open chats` | `/chats` |
| `open workspaces` | `/workspaces` |
| `open code` / `repositories` | `/code` |
| `open recent` / `open search` / `open activity` / `open pulse` / `open health` / `open templates` / `open cloud projects` / `open software factories` / `open commits` / `open my copilot` | 对应路由 |

### 3.5 服务端事件

| 事件 | 载荷 |
|---|---|
| `voice_state` | `{type:'voice_state', reason, supported:false, available:false, recording, recordingMode, sessionId, owner, modelAlias, inputDeviceId, activeDownload, updatedAt}` |
| `dispatch_state` | `{type:'dispatch_state', reason, lease}` |
| `voice-transcription-event` / `voice-input-level` | 前端保留订阅（转录 partial/final 与音量） |
| `session_dispatch_state` | 透传参数 |

## 4. 持久化（SQLite `kv` 表）

| key | 内容 |
|---|---|
| `voice.settings` | `VoiceSettingsSnapshot`（recordingMode/pauseMedia/dictationLanguage/model/inputDevice/shortcut） |
| `voice.models` | `VoiceModel[]`（外部真实配置，默认不存在/为空；不内置假模型目录） |
| `voice.history` | `VoiceHistoryEntry[]`（真实识别文本，最多 200 条） |
| `voice.trace` | 语音控制 trace 行（最多 200 条） |
| `voice.main_transcript` | 主会话转录条目（默认空） |

默认值：`recordingMode='push_to_talk'`、`dictationLanguage='auto'`、`pauseMedia=false`、`model=null`、`inputDevice='default'`、快捷键 Windows/Linux `ctrl+Space`、mac `alt+Space`。

## 5. 前端行为

- 挂载时 `hydrateVoiceStore()` 订阅服务端事件并拉取浏览器能力 (`isSpeechRecognitionSupported`)、模型、真实输入设备（`enumerateDevices`）、语言、历史、麦克风权限状态与 `get_voice_settings`。**所有服务调用直连 WS，无本地模拟 fallback**；WS 失败时保留错误态并显示错误文案。
- `VoiceSettingsSection`：
  - 模型区：无配置模型时展示 `VOICE_NO_MODELS_COPY`（使用浏览器内置语音识别，不下载模型）；加载失败显示错误 + Retry；操作失败（下载/删除）显示后端错误。
  - 输入设备：来自 `navigator.mediaDevices.enumerateDevices()`（含 `System default` + 真实 `audioinput` 设备，未授权时用浏览器序号标签）；无设备/失败均有空态或 Retry。
  - 麦克风权限：来自 Permissions API（granted/denied/prompt/unknown/unavailable），`Request access` 调用 `getUserMedia` 并刷新状态；`Open preferences` 明确提示权限由浏览器地址栏站点设置管理。
  - 麦克风测试：`testVoiceInputDevice` 通过 `getUserMedia` + `AnalyserNode` 采样 ~1.5s 计算真实 rms/peak，`MediaRecorder` 生成真实回放音频（`data:` URL），电平条实时反映真实输入，失败显示 `microphoneErrorMessage` 映射后的错误；测试按钮在设备加载中/测试中禁用并带原版提示 `Input devices are still loading.` / `A microphone test is already running.`；回放失败提示 `Recording playback unavailable. The recording could not be played.`。语言选择不再显示原版不存在的静态警告行。
- `VoiceControlPanel`：浏览器不支持 SpeechRecognition 时立即提示 `VOICE_UNSUPPORTED_COPY`；支持时申请真实麦克风电平监控，识别到的最终文本经 `voice_transcribe` 写入历史；DOM 目标按可访问名称匹配点击，危险动词先确认，无匹配/停止均有提示；20s 倒计时与 trace 保留。`data-dots` 在非 `result` 阶段存在，`thinking` 阶段同样渲染三点；`no-match/dropped/stopped/refused` 使用 `text-muted`。
- `DispatchPanel`：无 coordinator 时显示原版文案 `Open My Copilot or a Project to view its sessions here.` 且不渲染表单/digest；有 coordinator 时 DOM 顺序为 header → 说明 → DispatchVoice → Coordinator → form → notice → error → 确认区 → Live digest（含错误提示位置与原版一致）；`Ask Dispatch` 禁用原因依次为 `Confirm or cancel the proposed action first.` / `Dispatch is working.` / `Enter a Dispatch message first.`；`reply` → `No action proposed. Try naming the action and its target.`；`get_digest` 直接显示 `The live digest is shown below.`；`send_to_coordinator` 确认文案 `Send to <coordinator>: <text>`，确认后调 `dispatch_send_to_coordinator`，失败提示追加 `Check the conversation before confirming again.`；`navigate` 经 react-router `UNSAFE_NavigationContext.navigator.push`（或 `onNavigatePath`/`window.location.assign`）实际跳转；`answer_pending`/`open` 无宿主回调时报错而不是假装成功。
- `DispatchVoice`：需选 provider + GPT Live model ID（超过 128 字节提示 `Use a GPT Live model ID of 128 bytes or fewer.`）；禁用原因 `Choose an OpenAI provider and enter a GPT Live model ID.`；状态 `Connecting/Listening/Processing/Speaking` 通过 `useAnnounce` 播报 `Connecting to Dispatch voice.` / `Dispatch voice connected.`；`blocked` 时显示 `Enable audio` 并播报 `Playback is blocked. Use Enable audio to hear Dispatch.`；不支持 SpeechRecognition 时提示；采集到的文本经 `voice_transcribe` 写入历史。
- `VoiceInspectorPanel`：展示命令条目列表与选中详情（`Words/Mode/Ended by/Waited/Spoke for/Started/Trace`，`Partial transcripts` 表，以及 `Result/Model/Rule`），空态文案为 `No voice commands yet`；复制摘要/完整记录调用系统剪贴板并弹出原版 `Copied` / `Could not copy` toast。

## 6. 验证

- `npx tsc --noEmit -p shared/tsconfig.json`（`domain/voice.ts` 无报错）
- `npx tsc --noEmit -p backend/tsconfig.json`（`commands/voice.ts` 无报错）
- `npx tsc --noEmit -p frontend/tsconfig.json`（`stores/voiceStore.ts`、`features/voice/**` 无报错）
- 冒烟：`node node_modules/tsx/dist/cli.mjs backend/.smoke-voice.mts`（临时脚本，以 `CommandRegistry` + 内存 SQLite 调用 `registerCommands`，断言：无假模型/假设备/假历史、浏览器专用命令明确报错、真实转写文本持久化到历史、Dispatch 导航/未匹配/上下文规则、设置持久化、租约与 trace）
