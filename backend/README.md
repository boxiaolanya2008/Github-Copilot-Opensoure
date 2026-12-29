# backend — Copilot Desktop 重建后端

Node.js (>= 22, 使用内置 `node:sqlite`) + `ws` 的本地 JSON-RPC 命令服务器。通过 WebSocket flat envelope 向
`frontend` 提供真实 GitHub REST、真实 LLM 流式对话与工作区/文件/Git/终端能力，全部状态持久化在本地 SQLite。

## 启动

```bash
npm run dev -w backend      # tsx watch src/index.ts（默认 ws://127.0.0.1:7801?token=dev-token）
npm run start -w backend    # tsx src/index.ts
npm run typecheck -w backend
```

环境变量：`PORT`（默认 7801）、`WS_TOKEN`（默认 `dev-token`）、`DB_PATH`（默认 `backend/data/app.db`）。

## 目录

| 路径 | 说明 |
|---|---|
| `src/index.ts` | `bootstrap()`：打开 DB → seed 钩子（v3 无虚拟数据）→ 启动 WS → 动态加载 `commands/*.ts` |
| `src/server.ts` / `src/registry.ts` | WS 连接/鉴权/帧分发与命令注册表（T08） |
| `src/db.ts` | SQLite 打开、`kv(key,value)` 与 `records(collection,id,data,updated_at)` 助手 |
| `src/seed.ts` | 种子钩子；v3 返回 `{ seeded:false }`，不写演示数据 |
| `src/commands/**` | 按领域拆分的 RPC 命令模块（每个模块导出 `registerCommands(registry, deps)`） |
| `src/engine/**` | 会话流式引擎：模型解析、OpenAI/Anthropic SSE、工具循环、`session_event` 广播与消息持久化 |
| `src/agent/**` | 工作区受限的真实工具（读/写/列目录/搜索/命令/git） |
| `src/llm/**` | 模型提供商存储与 HTTP 客户端（Settings → Model providers） |
| `src/github/**` | 真实 GitHub REST 客户端、账户认证（PAT/设备码）与缓存 |
| `src/workspace/**` | 工作区文件系统与 Git 操作辅助 |
| `test/**` | 协议与 LLM 客户端单元测试（`npx vitest run backend/test`） |

线协议与命令/事件清单见根 `docs/SPEC.md` §2、`docs/subsystems/29-backend-core.md`、`docs/subsystems/30-command-surface.md`、
`docs/subsystems/31-agent-engine.md`。首次启动数据库为空：未登录 GitHub 与未配置模型时返回真实空态/配置引导，不伪造数据。
