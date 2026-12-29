# 51 — 原生文件夹选择器（`pick_local_folder` + 前端 Open folder 接入）

第三轮（R3）新增：在 `workspacePicker` 的 `Open folder` 入口调用操作系统原生的文件夹选择对话框
（Windows `FolderBrowserDialog` / macOS `osascript` / Linux `zenity`，失败回退 `kdialog`），失败时回退到后端目录浏览
（`workspaces.pickDirectory`）。后端模块见 `docs/subsystems/50-folder-picker.md`，前端选择器见
`frontend/src/features/workspacePicker/README.md`，工作区整体见 `docs/research/11-workspaces.md`。

## 1. 背景

原有 `Open folder` 只使用后端 `workspaces.pickDirectory` 列目录 + 手输路径的网页式浏览器，缺少原版桌面应用的
"弹出系统文件夹对话框"体验。本次新增一个后端命令 `pick_local_folder`：由后端进程启动对应平台的原生对话框，
返回用户选中的绝对路径；前端在工作区选择器的 `Open folder` 行优先走原生对话框，原生对话框不可用/失败时回退
到网页目录浏览器（仍可手输绝对路径并打开）。

## 2. 命令契约

- 命令名：`pick_local_folder`；共享常量 `WORKSPACE_PICK_LOCAL_FOLDER_COMMAND = 'pick_local_folder'`
  （`shared/src/domain/workspaces.ts`）。后端注册在 `backend/src/commands/folderPicker.ts`，由 `backend/src/index.ts`
  按文件名自动加载。
- 参数：`{ title?: string, initialPath?: string }`（后端同时兼容 `initial_path`）。
- 响应：`{ path: string | null, cancelled: boolean, error?: string }`
  - 选中：`{ path: "<绝对路径>", cancelled: false }`
  - 用户取消：`{ path: null, cancelled: true }`
  - 失败（非零退出、启动失败、超时、平台不支持）：`{ path: null, cancelled: false, error: "..." }`，命令不抛异常。
- 前端 `pickLocalFolder({ title?, initialPath? })`（`frontend/src/features/workspacePicker/api.ts`）不设置客户端超时
  （`timeoutMs: 0`），因为原生对话框可能长时间保持打开；响应归一化为 `WorkspacePickLocalFolderResult`，
  `path === null` 且无 `error` 时视为取消。

## 3. 平台实现（`backend/src/workspace/folderPicker.ts`）

入口：`pickFolder(options?)`（可注入 `platform`、`spawnImpl`、`timeoutMs`）与
`buildFolderPickerLaunches(options, platform)`（返回待执行的启动描述数组，便于测试）。

| 平台 | 启动方式 | 取消识别 | 备注 |
|---|---|---|---|
| Windows (`win32`) | `powershell.exe -NoProfile -NonInteractive -STA -WindowStyle Hidden -Command <script>` | 退出码 0 且 stdout 为空 | 脚本 `Add-Type -AssemblyName System.Windows.Forms`，创建 `System.Windows.Forms.FolderBrowserDialog`；`Description` 取标题、`UseDescriptionForTitle = $true`、置于 `TopMost` 且不显示任务栏的隐藏 owner `Form` 上；`[Console]::OutputEncoding = [System.Text.Encoding]::UTF8` 保证中文路径输出；选中路径写到 stdout |
| macOS (`darwin`) | `osascript -e 'POSIX path of (choose folder with prompt "<title>" [default location POSIX file "<initial>"])'` | 退出码 1 且 stderr 匹配 `User canceled` / `cancelled` / `(-128)` | 结果末尾 `/` 去除；`title` 与 `initialPath` 先去除换行并转义 `\` 与 `"` |
| Linux (`linux`) | 先 `zenity --file-selection --directory --title <title> [--filename <initial>/]`；`ENOENT`/`EACCES` 时回退 `kdialog --getexistingdirectory <initial 或 home> --title <title>` | 退出码 1 且 stdout 为空且无 stderr | 初始路径补尾部 `/` |
| 其他平台 | — | — | 返回 `{ path: null, cancelled: false, error: "Folder picker is not supported on platform: <p>" }` |

通用行为（`runLaunch`）：

- 全部通过 `spawn(command, args[], { shell: false, stdio: ['ignore','pipe','pipe'] })` 参数数组启动，不拼接 shell 命令。
- Windows 的标题与初始目录经环境变量 `COPILOT_FOLDER_PICKER_TITLE` / `COPILOT_FOLDER_PICKER_INITIAL` 传入，
  PowerShell 脚本内容为常量，用户输入不进入脚本文本；`windowsHide: true`。
- 默认标题 `Select a folder`；默认超时 5 分钟，超时后 `kill()` 子进程并返回 error。
- stdout 去除 UTF-8 BOM 与尾部换行，并按平台去除尾部路径分隔符；`settle` 单次结算避免与 close/error 竞态。
- 启动抛错或 `error` 事件为 `ENOENT`/`EACCES` 且存在下一个候选（Linux的 zenity → kdialog）时自动回退。

## 4. 前端接入与回退

### 4.1 API 与 Hook

- `pickLocalFolder(params)`：调用 `pick_local_folder`，归一化响应（见第 2 节）。
- `useFolderPicker({ onPicked, onFallback, title?, initialPath? })`（`frontend/src/features/workspacePicker/useFolderPicker.ts`）
  返回 `{ picking, opening, busy, error, pickFolder, clearError }`：
  1. `pickFolder()` 防重入（`busyRef`）；`picking = true`，调用 `pickLocalFolder({ title, initialPath })`。
  2. RPC 抛错 → 置 `error = folderPickerUnavailable`，调用 `onFallback()`（打开目录浏览视图）。
  3. 返回 `error` → 同上回退；返回 `cancelled` 或无 `path` → 静默结束，不报错。
  4. 选中路径 → `opening = true`，调用 `onPicked(path)`（复用既有 `handleOpenFolder` → `workspaces.open({ path })`）；
     失败时把错误写入 `error`。
  5. `busy = picking || opening`，用于禁用按钮并阻止重复弹窗；`clearError()` 在打开菜单或离开目录视图时清理错误。

### 4.2 接入位置

`frontend/src/features/workspacePicker/WorkspacePicker.tsx` 的 `Open folder` 行：

- 初始 `onSelect={() => void folderPicker.pickFolder()}`，`title = STRINGS.selectFolderTitle`（`Select a folder`），
  `initialPath = dirInput || dirListing?.path || undefined`。
- `onPicked: (path) => handleOpenFolder(path)` 打开本地工作区并刷新列表/选中。
- `onFallback: openFolderView`：切到 `folder` 视图，由 `pickDirectoryListing`（`workspaces.pickDirectory`）列出根目录、
  上级目录与子目录，支持手输绝对路径点 `Open`；这是原生对话框不可用（非桌面环境、缺少 zenity/kdialog、RPC 失败）
  时的回退路径。
- 取消原生对话框不切换视图、不报错。
- 文案新增：`selectFolderTitle: 'Select a folder'`、`openingFolder: 'Opening folder…'`、
  `folderPickerUnavailable: 'Could not open the system folder picker. Choose a folder below instead.'`、
  `folderPickerCancelledHint: 'No folder selected.'`。

### 4.3 与既有目录浏览的关系

| 命令 | 作用 | 使用方 |
|---|---|---|
| `pick_local_folder` | 弹出操作系统原生文件夹对话框，返回选中路径 | 工作区选择器 `Open folder`（首选） |
| `workspaces.pickDirectory` | 返回 `{ path, parent, roots, directories }` 目录列表 | 原生对话框回退视图、`OpenFolderDialog` |
| `workspaces.open` | 以 `{ path }` 或 `{ repoFullName, branch }` 创建/打开工作区 | 两条路径最终都会调用 |

## 5. 安全与健壮性

- 无 shell 字符串拼接（`shell: false` + 参数数组）；macOS 输入转义引号/反斜杠/换行；Windows 输入走环境变量。
- 命令只负责"选择路径"，不做文件系统写入；路径随后经 `workspaces.open` 校验存在性与是否为目录。
- 超时、子进程启动失败、平台不支持均返回结构化 `error`，不崩溃、不悬挂 Promise。
- 测试通过注入 fake `spawnImpl` 覆盖各平台启动参数、stdout 解析、取消、错误、超时与 Linux 回退，不弹出真实窗口。

## 6. 验收步骤

1. 后端：`npx tsc --noEmit -p backend/tsconfig.json`；`npx vitest run backend/test/folder-picker.test.ts`。
2. 前端：`npx tsc --noEmit -p frontend/tsconfig.json`；`npm test -- workspacePicker`（如有）。
3. 手工（Windows）：启动应用并打开 `/new` 的工作区选择器，点击 `Open folder` 弹出系统文件夹对话框；选择一个文件夹后
   工作区被打开并出现在列表；取消对话框无报错且停留在选择器。
4. 手工（回退）：在无原生对话框环境（或临时让 `pick_local_folder` 返回 `error`）点击 `Open folder`，自动进入
   `Folders` 目录浏览视图并显示 `Could not open the system folder picker. Choose a folder below instead.`，
   仍可通过目录列表或手输绝对路径打开文件夹。
5. 安全自查：标题/初始路径含引号、换行或 `& | ;` 等字符时不会执行额外命令，仅作为对话框标题/初始目录处理。
