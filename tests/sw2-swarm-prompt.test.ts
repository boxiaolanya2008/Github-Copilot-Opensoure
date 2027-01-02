import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  BASE_SYSTEM_PROMPT,
  SWARM_MAIN_PROMPT,
  SWARM_SUBAGENT_PROMPT,
  buildSystemPrompt,
} from '../shared/src/domain/prompts';

const ROOT = path.resolve(__dirname, '..');

function read(rel: string): string {
  return fs.readFileSync(path.join(ROOT, rel), 'utf8').replace(/\r\n/g, '\n');
}

const ENGINE_FILE = 'backend/src/engine/index.ts';
const SESSIONS_COMMAND_FILE = 'backend/src/commands/sessions.ts';
const SWARM_COMMAND_FILE = 'backend/src/commands/swarm.ts';
const PROMPTS_FILE = 'shared/src/domain/prompts.ts';
const TOOLS_FILE = 'backend/src/agent/tools.ts';
const FALLBACK_FILE = 'backend/src/engine/toolsFallback.ts';
const SUBSYSTEM_DOC = 'docs/subsystems/102-swarm-orchestration.md';
const RESEARCH_DOC = 'docs/research/102-swarm-orchestration.md';

const TOOL_NAMES = ['spawn_subagent', 'send_agent_message', 'list_agents', 'wait_agent', 'cancel_agent'];

describe('SW2 sub-agent system prompts', () => {
  it('exports non-empty main and sub-agent prompts naming the tools', () => {
    expect(SWARM_MAIN_PROMPT.trim().length).toBeGreaterThan(0);
    expect(SWARM_SUBAGENT_PROMPT.trim().length).toBeGreaterThan(0);
    for (const tool of TOOL_NAMES) {
      expect(SWARM_MAIN_PROMPT).toContain(tool);
    }
    expect(SWARM_MAIN_PROMPT).toContain('finished:');
    for (const tool of ['send_agent_message', 'list_agents', 'wait_agent']) {
      expect(SWARM_SUBAGENT_PROMPT).toContain(tool);
    }
    expect(SWARM_SUBAGENT_PROMPT).toContain('finished:');
    expect(SWARM_MAIN_PROMPT).not.toBe(SWARM_SUBAGENT_PROMPT);
  });

  it('main prompt delegates automatically without any mode or command', () => {
    expect(SWARM_MAIN_PROMPT).toMatch(/ordinary conversation/i);
    expect(SWARM_MAIN_PROMPT).toMatch(/does not need to run any command|without a command|automatically/i);
    expect(SWARM_MAIN_PROMPT).toMatch(/decide from the user's message/i);
    expect(SWARM_MAIN_PROMPT).toMatch(/1-3 sub-agents/);
    expect(SWARM_MAIN_PROMPT).toMatch(/do the work directly without any sub-agent/i);
    expect(SWARM_MAIN_PROMPT).not.toContain('/swarm');
    expect(SWARM_MAIN_PROMPT).not.toMatch(/## Swarm/);
  });

  it('main prompt requires detailed sub-agent briefs', () => {
    expect(SWARM_MAIN_PROMPT).toMatch(/goal/i);
    expect(SWARM_MAIN_PROMPT).toMatch(/constraints and scope/i);
    expect(SWARM_MAIN_PROMPT).toMatch(/expected output/i);
    expect(SWARM_MAIN_PROMPT).toMatch(/relevant files, paths/i);
    expect(SWARM_MAIN_PROMPT).toMatch(/gotchas/i);
    expect(SWARM_MAIN_PROMPT).toMatch(/not a vague one-liner/i);
  });

  it('prompts allow direct two-way messaging between main, sub-agents and siblings', () => {
    for (const token of ["'main'", "'root'", "'all'"]) {
      expect(SWARM_MAIN_PROMPT, `main missing ${token}`).toContain(token);
    }
    for (const token of ["'main'", "'all'"]) {
      expect(SWARM_SUBAGENT_PROMPT, `subagent missing ${token}`).toContain(token);
    }
    expect(SWARM_MAIN_PROMPT).toMatch(/talk directly in both directions/i);
    expect(SWARM_MAIN_PROMPT).toMatch(/reply to it|answer it/i);
    expect(SWARM_SUBAGENT_PROMPT).toMatch(/sibling sub-agent/i);
    expect(SWARM_SUBAGENT_PROMPT).toMatch(/reply to messages/i);
    expect(SWARM_SUBAGENT_PROMPT).toMatch(/do not repeat work/i);
  });

  it('keeps buildSystemPrompt output unchanged without a swarm option', () => {
    const options = { cwd: '/repo', mode: 'default', model: 'm', platform: 'linux', date: '2027-01-01' };
    const plain = buildSystemPrompt(options);
    expect(plain.startsWith(BASE_SYSTEM_PROMPT)).toBe(true);
    expect(plain).not.toContain('## Swarm');
    expect(plain).not.toContain(SWARM_MAIN_PROMPT);
    expect(plain).not.toContain(SWARM_SUBAGENT_PROMPT);
    expect(buildSystemPrompt({ ...options, swarm: undefined })).toBe(plain);
  });

  it('appends the matching prompt before the environment section', () => {
    const base = { cwd: '/repo', mode: 'default', model: 'm', platform: 'linux', date: '2027-01-01' };

    const main = buildSystemPrompt({ ...base, swarm: { role: 'main' } });
    expect(main.startsWith(BASE_SYSTEM_PROMPT)).toBe(true);
    expect(main).toContain(SWARM_MAIN_PROMPT);
    expect(main).not.toContain(SWARM_SUBAGENT_PROMPT);
    expect(main.indexOf(SWARM_MAIN_PROMPT)).toBeLessThan(main.indexOf('## Environment'));

    const sub = buildSystemPrompt({ ...base, swarm: { role: 'subagent' } });
    expect(sub.startsWith(BASE_SYSTEM_PROMPT)).toBe(true);
    expect(sub).toContain(SWARM_SUBAGENT_PROMPT);
    expect(sub).not.toContain(SWARM_MAIN_PROMPT);
    expect(sub.indexOf(SWARM_SUBAGENT_PROMPT)).toBeLessThan(sub.indexOf('## Environment'));

    const otherMode = buildSystemPrompt({ ...base, mode: 'pr' });
    expect(otherMode).not.toContain(SWARM_MAIN_PROMPT);
    expect(otherMode).not.toContain(SWARM_SUBAGENT_PROMPT);
  });

  it('wires swarmRole from the engine into buildSystemPrompt', () => {
    const engine = read(ENGINE_FILE);
    expect(engine).toMatch(/deps\.swarmScope\?\.\(run\.sessionId\)/);
    expect(engine).toMatch(/swarmRole/);
    expect(engine).toMatch(/swarm:\s*\{\s*role:\s*swarmRole\s*\}/);
    expect(engine.indexOf('swarmScope')).toBeLessThan(engine.indexOf('buildSystemPrompt({'));
  });

  it('derives swarmRole in sessions.ts swarmScope and lets plain sessions act as main', () => {
    const sessions = read(SESSIONS_COMMAND_FILE);
    expect(sessions).toContain('findAgentBySession(db, sessionId)');
    expect(sessions).toMatch(/swarmRole: agent\.parentAgentId === null \? 'main' : 'subagent'/);
    expect(sessions).toMatch(/swarmRole: 'main'/);
    const swarmCommand = read(SWARM_COMMAND_FILE);
    if (swarmCommand.includes('swarmScope')) {
      expect(swarmCommand).toMatch(/swarmRole: agent\.parentAgentId === null \? 'main' : 'subagent'/);
    }
    const fallback = read(FALLBACK_FILE);
    expect(fallback).toContain("swarmRole?: 'main' | 'subagent'");
  });

  it('tool definitions require detailed prompts and direct agent addressing', () => {
    const tools = read(TOOLS_FILE);
    expect(tools).toContain('spawn_subagent');
    const spawnBlock = tools.slice(tools.indexOf('spawn_subagent'), tools.indexOf('send_agent_message', tools.indexOf('spawn_subagent')));
    expect(spawnBlock).toMatch(/prompt/i);
    expect(spawnBlock).toMatch(/detailed|self-contained/i);
    const sendBlock = tools.slice(tools.indexOf('send_agent_message'), tools.indexOf('list_agents', tools.indexOf('send_agent_message')));
    expect(sendBlock).toMatch(/'main'/);
    expect(sendBlock).toMatch(/'all'/);
    expect(tools).not.toMatch(/\/swarm(?!Tools)\b/);
    const fallback = read(FALLBACK_FILE);
    for (const name of TOOL_NAMES) {
      expect(fallback).toContain(name);
    }
    expect(fallback).not.toMatch(/\/swarm(?!Tools)\b/);
  });

  it('documents the two prompts and the shared option', () => {
    const prompts = read(PROMPTS_FILE);
    expect(prompts).toContain('export const SWARM_MAIN_PROMPT');
    expect(prompts).toContain('export const SWARM_SUBAGENT_PROMPT');
    expect(prompts).toContain('swarm?: { role: SwarmPromptRole }');
    for (const rel of [SUBSYSTEM_DOC, RESEARCH_DOC]) {
      const doc = read(rel);
      expect(doc, rel).toContain('SWARM_MAIN_PROMPT');
      expect(doc, rel).toContain('SWARM_SUBAGENT_PROMPT');
    }
  });
});
