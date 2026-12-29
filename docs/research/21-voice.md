# R21 调研：语音与 Dispatch

来源目录 `github-app-no-soure/files/github-exe-extracted/assets/`（只读数据）。

## 1. 源切片清单

| 源文件 | 提取内容 |
|---|---|
| `VoiceControlRuntime-BzMeiMRA.js` | 语音控制浮层 runtime：状态机 `pressed/released/closing-soon/confirm/stopped`、快捷键 hold/tap 语义、DOM 属性 `data-voice-pill` / `data-voice-pill[data-shown]` / `data-phase` / `data-voice-control-*`、文案 `Listening for commands`、`Stops listening in 20 seconds. Say a command to keep it open.`、`Stopped listening`、`Voice control needs the desktop app window.`、`Another voice recording is already running.` |
| `voiceIntroScript-qkpO3xVM.js` + `.css` | 浮层 pill/glow/edge 样式（CSS Modules 哈希类名 `_glass_17rp4_12`、`_pill_17rp4_65`、`_pillContent_17rp4_98`、`_dots_17rp4_118`、`_glow_17rp4_169` 等），由 `frontend/src/styles/original/voice-intro.css`（T02 重命名，原 `voiceIntroScript-QKHT4vGL.css`）导入；intro 示例文案与 WebGL glow 着色器 |
| `VoiceModeSettingsView-BEJDcmUZ.js` | 设置页 Voice dictation 分区：模型列表/下载/删除/切换、Dictation language、Input device、Microphone permissions、Test microphone、Push to talk、Pause media、Shortcut |
| `voiceShortcutEditor-DTkuPfEk.js` | 快捷键录制：`Press shortcut…`、`Use at least one modifier key with the shortcut.`、`Voice dictation shortcut set to ${n}.`、`Reset to default`、Esc 取消 |
| `DispatchPanel-NFHYYaM_.js` | Dispatch 弹窗：`Copilot Dispatch`、Coordinator 选择、Live digest、Latest coordinator reply preview、Newest results、Dispatch message/`Ask Dispatch`、确认动作 `Yes, confirm`/`Cancel`、`Dispatch is working…` |
| `DispatchVoice-CNeqr2mJ.js` | Dispatch voice 面板：`OpenAI provider`、`GPT Live model ID`、`Dispatch voice`、`Enable audio`、`You:` / `Dispatch:`、状态 `Connecting/Listening/Processing/Speaking` |
| `VoiceInspectorPanel-B4rqYsoz.js` | 调试面板：`Voice inspector`、`Voice commands, newest first`、`No voice commands yet`、列 `Heard/Screen/Model/Rule/Result`、`Copy all summaries`/`Copy all records`/`Clear` |
| `voiceSessionStore-D1K5rZzB.js` | 麦克风租约状态：owner `control/dispatch/composer/shortcut`、`dispatch_voice` 特性开关门控 |
| `voiceTranscriptionSession-D7wGTW1_.js` | 转录会话：分段去重、时间轴合并、`voice-transcription-event` 部分/最终结果 |
| `voiceStatus-D25wYDcs.js` | 状态种类集合：`idle/closing-soon/pressed/confirm/countdown/offer/no-match/dropped/stopped/refused`、`Listening`、`Pressed ${e}` |
| `voiceState-DW7wQTTt.js` | 运行态快照 `{available, recording, recordingMode}`、`voice.recordingMode` 设置 |
| `voiceModeStore-DiYSWE9P.js` | `isCapturingShortcut` 标志 |
| `voiceToastActions-BQbgaStT.js` | `Open Voice settings`（`openSettings('voice','voice-mode-models')`）、`Open System Settings` |
| `voiceDecision-CaJ6rEpy.js` | 决策 DOM 属性 `data-voice-decision`（`allow-once/deny/standing/pick`）、`data-voice-request` |
| `voiceDock-DrjYBdmt.js` | 浮层停靠计算：`data-voice-dock=pane/floor/footer/side`、常量 8/18/16、最大宽度 460 |
| `voiceModeFormatters-D78Qt_VS.js` | 模型体积格式化 `>=1024 → x GB`，否则 `x MB` |
| `voiceModelCatalogError-DXSyqRud.js` | 模型目录错误文案（组织网络限制） |
| `useVoiceInputDevices-CPmpWdNP.js` | 输入设备默认项 `System default`、加载错误 `Audio input devices could not be loaded.` |
| `useVoiceDictationLanguageAvailable-CQVXk1R2.js` | 模型可用性判定（已下载且支持多语言） |
| `store-BUnuLOjE.js` | 设置 schema 默认值：`voice.recordingMode` 默认 `push_to_talk`、`voice.dictationLanguage` 默认 `auto`、`voice.pauseMedia` 默认 `false`、`voice.model` 默认 `nemotron-speech-streaming-en-0.6b`、`voice.inputDevice` 默认 `default`、默认快捷键 `ctrl+Space`（mac `alt+Space`）、32 种听写语言列表、模型别名常量 `nemotron-speech-streaming-en-0.6b` / `nemotron-3.5-asr-streaming-0.6b` |
| `run-DkIZtJt9.js` | 后端 RPC 调用点与响应字段（模型、设备、麦克风状态、转录会话等） |
| `settingsSections-BTvW3YLw.js` | Voice dictation 设置分区元数据（id/title/description） |

## 2. 原版 RPC 命令（grep 自 bundle）

| 命令 | 参数 | 返回 |
|---|---|---|
| `is_voice_supported` | — | boolean |
| `list_voice_transcription_models` | — | `VoiceModel[]`（`id/alias/displayName/fileSizeMb/isDownloaded/isLoaded`） |
| `download_voice_transcription_model` | `{modelId}` | 标记下载完成 |
| `delete_voice_transcription_model` | `{modelId}` | 删除模型 |
| `list_voice_input_devices` | — | `{id,label,isDefault}[]` |
| `test_voice_input_device` | `{inputDeviceId}` | `{inputDeviceId,inputDeviceLabel,sampleRate,channels,sampleFormat,samples,rms,peak,signalDetected,audioDataUrl}` |
| `voice_microphone_status` / `request_voice_microphone_access` | — | `granted` 等状态 |
| `open_voice_microphone_preferences` | — | ok |
| `list_voice_keyboard_languages` | — | 语言代码列表 |
| `start_voice_transcription_session` | `{modelAlias,language,inputDeviceId,sampleRate,channels,bitsPerSample,pauseMedia}` | 会话（sessionId） |
| `stop_voice_transcription_session` | `{sessionId}` | 停止结果 |
| `voice_control_decide` / `voice_control_warm_decide` / `voice_control_append_trace` | `{request}` / — / `{line}` | 决策 / 预热 / 记录 trace |
| `dispatch_decide` | `{coordinatorId,text,context}` | `send_to_coordinator` / `retarget` / `open` / `answer_pending` / `get_digest` / `reply` / `stop` |
| `dispatch_send_to_coordinator` | `{coordinatorId,text}` | 发送结果 |
| `dispatch_voice_claim_microphone` / `dispatch_voice_release_microphone` / `dispatch_voice_lease_status` / `dispatch_voice_create_session` | 租约/会话参数 | 租约/会话 |
| `session_dispatch_state` | session/request/generation | 服务端事件 |
| `get_main_session_transcript` / `main_session_transcript` | — | 主会话转录 |

原版全局监听事件：`voice-transcription-event`、`voice-input-level`（bundle 中为 Tauri event 名）；重建版统一经 WS 事件 `voice_state`、`voice-transcription-event`、`voice-input-level`、`dispatch_state` 广播。
协议补充（契约兜底别名）：`voice_start_session`、`voice_stop_session`、`voice_transcribe`、`voice_list_models`、`voice_history`、`get_voice_settings`、`set_voice_settings`。

## 3. 关键文案（逐字来自 bundle）

- `Listening for commands` / `Stopped listening` / `Stops listening in 20 seconds. Say a command to keep it open.` / `No match. Hold the key and try again.`
- `Hold … while you speak. To keep listening, tap it instead, and tap again to stop.`（intro）
- `Voice control needs the desktop app window.` / `Another voice recording is already running.`
- `Voice dictation` / `Voice dictation isn't supported on this platform. It runs on Apple silicon Macs, Windows, and Linux.`
- `Transcription models` / `Choose an English-only or multilingual model for private, on-device transcription.`
- `Installed` / `Not installed` / `Downloading N%` / `Delete ${name}` / `Download ${name}` / `Download` / `Delete`
- `A voice model is being deleted.` / `A voice model is downloading or switching.` / `Stop Voice dictation before changing models.`
- `Checking model availability...` / `No supported Voice dictation models are available in the Foundry Local catalog.`
- `Dictation language` / `Choose a language or use Auto to detect it. Applies to your next recording.` / `Auto` / `Suggested` / `Other languages` / `No matching languages` / `Search languages...`
- `Input device` / `Choose which microphone Voice dictation should use when recording.` / `System default` / `Detecting input devices…` / `Voice dictation will use the system default microphone.`
- `Microphone permissions` / `Allow desktop apps to access your microphone in Settings.` / `Learn more` / `Open preferences`
- `Test microphone` / `Check microphone input and play back a short recording.` / `Record a short local sample to check whether Voice dictation can hear the selected input.` / `Listening to your microphone…` / `Microphone detected. Your input level looks good.` / `The selected microphone could not be tested.` / `Test mic` / `Test again` / `Play recording` / `Stop playback` / `Recording playback unavailable`
- `Push to talk` / `Hold the shortcut to record. Release to stop and transcribe.` / `Pause media during voice dictation` / `Pause playing media while voice dictation records and resume it afterward.`
- `Shortcut` / `Keyboard shortcut to activate voice transcription.` / `Press shortcut…` / `Reset to default` / `Use at least one modifier key with the shortcut.` / `Voice dictation shortcut set to ${n}.`
- Dispatch：`Copilot Dispatch` / `Close Dispatch` / `See coordinator activity and review proposed actions before they run. Permission prompts stay in their original sessions.` / `Coordinator` / `Select a coordinator` / `Open My Copilot or a Project to view its sessions here.` / `Live digest` / `${running} running · ${blocked} blocked · ${failed} failed` / `${label}: ${status}` / ` · ${pendingIds.length} pending` / `Open original permission prompt` / `Latest coordinator reply preview` / `Read the full reply in the coordinator's conversation.` / `Newest results` / `Dispatch message` / `Ask Dispatch` / `Enter a nonempty Dispatch message of at most 4 KiB.` / `Enter a Dispatch message first.` / `Yes, confirm` / `Cancel` / `Dispatch is working…` / `Dispatch is working.` / `No action proposed. Try naming the action and its target.` / `The live digest is shown below.` / `Sent to the coordinator.` / `Selected the prompt answer.` / `The Dispatch action failed.` / `Copilot Dispatch is not enabled.`
- Dispatch voice：`Dispatch voice` / `Enable audio` / `OpenAI provider` / `Select a provider` / `GPT Live model ID` / `Dispatch sends mic audio to OpenAI using your API key. Voice sessions cannot run commands or respond to permission prompts.` / `Add an OpenAI API key in Settings → Model providers to start voice.` / `Connecting` / `Listening` / `Processing` / `Speaking` / `Connecting to Dispatch voice.` / `Dispatch voice connected.` / `Playback is blocked. Use Enable audio to hear Dispatch.` / `Use a GPT Live model ID of 128 bytes or fewer.` / `You:` / `Dispatch:`
- Inspector：`Voice inspector` / `No voice commands yet` / `Say a command with the voice key. Each one shows here with why it did what it did.` / `Voice commands, newest first` / `Copy all summaries` / `Copy all records` / `Clear` / `Heard` / `Screen` / `Model` / `Rule` / `Result`

## 4. 还原映射

- 原 `VoiceModeSettingsView` → `frontend/src/features/voice/VoiceSettingsSection.tsx`（保留原 section id：`voice-mode-models/language/input-device/recording-behavior/pause-media/shortcut` 与 `data-settings-row`/`data-subsetting-id`）
- 原 `VoiceControlRuntime` → `frontend/src/features/voice/VoiceControlPanel.tsx`（复用 `_glass_17rp4_12`/`_pill_17rp4_65`/`_pillContent_17rp4_98`/`_dots_17rp4_118`/`_dot_17rp4_118`/`_shimmer_17rp4_156`/`_glow_17rp4_169` 原版 CSS 类）
- 原 `DispatchPanel` + `DispatchVoice` → `DispatchPanel.tsx` + `DispatchVoice.tsx`（T24 逐字对齐：说明/空态/占位符/禁用原因/notice/确认区/DOM 顺序；`dispatch_decide` 的 `reply`/`send_to_coordinator` 工具已加入 `DispatchAction` 与前端确认流程；DispatchVoice 增加 `useAnnounce` 播报与 `Enable audio` 按钮）
- 原 `VoiceInspectorPanel` → `VoiceInspectorPanel.tsx`（T24 对齐标题 class、复制按钮 toast、详情 `Words/Mode/Ended by/Waited/Spoke for/Started/Trace` 与 `Partial transcripts` 区域）
- 原 `voiceShortcutEditor` → `VoiceShortcutEditor.tsx`
- 原状态/请求层 → `stores/voiceStore.ts` + `features/voice/voiceService.ts`

## 5. 已知差距

- `voiceIntroScript` 的 3 步引导动画/WebGL glow 着色器未移植，只保留文案模型（`voiceIntro.ts`）与浮层原版 CSS 类（`_glass_17rp4_12` 等）；3 步引导 UI 未渲染。
- `VoiceInspectorPanel` 的拖拽缩放、目标高亮与 Screen/Code match/Model/Rule/Result 分步 trace 渲染未移植（数据模型为简化 entry）；标题/空态/列表/详情文案与复制 toast 已对齐。
- `DispatchPanel` 的 popper 定位、自定义 Listbox 替换为原生 select/固定定位；`dispatch_decide` 由确定性规则模拟原版 LLM 决策，未实现 `send_to_coordinator` 的后端投递（`dispatch_send_to_coordinator` 明确报 `dispatch_coordinator_unavailable`）、`coordinators` 来自传入 props/store（默认空）。
- `DispatchVoice` 未接入 GPT Live WebSocket 传输（后端无该服务），浏览器 SpeechRecognition 采集文本后写入 voice 历史；`Processing/Speaking` 状态与 `Dispatch:` 输出无传输来源，当前不会出现。
- 浏览器无 `SpeechRecognition` 时无法识别，`voice_transcribe` 回显传入文本并写入历史，不做真实语音识别。
