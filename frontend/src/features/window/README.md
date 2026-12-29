# features/window

原生窗口外壳的 React 组件封装，配合 `@/lib/native` 的桌面仿真层工作。

## 导出

- `WindowChrome`（默认导出）：页面根容器，补齐 `html[data-platform]`，初始化缩放与缩放快捷键，
  根据平台渲染 macOS 红绿灯与 Windows 窗口缩放手柄，并同步 Windows 自绘标题栏样式。
- `TitleBar`：可拖动标题栏（`data-tauri-drag-region`、`data-window-header="split"`、Windows caption 预留位）。
- `TrafficLights`：macOS 自定义红绿灯按钮（Close / Minimize / Zoom 与全屏切换），类名、颜色、图标路径与原版一致。
- `ZoomControls`：应用缩放工具组（Zoom out / 百分比 / Zoom in / Reset zoom level）。
- `WindowResizeHandles`：Windows 未最大化时的顶部三向窗口拖拽手柄。

## 依赖

- `@/lib/native`：`isDesktopRuntime`、`getCurrentWindow`、缩放 API、Windows 标题栏同步、窗口焦点订阅等。

## 使用示例

```tsx
import WindowChrome, { TitleBar, ZoomControls } from '@/features/window';

<WindowChrome>
  <TitleBar title="GitHub Copilot" trailing={<ZoomControls />} />
  {/* 应用内容 */}
</WindowChrome>
```
