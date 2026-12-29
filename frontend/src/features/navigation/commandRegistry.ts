import { useSyncExternalStore } from 'react';

export interface CommandInvocationContext {
  source: 'shortcut' | 'palette';
  event?: KeyboardEvent;
}

export type CommandHandler = (context: CommandInvocationContext) => void | Promise<void>;

const handlers = new Map<string, CommandHandler>();
const listeners = new Set<() => void>();
let registryVersion = 0;

function notify(): void {
  registryVersion += 1;
  for (const listener of listeners) listener();
}

export function registerCommandHandler(commandId: string, handler: CommandHandler): () => void {
  handlers.set(commandId, handler);
  notify();
  return () => {
    if (handlers.get(commandId) === handler) {
      handlers.delete(commandId);
      notify();
    }
  };
}

export function hasCommandHandler(commandId: string): boolean {
  return handlers.has(commandId);
}

export function listRegisteredCommandIds(): string[] {
  return [...handlers.keys()];
}

export function runCommand(commandId: string, context: CommandInvocationContext): boolean {
  const handler = handlers.get(commandId);
  if (!handler) return false;
  try {
    const result = handler(context);
    if (result && typeof (result as Promise<void>).catch === 'function') {
      (result as Promise<void>).catch((error) => {
        console.error(`[commands] ${commandId} failed`, error);
      });
    }
  } catch (error) {
    console.error(`[commands] ${commandId} failed`, error);
  }
  return true;
}

export function subscribeCommandRegistry(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useCommandRegistryVersion(): number {
  return useSyncExternalStore(
    subscribeCommandRegistry,
    () => registryVersion,
    () => registryVersion,
  );
}
