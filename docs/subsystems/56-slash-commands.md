# 56 Slash 命令数据

斜杠命令注册表与过滤规则（Composer 下拉菜单的数据源）。

## 文件

| 文件 | 说明 |
|---|---|
| `frontend/src/features/composer/slashCommands.ts` | `SlashCommandDefinition`、`SLASH_COMMANDS`（71 条原版条目；`/swarm`、`/swarm-stop` 已随编排模式移除）、`filterSlashCommands(query, surface?)` |
| `tests/slash-commands.test.ts` | 条目数量/关键文案/补齐项/隐藏与员工标记/过滤与排序/表面过滤断言 |
| `frontend/src/features/swarm/slashSwarm.ts` | 已退役的 `/swarm` 解析兼容导出：`parseSwarmCommand(text)` 恒返回 `{ command: null, prompt }`、`isSwarmCommand(text)` 恒 `false`；composer 不再接入，`tests/s06-swarm-slash.test.ts` 断言其不存在于命令表 |
| `docs/research/56-slash-commands.md` | 原版 bundle 依据、全量条目表与差异说明 |

## 导出契约

```ts
interface SlashCommandDefinition {
  command: string;      // 含前导 /，如 '/pr-open'、'/mcp reload'
  label: string;
  description: string;
  surfaces: string[];   // 空数组 = 原版未限制（全表面）；否则仅列出的表面可用
  keywords: string[];
  hidden?: boolean;
  staffOnly?: boolean;
}
filterSlashCommands(query: string, surface?: string): SlashCommandDefinition[];
```

- 别名（`/reset`、`/new`、`/yolo`、`/btw`、`/autopilot`、`/models`、`/gist`）在原版中就是独立条目，按独立条目保留。
- 所有 `label` / `description` 逐字取自 `assets/useWebSocketTransport-B_zITPWP.js`（`li`、`JU`、`Fle`、`Ile`）；`/review` 与 `/pr-open` 的描述保留原版末尾空格。
- `/swarm`（Start swarm）与 `/swarm-stop`（Stop swarm）已移除（SW6）：子代理由主代理在普通消息中自动调用，用户不需要手动命令；`MessageComposer` 无 `onSwarmCommand`，普通消息直接走 `onSubmitCommand` / `onSend`。

## 过滤行为

- 空查询或 `/`：按注册表顺序返回全部可见条目（排除 `hidden` 与 `staffOnly`）。
- 非空查询：先对去掉前导 `/` 的命令做模糊匹配，前缀 → 子串 → 子序列排序，同档按命令长度升序；再把 `label`/`description`/`keywords` 子串命中的未匹配条目按注册表顺序追加。
- `surface` 为 `cloud-workspace` / `folder-workspace` 时按原版 `workspace` 处理；有 `surfaces` 的条目只在列出的表面出现。
- 原版 `WYt()` 动态生成的 `impeccable` 技能命令与 server 下发的 skills 不在静态注册表内。

## 验证

- `npx vitest run tests/slash-commands.test.ts`
- `npx tsc --noEmit -p frontend/tsconfig.json`
