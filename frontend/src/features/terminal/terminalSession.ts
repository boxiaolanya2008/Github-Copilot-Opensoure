import { onServerEvent, wsInvoke } from '@/protocol/client';
import {
  TERMINAL_ALIAS_RPC,
  TERMINAL_EVENTS,
  TERMINAL_RPC,
  isTerminalExitEvent,
  isTerminalOutputEvent,
  terminalEventSessionId,
  type TerminalKillResult,
  type TerminalListResult,
  type TerminalOutputEvent,
  type TerminalResizeResult,
  type TerminalSpawnRequest,
  type TerminalSpawnResult,
  type TerminalSubscribeResult,
} from '@shared/domain/terminal';

export async function spawnTerminalSession(request: TerminalSpawnRequest): Promise<TerminalSpawnResult> {
  return wsInvoke<TerminalSpawnResult>(TERMINAL_ALIAS_RPC.create, { request });
}

export async function subscribeTerminalSession(ptyId: string): Promise<TerminalSubscribeResult> {
  return wsInvoke<TerminalSubscribeResult>(TERMINAL_RPC.ptySubscribe, { ptyId });
}

export async function listTerminalSessions(workspaceId?: string): Promise<TerminalListResult> {
  return wsInvoke<TerminalListResult>(TERMINAL_ALIAS_RPC.list, workspaceId ? { workspaceId } : {});
}

export async function writeTerminalSession(ptyId: string, data: string): Promise<void> {
  await wsInvoke(TERMINAL_ALIAS_RPC.input, { ptyId, terminalId: ptyId, data });
}

export async function resizeTerminalSession(ptyId: string, cols: number, rows: number): Promise<TerminalResizeResult> {
  return wsInvoke<TerminalResizeResult>(TERMINAL_ALIAS_RPC.resize, { ptyId, cols, rows });
}

export async function killTerminalSession(ptyId: string): Promise<TerminalKillResult> {
  return wsInvoke<TerminalKillResult>(TERMINAL_ALIAS_RPC.close, { ptyId });
}

export async function getTerminalExitStatus(ptyId: string): Promise<number | null> {
  return wsInvoke<number | null>(TERMINAL_RPC.ptyExitstatus, { ptyId });
}

export function decodeTerminalOutputData(event: Pick<TerminalOutputEvent, 'data' | 'encoding'>): string {
  if (event.encoding !== 'base64') return event.data;
  try {
    const binary = atob(event.data);
    const bytes = new Uint8Array(binary.length);
    for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index);
    return new TextDecoder().decode(bytes);
  } catch {
    return event.data;
  }
}

export interface TerminalEventHandlers {
  onOutput: (data: string, stream?: TerminalOutputEvent['stream']) => void;
  onExit: (exitCode: number | null) => void;
}

export function attachTerminalListener(ptyId: string, handlers: TerminalEventHandlers): () => void {
  return onServerEvent((event) => {
    if (isTerminalOutputEvent(event)) {
      if (terminalEventSessionId(event) === ptyId) handlers.onOutput(decodeTerminalOutputData(event), event.stream);
      return;
    }
    if (isTerminalExitEvent(event)) {
      if (terminalEventSessionId(event) === ptyId) handlers.onExit(event.exitCode);
    }
  });
}

export { TERMINAL_EVENTS };
