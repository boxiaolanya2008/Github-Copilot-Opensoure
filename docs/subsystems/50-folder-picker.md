# Subsystem 50 · 原生文件夹选择器（R3-08）

## 1. 职责与文件

| 路径 | 职责 |
|---|---|
| `backend/src/workspace/folderPicker.ts` | 跨平台原生文件夹选择：`pickFolder(options?)` 与 `buildFolderPickerLaunches(options, platform)` |
| `backend/src/commands/folderPicker.ts` | 注册 `pick_local_folder` 命令（`backend/src/index.ts` 按文件名自动加载） |
| `backend/test/folder-picker.test.ts` | 注入 fake spawn 的命令构建、输出解析、取消/错误/超时/回退与命令注册测试（不弹真实窗口） |

## 2. 命令 `pick_local_folder`

- 参数：`{ title?: string; initialPath?: string }`，兼容 `initial_path`。
- 响应：`{ path: string | null; cancelled: boolean; error?: string }`。
  - 选中：`{ path: "<绝对路径>", cancelled: false }`。
  - 用户取消：`{ path: null, cancelled: true }`。
  - 失败（非零退出、启动失败、超时、平台不支持）：`{ path: null, cancelled: false, error: "..." }`，不抛异常。
- 与 `workspaces.pick_directory` / `pick_workspace_directory`（`backend/src/workspace/fs.ts` 的 `pickDirectory` 目录列表）互补：后者返回后端列目录，本命令弹出操作系统官方文件夹选择对话框。

## 3. 平台实现

| 平台 | 命令 | 说明 |
|---|---|---|
| Windows (`win32`) | `powershell.exe -NoProfile -NonInteractive -STA -WindowStyle Hidden -Command <script>` | `Add-Type -AssemblyName System.Windows.Forms` 后创建 `System.Windows.Forms.FolderBrowserDialog`，`Description` 默认 `"Select a folder"`，`UseDescriptionForTitle = $true`，置于 `TopMost` 的隐藏 owner `Form` 上；`[Console]::OutputEncoding = UTF8` 保证中文路径输出；选中路径写入 stdout，取消不输出（退出码 0） |
| macOS (`darwin`) | `osascript -e 'POSIX path of (choose folder with prompt "..." [default location POSIX file "..."])'` | 用户取消（退出码 1，stderr 含 `User canceled`/`-128`）识别为 `cancelled: true`；结果末尾 `/` 去除 |
| Linux (`linux`) | 先 `zenity --file-selection --directory --title <title> [--filename <initial>/]`，ENOENT/EACCES 时回退 `kdialog --getexistingdirectory <initial> --title <title>` | 退出码 1 且无输出视为取消 |

其他平台返回 `{ path: null, cancelled: false, error: "Folder picker is not supported on platform: <p>" }`。

## 4. 安全与健壮性

- 全部通过 `spawn(command, args[], { shell: false })` 参数数组启动，不拼接 shell 字符串，不存在 shell 注入面。
- Windows 的标题与初始目录通过环境变量 `COPILOT_FOLDER_PICKER_TITLE` / `COPILOT_FOLDER_PICKER_INITIAL` 传入，PowerShell 脚本是常量，用户输入从不进入脚本文本。
- macOS 输入先去除换行并转义 `\` 与 `"` 后嵌入 AppleScript 字符串字面量。
- 超时默认 5 分钟（`timeoutMs` 可覆盖）：超时后 `kill()` 子进程并返回 error；`settle` 单次结算避免竞态。
- 可用 `options.spawnImpl` 注入 spawn，便于测试或无窗口环境。

## 5. 验证

```bash
npx tsc --noEmit -p backend/tsconfig.json
npx vitest run backend/test/folder-picker.test.ts
```
