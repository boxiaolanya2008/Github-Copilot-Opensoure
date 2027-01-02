import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const ROOT = path.resolve(__dirname, '..');
const REGRESSION_DOC = 'docs/qa/round19/regression.md';

function read(rel: string): string {
  return fs.readFileSync(path.join(ROOT, rel), 'utf8').replace(/\r\n/g, '\n');
}

function exists(rel: string): boolean {
  return fs.existsSync(path.join(ROOT, rel));
}

export interface SwarmContract {
  id: string;
  owner: string;
  file: string;
  markers: string[];
}

export const SWARM_CONTRACTS: SwarmContract[] = [
  { id: 'S01-commands', owner: 'sw-shared', file: 'shared/src/domain/swarm.ts', markers: ['SWARM_COMMANDS', 'SWARM_EVENTS', 'buildSwarmGraph', 'SWARM_TOOL_NAMES'] },
  { id: 'S01-export', owner: 'sw-shared', file: 'shared/src/index.ts', markers: ['domain/swarm'] },
  { id: 'S02-store', owner: 'sw-backend-store', file: 'backend/src/swarm/store.ts', markers: ['createSwarm', 'listSwarms', 'listAgents', 'appendMessage', 'listMessages'] },
  { id: 'S02-manager', owner: 'sw-backend-store', file: 'backend/src/swarm/manager.ts', markers: ['SwarmManager', 'startSwarm', 'spawnAgent', 'sendMessage', 'abortSwarm'] },
  { id: 'S03-commands', owner: 'sw-backend-cmd', file: 'backend/src/commands/swarm.ts', markers: ['SWARM_COMMANDS', 'registerCommands'] },
  { id: 'S04-tool-names', owner: 'sw-backend-tools', file: 'backend/src/engine/swarmTools.ts', markers: ['spawn_subagent', 'send_agent_message', 'list_agents', 'wait_agent', 'cancel_agent'] },
  { id: 'S04-tool-specs', owner: 'sw-backend-tools', file: 'backend/src/agent/tools.ts', markers: ['spawn_subagent', 'send_agent_message', 'list_agents', 'wait_agent', 'cancel_agent'] },
  { id: 'S04-tool-fallback', owner: 'sw-backend-tools', file: 'backend/src/engine/toolsFallback.ts', markers: ['spawn_subagent', 'send_agent_message', 'list_agents', 'wait_agent', 'cancel_agent'] },
  { id: 'S05-bridge', owner: 'sw-backend-hooks', file: 'backend/src/swarm/bridge.ts', markers: ['createSwarmBridge', 'attachToEngine'] },
  { id: 'S06-slash-command', owner: 'sw-slash', file: 'frontend/src/features/composer/slashCommands.ts', markers: ["'/swarm'", "'/swarm-stop'"] },
  { id: 'S06-parser', owner: 'sw-slash', file: 'frontend/src/features/swarm/slashSwarm.ts', markers: ['parseSwarmCommand', 'isSwarmCommand'] },
  { id: 'S06-composer-wire', owner: 'sw-slash', file: 'frontend/src/features/composer/MessageComposer.tsx', markers: ['onSwarmCommand'] },
  { id: 'S07-store', owner: 'sw-frontend-store', file: 'frontend/src/stores/swarmStore.ts', markers: ['useSwarmStore', 'swarmActions', 'startSwarm', 'spawnAgent', 'handleServerEvent'] },
  { id: 'S07-api', owner: 'sw-frontend-store', file: 'frontend/src/features/swarm/api.ts', markers: ['startSwarm', 'spawnAgent', 'sendAgentMessage'] },
  { id: 'S08-panel', owner: 'sw-frontend-panel', file: 'frontend/src/features/swarm/SwarmPanel.tsx', markers: ['SwarmPanel', 'swarm-panel'] },
  { id: 'S08-agent-list', owner: 'sw-frontend-panel', file: 'frontend/src/features/swarm/SwarmAgentList.tsx', markers: ['swarm-agent-list'] },
  { id: 'S08-agent-chat', owner: 'sw-frontend-panel', file: 'frontend/src/features/swarm/SwarmAgentChat.tsx', markers: ['swarm-agent-chat', 'swarm-agent-input', 'swarm-agent-send'] },
  { id: 'S09-graph', owner: 'sw-frontend-graph', file: 'frontend/src/features/swarm/SwarmGraph.tsx', markers: ['SwarmGraph', 'swarm-graph'] },
  { id: 'S09-layout', owner: 'sw-frontend-graph', file: 'frontend/src/features/swarm/swarmLayout.ts', markers: ['layoutSwarmGraph'] },
  { id: 'S10-chat-wire', owner: 'sw-frontend-wire', file: 'frontend/src/pages/ChatDetailPage.tsx', markers: ['OPEN_SWARM_AGENT_EVENT', 'resolveAgentSessionId'] },
  { id: 'S10-drawer', owner: 'sw-frontend-wire', file: 'frontend/src/features/swarm/SwarmDrawer.tsx', markers: ['SwarmDrawer'] },
  { id: 'S10-right-panel', owner: 'sw-frontend-wire', file: 'frontend/src/features/rightPanel/RightPanel.tsx', markers: ['swarm'] },
  { id: 'S11-i18n', owner: 'sw-i18n', file: 'frontend/src/i18n/catalog.ts', markers: ['Sub-agents', 'Spawn agent'] },
  { id: 'S12-tool-cards', owner: 'sw-toolcards', file: 'frontend/src/features/conversation/SwarmTools.tsx', markers: ['SwarmSpawnToolCard', 'swarm-tool-card', 'swarm-open-agent'] },
  { id: 'S12-registry', owner: 'sw-toolcards', file: 'frontend/src/features/conversation/toolRegistry.tsx', markers: ['spawn_subagent', 'send_agent_message'] },
  { id: 'S13-sidebar', owner: 'sw-sidebar', file: 'frontend/src/shell/SessionWorkspaceTree.tsx', markers: ['sub-agent'] },
  { id: 'S14-research-102', owner: 'sw-docs', file: 'docs/research/102-swarm-orchestration.md', markers: ['SWARM_COMMANDS', 'spawn_subagent', 'SwarmPanel'] },
  { id: 'S14-subsystem-102', owner: 'sw-docs', file: 'docs/subsystems/102-swarm-orchestration.md', markers: ['swarm'] },
  { id: 'S14-domains-102', owner: 'sw-docs', file: 'tools/audit-coverage.mjs', markers: ['102', 'swarm-orchestration'] },
  { id: 'S14-changelog', owner: 'sw-docs', file: 'CHANGELOG.md', markers: ['3.13.0'] },
  { id: 'S15-integration', owner: 'sw-integration', file: 'tests/s15-swarm-integration.test.ts', markers: ['SLASH_COMMANDS', 'SWARM_COMMANDS'] },
  { id: 'S17-e2e', owner: 'sw-backend-e2e', file: 'tests/s17-swarm-e2e.test.ts', markers: ['spawn_subagent'] },
  { id: 'S18-research-103', owner: 'sw-mcp', file: 'docs/research/103-swarm-tools-mcp.md', markers: ['spawn_subagent', 'tools/call'] },
  { id: 'S18-subsystem-103', owner: 'sw-mcp', file: 'docs/subsystems/103-swarm-tools-mcp.md', markers: ['spawn_subagent'] },
  { id: 'S19-baseline-slash', owner: 'master', file: 'frontend/src/features/composer/slashCommands.ts', markers: ['SLASH_COMMANDS', 'filterSlashCommands'] },
  { id: 'S19-baseline-tools', owner: 'master', file: 'backend/src/agent/tools.ts', markers: ['TOOL_DEFINITIONS', 'TOOL_SPECS'] },
];

export function classify(contract: SwarmContract): { fulfilled: boolean; missingMarkers: string[] } {
  if (!exists(contract.file)) return { fulfilled: false, missingMarkers: [...contract.markers] };
  const source = read(contract.file);
  return {
    fulfilled: contract.markers.every((marker) => source.includes(marker)),
    missingMarkers: contract.markers.filter((marker) => !source.includes(marker)),
  };
}

describe('S19 swarm regression baseline', () => {
  it('keeps required repository files', () => {
    for (const rel of ['LICENSE', 'README.md', 'README-ZH.md', 'AGENTS.md', 'CHANGELOG.md', 'CLAUDE.md', 'package.json']) {
      expect(exists(rel), rel).toBe(true);
    }
    expect(read('CLAUDE.md').trim()).toBe('@../AGENTS.md');
  });

  it('keeps the baseline regression suites on disk', () => {
    for (const rel of [
      'tests/conversation-components.test.ts',
      'tests/conversation-css.test.ts',
      'tests/conversation-tools.test.ts',
      'tests/slash-menu.test.ts',
      'tests/slash-commands.test.ts',
      'tests/composer-menu.test.ts',
      'tests/composer-menu-v3.test.ts',
      'tests/login-gate-flow.test.ts',
    ]) {
      expect(exists(rel), rel).toBe(true);
    }
    const round18 = fs.readdirSync(path.join(ROOT, 'tests')).filter((name) => /^round18-.*\.test\.ts$/.test(name));
    expect(round18.length).toBeGreaterThan(0);
  });

  it('records the swarm contract inventory in docs/qa/round19/regression.md', () => {
    const doc = read(REGRESSION_DOC);
    for (const contract of SWARM_CONTRACTS) {
      expect(doc, `contract ${contract.id}`).toContain(contract.id);
    }
  });

  it('verifies fulfilled contracts and lists pending ones with their target file', () => {
    const doc = read(REGRESSION_DOC);
    for (const contract of SWARM_CONTRACTS) {
      if (classify(contract).fulfilled) continue;
      const row = doc.split('\n').find((line) => line.includes(`| ${contract.id} |`));
      expect(row, `pending contract ${contract.id} must be listed in regression.md`).toBeDefined();
      expect(row).toContain(contract.file);
    }
  });

  it('keeps the slash command catalog and tool definitions intact', () => {
    const slash = read('frontend/src/features/composer/slashCommands.ts');
    expect(slash).toContain('SLASH_COMMANDS');
    const tools = read('backend/src/agent/tools.ts');
    expect(tools).toContain('TOOL_DEFINITIONS');
    expect(tools).toContain('TOOL_SPECS');
  });
});
