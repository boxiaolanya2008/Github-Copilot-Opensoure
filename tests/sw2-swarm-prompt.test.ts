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
const SUBSYSTEM_DOC = 'docs/subsystems/102-swarm-orchestration.md';
const RESEARCH_DOC = 'docs/research/102-swarm-orchestration.md';

describe('SW2 swarm system prompts', () => {
  it('exports non-empty main and sub-agent prompts naming the swarm tools', () => {
    expect(SWARM_MAIN_PROMPT.trim().length).toBeGreaterThan(0);
    expect(SWARM_SUBAGENT_PROMPT.trim().length).toBeGreaterThan(0);
    for (const tool of ['spawn_subagent', 'send_agent_message', 'list_agents', 'wait_agent', 'cancel_agent']) {
      expect(SWARM_MAIN_PROMPT).toContain(tool);
    }
    expect(SWARM_MAIN_PROMPT).toContain('finished:');
    for (const tool of ['send_agent_message', 'list_agents', 'wait_agent']) {
      expect(SWARM_SUBAGENT_PROMPT).toContain(tool);
    }
    expect(SWARM_SUBAGENT_PROMPT).toContain('finished:');
    expect(SWARM_MAIN_PROMPT).not.toBe(SWARM_SUBAGENT_PROMPT);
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

  it('appends the matching swarm prompt before the environment section', () => {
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

  it('derives swarmRole in sessions.ts and swarm.ts swarmScope callbacks', () => {
    for (const rel of [SESSIONS_COMMAND_FILE, SWARM_COMMAND_FILE]) {
      const source = read(rel);
      expect(source, rel).toContain("swarmRole: agent.parentAgentId === null ? 'main' : 'subagent'");
      expect(source, rel).toContain('findAgentBySession(db, sessionId)');
    }
    const fallback = read('backend/src/engine/toolsFallback.ts');
    expect(fallback).toContain("swarmRole?: 'main' | 'subagent'");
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
      expect(doc, rel).toContain('swarmRole');
    }
  });
});
