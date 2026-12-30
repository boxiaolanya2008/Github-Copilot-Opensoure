# 95 · R9-B i18n 校验（worker-r9b-i18n）

只读核对，不修改 `frontend/src/i18n/catalog.ts`、`locales/en.ts`、`locales/zh-CN.ts`（由 r9a-10-i18n 独占）。
校验入口：`tests/r9b-i18n.test.ts`，验证命令 `npx vitest run tests/r9b-i18n.test.ts`。

## 校验方法

1. **源码逐字**：对每个 B 域文案，先在对应源码文件中断言字面量存在（`it.each` 独立用例）。
2. **catalog 可检索**：断言同一字面量（模板文案允许 `{placeholder}` 形式）作为某个 catalog 条目的值出现。
3. **运行时一致**：导入 `composerStrings.ts` 的 `resolveComposerPlaceholder` / `MENTION_SECTION_TITLES` 与
   `conversation/format.ts` 的 `formatThoughtDuration` / `formatDurationMs`，断言实际输出等于 catalog 值替换占位符后的结果。
4. **locale 覆盖**：`enMessages` 必须覆盖 `catalogStrings` 全部键且值相同；`zhCNMessages` 为可选 overlay（按
   `frontend/src/i18n/README.md` 约定保持为空、回退英文），断言其键均为合法 catalog 键且值非空。
5. **catalog 结构**：键名无重复、均为 `domain.key`、值非空字符串；`catalogSources` 登记了 `conversation` / `composer`。

## 已登记（当前 master 可检索且与源码一致）

| 文案 | catalog 键 | 源码出处 |
|---|---|---|
| Steer this session… | `composer.placeholderSteer` | `features/composer/composerStrings.ts`, `pages/ChatDetailPage.tsx` |
| Copy assistant message | `conversation.copyAssistantMessage` | `features/conversation/MessageActions.tsx`, `MessageBubble.tsx` |
| Copy user message | `conversation.copyUserMessage` | `features/conversation/MessageActions.tsx` |
| Copy response | `conversation.copyResponse` | `features/conversation/MessageActions.tsx`, `MessageBubble.tsx` |
| Thought for {seconds}s | `conversation.thoughtFor`, `toolStream.thoughtFor` | `features/conversation/format.ts` |
| Show more | `toolCard.showMore`, `toolStream.showMore` | `MarkdownLite.tsx`, `ViewTool.tsx`, `WebTools.tsx` |
| Show less | `toolCard.showLess`, `toolStream.showLess` | 同上 + `ToolCallRow.tsx` |
| Scroll to bottom | `session.scrollToBottom` | `pages/ChatDetailPage.tsx`（aria-label / title） |
| Create | `conversation.toolCreate`, `toolCard.create` | `DiffToolCard.tsx`, `EditFileTool.tsx` |
| 默认 placeholder 与 mention 分组标题 | `composer.placeholder*` / `composer.repositoryFileOrFolder` 等 | `features/composer/composerStrings.ts` |

## 缺失（已由 r9a-10-i18n commit 8c8091b 全部登记）

r9a-10-i18n 已按下列值登记：`conversation.listDir = "List dir: {dir}"`、`composer.library = "Library"`、
`composer.artifacts = "Artifacts"`、`composer.background = "Background"`、`composer.enterToSendHint`、
`composer.addContextAndMore`、`composer.dropFilesToAttach`。合入后 `npx vitest run tests/r9b-i18n.test.ts tests/r9a-i18n.test.ts`
结果为 86 passed（r9b 42 条、r9a 44 条）。

| 文案 | 源码出处 | 建议 catalog 键 |
|---|---|---|
| List dir: | `features/conversation/ToolCallGroup.tsx`（模板 `List dir: ${dir}`） | `conversation.listDir: "List dir: {dir}"` |
| Library | `shared/src/domain/workspaces.ts`（`label: 'Library'`、`WORKSPACE_TAB_LABELS.library`；R9-B-05 LibraryMenu 标题同文案） | `composer.library: "Library"` |
| Artifacts | `shared/src/domain/workspaces.ts`（`WORKSPACE_TAB_LABELS.artifacts`；R9-B-06 输入栏胶囊） | `composer.artifacts: "Artifacts"` |
| Background | R9-B-06 输入栏 `Background` 胶囊文案（当前分支源码尚未合入） | `composer.background: "Background"` |
| Enter to send · Shift+Enter for new line | `features/composer/composerStrings.ts`（`HINT_TEXT`） | `composer.enterToSendHint` |
| Add context & more | `features/composer/composerStrings.ts`（`ADD_CONTEXT_LABEL`） | `composer.addContextAndMore` |
| Drop files to attach | `features/composer/composerStrings.ts`（`ATTACHMENT_DROP_LABEL`） | `composer.dropFilesToAttach` |

已在 board 通知 r9a-10-i18n。上述条目登记前，`tests/r9b-i18n.test.ts` 对应 `it.each` 用例会失败（按条隔离、不掩盖其他结果）；
r9a-10-i18n 合入后应全部通过。若 r9a-10 采用不同键名，只需值逐字一致，键名由 r9a-10 决定。

## 备注

- 本分支基于 master `70296d9`，R9-B-05/06 的 `LibraryMenu.tsx`、输入栏胶囊尚未合入；合入后应重新运行本测试确认新增源码文案已由 r9a-10 登记。
- zh-CN 按仓库既有约定为空 overlay，不伪造翻译；测试只校验 overlay 键合法。

## 验证结果

- master `70296d9` 基线：`npx vitest run tests/r9b-i18n.test.ts` 34 passed / 7 failed（全部为上述缺失 catalog 条目）。
- 合入 r9a-10-i18n（commit 8c8091b）后：`npx vitest run tests/r9b-i18n.test.ts tests/r9a-i18n.test.ts` → 86 passed
  （`tests/r9b-i18n.test.ts` 为 r9a-10 基于本检查扩充后的 42 条版本，冲突时采用其超集）。
