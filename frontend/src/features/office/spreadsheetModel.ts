import type { WorkbookSheet } from './types';

export interface CellCoord {
  row: number;
  col: number;
}

type FormulaValue = number | string | boolean;
type EvalResult = FormulaValue | FormulaError;

class FormulaError {
  constructor(readonly code: string) {}
}

const ERROR_REF = new FormulaError('#REF!');
const ERROR_NAME = new FormulaError('#NAME?');
const ERROR_VALUE = new FormulaError('#VALUE!');
const ERROR_DIV0 = new FormulaError('#DIV/0!');
const ERROR_CIRC = new FormulaError('#CYCLE!');
const ERROR_PARSE = new FormulaError('#ERROR!');

export function columnLabel(index: number): string {
  let label = '';
  let value = index;
  while (value >= 0) {
    label = String.fromCharCode(65 + (value % 26)) + label;
    value = Math.floor(value / 26) - 1;
  }
  return label;
}

export function cellKey(row: number, col: number): string {
  return `${row}:${col}`;
}

export function parseA1(reference: string): CellCoord | null {
  const match = /^\$?([A-Za-z]{1,3})\$?(\d+)$/.exec(reference.trim());
  if (!match) return null;
  let col = 0;
  for (const ch of match[1].toUpperCase()) col = col * 26 + (ch.charCodeAt(0) - 64);
  const row = Number.parseInt(match[2], 10) - 1;
  if (row < 0) return null;
  return { row, col: col - 1 };
}

function toDisplayNumber(value: number): string {
  if (!Number.isFinite(value)) return '#NUM!';
  const rounded = Math.round(value * 1e10) / 1e10;
  return String(rounded);
}

function toNumber(value: FormulaValue): number | FormulaError {
  if (typeof value === 'number') return value;
  if (typeof value === 'boolean') return value ? 1 : 0;
  const trimmed = value.trim();
  if (trimmed === '') return 0;
  const parsed = Number(trimmed);
  return Number.isFinite(parsed) ? parsed : ERROR_VALUE;
}

function flatten(value: EvalResult): FormulaValue[] {
  if (value instanceof FormulaError) return [value.code];
  return [value];
}

type Token =
  | { type: 'number'; value: number }
  | { type: 'string'; value: string }
  | { type: 'ident'; value: string }
  | { type: 'op'; value: string };

const TOKEN_PATTERN = /\s*(?:(\d+(?:\.\d+)?)|("(?:[^"]|"")*")|([A-Za-z_][A-Za-z0-9_]*)|([+\-*/^(),:]))/y;

function tokenize(source: string): Token[] | null {
  const tokens: Token[] = [];
  let position = 0;
  while (position < source.length) {
    if (/\s/.test(source[position])) {
      position += 1;
      continue;
    }
    TOKEN_PATTERN.lastIndex = position;
    const match = TOKEN_PATTERN.exec(source);
    if (!match) return null;
    position = TOKEN_PATTERN.lastIndex;
    if (match[1] !== undefined) tokens.push({ type: 'number', value: Number(match[1]) });
    else if (match[2] !== undefined) tokens.push({ type: 'string', value: match[2].slice(1, -1).replace(/""/g, '"') });
    else if (match[3] !== undefined) tokens.push({ type: 'ident', value: match[3].toUpperCase() });
    else tokens.push({ type: 'op', value: match[4] });
  }
  return tokens;
}

export class WorkbookEvaluator {
  private readonly cache = new Map<string, string>();
  private readonly sheet: WorkbookSheet;

  constructor(sheet: WorkbookSheet) {
    this.sheet = sheet;
  }

  display(row: number, col: number): string {
    const key = cellKey(row, col);
    const cached = this.cache.get(key);
    if (cached !== undefined) return cached;
    const raw = this.sheet.cells[key];
    const result = this.evaluateCell(row, col, new Set());
    const text = result instanceof FormulaError ? result.code : this.format(result);
    this.cache.set(key, text);
    return text;
  }

  raw(row: number, col: number): string {
    return this.sheet.cells[cellKey(row, col)] ?? '';
  }

  private format(value: EvalResult): string {
    if (value instanceof FormulaError) return value.code;
    if (typeof value === 'number') return toDisplayNumber(value);
    if (typeof value === 'boolean') return value ? 'TRUE' : 'FALSE';
    return value;
  }

  private evaluateCell(row: number, col: number, visiting: Set<string>): FormulaValue | FormulaError {
    const key = cellKey(row, col);
    if (visiting.has(key)) return ERROR_CIRC;
    const raw = this.sheet.cells[key];
    if (raw === undefined || raw.trim() === '') return '';
    if (!raw.startsWith('=')) {
      const parsed = Number(raw);
      return raw.trim() !== '' && Number.isFinite(parsed) ? parsed : raw;
    }
    visiting.add(key);
    try {
      const tokens = tokenize(raw.slice(1));
      if (!tokens || tokens.length === 0) return ERROR_PARSE;
      const parser = new FormulaParser(tokens, (r, c) => this.evaluateCell(r, c, visiting));
      const result = parser.parseExpression();
      return result;
    } finally {
      visiting.delete(key);
    }
  }
}

class FormulaParser {
  private index = 0;

  constructor(
    private readonly tokens: Token[],
    private readonly readCell: (row: number, col: number) => FormulaValue | FormulaError,
  ) {}

  parseExpression(): EvalResult {
    let left = this.parseTerm();
    while (this.isOp('+') || this.isOp('-')) {
      const op = this.consumeOp();
      const right = this.parseTerm();
      const a = this.numeric(left);
      const b = this.numeric(right);
      if (a instanceof FormulaError) return a;
      if (b instanceof FormulaError) return b;
      left = op === '+' ? a + b : a - b;
    }
    return left;
  }

  private parseTerm(): EvalResult {
    let left = this.parsePower();
    while (this.isOp('*') || this.isOp('/')) {
      const op = this.consumeOp();
      const right = this.parsePower();
      const a = this.numeric(left);
      const b = this.numeric(right);
      if (a instanceof FormulaError) return a;
      if (b instanceof FormulaError) return b;
      if (op === '*') left = a * b;
      else left = b === 0 ? ERROR_DIV0 : a / b;
    }
    return left;
  }

  private parsePower(): EvalResult {
    const base = this.parseUnary();
    if (!this.isOp('^')) return base;
    this.consumeOp();
    const exponent = this.parsePower();
    const a = this.numeric(base);
    const b = this.numeric(exponent);
    if (a instanceof FormulaError) return a;
    if (b instanceof FormulaError) return b;
    return Math.pow(a, b);
  }

  private parseUnary(): EvalResult {
    if (this.isOp('-')) {
      this.consumeOp();
      const value = this.numeric(this.parseUnary());
      return value instanceof FormulaError ? value : -value;
    }
    if (this.isOp('+')) {
      this.consumeOp();
      return this.parseUnary();
    }
    return this.parsePrimary();
  }

  private parsePrimary(): EvalResult {
    const token = this.tokens[this.index];
    if (!token) return ERROR_PARSE;
    if (token.type === 'number') {
      this.index += 1;
      return token.value;
    }
    if (token.type === 'string') {
      this.index += 1;
      return token.value;
    }
    if (token.type === 'op' && token.value === '(') {
      this.index += 1;
      const inner = this.parseExpression();
      if (!this.isOp(')')) return ERROR_PARSE;
      this.index += 1;
      return inner;
    }
    if (token.type === 'ident') {
      const next = this.tokens[this.index + 1];
      if (next && next.type === 'op' && next.value === '(') {
        this.index += 2;
        return this.parseFunction(token.value);
      }
      const ref = parseA1(token.value);
      this.index += 1;
      if (!ref) return ERROR_NAME;
      return this.readCell(ref.row, ref.col);
    }
    return ERROR_PARSE;
  }

  private parseFunction(name: string): EvalResult {
    const args: FormulaValue[][] = [];
    if (!this.isOp(')')) {
      for (;;) {
        const arg = this.parseArgument();
        args.push(arg);
        if (!this.isOp(',')) break;
        this.index += 1;
      }
    }
    if (!this.isOp(')')) return ERROR_PARSE;
    this.index += 1;
    const flat = args.flat();
    const numbers = flat.filter((value): value is number => typeof value === 'number');
    switch (name) {
      case 'SUM':
        return numbers.reduce((sum, value) => sum + value, 0);
      case 'AVERAGE':
        return numbers.length === 0 ? ERROR_DIV0 : numbers.reduce((sum, value) => sum + value, 0) / numbers.length;
      case 'MIN':
        return numbers.length === 0 ? 0 : Math.min(...numbers);
      case 'MAX':
        return numbers.length === 0 ? 0 : Math.max(...numbers);
      case 'COUNT':
        return numbers.length;
      case 'COUNTA':
        return flat.filter((value) => value !== '').length;
      case 'ABS': {
        const value = args[0]?.[0];
        const num = value === undefined ? ERROR_VALUE : toNumber(value);
        return num instanceof FormulaError ? num : Math.abs(num);
      }
      case 'ROUND': {
        const value = args[0]?.[0];
        const digits = args[1]?.[0] ?? 0;
        const num = value === undefined ? ERROR_VALUE : toNumber(value);
        const places = toNumber(digits);
        if (num instanceof FormulaError) return num;
        if (places instanceof FormulaError) return places;
        const factor = Math.pow(10, Math.trunc(places));
        return Math.round(num * factor) / factor;
      }
      default:
        return ERROR_NAME;
    }
  }

  private parseArgument(): FormulaValue[] {
    const startToken = this.tokens[this.index];
    if (startToken && startToken.type === 'ident' && parseA1(startToken.value)) {
      const next = this.tokens[this.index + 1];
      if (next && next.type === 'op' && next.value === ':') {
        const endToken = this.tokens[this.index + 2];
        const startRef = parseA1(startToken.value)!;
        const endRef = endToken && endToken.type === 'ident' ? parseA1(endToken.value) : null;
        if (!endRef) return [ERROR_REF.code];
        this.index += 3;
        const values: FormulaValue[] = [];
        for (let r = Math.min(startRef.row, endRef.row); r <= Math.max(startRef.row, endRef.row); r += 1) {
          for (let c = Math.min(startRef.col, endRef.col); c <= Math.max(startRef.col, endRef.col); c += 1) {
            const value = this.readCell(r, c);
            values.push(value instanceof FormulaError ? value.code : value);
          }
        }
        return values;
      }
    }
    const value = this.parseExpression();
    return flatten(value);
  }

  private numeric(value: EvalResult): number | FormulaError {
    if (value instanceof FormulaError) return value;
    return toNumber(value);
  }

  private isOp(op: string): boolean {
    const token = this.tokens[this.index];
    return !!token && token.type === 'op' && token.value === op;
  }

  private consumeOp(): string {
    const token = this.tokens[this.index];
    this.index += 1;
    return token && token.type === 'op' ? token.value : '';
  }
}

export function isFormulaInput(raw: string): boolean {
  return raw.startsWith('=');
}
