import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { SLASH_COMMANDS, filterSlashCommands } from '../frontend/src/features/composer/slashCommands';

const MESSAGE_COMPOSER_PATH = fileURLToPath(
  new URL('../frontend/src/features/composer/MessageComposer.tsx', import.meta.url),
);

function readComposer(): string {
  return readFileSync(MESSAGE_COMPOSER_PATH, 'utf8').replace(/\r\n/g, '\n');
}

describe('S06 manual /swarm command removed', () => {
  it('does not register /swarm or /swarm-stop', () => {
    const commands = SLASH_COMMANDS.map((entry) => entry.command);
    expect(commands).not.toContain('/swarm');
    expect(commands).not.toContain('/swarm-stop');
  });

  it('keeps /fleet and its neighbours in registry order', () => {
    const fleetIndex = SLASH_COMMANDS.findIndex((entry) => entry.command === '/fleet');
    expect(fleetIndex).toBeGreaterThanOrEqual(0);
    expect(SLASH_COMMANDS[fleetIndex].command).toBe('/fleet');
    expect(SLASH_COMMANDS[fleetIndex + 1].command).toBe('/init');
  });

  it('never returns /swarm commands when filtering by "swarm"', () => {
    const commands = filterSlashCommands('swarm').map((entry) => entry.command);
    expect(commands).not.toContain('/swarm');
    expect(commands).not.toContain('/swarm-stop');
    expect(filterSlashCommands('swarm-stop').map((entry) => entry.command)).not.toContain('/swarm-stop');
  });

  it('omits /swarm commands on every composer surface', () => {
    for (const surface of ['workspace', 'chat', 'home', 'draft']) {
      const commands = filterSlashCommands('', surface).map((entry) => entry.command);
      expect(commands).not.toContain('/swarm');
      expect(commands).not.toContain('/swarm-stop');
    }
  });
});

describe('S06 MessageComposer has no swarm command hook', () => {
  const composer = readComposer();

  it('does not import the swarm command parser', () => {
    expect(composer).not.toMatch(/parseSwarmCommand/);
    expect(composer).not.toMatch(/isSwarmCommand/);
    expect(composer).not.toMatch(/features\/swarm\/slashSwarm/);
  });

  it('does not accept or use an onSwarmCommand prop', () => {
    expect(composer).not.toContain('onSwarmCommand');
    expect(composer).not.toContain('ParsedSwarmCommand');
    expect(composer).not.toContain('submitSwarmCommand');
  });

  it('submits regular messages through onSend', () => {
    const submit = composer.match(/const submit = useCallback\(\(\) => \{[\s\S]*?\n  \}, \[[^\]]*\]\);/);
    expect(submit).not.toBeNull();
    const body = submit?.[0] ?? '';
    expect(body).toContain('onSend(value, attachments.length > 0 ? attachments : undefined)');
    expect(body).toContain('clearComposer()');
  });

  it('keeps Enter submit routing slash text through onSubmitCommand before submit', () => {
    const keyDown = composer.slice(composer.indexOf("if (event.key === 'Enter' && !event.shiftKey)"));
    const legacyCommand = keyDown.indexOf('onSubmitCommand?.(command');
    const finalSubmit = keyDown.indexOf('submit();');
    expect(legacyCommand).toBeGreaterThanOrEqual(0);
    expect(finalSubmit).toBeGreaterThan(legacyCommand);
  });
});
