export interface CommandContext {
  clientId: string;
  send: (payload: unknown) => void;
  broadcast: (payload: unknown) => void;
}

export type CommandHandler = (params: Record<string, unknown>, ctx: CommandContext) => unknown | Promise<unknown>;

export interface RegisteredCommand {
  type: string;
  handler: CommandHandler;
}

export class CommandRegistry {
  private readonly handlers = new Map<string, CommandHandler>();

  register(type: string, handler: CommandHandler): this {
    if (this.handlers.has(type)) throw new Error(`Duplicate command registration: ${type}`);
    this.handlers.set(type, handler);
    return this;
  }

  has(type: string): boolean {
    return this.handlers.has(type);
  }

  list(): string[] {
    return [...this.handlers.keys()].sort();
  }

  async dispatch(type: string, params: Record<string, unknown>, ctx: CommandContext): Promise<unknown> {
    const handler = this.handlers.get(type);
    if (!handler) {
      const error = new Error(`Unknown command: ${type}`) as Error & { code?: string };
      error.code = 'unknown_command';
      throw error;
    }
    return handler(params, ctx);
  }
}
