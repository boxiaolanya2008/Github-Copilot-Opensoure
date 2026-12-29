# features/charts

手绘 SVG 图表组件与内联图表渲染器，无外部依赖，颜色使用原版 CSS 变量或 `currentColor`。

- 入口：`index.tsx`
- `LineChart.tsx`：折线/面积图（含共享坐标轴与布局计算）
- `BarChart.tsx`：分组/堆叠柱状图
- `Sparkline.tsx`：无轴迷你趋势线
- `StatTile.tsx`：指标卡
- `InlineChart.tsx`：解析 ```` ```chart ```` 的 `chart_spec` JSON，渲染 line/area/bar/scatter/pie 或原版错误态；支持复制/下载 PNG
- `chartSpec.ts`：`chart_spec` 归一化、坐标推断、调色板与数值格式化

子系统文档见 `docs/subsystems/26-markdown-charts.md`。
