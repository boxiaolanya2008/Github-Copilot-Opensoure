# 子系统 21：语音（Voice）与 Dispatch

## 1. 职责

语音听写与语音控制的共享契约、命令后端持久化、React 状态层与界面：
- Voice dictation 设置（模型目录、听写语言、输入设备、麦克风测试、录音模式、快捷键）
- Voice control 浮层（`VoiceControlPanel`）与命令执行（浏览器 `SpeechRecognition` 优先，否则 RPC 模拟）
- Copilot Dispatch 弹窗（`DispatchPanel`）与其语音面板（`DispatchVoice`）
- 调试面板 `VoiceInspectorPanel`

## 2. 文件

| 文件 | 说明 |
|---|---|
| `shared/src/domain/voice.ts` | 语音/Dispatch 类型、RPC 名常量、事件名、设置默认值、模型目录、32 种听写语言、模型体积/名称格式化 |
| `backend/src/commands/voice.ts` | 全部语音/Dispatch RPC 命令；SQLite kv 持久化设置/模型/历史/trace/消息；广播 `voice_state`、`dispatch_state` |
| `frontend/src/stores/voiceStore.ts` | `createStore` 状态：设置（localStorage 持久化 + 后端同步）、模型/下载/切换/删除、设备、语言、录音会话、控制浮层状态、Dispatch 状态 |
| `frontend/src/features/voice/voiceService.ts` | WS RPC 封装（带本地模拟 fallback）、浏览器 SpeechRecognition 适配 |
| `frontend/src/features/voice/VoiceControlPanel.tsx` | 语音控制浮层：全局快捷键（push-to-talk/双击驻留）、pill 状态文案、DOM 目标点击与危险动作确认、20s 倒计时 |
| `frontend/src/features/voice/VoiceSettingsSection.tsx` | 原版 Voice dictation 设置分区 |
| `frontend/src/features/voice/VoiceShortcutEditor.tsx` | 快捷键录制/重置 |
| `frontend/src/features/voice/DispatchPanel.tsx` | Dispatch 弹窗：Coordinator、Live digest、回复预览、Newest results、消息输入与动作确认 |
| `frontend/src/features/voice/DispatchVoice.tsx` | Dispatch voice（GPT Live 语音）面板 |
| `frontend/src/features/voice/VoiceInspectorPanel.tsx` | 语音命令调试检查器 |
| `frontend/src/features/voice/voiceDecision.ts` | `data-voice-decision` / `data-voice-request` 属性读写 |
| `frontend/src/features/voice/voiceDock.ts` | 浮层停靠布局计算（`data-voice-dock`） |
| `frontend/src/features/voice/voiceIntro.ts` | intro/示例文案常量 |
| `frontend/src/features/voice/index.ts` | 导出 `VoiceControlPanel`、`DispatchPanel`、`DispatchVoice`、`VoiceSettingsSection`、`VoiceInspectorPanel`、`VoiceShortcutEditor` 及工具 |

## 3. 线协议

请求帧复用 flat envelope：`{ type, request_id, ...params }`。

### 3.1 语音命令

| 命令 | 参数 | 返回 |
|---|---|---|
| `is_voice_supported` | — | `true` |
| `list_voice_transcription_models` | — | `VoiceModel[]` |
| `download_voice_transcription_model` | `{modelId}` | `{modelId,isDownloaded:true}` |
| `delete_voice_transcription_model` | `{modelId}` | `{modelId,isDownloaded:false}` |
| `list_voice_input_devices` | — | `VoiceInputDevice[]` |
| `test_voice_input_device` | `{inputDeviceId}` | `VoiceDeviceTestResult` |
| `voice_microphone_status` | — | `'granted'` |
| `request_voice_microphone_access` | — | `'granted'` |
| `open_voice_microphone_preferences` | — | `{ok:true}` |
| `list_voice_keyboard_languages` | — | 语言代码数组 |
| `start_voice_transcription_session` | `VoiceSessionStartParams` | `VoiceSessionStartResult` |
| `stop_voice_transcription_session` | `{sessionId?}` | `{sessionId,stopped:true}` |
| `get_voice_settings` | — | `{settings, models, state}` |
| `set_voice_settings` | `Partial<VoiceSettingsSnapshot>` | `{settings}` |
| `voice_history`（别名） | — | `VoiceHistoryEntry[]` |
| `voice_list_models`（别名） | — | `VoiceModel[]` |

### 3.2 别名兜底

`voice_start_session` → `start_voice_transcription_session`；`voice_stop_session` → `stop_voice_transcription_session`；`voice_transcribe` `{sessionId?, text?, durationMs?}` → `{text,isFinal,modelAlias,language}`（有文本时写入 history 并广播 `voice_state`）。

### 3.3 语音控制

| 命令 | 参数 | 返回 |
|---|---|---|
| `voice_control_decide` | `{request}` | `{kind:'answered'|'none'|'failed', model, reply, answer?, failure?}` |
| `voice_control_warm_decide` | — | `{warmed:true}` |
| `voice_control_append_trace` | `{line}` | `{ok:boolean}`（最多保留 200 行） |
| `voice_control` | — | 当前 `VoiceStateSnapshot` 并广播 `voice_state` |

### 3.4 Dispatch

| 命令 | 参数 | 返回 |
|---|---|---|
| `dispatch_decide` / `voice_decision` | `{coordinatorId,text,context}` | `DispatchAction` |
| `dispatch_send_to_coordinator` | `{coordinatorId,text}` | `{id,coordinatorId,text,sentAt}` |
| `dispatch_voice_claim_microphone` | — | `{leaseId,owner:'dispatch',active,expiresAt,granted}` |
| `dispatch_voice_release_microphone` | `{leaseId?}` | `{released:true}` |
| `dispatch_voice_lease_status` | — | `DispatchVoiceLease` |
| `dispatch_voice_create_session` | `{providerId,modelId}` | `DispatchVoiceSession` |
| `session_dispatch_state` | 任意 | `{ok:true}` 并广播 `session_dispatch_state` |
| `get_main_session_transcript` / `main_session_transcript` | — | 主会话转录记录 |

`dispatch_decide` 的确定性规则（本地模拟与后端一致）：`stop` → `{tool:'stop'}`；`digest`/`what's running` → `{tool:'get_digest'}`；`switch to <coordinator>` → `retarget`；`open <session>` → `open`；`choose <answerable>` → `answer_pending`；其他文本 → `send_to_coordinator`。文本为空或超过 4 KiB 报错 `Enter a nonempty Dispatch message of at most 4 KiB.`。

### 3.5 服务端事件

| 事件 | 载荷 |
|---|---|
| `voice_state` | `{type:'voice_state', reason, supported, available, recording, recordingMode, sessionId, owner, modelAlias, inputDeviceId, activeDownload, updatedAt}` |
| `dispatch_state` | `{type:'dispatch_state', reason, messages, lease}` |
| `voice-transcription-event` / `voice-input-level` | 前端订阅（转录 partial/final 与音量） |
| `session_dispatch_state` | 透传参数 |

## 4. 持久化（SQLite `kv` 表）

| key | 内容 |
|---|---|
| `voice.settings` | `VoiceSettingsSnapshot`（recordingMode/pauseMedia/dictationLanguage/model/inputDevice/shortcut） |
| `voice.models` | `VoiceModel[]` |
| `voice.history` | `VoiceHistoryEntry[]`（最多 200 条） |
| `voice.trace` | 语音控制 trace 行（最多 200 条） |
| `voice.dispatch_messages` | Dispatch 发给 coordinator 的消息（最多 200 条） |
| `voice.main_transcript` | 主会话转录条目 |

默认值：`recordingMode='push_to_talk'`、`dictationLanguage='auto'`、`pauseMedia=false`、`model='nemotron-speech-streaming-en-0.6b'`、`inputDevice='default'`、快捷键 Windows/Linux `ctrl+Space`、mac `alt+Space`。模型目录：`nemotron-speech-streaming-en-0.6b`（Nemotron 3 (English)，已下载）与 `nemotron-3.5-asr-streaming-0.6b`（Nemotron 3.5 (Multilingual)，未下载）。

## 5. 前端行为

- 挂载时 `hydrateVoiceStore()` 订阅服务端事件并拉取 `is_voice_supported`、模型、设备、语言、历史与 `get_voice_settings`；WS 不可用时 `voiceService` 退回本地模拟数据（模型目录、默认设备、授予麦克风、本地会话与本地 Dispatch 决策）。
- `VoiceControlPanel`：全局快捷键按住说话、轻点（<300ms）驻留、再按停止；转录文本优先走浏览器 `SpeechRecognition`，否则调用 `voice_transcribe`；对可见可交互元素按可访问名称匹配并点击，危险动词（delete/remove/merge/close/send 等）先进入 `confirm` 等待 `yes`；20s 无操作进入 `closing-soon` 倒计时，再 20s 停止；所有动作记录 trace。
- `VoiceSettingsSection`：模型单选（未下载则下载并切换）、删除、听写语言下拉（Suggested/Other languages）、输入设备、麦克风测试（电平条 50/83 阈值配色 + 录制回放）、Push to talk 开关、Pause media 开关、快捷键录制/重置。
- `DispatchPanel`：Coordinator 选择、Live digest 统计与列表、权限提示入口、最新回复预览、Newest results、消息提交生成动作提案，`Yes, confirm`/`Cancel` 确认后执行；Escape 关闭。
- `DispatchVoice`：OpenAI provider 与 GPT Live model ID 表单，模型 ID 上限 128 字节；无 provider 时显示 `Add an OpenAI API key in Settings → Model providers to start voice.`；启动时申请麦克风租约并创建会话。
- `VoiceInspectorPanel`：展示命令条目列表与选中详情（Heard/Mode/Ended by/Waited/Duration/Started/Result/Model/Rule/partials 表格），空态文案与原版一致。

## 6. 验证

- `npx tsc --noEmit -p shared/tsconfig.json`（关注 `domain/voice.ts` 无报错）
- `npx tsc --noEmit -p backend/tsconfig.json`（关注 `commands/voice.ts` 无报错）
- `npx tsc --noEmit -p frontend/tsconfig.json`（关注 `stores/voiceStore.ts`、`features/voice/**` 无报错）
- 冒烟：直接以 `CommandRegistry` + 内存 SQLite 调用 `registerCommands`，验证支持检查、模型列表/下载/删除、会话开始/转录/停止、历史、设备测试、Dispatch 决策/发送/租约、语音控制决策与 `voice_state` 广播。
