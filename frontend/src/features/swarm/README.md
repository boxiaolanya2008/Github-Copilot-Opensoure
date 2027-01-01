# features/swarm

主代理与子代理（Swarm）关系图 / 拓扑图组件，输入为 `{ nodes, edges }`（节点含 `id,name,role,status,depth,parentAgentId`，与 S07 `api.ts` 的 `SwarmGraph` 契约一致），无外部依赖。

- `swarmLayout.ts`：纯函数 `layoutSwarmGraph(graph, { width, height })`，按 `parentAgentId` 推导深度分层，root 居中置于顶层，子代理逐层向下均分；输出 `nodes:[{id,x,y,level}]` 与 `edges:[{from,to,x1,y1,x2,y2}]`，支持 1–30 节点且节点框固定 160×56 无重叠。`collectActiveSwarmPath` 由当前选中代理回溯到 root，产出高亮路径节点与连线集合。
- `SwarmGraph.tsx`：SVG 渲染节点卡片与带箭头的父→子连线，状态色点/边框（running 蓝、done 绿、error 红、idle 灰、aborted 橙），高亮 active 路径；`data-testid="swarm-graph"`、`swarm-graph-node-<id>`、`swarm-graph-edge-<from>-<to>`；wheel 缩放、指针拖动平移及 `+/-/Reset` 按钮；点击节点回调 `onSelectAgent(id)`；顶部显示总数与状态图例。

测试：`tests/s09-swarm-graph.test.ts`。
