import { getFileLanguageDefinition, type FileLanguageId } from '@shared/domain/files';

export type SyntaxTokenType =
  | 'plain'
  | 'comment'
  | 'string'
  | 'number'
  | 'keyword'
  | 'type'
  | 'tag'
  | 'property'
  | 'function'
  | 'operator'
  | 'punctuation';

export interface SyntaxToken {
  type: SyntaxTokenType;
  value: string;
}

type SyntaxFamily = 'clike' | 'python' | 'shell' | 'yaml' | 'sql' | 'markup' | 'css' | 'json' | 'plain';

const CLikeKeywords = new Set([
  'abstract', 'as', 'async', 'await', 'break', 'case', 'catch', 'class', 'const', 'constructor', 'continue',
  'debugger', 'default', 'delete', 'do', 'else', 'enum', 'export', 'extends', 'false', 'finally', 'for', 'from',
  'function', 'get', 'if', 'implements', 'import', 'in', 'instanceof', 'interface', 'is', 'keyof', 'let', 'namespace',
  'new', 'null', 'of', 'override', 'package', 'private', 'protected', 'public', 'readonly', 'return', 'satisfies',
  'set', 'static', 'super', 'switch', 'this', 'throw', 'true', 'try', 'type', 'typeof', 'undefined', 'var', 'void',
  'while', 'with', 'yield', 'fn', 'pub', 'use', 'mod', 'match', 'loop', 'mut', 'impl', 'trait', 'struct', 'where',
  'func', 'defer', 'chan', 'go', 'select', 'range', 'val', 'when', 'object', 'sealed', 'suspend', 'int', 'long',
  'short', 'byte', 'char', 'float', 'double', 'boolean', 'string', 'auto', 'signed', 'unsigned', 'typedef', 'sizeof',
  'extern', 'inline', 'template', 'virtual', 'final', 'assert', 'sizeof', 'using', 'decimal', 'bool', 'ref', 'out',
]);

const TypeKeywords = new Set([
  'Array', 'Boolean', 'Date', 'Error', 'Map', 'Number', 'Object', 'Promise', 'Record', 'RegExp', 'Set', 'String',
  'Symbol', 'WeakMap', 'WeakSet', 'BigInt', 'any', 'boolean', 'never', 'number', 'object', 'string', 'symbol',
  'unknown', 'bigint',
]);

const PythonKeywords = new Set([
  'and', 'as', 'assert', 'async', 'await', 'break', 'class', 'continue', 'def', 'del', 'elif', 'else', 'except',
  'False', 'finally', 'for', 'from', 'global', 'if', 'import', 'in', 'is', 'lambda', 'None', 'nonlocal', 'not', 'or',
  'pass', 'raise', 'return', 'True', 'try', 'while', 'with', 'yield', 'self', 'def', 'module', 'end', 'begin',
]);

const ShellKeywords = new Set([
  'if', 'then', 'else', 'elif', 'fi', 'for', 'in', 'do', 'done', 'while', 'until', 'case', 'esac', 'function',
  'return', 'export', 'local', 'readonly', 'unset', 'source', 'alias', 'echo', 'cd', 'exit', 'set', 'trap', 'FROM',
  'RUN', 'CMD', 'COPY', 'ADD', 'ENV', 'ARG', 'WORKDIR', 'ENTRYPOINT', 'EXPOSE', 'VOLUME', 'USER', 'LABEL', 'SHELL',
]);

const SqlKeywords = new Set([
  'select', 'from', 'where', 'insert', 'into', 'values', 'update', 'set', 'delete', 'create', 'table', 'alter',
  'drop', 'index', 'view', 'join', 'inner', 'left', 'right', 'outer', 'on', 'group', 'by', 'order', 'having',
  'limit', 'offset', 'as', 'and', 'or', 'not', 'null', 'is', 'in', 'like', 'between', 'distinct', 'union', 'all',
  'case', 'when', 'then', 'else', 'end', 'primary', 'key', 'foreign', 'references', 'default', 'count', 'sum', 'avg',
]);

const JsonKeywords = new Set(['true', 'false', 'null']);

const YAML_KEYWORDS = new Set(['true', 'false', 'null', 'yes', 'no', 'on', 'off', '~']);

function resolveFamily(language: FileLanguageId): SyntaxFamily {
  switch (language) {
    case 'typescript':
    case 'tsx':
    case 'javascript':
    case 'jsx':
    case 'rust':
    case 'go':
    case 'java':
    case 'c':
    case 'cpp':
    case 'csharp':
    case 'swift':
    case 'kotlin':
    case 'php':
    case 'graphql':
    case 'diff':
      return 'clike';
    case 'python':
    case 'ruby':
      return 'python';
    case 'shell':
    case 'dockerfile':
      return 'shell';
    case 'yaml':
    case 'toml':
      return 'yaml';
    case 'sql':
      return 'sql';
    case 'html':
    case 'xml':
      return 'markup';
    case 'css':
    case 'scss':
      return 'css';
    case 'json':
      return 'json';
    default:
      return 'plain';
  }
}

const IDENTIFIER_START = /[A-Za-z_$@]/;
const IDENTIFIER_PART = /[A-Za-z0-9_$@-]/;
const DIGIT = /[0-9]/;
const OPERATORS = new Set(['+', '-', '*', '/', '%', '=', '<', '>', '!', '&', '|', '^', '~', '?', ':']);

function isKeyword(token: string, family: SyntaxFamily, language: FileLanguageId): boolean {
  switch (family) {
    case 'clike':
      return CLikeKeywords.has(token);
    case 'python':
      return PythonKeywords.has(token);
    case 'shell':
      return ShellKeywords.has(token) || ShellKeywords.has(token.toUpperCase());
    case 'sql':
      return SqlKeywords.has(token.toLowerCase());
    case 'json':
      return JsonKeywords.has(token);
    case 'yaml':
      return YAML_KEYWORDS.has(token.toLowerCase());
    case 'css':
      return language === 'scss' && token.startsWith('$');
    default:
      return false;
  }
}

function pushToken(tokens: SyntaxToken[], type: SyntaxTokenType, value: string): void {
  if (!value) return;
  const last = tokens[tokens.length - 1];
  if (last && last.type === type) {
    last.value += value;
    return;
  }
  tokens.push({ type, value });
}

interface LineState {
  blockCommentEnd: string | null;
}

const STRING_DELIMITERS = new Set(['"', "'", '`']);

function tokenizeLine(line: string, language: FileLanguageId, family: SyntaxFamily, state: LineState): SyntaxToken[] {
  const tokens: SyntaxToken[] = [];
  const definition = getFileLanguageDefinition(language);
  const lineComment = family === 'plain' ? undefined : definition?.lineComment;
  const block = definition?.blockComment;
  let index = 0;

  while (index < line.length) {
    if (state.blockCommentEnd) {
      const end = line.indexOf(state.blockCommentEnd, index);
      if (end === -1) {
        pushToken(tokens, 'comment', line.slice(index));
        break;
      }
      const closeEnd = end + state.blockCommentEnd.length;
      pushToken(tokens, 'comment', line.slice(index, closeEnd));
      index = closeEnd;
      state.blockCommentEnd = null;
      continue;
    }

    const char = line[index];

    if (block && line.startsWith(block[0], index)) {
      const end = line.indexOf(block[1], index + block[0].length);
      if (end === -1) {
        pushToken(tokens, 'comment', line.slice(index));
        state.blockCommentEnd = block[1];
        break;
      }
      const closeEnd = end + block[1].length;
      pushToken(tokens, 'comment', line.slice(index, closeEnd));
      index = closeEnd;
      continue;
    }

    if (lineComment && line.startsWith(lineComment, index)) {
      if (family === 'clike' && lineComment === '//' && line[index - 1] === ':') {
        pushToken(tokens, 'punctuation', char);
        index += 1;
        continue;
      }
      pushToken(tokens, 'comment', line.slice(index));
      break;
    }

    if (STRING_DELIMITERS.has(char)) {
      let cursor = index + 1;
      while (cursor < line.length) {
        if (line[cursor] === '\\') {
          cursor += 2;
          continue;
        }
        if (line[cursor] === char) {
          cursor += 1;
          break;
        }
        cursor += 1;
      }
      pushToken(tokens, 'string', line.slice(index, cursor));
      index = cursor;
      continue;
    }

    if (family === 'markup' && char === '<' && /[A-Za-z/!?]/.test(line[index + 1] ?? '')) {
      pushToken(tokens, 'punctuation', '<');
      let cursor = index + 1;
      let first = true;
      while (cursor < line.length) {
        const current = line[cursor];
        if (current === '>') {
          pushToken(tokens, 'punctuation', '>');
          cursor += 1;
          break;
        }
        if (current === '=' || /\s/.test(current) || current === '/' || current === '!') {
          pushToken(tokens, 'punctuation', current);
          cursor += 1;
          continue;
        }
        if (STRING_DELIMITERS.has(current)) {
          let stringCursor = cursor + 1;
          while (stringCursor < line.length && line[stringCursor] !== current) {
            stringCursor += line[stringCursor] === '\\' ? 2 : 1;
          }
          pushToken(tokens, 'string', line.slice(cursor, Math.min(line.length, stringCursor + 1)));
          cursor = Math.min(line.length, stringCursor + 1);
          first = false;
          continue;
        }
        let wordEnd = cursor;
        while (wordEnd < line.length && /[A-Za-z0-9_:-]/.test(line[wordEnd])) wordEnd += 1;
        if (wordEnd === cursor) {
          pushToken(tokens, 'punctuation', current);
          cursor += 1;
          continue;
        }
        const word = line.slice(cursor, wordEnd);
        pushToken(tokens, first ? 'tag' : 'property', word);
        first = false;
        cursor = wordEnd;
      }
      index = cursor;
      continue;
    }

    if (DIGIT.test(char) || (char === '.' && DIGIT.test(line[index + 1] ?? ''))) {
      let cursor = index + 1;
      while (cursor < line.length && /[0-9a-fA-FxXoObB._nEe]/.test(line[cursor])) cursor += 1;
      pushToken(tokens, 'number', line.slice(index, cursor));
      index = cursor;
      continue;
    }

    if (IDENTIFIER_START.test(char)) {
      let cursor = index + 1;
      while (cursor < line.length && IDENTIFIER_PART.test(line[cursor])) cursor += 1;
      const word = line.slice(index, cursor);
      const previousNonSpace = line.slice(0, index).trimEnd().slice(-1);
      const nextNonSpaceIndex = cursor + (line.slice(cursor).match(/^\s*/)?.[0].length ?? 0);
      const nextChar = line[nextNonSpaceIndex] ?? '';
      const afterDot = previousNonSpace === '.';
      const beforeColon = nextChar === ':' && (family === 'yaml' || family === 'json' || family === 'css' || previousNonSpace === '{' || previousNonSpace === ',' || previousNonSpace === '');
      let type: SyntaxTokenType = 'plain';
      if (isKeyword(word, family, language)) type = 'keyword';
      else if (family === 'json' && beforeColon) type = 'property';
      else if (family === 'yaml' && beforeColon) type = 'property';
      else if (afterDot) type = 'property';
      else if (nextChar === '(') type = 'function';
      else if (TypeKeywords.has(word) || /^[A-Z][A-Za-z0-9_]*$/.test(word)) type = 'type';
      else if (family === 'css' && previousNonSpace !== '.' && nextChar === ':' && line.slice(cursor).trimStart().startsWith(': ')) type = 'property';
      else if (family === 'css' && line.slice(0, index).trim() === '' && nextChar === '{') type = 'tag';
      pushToken(tokens, type, word);
      index = cursor;
      continue;
    }

    if (OPERATORS.has(char)) {
      pushToken(tokens, 'operator', char);
      index += 1;
      continue;
    }

    if (/[{}()[\];,.]/.test(char)) {
      pushToken(tokens, 'punctuation', char);
      index += 1;
      continue;
    }

    pushToken(tokens, 'plain', char);
    index += 1;
  }

  return tokens;
}

export function tokenizeLines(content: string, language: FileLanguageId): SyntaxToken[][] {
  const family = resolveFamily(language);
  const definition = getFileLanguageDefinition(language);
  if (family === 'plain' || !definition) {
    return content.split('\n').map((line) => (line.length > 0 ? [{ type: 'plain' as const, value: line.replace(/\r$/, '') }] : []));
  }
  const state: LineState = { blockCommentEnd: null };
  return content.split('\n').map((rawLine) => {
    const line = rawLine.endsWith('\r') ? rawLine.slice(0, -1) : rawLine;
    return tokenizeLine(line, language, family, state);
  });
}
