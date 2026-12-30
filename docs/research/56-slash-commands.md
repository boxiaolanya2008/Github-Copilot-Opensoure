# 56 Slash 命令数据（R5-10 原版核对）

## 1. 原版依据

所有文案逐字取自原版 bundle：

- `github-app-no-soure/files/github-exe-extracted/assets/useWebSocketTransport-B_zITPWP.js`
  - 偏移 54131：`Yr` — `/review` 定义（`description` 末尾带一个空格）。
  - 偏移 64193：`Fle` — `/mcp` 定义；`Ile(e)` 在已有 `mcp` 条目时改追加 `/mcp reload`（`Reload MCP servers`），否则追加 `Fle`。
  - 偏移 64697 起：`li` 数组 — 会话命令注册表（53 条，含 `Yr`、`/pr-fix-checks`、`/pr-resolve-comment`（`hidden:!0`）、`/pr-resolve-comments`、`/goal` 与 `/autopilot`（由 `['goal','autopilot'].map(...)` 生成）、`/chronicle` 及 6 个子命令；`/blame` 带 `staffOnly:!0`）。
  - 偏移 80548：`Lle` — 不在通用列表出现的 id 集合（review、issue-fix、pr-*、security-review、blame、merge-to-parent、init、*-issue-artifact）。
  - 偏移 81008：`Rle` — 会话命令 dialog 可识别列表（`[...li, Jce]` 中带 `sessionCommand` 的项）。
  - 偏移 83826：`Xle(surface, flags)` — 按 `surfaces` 过滤 `li`（`hidden` 恒排除；`ask`/`btw` 受 `sideQuestionsEnabled`，`side` 受 `sideChatsEnabled`，`memory` 受 `memoryExperimentEnabled`）。
  - 偏移 85161：`eue(flags)` — 通用命令列表：排除 `hidden` 与 `Lle`，`gists` 受 `gistsCanvasEnabled`，`memory` 默认关闭。
  - 偏移 85412：`tue(e, t, n)` — `staffOnly` 条目（`/blame`）非员工隐藏；`computer` 受开关控制。
  - 偏移 86374：`aue` — 权限命令集合 `iue = ['permissions','allow-all-tools','yolo','reset-allowed-tools']`。
  - 偏移 87112：`lue(e, t)` — 菜单过滤实现：先 `Ale(ci(e).filter(e=>!e.hidden))` 去重，空查询直接返回（未禁用优先、保持原顺序）；非空查询先对 `command.slice(1)` 做 fzf-v2 模糊匹配（`Lce`，tiebreaker 为命令长度差），再对未命中的条目按 `label` / `description` / `keywords.join(' ')` 做大小写不敏感子串匹配追加。
  - 偏移 87372：`due(e, t)` — 首页 `/` 解析仅取 `surfaces` 含 `home` 的条目（另加 `init` 当 `allowRepositoryCommands`）。
  - 偏移 2186625：`JU` 数组 — 客户端命令（`/interactive`、`/plan`、`/fleet`、`/attach-files`、`/attach-folder`、`/research`、`/spar`、`/orchestrate`、`/spawn`、`/pr-stack`、`/context`、`/usage`、`/settings`、`/model`、`/models`、`/agent`、`/sandbox`）。
  - 偏移 2195141：`WYt()` — `impeccable` 设计技能生成的 5 条动态 skill 命令（`/impeccable audit|critique|live|polish|distill`），属于 skill 系统，不是静态注册表。
  - 偏移 3223491：`S4 = [...JU, ...eue()]` — 菜单组合顺序（客户端命令在前，通用会话命令在后），另有 `eOn = [fi('security-review'), fi('blame')]` 供解析器使用。
- `assets/composer-DIv7Hazy.js` 偏移 33716 起：命令执行映射（`/mcp reload`、`/permissions`、`/allow-all-tools`、`/yolo`、`/remote`、`/skills` 等参数校验文案），确认 `ou = ['mcp', 'mcp reload']` 两个 MCP 命令 id。

## 2. 原版条目全表（71 条）

`surfaces` 为空表示原版未写 `surfaces` 字段（全表面可用）；`hidden` / `staffOnly` 原样保留。

### 2.1 会话命令 `li` + MCP（55 条，按 `li` 顺序，`/mcp` 插在 `/review` 后以对齐重建菜单）

| command | label | description | surfaces | 标记 / keywords |
|---|---|---|---|---|
| `/review` | Run code review | `Review changes in the current session. `（末尾空格） | — | keywords: review, code review, self-review, findings |
| `/mcp` | Manage MCP servers | Manage MCP servers in this session. | — | keywords: mcp, servers, tools, reload, refresh |
| `/mcp reload` | Reload MCP servers | Reconnect MCP servers in this session. | — | `Ile` 条件追加（已有 mcp id 时） |
| `/issue-fix` | Fix linked issue | Fix the issue linked to the current session. | draft | keywords: fix, issue, implement, solve |
| `/pr-open` | Open pull request | `Opens a pull request with the current session changes. `（末尾空格） | — | keywords: pr, open, create, pull request |
| `/pr-merge` | Merge pull request | Merges the current pull request. | — | keywords: pr, merge, pull request |
| `/pr-request-changes` | Submit review: request changes | Requests changes on the current pull request. | — | keywords: review, request changes, pr review |
| `/pr-approve` | Submit review: approve | Approves the current pull request. | — | keywords: review, approve, pr review |
| `/pr-review-comment` | Submit review: comment | Submits a comment-only pull request review. | — | keywords: review, comment, pr review |
| `/pr-fix-checks` | Fix failing checks | Runs a prompt to fix failing pull request checks. | — | keywords: checks, fix, ci, pr |
| `/pr-resolve-comment` | Resolve review comment | Runs a prompt to address one pull request comment by URL or anchor. | — | **hidden** |
| `/pr-resolve-comments` | Resolve review comments | Runs a prompt to resolve any unresolved pull request review comments. | — | keywords: comments, resolve, review, pr |
| `/rubber-duck` | Get an independent critique | Dispatch the rubber-duck sub-agent for an independent critique of the current approach, plan, or recent work. | workspace, chat, home, draft | keywords: rubber, duck, critique, review, feedback, sanity, check |
| `/security-review` | Run security review | Review the current diffs for security issues. | workspace | keywords: security, review, audit, vulnerability |
| `/blame` | Blame | Explain the history behind code — who changed it, when, and why. | workspace | **staffOnly** |
| `/clear` | Clear session | Clears the current transcript and starts fresh in this session. | — | keywords: clear, reset, session, transcript, history |
| `/reset` | Reset session | Alias for /clear. Starts a fresh session here. | — | `/clear` 别名 |
| `/new` | New session | Alias for /clear. Starts a fresh session here. | — | `/clear` 别名 |
| `/rename` | Rename | Renames the current chat or session. | — | keywords: rename, session, chat, title, name |
| `/fork` | Fork session | Forks the current session at the latest turn, then optionally sends a follow-up prompt. | — | keywords: fork, session, chat, branch, workflow |
| `/merge-to-parent` | Merge to parent | Starts a merge of this fork's changes back into its parent session. | — | 在 `Lle` 中 |
| `/restart-session` | Restart session | Restarts the current session and preserves its history. | chat | keywords: restart, session, refresh, recover |
| `/collect-debug-logs` | Collect debug logs | Creates a session debug log archive, or uploads one as a secret GitHub gist. | — | keywords: debug, logs, archive, gist, support |
| `/debug` | Copy debug log | Copies the current session debug log JSON to your clipboard. | — | keywords: debug, log, copy |
| `/export-gist` | Share as secret gist | Shares the session transcript as a secret GitHub gist and copies the link. | — | keywords: export, gist, share, transcript, secret |
| `/terminal` | Open terminal | Opens a new terminal in the right panel. Optionally runs a provided command. | — | keywords: terminal, shell, tab |
| `/gists` | Gists | Opens your GitHub gists in the right panel. Add a request to have the agent find, open, create, or edit gists. | — | keywords: gist, gists, snippet, paste |
| `/gist` | Gists | Opens your GitHub gists in the right panel. Add a request to have the agent find, open, create, or edit gists. | — | **hidden**（`/gists` 旧 id） |
| `/inbox` | Inbox | Gather data and render an interactive inbox widget. | draft | keywords: report, summary, analysis, overview, inbox |
| `/create-issue-artifact` | Create issue artifact | Create and attach an artifact to the linked issue. | draft | 在 `Lle` 中 |
| `/update-issue-artifact` | Update issue artifact | Update an artifact previously attached to the linked issue. | draft | 在 `Lle` 中 |
| `/delete-issue-artifact` | Delete issue artifact | Remove an artifact previously attached to the linked issue. | draft | 在 `Lle` 中 |
| `/remote` | Enable remote control | Enable remote control for this session. Use /remote off to disable. | — | keywords: remote, control, qr |
| `/permissions` | Switch between permission modes | Set or show the permission mode. | draft | keywords: permissions, approve, assisted, allow, tools, yolo |
| `/allow-all-tools` | Set automatic approvals | Enable, disable, or show automatic approval mode. | draft | keywords: allow, approve, auto, tools, yolo, permissions |
| `/yolo` | Set automatic approvals | Alias for /allow-all-tools. | draft | `/allow-all-tools` 别名 |
| `/reset-allowed-tools` | Reset tool approvals | Turn off auto-approve and clear session-scoped tool approvals so the permission dialog returns. | draft | keywords: reset, clear, approvals, permissions, tools |
| `/skills` | Manage skills | Manage skills for enhanced capabilities. | — | keywords: skills, reload, refresh |
| `/ask` | Ask a side question | Ask the model without adding the question or answer to this session. | workspace, chat | keywords: ask, question, side, parallel, btw |
| `/btw` | Ask a side question | Alias for /ask. Ask the model without adding the question or answer to this session. | workspace, chat | `/ask` 别名 |
| `/side` | Start a Side chat | Open a new Side chat, optionally sending a message immediately. | workspace, chat | keywords: side, chat, question, parallel |
| `/computer` | Computer Use | Show or toggle Computer Use. | workspace, chat, home, draft | keywords: computer, computer use, browser, desktop |
| `/memory` | Memory | Show or toggle agent memory for new and resumed local sessions. | workspace, chat, home, draft | keywords: memory, remember, preferences |
| `/compact` | Compact conversation | Summarize older context to reduce token pressure. | workspace, chat, draft | keywords: compact, context, tokens, summarize |
| `/goal` | Set autopilot goal | Set a persistent objective for autopilot to work towards. | workspace, chat, home, draft | keywords: goal, objective, autopilot |
| `/autopilot` | Set autopilot goal | Alias for /goal. Set a persistent objective for autopilot to work towards. | workspace, chat, home, draft | `/goal` 别名 |
| `/fleet` | Deploy Fleet | Deploy multiple agents to work in parallel. Accepts a message after the command. | workspace, chat, home, draft | keywords: fleet, parallel, agents, delegate |
| `/init` | Initialize instructions | Initialize Copilot instructions for this repository. | workspace, draft | keywords: init, initialize, instructions, copilot-instructions |
| `/chronicle` | Chronicle | View session history and activity chronicle. | workspace, chat, home, draft | keywords: chronicle, history, activity, log |
| `/chronicle standup` | Chronicle standup | Get a report on your work from the last day. | workspace, chat, home, draft | keywords: chronicle, standup, summary, daily |
| `/chronicle search` | Chronicle search | Search all session content by keyword or topic. | workspace, chat, home, draft | keywords: chronicle, search, find, history |
| `/chronicle tips` | Chronicle tips | Get personalized tips based on usage patterns. | workspace, chat, home, draft | keywords: chronicle, tips, suggestions, help |
| `/chronicle cost-tips` | Chronicle cost tips | Get personalized tips to reduce token usage and cost. | workspace, chat, home, draft | keywords: chronicle, cost, tips, tokens, optimize |
| `/chronicle improve` | Chronicle improve | Suggest improvements to copilot-instructions.md. | workspace, chat, home, draft | keywords: chronicle, improve, workflow, better |
| `/chronicle reindex` | Chronicle reindex | Rebuild the Chronicle session index. | workspace, chat, home, draft | keywords: chronicle, reindex, index, history |

### 2.2 客户端命令 `JU`（17 条，`/fleet` 与 `li` 重复，去重后 16 条）

| command | label | description | keywords |
|---|---|---|---|
| `/interactive` | Switch to Interactive mode | Step-by-step collaboration. Accepts a message after the command. | mode, interactive, chat |
| `/plan` | Switch to Plan mode | Plan first, execute when ready. Accepts a message after the command. | mode, plan |
| `/fleet` | （同 `li` 的 `/fleet`，去重） | | |
| `/attach-files` | Add files... | Open file picker to attach files to this message | attach, file, add, upload |
| `/attach-folder` | Add folder... | Open folder picker to attach a folder to this message | attach, folder, directory, add |
| `/research` | Run deep research | Investigate a topic deeply and save a cited markdown report. | research, investigate, report, analysis, deep dive |
| `/spar` | Pressure-test an idea | Adversarial reasoning with opposing perspectives and synthesis. | spar, debate, adversarial, pressure, test, perspectives, devil, advocate |
| `/orchestrate` | Orchestrate sessions & repos | Coordinate work across sessions and repos — multi-repo changes, cross-repo research, stacked PRs, or parallel workstreams. Accepts a message after the command. | orchestrate, multi, repo, session, sessions, parallel, stacked, stack, coordinate, delegate, cross-repo |
| `/spawn` | Spawn a child session | Spin up one nested child session for a focused task — e.g. research or a fix in another repo. Accepts a message after the command. | spawn, session, child, subsession, delegate, background, offload, create |
| `/pr-stack` | Stack dependent PRs | Build a stack of small, dependent PRs — one session per layer, each reviewed natively, then linked as a GitHub Stack. Accepts a message after the command. | pr-stack, stack, stacked, dependent, layer, layers, split, rebase, restack, gh-stack, pr |
| `/context` | Show context usage | Display the current session's context window usage information. | context, usage, tokens, window |
| `/usage` | Show usage and limits | Open your plan's usage and rate limits. | usage, tokens, spend, credits, plan, limits |
| `/settings` | Open settings | Open the app settings. | settings, preferences, configure |
| `/model` | Select model | Open the model picker, or select by model name or ID. | model, models, picker, select, change |
| `/models` | Select model | Alias for /model. Open the model picker, or select by model name or ID. | models, model, picker, select, change |
| `/agent` | Select an agent | Choose a custom agent for this session. | agent, custom, persona |
| `/sandbox` | Set the local sandbox | Show sandbox status, or turn it on or off for this running local session, subject to managed policy. Saved defaults are unchanged. | sandbox, sandboxed, unsandboxed, isolate, confine, restrict, permissions, filesystem |

## 3. 过滤与排序规则还原

原版菜单走 `lue`（`useWebSocketTransport-B_zITPWP.js`）：

1. 可见性：先去掉 `hidden`；`staffOnly` 非员工去掉（`tue`）；按 surface 去掉有 `surfaces` 且不包含当前 surface 的条目（本文件 `surfaces: []` 表示原版无 `surfaces`，即全表面可用）。
2. 空查询（`""`、`"/"`、纯空白）：按注册表顺序返回全部可见条目（原版把 `disabled` 排后；重建暂无 disabled）。
3. 非空查询：`trim().toLowerCase().replace(/^\//, '')`。
4. 主匹配：对 `command.slice(1)`（去掉前导 `/`）做模糊匹配；排序等价于前缀匹配（rank 0）→ 子串匹配（rank 1）→ 子序列匹配（rank 2），同 rank 按命令长度升序（原版 `Lce` tiebreaker `Nce`），再按注册表顺序稳定排序。
5. 补充匹配：未被主匹配命中的条目，若 `label`、`description` 或 `keywords.join(' ')` 小写后包含查询，则按注册表顺序追加（原版用 `Map` 去重后按插入序追加）。
6. 多词命令（`/mcp reload`、`/chronicle standup` 等）按原版空格分隔 id 参与匹配。

## 4. 与上一版重建（59 条）的差异

- 补齐 12 条缺失条目：`/pr-fix-checks`、`/pr-resolve-comment`（hidden）、`/pr-resolve-comments`、`/mcp reload`、`/goal`、`/autopilot`、`/chronicle standup`、`/chronicle search`、`/chronicle tips`、`/chronicle cost-tips`、`/chronicle improve`、`/chronicle reindex`。
- 每条补齐原版 `keywords`；补齐 `hidden`（`/gist`、`/pr-resolve-comment`）与 `staffOnly`（`/blame`）标记。
- `/review` 与 `/pr-open` 的 `description` 恢复原版字面（末尾带一个空格）。
- `filterSlashCommands` 由「仅 home 表面 + command/label 子串」改为原版语义：隐藏/员工过滤、命令主匹配优先 + 长度 tiebreaker、label/description/keywords 子串补充匹配、surface 归一化（`cloud-workspace`/`folder-workspace` → `workspace`）。
- 未纳入静态表：`WYt()` 生成的 5 条 `impeccable` 技能命令（由 skill 系统动态生成），以及 server 下发的会话 skills / client commands。

## 5. 验证

- `npx vitest run tests/slash-commands.test.ts`
- `npx tsc --noEmit -p frontend/tsconfig.json`（本模块无错误；当前 worktree 存在其他 worker 的 `toolRegistry.tsx` 既有报错）
