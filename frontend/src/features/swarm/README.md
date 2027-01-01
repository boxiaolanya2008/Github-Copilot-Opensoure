# Swarm feature

Multi-agent orchestration mode (`/swarm`) frontend modules.

## Files

- [slashSwarm.ts](slashSwarm.ts) — pure command parsing for the composer: `parseSwarmCommand(text)`
  returns `{ command: '/swarm' | '/swarm-stop' | null, prompt, name?, count? }`; `isSwarmCommand(text)`
  reports whether the text targets the swarm slash commands. `MessageComposer` calls `onSwarmCommand(parsed)`
  for these commands before falling back to `onSubmitCommand` / `onSend`.
- `swarmLayout.ts` — pure `layoutSwarmGraph(graph, { width, height })`: lays out root at the top and
  sub-agents in depth layers (1–30 nodes, 160×56 cards, no overlap); `collectActiveSwarmPath` returns the
  highlighted path from the selected agent back to the root.
- `SwarmGraph.tsx` — SVG relationship graph (`data-testid="swarm-graph"`, `swarm-graph-node-<id>`,
  `swarm-graph-edge-<from>-<to>`): status colors (running blue, done green, error red, idle gray, aborted
  orange), highlighted active path, wheel zoom, drag pan, +/-/Reset buttons, click to select (`onSelectAgent`).

Tests: `tests/s09-swarm-graph.test.ts`.
