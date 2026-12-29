import { WS_ERROR_CODES } from '@copilot-rebuild/shared';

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

export class CommandError extends Error {
  readonly code: string;
  readonly publicError: unknown;
  readonly data: unknown;

  constructor(message: string, options: { code?: string; publicError?: unknown; data?: unknown } = {}) {
    super(message);
    this.name = 'CommandError';
    this.code = options.code ?? WS_ERROR_CODES.internalError;
    this.publicError = options.publicError;
    this.data = options.data;
  }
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
    if (!handler) throw new CommandError(`Unknown command: ${type}`, { code: WS_ERROR_CODES.unknownCommand });
    return handler(params, ctx);
  }
}
