import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';

export interface CodeBlockProps {
  code: string;
  language?: string;
  className?: string;
}

type CodeTokenKind = 'plain' | 'keyword' | 'string' | 'comment' | 'number' | 'literal';

interface CodeToken {
  value: string;
  kind: CodeTokenKind;
}

type CommentStyle = 'slash' | 'hash' | 'sql' | 'none';

const HASH_COMMENT_LANGUAGES = new Set([
  'py', 'python', 'sh', 'bash', 'zsh', 'shell', 'yaml', 'yml', 'toml', 'rb', 'ruby',
  'dockerfile', 'makefile', 'r', 'perl', 'pl', 'ini', 'conf', 'powershell', 'ps1',
]);
const SLASH_COMMENT_LANGUAGES = new Set([
  'js', 'javascript', 'ts', 'typescript', 'jsx', 'tsx', 'java', 'c', 'cpp', 'c++', 'cs',
  'csharp', 'go', 'rust', 'rs', 'swift', 'kotlin', 'kt', 'php', 'css', 'scss', 'less',
  'json', 'jsonc', 'graphql', 'proto', 'dart', 'scala', 'zig',
]);
const SQL_COMMENT_LANGUAGES = new Set(['sql', 'postgres', 'postgresql', 'mysql', 'sqlite']);

const CODE_KEYWORDS = new Set([
  'if', 'else', 'for', 'while', 'do', 'switch', 'case', 'default', 'break', 'continue',
  'return', 'function', 'const', 'let', 'var', 'class', 'extends', 'new', 'this', 'super',
  'import', 'export', 'from', 'as', 'async', 'await', 'try', 'catch', 'finally', 'throw',
  'typeof', 'instanceof', 'in', 'of', 'void', 'delete', 'yield', 'static', 'public',
  'private', 'protected', 'interface', 'type', 'enum', 'struct', 'impl', 'fn', 'pub', 'use',
  'mod', 'match', 'loop', 'mut', 'def', 'lambda', 'pass', 'raise', 'with', 'elif', 'except',
  'self', 'and', 'or', 'not', 'is', 'select', 'where', 'insert', 'into', 'values', 'update',
  'create', 'table', 'join', 'on', 'group', 'by', 'order', 'limit', 'having', 'distinct',
  'union', 'package', 'func', 'go', 'defer', 'chan', 'range', 'namespace', 'using',
  'template', 'typename', 'virtual', 'override', 'abstract', 'final', 'sealed', 'record',
  'string', 'number', 'boolean', 'any', 'unknown', 'never', 'int', 'float', 'double', 'char',
  'bool', 'long', 'short', 'byte', 'readonly',
]);

const LITERALS = new Set(['true', 'false', 'null', 'None', 'True', 'False', 'undefined', 'nil']);

function detectCommentStyle(language: string): CommentStyle {
  if (SLASH_COMMENT_LANGUAGES.has(language)) return 'slash';
  if (HASH_COMMENT_LANGUAGES.has(language)) return 'hash';
  if (SQL_COMMENT_LANGUAGES.has(language)) return 'sql';
  return 'none';
}

function tokenizeCode(code: string, language: string): CodeToken[] {
  const commentStyle = detectCommentStyle(language);
  const tokens: CodeToken[] = [];
  let plain = '';
  let index = 0;

  const flushPlain = () => {
    if (plain) {
      tokens.push({ value: plain, kind: 'plain' });
      plain = '';
    }
  };

  while (index < code.length) {
    const ch = code[index];
    const next = code[index + 1];

    if (
      (commentStyle === 'slash' && ch === '/' && next === '/') ||
      (commentStyle === 'hash' && ch === '#') ||
      (commentStyle === 'sql' && ch === '-' && next === '-')
    ) {
      let end = code.indexOf('\n', index);
      if (end === -1) end = code.length;
      flushPlain();
      tokens.push({ value: code.slice(index, end), kind: 'comment' });
      index = end;
      continue;
    }

    if (commentStyle === 'slash' && ch === '/' && next === '*') {
      const close = code.indexOf('*/', index + 2);
      const end = close === -1 ? code.length : close + 2;
      flushPlain();
      tokens.push({ value: code.slice(index, end), kind: 'comment' });
      index = end;
      continue;
    }

    if (ch === '"' || ch === "'" || ch === '`') {
      let cursor = index + 1;
      while (cursor < code.length) {
        const current = code[cursor];
        if (current === '\\') {
          cursor += 2;
          continue;
        }
        if (current === ch) {
          cursor += 1;
          break;
        }
        if (current === '\n' && ch !== '`') break;
        cursor += 1;
      }
      flushPlain();
      tokens.push({ value: code.slice(index, cursor), kind: 'string' });
      index = cursor;
      continue;
    }

    if (/[0-9]/.test(ch) && (index === 0 || !/[\w$]/.test(code[index - 1]))) {
      const match = /^(?:0[xX][0-9a-fA-F_]+|0[bB][01_]+|\d[\d_]*(?:\.\d+)?(?:[eE][+-]?\d+)?)/.exec(
        code.slice(index),
      );
      if (match) {
        flushPlain();
        tokens.push({ value: match[0], kind: 'number' });
        index += match[0].length;
        continue;
      }
    }

    if (/[A-Za-z_$]/.test(ch)) {
      let cursor = index + 1;
      while (cursor < code.length && /[\w$]/.test(code[cursor])) cursor += 1;
      const word = code.slice(index, cursor);
      if (CODE_KEYWORDS.has(word)) {
        flushPlain();
        tokens.push({ value: word, kind: 'keyword' });
      } else if (LITERALS.has(word)) {
        flushPlain();
        tokens.push({ value: word, kind: 'literal' });
      } else {
        plain += word;
      }
      index = cursor;
      continue;
    }

    plain += ch;
    index += 1;
  }

  flushPlain();
  return tokens;
}

function renderTokens(tokens: CodeToken[]): ReactNode[] {
  return tokens.map((token, index) =>
    token.kind === 'plain' ? (
      <span key={index}>{token.value}</span>
    ) : (
      <span key={index} className={`md-code-${token.kind}`}>
        {token.value}
      </span>
    ),
  );
}

export function CodeBlock({ code, language, className }: CodeBlockProps) {
  const [copied, setCopied] = useState(false);
  const resetTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const normalizedLanguage = (language ?? '').trim().toLowerCase();

  useEffect(
    () => () => {
      if (resetTimer.current) clearTimeout(resetTimer.current);
    },
    [],
  );

  const tokens = useMemo(
    () => tokenizeCode(code.replace(/\n$/, ''), normalizedLanguage),
    [code, normalizedLanguage],
  );

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(code);
    } catch {
      return;
    }
    setCopied(true);
    if (resetTimer.current) clearTimeout(resetTimer.current);
    resetTimer.current = setTimeout(() => setCopied(false), 1500);
  };

  return (
    <div className={className ? `md-code-block ${className}` : 'md-code-block'}>
      <div className="md-code-header">
        <span className="md-code-language">{normalizedLanguage || 'text'}</span>
        <button
          type="button"
          className="md-code-copy"
          onClick={handleCopy}
          aria-label={copied ? 'Copied to clipboard' : 'Copy code'}
          title={copied ? 'Copied' : 'Copy code'}
        >
          {copied ? 'Copied' : 'Copy'}
        </button>
      </div>
      <pre className="md-code-pre">
        <code className="md-code-content">{renderTokens(tokens)}</code>
      </pre>
    </div>
  );
}
