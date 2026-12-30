import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent,
} from 'react';
import { createPortal } from 'react-dom';

export interface McpElicitationRequest {
  id?: string;
  serverName?: string;
  message: string;
  requestedSchema?: Record<string, unknown>;
  url?: string;
  mode?: string;
  elicitationSource?: string;
  queuedCount?: number;
}

export interface McpElicitationDialogProps {
  open: boolean;
  request: McpElicitationRequest | null;
  onAccept?: (payload: unknown) => void | Promise<void>;
  onDecline?: () => void;
  onCancel?: () => void;
  onOpenUrl?: (url: string) => void | Promise<void>;
  pending?: boolean;
  className?: string;
}

type FieldKind = 'string' | 'number' | 'integer' | 'boolean' | 'enum' | 'multi_enum';

interface ChoiceOption {
  id: string;
  label: string;
  value: unknown;
  description?: string;
}

interface ItemConstraints {
  minLength?: number;
  maxLength?: number;
  pattern?: string;
  format?: string;
}

interface SchemaField extends ItemConstraints {
  name: string;
  label: string;
  description?: string;
  kind: FieldKind;
  required: boolean;
  defaultValue?: unknown;
  options?: ChoiceOption[];
  minimum?: number;
  maximum?: number;
  minItems?: number;
  maxItems?: number;
  itemConstraints?: ItemConstraints;
  allowFreeform: boolean;
  allowUnset?: boolean;
}

interface ParsedSchema {
  fields: SchemaField[];
}

type FieldValues = Record<string, unknown>;

const OTHER_PREFIX = '__copilot_elicitation_other__:';
const COPILOT_SOURCE = '__copilot_agent__';

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function nonEmptyString(value: unknown): string | undefined {
  return typeof value === 'string' && value.trim().length > 0 ? value : undefined;
}

function finiteNumber(value: unknown): number | undefined {
  return typeof value === 'number' && Number.isFinite(value) ? value : undefined;
}

function isOtherValue(value: unknown): value is string {
  return typeof value === 'string' && value.startsWith(OTHER_PREFIX);
}

function otherText(value: string): string {
  return value.slice(OTHER_PREFIX.length);
}

function makeOther(text: string): string {
  return `${OTHER_PREFIX}${text}`;
}

function optionLabel(value: unknown, rawLabel: unknown, index: number): string {
  const candidate = rawLabel ?? value;
  if (typeof candidate === 'string') return candidate;
  if (typeof candidate === 'number' || typeof candidate === 'boolean') return String(candidate);
  return `Option ${index + 1}`;
}

function makeOption(value: unknown, rawLabel: unknown, index: number, description?: unknown): ChoiceOption {
  const option: ChoiceOption = { id: String(index), label: optionLabel(value, rawLabel, index), value };
  const desc = nonEmptyString(description);
  if (desc) option.description = desc;
  return option;
}

function optionsFromEnum(prop: Record<string, unknown>): ChoiceOption[] | undefined {
  if (Array.isArray(prop.enum)) {
    const names = Array.isArray(prop.enumNames) ? prop.enumNames : [];
    return prop.enum.map((value, index) => makeOption(value, names[index], index));
  }
  if (Array.isArray(prop.oneOf)) {
    const options = prop.oneOf
      .filter(isRecord)
      .map((entry, index) => makeOption(entry.const, entry.title, index, entry.description));
    return options.length > 0 ? options : undefined;
  }
  return undefined;
}

function optionsFromItems(prop: Record<string, unknown>): ChoiceOption[] | undefined {
  if (!isRecord(prop.items)) return undefined;
  const items = prop.items;
  if (Array.isArray(items.enum)) return items.enum.map((value, index) => makeOption(value, undefined, index));
  if (Array.isArray(items.anyOf)) {
    const options = items.anyOf
      .filter(isRecord)
      .map((entry, index) => makeOption(entry.const, entry.title, index, entry.description));
    return options.length > 0 ? options : undefined;
  }
  return undefined;
}

function optionsFromSuggestions(prop: Record<string, unknown>): ChoiceOption[] | undefined {
  const suggestions = prop['x-openai-suggestions'];
  if (prop.type !== 'string' || !Array.isArray(suggestions)) return undefined;
  const options = suggestions
    .filter(isRecord)
    .filter((entry) => typeof entry.const === 'string')
    .map((entry, index) => makeOption(entry.const, entry.title, index, entry.description));
  return options.length > 0 ? options : undefined;
}

function resolveChoice(
  prop: Record<string, unknown>,
): { kind: 'enum' | 'multi_enum'; options: ChoiceOption[]; suggested: boolean } | undefined {
  const direct = optionsFromEnum(prop);
  if (direct) return { kind: 'enum', options: direct, suggested: false };
  if (prop.type === 'array') {
    const multi = optionsFromItems(prop);
    if (multi) return { kind: 'multi_enum', options: multi, suggested: false };
    const suggested = isRecord(prop.items) ? optionsFromSuggestions(prop.items) : undefined;
    return suggested ? { kind: 'multi_enum', options: suggested, suggested: true } : undefined;
  }
  const suggested = optionsFromSuggestions(prop);
  return suggested ? { kind: 'enum', options: suggested, suggested: true } : undefined;
}

function constraintsOf(prop: Record<string, unknown>): ItemConstraints {
  const constraints: ItemConstraints = {};
  const minLength = finiteNumber(prop.minLength);
  const maxLength = finiteNumber(prop.maxLength);
  const pattern = nonEmptyString(prop.pattern);
  const format = nonEmptyString(prop.format);
  if (minLength !== undefined) constraints.minLength = minLength;
  if (maxLength !== undefined) constraints.maxLength = maxLength;
  if (pattern !== undefined) constraints.pattern = pattern;
  if (format !== undefined) constraints.format = format;
  return constraints;
}

function resolveKind(prop: Record<string, unknown>, choice: ReturnType<typeof resolveChoice>): FieldKind {
  if (choice) return choice.kind;
  if (prop.type === 'number') return 'number';
  if (prop.type === 'integer') return 'integer';
  if (prop.type === 'boolean') return 'boolean';
  return 'string';
}

function parseSchema(schema: Record<string, unknown> | undefined, allowFreeformByDefault: boolean): ParsedSchema {
  if (!isRecord(schema)) return { fields: [] };
  const properties = isRecord(schema.properties) ? schema.properties : {};
  const required = new Set(
    Array.isArray(schema.required) ? schema.required.filter((value): value is string => typeof value === 'string') : [],
  );
  const fieldOrder = Array.isArray(schema['x-copilot-field-order'])
    ? schema['x-copilot-field-order'].filter((value): value is string => typeof value === 'string')
    : [];
  const entries = Object.entries(properties).filter((entry): entry is [string, Record<string, unknown>] =>
    isRecord(entry[1]),
  );
  const remaining = new Map(entries);
  const ordered: [string, Record<string, unknown>][] = [];
  for (const name of fieldOrder) {
    const prop = remaining.get(name);
    if (prop) {
      ordered.push([name, prop]);
      remaining.delete(name);
    }
  }
  for (const entry of remaining.entries()) ordered.push(entry);

  const fields = ordered.map(([name, prop]): SchemaField => {
    const choice = resolveChoice(prop);
    const kind = resolveKind(prop, choice);
    const field: SchemaField = {
      name,
      label: nonEmptyString(prop.title) ?? name,
      kind,
      required: required.has(name),
      ...constraintsOf(prop),
      allowFreeform:
        choice?.suggested === true
          ? true
          : typeof prop['x-copilot-allow-freeform'] === 'boolean'
            ? (prop['x-copilot-allow-freeform'] as boolean)
            : allowFreeformByDefault,
    };
    const description = nonEmptyString(prop.description);
    if (description) field.description = description;
    if (prop.default !== undefined) field.defaultValue = prop.default;
    if (choice) field.options = choice.options;
    const minimum = finiteNumber(prop.minimum);
    const maximum = finiteNumber(prop.maximum);
    const minItems = finiteNumber(prop.minItems);
    const maxItems = finiteNumber(prop.maxItems);
    if (minimum !== undefined) field.minimum = minimum;
    if (maximum !== undefined) field.maximum = maximum;
    if (minItems !== undefined) field.minItems = minItems;
    if (maxItems !== undefined) field.maxItems = maxItems;
    if (kind === 'multi_enum' && isRecord(prop.items)) field.itemConstraints = constraintsOf(prop.items);
    if (typeof prop['x-copilot-allow-unset'] === 'boolean') {
      field.allowUnset = prop['x-copilot-allow-unset'] as boolean;
    }
    return field;
  });
  return { fields };
}

function optionMatchesValue(option: ChoiceOption, value: unknown): boolean {
  return JSON.stringify(option.value) === JSON.stringify(value);
}

function buildDefaults(fields: SchemaField[]): FieldValues {
  const values: FieldValues = {};
  for (const field of fields) {
    switch (field.kind) {
      case 'boolean':
        if (typeof field.defaultValue === 'boolean') values[field.name] = field.defaultValue;
        else if (!field.allowUnset) values[field.name] = false;
        break;
      case 'multi_enum':
        values[field.name] = Array.isArray(field.defaultValue)
          ? field.defaultValue
              .map((entry) => {
                const option = field.options?.find((candidate) => optionMatchesValue(candidate, entry));
                if (option) return option.id;
                if (field.allowFreeform && typeof entry === 'string') return makeOther(entry);
                return undefined;
              })
              .filter((value): value is string => value !== undefined)
          : [];
        break;
      case 'enum': {
        const option = field.options?.find((candidate) => optionMatchesValue(candidate, field.defaultValue));
        values[field.name] =
          option?.id ??
          (field.allowFreeform && typeof field.defaultValue === 'string' ? makeOther(field.defaultValue) : '');
        break;
      }
      default:
        values[field.name] = field.defaultValue === undefined ? '' : String(field.defaultValue);
        break;
    }
  }
  return values;
}

function isLeapYear(year: number): boolean {
  return year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
}

function isValidCalendarDate(year: number, month: number, day: number): boolean {
  if (year < 1 || year > 9999) return false;
  const days = [31, isLeapYear(year) ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  return month >= 1 && month <= 12 && day >= 1 && day <= days[month - 1]!;
}

const DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;
const DATE_TIME_PATTERN =
  /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.\d+)?(?:Z|[+-](\d{2}):(\d{2}))$/;

function isValidDateString(value: string): boolean {
  const match = DATE_PATTERN.exec(value);
  if (!match) return false;
  return isValidCalendarDate(Number(match[1]), Number(match[2]), Number(match[3]));
}

function isValidDateTimeString(value: string): boolean {
  const match = DATE_TIME_PATTERN.exec(value);
  if (!match) return false;
  if (!isValidCalendarDate(Number(match[1]), Number(match[2]), Number(match[3]))) return false;
  if (Number(match[4]) > 23 || Number(match[5]) > 59 || Number(match[6]) > 59) return false;
  if (match[7] !== undefined && (Number(match[7]) > 23 || Number(match[8]) > 59)) return false;
  return true;
}

const URI_UNRESERVED = 'A-Za-z0-9\\-._~';
const URI_SUB_DELIMS = "!$&'()*+,;=";
const URI_PCT = '%[0-9A-Fa-f]{2}';
const URI_PART = `(?:[${URI_UNRESERVED}${URI_SUB_DELIMS}:@]|${URI_PCT})`;
const URI_IPV4_OCTET = '(?:25[0-5]|2[0-4][0-9]|1[0-9]{2}|[1-9]?[0-9])';
const URI_IPV4 = `${URI_IPV4_OCTET}(?:\\.${URI_IPV4_OCTET}){3}`;
const URI_H16 = '[0-9A-Fa-f]{1,4}';
const URI_IPV6_TAIL = `(?:${URI_H16}:${URI_H16}|${URI_IPV4})`;
const URI_IPV6 = [
  `(?:${URI_H16}:){6}${URI_IPV6_TAIL}`,
  `::(?:${URI_H16}:){5}${URI_IPV6_TAIL}`,
  `(?:${URI_H16})?::(?:${URI_H16}:){4}${URI_IPV6_TAIL}`,
  `(?:(?:${URI_H16}:){0,1}${URI_H16})?::(?:${URI_H16}:){3}${URI_IPV6_TAIL}`,
  `(?:(?:${URI_H16}:){0,2}${URI_H16})?::(?:${URI_H16}:){2}${URI_IPV6_TAIL}`,
  `(?:(?:${URI_H16}:){0,3}${URI_H16})?::${URI_H16}:${URI_IPV6_TAIL}`,
  `(?:(?:${URI_H16}:){0,4}${URI_H16})?::${URI_IPV6_TAIL}`,
  `(?:(?:${URI_H16}:){0,5}${URI_H16})?::${URI_H16}`,
  `(?:(?:${URI_H16}:){0,6}${URI_H16})?::`,
].join('|');
const URI_HIER_PART = [
  `//${[
    `(?:(?:[${URI_UNRESERVED}${URI_SUB_DELIMS}:]|${URI_PCT})*@)?`,
    `(?:\\[(?:${URI_IPV6}|[Vv][0-9A-Fa-f]+\\.[${URI_UNRESERVED}${URI_SUB_DELIMS}:]+)\\]`,
    `|(?:[${URI_UNRESERVED}${URI_SUB_DELIMS}]|${URI_PCT})*)`,
    '(?::[0-9]*)?',
  ].join('')}(?:/${URI_PART}*)*`,
  `/(?:${URI_PART}+(?:/${URI_PART}*)*)?`,
  `${URI_PART}+(?:/${URI_PART}*)*`,
  '',
].join('|');
const URI_PATTERN = new RegExp(
  `^[A-Za-z][A-Za-z0-9+.\\-]*:(?:${URI_HIER_PART})(?:\\?(?:${URI_PART}|[/?])*)?(?:#(?:${URI_PART}|[/?])*)?$`,
);

function compilePattern(pattern: string): RegExp | null {
  try {
    return new RegExp(pattern, 'u');
  } catch {
    try {
      return new RegExp(pattern);
    } catch {
      return null;
    }
  }
}

function validateStringConstraints(constraints: ItemConstraints, value: string): string | null {
  const length = Array.from(value).length;
  if (constraints.minLength !== undefined && length < constraints.minLength) {
    return `Must be at least ${constraints.minLength} characters.`;
  }
  if (constraints.maxLength !== undefined && length > constraints.maxLength) {
    return `Must be at most ${constraints.maxLength} characters.`;
  }
  const pattern = constraints.pattern ? compilePattern(constraints.pattern) : null;
  if (pattern && !pattern.test(value)) return 'Must match the requested pattern.';
  if (constraints.format === 'email' && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) {
    return 'Enter a valid email address.';
  }
  if (constraints.format === 'uri' && !URI_PATTERN.test(value)) return 'Enter a valid URL.';
  if (constraints.format === 'date' && !isValidDateString(value)) return 'Enter a valid date.';
  if (constraints.format === 'date-time' && !isValidDateTimeString(value)) return 'Enter a valid date and time.';
  return null;
}

function validateCustomString(constraints: ItemConstraints, value: string): string | null {
  return value.length === 0 ? null : validateStringConstraints(constraints, value);
}

function validateNumberConstraints(field: SchemaField, text: string): string | null {
  if (text.trim().length === 0) return null;
  const value = Number(text);
  if (!Number.isFinite(value)) return 'Enter a valid number.';
  if (field.kind === 'integer' && !Number.isInteger(value)) return 'Enter a whole number.';
  if (field.minimum !== undefined && value < field.minimum) return `Must be at least ${field.minimum}.`;
  if (field.maximum !== undefined && value > field.maximum) return `Must be at most ${field.maximum}.`;
  return null;
}

function isEmptyInput(value: unknown): boolean {
  if (value === undefined) return true;
  if (Array.isArray(value)) return value.length === 0;
  if (typeof value === 'boolean') return false;
  return String(value).trim().length === 0;
}

function isEmptyField(field: SchemaField, value: unknown): boolean {
  if (field.kind === 'enum' && typeof value === 'string' && isOtherValue(value)) {
    return otherText(value).trim().length === 0;
  }
  if (field.kind === 'multi_enum' && Array.isArray(value)) {
    return value.every((entry) => isOtherValue(entry) && otherText(entry).trim().length === 0);
  }
  return isEmptyInput(value);
}

function isAllowedChoice(field: SchemaField, id: string): boolean {
  if (isOtherValue(id)) return field.allowFreeform === true;
  return field.options?.some((option) => option.id === id) ?? false;
}

function resolveChoiceValue(field: SchemaField, id: string): unknown {
  if (isOtherValue(id)) return otherText(id);
  return field.options?.find((option) => option.id === id)?.value ?? id;
}

function resolveMultiValue(field: SchemaField, id: string): unknown {
  if (!isOtherValue(id)) return field.options?.find((option) => option.id === id)?.value;
  const text = otherText(id);
  return text.trim().length > 0 ? text : undefined;
}

function validateChoiceString(field: ItemConstraints, id: string, resolved: unknown, custom: boolean): string | null {
  if (typeof resolved !== 'string') return null;
  return custom ? validateCustomString(field, resolved) : validateStringConstraints(field, resolved);
}

function validateFields(fields: SchemaField[], values: FieldValues): Record<string, string> {
  const errors: Record<string, string> = {};
  for (const field of fields) {
    const value = values[field.name];
    if (field.required && isEmptyField(field, value)) {
      errors[field.name] = 'Required.';
      continue;
    }
    if (!field.required && isEmptyField(field, value)) continue;
    switch (field.kind) {
      case 'string': {
        const error = validateCustomString(field, String(value ?? ''));
        if (error) errors[field.name] = error;
        break;
      }
      case 'number':
      case 'integer': {
        const error = validateNumberConstraints(field, String(value ?? ''));
        if (error) errors[field.name] = error;
        break;
      }
      case 'enum': {
        if (typeof value !== 'string' || !isAllowedChoice(field, value)) {
          errors[field.name] = 'Select one of the options.';
          break;
        }
        const error = validateChoiceString(field, value, resolveChoiceValue(field, value), isOtherValue(value));
        if (error) errors[field.name] = error;
        break;
      }
      case 'multi_enum': {
        if (!Array.isArray(value) || !value.every((entry) => typeof entry === 'string' && isAllowedChoice(field, entry))) {
          errors[field.name] = 'Select one of the options.';
          break;
        }
        const constraints = field.itemConstraints ?? {};
        let firstError: string | null = null;
        for (const id of value as string[]) {
          const resolved = resolveMultiValue(field, id);
          const error = validateChoiceString(constraints, id, resolved, isOtherValue(id));
          if (error) {
            firstError = error;
            break;
          }
        }
        if (firstError) {
          errors[field.name] = firstError;
          break;
        }
        const count = (value as string[]).filter((entry) => !isOtherValue(entry) || otherText(entry).trim().length > 0).length;
        if (field.minItems !== undefined && count < field.minItems) {
          errors[field.name] = `Select at least ${field.minItems}.`;
        } else if (field.maxItems !== undefined && count > field.maxItems) {
          errors[field.name] = `Select at most ${field.maxItems}.`;
        }
        break;
      }
      default:
        break;
    }
  }
  return errors;
}

function buildPayload(fields: SchemaField[], values: FieldValues): Record<string, unknown> {
  const payload: Record<string, unknown> = {};
  for (const field of fields) {
    const value = values[field.name];
    if (!field.required && isEmptyField(field, value)) continue;
    switch (field.kind) {
      case 'boolean':
        if (typeof value === 'boolean') payload[field.name] = value === true;
        break;
      case 'number':
      case 'integer':
        payload[field.name] = Number(value);
        break;
      case 'enum':
        payload[field.name] = resolveChoiceValue(field, typeof value === 'string' ? value : '');
        break;
      case 'multi_enum':
        payload[field.name] = Array.isArray(value)
          ? (value as string[]).map((entry) => resolveMultiValue(field, entry)).filter((entry) => entry !== undefined)
          : [];
        break;
      default:
        payload[field.name] = String(value ?? '');
        break;
    }
  }
  return payload;
}

function sourceLabel(request: McpElicitationRequest): string | undefined {
  const raw = request.serverName ?? request.elicitationSource;
  if (raw === COPILOT_SOURCE) return 'Copilot';
  return nonEmptyString(raw);
}

function formTitle(request: McpElicitationRequest, queuedCount: number): string {
  const source = sourceLabel(request);
  const base = source ? `${source} needs information` : 'Input requested';
  return queuedCount > 0 ? `${base} · ${queuedCount} more waiting` : base;
}

function urlTitle(request: McpElicitationRequest, queuedCount: number): string {
  const source = sourceLabel(request);
  const base = source ? `${source} wants you to visit` : 'Open this link?';
  return queuedCount > 0 ? `${base} · ${queuedCount} more waiting` : base;
}

function parseHttpUrl(value: string | undefined): URL | null {
  if (!value) return null;
  try {
    const url = new URL(value);
    return url.protocol === 'http:' || url.protocol === 'https:' ? url : null;
  } catch {
    return null;
  }
}

function urlRiskWarning(url: URL | null): string | null {
  if (!url) return null;
  if (url.username || url.password) {
    return `This link goes to ${url.hostname} and may not be the site it looks like. The text before "@" is not part of the domain.`;
  }
  if (url.hostname.split('.').some((label) => label.startsWith('xn--'))) {
    return `${url.hostname} uses international characters and may not be the site it looks like.`;
  }
  return null;
}

const DEFAULT_BUTTON_CLASS =
  'inline-flex items-center justify-center gap-1.5 rounded-medium border border-default bg-default px-2.5 py-1 text-body-small leading-body-small font-medium text-default hover:bg-control-transparent-hover focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-focus-default disabled:cursor-not-allowed disabled:opacity-50';

const PRIMARY_BUTTON_CLASS =
  'inline-flex items-center justify-center gap-1.5 rounded-medium border border-button-primary-rest bg-button-primary-rest px-2.5 py-1 text-body-small leading-body-small font-medium text-button-primary-rest hover:bg-button-primary-hover focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-focus-default disabled:cursor-not-allowed disabled:opacity-50';

const INPUT_CLASS =
  'block w-full rounded-medium border border-default bg-default px-2 py-1 text-body-ui leading-body-ui text-default placeholder:text-control-placeholder focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-focus-default disabled:cursor-not-allowed disabled:opacity-50 aria-[invalid=true]:border-danger';

const INLINE_CHOICE_CLASS =
  'flex min-h-8 w-full items-start gap-2 rounded-medium px-2 py-1.5 text-left text-body-ui leading-body-ui text-default hover:bg-muted focus:bg-muted focus:outline-none disabled:cursor-not-allowed disabled:opacity-50 data-[selected=true]:bg-muted';

function currentDateTimeParts(value: unknown): { date: string; time: string; zoneLabel: string } {
  const text = typeof value === 'string' ? value : '';
  let date = '';
  let time = '';
  let zoneLabel = Intl.DateTimeFormat().resolvedOptions().timeZone || 'local';

  const offsetMatch = /(Z|[+-]\d{2}:\d{2})$/.exec(text);
  if (offsetMatch) {
    const offset = offsetMatch[1] === 'Z' ? '+00:00' : offsetMatch[1];
    zoneLabel = `UTC${offset}`;
  }
  const dateTimeMatch = /^(\d{4}-\d{2}-\d{2})T(\d{2}:\d{2}(?::\d{2})?)/.exec(text);
  if (dateTimeMatch) {
    date = dateTimeMatch[1] ?? '';
    time = dateTimeMatch[2] ?? '';
  } else if (DATE_PATTERN.test(text)) {
    date = text;
  } else if (/^T?\d{2}:\d{2}(?::\d{2})?$/.test(text)) {
    time = text.startsWith('T') ? text.slice(1) : text;
  }
  return { date, time, zoneLabel };
}

function composeDateTime(date: string, time: string): string {
  if (date && time) return `${date}T${time.length === 5 ? `${time}:00` : time}`;
  if (date) return date;
  if (time) return `T${time.length === 5 ? `${time}:00` : time}`;
  return '';
}

function replaceOtherAt(value: string[], otherIndex: number, text: string): string[] {
  let seen = -1;
  return value.map((entry) => {
    if (!isOtherValue(entry)) return entry;
    seen += 1;
    return seen === otherIndex ? makeOther(text) : entry;
  });
}

function describeIds(...ids: Array<string | undefined | false>): string | undefined {
  const joined = ids.filter((id): id is string => typeof id === 'string' && id.length > 0).join(' ');
  return joined.length > 0 ? joined : undefined;
}

interface FieldRendererProps {
  field: SchemaField;
  value: unknown;
  error?: string;
  disabled: boolean;
  inlineEnum: boolean;
  hideLabel: boolean;
  messageTextId: string;
  onChange: (value: unknown) => void;
  onSubmitChoice?: (value: string) => void;
  registerFreeformInput?: (node: HTMLInputElement | null) => void;
}

function FieldRenderer({
  field,
  value,
  error,
  disabled,
  inlineEnum,
  hideLabel,
  messageTextId,
  onChange,
  onSubmitChoice,
  registerFreeformInput,
}: FieldRendererProps) {
  const baseId = useId();
  const fieldId = `${baseId}-${field.name}`;
  const descriptionId = field.description ? `${fieldId}-description` : undefined;
  const errorId = error ? `${fieldId}-error` : undefined;
  const describedBy = describeIds(descriptionId, errorId);
  const labelText = `${field.label}${field.required && !inlineEnum ? ' *' : ''}`;
  const fieldLabel = hideLabel ? undefined : labelText;

  if (field.kind === 'boolean') {
    if (field.allowUnset) {
      const selected = value === true ? 'true' : value === false ? 'false' : '';
      const change = (next: string) => {
        onChange(next === 'true' ? true : next === 'false' ? false : undefined);
      };
      return (
        <div className="flex flex-col gap-1">
          {fieldLabel ? (
            <label htmlFor={fieldId} className="text-body-small font-medium text-default">
              {fieldLabel}
            </label>
          ) : null}
          <select
            id={fieldId}
            className={INPUT_CLASS}
            value={selected}
            disabled={disabled}
            aria-describedby={describedBy}
            aria-required={field.required || undefined}
            aria-invalid={error ? true : undefined}
            data-invalid={error ? '' : undefined}
            onChange={(event) => change(event.currentTarget.value)}
          >
            <option value="">No answer</option>
            <option value="true">Yes</option>
            <option value="false">No</option>
          </select>
          {field.description ? (
            <p id={descriptionId} data-selectable="true" className="text-body-small text-muted">
              {field.description}
            </p>
          ) : null}
          {error ? (
            <p id={errorId} className="text-body-small text-danger">
              {error}
            </p>
          ) : null}
        </div>
      );
    }
    const checked = value === true;
    return (
      <div className="flex flex-col gap-1">
        <div className="flex items-start gap-2">
          <input
            id={fieldId}
            type="checkbox"
            className="mt-0.5 size-4 shrink-0"
            checked={checked}
            disabled={disabled}
            aria-describedby={describedBy}
            onChange={(event) => onChange(event.currentTarget.checked === true)}
          />
          <div className="flex min-w-0 flex-col">
            {fieldLabel ? (
              <label htmlFor={fieldId} className="text-body-small font-medium text-default">
                {fieldLabel}
              </label>
            ) : null}
            {field.description ? (
              <p id={descriptionId} data-selectable="true" className="text-body-small text-muted">
                {field.description}
              </p>
            ) : null}
          </div>
        </div>
        {error ? (
          <p id={errorId} className="pl-6 text-body-small text-danger">
            {error}
          </p>
        ) : null}
      </div>
    );
  }

  if (field.kind === 'enum') {
    const current = typeof value === 'string' ? value : '';
    const selectedOption = field.options?.find((option) => option.id === current);
    const customText = isOtherValue(current) ? otherText(current) : '';
    if (inlineEnum) {
      const otherSelected = isOtherValue(current);
      const options = field.options ?? [];
      return (
        <div
          role="group"
          aria-labelledby={messageTextId}
          aria-describedby={describedBy}
          className="flex flex-col"
          data-field-name={field.name}
        >
          {options.map((option, index) => {
            const selected = current === option.id;
            const optionDescriptionId = option.description ? `${baseId}-option-${index}-description` : undefined;
            const optionPositionId = `${baseId}-option-${index}-position`;
            return (
              <div key={option.id} className="flex flex-col">
                <button
                  type="button"
                  data-decision-item=""
                  data-dispatch-choice={option.label}
                  data-selected={selected ? 'true' : undefined}
                  aria-describedby={describeIds(optionDescriptionId, optionPositionId)}
                  disabled={disabled}
                  onClick={() => onSubmitChoice?.(option.id)}
                  className={INLINE_CHOICE_CLASS}
                >
                  <span
                    aria-hidden="true"
                    className="block w-5 shrink-0 text-right text-body-medium leading-body-medium tabular-nums text-muted"
                  >
                    {index + 1}.
                  </span>
                  <span className="min-w-0 flex-1 whitespace-pre-wrap break-words">
                    {option.label}
                    {option.description ? (
                      <span id={optionDescriptionId} aria-hidden="true" className="block text-body-small text-muted">
                        {option.description}
                      </span>
                    ) : null}
                  </span>
                </button>
                <span id={optionPositionId} className="sr-only">
                  Option {index + 1} of {options.length + (field.allowFreeform ? 1 : 0)}
                  {selected ? ', selected' : ''}
                </span>
              </div>
            );
          })}
          {field.allowFreeform ? (
            <div
              data-selected={otherSelected ? 'true' : undefined}
              className="flex min-h-8 w-full items-center gap-2 rounded-medium px-2 py-1.5 text-body-ui leading-body-ui hover:bg-muted focus-within:bg-muted data-[selected=true]:bg-muted"
            >
              <span
                aria-hidden="true"
                className="block w-5 shrink-0 text-right text-body-medium leading-body-medium tabular-nums text-muted"
              >
                {options.length + 1}.
              </span>
              <input
                ref={registerFreeformInput}
                type="text"
                value={customText}
                disabled={disabled}
                spellCheck={false}
                placeholder="Or type your own answer…"
                aria-label={`${field.label} custom answer`}
                aria-describedby={describedBy}
                aria-invalid={error ? true : undefined}
                data-invalid={error ? '' : undefined}
                onFocus={() => {
                  if (!otherSelected) onChange(makeOther(''));
                }}
                onChange={(event) => onChange(makeOther(event.currentTarget.value))}
                className="min-h-5 flex-1 bg-transparent p-0 text-body-ui leading-body-ui text-default placeholder:text-control-placeholder focus:outline-none disabled:cursor-not-allowed disabled:opacity-50"
              />
            </div>
          ) : null}
          {field.description ? (
            <p id={descriptionId} data-selectable="true" className="mt-1 text-body-small text-muted">
              {field.description}
            </p>
          ) : null}
          {error ? (
            <p id={errorId} className="mt-1 text-body-small text-danger">
              {error}
            </p>
          ) : null}
        </div>
      );
    }
    return (
      <div className="flex flex-col gap-1">
        {fieldLabel ? (
          <label htmlFor={fieldId} className="text-body-small font-medium text-default">
            {fieldLabel}
          </label>
        ) : null}
        <div className="flex flex-col gap-2">
          <select
            id={fieldId}
            className={INPUT_CLASS}
            value={selectedOption?.id ?? ''}
            disabled={disabled}
            aria-describedby={describedBy}
            aria-required={field.required || undefined}
            aria-invalid={error ? true : undefined}
            data-invalid={error ? '' : undefined}
            onChange={(event) => onChange(event.currentTarget.value)}
          >
            <option value="">Select an option</option>
            {field.options?.map((option) => (
              <option key={option.id} value={option.id}>
                {option.label}
              </option>
            ))}
          </select>
          {field.allowFreeform ? (
            <input
              id={`${fieldId}-other`}
              type="text"
              className={INPUT_CLASS}
              value={customText}
              disabled={disabled}
              spellCheck={false}
              placeholder="Or type your own answer…"
              aria-label={`${field.label} custom answer`}
              aria-describedby={describedBy}
              aria-invalid={error ? true : undefined}
              data-invalid={error ? '' : undefined}
              onChange={(event) => onChange(makeOther(event.currentTarget.value))}
            />
          ) : null}
        </div>
        {field.description ? (
          <p id={descriptionId} data-selectable="true" className="text-body-small text-muted">
            {field.description}
          </p>
        ) : null}
        {error ? (
          <p id={errorId} className="text-body-small text-danger">
            {error}
          </p>
        ) : null}
      </div>
    );
  }

  if (field.kind === 'multi_enum') {
    const current = Array.isArray(value) ? (value as string[]) : [];
    const otherEntries = current.filter(isOtherValue);
    const customTexts = otherEntries.length > 0 ? otherEntries.map(otherText) : [''];
    const canAdd =
      otherEntries.length > 0 && otherText(otherEntries[otherEntries.length - 1] ?? '').trim().length > 0;
    const labelId = `${fieldId}-label`;
    return (
      <div className="flex flex-col gap-1">
        {fieldLabel ? (
          <span id={labelId} className="text-body-small font-medium text-default">
            {fieldLabel}
          </span>
        ) : null}
        <div
          role="group"
          aria-labelledby={hideLabel ? messageTextId : labelId}
          aria-describedby={describedBy}
          className="flex flex-col gap-1 rounded-medium border border-muted p-2"
        >
          {field.options?.map((option) => {
            const descriptionIdForOption = option.description ? `${baseId}-option-${option.id}-description` : undefined;
            const checked = current.includes(option.id);
            return (
              <div key={option.id} className="flex items-start gap-2">
                <input
                  id={`${fieldId}-option-${option.id}`}
                  type="checkbox"
                  className="mt-0.5 size-4 shrink-0"
                  checked={checked}
                  disabled={disabled}
                  aria-describedby={descriptionIdForOption}
                  onChange={(event) => {
                    const next = event.currentTarget.checked
                      ? [...current, option.id]
                      : current.filter((entry) => entry !== option.id);
                    onChange(next);
                  }}
                />
                <div className="flex min-w-0 flex-col">
                  <label htmlFor={`${fieldId}-option-${option.id}`} className="text-body-ui leading-body-ui text-default">
                    {option.label}
                  </label>
                  {option.description ? (
                    <span id={descriptionIdForOption} data-selectable="true" className="text-body-small text-muted">
                      {option.description}
                    </span>
                  ) : null}
                </div>
              </div>
            );
          })}
          {field.allowFreeform ? (
            <>
              {customTexts.map((text, index) => (
                <input
                  key={`${field.name}-custom-${index}`}
                  type="text"
                  className={INPUT_CLASS}
                  value={text}
                  disabled={disabled}
                  spellCheck={false}
                  placeholder="Add another answer…"
                  aria-label={`${field.label} custom answer${index === 0 ? '' : ` ${index + 1}`}`}
                  aria-describedby={describedBy}
                  aria-invalid={error ? true : undefined}
                  data-invalid={error ? '' : undefined}
                  onChange={(event) => {
                    const base = otherEntries.length > 0 ? current : [...current, makeOther('')];
                    onChange(replaceOtherAt(base, index, event.currentTarget.value));
                  }}
                />
              ))}
              <button
                type="button"
                disabled={disabled || !canAdd}
                className="inline-flex w-fit items-center rounded-medium px-1.5 py-0.5 text-body-small leading-body-small font-medium text-muted hover:bg-control-transparent-hover hover:text-default focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-focus-default disabled:cursor-not-allowed disabled:opacity-50"
                onClick={() => onChange([...current, makeOther('')])}
              >
                Add another answer
              </button>
            </>
          ) : null}
        </div>
        {field.description ? (
          <p id={descriptionId} data-selectable="true" className="text-body-small text-muted">
            {field.description}
          </p>
        ) : null}
        {error ? (
          <p id={errorId} className="text-body-small text-danger">
            {error}
          </p>
        ) : null}
      </div>
    );
  }

  if (field.kind === 'string' && field.format === 'date') {
    return (
      <div className="flex flex-col gap-1">
        {fieldLabel ? (
          <label htmlFor={fieldId} className="text-body-small font-medium text-default">
            {fieldLabel}
          </label>
        ) : null}
        <input
          id={fieldId}
          type="date"
          className={INPUT_CLASS}
          value={typeof value === 'string' ? value : ''}
          disabled={disabled}
          placeholder="Select a date"
          aria-describedby={describedBy}
          aria-required={field.required || undefined}
          aria-invalid={error ? true : undefined}
          data-invalid={error ? '' : undefined}
          onChange={(event) => onChange(event.currentTarget.value)}
        />
        {field.description ? (
          <p id={descriptionId} data-selectable="true" className="text-body-small text-muted">
            {field.description}
          </p>
        ) : null}
        {error ? (
          <p id={errorId} className="text-body-small text-danger">
            {error}
          </p>
        ) : null}
      </div>
    );
  }

  if (field.kind === 'string' && field.format === 'date-time') {
    const parts = currentDateTimeParts(value);
    const timezoneId = `${fieldId}-timezone`;
    const groupLabelId = `${fieldId}-label`;
    const combinedDescribedBy = describeIds(describedBy, timezoneId);
    return (
      <div className="flex flex-col gap-1">
        {fieldLabel ? (
          <span id={groupLabelId} className="text-body-small font-medium text-default">
            {fieldLabel}
          </span>
        ) : null}
        <div
          role="group"
          aria-labelledby={hideLabel ? messageTextId : groupLabelId}
          aria-describedby={combinedDescribedBy}
          className="flex flex-col gap-2 sm:flex-row"
        >
          <input
            id={`${fieldId}-date`}
            type="date"
            className={`${INPUT_CLASS} min-w-0 flex-1`}
            value={parts.date}
            disabled={disabled}
            placeholder="Select a date"
            aria-label={`${field.label} date`}
            aria-describedby={combinedDescribedBy}
            aria-invalid={error ? true : undefined}
            onChange={(event) => onChange(composeDateTime(event.currentTarget.value, parts.time))}
          />
          <input
            id={`${fieldId}-time`}
            type="time"
            step="1"
            className={`${INPUT_CLASS} sm:w-32 sm:shrink-0`}
            value={parts.time}
            disabled={disabled}
            aria-label={`${field.label} time`}
            aria-describedby={combinedDescribedBy}
            aria-invalid={error ? true : undefined}
            onChange={(event) => onChange(composeDateTime(parts.date, event.currentTarget.value))}
          />
        </div>
        <p id={timezoneId} data-selectable="true" className="text-body-small text-muted">
          Time zone: {parts.zoneLabel}
        </p>
        {field.description ? (
          <p id={descriptionId} data-selectable="true" className="text-body-small text-muted">
            {field.description}
          </p>
        ) : null}
        {error ? (
          <p id={errorId} className="text-body-small text-danger">
            {error}
          </p>
        ) : null}
      </div>
    );
  }

  const inputType =
    field.kind === 'number' || field.kind === 'integer'
      ? 'number'
      : field.format === 'email'
        ? 'email'
        : field.format === 'uri'
          ? 'url'
          : 'text';
  return (
    <div className="flex flex-col gap-1">
      {fieldLabel ? (
        <label htmlFor={fieldId} className="text-body-small font-medium text-default">
          {fieldLabel}
        </label>
      ) : null}
      <input
        id={fieldId}
        type={inputType}
        className={INPUT_CLASS}
        value={typeof value === 'string' ? value : value === undefined || value === null ? '' : String(value)}
        disabled={disabled}
        min={field.minimum}
        max={field.maximum}
        step={field.kind === 'integer' ? 1 : undefined}
        aria-describedby={describedBy}
        aria-required={field.required || undefined}
        aria-invalid={error ? true : undefined}
        data-invalid={error ? '' : undefined}
        onChange={(event) => onChange(event.currentTarget.value)}
      />
      {field.description ? (
        <p id={descriptionId} data-selectable="true" className="text-body-small text-muted">
          {field.description}
        </p>
      ) : null}
      {error ? (
        <p id={errorId} className="text-body-small text-danger">
          {error}
        </p>
      ) : null}
    </div>
  );
}

function normalizeLabel(value: string): string {
  return value.replace(/\s+/g, ' ').trim();
}

function isInlineLabelField(field: SchemaField): boolean {
  switch (field.kind) {
    case 'enum':
    case 'number':
    case 'integer':
      return true;
    case 'string':
      return field.format !== 'date' && field.format !== 'date-time';
    default:
      return false;
  }
}

function ElicitationDialogPortal({
  request,
  onAccept,
  onDecline,
  onCancel,
  onOpenUrl,
  pending = false,
  className,
}: McpElicitationDialogProps & { request: McpElicitationRequest }) {
  const titleId = useId();
  const messageId = useId();
  const panelRef = useRef<HTMLDivElement>(null);
  const fieldsRef = useRef<HTMLDivElement>(null);
  const freeformInputRef = useRef<HTMLInputElement | null>(null);
  const restoreFocusRef = useRef<Element | null>(null);
  const urlAttemptRef = useRef(0);

  const isUrlMode = request.mode === 'url' || (!!request.url && !request.requestedSchema);
  const parsedUrl = useMemo(() => parseHttpUrl(request.url), [request.url]);
  const urlWarning = urlRiskWarning(parsedUrl);
  const queuedCount = typeof request.queuedCount === 'number' ? request.queuedCount : 0;

  const parsedSchema = useMemo(
    () =>
      isUrlMode
        ? { fields: [] }
        : parseSchema(request.requestedSchema, request.elicitationSource === COPILOT_SOURCE),
    [isUrlMode, request.requestedSchema, request.elicitationSource],
  );
  const fields = parsedSchema.fields;
  const [values, setValues] = useState<FieldValues>(() => buildDefaults(fields));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [attempted, setAttempted] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [accepted, setAccepted] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [openError, setOpenError] = useState<string | null>(null);

  const busy = pending || submitting || accepted;
  const busyRef = useRef(busy);
  busyRef.current = busy;

  const singleField = fields.length === 1 ? fields[0] : undefined;
  const inlineEnum = singleField?.kind === 'enum';
  const labelledByMessage =
    singleField !== undefined &&
    isInlineLabelField(singleField) &&
    normalizeLabel(singleField.label) === normalizeLabel(request.message);

  const handleCancel = useCallback(() => {
    if (busyRef.current) return;
    onCancel?.();
  }, [onCancel]);

  const handleDecline = useCallback(() => {
    if (busyRef.current) return;
    onDecline?.();
  }, [onDecline]);

  useEffect(() => {
    restoreFocusRef.current = document.activeElement;
    const frame = requestAnimationFrame(() => {
      const panel = panelRef.current;
      if (!panel) return;
      const focusable = panel.querySelector<HTMLElement>(
        'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
      );
      (focusable ?? panel).focus();
    });
    return () => {
      cancelAnimationFrame(frame);
      const previous = restoreFocusRef.current;
      if (previous instanceof HTMLElement && previous.isConnected) previous.focus();
    };
  }, []);

  useEffect(() => {
    const handleDocumentKeyDown = (event: globalThis.KeyboardEvent) => {
      if (event.key !== 'Escape' || event.defaultPrevented) return;
      if (busyRef.current) return;
      event.preventDefault();
      onCancel?.();
    };
    document.addEventListener('keydown', handleDocumentKeyDown);
    return () => document.removeEventListener('keydown', handleDocumentKeyDown);
  }, [onCancel]);

  const acceptingRef = useRef(false);
  const accept = useCallback(
    async (payload: unknown) => {
      if (acceptingRef.current) return;
      acceptingRef.current = true;
      setErrorMessage(null);
      setSubmitting(true);
      try {
        await onAccept?.(payload);
        setSubmitting(false);
        setAccepted(true);
      } catch (error) {
        acceptingRef.current = false;
        setSubmitting(false);
        setErrorMessage(error instanceof Error ? error.message : String(error));
      }
    },
    [onAccept],
  );

  const submitValues = useCallback(
    (nextValues: FieldValues) => {
      if (busyRef.current) return;
      setAttempted(true);
      const nextErrors = validateFields(fields, nextValues);
      setErrors(nextErrors);
      if (Object.keys(nextErrors).length > 0) return;
      void accept(buildPayload(fields, nextValues));
    },
    [accept, fields],
  );

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (busyRef.current) return;
    submitValues(values);
  };

  const handleOpenUrl = async () => {
    if (!parsedUrl || busyRef.current) return;
    const attempt = ++urlAttemptRef.current;
    setOpenError(null);
    setErrorMessage(null);
    setSubmitting(true);
    try {
      if (onOpenUrl) await onOpenUrl(parsedUrl.href);
      else window.open(parsedUrl.href, '_blank', 'noopener,noreferrer');
    } catch (error) {
      if (urlAttemptRef.current !== attempt) return;
      setSubmitting(false);
      setOpenError(error instanceof Error ? error.message : 'Failed to open the URL.');
      return;
    }
    if (urlAttemptRef.current !== attempt) return;
    setSubmitting(false);
    await accept({ url: parsedUrl.href });
  };

  const handlePanelKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'Escape') {
      if (busyRef.current || event.defaultPrevented) return;
      event.preventDefault();
      onCancel?.();
      return;
    }
    if (event.key !== 'Tab') return;
    const panel = panelRef.current;
    if (!panel) return;
    const focusable = Array.from(
      panel.querySelectorAll<HTMLElement>(
        'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
      ),
    ).filter((element) => element.getClientRects().length > 0);
    if (focusable.length === 0) {
      event.preventDefault();
      panel.focus();
      return;
    }
    const first = focusable[0]!;
    const last = focusable[focusable.length - 1]!;
    const active = document.activeElement;
    if (event.shiftKey && (active === first || active === panel)) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && active === last) {
      event.preventDefault();
      first.focus();
    }
  };

  const handleFieldsKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (!inlineEnum || !singleField || busyRef.current) return;
    if (event.repeat || event.metaKey || event.ctrlKey || event.altKey) return;
    const target = event.target as HTMLElement | null;
    if (
      target &&
      (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT' || target.isContentEditable)
    ) {
      return;
    }
    if (!/^\d$/.test(event.key)) return;
    const digit = Number(event.key);
    const options = singleField.options ?? [];
    if (digit >= 1 && digit <= options.length) {
      event.preventDefault();
      const buttons = fieldsRef.current?.querySelectorAll<HTMLButtonElement>('[data-decision-item]');
      buttons?.[digit - 1]?.focus();
      const option = options[digit - 1];
      if (option) submitValues({ ...values, [singleField.name]: option.id });
      return;
    }
    if (singleField.allowFreeform && digit === options.length + 1) {
      event.preventDefault();
      freeformInputRef.current?.focus();
    }
  };

  const title = isUrlMode ? urlTitle(request, queuedCount) : formTitle(request, queuedCount);
  const errorId = useId();
  const urlErrorId = isUrlMode && (!parsedUrl || urlWarning) ? errorId : undefined;
  const contextUrl = parsedUrl;

  const setValue = (name: string, next: unknown) => {
    setValues((previous) => ({ ...previous, [name]: next }));
    setErrors((previous) => {
      if (!attempted || !(name in previous)) return previous;
      const remaining = { ...previous };
      delete remaining[name];
      return remaining;
    });
  };

  const footer = busy ? (
    <p className="px-2 py-1 text-body-small text-muted italic">Response sent</p>
  ) : (
    <div className="flex items-center justify-end gap-2">
      <button
        type="button"
        className={DEFAULT_BUTTON_CLASS}
        aria-label="Cancel, Escape"
        data-testid="cancel-elicitation"
        onClick={handleCancel}
      >
        Cancel
      </button>
      <button
        type="button"
        className={DEFAULT_BUTTON_CLASS}
        data-testid="decline-elicitation"
        onClick={handleDecline}
      >
        Decline
      </button>
      {isUrlMode ? (
        <button
          type="button"
          className={PRIMARY_BUTTON_CLASS}
          data-testid="open-elicitation-url"
          disabled={!parsedUrl}
          aria-describedby={urlErrorId}
          title={!parsedUrl ? 'Only http(s) URLs can be opened.' : undefined}
          onClick={() => void handleOpenUrl()}
        >
          Open and continue
        </button>
      ) : (
        <button
          type="submit"
          className={PRIMARY_BUTTON_CLASS}
          aria-label="Accept, Enter"
          data-testid="accept-elicitation"
          disabled={submitting}
        >
          Accept
        </button>
      )}
    </div>
  );

  return createPortal(
    <div className="fixed inset-0 z-dialog flex items-center justify-center p-4" data-testid="elicitation-dialog-layer">
      <div
        className="absolute inset-0 bg-black/40"
        aria-hidden="true"
        onMouseDown={() => {
          if (!busyRef.current) onCancel?.();
        }}
      />
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={messageId}
        tabIndex={-1}
        data-testid="elicitation-prompt"
        className={`relative mb-3 flex max-h-[70vh] w-[min(32rem,calc(100vw-2rem))] flex-col overflow-hidden rounded-large border border-default bg-default text-default shadow-floating-medium focus:outline-none ${className ?? ''}`.trim()}
        onKeyDown={handlePanelKeyDown}
      >
        <div className="flex shrink-0 items-center gap-2 pt-2.5 pr-2 pb-1 pl-4">
          <h3 id={titleId} className="min-w-0 text-caption leading-caption font-medium text-muted">
            {title}
          </h3>
        </div>

        {isUrlMode ? (
          <>
            <div className="flex min-h-0 shrink flex-col overflow-hidden border-b border-muted">
              <div
                data-testid="elicitation-message"
                className="min-h-0 max-h-[40vh] overflow-y-auto px-4 py-2 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-focus-default"
              >
                <div className="flex flex-col gap-2">
                  <div
                    id={messageId}
                    data-selectable="true"
                    className="text-body-medium font-medium text-default [&_p]:m-0"
                  >
                    <p className="whitespace-pre-wrap break-words">{request.message}</p>
                  </div>
                  <div className="rounded-medium border border-muted bg-muted p-3">
                    <p className="text-body-small text-muted">Domain</p>
                    <p className="text-body-medium font-medium text-default">
                      {parsedUrl?.hostname ?? 'Unsafe URL'}
                    </p>
                    <p className="mt-2 text-body-small text-muted">Full URL</p>
                    <p data-selectable="true" className="break-all font-mono text-body-small text-default">
                      {request.url ?? ''}
                    </p>
                    {!parsedUrl ? (
                      <p id={urlErrorId} className="mt-2 text-body-small text-danger">
                        Only http(s) URLs can be opened.
                      </p>
                    ) : null}
                    {urlWarning ? (
                      <p id={urlErrorId} data-selectable="true" className="mt-2 text-body-small text-danger">
                        {urlWarning}
                      </p>
                    ) : null}
                    {openError ? (
                      <p data-selectable="true" className="mt-2 text-body-small text-danger">
                        {openError}
                      </p>
                    ) : null}
                    {errorMessage ? (
                      <p role="alert" data-selectable="true" className="mt-2 text-body-small text-danger">
                        {errorMessage}
                      </p>
                    ) : null}
                  </div>
                </div>
              </div>
            </div>
            <div
              className="flex flex-col p-2"
              role="group"
              aria-labelledby={messageId}
              aria-describedby={titleId}
            >
              {footer}
            </div>
          </>
        ) : (
          <>
            <div className="min-h-0 max-h-[30vh] shrink-0 overflow-y-auto px-4 pb-1 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-focus-default">
              <div
                id={messageId}
                data-selectable="true"
                className="flex flex-col gap-2 text-body-ui leading-body-ui font-normal text-default [&_p]:m-0"
              >
                <p className="whitespace-pre-wrap break-words">{request.message}</p>
                {request.url ? (
                  <div className="rounded-medium border border-muted bg-muted p-2">
                    <p className="text-body-small text-muted">
                      Context URL{contextUrl ? ` · ${contextUrl.hostname}` : ''}
                    </p>
                    <p className="break-all font-mono text-body-small text-default">{request.url}</p>
                    {!contextUrl ? (
                      <p className="text-body-small text-danger">Only http(s) context URLs are supported.</p>
                    ) : null}
                  </div>
                ) : null}
              </div>
            </div>
            <form
              className="flex min-h-0 flex-1 flex-col"
              noValidate
              aria-labelledby={messageId}
              aria-describedby={titleId}
              onSubmit={handleSubmit}
            >
              {fields.length > 0 ? (
                <div
                  className={`min-h-0 flex-1 overflow-y-auto ${inlineEnum ? 'px-2 py-2' : 'px-4 py-3'}`}
                  data-testid="elicitation-fields"
                >
                  <div
                    ref={fieldsRef}
                    className={inlineEnum ? 'flex flex-col' : 'flex flex-col gap-3'}
                    onKeyDown={handleFieldsKeyDown}
                  >
                    {fields.map((field) => (
                      <FieldRenderer
                        key={field.name}
                        field={field}
                        value={values[field.name]}
                        error={attempted ? errors[field.name] : undefined}
                        disabled={busy}
                        inlineEnum={inlineEnum && field === singleField}
                        hideLabel={labelledByMessage && field === singleField}
                        messageTextId={messageId}
                        onChange={(next) => setValue(field.name, next)}
                        onSubmitChoice={
                          inlineEnum && field === singleField
                            ? (nextId) => submitValues({ ...values, [field.name]: nextId })
                            : undefined
                        }
                        registerFreeformInput={
                          inlineEnum && field === singleField
                            ? (node) => {
                                freeformInputRef.current = node;
                              }
                            : undefined
                        }
                      />
                    ))}
                  </div>
                </div>
              ) : null}
              {errorMessage ? (
                <p role="alert" data-selectable="true" className="px-4 py-1 text-body-small text-danger">
                  {errorMessage}
                </p>
              ) : null}
              <div
                className={`flex items-center justify-end gap-2 px-3 pb-2 ${fields.length > 0 ? 'pt-0' : 'pt-2'}`}
              >
                {footer}
              </div>
            </form>
          </>
        )}
      </div>
    </div>,
    document.body,
  );
}

export function McpElicitationDialog(props: McpElicitationDialogProps) {
  const { open, request } = props;
  if (!open || !request || typeof document === 'undefined') return null;
  const requestKey = `${request.id ?? ''}|${request.url ?? ''}|${request.message}`;
  return <ElicitationDialogPortal key={requestKey} {...props} request={request} />;
}

export default McpElicitationDialog;
