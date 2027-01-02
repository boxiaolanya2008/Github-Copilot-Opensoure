export type SwarmCommandName = '/swarm' | '/swarm-stop';

export interface ParsedSwarmCommand {
  command: SwarmCommandName | null;
  prompt: string;
  name?: string;
  count?: number;
}

// Manual orchestration commands are retired; sub-agents are spawned automatically from normal turns.
export function parseSwarmCommand(text: string): ParsedSwarmCommand {
  return { command: null, prompt: (text ?? '').trim() };
}

export function isSwarmCommand(_text: string): boolean {
  return false;
}
