import { RpcError, type RpcErrorCode, type RpcErrorShape } from '@copilot-rebuild/shared';

export interface CommandContext {
  clientId: string;
  emit: (method: string, params?: unknown, targetClientId?: string) => void;
  broadcast: (method: string, params?: unknown) => void;
}

export type CommandHandler<TParams = any, TResult = any> = (
  params: TParams,
  ctx: CommandContext,
) => TResult | Promise<TResult>;

export type RegisterCommandsFn = (registry: CommandRegistry, deps: unknown) => void;

export type ParamValidator<TParams = unknown> = (params: unknown, method: string) => TParams;

export interface CommandOptions<TParams = unknown> {
  validate?: ParamValidator<TParams>;
}

interface RegisteredCommand {
  method: string;
  handler: CommandHandler;
  validate?: ParamValidator;
}

export function toRpcError(error: unknown, fallbackCode: RpcErrorCode, context: string): RpcError {
  if (error instanceof RpcError) return error;
  const message = error instanceof Error ? error.message : String(error);
  const shape: RpcErrorShape = { code: fallbackCode, message: message ? `${context}: ${message}` : context };
  return new RpcError(shape.code, shape.message);
}

export class CommandRegistry {
  private readonly commands = new Map<string, RegisteredCommand>();

  register<TParams = any, TResult = any>(
    method: string,
    handler: CommandHandler<TParams, TResult>,
    options: CommandOptions<TParams> = {},
  ): this {
    if (!method || method.trim().length === 0) {
      throw new Error('RPC method name must be a non-empty string');
    }
    if (this.commands.has(method)) {
      throw new Error(`Duplicate RPC method registration: ${method}`);
    }
    this.commands.set(method, {
      method,
      handler: handler as CommandHandler,
      validate: options.validate as ParamValidator | undefined,
    });
    return this;
  }

  has(method: string): boolean {
    return this.commands.has(method);
  }

  list(): string[] {
    return [...this.commands.keys()].sort();
  }

  async dispatch(method: string, params: unknown, ctx: CommandContext): Promise<unknown> {
    const command = this.commands.get(method);
    if (!command) {
      throw new RpcError('NOT_FOUND', `Unknown RPC method: ${method}`);
    }
    let input: unknown = params;
    if (command.validate) {
      try {
        input = command.validate(params, method);
      } catch (error) {
        throw toRpcError(error, 'BAD_REQUEST', `Invalid params for ${method}`);
      }
    }
    try {
      return await command.handler(input, ctx);
    } catch (error) {
      throw toRpcError(error, 'INTERNAL', `Command ${method} failed`);
    }
  }
}
