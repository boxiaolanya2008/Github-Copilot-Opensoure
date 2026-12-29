import {
  decodeCellAddress,
  encodeCellAddress,
  enumerateRange,
  isCellInBounds,
} from './spreadsheetRefs';
import type { SpreadsheetCellAddress, SpreadsheetSheet } from './types';

export type FormulaScalar = number | string | boolean | null;

export interface FormulaEvaluation {
  display: string;
  numeric: number | null;
  error: string | null;
}

interface ResolvedCellValue {
  value: FormulaScalar;
}

interface FormulaRangeValue {
  kind: 'range';
  entries: ResolvedCellValue[];
}

type FormulaValue = FormulaScalar | FormulaRangeValue;

class FormulaError extends Error {
  readonly code: string;

  constructor(code: string) {
    super(code);
    this.code = code;
  }
}

type TokenKind =
  | 'number'
  | 'string'
  | 'identifier'
  | 'operator'
  | 'lparen'
  | 'rparen'
  | 'comma'
  | 'colon'
  | 'end';

interface Token {
  kind: TokenKind;
  value: string;
}

const NUMERIC_PATTERN = /^[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?$/i;
const CELL_REFERENCE_PATTERN = /^\$?([A-Za-z]{1,3})\$?([1-9]\d*)$/;

function isRangeValue(value: FormulaValue): value is FormulaRangeValue {
  return typeof value === 'object' && value !== null && 'kind' in value && value.kind === 'range';
}

function tokenize(source: string): Token[] {
  const tokens: Token[] = [];
  let position = 0;

  while (position < source.length) {
    const character = source[position];

    if (/\s/.test(character)) {
      position += 1;
      continue;
    }

    if (character === '"') {
      let text = '';
      position += 1;
      while (position < source.length) {
        const current = source[position];
        if (current === '"') {
          if (source[position + 1] === '"') {
            text += '"';
            position += 2;
            continue;
          }
          position += 1;
          break;
        }
        text += current;
        position += 1;
      }
      tokens.push({ kind: 'string', value: text });
      continue;
    }

    if (/\d/.test(character) || (character === '.' && /\d/.test(source[position + 1] ?? ''))) {
      const match = /^\d+\.?\d*|^\.\d+/.exec(source.slice(position));
      const literal = match ? match[0] : character;
      tokens.push({ kind: 'number', value: literal });
      position += literal.length;
      continue;
    }

    if (/[A-Za-z_$]/.test(character)) {
      const match = /^[A-Za-z_$][A-Za-z0-9_$.]*/.exec(source.slice(position));
      const identifier = match ? match[0] : character;
      tokens.push({ kind: 'identifier', value: identifier });
      position += identifier.length;
      continue;
    }

    const doubleOperator = source.slice(position, position + 2);
    if (doubleOperator === '<=' || doubleOperator === '>=' || doubleOperator === '<>') {
      tokens.push({ kind: 'operator', value: doubleOperator });
      position += 2;
      continue;
    }

    if ('+-*/^&=<>%'.includes(character)) {
      tokens.push({ kind: 'operator', value: character });
      position += 1;
      continue;
    }

    if (character === '(') {
      tokens.push({ kind: 'lparen', value: character });
      position += 1;
      continue;
    }

    if (character === ')') {
      tokens.push({ kind: 'rparen', value: character });
      position += 1;
      continue;
    }

    if (character === ',') {
      tokens.push({ kind: 'comma', value: character });
      position += 1;
      continue;
    }

    if (character === ':') {
      tokens.push({ kind: 'colon', value: character });
      position += 1;
      continue;
    }

    throw new FormulaError('#ERROR!');
  }

  tokens.push({ kind: 'end', value: '' });
  return tokens;
}

function parseLiteral(raw: string): FormulaScalar {
  const trimmed = raw.trim();
  if (trimmed === '') {
    return null;
  }
  if (NUMERIC_PATTERN.test(trimmed)) {
    return Number(trimmed);
  }
  const upper = trimmed.toUpperCase();
  if (upper === 'TRUE') {
    return true;
  }
  if (upper === 'FALSE') {
    return false;
  }
  return raw;
}

function toNumber(value: FormulaValue): number {
  if (isRangeValue(value)) {
    throw new FormulaError('#VALUE!');
  }
  if (typeof value === 'number') {
    return value;
  }
  if (typeof value === 'boolean') {
    return value ? 1 : 0;
  }
  if (value === null) {
    return 0;
  }
  const trimmed = value.trim();
  if (trimmed === '') {
    return 0;
  }
  if (NUMERIC_PATTERN.test(trimmed)) {
    return Number(trimmed);
  }
  throw new FormulaError('#VALUE!');
}

function formatNumber(value: number): string {
  if (!Number.isFinite(value)) {
    return '#NUM!';
  }
  if (Number.isInteger(value)) {
    return String(value);
  }
  return String(Number(value.toPrecision(12)));
}

function formatScalar(value: FormulaScalar): string {
  if (value === null) {
    return '';
  }
  if (typeof value === 'number') {
    return formatNumber(value);
  }
  if (typeof value === 'boolean') {
    return value ? 'TRUE' : 'FALSE';
  }
  return value;
}

function toText(value: FormulaValue): string {
  if (isRangeValue(value)) {
    throw new FormulaError('#VALUE!');
  }
  return formatScalar(value);
}

function applyComparison<T extends number | string>(left: T, operator: string, right: T): boolean {
  switch (operator) {
    case '=':
      return left === right;
    case '<>':
      return left !== right;
    case '<':
      return left < right;
    case '>':
      return left > right;
    case '<=':
      return left <= right;
    case '>=':
      return left >= right;
    default:
      throw new FormulaError('#ERROR!');
  }
}

function compareValues(left: FormulaScalar, operator: string, right: FormulaScalar): boolean {
  if (typeof left === 'number' && typeof right === 'number') {
    return applyComparison(left, operator, right);
  }
  return applyComparison(formatScalar(left).toLowerCase(), operator, formatScalar(right).toLowerCase());
}

function collectNumbers(args: FormulaValue[]): number[] {
  const numbers: number[] = [];
  for (const arg of args) {
    if (isRangeValue(arg)) {
      for (const entry of arg.entries) {
        const value = entry.value;
        if (typeof value === 'number') {
          numbers.push(value);
        } else if (typeof value === 'string' && NUMERIC_PATTERN.test(value.trim())) {
          numbers.push(Number(value.trim()));
        }
      }
      continue;
    }
    if (typeof arg === 'number') {
      numbers.push(arg);
    } else if (typeof arg === 'boolean') {
      numbers.push(arg ? 1 : 0);
    } else if (typeof arg === 'string' && NUMERIC_PATTERN.test(arg.trim())) {
      numbers.push(Number(arg.trim()));
    }
  }
  return numbers;
}

function flattenCells(args: FormulaValue[]): ResolvedCellValue[] {
  const cells: ResolvedCellValue[] = [];
  for (const arg of args) {
    if (isRangeValue(arg)) {
      cells.push(...arg.entries);
    } else {
      cells.push({ value: arg });
    }
  }
  return cells;
}

function evaluateFunction(name: string, args: FormulaValue[]): FormulaValue {
  switch (name) {
    case 'SUM':
      return collectNumbers(args).reduce((total, value) => total + value, 0);
    case 'AVERAGE': {
      const numbers = collectNumbers(args);
      if (numbers.length === 0) {
        throw new FormulaError('#DIV/0!');
      }
      return numbers.reduce((total, value) => total + value, 0) / numbers.length;
    }
    case 'MIN': {
      const numbers = collectNumbers(args);
      return numbers.length === 0 ? 0 : Math.min(...numbers);
    }
    case 'MAX': {
      const numbers = collectNumbers(args);
      return numbers.length === 0 ? 0 : Math.max(...numbers);
    }
    case 'COUNT':
      return collectNumbers(args).length;
    case 'COUNTA':
      return flattenCells(args).filter((entry) => entry.value !== null && entry.value !== '').length;
    case 'PRODUCT':
      return collectNumbers(args).reduce((total, value) => total * value, 1);
    case 'ABS':
      return Math.abs(toNumber(args[0] ?? null));
    case 'ROUND': {
      const value = toNumber(args[0] ?? null);
      const digits = Math.trunc(toNumber(args[1] ?? 0));
      const factor = Math.pow(10, digits);
      return Math.round(value * factor) / factor;
    }
    case 'IF': {
      const condition = args[0] ?? false;
      if (isRangeValue(condition)) {
        throw new FormulaError('#VALUE!');
      }
      const truthy = typeof condition === 'boolean' ? condition : Boolean(toNumber(condition));
      return truthy ? (args[1] ?? true) : (args[2] ?? false);
    }
    case 'CONCAT':
      return flattenCells(args)
        .map((entry) => (entry.value === null ? '' : formatScalar(entry.value)))
        .join('');
    default:
      throw new FormulaError('#NAME?');
  }
}

class FormulaParser {
  private index = 0;

  constructor(
    private readonly tokens: Token[],
    private readonly evaluator: SheetEvaluator,
  ) {}

  parse(): FormulaValue {
    const value = this.parseComparison();
    if (this.peek().kind !== 'end') {
      throw new FormulaError('#ERROR!');
    }
    return value;
  }

  private peek(offset = 0): Token {
    return this.tokens[Math.min(this.index + offset, this.tokens.length - 1)];
  }

  private advance(): Token {
    const token = this.peek();
    if (this.index < this.tokens.length - 1) {
      this.index += 1;
    }
    return token;
  }

  private matchOperator(...operators: string[]): string | null {
    const token = this.peek();
    if (token.kind === 'operator' && operators.includes(token.value)) {
      this.index += 1;
      return token.value;
    }
    return null;
  }

  private parseComparison(): FormulaValue {
    let left = this.parseConcat();
    for (;;) {
      const operator = this.matchOperator('=', '<>', '<', '>', '<=', '>=');
      if (!operator) {
        return left;
      }
      const right = this.parseConcat();
      if (isRangeValue(left) || isRangeValue(right)) {
        throw new FormulaError('#VALUE!');
      }
      left = compareValues(left, operator, right);
    }
  }

  private parseConcat(): FormulaValue {
    let left = this.parseAdditive();
    for (;;) {
      const operator = this.matchOperator('&');
      if (!operator) {
        return left;
      }
      const right = this.parseAdditive();
      left = toText(left) + toText(right);
    }
  }

  private parseAdditive(): FormulaValue {
    let left = this.parseMultiplicative();
    for (;;) {
      const operator = this.matchOperator('+', '-');
      if (!operator) {
        return left;
      }
      const right = this.parseMultiplicative();
      const leftNumber = toNumber(left);
      const rightNumber = toNumber(right);
      left = operator === '+' ? leftNumber + rightNumber : leftNumber - rightNumber;
    }
  }

  private parseMultiplicative(): FormulaValue {
    let left = this.parsePower();
    for (;;) {
      const operator = this.matchOperator('*', '/');
      if (!operator) {
        return left;
      }
      const right = this.parsePower();
      const leftNumber = toNumber(left);
      const rightNumber = toNumber(right);
      if (operator === '*') {
        left = leftNumber * rightNumber;
      } else {
        if (rightNumber === 0) {
          throw new FormulaError('#DIV/0!');
        }
        left = leftNumber / rightNumber;
      }
    }
  }

  private parsePower(): FormulaValue {
    const base = this.parseUnary();
    const operator = this.matchOperator('^');
    if (!operator) {
      return base;
    }
    return Math.pow(toNumber(base), toNumber(this.parsePower()));
  }

  private parseUnary(): FormulaValue {
    const operator = this.matchOperator('+', '-');
    if (!operator) {
      return this.parsePostfix();
    }
    const numberValue = toNumber(this.parseUnary());
    return operator === '-' ? -numberValue : numberValue;
  }

  private parsePostfix(): FormulaValue {
    let value = this.parsePrimary();
    while (this.matchOperator('%')) {
      value = toNumber(value) / 100;
    }
    return value;
  }

  private parsePrimary(): FormulaValue {
    const token = this.peek();

    if (token.kind === 'number') {
      this.advance();
      return Number(token.value);
    }

    if (token.kind === 'string') {
      this.advance();
      return token.value;
    }

    if (token.kind === 'lparen') {
      this.advance();
      const value = this.parseComparison();
      if (this.peek().kind !== 'rparen') {
        throw new FormulaError('#ERROR!');
      }
      this.advance();
      return value;
    }

    if (token.kind === 'identifier') {
      this.advance();
      if (this.peek().kind === 'lparen') {
        return this.parseFunctionCall(token.value.toUpperCase());
      }
      if (this.peek().kind === 'colon') {
        this.advance();
        const endToken = this.peek();
        if (endToken.kind !== 'identifier') {
          throw new FormulaError('#REF!');
        }
        this.advance();
        return this.evaluator.resolveRange(token.value, endToken.value);
      }
      return this.evaluator.resolveIdentifier(token.value);
    }

    throw new FormulaError('#ERROR!');
  }

  private parseFunctionCall(name: string): FormulaValue {
    this.advance();
    const args: FormulaValue[] = [];
    if (this.peek().kind !== 'rparen') {
      for (;;) {
        args.push(this.parseComparison());
        if (this.peek().kind === 'comma') {
          this.advance();
          continue;
        }
        break;
      }
    }
    if (this.peek().kind !== 'rparen') {
      throw new FormulaError('#ERROR!');
    }
    this.advance();
    return evaluateFunction(name, args);
  }
}

function evaluationFromValue(value: FormulaValue): FormulaEvaluation {
  const scalar = isRangeValue(value) ? (value.entries[0]?.value ?? null) : value;
  return {
    display: formatScalar(scalar),
    numeric: typeof scalar === 'number' ? scalar : null,
    error: null,
  };
}

function evaluationFromError(error: unknown): FormulaEvaluation {
  const code = error instanceof FormulaError ? error.code : '#ERROR!';
  return { display: code, numeric: null, error: code };
}

export class SheetEvaluator {
  private readonly cache = new Map<string, FormulaScalar>();
  private readonly visiting = new Set<string>();

  constructor(private readonly sheet: SpreadsheetSheet) {}

  evaluate(address: SpreadsheetCellAddress): FormulaEvaluation {
    try {
      return evaluationFromValue(this.resolveCell(address));
    } catch (error) {
      return evaluationFromError(error);
    }
  }

  evaluateFormulaText(formula: string): FormulaEvaluation {
    const source = formula.startsWith('=') ? formula.slice(1) : formula;
    try {
      return evaluationFromValue(new FormulaParser(tokenize(source), this).parse());
    } catch (error) {
      return evaluationFromError(error);
    }
  }

  resolveIdentifier(identifier: string): FormulaValue {
    const upper = identifier.toUpperCase();
    if (upper === 'TRUE') {
      return true;
    }
    if (upper === 'FALSE') {
      return false;
    }
    if (CELL_REFERENCE_PATTERN.test(identifier)) {
      const address = decodeCellAddress(identifier.replace(/\$/g, ''));
      if (address && isCellInBounds(address, this.sheet.rowCount, this.sheet.columnCount)) {
        return this.resolveCell(address);
      }
      throw new FormulaError('#REF!');
    }
    throw new FormulaError('#NAME?');
  }

  resolveRange(startReference: string, endReference: string): FormulaRangeValue {
    const start = decodeCellAddress(startReference.replace(/\$/g, ''));
    const end = decodeCellAddress(endReference.replace(/\$/g, ''));
    if (!start || !end) {
      throw new FormulaError('#REF!');
    }
    const entries = enumerateRange(start, end, this.sheet.rowCount, this.sheet.columnCount).map(
      (address) => ({ value: this.resolveCell(address) }),
    );
    return { kind: 'range', entries };
  }

  private resolveCell(address: SpreadsheetCellAddress): FormulaScalar {
    if (!isCellInBounds(address, this.sheet.rowCount, this.sheet.columnCount)) {
      return null;
    }
    const key = encodeCellAddress(address);
    if (this.cache.has(key)) {
      return this.cache.get(key) ?? null;
    }
    if (this.visiting.has(key)) {
      throw new FormulaError('#CYCLE!');
    }
    const raw = this.sheet.cells[key] ?? '';
    if (!raw.startsWith('=')) {
      const literal = parseLiteral(raw);
      this.cache.set(key, literal);
      return literal;
    }
    this.visiting.add(key);
    try {
      const parsed = new FormulaParser(tokenize(raw.slice(1)), this).parse();
      const scalar = isRangeValue(parsed) ? (parsed.entries[0]?.value ?? null) : parsed;
      this.cache.set(key, scalar);
      return scalar;
    } finally {
      this.visiting.delete(key);
    }
  }
}

export function evaluateCell(sheet: SpreadsheetSheet, address: SpreadsheetCellAddress): FormulaEvaluation {
  return new SheetEvaluator(sheet).evaluate(address);
}

export function evaluateFormula(formula: string, sheet: SpreadsheetSheet): FormulaEvaluation {
  return new SheetEvaluator(sheet).evaluateFormulaText(formula);
}

export interface SelectionSummary {
  count: number;
  sum: number;
  average: number;
}

export function summarizeSelection(
  sheet: SpreadsheetSheet,
  addresses: SpreadsheetCellAddress[],
): SelectionSummary {
  const evaluator = new SheetEvaluator(sheet);
  let count = 0;
  let sum = 0;
  for (const address of addresses) {
    const evaluation = evaluator.evaluate(address);
    if (typeof evaluation.numeric === 'number' && Number.isFinite(evaluation.numeric)) {
      count += 1;
      sum += evaluation.numeric;
    }
  }
  return {
    count,
    sum,
    average: count > 0 ? sum / count : 0,
  };
}
