# Conversation Feature

Conversation timeline reconstructed from the message-rendering half of `Conversation-*`, plus local helpers for
markdown, code blocks, tool calls and reasoning visibility.

## Public API

`index.tsx` exports `ConversationTimeline` and lower-level renderers (`MessageCard`, `ToolCallCard`,
`ReasoningBlock`, `CodeBlock`, `CopyButton`, `MarkdownContent`).

```tsx
<ConversationTimeline messages={messages} streaming={isStreaming} onRetry={(message) => retry(message)} />
```

`TimelineMessage` is a local structural interface `{ id, role, content, kind?, toolName?, createdAt, ... }` with
open string unions for `role`, `kind` and `status`, so records from `shared/src/domain/sessions.ts` can be passed
without conversion.

## Rendering rules

| Message | Rendering |
|---|---|
| `role: 'user'` | Right-aligned bubble, attachment chips, plain text with preserved newlines, copy button |
| `role: 'assistant'` | Avatar header, optional reasoning block, lightweight markdown, streaming dots, copy button |
| `role: 'tool'` or `kind: 'tool'` | Collapsible `ToolCallCard` with arguments JSON and markdown result; failed calls open by default |
| `role: 'system'` / `kind: 'system'` | Compact notice pill; failures use danger styling |
| `kind: 'reasoning'` | Collapsible "Thought process" block |
| `status: 'failed'` or `kind: 'error'` | Error banner with optional `Retry` button |

The markdown renderer is React-element based (no `dangerouslySetInnerHTML`, no external packages), supports
fenced code blocks, headings, lists, blockquotes, horizontal rules, inline code, bold/italic/strikethrough,
links (restricted to `http(s)`, `mailto`, `/`, `#`) and backslash escapes matching `composerMarkdownEscapes`.
