import { isRecord, nowIso, type JsonValue } from '../domain/core';

export type SchemaIssueCode =
  | 'invalid_type'
  | 'invalid_value'
  | 'too_small'
  | 'too_big'
  | 'invalid_format'
  | 'custom';

export interface SchemaIssue {
  path: readonly (string | number)[];
  message: string;
  code: SchemaIssueCode;
}

export type SafeParseResult<T> = { success: true; data: T; issues: [] } | { success: false; issues: SchemaIssue[] };

type ParseOutcome<T> = { ok: true; value: T } | { ok: false; issues: SchemaIssue[] };

type SchemaParser<T> = (input: unknown, path: readonly (string | number)[]) => ParseOutcome<T>;

export interface Schema<T> {
  readonly kind: string;
  safeParse(input: unknown): SafeParseResult<T>;
  parse(input: unknown): T;
  optional(): Schema<T | undefined>;
  nullable(): Schema<T | null>;
  default(value: T): Schema<T>;
  refine(predicate: (value: T) => boolean, message?: string): Schema<T>;
}

export class SchemaValidationError extends Error {
  readonly issues: SchemaIssue[];

  constructor(issues: SchemaIssue[]) {
    super(issues[0]?.message ?? 'Validation failed');
    this.name = 'SchemaValidationError';
    this.issues = issues;
  }
}

function fail(path: readonly (string | number)[], message: string, code: SchemaIssueCode): ParseOutcome<never> {
  return { ok: false, issues: [{ path, message, code }] };
}

class SchemaImpl<T> implements Schema<T> {
  readonly kind: string;
  private readonly run: SchemaParser<T>;

  constructor(kind: string, run: SchemaParser<T>) {
    this.kind = kind;
    this.run = run;
  }

  safeParse(input: unknown): SafeParseResult<T> {
    const outcome = this.run(input, []);
    return outcome.ok ? { success: true, data: outcome.value, issues: [] } : { success: false, issues: outcome.issues };
  }

  parse(input: unknown): T {
    const outcome = this.run(input, []);
    if (!outcome.ok) throw new SchemaValidationError(outcome.issues);
    return outcome.value;
  }

  optional(): Schema<T | undefined> {
    return new SchemaImpl<T | undefined>(`optional(${this.kind})`, (input, path) => {
      if (input === undefined) return { ok: true, value: undefined };
      return this.run(input, path);
    });
  }

  nullable(): Schema<T | null> {
    return new SchemaImpl<T | null>(`nullable(${this.kind})`, (input, path) => {
      if (input === null) return { ok: true, value: null };
      return this.run(input, path);
    });
  }

  default(value: T): Schema<T> {
    return new SchemaImpl<T>(`default(${this.kind})`, (input, path) => {
      if (input === undefined) return { ok: true, value };
      return this.run(input, path);
    });
  }

  refine(predicate: (value: T) => boolean, message = 'Invalid value'): Schema<T> {
    return new SchemaImpl<T>(`refine(${this.kind})`, (input, path) => {
      const outcome = this.run(input, path);
      if (!outcome.ok) return outcome;
      return predicate(outcome.value) ? outcome : fail(path, message, 'custom');
    });
  }
}

export interface StringOptions {
  minLength?: number;
  maxLength?: number;
  pattern?: RegExp;
  nonEmpty?: boolean;
  trim?: boolean;
}

function string(options: StringOptions = {}): Schema<string> {
  return new SchemaImpl<string>('string', (input, path) => {
    if (typeof input !== 'string') return fail(path, 'Expected a string', 'invalid_type');
    const value = options.trim ? input.trim() : input;
    if (options.nonEmpty && value.length === 0) return fail(path, 'String must not be empty', 'too_small');
    if (options.minLength !== undefined && value.length < options.minLength) {
      return fail(path, `String must be at least ${options.minLength} characters`, 'too_small');
    }
    if (options.maxLength !== undefined && value.length > options.maxLength) {
      return fail(path, `String must be at most ${options.maxLength} characters`, 'too_big');
    }
    if (options.pattern && !options.pattern.test(value)) return fail(path, 'String has an invalid format', 'invalid_format');
    return { ok: true, value };
  });
}

export interface NumberOptions {
  min?: number;
  max?: number;
  integer?: boolean;
}

function number(options: NumberOptions = {}): Schema<number> {
  return new SchemaImpl<number>('number', (input, path) => {
    if (typeof input !== 'number' || !Number.isFinite(input)) return fail(path, 'Expected a number', 'invalid_type');
    if (options.integer && !Number.isInteger(input)) return fail(path, 'Expected an integer', 'invalid_value');
    if (options.min !== undefined && input < options.min) {
      return fail(path, `Number must be at least ${options.min}`, 'too_small');
    }
    if (options.max !== undefined && input > options.max) {
      return fail(path, `Number must be at most ${options.max}`, 'too_big');
    }
    return { ok: true, value: input };
  });
}

function boolean(): Schema<boolean> {
  return new SchemaImpl<boolean>('boolean', (input, path) =>
    typeof input === 'boolean' ? { ok: true, value: input } : fail(path, 'Expected a boolean', 'invalid_type'),
  );
}

function literal<T extends string | number | boolean>(expected: T): Schema<T> {
  return new SchemaImpl<T>(`literal(${String(expected)})`, (input, path) =>
    input === expected ? { ok: true, value: expected } : fail(path, `Expected ${JSON.stringify(expected)}`, 'invalid_value'),
  );
}

function enumOf<T extends string>(values: readonly T[]): Schema<T> {
  const allowed = new Set<string>(values);
  return new SchemaImpl<T>(`enum(${values.join('|')})`, (input, path) =>
    typeof input === 'string' && allowed.has(input)
      ? { ok: true, value: input as T }
      : fail(path, `Expected one of: ${values.join(', ')}`, 'invalid_value'),
  );
}

const UNKNOWN_SCHEMA: Schema<unknown> = new SchemaImpl<unknown>('unknown', (input) => ({ ok: true, value: input }));

function unknown(): Schema<unknown> {
  return UNKNOWN_SCHEMA;
}

type Shape = Record<string, Schema<unknown>>;
type InferShape<S extends Shape> = {
  [K in keyof S]: S[K] extends Schema<infer T> ? T : never;
};
type OptionalKeys<T> = { [K in keyof T]-?: undefined extends T[K] ? K : never }[keyof T];
type InferObject<S extends Shape> = {
  [K in Exclude<keyof InferShape<S>, OptionalKeys<InferShape<S>>>]: InferShape<S>[K];
} & {
  [K in OptionalKeys<InferShape<S>>]?: InferShape<S>[K];
};

function object<S extends Shape>(shape: S): Schema<InferObject<S>> {
  return new SchemaImpl<InferObject<S>>('object', (input, path) => {
    if (!isRecord(input)) return fail(path, 'Expected an object', 'invalid_type');
    const issues: SchemaIssue[] = [];
    const output: Record<string, unknown> = {};
    for (const [key, field] of Object.entries(shape)) {
      const parsed = field.safeParse(input[key]);
      if (parsed.success) {
        output[key] = parsed.data;
      } else {
        for (const issue of parsed.issues) {
          issues.push({ path: [key, ...issue.path], message: issue.message, code: issue.code });
        }
      }
    }
    if (issues.length > 0) return { ok: false, issues };
    return { ok: true, value: output as InferObject<S> };
  });
}

function array<T>(item: Schema<T>, options: { minLength?: number; maxLength?: number } = {}): Schema<T[]> {
  return new SchemaImpl<T[]>('array', (input, path) => {
    if (!Array.isArray(input)) return fail(path, 'Expected an array', 'invalid_type');
    if (options.minLength !== undefined && input.length < options.minLength) {
      return fail(path, `Array must contain at least ${options.minLength} items`, 'too_small');
    }
    if (options.maxLength !== undefined && input.length > options.maxLength) {
      return fail(path, `Array must contain at most ${options.maxLength} items`, 'too_big');
    }
    const issues: SchemaIssue[] = [];
    const output: T[] = [];
    input.forEach((entry, index) => {
      const parsed = item.safeParse(entry);
      if (parsed.success) {
        output.push(parsed.data);
      } else {
        for (const issue of parsed.issues) {
          issues.push({ path: [index, ...issue.path], message: issue.message, code: issue.code });
        }
      }
    });
    return issues.length > 0 ? { ok: false, issues } : { ok: true, value: output };
  });
}

function record<T>(valueSchema: Schema<T>): Schema<Record<string, T>> {
  return new SchemaImpl<Record<string, T>>('record', (input, path) => {
    if (!isRecord(input)) return fail(path, 'Expected an object', 'invalid_type');
    const issues: SchemaIssue[] = [];
    const output: Record<string, T> = {};
    for (const [key, rawValue] of Object.entries(input)) {
      const parsed = valueSchema.safeParse(rawValue);
      if (parsed.success) {
        output[key] = parsed.data;
      } else {
        for (const issue of parsed.issues) {
          issues.push({ path: [key, ...issue.path], message: issue.message, code: issue.code });
        }
      }
    }
    return issues.length > 0 ? { ok: false, issues } : { ok: true, value: output };
  });
}

type InferUnion<T extends readonly Schema<unknown>[]> = T[number] extends Schema<infer U> ? U : never;

function union<const T extends readonly Schema<unknown>[]>(options: T): Schema<InferUnion<T>> {
  return new SchemaImpl<InferUnion<T>>(`union(${options.map((option) => option.kind).join('|')})`, (input, path) => {
    const collected: SchemaIssue[] = [];
    for (const option of options) {
      const outcome = option.safeParse(input);
      if (outcome.success) return { ok: true, value: outcome.data as InferUnion<T> };
      collected.push(...outcome.issues);
    }
    return {
      ok: false,
      issues: collected.length > 0 ? collected : [{ path, message: 'Value did not match any allowed schema', code: 'invalid_value' }],
    };
  });
}

export const s = {
  string,
  number,
  boolean,
  literal,
  enum: enumOf,
  unknown,
  object,
  array,
  record,
  union,
  optional: <T>(schema: Schema<T>): Schema<T | undefined> => schema.optional(),
  nullable: <T>(schema: Schema<T>): Schema<T | null> => schema.nullable(),
};

export function defineSchema<T>(schema: Schema<T>): Schema<T> {
  return schema;
}

export function safeParse<T>(schema: Schema<T>, input: unknown): SafeParseResult<T> {
  return schema.safeParse(input);
}

export function validate<T>(schema: Schema<T>, input: unknown): SchemaIssue[] {
  const result = schema.safeParse(input);
  return result.success ? [] : result.issues;
}

export function isValid<T>(schema: Schema<T>, input: unknown): input is T {
  return schema.safeParse(input).success;
}

export function parseWith<T>(schema: Schema<T>, input: unknown): T {
  return schema.parse(input);
}

export const ISO_TIMESTAMP_PATTERN = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/;

export const IdSchema = defineSchema(s.string({ nonEmpty: true, maxLength: 200 }));
export const NameSchema = defineSchema(s.string({ trim: true, nonEmpty: true, maxLength: 200 }));
export const TimestampSchema = defineSchema(
  s
    .string({ pattern: ISO_TIMESTAMP_PATTERN })
    .refine((value) => !Number.isNaN(Date.parse(value)), 'Timestamp must be a valid ISO date'),
);
export const SortDirectionSchema = defineSchema(s.enum(['asc', 'desc'] as const));

const paginationShape = {
  page: s.number({ integer: true, min: 1 }).default(1),
  pageSize: s.number({ integer: true, min: 1, max: 100 }).default(20),
  cursor: s.string({ nonEmpty: true, maxLength: 200 }).nullable().optional(),
  sortBy: s.string({ nonEmpty: true, maxLength: 100 }).optional(),
  sortDirection: SortDirectionSchema.default('desc'),
};

export const PaginationSchema = defineSchema(s.object(paginationShape));

export type PaginationInput = InferObject<typeof paginationShape>;

export const EntityBaseSchema = defineSchema(
  s.object({
    id: IdSchema,
    createdAt: TimestampSchema,
    updatedAt: TimestampSchema,
  }),
);

export const IdParamsSchema = defineSchema(s.object({ id: IdSchema }));

export const SettingsUpdateSchema = defineSchema(
  s.object({
    key: IdSchema,
    value: s.unknown(),
  }),
);

export const SettingsResetSchema = defineSchema(s.object({ key: IdSchema }));

export const SettingsSectionSchema = defineSchema(
  s.object({
    section: s.string({ nonEmpty: true, maxLength: 100 }),
  }),
);

export const SearchQuerySchema = defineSchema(
  s.object({
    query: s.string({ trim: true, maxLength: 500 }).optional(),
    limit: s.number({ integer: true, min: 1, max: 200 }).default(50),
  }),
);

export const JsonValueSchema: Schema<JsonValue> = new SchemaImpl<JsonValue>('json', (input, path) => {
  if (input === null) return { ok: true, value: null };
  if (typeof input === 'string' || typeof input === 'number' || typeof input === 'boolean') {
    return typeof input === 'number' && !Number.isFinite(input) ? fail(path, 'Expected a finite JSON number', 'invalid_value') : { ok: true, value: input };
  }
  if (Array.isArray(input)) {
    const parsedItems = array(JsonValueSchema).safeParse(input);
    return parsedItems.success ? { ok: true, value: parsedItems.data } : { ok: false, issues: parsedItems.issues };
  }
  if (isRecord(input)) {
    const parsedRecord = record(JsonValueSchema).safeParse(input);
    return parsedRecord.success ? { ok: true, value: parsedRecord.data } : { ok: false, issues: parsedRecord.issues };
  }
  return fail(path, 'Expected a JSON value', 'invalid_type');
});

export const DeleteResultSchema = defineSchema(s.object({ id: IdSchema, deleted: s.literal(true) }));

export const HealthStatusSchema = defineSchema(s.enum(['ok', 'degraded'] as const));

export function createTimestamp(): string {
  return nowIso();
}
