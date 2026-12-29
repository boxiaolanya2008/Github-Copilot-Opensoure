# features/invertocat

Invertocat 吉祥物画布，对应原版 `InvertocatCanvas-*`（原实现为 WebGL/GLB 3D 场景）。本项目用纯 SVG + CSS 动画做轻量还原，保留原版根布局 `relative h-full w-full`、交互语义与颜色变量，不引入 3D 依赖。

## 导出

- `InvertocatCanvas`（同时为默认导出）：props `{ celebrating?, overImage?, foregroundColor?, hoverForegroundColor?, darkMode?, className? }`。
- 动画状态：`idle`（呼吸浮动、触手/耳朵/眨眼）、`typing`（监听页面输入框/可编辑区域按键，手臂打字摆动、身体轻跳）、`happy`（`celebrating` 或点击吉祥物触发跳跃、挥手与星光）。
- 指针悬停时瞳孔跟随指针偏移；开启 `prefers-reduced-motion` 时禁用全部动画。

## 样式

动画关键帧内联在组件的 `<style>` 中（同原版 pptx 光标关键帧做法），不使用自建 CSS 文件；前景色默认取原版变量 `--fgColor-default`，星光取 `--fgColor-attention`。
