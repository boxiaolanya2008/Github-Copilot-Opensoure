# Swarm feature

Multi-agent orchestration mode (`/swarm`) frontend modules.

## Files

- [slashSwarm.ts](slashSwarm.ts) — pure command parsing for the composer: `parseSwarmCommand(text)`
  returns `{ command: '/swarm' | '/swarm-stop' | null, prompt, name?, count? }`; `isSwarmCommand(text)`
  reports whether the text targets the swarm slash commands. `MessageComposer` calls `onSwarmCommand(parsed)`
  for these commands before falling back to `onSubmitCommand` / `onSend`.
