export type SwarmCommandName = '/swarm' | '/swarm-stop';

export interface ParsedSwarmCommand {
  command: SwarmCommandName | null;
  prompt: string;
  name?: string;
  count?: number;
}

const SWARM_STOP = '/swarm-stop';
const SWARM_START = '/swarm';

function stripCommand(trimmed: string, command: string): string | null {
  if (trimmed === command) return '';
  if (trimmed.startsWith(command) && /\s/.test(trimmed[command.length] ?? '')) {
    return trimmed.slice(command.length).trim();
  }
  return null;
}

function parsePositiveInteger(token: string): number | null {
  if (!/^\d+$/.test(token)) return null;
  const value = Number.parseInt(token, 10);
  return Number.isSafeInteger(value) && value > 0 ? value : null;
}

export function parseSwarmCommand(text: string): ParsedSwarmCommand {
  const trimmed = (text ?? '').trim();
  const stopRest = stripCommand(trimmed, SWARM_STOP);
  if (stopRest !== null) return { command: SWARM_STOP, prompt: stopRest };
  const startRest = stripCommand(trimmed, SWARM_START);
  if (startRest === null) return { command: null, prompt: trimmed };

  const tokens = startRest.split(/\s+/).filter(Boolean);
  let name: string | undefined;
  let count: number | undefined;
  let index = 0;
  while (index < tokens.length) {
    const token = tokens[index];
    if (token.startsWith('--name=')) {
      const value = token.slice('--name='.length);
      if (value && name === undefined) name = value;
      index += 1;
      continue;
    }
    if (token === '--name') {
      const value = tokens[index + 1];
      if (!value) break;
      if (name === undefined) name = value;
      index += 2;
      continue;
    }
    if (count === undefined) {
      const parsed = parsePositiveInteger(token);
      if (parsed !== null) {
        count = parsed;
        index += 1;
        continue;
      }
    }
    break;
  }

  const prompt = tokens.slice(index).join(' ');
  const result: ParsedSwarmCommand = { command: SWARM_START, prompt };
  if (name !== undefined) result.name = name;
  if (count !== undefined) result.count = count;
  return result;
}

export function isSwarmCommand(text: string): boolean {
  return parseSwarmCommand(text).command !== null;
}
