import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { SLASH_COMMANDS, filterSlashCommands } from '../frontend/src/features/composer/slashCommands';
import { isSwarmCommand, parseSwarmCommand } from '../frontend/src/features/swarm/slashSwarm';

const MESSAGE_COMPOSER_PATH = fileURLToPath(
  new URL('../frontend/src/features/composer/MessageComposer.tsx', import.meta.url),
);

function readComposer(): string {
  return readFileSync(MESSAGE_COMPOSER_PATH, 'utf8').replace(/\r\n/g, '\n');
}

describe('S06 /swarm slash command registry', () => {
  it('registers /swarm right after /fleet with the requested metadata', () => {
    const swarm = SLASH_COMMANDS.find((entry) => entry.command === '/swarm');
    expect(swarm).toEqual({
      command: '/swarm',
      label: 'Start swarm',
      description: 'Start orchestration mode with multiple sub-agents. Accepts a message after the command.',
      surfaces: ['workspace', 'chat', 'home', 'draft'],
      keywords: ['swarm', 'orchestrate', 'parallel', 'subagent', 'agents', 'fleet', 'delegate'],
    });
    const fleetIndex = SLASH_COMMANDS.findIndex((entry) => entry.command === '/fleet');
    const swarmIndex = SLASH_COMMANDS.findIndex((entry) => entry.command === '/swarm');
    expect(swarmIndex).toBe(fleetIndex + 1);
  });

  it('registers /swarm-stop next to /swarm', () => {
    const stop = SLASH_COMMANDS.find((entry) => entry.command === '/swarm-stop');
    expect(stop).toBeDefined();
    expect(stop?.label).toBe('Stop swarm');
    expect(stop?.surfaces).toEqual(['workspace', 'chat', 'home', 'draft']);
    expect(stop?.keywords).toContain('stop');
    expect(stop?.keywords).toContain('abort');
    const swarmIndex = SLASH_COMMANDS.findIndex((entry) => entry.command === '/swarm');
    const stopIndex = SLASH_COMMANDS.findIndex((entry) => entry.command === '/swarm-stop');
    expect(stopIndex).toBe(swarmIndex + 1);
  });

  it('ranks /swarm first when filtering by "swarm"', () => {
    expect(filterSlashCommands('swarm')[0].command).toBe('/swarm');
    expect(filterSlashCommands('swarm').map((entry) => entry.command)).toContain('/swarm-stop');
    expect(filterSlashCommands('swarm-stop')[0].command).toBe('/swarm-stop');
  });

  it('keeps both commands on every composer surface and uses registry order for empty query', () => {
    for (const surface of ['workspace', 'chat', 'home', 'draft']) {
      const commands = filterSlashCommands('', surface).map((entry) => entry.command);
      expect(commands).toContain('/swarm');
      expect(commands).toContain('/swarm-stop');
    }
    const all = filterSlashCommands('').map((entry) => entry.command);
    expect(all.indexOf('/swarm-stop')).toBe(all.indexOf('/swarm') + 1);
  });
});

describe('S06 parseSwarmCommand', () => {
  it('parses a plain /swarm prompt', () => {
    expect(parseSwarmCommand('/swarm 帮我重构项目')).toEqual({ command: '/swarm', prompt: '帮我重构项目' });
  });

  it('extracts --name before the prompt', () => {
    expect(parseSwarmCommand('/swarm --name 调研 任务')).toEqual({
      command: '/swarm',
      prompt: '任务',
      name: '调研',
    });
    expect(parseSwarmCommand('/swarm --name=调研 任务 细节')).toEqual({
      command: '/swarm',
      prompt: '任务 细节',
      name: '调研',
    });
  });

  it('treats a leading number as the suggested sub-agent count', () => {
    expect(parseSwarmCommand('/swarm 3 分析这些文件')).toEqual({
      command: '/swarm',
      prompt: '分析这些文件',
      count: 3,
    });
    expect(parseSwarmCommand('/swarm 4 --name 审计 审查代码')).toEqual({
      command: '/swarm',
      prompt: '审查代码',
      name: '审计',
      count: 4,
    });
    expect(parseSwarmCommand('/swarm 0 分析')).toEqual({ command: '/swarm', prompt: '0 分析' });
  });

  it('keeps the remaining text verbatim as prompt and handles empty prompts', () => {
    expect(parseSwarmCommand('  /swarm   ')).toEqual({ command: '/swarm', prompt: '' });
    expect(parseSwarmCommand('/swarm --name')).toEqual({ command: '/swarm', prompt: '--name' });
    expect(parseSwarmCommand('/swarm line one\nline two')).toEqual({
      command: '/swarm',
      prompt: 'line one line two',
    });
  });

  it('parses /swarm-stop and ignores non-swarm text', () => {
    expect(parseSwarmCommand('/swarm-stop')).toEqual({ command: '/swarm-stop', prompt: '' });
    expect(parseSwarmCommand('  /swarm-stop now ')).toEqual({ command: '/swarm-stop', prompt: 'now' });
    expect(parseSwarmCommand('/swarming stuff')).toEqual({ command: null, prompt: '/swarming stuff' });
    expect(parseSwarmCommand('/fleet do it')).toEqual({ command: null, prompt: '/fleet do it' });
    expect(parseSwarmCommand('hello')).toEqual({ command: null, prompt: 'hello' });
    expect(parseSwarmCommand('')).toEqual({ command: null, prompt: '' });
  });

  it('isSwarmCommand matches only /swarm and /swarm-stop', () => {
    expect(isSwarmCommand('/swarm build it')).toBe(true);
    expect(isSwarmCommand('/swarm-stop')).toBe(true);
    expect(isSwarmCommand('/swarm')).toBe(true);
    expect(isSwarmCommand('/swarmish')).toBe(false);
    expect(isSwarmCommand('/fleet build it')).toBe(false);
    expect(isSwarmCommand('build it')).toBe(false);
  });
});

describe('S06 MessageComposer swarm command contract', () => {
  const composer = readComposer();

  it('imports the pure parser and accepts an onSwarmCommand prop', () => {
    expect(composer).toMatch(/import\s*\{[^}]*\bparseSwarmCommand\b[^}]*\}\s*from\s*['"]@\/features\/swarm\/slashSwarm['"]/);
    expect(composer).toMatch(/onSwarmCommand\?:\s*\(parsed:\s*ParsedSwarmCommand\)\s*=>/);
    expect(composer).toMatch(/onSwarmCommand,/);
  });

  it('submits swarm commands through onSwarmCommand before onSend and clears the composer', () => {
    const submitSwarm = composer.match(/const submitSwarmCommand = useCallback\([\s\S]*?\n  \}, \[[^\]]*\]\);/);
    expect(submitSwarm, 'submitSwarmCommand callback must exist').not.toBeNull();
    const body = submitSwarm?.[0] ?? '';
    expect(body).toContain('if (!onSwarmCommand) return false;');
    expect(body).toContain('parseSwarmCommand(value)');
    expect(body).toContain('onSwarmCommand(parsed)');
    expect(body).toContain('clearComposer()');

    const submit = composer.match(/const submit = useCallback\(\(\) => \{[\s\S]*?\n  \}, \[[^\]]*\]\);/);
    expect(submit).not.toBeNull();
    const submitBody = submit?.[0] ?? '';
    expect(submitBody).toMatch(/if \(submitSwarmCommand\(\)\) return;\s*\n\s*onSend\(/);
    expect(submitBody.indexOf('submitSwarmCommand()')).toBeLessThan(submitBody.indexOf('onSend('));
  });

  it('handles Enter submit for /swarm before the generic onSubmitCommand path', () => {
    const keyDown = composer.slice(composer.indexOf("if (event.key === 'Enter' && !event.shiftKey)"));
    const swarmCall = keyDown.indexOf('if (submitSwarmCommand()) return;');
    const legacyCommand = keyDown.indexOf('onSubmitCommand?.(command');
    const finalSubmit = keyDown.indexOf('submit();');
    expect(swarmCall).toBeGreaterThanOrEqual(0);
    expect(legacyCommand).toBeGreaterThan(swarmCall);
    expect(finalSubmit).toBeGreaterThan(legacyCommand);
  });

  it('falls back to onSubmitCommand/onSend when onSwarmCommand is not provided', () => {
    const submitSwarm = composer.match(/const submitSwarmCommand = useCallback\([\s\S]*?\n  \}, \[[^\]]*\]\);/)?.[0] ?? '';
    expect(submitSwarm).toContain('if (!onSwarmCommand) return false;');
    expect(submitSwarm).not.toContain('onSend(');
    const submit = composer.match(/const submit = useCallback\(\(\) => \{[\s\S]*?\n  \}, \[[^\]]*\]\);/)?.[0] ?? '';
    expect(submit).toContain('onSend(value, attachments.length > 0 ? attachments : undefined)');
  });

  it('keeps slash popup insertion of "/swarm " with a trailing space for follow-up text', () => {
    expect(composer).toContain('insertText: `${entry.command} `');
  });
});
