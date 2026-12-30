import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { Button } from '../../components/ui/Button';
import { ChevronLeftIcon, ChevronRightIcon, ErrorIcon, ThoughtBalloonIcon } from './icons';
import type { ConversationMessage } from './types';

const SKIPPED_MARKER = '[Skipped by user]';
const NOT_ANSWERED_MARKER = '[Not answered]';
const CANCELLED_TEXT = 'User cancelled the request.';
const RESPONDED_PREFIX = /^User responded:\s*/;
const QUESTION_UNAVAILABLE = 'Question unavailable';
const QUESTION_PENDING = 'Question pending';

const TRIGGER_CLASS =
  'group flex w-full cursor-pointer items-center gap-2 rounded-small text-left text-body-ui leading-body-ui text-muted hover:text-default focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-focus-default';

const RECOMMENDED_SUFFIX = /\s*\(recommended\)\s*$/i;

function splitRecommendedLabel(label: string): { text: string; recommended: boolean } {
  const text = label.replace(RECOMMENDED_SUFFIX, '');
  return text && text !== label ? { text, recommended: true } : { text: label, recommended: false };
}

const CHOICE_BUTTON_CLASS =
  'group/choice relative flex min-h-8 w-full items-start gap-2 rounded-medium px-3 py-1.5 pr-9 text-left text-body-medium leading-body-medium text-default hover:bg-muted focus:bg-muted focus:outline-none focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-focus-default aria-disabled:cursor-not-allowed aria-disabled:opacity-50';

const FREEFORM_ROW_CLASS =
  'group/choice relative flex min-h-8 w-full items-start gap-2 rounded-medium px-3 py-1.5 pr-2.5 text-body-medium leading-body-medium text-default hover:bg-muted focus-within:bg-muted';

const TEXTAREA_CLASS =
  'field-sizing-content max-h-[240px] min-h-5 flex-1 resize-none overflow-x-hidden overflow-y-auto bg-transparent p-0 text-default placeholder:text-control-placeholder focus:outline-none';

const ERROR_CLASS = 'px-2 pt-1 text-body-medium leading-body-ui text-danger';

type QuestionKind = 'choice' | 'multi' | 'text' | 'number' | 'integer' | 'boolean';

interface QuestionOption {
  id: string;
  label: string;
  value: string;
}

interface QuestionItem {
  name: string;
  text: string;
  hint?: string;
  kind: QuestionKind;
  options: QuestionOption[];
  allowOther: boolean;
  required: boolean;
  minItems?: number;
  maxItems?: number;
  minLength?: number;
  maxLength?: number;
  pattern?: string;
  format?: string;
  minimum?: number;
  maximum?: number;
}

interface ParsedRequest {
  message: string;
  questions: QuestionItem[];
}

interface AnswerEntry {
  name: string;
  question: string;
  value: string | string[] | null;
  raw: string | string[] | null;
  skipped: boolean;
  unanswered?: boolean;
}

interface ParsedResultState {
  cancelled: boolean;
  skipped: boolean;
  unanswered: boolean;
  entries: AnswerEntry[];
  preview: string;
  answerLabel: string;
}

interface SubmittedState {
  entries: AnswerEntry[];
  preview: string;
  skippedAll: boolean;
}

export interface QuestionToolCardProps {
  message: ConversationMessage;
  className?: string;
  onAnswer?: (answer: string | string[] | Record<string, unknown>) => void;
}

const YES_NO_OPTIONS: QuestionOption[] = [
  { id: 'Yes', label: 'Yes', value: 'Yes' },
  { id: 'No', label: 'No', value: 'No' },
];

const FREEFORM_PREFIX = '__copilot_elicitation_other__:';

function decodeJson(value: unknown): unknown {
  if (typeof value !== 'string') return value;
  const trimmed = value.trim();
  if (!trimmed.startsWith('{') && !trimmed.startsWith('[')) return value;
  try {
    return JSON.parse(trimmed) as unknown;
  } catch {
    return value;
  }
}

function asRecord(value: unknown): Record<string, unknown> | null {
  const decoded = decodeJson(value);
  return decoded !== null && typeof decoded === 'object' && !Array.isArray(decoded)
    ? (decoded as Record<string, unknown>)
    : null;
}

function pickString(rec: Record<string, unknown> | null, keys: readonly string[]): string | undefined {
  if (!rec) return undefined;
  for (const key of keys) {
    const value = rec[key];
    if (typeof value === 'string' && value.trim().length > 0) return value.trim();
  }
  return undefined;
}

function pickNumber(rec: Record<string, unknown> | null, keys: readonly string[]): number | undefined {
  if (!rec) return undefined;
  for (const key of keys) {
    const value = rec[key];
    if (typeof value === 'number' && Number.isFinite(value)) return value;
    if (typeof value === 'string' && value.trim().length > 0) {
      const parsed = Number(value);
      if (Number.isFinite(parsed)) return parsed;
    }
  }
  return undefined;
}

function pickBool(rec: Record<string, unknown> | null, keys: readonly string[]): boolean | undefined {
  if (!rec) return undefined;
  for (const key of keys) {
    const value = rec[key];
    if (typeof value === 'boolean') return value;
    if (value === 'true') return true;
    if (value === 'false') return false;
  }
  return undefined;
}

function pickList(rec: Record<string, unknown> | null, keys: readonly string[]): unknown[] | null {
  if (!rec) return null;
  for (const key of keys) {
    const value = rec[key];
    if (Array.isArray(value)) return value;
  }
  return null;
}

function humanizeName(name: string): string {
  const spaced = name.replace(/[_-]+/g, ' ').trim();
  return spaced.length > 0 ? spaced.charAt(0).toUpperCase() + spaced.slice(1) : name;
}

function parseOption(raw: unknown): QuestionOption | null {
  if (typeof raw === 'string') {
    const text = raw.trim();
    return text ? { id: text, label: text, value: text } : null;
  }
  if (typeof raw === 'number' || typeof raw === 'boolean') {
    const text = String(raw);
    return { id: text, label: text, value: text };
  }
  const rec = asRecord(raw);
  if (!rec) return null;
  const rawValue = rec.value ?? rec.id ?? rec.const ?? rec.key;
  const value = typeof rawValue === 'string' && rawValue.trim().length > 0 ? rawValue.trim() : undefined;
  const label = pickString(rec, ['label', 'title', 'text', 'name', 'display', 'description']);
  const finalLabel = label ?? value;
  if (!finalLabel) return null;
  const finalValue = value ?? finalLabel;
  return { id: finalValue, label: finalLabel, value: finalValue };
}

function parseOptions(raw: unknown[] | null): QuestionOption[] {
  if (!raw) return [];
  const options: QuestionOption[] = [];
  const seen = new Set<string>();
  for (const item of raw) {
    const option = parseOption(item);
    if (!option || seen.has(option.value)) continue;
    seen.add(option.value);
    options.push(option);
  }
  return options;
}

function readSchemaOptions(field: Record<string, unknown>): { options: QuestionOption[]; suggested: boolean } {
  const suggestions = pickList(field, ['x-openai-suggestions']);
  if (suggestions) return { options: parseOptions(suggestions), suggested: true };
  const enumValues = pickList(field, ['enum']);
  if (enumValues) {
    const names = pickList(field, ['enumNames', 'x-enum-labels']);
    const options = enumValues.flatMap((value, index) => {
      const option = parseOption(value);
      if (!option) return [];
      const labelRaw = names?.[index];
      return typeof labelRaw === 'string' && labelRaw.trim().length > 0 ? [{ ...option, label: labelRaw.trim() }] : [option];
    });
    return { options, suggested: false };
  }
  const explicitOptions = pickList(field, ['options']);
  if (explicitOptions) return { options: parseOptions(explicitOptions), suggested: false };
  const union = pickList(field, ['oneOf', 'anyOf']);
  if (union) {
    const mapped = union.map((entry) => {
      const rec = asRecord(entry);
      if (rec && rec.const !== undefined) return { ...rec, value: rec.const };
      if (rec && Array.isArray(rec.enum) && rec.enum.length > 0) {
        return { label: pickString(rec, ['title', 'label']) ?? String(rec.enum[0]), value: rec.enum[0] };
      }
      return entry;
    });
    return { options: parseOptions(mapped), suggested: false };
  }
  return { options: [], suggested: false };
}

function questionFromSchemaField(
  name: string,
  field: Record<string, unknown>,
  required: boolean,
  allowFreeformByDefault: boolean,
  index: number,
  singleMessage: string,
): QuestionItem {
  const type = (pickString(field, ['type']) ?? '').toLowerCase();
  const kindRaw = (pickString(field, ['kind']) ?? '').toLowerCase();
  const items = asRecord(field.items);
  const top = readSchemaOptions(field);
  const nested = items ? readSchemaOptions(items) : { options: [], suggested: false };
  const options = top.options.length > 0 ? top.options : nested.options;
  const suggested = top.options.length > 0 ? top.suggested : nested.suggested;
  const kindOptions = options.length > 0 ? options : [];
  const multiple =
    pickBool(field, ['multiple', 'multiSelect', 'multi_select', 'multi', 'allowMultiple']) ??
    (type === 'array' || type === 'multi_enum' || kindRaw === 'multi_enum' || kindRaw === 'multi');
  let kind: QuestionKind;
  if (type === 'boolean' || kindRaw === 'boolean') kind = 'boolean';
  else if (kindOptions.length > 0) kind = multiple ? 'multi' : 'choice';
  else if (type === 'integer' || kindRaw === 'integer') kind = 'integer';
  else if (type === 'number' || kindRaw === 'number') kind = 'number';
  else kind = 'text';
  const finalOptions = kind === 'boolean' && kindOptions.length === 0 ? YES_NO_OPTIONS : kindOptions;
  const explicitFreeform = pickBool(field, [
    'x-copilot-allow-freeform',
    'allowFreeform',
    'allow_freeform',
    'allowOther',
    'allow_other',
  ]);
  const allowOther =
    kind === 'text' || kind === 'number' || kind === 'integer'
      ? true
      : kind === 'boolean'
        ? false
        : explicitFreeform ?? (suggested || allowFreeformByDefault);
  const title = pickString(field, ['title', 'label']);
  const description = pickString(field, ['description']);
  const text = title ?? (singleMessage.trim().length > 0 ? singleMessage.trim() : undefined) ?? description ?? humanizeName(name);
  const hint = description && description !== text ? description : undefined;
  return {
    name,
    text,
    hint,
    kind,
    options: finalOptions,
    allowOther,
    required,
    minItems: pickNumber(field, ['minItems', 'min_items']),
    maxItems: pickNumber(field, ['maxItems', 'max_items']),
    minLength: pickNumber(field, ['minLength', 'min_length']),
    maxLength: pickNumber(field, ['maxLength', 'max_length']),
    pattern: pickString(field, ['pattern']),
    format: pickString(field, ['format']),
    minimum: pickNumber(field, ['minimum']),
    maximum: pickNumber(field, ['maximum']),
  };
}

function parseRequestedSchema(schema: unknown, message: string): QuestionItem[] {
  const rec = asRecord(schema);
  if (!rec) return [];
  const properties = asRecord(rec.properties);
  if (!properties) return [];
  const requiredRaw = pickList(rec, ['required']) ?? [];
  const requiredSet = new Set(requiredRaw.filter((value): value is string => typeof value === 'string'));
  const orderRaw = pickList(rec, ['x-copilot-field-order']) ?? [];
  const keys: string[] = [];
  for (const key of orderRaw) {
    if (typeof key === 'string' && key in properties && !keys.includes(key)) keys.push(key);
  }
  for (const key of Object.keys(properties)) {
    if (!keys.includes(key)) keys.push(key);
  }
  const singleMessage = keys.length === 1 ? message : '';
  const questions: QuestionItem[] = [];
  keys.forEach((name, index) => {
    const field = asRecord(properties[name]);
    if (!field) return;
    questions.push(questionFromSchemaField(name, field, requiredSet.has(name), true, index, singleMessage));
  });
  return questions;
}

function questionFromEntry(
  raw: unknown,
  index: number,
  defaults?: Record<string, unknown>,
): QuestionItem | null {
  if (typeof raw === 'string') {
    const text = raw.trim();
    if (!text) return null;
    return {
      name: `question-${index + 1}`,
      text,
      kind: 'text',
      options: [],
      allowOther: true,
      required: false,
    };
  }
  const rec = asRecord(raw);
  if (!rec) return null;
  const merged: Record<string, unknown> = defaults ? { ...defaults, ...rec } : rec;
  const text =
    pickString(merged, ['question', 'text', 'prompt', 'title', 'label', 'header', 'message', 'body', 'content']) ??
    `Question ${index + 1}`;
  const name =
    pickString(merged, ['id', 'name', 'key', 'slug', 'questionId', 'question_id', 'field']) ?? `question-${index + 1}`;
  const rawHint = pickString(merged, ['hint', 'description', 'detail', 'details', 'help', 'helpText', 'explanation', 'subtext', 'subtitle']);
  const hint = rawHint && rawHint !== text ? rawHint : undefined;
  const kindRaw = (pickString(merged, ['kind', 'type', 'inputType', 'input_type', 'fieldType', 'field_type']) ?? '').toLowerCase();
  const options = parseOptions(
    pickList(merged, ['options', 'choices', 'suggestions', 'values', 'items', 'enum', 'allowedValues', 'allowed_values']),
  );
  const multipleFlag = pickBool(merged, ['multiple', 'multiSelect', 'multi_select', 'multi', 'allowMultiple', 'allow_multiple']);
  const multiple =
    multipleFlag ??
    ['multi', 'multiple', 'multi_enum', 'checkbox', 'checkboxes', 'array', 'multi-select', 'multiselect'].includes(kindRaw);
  const isBoolean = ['boolean', 'bool', 'yes_no', 'yesno', 'confirm', 'confirmation'].includes(kindRaw);
  let kind: QuestionKind;
  if (isBoolean) kind = 'boolean';
  else if (options.length > 0) kind = multiple ? 'multi' : 'choice';
  else if (['integer', 'int', 'whole', 'whole_number'].includes(kindRaw)) kind = 'integer';
  else if (['number', 'decimal', 'float', 'numeric'].includes(kindRaw)) kind = 'number';
  else kind = 'text';
  const finalOptions = kind === 'boolean' && options.length === 0 ? YES_NO_OPTIONS : options;
  const allowOtherFlag = pickBool(merged, [
    'allowOther',
    'allow_other',
    'allowFreeform',
    'allow_freeform',
    'allowCustom',
    'allow_custom',
    'freeform',
    'custom',
    'other',
    'allowOtherInput',
    'allow_other_input',
  ]);
  const allowOther =
    kind === 'text' || kind === 'number' || kind === 'integer'
      ? true
      : kind === 'boolean'
        ? false
        : allowOtherFlag ?? false;
  const required = pickBool(merged, ['required', 'isRequired', 'is_required', 'mandatory']) ?? false;
  return {
    name,
    text,
    hint,
    kind,
    options: finalOptions,
    allowOther,
    required,
    minItems: pickNumber(merged, ['minItems', 'min_items', 'minSelect', 'min_select']),
    maxItems: pickNumber(merged, ['maxItems', 'max_items', 'maxSelect', 'max_select']),
    minLength: pickNumber(merged, ['minLength', 'min_length']),
    maxLength: pickNumber(merged, ['maxLength', 'max_length']),
    pattern: pickString(merged, ['pattern']),
    format: pickString(merged, ['format']),
    minimum: pickNumber(merged, ['minimum', 'min']),
    maximum: pickNumber(merged, ['maximum', 'max']),
  };
}

function uniqueQuestions(questions: QuestionItem[]): QuestionItem[] {
  const counts = new Map<string, number>();
  return questions.map((question) => {
    const seen = counts.get(question.name) ?? 0;
    counts.set(question.name, seen + 1);
    return seen === 0 ? question : { ...question, name: `${question.name}-${seen + 1}` };
  });
}

function hasQuestionShape(rec: Record<string, unknown>): boolean {
  return ['questions', 'question', 'options', 'choices', 'requestedSchema', 'inputSchema', 'schema', 'properties', 'enum', 'allowOther', 'message'].some(
    (key) => rec[key] !== undefined,
  );
}

function parseRequest(rawArguments: unknown): ParsedRequest {
  const decoded = decodeJson(rawArguments);
  let rec = asRecord(decoded);
  if (rec) {
    if (!hasQuestionShape(rec)) {
      for (const key of ['arguments', 'input', 'params', 'payload']) {
        const nested = asRecord(rec[key]);
        if (nested && hasQuestionShape(nested)) {
          rec = nested;
          break;
        }
      }
    }
  }
  if (!rec) {
    if (typeof decoded === 'string' && decoded.trim().length > 0) {
      const text = decoded.trim();
      return {
        message: text,
        questions: [{ name: 'question-1', text, kind: 'text', options: [], allowOther: true, required: false }],
      };
    }
    return { message: '', questions: [] };
  }
  const questionList = pickList(rec, ['questions']);
  if (questionList && questionList.length > 0) {
    const questions = questionList
      .map((entry, index) => questionFromEntry(entry, index))
      .filter((question): question is QuestionItem => question !== null);
    if (questions.length > 0) {
      return { message: pickString(rec, ['message', 'prompt']) ?? '', questions: uniqueQuestions(questions) };
    }
  }
  const schema = rec.requestedSchema ?? rec.inputSchema ?? rec.schema ?? (rec.properties !== undefined ? rec : undefined);
  if (schema !== undefined) {
    const message = pickString(rec, ['message', 'prompt', 'text']) ?? '';
    const questions = parseRequestedSchema(schema, message);
    if (questions.length > 0) return { message, questions: uniqueQuestions(questions) };
  }
  const rawQuestion = rec.question;
  if (rawQuestion !== undefined) {
    const decodedQuestion = decodeJson(rawQuestion);
    if (Array.isArray(decodedQuestion)) {
      const questions = decodedQuestion
        .map((entry, index) => questionFromEntry(entry, index))
        .filter((question): question is QuestionItem => question !== null);
      if (questions.length > 0) {
        return { message: pickString(rec, ['message', 'prompt']) ?? '', questions: uniqueQuestions(questions) };
      }
    } else if (typeof decodedQuestion === 'string') {
      const entry = questionFromEntry({ ...rec, question: decodedQuestion }, 0);
      if (entry) return { message: pickString(rec, ['message', 'prompt']) ?? '', questions: [entry] };
    } else {
      const questionRec = asRecord(decodedQuestion);
      if (questionRec) {
        const { question: _ignored, ...top } = rec;
        const entry = questionFromEntry({ ...top, ...questionRec }, 0, top);
        if (entry) return { message: pickString(rec, ['message', 'prompt']) ?? '', questions: [entry] };
      }
    }
  }
  if (rec.options !== undefined || rec.choices !== undefined || rec.suggestions !== undefined || rec.enum !== undefined) {
    const text = pickString(rec, ['question', 'prompt', 'message', 'title', 'label', 'header']) ?? '';
    const entry = questionFromEntry({ ...rec, question: text }, 0);
    if (entry) return { message: pickString(rec, ['message', 'prompt']) ?? '', questions: [entry] };
  }
  const bareText = pickString(rec, ['message', 'prompt', 'text', 'question', 'title', 'label', 'content']);
  if (bareText) {
    return {
      message: bareText,
      questions: [{ name: 'question-1', text: bareText, kind: 'text', options: [], allowOther: true, required: false }],
    };
  }
  return { message: '', questions: [] };
}

function stripFreeformPrefix(value: string): string {
  return value.startsWith(FREEFORM_PREFIX) ? value.slice(FREEFORM_PREFIX.length) : value;
}

function labelForValue(question: QuestionItem, value: string): string {
  const cleaned = stripFreeformPrefix(value);
  const option = question.options.find((item) => item.value === cleaned || item.id === cleaned);
  return option ? option.label : cleaned;
}

function makeEntryFromValue(question: QuestionItem, rawValue: unknown): AnswerEntry {
  const decoded = decodeJson(rawValue);
  if (decoded === null || decoded === undefined) {
    return { name: question.name, question: question.text, value: null, raw: null, skipped: true };
  }
  if (Array.isArray(decoded)) {
    const items = decoded
      .map((item) => (typeof item === 'string' ? stripFreeformPrefix(item) : item === null ? '' : String(item)))
      .map((item) => item.trim())
      .filter((item) => item.length > 0);
    if (items.length === 0) {
      return { name: question.name, question: question.text, value: null, raw: null, skipped: true };
    }
    return {
      name: question.name,
      question: question.text,
      value: items.map((item) => labelForValue(question, item)),
      raw: items,
      skipped: false,
    };
  }
  const text = typeof decoded === 'string' ? decoded.trim() : String(decoded);
  if (
    text.length === 0 ||
    text === SKIPPED_MARKER ||
    text === NOT_ANSWERED_MARKER ||
    text === CANCELLED_TEXT
  ) {
    return { name: question.name, question: question.text, value: null, raw: null, skipped: true };
  }
  if (question.kind === 'multi') {
    const parts = text
      .split(/,\s*/)
      .map((part) => part.trim())
      .filter((part) => part.length > 0);
    if (parts.length === 0) {
      return { name: question.name, question: question.text, value: null, raw: null, skipped: true };
    }
    return {
      name: question.name,
      question: question.text,
      value: parts.map((part) => labelForValue(question, part)),
      raw: parts,
      skipped: false,
    };
  }
  return {
    name: question.name,
    question: question.text,
    value: labelForValue(question, text),
    raw: stripFreeformPrefix(text),
    skipped: false,
  };
}

function formatEntryValue(value: string | string[] | null): string {
  if (value === null) return '';
  return Array.isArray(value) ? value.join(', ') : value;
}

function summarizeEntries(entries: AnswerEntry[], unanswered: boolean): ParsedResultState {
  const answered = entries.filter((entry) => entry.raw !== null && (!Array.isArray(entry.raw) || entry.raw.length > 0));
  const hasAny = answered.length > 0;
  const skipped = !hasAny && !unanswered;
  let preview: string;
  if (!hasAny) preview = unanswered ? 'Not answered' : 'Skipped';
  else if (entries.length === 1) preview = formatEntryValue(entries[0].value);
  else {
    preview = entries
      .map((entry) => {
        const answer = entry.raw === null ? 'Skipped' : formatEntryValue(entry.value);
        return `${entry.question}: ${answer}`;
      })
      .join('; ');
  }
  return {
    cancelled: false,
    skipped,
    unanswered,
    entries,
    preview,
    answerLabel: skipped ? 'User skipped:' : 'Answer:',
  };
}

function cancelledResult(): ParsedResultState {
  return {
    cancelled: true,
    skipped: false,
    unanswered: false,
    entries: [],
    preview: '',
    answerLabel: 'Cancelled',
  };
}

function parseRespondedBody(body: string, questions: QuestionItem[]): AnswerEntry[] | null {
  if (questions.length === 0) return [];
  if (questions.length === 1) {
    const question = questions[0];
    let value = body;
    const prefix = `${question.name}=`;
    if (body.startsWith(prefix)) value = body.slice(prefix.length);
    return [makeEntryFromValue(question, value)];
  }
  const segments: Array<{ question: QuestionItem; at: number; valueAt: number }> = [];
  for (const question of questions) {
    const marker = `${question.name}=`;
    const positions: number[] = [];
    if (body.startsWith(marker)) positions.push(0);
    let from = 0;
    for (;;) {
      const found = body.indexOf(`, ${marker}`, from);
      if (found < 0) break;
      positions.push(found + 2);
      from = found + 2;
    }
    if (positions.length > 1) return null;
    if (positions.length === 1) {
      segments.push({ question, at: positions[0], valueAt: positions[0] + marker.length });
    }
  }
  if (segments.length === 0) return null;
  segments.sort((left, right) => left.at - right.at);
  const byName = new Map<string, AnswerEntry>();
  segments.forEach((segment, index) => {
    const next = segments[index + 1];
    const end = next === undefined ? body.length : next.at - 2;
    byName.set(segment.question.name, makeEntryFromValue(segment.question, body.slice(segment.valueAt, end)));
  });
  return questions.map(
    (question) => byName.get(question.name) ?? { name: question.name, question: question.text, value: null, raw: null, skipped: true },
  );
}

function parseTextResult(text: string, questions: QuestionItem[]): ParsedResultState | null {
  const trimmed = text.trim();
  if (trimmed.length === 0) return null;
  if (trimmed === SKIPPED_MARKER) {
    return summarizeEntries(
      questions.map((question) => ({ name: question.name, question: question.text, value: null, raw: null, skipped: true })),
      false,
    );
  }
  if (trimmed === NOT_ANSWERED_MARKER) {
    return {
      ...summarizeEntries(
        questions.map((question) => ({
          name: question.name,
          question: question.text,
          value: null,
          raw: null,
          skipped: false,
          unanswered: true,
        })),
        true,
      ),
      preview: 'Not answered',
    };
  }
  if (trimmed === CANCELLED_TEXT || trimmed.toLowerCase() === 'cancelled' || trimmed.toLowerCase() === 'canceled') {
    return cancelledResult();
  }
  if (RESPONDED_PREFIX.test(trimmed)) {
    const body = trimmed.replace(RESPONDED_PREFIX, '').trim();
    const entries = parseRespondedBody(body, questions);
    if (entries !== null) return summarizeEntries(entries, false);
  }
  if (questions.length === 1) {
    return summarizeEntries([makeEntryFromValue(questions[0], trimmed)], false);
  }
  return {
    cancelled: false,
    skipped: false,
    unanswered: false,
    entries: [],
    preview: trimmed,
    answerLabel: 'Answer:',
  };
}

function parseAnswersRecord(rec: Record<string, unknown>, questions: QuestionItem[]): AnswerEntry[] | null {
  const keys = Object.keys(rec);
  if (keys.length === 0) return null;
  return questions.map((question, index) => {
    let raw: unknown;
    let found = false;
    if (question.name in rec) {
      raw = rec[question.name];
      found = true;
    } else if (String(index) in rec) {
      raw = rec[String(index)];
      found = true;
    } else {
      const match = keys.find((key) => key.toLowerCase() === question.name.toLowerCase());
      if (match !== undefined) {
        raw = rec[match];
        found = true;
      }
    }
    if (!found) {
      return { name: question.name, question: question.text, value: null, raw: null, skipped: true };
    }
    const record = asRecord(raw);
    if (record) {
      if (record.kind === 'skip' || record.skipped === true) {
        return { name: question.name, question: question.text, value: null, raw: null, skipped: true };
      }
      const nested = record.answer ?? record.value ?? record.text ?? record.values;
      return makeEntryFromValue(question, nested !== undefined ? nested : raw);
    }
    return makeEntryFromValue(question, raw);
  });
}

function parseObjectResult(
  rec: Record<string, unknown>,
  questions: QuestionItem[],
  depth: number,
): ParsedResultState | null {
  const outcome = (pickString(rec, ['outcome', 'action', 'status', 'resultType', 'result_type']) ?? '').toLowerCase();
  const cancelled =
    outcome === 'cancelled' ||
    outcome === 'canceled' ||
    outcome === 'cancel' ||
    pickBool(rec, ['cancelled', 'canceled']) === true;
  let base: ParsedResultState | null = null;
  const answersRaw = rec.answers ?? rec.answerValues ?? rec.answer_values;
  if (answersRaw !== undefined && depth < 3) {
    const decoded = decodeJson(answersRaw);
    const answersRec = asRecord(decoded);
    if (answersRec) {
      const entries = parseAnswersRecord(answersRec, questions);
      if (entries) base = summarizeEntries(entries, false);
    } else if (Array.isArray(decoded)) {
      const entries = questions.map((question, index) =>
        index < decoded.length
          ? makeEntryFromValue(question, decoded[index])
          : { name: question.name, question: question.text, value: null, raw: null, skipped: true },
      );
      if (entries.length > 0) base = summarizeEntries(entries, false);
    }
  }
  if (!base && depth < 3) {
    for (const candidate of [rec.content, rec.result, rec.text, rec.output, rec.message, rec.answer, rec.response]) {
      if (candidate === undefined || candidate === null || candidate === rec) continue;
      const parsed = parseAnyResult(candidate, questions, depth + 1);
      if (parsed) {
        base = parsed;
        break;
      }
    }
  }
  if (!base && cancelled) base = cancelledResult();
  if (!base && questions.length > 0) {
    const hasQuestionKey = Object.keys(rec).some((key) =>
      questions.some((question) => question.name.toLowerCase() === key.toLowerCase()),
    );
    if (hasQuestionKey) {
      const entries = parseAnswersRecord(rec, questions);
      if (entries) base = summarizeEntries(entries, false);
    }
  }
  if (!base) return null;
  if (cancelled && !base.cancelled) {
    return { ...base, cancelled: true, answerLabel: 'Cancelled' };
  }
  return base;
}

function parseAnyResult(value: unknown, questions: QuestionItem[], depth = 0): ParsedResultState | null {
  if (value === null || value === undefined) return null;
  const decoded = decodeJson(value);
  if (decoded === null || decoded === undefined) return null;
  if (typeof decoded === 'string') return parseTextResult(decoded, questions);
  if (typeof decoded === 'number' || typeof decoded === 'boolean') return parseTextResult(String(decoded), questions);
  if (Array.isArray(decoded)) {
    if (questions.length === 0) return null;
    const entries = questions.map((question, index) =>
      index < decoded.length
        ? makeEntryFromValue(question, decoded[index])
        : { name: question.name, question: question.text, value: null, raw: null, skipped: true },
    );
    return summarizeEntries(entries, false);
  }
  const rec = asRecord(decoded);
  return rec ? parseObjectResult(rec, questions, depth) : null;
}

function isDraftEmpty(value: string | string[] | null): boolean {
  if (value === null) return true;
  if (Array.isArray(value)) return value.length === 0;
  return value.trim().length === 0;
}

function combinedValue(
  question: QuestionItem,
  selected: string[] | undefined,
  custom: string | undefined,
): string | string[] {
  const picked = selected ?? [];
  const typed = custom ?? '';
  const trimmed = typed.trim();
  if (question.kind === 'multi') {
    return trimmed ? [...picked, trimmed] : picked;
  }
  if (question.kind === 'choice' || question.kind === 'boolean') {
    return trimmed || picked[0] || '';
  }
  return typed;
}

function validateDraft(question: QuestionItem, value: string | string[]): string | null {
  if (isDraftEmpty(value)) return question.required ? 'Required.' : null;
  if (question.kind === 'multi' && Array.isArray(value)) {
    const count = value.filter((item) => item.trim().length > 0).length;
    if (question.minItems !== undefined && count < question.minItems) return `Select at least ${question.minItems}.`;
    if (question.maxItems !== undefined && count > question.maxItems) return `Select at most ${question.maxItems}.`;
    return null;
  }
  if ((question.kind === 'choice' || question.kind === 'boolean') && typeof value === 'string') {
    if (question.options.length > 0 && !question.allowOther) {
      const matched = question.options.some((option) => option.value === value);
      if (!matched) return 'Select one of the options.';
    }
    return null;
  }
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  if (question.kind === 'number' || question.kind === 'integer') {
    const parsed = Number(trimmed);
    if (!Number.isFinite(parsed)) return 'Enter a valid number.';
    if (question.kind === 'integer' && !Number.isInteger(parsed)) return 'Enter a whole number.';
    if (question.minimum !== undefined && parsed < question.minimum) return `Must be at least ${question.minimum}.`;
    if (question.maximum !== undefined && parsed > question.maximum) return `Must be at most ${question.maximum}.`;
    return null;
  }
  const length = Array.from(trimmed).length;
  if (question.minLength !== undefined && length < question.minLength) return `Must be at least ${question.minLength} characters.`;
  if (question.maxLength !== undefined && length > question.maxLength) return `Must be at most ${question.maxLength} characters.`;
  if (question.pattern) {
    try {
      if (!new RegExp(question.pattern, 'u').test(trimmed)) return 'Must match the requested pattern.';
    } catch {
      try {
        if (!new RegExp(question.pattern).test(trimmed)) return 'Must match the requested pattern.';
      } catch {
        // Invalid pattern in the tool schema cannot reject an answer.
      }
    }
  }
  if (question.format === 'email' && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) return 'Enter a valid email address.';
  if (question.format === 'uri' && !/^[A-Za-z][A-Za-z0-9+.-]*:\S+$/.test(trimmed)) return 'Enter a valid URL.';
  if (question.format === 'date' && !/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return 'Enter a valid date.';
  if (question.format === 'date-time' && !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}/.test(trimmed)) {
    return 'Enter a valid date and time.';
  }
  return null;
}

function draftEntries(
  questions: QuestionItem[],
  selected: Record<string, string[]>,
  customText: Record<string, string>,
  skipped: Record<string, boolean>,
): AnswerEntry[] {
  return questions.map((question) => {
    if (skipped[question.name]) {
      return { name: question.name, question: question.text, value: null, raw: null, skipped: true };
    }
    const draft = combinedValue(question, selected[question.name], customText[question.name]);
    if (isDraftEmpty(draft)) {
      return { name: question.name, question: question.text, value: null, raw: null, skipped: false };
    }
    if (Array.isArray(draft)) {
      const items = draft.map((item) => item.trim()).filter((item) => item.length > 0);
      return {
        name: question.name,
        question: question.text,
        value: items.map((item) => labelForValue(question, item)),
        raw: items,
        skipped: false,
      };
    }
    const trimmed = draft.trim();
    return {
      name: question.name,
      question: question.text,
      value: labelForValue(question, trimmed),
      raw: stripFreeformPrefix(trimmed),
      skipped: false,
    };
  });
}

function previewFromEntries(entries: AnswerEntry[]): { preview: string; skippedAll: boolean } {
  const answered = entries.filter((entry) => entry.raw !== null && (!Array.isArray(entry.raw) || entry.raw.length > 0));
  if (answered.length === 0) return { preview: 'Skipped', skippedAll: true };
  if (entries.length === 1) return { preview: formatEntryValue(answered[0].value), skippedAll: false };
  const preview = entries
    .map((entry) => `${entry.question}: ${entry.raw === null ? 'Skipped' : formatEntryValue(entry.value)}`)
    .join('; ');
  return { preview, skippedAll: false };
}

function QuestionAnswerRow({
  label,
  preview,
  tone,
}: {
  label: string;
  preview: string;
  tone: 'answer' | 'danger';
}) {
  return (
    <div className="relative flex min-w-0 items-start gap-2" data-testid="question-answer-row">
      <span className="relative flex h-(--leading-body-ui) shrink-0 items-center">
        <span className="flex size-3.5 items-center justify-center text-muted" aria-hidden="true">
          <ThoughtBalloonIcon size={12} />
        </span>
      </span>
      <div className="flex min-w-0 flex-1 flex-col">
        <div className="flex min-w-0 items-start gap-1 text-body-ui leading-body-ui" data-selectable="true">
          <span className="min-w-0 flex-1 break-words">
            <span className={tone === 'danger' ? 'text-danger' : 'text-muted'}>{label}</span>
            {preview ? (
              <>
                {' '}
                <span className="whitespace-pre-wrap text-disabled">{preview}</span>
              </>
            ) : null}
          </span>
        </div>
      </div>
    </div>
  );
}

function StaticQuestionSummary({
  questions,
  message,
  entries,
  unanswered,
}: {
  questions: QuestionItem[];
  message: string;
  entries: AnswerEntry[] | null;
  unanswered: boolean;
}) {
  const singleText = questions.length === 1 ? questions[0].text : '';
  const bodyText = questions.length === 1 ? singleText : questions.length === 0 ? message || QUESTION_UNAVAILABLE : '';
  const messageBlock = message && message !== singleText ? message : '';
  const choices = questions.length === 1 ? questions[0].options.map((option) => option.label) : [];
  return (
    <div className="break-words pt-1 pl-5 text-body-ui leading-body-ui text-disabled" data-selectable="true">
      {messageBlock ? <span className="block text-muted">{messageBlock}</span> : null}
      {bodyText ? <span className="whitespace-pre-wrap break-words">{bodyText}</span> : null}
      {choices.length > 0 ? (
        <ol aria-label="Choices" className="mt-1 flex flex-col">
          {choices.map((choice, index) => (
            <li key={`${choice}-${index}`} className="flex min-w-0 gap-2">
              <span aria-hidden="true" className="min-w-4 shrink-0 text-right tabular-nums text-muted">
                {index + 1}.
              </span>
              <span className="min-w-0 flex-1 whitespace-pre-wrap break-words text-muted">{choice}</span>
            </li>
          ))}
        </ol>
      ) : null}
      {entries && entries.length > 0 ? (
        <ol aria-label="Questions" className="mt-1.5 flex flex-col gap-1.5">
          {entries.map((entry) => {
            const hasAnswer = entry.raw !== null && (!Array.isArray(entry.raw) || entry.raw.length > 0);
            return (
              <li key={entry.name} className="flex min-w-0 flex-col">
                <span className="whitespace-pre-wrap break-words text-muted">{entry.question}</span>
                {hasAnswer ? (
                  <span className="whitespace-pre-wrap break-words text-default">{formatEntryValue(entry.value)}</span>
                ) : (
                  <span className="whitespace-pre-wrap break-words text-disabled">
                    {unanswered || entry.unanswered ? 'Not answered' : 'Skipped'}
                  </span>
                )}
              </li>
            );
          })}
        </ol>
      ) : null}
    </div>
  );
}

export function QuestionToolCard({ message, className, onAnswer }: QuestionToolCardProps) {
  const request = useMemo(
    () => parseRequest(message.arguments !== undefined ? message.arguments : message.content),
    [message.arguments, message.content],
  );
  const questions = request.questions;
  const messageText = request.message;
  const parsedResult = useMemo(() => parseAnyResult(message.result, questions), [message.result, questions]);
  const failed = message.status === 'failed' || message.status === 'error' || message.success === false;
  const statusCancelled =
    message.status === 'cancelled' ||
    message.status === 'canceled' ||
    message.status === 'interrupted' ||
    message.status === 'aborted';
  const running =
    message.status === 'running' ||
    message.status === 'pending' ||
    message.status === 'streaming' ||
    message.status === 'waiting' ||
    (message.status === undefined && message.result === null && message.success === undefined);

  const [open, setOpen] = useState(true);
  const [submitted, setSubmitted] = useState<SubmittedState | null>(null);
  const [selected, setSelected] = useState<Record<string, string[]>>({});
  const [customText, setCustomText] = useState<Record<string, string>>({});
  const [skipped, setSkipped] = useState<Record<string, boolean>>({});
  const [step, setStep] = useState(0);
  const [error, setError] = useState<string | null>(null);

  const containerRef = useRef<HTMLDivElement | null>(null);
  const idBase = useId();
  const errorId = `${idBase}-error`;
  const hintId = `${idBase}-hint`;

  useEffect(() => {
    setOpen(true);
    setSubmitted(null);
    setSelected({});
    setCustomText({});
    setSkipped({});
    setStep(0);
    setError(null);
  }, [message.id]);

  const multiMode = questions.length > 1;
  const reviewing = multiMode && step >= questions.length;
  const currentIndex = reviewing || questions.length === 0 ? -1 : Math.min(step, questions.length - 1);
  const currentQuestion = currentIndex >= 0 ? questions[currentIndex] : null;

  const phase: 'failed' | 'waiting' | 'answered' | 'skipped' | 'cancelled' | 'completed' = failed
    ? 'failed'
    : parsedResult
      ? parsedResult.cancelled
        ? 'cancelled'
        : parsedResult.skipped || parsedResult.unanswered
          ? parsedResult.skipped
            ? 'skipped'
            : 'answered'
          : 'answered'
      : submitted
        ? submitted.skippedAll
          ? 'skipped'
          : 'answered'
        : statusCancelled
          ? 'cancelled'
          : running
            ? 'waiting'
            : 'completed';

  const singleQuestionText = questions.length === 1 ? questions[0].text : '';
  const previewText = (() => {
    if (phase === 'waiting') {
      return singleQuestionText || messageText || questions[0]?.text || QUESTION_PENDING;
    }
    if (failed) return singleQuestionText || messageText || QUESTION_UNAVAILABLE;
    if (singleQuestionText) return singleQuestionText;
    if (messageText) return messageText;
    if (questions.length > 1) return `${questions.length} questions`;
    return QUESTION_UNAVAILABLE;
  })();
  const headerLabel = failed
    ? 'Failed asking user:'
    : phase === 'waiting'
      ? multiMode
        ? `Asking ${questions.length} questions`
        : 'Asking user:'
      : multiMode
        ? `Asked ${questions.length} questions`
        : 'Asked user:';
  const statusLabel =
    phase === 'waiting'
      ? 'Waiting'
      : phase === 'failed'
        ? 'Failed'
        : phase === 'cancelled'
          ? 'Cancelled'
          : phase === 'skipped'
            ? 'Skipped'
            : 'Answered';

  const entriesForDisplay: AnswerEntry[] | null = parsedResult
    ? parsedResult.entries
    : submitted
      ? submitted.entries
      : null;
  const previewForRow =
    parsedResult?.preview ??
    submitted?.preview ??
    '';
  const answerLabelForRow =
    phase === 'cancelled'
      ? 'Cancelled'
      : phase === 'skipped'
        ? 'User skipped:'
        : parsedResult?.answerLabel ?? (submitted?.skippedAll ? 'User skipped:' : 'Answer:');
  const unansweredForDisplay = parsedResult?.unanswered === true;

  const pickOption = (question: QuestionItem, option: QuestionOption) => {
    setError(null);
    if (question.kind === 'multi') {
      setSelected((prev) => {
        const list = prev[question.name] ?? [];
        return {
          ...prev,
          [question.name]: list.includes(option.value)
            ? list.filter((value) => value !== option.value)
            : [...list, option.value],
        };
      });
      return;
    }
    setSelected((prev) => ({ ...prev, [question.name]: [option.value] }));
    setCustomText((prev) => ({ ...prev, [question.name]: '' }));
  };

  const changeCustomText = (question: QuestionItem, value: string) => {
    setError(null);
    setCustomText((prev) => ({ ...prev, [question.name]: value }));
    if (question.kind === 'choice' || question.kind === 'boolean') {
      setSelected((prev) => ({ ...prev, [question.name]: [] }));
    }
  };

  const goToStep = (nextStep: number) => {
    setError(null);
    setStep(Math.max(0, Math.min(nextStep, multiMode ? questions.length : 0)));
  };

  const submitAll = (skippedOverride?: Record<string, boolean>) => {
    const skippedMap = skippedOverride ?? skipped;
    const entries = draftEntries(questions, selected, customText, skippedMap);
    const { preview, skippedAll } = previewFromEntries(entries);
    let payload: string | string[] | Record<string, unknown>;
    if (questions.length === 1) {
      const entry = entries[0];
      if (!entry || entry.raw === null) payload = SKIPPED_MARKER;
      else payload = entry.raw;
    } else {
      const record: Record<string, unknown> = {};
      entries.forEach((entry) => {
        record[entry.name] = entry.raw;
      });
      payload = record;
    }
    setSubmitted({ entries, preview, skippedAll });
    setError(null);
    onAnswer?.(payload);
  };

  const handlePrimary = () => {
    if (reviewing) {
      submitAll();
      return;
    }
    if (!currentQuestion) {
      submitAll();
      return;
    }
    if (skipped[currentQuestion.name]) {
      if (multiMode) goToStep(step + 1);
      else submitAll();
      return;
    }
    const draft = combinedValue(currentQuestion, selected[currentQuestion.name], customText[currentQuestion.name]);
    const validationError = validateDraft(currentQuestion, draft);
    if (validationError) {
      setError(validationError);
      return;
    }
    if (multiMode) goToStep(step + 1);
    else submitAll();
  };

  const handleSkip = () => {
    if (!currentQuestion) {
      submitAll({ [questions[0]?.name ?? '']: true });
      return;
    }
    const nextSkipped = { ...skipped, [currentQuestion.name]: true };
    setSkipped(nextSkipped);
    setSelected((prev) => ({ ...prev, [currentQuestion.name]: [] }));
    setCustomText((prev) => ({ ...prev, [currentQuestion.name]: '' }));
    setError(null);
    if (multiMode) goToStep(step + 1);
    else submitAll(nextSkipped);
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const mod = event.metaKey || event.ctrlKey;
    if (mod && event.key === 'Enter' && !event.altKey && !event.shiftKey) {
      event.preventDefault();
      if (!failed && phase === 'waiting') handlePrimary();
      return;
    }
    if (phase !== 'waiting' || failed) return;
    if (reviewing) return;
    if (!currentQuestion) return;
    const target = event.target;
    const isTextInput = target instanceof HTMLTextAreaElement || target instanceof HTMLInputElement;
    if (isTextInput) {
      if (
        event.key === 'Enter' &&
        !event.shiftKey &&
        !event.altKey &&
        !mod &&
        target instanceof HTMLTextAreaElement
      ) {
        event.preventDefault();
        handlePrimary();
      }
      return;
    }
    if (event.altKey || mod) return;
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      const items = Array.from(
        containerRef.current?.querySelectorAll<HTMLElement>('[data-decision-item], [data-review-row]') ?? [],
      );
      if (items.length === 0) return;
      const active = document.activeElement instanceof HTMLElement ? document.activeElement : null;
      const index = active ? items.indexOf(active) : -1;
      if (index < 0) return;
      event.preventDefault();
      const delta = event.key === 'ArrowDown' ? 1 : -1;
      items[(index + delta + items.length) % items.length]?.focus();
      return;
    }
    if (multiMode && !reviewing && (event.key === 'ArrowLeft' || event.key === 'ArrowRight')) {
      if (isTextInput && (target as HTMLTextAreaElement).value !== '') return;
      event.preventDefault();
      goToStep(event.key === 'ArrowLeft' ? step - 1 : step + 1);
      return;
    }
    if (!currentQuestion || event.shiftKey || event.repeat || !/^[a-z]$/i.test(event.key)) return;
    const position = event.key.toLowerCase().charCodeAt(0) - 96;
    const option = currentQuestion.options[position - 1];
    if (option) {
      event.preventDefault();
      containerRef.current
        ?.querySelectorAll<HTMLElement>('button[data-decision-item]')
        [position - 1]?.focus();
      pickOption(currentQuestion, option);
      return;
    }
    if (currentQuestion.allowOther && position === currentQuestion.options.length + 1) {
      event.preventDefault();
      containerRef.current?.querySelector<HTMLTextAreaElement>('textarea[data-question-input]')?.focus();
    }
  };

  const showInteractive = phase === 'waiting' && !failed;
  const currentSelected = currentQuestion ? selected[currentQuestion.name] ?? [] : [];
  const currentCustom = currentQuestion ? customText[currentQuestion.name] ?? '' : '';
  const currentSkipped = currentQuestion ? skipped[currentQuestion.name] === true : false;
  const questionPosition = currentIndex >= 0 ? currentIndex + 1 : 1;
  const optionsCount = currentQuestion?.options.length ?? 0;
  const freeformPosition = optionsCount > 0 ? optionsCount + 1 : 1;
  const freeformPlaceholder = (() => {
    if (!currentQuestion) return 'Type your answer…';
    if (optionsCount > 0) return 'Or type your own answer…';
    if (currentQuestion.kind === 'integer') return 'Type a whole number…';
    if (currentQuestion.kind === 'number') return 'Type a number…';
    return 'Type your answer…';
  })();
  const showFreeformRow = currentQuestion !== null && (optionsCount === 0 || currentQuestion.allowOther);
  const primaryLabel = reviewing || !multiMode ? 'Send' : 'Next';

  const reviewEntries = draftEntries(questions, selected, customText, skipped);

  return (
    <div
      className={`flex min-w-0 w-full flex-col gap-2 ${className ?? ''}`}
      data-testid="question-tool-card"
      data-question-state={phase}
      data-tool-name={message.toolName ?? 'ask_user'}
    >
      <div
        className="w-full min-w-0"
        data-testid="tool-call-list-item"
        data-tool-call-list-item-key={message.toolCallId ?? message.id}
        data-tool-status={phase === 'waiting' ? 'running' : phase === 'failed' ? 'failed' : 'complete'}
      >
        <button
          type="button"
          data-disclosure-row-button=""
          aria-expanded={open}
          onClick={() => setOpen((value) => !value)}
          className={TRIGGER_CLASS}
        >
          <span
            className={`flex size-3.5 shrink-0 items-center justify-center ${failed ? 'text-danger' : 'text-muted'}`}
            aria-hidden="true"
          >
            {failed ? <ErrorIcon size={12} /> : <ThoughtBalloonIcon size={12} />}
          </span>
          <span className="flex min-w-0 flex-1 items-center gap-1">
            <span className={`shrink-0 ${failed ? 'text-danger' : 'text-muted'}`} data-conversation-activity-slot="label">
              {headerLabel}
            </span>
            <span
              className={`min-w-0 truncate ${failed ? 'text-danger' : 'text-disabled'}`}
              title={previewText}
            >
              {previewText}
            </span>
          </span>
          <span className="ml-auto flex shrink-0 items-center gap-2">
            <span
              className={`shrink-0 text-caption tabular-nums ${failed ? 'text-danger' : 'text-muted'}`}
              data-testid="question-status"
            >
              {statusLabel}
            </span>
            <ChevronRightIcon size={12} className={`shrink-0 transition-transform ${open ? 'rotate-90' : ''}`} />
          </span>
        </button>

        {open ? (
          <div className="min-w-0 pt-1">
            {showInteractive ? (
              <div
                ref={containerRef}
                onKeyDown={handleKeyDown}
                className="min-w-0"
                data-testid="question-interactive-form"
              >
                {reviewing ? (
                  <div role="group" aria-labelledby={`${idBase}-review`}>
                    <div className="flex items-start gap-3 pb-1.5 pr-4 pl-4">
                      <p
                        id={`${idBase}-review`}
                        data-step-text=""
                        className="min-w-0 flex-1 text-body-medium leading-body-ui font-medium text-default"
                      >
                        Check your answers
                      </p>
                    </div>
                    <ul className="flex flex-col gap-px px-2 pb-1">
                      {questions.map((question, index) => {
                        const entry = reviewEntries[index];
                        const hasAnswer =
                          entry !== undefined &&
                          entry.raw !== null &&
                          (!Array.isArray(entry.raw) || entry.raw.length > 0);
                        return (
                          <li key={question.name}>
                            <button
                              type="button"
                              data-review-row=""
                              onClick={() => goToStep(index)}
                              className="group/review flex w-full items-start gap-3 rounded-medium px-2.5 py-1.5 text-left hover:bg-muted focus:bg-muted focus:outline-none focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-focus-default"
                            >
                              <span data-step-text="" className="flex min-w-0 flex-1 flex-col">
                                <span className="whitespace-pre-wrap break-words text-body-medium leading-body-ui text-muted">
                                  {question.text}
                                </span>
                                <span
                                  className={`text-body-medium leading-body-ui ${
                                    hasAnswer ? 'text-default' : 'text-muted'
                                  }`}
                                >
                                  {hasAnswer ? formatEntryValue(entry.value) : 'Skipped'}
                                </span>
                              </span>
                              <span className="sr-only">Change</span>
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                ) : currentQuestion ? (
                  <div
                    role="group"
                    aria-labelledby={`${idBase}-question`}
                    aria-describedby={currentQuestion.hint ? hintId : undefined}
                  >
                    <span id={`${idBase}-question`} className="sr-only">
                      {multiMode ? `Question ${currentIndex + 1} of ${questions.length}:` : 'Question:'}
                    </span>
                    <div className="min-w-0 pb-1 pr-4 pl-4" data-testid="user-input-question">
                      <div className="flex items-start gap-3">
                        <div
                          id={`${idBase}-text`}
                          data-step-text=""
                          data-selectable="true"
                          className="min-w-0 flex-1 text-body-medium leading-body-ui font-medium text-default select-text"
                        >
                          {currentQuestion.text}
                        </div>
                      </div>
                      {currentQuestion.hint ? (
                        <p
                          id={hintId}
                          data-step-text=""
                          data-selectable="true"
                          data-testid="user-input-hint"
                          className="m-0 mt-0.5 whitespace-pre-wrap break-words text-body-medium leading-body-ui text-muted"
                        >
                          {currentQuestion.hint}
                        </p>
                      ) : null}
                    </div>
                    {multiMode && currentQuestion.kind === 'multi' ? (
                      <span className="sr-only">Pick any</span>
                    ) : null}
                    <div data-testid="user-input-choices" className="flex flex-col px-2 py-2">
                      {currentQuestion.options.map((option, index) => {
                        const picked = currentSelected.includes(option.value);
                        const label = splitRecommendedLabel(option.label);
                        return (
                          <button
                            key={option.id}
                            type="button"
                            data-decision-item=""
                            data-dispatch-choice={label.text}
                            data-selected={picked || undefined}
                            aria-pressed={currentQuestion.kind === 'multi' ? picked : undefined}
                            aria-disabled={currentSkipped || undefined}
                            onClick={() => pickOption(currentQuestion, option)}
                            className={CHOICE_BUTTON_CLASS}
                          >
                            <span
                              aria-hidden="true"
                              data-pending-decision-letter=""
                              className="block w-5 shrink-0 text-right text-body-medium leading-body-medium tabular-nums text-muted"
                            >
                              {index + 1}.
                            </span>
                            <span
                              data-step-text=""
                              className={`min-w-0 flex-1 whitespace-pre-wrap break-words ${picked ? 'font-medium' : ''}`}
                            >
                              {label.text}
                              {label.recommended ? (
                                <>
                                  {' '}
                                  <span className="whitespace-nowrap font-normal text-muted">(Recommended)</span>
                                </>
                              ) : null}
                            </span>
                          </button>
                        );
                      })}
                      {showFreeformRow ? (
                        <div
                          data-selected={currentCustom.trim().length > 0 || undefined}
                          data-testid="user-input-freeform-row"
                          className={FREEFORM_ROW_CLASS}
                        >
                          <span
                            aria-hidden="true"
                            data-pending-decision-letter=""
                            className="block w-5 shrink-0 text-right text-body-medium leading-body-medium tabular-nums text-muted"
                          >
                            {freeformPosition}.
                          </span>
                          <div className="flex min-w-0 flex-1 flex-col">
                            <textarea
                              rows={1}
                              data-typed-question={optionsCount === 0 || undefined}
                              data-question-input={currentQuestion.name}
                              aria-label={`${freeformPosition}. Type your answer`}
                              aria-describedby={error ? errorId : currentQuestion.hint ? hintId : undefined}
                              aria-invalid={error ? true : undefined}
                              aria-disabled={currentSkipped || undefined}
                              readOnly={currentSkipped}
                              spellCheck={false}
                              placeholder={freeformPlaceholder}
                              value={currentCustom}
                              onChange={(event) => changeCustomText(currentQuestion, event.target.value)}
                              className={TEXTAREA_CLASS}
                            />
                          </div>
                        </div>
                      ) : null}
                    </div>
                    {error ? (
                      <p id={errorId} role="alert" className={ERROR_CLASS} data-testid="question-input-error">
                        {error}
                      </p>
                    ) : null}
                  </div>
                ) : (
                  <p className="px-2 py-1.5 text-body-medium leading-body-ui text-muted">
                    No answer options were provided. You can skip this question.
                  </p>
                )}

                <div className="flex items-center justify-end gap-2 px-4 pb-2">
                  {multiMode ? (
                    <div className="mr-auto flex items-center gap-2" data-step-nav="">
                      <button
                        type="button"
                        aria-label="Previous question"
                        title="Previous"
                        disabled={step === 0}
                        onClick={() => goToStep(step - 1)}
                        className="inline-flex size-7 items-center justify-center rounded-medium text-muted hover:bg-muted hover:text-default disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-focus-default"
                      >
                        <ChevronLeftIcon size={14} />
                      </button>
                      <span className="min-w-[3.25rem] text-center text-body-medium leading-body-ui tabular-nums text-muted">
                        {reviewing || step >= questions.length
                          ? 'Review'
                          : `${Math.min(step + 1, questions.length)} of ${questions.length}`}
                      </span>
                      <button
                        type="button"
                        aria-label="Next question"
                        title="Next"
                        disabled={reviewing || step >= questions.length}
                        onClick={() => goToStep(step + 1)}
                        className="inline-flex size-7 items-center justify-center rounded-medium text-muted hover:bg-muted hover:text-default disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-focus-default"
                      >
                        <ChevronRightIcon size={14} />
                      </button>
                    </div>
                  ) : null}
                  {!reviewing && currentQuestion ? (
                    <Button
                      size="small"
                      variant="default"
                      data-user-input-skip=""
                      data-testid="cancel-user-input"
                      onClick={handleSkip}
                    >
                      Skip
                    </Button>
                  ) : null}
                  <Button
                    size="small"
                    variant="primary"
                    data-testid="continue-user-input"
                    data-review-send={reviewing || undefined}
                    onClick={handlePrimary}
                  >
                    {primaryLabel}
                  </Button>
                </div>
              </div>
            ) : phase === 'waiting' ? null : (
              <div className="flex min-w-0 flex-col gap-2 pl-5" data-testid="question-summary">
                {phase === 'failed' ? (
                  <div className="break-words text-body-ui leading-body-ui text-danger">
                    {previewText || QUESTION_UNAVAILABLE}
                  </div>
                ) : (
                  <StaticQuestionSummary
                    questions={questions}
                    message={messageText}
                    entries={entriesForDisplay}
                    unanswered={unansweredForDisplay}
                  />
                )}
                {phase === 'answered' || phase === 'skipped' ? (
                  <QuestionAnswerRow label={answerLabelForRow} preview={previewForRow} tone="answer" />
                ) : phase === 'cancelled' ? (
                  <QuestionAnswerRow label="Cancelled" preview={previewForRow} tone="answer" />
                ) : null}
              </div>
            )}
          </div>
        ) : null}
      </div>
    </div>
  );
}

export default QuestionToolCard;
