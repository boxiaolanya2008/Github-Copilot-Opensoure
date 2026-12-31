# Copilot 桌面端

基于 React + Vite 前端、Node.js WebSocket 后端（SQLite 存储）与 Electron 桌面壳构建的 GitHub Copilot 桌面应用还原版本。

![首页](docs/screenshots/home.png)

## 界面截图

### 对话与工具
![对话](docs/screenshots/chat.png)

### 输入栏、模型与上下文
![状态栏菜单](docs/screenshots/status-bar-menu.png)
![上下文用量](docs/screenshots/context-popover.png)
![模式菜单](docs/screenshots/mode-menu.png)

### 登录、模型供应商与设置
![登录](docs/screenshots/signin.png)
![模型目录](docs/screenshots/model-catalog.png)
![设置](docs/screenshots/settings.png)

### 侧栏菜单与 Pull requests
![会话菜单](docs/screenshots/session-menu.png)
![Pull requests](docs/screenshots/pulls.png)

## 安装与运行

前往 [Releases](https://github.com/boxiaolanya2008/github-app-opensoure/releases) 下载安装包（Windows `.exe` / `.msi`、macOS、Linux）并运行。首次启动使用 GitHub 设备码登录，然后在「设置 → 模型供应商」中添加模型供应商即可对话。

从源码运行：

```bash
npm install
npm start        # 桌面端（必要时先构建前端，再启动后端 + Electron 窗口）
npm run dev      # 开发模式（Vite 热更新）
```

English documentation: [README.md](./README.md)
