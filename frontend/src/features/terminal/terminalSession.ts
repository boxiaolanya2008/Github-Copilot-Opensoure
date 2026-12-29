import { onServerEvent, wsInvoke } from '@/protocol/client';
import {
  TERMINAL_EVENTS,
  TERMINAL_RPC,
  isTerminalExitEvent,
  isTerminalOutputEvent,
  type TerminalKillResult,
  type TerminalResizeResult,
  type TerminalSpawnRequest,
  type TerminalSpawnResult,
  type TerminalSubscribeResult,
} from '@shared/domain/terminal';

export async function spawnTerminalSession(request: TerminalSpawnRequest): Promise<TerminalSpawnResult> {
  return wsInvoke<TerminalSpawnResult>(TERMINAL_RPC.ptySpawn, { request });
}

export async function subscribeTerminalSession(ptyId: string): Promise<TerminalSubscribeResult> {
  return wsInvoke<TerminalSubscribeResult>(TERMINAL_RPC.ptySubscribe, { ptyId });
}

export async function writeTerminalSession(ptyId: string, data: string): Promise<void> {
  await wsInvoke(TERMINAL_RPC.ptyWrite, { ptyId, data });
}

export async function resizeTerminalSession(ptyId: string, cols: number, rows: number): Promise<TerminalResizeResult> {
  return wsInvoke<TerminalResizeResult>(TERMINAL_RPC.ptyResize, { ptyId, cols, rows });
}

export async function killTerminalSession(ptyId: string): Promise<TerminalKillResult> {
  return wsInvoke<TerminalKillResult>(TERMINAL_RPC.ptyKill, { ptyId });
}

export async function getTerminalExitStatus(ptyId: string): Promise<number | null> {
  return wsInvoke<number | null>(TERMINAL_RPC.ptyExitstatus, { ptyId });
}

export interface TerminalEventHandlers {
  onOutput: (data: string) => void;
  onExit: (exitCode: number | null) => void;
}

export function attachTerminalListener(ptyId: string, handlers: TerminalEventHandlers): () => void {
  return onServerEvent((event) => {
    if (isTerminalOutputEvent(event)) {
      if (event.ptyId === ptyId) handlers.onOutput(event.data);
      return;
    }
    if (isTerminalExitEvent(event)) {
      if (event.ptyId === ptyId) handlers.onExit(event.exitCode);
    }
  });
}

export { TERMINAL_EVENTS };
