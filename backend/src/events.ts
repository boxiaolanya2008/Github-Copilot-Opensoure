import type { RpcEventFrame } from '@copilot-rebuild/shared';

export type EventSender = (frame: RpcEventFrame) => void;

export class EventBus {
  private readonly clients = new Map<string, EventSender>();

  addClient(clientId: string, sender: EventSender): void {
    this.clients.set(clientId, sender);
  }

  removeClient(clientId: string): void {
    this.clients.delete(clientId);
  }

  broadcast(method: string, params?: unknown): void {
    const frame: RpcEventFrame = { kind: 'event', method, params };
    for (const sender of this.clients.values()) {
      try {
        sender(frame);
      } catch {
        // A dead socket is removed on close; ignore send failures here.
      }
    }
  }

  sendTo(clientId: string, method: string, params?: unknown): void {
    const sender = this.clients.get(clientId);
    if (!sender) return;
    try {
      sender({ kind: 'event', method, params });
    } catch {
      // The connection layer removes closed sockets; a failed send must not abort the command.
    }
  }

  clientCount(): number {
    return this.clients.size;
  }
}
