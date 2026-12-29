import { resolveLanguage } from './catalog';

export type TokenType =
  | 'whitespace'
  | 'comment'
  | 'string'
  | 'number'
  | 'keyword'
  | 'operator'
  | 'identifier'
  | 'punctuation';

export interface Token {
  type: TokenType;
  text: string;
}

interface TokenizerProfile {
  lineComments: readonly string[];
  blockComments: readonly (readonly [string, string])[];
  strings: readonly string[];
  keywords: readonly string[];
  caseInsensitive?: boolean;
  hashNeedsBoundary?: boolean;
  doubledQuoteEscape?: boolean;
  rawSingleQuote?: boolean;
}

const JS_KEYWORDS = [
  'async', 'await', 'break', 'case', 'catch', 'class', 'const', 'continue', 'debugger', 'default',
  'delete', 'do', 'else', 'export', 'extends', 'finally', 'for', 'from', 'function', 'get', 'if',
  'import', 'in', 'instanceof', 'let', 'new', 'of', 'return', 'set', 'static', 'super', 'switch',
  'this', 'throw', 'try', 'typeof', 'var', 'void', 'while', 'with', 'yield', 'true', 'false', 'null',
  'undefined', 'NaN', 'Infinity',
];

const TS_KEYWORDS = [
  ...JS_KEYWORDS,
  'abstract', 'any', 'as', 'asserts', 'bigint', 'boolean', 'constructor', 'declare', 'enum', 'implements',
  'infer', 'interface', 'is', 'keyof', 'module', 'namespace', 'never', 'number', 'object', 'override',
  'private', 'protected', 'public', 'readonly', 'require', 'satisfies', 'string', 'symbol', 'type',
  'unique', 'unknown',
];

const PYTHON_KEYWORDS = [
  'and', 'as', 'assert', 'async', 'await', 'break', 'class', 'continue', 'def', 'del', 'elif', 'else',
  'except', 'finally', 'for', 'from', 'global', 'if', 'import', 'in', 'is', 'lambda', 'nonlocal', 'not',
  'or', 'pass', 'raise', 'return', 'try', 'while', 'with', 'yield', 'True', 'False', 'None', 'match',
  'case', 'self', 'cls',
];

const RUST_KEYWORDS = [
  'as', 'async', 'await', 'break', 'const', 'continue', 'crate', 'dyn', 'else', 'enum', 'extern', 'false',
  'fn', 'for', 'if', 'impl', 'in', 'let', 'loop', 'match', 'mod', 'move', 'mut', 'pub', 'ref', 'return',
  'self', 'Self', 'static', 'struct', 'super', 'trait', 'true', 'type', 'unsafe', 'use', 'where', 'while',
  'abstract', 'become', 'box', 'do', 'final', 'macro', 'override', 'priv', 'typeof', 'unsized', 'virtual', 'yield',
];

const GO_KEYWORDS = [
  'break', 'case', 'chan', 'const', 'continue', 'default', 'defer', 'else', 'fallthrough', 'for', 'func',
  'go', 'goto', 'if', 'import', 'interface', 'map', 'package', 'range', 'return', 'select', 'struct',
  'switch', 'type', 'var', 'true', 'false', 'nil', 'iota',
];

const JAVA_KEYWORDS = [
  'abstract', 'assert', 'boolean', 'break', 'byte', 'case', 'catch', 'char', 'class', 'const', 'continue',
  'default', 'do', 'double', 'else', 'enum', 'extends', 'final', 'finally', 'float', 'for', 'goto', 'if',
  'implements', 'import', 'instanceof', 'int', 'interface', 'long', 'native', 'new', 'package', 'private',
  'protected', 'public', 'return', 'short', 'static', 'strictfp', 'super', 'switch', 'synchronized', 'this',
  'throw', 'throws', 'transient', 'try', 'void', 'volatile', 'while', 'true', 'false', 'null', 'var', 'record', 'sealed', 'permits', 'yield',
];

const CSHARP_KEYWORDS = [
  'abstract', 'as', 'async', 'await', 'base', 'bool', 'break', 'byte', 'case', 'catch', 'char', 'checked',
  'class', 'const', 'continue', 'decimal', 'default', 'delegate', 'do', 'double', 'else', 'enum', 'event',
  'explicit', 'extern', 'false', 'finally', 'fixed', 'float', 'for', 'foreach', 'goto', 'if', 'implicit',
  'in', 'int', 'interface', 'internal', 'is', 'lock', 'long', 'namespace', 'new', 'null', 'object',
  'operator', 'out', 'override', 'params', 'private', 'protected', 'public', 'readonly', 'ref', 'return',
  'sbyte', 'sealed', 'short', 'sizeof', 'stackalloc', 'static', 'string', 'struct', 'switch', 'this',
  'throw', 'true', 'try', 'typeof', 'uint', 'ulong', 'unchecked', 'unsafe', 'ushort', 'using', 'var',
  'virtual', 'void', 'volatile', 'while', 'record', 'init', 'required', 'with', 'nameof',
];

const C_KEYWORDS = [
  'auto', 'break', 'case', 'char', 'const', 'continue', 'default', 'do', 'double', 'else', 'enum',
  'extern', 'float', 'for', 'goto', 'if', 'inline', 'int', 'long', 'register', 'restrict', 'return',
  'short', 'signed', 'sizeof', 'static', 'struct', 'switch', 'typedef', 'union', 'unsigned', 'void',
  'volatile', 'while', 'true', 'false', 'NULL', 'bool',
];

const CPP_KEYWORDS = [
  ...C_KEYWORDS,
  'alignas', 'alignof', 'and', 'asm', 'bitand', 'bitor', 'catch', 'class', 'compl', 'concept', 'consteval',
  'constexpr', 'constinit', 'const_cast', 'co_await', 'co_return', 'co_yield', 'decltype', 'delete',
  'dynamic_cast', 'explicit', 'export', 'friend', 'mutable', 'namespace', 'new', 'noexcept', 'not', 'nullptr',
  'operator', 'or', 'private', 'protected', 'public', 'reinterpret_cast', 'requires', 'static_assert',
  'static_cast', 'template', 'this', 'throw', 'try', 'typeid', 'typename', 'using', 'virtual', 'xor',
];

const RUBY_KEYWORDS = [
  'BEGIN', 'END', 'alias', 'and', 'begin', 'break', 'case', 'class', 'def', 'defined?', 'do', 'else',
  'elsif', 'end', 'ensure', 'false', 'for', 'if', 'in', 'module', 'next', 'nil', 'not', 'or', 'redo',
  'rescue', 'retry', 'return', 'self', 'super', 'then', 'true', 'undef', 'unless', 'until', 'when', 'while', 'yield', 'require', 'attr_accessor',
];

const PHP_KEYWORDS = [
  'abstract', 'and', 'array', 'as', 'break', 'callable', 'case', 'catch', 'class', 'clone', 'const',
  'continue', 'declare', 'default', 'die', 'do', 'echo', 'else', 'elseif', 'empty', 'enddeclare',
  'endfor', 'endforeach', 'endif', 'endswitch', 'endwhile', 'enum', 'eval', 'exit', 'extends', 'final',
  'finally', 'fn', 'for', 'foreach', 'function', 'global', 'goto', 'if', 'implements', 'include',
  'include_once', 'instanceof', 'insteadof', 'interface', 'isset', 'list', 'match', 'namespace', 'new',
  'or', 'print', 'private', 'protected', 'public', 'readonly', 'require', 'require_once', 'return',
  'static', 'switch', 'throw', 'trait', 'try', 'unset', 'use', 'var', 'while', 'xor', 'yield', 'true',
  'false', 'null', 'int', 'float', 'string', 'bool', 'void', 'self', 'parent',
];

const LUA_KEYWORDS = [
  'and', 'break', 'do', 'else', 'elseif', 'end', 'false', 'for', 'function', 'goto', 'if', 'in', 'local',
  'nil', 'not', 'or', 'repeat', 'return', 'then', 'true', 'until', 'while',
];

const SQL_KEYWORDS = [
  'all', 'alter', 'and', 'as', 'asc', 'between', 'by', 'case', 'check', 'column', 'commit', 'constraint',
  'create', 'cross', 'database', 'default', 'delete', 'desc', 'distinct', 'drop', 'else', 'end', 'exists',
  'foreign', 'from', 'full', 'group', 'having', 'in', 'index', 'inner', 'insert', 'into', 'is', 'join',
  'key', 'left', 'like', 'limit', 'not', 'null', 'offset', 'on', 'or', 'order', 'outer', 'primary',
  'references', 'right', 'rollback', 'select', 'set', 'table', 'then', 'union', 'unique', 'update',
  'values', 'view', 'when', 'where', 'with', 'true', 'false', 'begin', 'transaction', 'if', 'returning',
  'conflict', 'do', 'nothing', 'vacuum', 'pragma', 'integer', 'text', 'boolean', 'real', 'blob',
];

const SHELL_KEYWORDS = [
  'if', 'then', 'else', 'elif', 'fi', 'for', 'while', 'until', 'do', 'done', 'case', 'esac', 'function',
  'in', 'select', 'time', 'coproc', 'return', 'exit', 'break', 'continue', 'local', 'export', 'readonly',
  'declare', 'typeset', 'unset', 'shift', 'source', 'alias', 'set', 'eval', 'exec', 'trap', 'true', 'false',
  'test', 'echo', 'cd', 'pwd', 'read', 'printf',
];

const CSS_KEYWORDS = [
  'important', 'from', 'to', 'and', 'not', 'only', 'screen', 'print', 'all', 'auto', 'inherit', 'initial',
  'unset', 'none', 'block', 'inline', 'flex', 'grid', 'absolute', 'relative', 'fixed', 'sticky', 'solid',
  'dashed', 'transparent', 'currentColor',
];

const SHARED_LITERALS = ['true', 'false', 'null', 'undefined'];

const PROFILE_BY_LANGUAGE: Record<string, Partial<TokenizerProfile>> = {
  javascript: { lineComments: ['//'], blockComments: [['/*', '*/']], strings: ['"', "'", '`'], keywords: JS_KEYWORDS },
  typescript: { lineComments: ['//'], blockComments: [['/*', '*/']], strings: ['"', "'", '`'], keywords: TS_KEYWORDS },
  python: { lineComments: ['#'], blockComments: [], strings: ['"""', "'''", '"', "'"], keywords: PYTHON_KEYWORDS },
  rust: { lineComments: ['//'], blockComments: [['/*', '*/']], strings: ['"', "'"], keywords: RUST_KEYWORDS },
  go: { lineComments: ['//'], blockComments: [['/*', '*/']], strings: ['"', "'", '`'], keywords: GO_KEYWORDS },
  java: { lineComments: ['//'], blockComments: [['/*', '*/']], strings: ['"', "'"], keywords: JAVA_KEYWORDS },
  csharp: { lineComments: ['//'], blockComments: [['/*', '*/']], strings: ['"', "'"], keywords: CSHARP_KEYWORDS },
  c: { lineComments: ['//'], blockComments: [['/*', '*/']], strings: ['"', "'"], keywords: C_KEYWORDS },
  cpp: { lineComments: ['//'], blockComments: [['/*', '*/']], strings: ['"', "'"], keywords: CPP_KEYWORDS },
  ruby: { lineComments: ['#'], blockComments: [], strings: ['"', "'"], keywords: RUBY_KEYWORDS },
  php: { lineComments: ['//', '#'], blockComments: [['/*', '*/']], strings: ['"', "'"], keywords: PHP_KEYWORDS },
  lua: { lineComments: ['--'], blockComments: [['--[[', ']]']], strings: ['"', "'"], keywords: LUA_KEYWORDS },
  sql: { lineComments: ['--'], blockComments: [['/*', '*/']], strings: ["'", '"'], keywords: SQL_KEYWORDS, caseInsensitive: true, doubledQuoteEscape: true },
  shellscript: { lineComments: ['#'], blockComments: [], strings: ['"', "'"], keywords: SHELL_KEYWORDS, hashNeedsBoundary: true, rawSingleQuote: true },
  css: { lineComments: [], blockComments: [['/*', '*/']], strings: ['"', "'"], keywords: CSS_KEYWORDS },
  scss: { lineComments: ['//'], blockComments: [['/*', '*/']], strings: ['"', "'"], keywords: CSS_KEYWORDS },
  less: { lineComments: ['//'], blockComments: [['/*', '*/']], strings: ['"', "'"], keywords: CSS_KEYWORDS },
  sass: { lineComments: ['//'], blockComments: [['/*', '*/']], strings: ['"', "'"], keywords: CSS_KEYWORDS },
  json: { lineComments: [], blockComments: [], strings: ['"'], keywords: ['true', 'false', 'null'] },
  jsonc: { lineComments: ['//'], blockComments: [['/*', '*/']], strings: ['"'], keywords: ['true', 'false', 'null'] },
  json5: { lineComments: ['//'], blockComments: [['/*', '*/']], strings: ['"', "'"], keywords: ['true', 'false', 'null', 'Infinity', 'NaN'] },
  yaml: { lineComments: ['#'], blockComments: [], strings: ['"', "'"], keywords: ['true', 'false', 'null', 'yes', 'no', 'on', 'off'] },
  toml: { lineComments: ['#'], blockComments: [], strings: ['"""', "'''", '"', "'"], keywords: ['true', 'false'] },
  ini: { lineComments: [';', '#'], blockComments: [], strings: ['"', "'"], keywords: ['true', 'false'] },
  dotenv: { lineComments: ['#'], blockComments: [], strings: ['"', "'"], keywords: ['true', 'false'] },
  dockerfile: { lineComments: ['#'], blockComments: [], strings: ['"', "'"], keywords: ['FROM', 'RUN', 'CMD', 'LABEL', 'MAINTAINER', 'EXPOSE', 'ENV', 'ADD', 'COPY', 'ENTRYPOINT', 'VOLUME', 'USER', 'WORKDIR', 'ARG', 'ONBUILD', 'STOPSIGNAL', 'HEALTHCHECK', 'SHELL', 'AS'], caseInsensitive: true },
  makefile: { lineComments: ['#'], blockComments: [], strings: ['"', "'"], keywords: ['include', 'define', 'endef', 'ifdef', 'ifndef', 'ifeq', 'ifneq', 'else', 'endif', 'export', 'unexport', 'override', 'phony', 'PHONY'] },
  html: { lineComments: [], blockComments: [['<!--', '-->']], strings: ['"', "'"], keywords: [] },
  xml: { lineComments: [], blockComments: [['<!--', '-->']], strings: ['"', "'"], keywords: [] },
  'angular-html': { lineComments: [], blockComments: [['<!--', '-->']], strings: ['"', "'"], keywords: [] },
  xml_derivative: { lineComments: [], blockComments: [['<!--', '-->']], strings: ['"', "'"], keywords: [] },
  graphql: { lineComments: ['#'], blockComments: [], strings: ['"""', '"'], keywords: ['query', 'mutation', 'subscription', 'fragment', 'on', 'type', 'interface', 'union', 'enum', 'input', 'scalar', 'schema', 'extend', 'implements', 'directive', 'repeatable', 'true', 'false', 'null'] },
  glsl: { lineComments: ['//'], blockComments: [['/*', '*/']], strings: [], keywords: ['attribute', 'const', 'uniform', 'varying', 'layout', 'centroid', 'flat', 'smooth', 'noperspective', 'break', 'continue', 'do', 'for', 'while', 'switch', 'case', 'default', 'if', 'else', 'in', 'out', 'inout', 'float', 'double', 'int', 'void', 'bool', 'true', 'false', 'invariant', 'discard', 'return', 'mat2', 'mat3', 'mat4', 'vec2', 'vec3', 'vec4', 'ivec2', 'ivec3', 'ivec4', 'sampler2D', 'samplerCube', 'struct', 'precision', 'highp', 'mediump', 'lowp'] },
  haskell: { lineComments: ['--'], blockComments: [['{-', '-}']], strings: ['"', "'"], keywords: ['case', 'class', 'data', 'default', 'deriving', 'do', 'else', 'forall', 'foreign', 'if', 'import', 'in', 'infix', 'infixl', 'infixr', 'instance', 'let', 'module', 'newtype', 'of', 'qualified', 'then', 'type', 'where', 'True', 'False'] },
  elixir: { lineComments: ['#'], blockComments: [], strings: ['"""', '"', "'"], keywords: ['def', 'defp', 'defmodule', 'defmacro', 'defstruct', 'defprotocol', 'defimpl', 'do', 'end', 'fn', 'if', 'else', 'unless', 'case', 'cond', 'with', 'for', 'try', 'rescue', 'catch', 'after', 'raise', 'import', 'alias', 'use', 'require', 'true', 'false', 'nil', 'when', 'and', 'or', 'not', 'in'] },
  erlang: { lineComments: ['%'], blockComments: [], strings: ['"', "'"], keywords: ['after', 'begin', 'case', 'catch', 'cond', 'end', 'fun', 'if', 'let', 'of', 'query', 'receive', 'try', 'when', 'andalso', 'orelse', 'band', 'bor', 'bnot', 'bsl', 'bsr', 'bxor', 'div', 'not', 'rem', 'xor', 'true', 'false'] },
  clojure: { lineComments: [';'], blockComments: [], strings: ['"'], keywords: ['def', 'defn', 'defmacro', 'fn', 'let', 'if', 'do', 'loop', 'recur', 'when', 'cond', 'case', 'ns', 'require', 'import', 'use', 'quote', 'var', 'try', 'catch', 'finally', 'throw', 'true', 'false', 'nil'] },
  lisp: { lineComments: [';'], blockComments: [['#|', '|#']], strings: ['"'], keywords: ['defun', 'defvar', 'defparameter', 'defmacro', 'lambda', 'let', 'let*', 'if', 'when', 'unless', 'cond', 'case', 'progn', 'setf', 'setq', 'quote', 'function', 'loop', 'do', 'dolist', 'dotimes', 'return', 'require', 'provide', 't', 'nil'] },
  scheme: { lineComments: [';'], blockComments: [['#|', '|#']], strings: ['"'], keywords: ['define', 'lambda', 'let', 'let*', 'letrec', 'if', 'cond', 'case', 'begin', 'set!', 'quote', 'quasiquote', 'unquote', 'and', 'or', 'not', 'do', 'else', 'true', 'false', '#t', '#f'] },
  kotlin: { lineComments: ['//'], blockComments: [['/*', '*/']], strings: ['"""', '"', "'"], keywords: ['as', 'break', 'class', 'continue', 'do', 'else', 'false', 'for', 'fun', 'if', 'in', 'interface', 'is', 'null', 'object', 'package', 'return', 'super', 'this', 'throw', 'true', 'try', 'typealias', 'typeof', 'val', 'var', 'when', 'while', 'by', 'catch', 'constructor', 'delegate', 'dynamic', 'field', 'file', 'finally', 'get', 'import', 'init', 'param', 'property', 'receiver', 'set', 'setparam', 'where', 'abstract', 'actual', 'annotation', 'companion', 'const', 'crossinline', 'data', 'enum', 'expect', 'external', 'final', 'infix', 'inline', 'inner', 'internal', 'lateinit', 'noinline', 'open', 'operator', 'out', 'override', 'private', 'protected', 'public', 'reified', 'sealed', 'suspend', 'tailrec', 'vararg'] },
  swift: { lineComments: ['//'], blockComments: [['/*', '*/']], strings: ['"'], keywords: ['associatedtype', 'class', 'deinit', 'enum', 'extension', 'fileprivate', 'func', 'import', 'init', 'inout', 'internal', 'let', 'open', 'operator', 'private', 'protocol', 'public', 'rethrows', 'static', 'struct', 'subscript', 'typealias', 'var', 'break', 'case', 'continue', 'default', 'defer', 'do', 'else', 'fallthrough', 'for', 'guard', 'if', 'in', 'repeat', 'return', 'switch', 'where', 'while', 'as', 'Any', 'catch', 'false', 'is', 'nil', 'self', 'Self', 'super', 'throw', 'throws', 'true', 'try', 'async', 'await', 'some', 'any'] },
  scala: { lineComments: ['//'], blockComments: [['/*', '*/']], strings: ['"', "'"], keywords: ['abstract', 'case', 'catch', 'class', 'def', 'do', 'else', 'extends', 'false', 'final', 'finally', 'for', 'forSome', 'if', 'implicit', 'import', 'lazy', 'match', 'new', 'null', 'object', 'override', 'package', 'private', 'protected', 'return', 'sealed', 'super', 'this', 'throw', 'trait', 'try', 'true', 'type', 'val', 'var', 'while', 'with', 'yield', 'given', 'using', 'enum', 'export', 'then', 'opaque', 'open', 'transparent'] },
  dart: { lineComments: ['//'], blockComments: [['/*', '*/']], strings: ['"""', "'''", '"', "'"], keywords: ['abstract', 'as', 'assert', 'async', 'await', 'break', 'case', 'catch', 'class', 'const', 'continue', 'covariant', 'default', 'deferred', 'do', 'dynamic', 'else', 'enum', 'export', 'extends', 'extension', 'external', 'factory', 'false', 'final', 'finally', 'for', 'Function', 'get', 'hide', 'if', 'implements', 'import', 'in', 'interface', 'is', 'late', 'library', 'mixin', 'new', 'null', 'on', 'operator', 'part', 'required', 'rethrow', 'return', 'sealed', 'set', 'show', 'static', 'super', 'switch', 'sync', 'this', 'throw', 'true', 'try', 'typedef', 'var', 'void', 'when', 'while', 'with', 'yield'] },
  powershell: { lineComments: ['#'], blockComments: [['<#', '#>']], strings: ['"', "'"], keywords: ['begin', 'break', 'catch', 'class', 'continue', 'data', 'define', 'do', 'dynamicparam', 'else', 'elseif', 'end', 'enum', 'exit', 'filter', 'finally', 'for', 'foreach', 'from', 'function', 'hidden', 'if', 'in', 'param', 'process', 'return', 'static', 'switch', 'throw', 'trap', 'try', 'until', 'using', 'var', 'while', 'true', 'false', 'null', 'function', 'param'], caseInsensitive: true },
  bat: { lineComments: ['::', 'REM '], blockComments: [], strings: ['"'], keywords: ['echo', 'set', 'if', 'else', 'for', 'in', 'do', 'goto', 'call', 'exit', 'rem', 'setlocal', 'endlocal', 'shift', 'start', 'type', 'copy', 'move', 'del', 'mkdir', 'cd', 'pushd', 'popd', 'not', 'exist', 'defined', 'errorlevel'], caseInsensitive: true },
  r: { lineComments: ['#'], blockComments: [], strings: ['"', "'"], keywords: ['if', 'else', 'repeat', 'while', 'function', 'for', 'next', 'break', 'TRUE', 'FALSE', 'NULL', 'Inf', 'NaN', 'NA', 'in', 'return', 'library', 'require'] },
  perl: { lineComments: ['#'], blockComments: [], strings: ['"', "'"], keywords: ['my', 'our', 'local', 'sub', 'if', 'elsif', 'else', 'unless', 'while', 'until', 'for', 'foreach', 'last', 'next', 'redo', 'return', 'use', 'require', 'package', 'sub', 'die', 'warn', 'print', 'say', 'true', 'false', 'undef', 'and', 'or', 'not', 'eq', 'ne', 'lt', 'gt', 'le', 'ge', 'cmp'] },
  zig: { lineComments: ['//'], blockComments: [], strings: ['"', "'"], keywords: ['const', 'var', 'fn', 'return', 'if', 'else', 'while', 'for', 'switch', 'break', 'continue', 'defer', 'errdefer', 'try', 'catch', 'struct', 'enum', 'union', 'error', 'pub', 'comptime', 'inline', 'extern', 'export', 'usingnamespace', 'test', 'and', 'or', 'null', 'undefined', 'true', 'false', 'unreachable', 'async', 'await', 'suspend', 'resume', 'nosuspend', 'anytype', 'anyframe', 'align', 'allowzero', 'volatile', 'linksection', 'callconv', 'threadlocal', 'opaque'] },
  nix: { lineComments: ['#'], blockComments: [['/*', '*/']], strings: ['"', "''"], keywords: ['let', 'in', 'with', 'inherit', 'rec', 'if', 'then', 'else', 'assert', 'or', 'true', 'false', 'null', 'import', 'builtins', 'throw', 'abort'] },
  protobuf: { lineComments: ['//'], blockComments: [['/*', '*/']], strings: ['"', "'"], keywords: ['syntax', 'package', 'import', 'option', 'message', 'enum', 'service', 'rpc', 'returns', 'stream', 'repeated', 'optional', 'required', 'oneof', 'map', 'reserved', 'extensions', 'extend', 'group', 'public', 'weak', 'to', 'max', 'true', 'false'] },
  hcl: { lineComments: ['#', '//'], blockComments: [['/*', '*/']], strings: ['"'], keywords: ['resource', 'data', 'variable', 'output', 'locals', 'module', 'provider', 'terraform', 'backend', 'for_each', 'count', 'depends_on', 'lifecycle', 'provisioner', 'dynamic', 'for', 'in', 'if', 'true', 'false', 'null'] },
  julia: { lineComments: ['#'], blockComments: [['#=', '=#']], strings: ['"""', '"', "'"], keywords: ['function', 'end', 'if', 'elseif', 'else', 'for', 'while', 'in', 'begin', 'let', 'local', 'global', 'const', 'struct', 'mutable', 'module', 'using', 'import', 'export', 'return', 'break', 'continue', 'try', 'catch', 'finally', 'throw', 'where', 'do', 'true', 'false', 'nothing', 'abstract', 'primitive', 'type', 'quote', 'macro'] },
  matlab: { lineComments: ['%'], blockComments: [['%{', '%}']], strings: ['"', "'"], keywords: ['function', 'end', 'if', 'elseif', 'else', 'for', 'while', 'switch', 'case', 'otherwise', 'break', 'continue', 'return', 'try', 'catch', 'global', 'persistent', 'classdef', 'properties', 'methods', 'events', 'true', 'false', 'parfor', 'spmd'] },
  pascal: { lineComments: ['//'], blockComments: [['{', '}'], ['(*', '*)']], strings: ["'"], keywords: ['program', 'unit', 'uses', 'interface', 'implementation', 'begin', 'end', 'var', 'const', 'type', 'procedure', 'function', 'if', 'then', 'else', 'for', 'to', 'downto', 'do', 'while', 'repeat', 'until', 'case', 'of', 'record', 'class', 'object', 'array', 'set', 'string', 'integer', 'boolean', 'true', 'false', 'nil', 'and', 'or', 'not', 'div', 'mod', 'with', 'try', 'except', 'finally', 'raise'], caseInsensitive: true },
  vb: { lineComments: ["'"], blockComments: [], strings: ['"'], keywords: ['dim', 'as', 'if', 'then', 'else', 'elseif', 'end', 'for', 'to', 'step', 'next', 'while', 'wend', 'do', 'loop', 'until', 'sub', 'function', 'byval', 'byref', 'return', 'select', 'case', 'class', 'module', 'namespace', 'public', 'private', 'protected', 'shared', 'static', 'new', 'nothing', 'true', 'false', 'and', 'or', 'not', 'xor', 'mod', 'with', 'try', 'catch', 'finally', 'throw', 'imports', 'inherits', 'implements'], caseInsensitive: true },
  fortran: { lineComments: ['!'], blockComments: [], strings: ['"', "'"], keywords: ['program', 'end', 'subroutine', 'function', 'module', 'use', 'implicit', 'none', 'integer', 'real', 'character', 'logical', 'if', 'then', 'else', 'elseif', 'endif', 'do', 'enddo', 'while', 'select', 'case', 'call', 'return', 'stop', 'print', 'write', 'read', 'allocate', 'deallocate', 'true', 'false'], caseInsensitive: true },
  cobol: { lineComments: ['*>'], blockComments: [], strings: ['"', "'"], keywords: ['identification', 'division', 'program-id', 'data', 'procedure', 'working-storage', 'section', 'pic', 'value', 'move', 'to', 'perform', 'if', 'else', 'end-if', 'display', 'accept', 'stop', 'run', 'compute', 'add', 'subtract', 'multiply', 'divide', 'open', 'close', 'read', 'write', 'call', 'exit', 'goback', 'paragraph'], caseInsensitive: true },
  ocaml: { lineComments: [], blockComments: [['(*', '*)']], strings: ['"'], keywords: ['and', 'as', 'assert', 'asr', 'begin', 'class', 'constraint', 'do', 'done', 'downto', 'else', 'end', 'exception', 'external', 'false', 'for', 'fun', 'function', 'functor', 'if', 'in', 'include', 'inherit', 'initializer', 'land', 'lazy', 'let', 'lor', 'lsl', 'lsr', 'lxor', 'match', 'method', 'mod', 'module', 'mutable', 'new', 'nonrec', 'object', 'of', 'open', 'or', 'private', 'rec', 'sig', 'struct', 'then', 'to', 'true', 'try', 'type', 'val', 'virtual', 'when', 'while', 'with'] },
  fsharp: { lineComments: ['//'], blockComments: [['(*', '*)']], strings: ['"', "'"], keywords: ['abstract', 'and', 'as', 'assert', 'base', 'begin', 'class', 'default', 'delegate', 'do', 'done', 'downcast', 'downto', 'elif', 'else', 'end', 'exception', 'extern', 'false', 'finally', 'for', 'fun', 'function', 'global', 'if', 'in', 'inherit', 'inline', 'interface', 'internal', 'lazy', 'let', 'match', 'member', 'module', 'mutable', 'namespace', 'new', 'not', 'null', 'of', 'open', 'or', 'override', 'private', 'public', 'rec', 'return', 'static', 'struct', 'then', 'to', 'true', 'try', 'type', 'upcast', 'use', 'val', 'void', 'when', 'while', 'with', 'yield'] },
  groovy: { lineComments: ['//'], blockComments: [['/*', '*/']], strings: ['"""', "'''", '"', "'"], keywords: ['abstract', 'as', 'assert', 'break', 'case', 'catch', 'class', 'const', 'continue', 'def', 'default', 'do', 'else', 'enum', 'extends', 'false', 'final', 'finally', 'for', 'goto', 'if', 'implements', 'import', 'in', 'instanceof', 'interface', 'new', 'null', 'package', 'private', 'protected', 'public', 'return', 'static', 'super', 'switch', 'this', 'throw', 'throws', 'trait', 'true', 'try', 'var', 'void', 'while'] },
  elm: { lineComments: ['--'], blockComments: [['{-', '-}']], strings: ['"""', '"', "'"], keywords: ['module', 'import', 'exposing', 'type', 'alias', 'port', 'if', 'then', 'else', 'case', 'of', 'let', 'in', 'where', 'infix', 'infixl', 'infixr', 'as', 'True', 'False'] },
  solidity: { lineComments: ['//'], blockComments: [['/*', '*/']], strings: ['"', "'"], keywords: ['pragma', 'solidity', 'import', 'contract', 'interface', 'library', 'function', 'modifier', 'event', 'struct', 'enum', 'mapping', 'constructor', 'fallback', 'receive', 'if', 'else', 'for', 'while', 'do', 'break', 'continue', 'return', 'returns', 'emit', 'require', 'assert', 'revert', 'public', 'private', 'internal', 'external', 'pure', 'view', 'payable', 'constant', 'immutable', 'memory', 'storage', 'calldata', 'virtual', 'override', 'abstract', 'is', 'using', 'new', 'delete', 'true', 'false'] },
  regexp: { lineComments: [], blockComments: [], strings: [], keywords: [] },
  diff: { lineComments: [], blockComments: [], strings: [], keywords: [] },
  markdown: { lineComments: [], blockComments: [], strings: [], keywords: [] },
  plaintext: { lineComments: [], blockComments: [], strings: [], keywords: [] },
  latex: { lineComments: ['%'], blockComments: [], strings: [], keywords: ['begin', 'end', 'documentclass', 'usepackage', 'section', 'subsection', 'chapter', 'textbf', 'textit', 'emph', 'label', 'ref', 'cite', 'frac', 'sum', 'int', 'includegraphics', 'newcommand', 'renewcommand'] },
  graphql_sdl: { lineComments: ['#'], blockComments: [], strings: ['"'], keywords: ['query', 'mutation', 'subscription', 'fragment', 'type', 'interface', 'union', 'enum', 'input', 'scalar', 'schema', 'extend', 'on'] },
  http: { lineComments: ['#'], blockComments: [], strings: ['"', "'"], keywords: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'HEAD', 'OPTIONS', 'HTTP', 'HTTPS', 'Content-Type', 'Authorization', 'Accept'], caseInsensitive: true },
  cmake: { lineComments: ['#'], blockComments: [['#[[', ']]']], strings: ['"'], keywords: ['cmake_minimum_required', 'project', 'add_executable', 'add_library', 'target_link_libraries', 'target_include_directories', 'set', 'if', 'elseif', 'else', 'endif', 'foreach', 'endforeach', 'function', 'endfunction', 'macro', 'endmacro', 'find_package', 'include', 'install', 'option', 'message', 'string', 'list', 'file', 'configure_file'], caseInsensitive: true },
  nim: { lineComments: ['#'], blockComments: [['#[', ']#']], strings: ['"""', '"', "'"], keywords: ['proc', 'func', 'method', 'iterator', 'template', 'macro', 'type', 'var', 'let', 'const', 'if', 'elif', 'else', 'for', 'while', 'case', 'of', 'when', 'return', 'yield', 'break', 'continue', 'import', 'from', 'export', 'include', 'as', 'discard', 'defer', 'try', 'except', 'finally', 'raise', 'true', 'false', 'nil', 'and', 'or', 'not', 'xor', 'div', 'mod', 'in', 'is', 'notin', 'nil', 'object', 'enum', 'ref', 'ptr', 'distinct', 'concept', 'mixin', 'bind', 'static', 'result'] },
  fish: { lineComments: ['#'], blockComments: [], strings: ['"', "'"], keywords: ['function', 'end', 'if', 'else', 'switch', 'case', 'for', 'in', 'while', 'begin', 'set', 'status', 'echo', 'return', 'and', 'or', 'not', 'command', 'builtin', 'contains', 'string', 'test', 'true', 'false'] },
  awk: { lineComments: ['#'], blockComments: [], strings: ['"'], keywords: ['BEGIN', 'END', 'function', 'if', 'else', 'while', 'for', 'do', 'break', 'continue', 'next', 'exit', 'return', 'delete', 'in', 'print', 'printf', 'getline', 'split', 'sub', 'gsub', 'match', 'length', 'substr', 'index', 'sprintf', 'sin', 'cos', 'exp', 'log', 'sqrt', 'int', 'rand', 'srand', 'NR', 'NF', 'FS', 'OFS', 'ORS', 'RS', 'FILENAME', 'FNR'] },
  tcl: { lineComments: ['#'], blockComments: [], strings: ['"'], keywords: ['proc', 'set', 'if', 'else', 'elseif', 'foreach', 'while', 'for', 'switch', 'return', 'break', 'continue', 'global', 'variable', 'namespace', 'package', 'source', 'puts', 'expr', 'incr', 'list', 'llength', 'lindex', 'lappend', 'array', 'catch', 'error', 'uplevel', 'upvar'], caseInsensitive: false },
  viml: { lineComments: ['"'], blockComments: [], strings: ["'"], keywords: ['let', 'set', 'if', 'elseif', 'else', 'endif', 'function', 'endfunction', 'return', 'call', 'command', 'autocmd', 'augroup', 'endfunction', 'for', 'endfor', 'in', 'while', 'endwhile', 'try', 'catch', 'finally', 'endtry', 'throw', 'syntax', 'highlight', 'map', 'noremap', 'inoremap', 'vnoremap', 'nnoremap', 'silent', 'echo', 'source', 'execute', 'normal', 'abort', 'scriptencoding', 'runtime'] },
};

const IDENTIFIER_START = /[\p{ID_Start}_$]/u;
const IDENTIFIER_PART = /[\p{ID_Continue}$]/u;
const OPERATOR_CHARS = new Set('+-*/%=!<>&|^~?:@#?\\'.split(''));
const PUNCTUATION_CHARS = new Set('()[]{}<>.,;'.split(''));

const PROFILE_CACHE = new Map<string, Required<TokenizerProfile>>();

function buildProfile(languageId: string | undefined): Required<TokenizerProfile> {
  const source = languageId ? PROFILE_BY_LANGUAGE[languageId] : undefined;
  return {
    lineComments: source?.lineComments ?? ['//', '#'],
    blockComments: source?.blockComments ?? [['/*', '*/']],
    strings: source?.strings ?? ['"', "'", '`'],
    keywords: source?.keywords ?? SHARED_LITERALS,
    caseInsensitive: source?.caseInsensitive ?? false,
    hashNeedsBoundary: source?.hashNeedsBoundary ?? false,
    doubledQuoteEscape: source?.doubledQuoteEscape ?? false,
    rawSingleQuote: source?.rawSingleQuote ?? false,
  };
}

function profileFor(language: string | undefined): Required<TokenizerProfile> {
  const resolvedId = resolveLanguage(language)?.id ?? language?.toLowerCase() ?? 'plaintext';
  const mappedId = resolvedId === 'html-derivative' ? 'xml_derivative' : resolvedId;
  let profile = PROFILE_CACHE.get(mappedId);
  if (!profile) {
    profile = buildProfile(mappedId);
    PROFILE_CACHE.set(mappedId, profile);
  }
  return profile;
}

function isWhitespace(char: string): boolean {
  return char === ' ' || char === '\t' || char === '\n' || char === '\r' || char === '\f' || char === '\v';
}

function isDigit(char: string | undefined): boolean {
  return char !== undefined && char >= '0' && char <= '9';
}

function isHexDigit(char: string | undefined): boolean {
  return char !== undefined && /[0-9a-fA-F]/.test(char);
}

function startsWithAt(code: string, index: number, needle: string): boolean {
  return code.startsWith(needle, index);
}

function lineCommentAllowed(code: string, index: number, token: string, profile: TokenizerProfile): boolean {
  if (!profile.hashNeedsBoundary) return true;
  if (token !== '#') return true;
  if (index === 0) return true;
  const previous = code[index - 1];
  return isWhitespace(previous) || previous === ';' || previous === '|' || previous === '&' || previous === '(';
}

function scanStringEnd(code: string, start: number, delimiter: string, profile: TokenizerProfile): number {
  const length = code.length;
  const quote = delimiter[0];
  let index = start + delimiter.length;
  const singleQuoteLiteral = delimiter === "'" && (profile.rawSingleQuote || profile.doubledQuoteEscape);
  while (index < length) {
    const char = code[index];
    if (char === '\\' && !singleQuoteLiteral) {
      index += 2;
      continue;
    }
    if (char === quote && profile.doubledQuoteEscape && code[index + 1] === quote) {
      index += 2;
      continue;
    }
    if (startsWithAt(code, index, delimiter)) {
      return index + delimiter.length;
    }
    if (char === '\n' && delimiter.length === 1 && quote !== '`' && delimiter !== "'''" && delimiter !== '"""') {
      return index;
    }
    index += 1;
  }
  return length;
}

function scanNumberEnd(code: string, start: number): number {
  const length = code.length;
  let index = start;
  if (code[index] === '0' && (code[index + 1] === 'x' || code[index + 1] === 'X')) {
    index += 2;
    while (index < length && (isHexDigit(code[index]) || code[index] === '_')) index += 1;
    return index;
  }
  if (code[index] === '0' && (code[index + 1] === 'b' || code[index + 1] === 'B' || code[index + 1] === 'o' || code[index + 1] === 'O')) {
    index += 2;
    while (index < length && /[0-9_]/.test(code[index])) index += 1;
    return index;
  }
  while (index < length && (isDigit(code[index]) || code[index] === '_')) index += 1;
  if (code[index] === '.' && isDigit(code[index + 1])) {
    index += 1;
    while (index < length && (isDigit(code[index]) || code[index] === '_')) index += 1;
  }
  if (code[index] === 'e' || code[index] === 'E') {
    let probe = index + 1;
    if (code[probe] === '+' || code[probe] === '-') probe += 1;
    if (isDigit(code[probe])) {
      index = probe;
      while (index < length && (isDigit(code[index]) || code[index] === '_')) index += 1;
    }
  }
  while (index < length && /[a-zA-Z]/.test(code[index]) && 'nfluiFLUI'.includes(code[index])) index += 1;
  return index;
}

function classifyWord(word: string, keywords: Set<string>, caseInsensitive: boolean): TokenType {
  const lookup = caseInsensitive ? word.toLowerCase() : word;
  return keywords.has(lookup) ? 'keyword' : 'identifier';
}

export function tokenize(code: string, language?: string): Token[] {
  const profile = profileFor(language);
  const keywords = new Set(profile.keywords.map((word) => (profile.caseInsensitive ? word.toLowerCase() : word)));
  const tokens: Token[] = [];
  const length = code.length;
  let index = 0;

  const emit = (type: TokenType, start: number, end: number): void => {
    if (end <= start) return;
    const text = code.slice(start, end);
    const previous = tokens[tokens.length - 1];
    if (previous && previous.type === type && type === 'whitespace') {
      previous.text += text;
      return;
    }
    tokens.push({ type, text });
  };

  while (index < length) {
    const char = code[index];

    if (isWhitespace(char)) {
      let end = index + 1;
      while (end < length && isWhitespace(code[end])) end += 1;
      emit('whitespace', index, end);
      index = end;
      continue;
    }

    const blockComment = profile.blockComments.find(([open]) => startsWithAt(code, index, open));
    if (blockComment) {
      const [open, close] = blockComment;
      const closeIndex = code.indexOf(close, index + open.length);
      const end = closeIndex === -1 ? length : closeIndex + close.length;
      emit('comment', index, end);
      index = end;
      continue;
    }

    const lineComment = profile.lineComments.find(
      (prefix) => startsWithAt(code, index, prefix) && lineCommentAllowed(code, index, prefix, profile),
    );
    if (lineComment) {
      const newlineIndex = code.indexOf('\n', index);
      const end = newlineIndex === -1 ? length : newlineIndex;
      emit('comment', index, end);
      index = end;
      continue;
    }

    const stringDelimiter = profile.strings.find((delimiter) => startsWithAt(code, index, delimiter));
    if (stringDelimiter) {
      if (stringDelimiter === "'" && profile.rawSingleQuote) {
        const newlineIndex = code.indexOf('\n', index);
        const lineEnd = newlineIndex === -1 ? length : newlineIndex;
        const closeIndex = code.indexOf("'", index + 1);
        const end = closeIndex === -1 || closeIndex > lineEnd ? lineEnd : closeIndex + 1;
        emit('string', index, end);
        index = end;
        continue;
      }
      const end = scanStringEnd(code, index, stringDelimiter, profile);
      emit('string', index, end);
      index = end;
      continue;
    }

    if (isDigit(char) || (char === '.' && isDigit(code[index + 1]))) {
      const end = scanNumberEnd(code, index);
      emit('number', index, end);
      index = end;
      continue;
    }

    if (IDENTIFIER_START.test(char)) {
      let end = index + 1;
      while (end < length && IDENTIFIER_PART.test(code[end])) end += 1;
      const word = code.slice(index, end);
      emit(classifyWord(word, keywords, profile.caseInsensitive), index, end);
      index = end;
      continue;
    }

    if (OPERATOR_CHARS.has(char)) {
      let end = index + 1;
      while (end < length && OPERATOR_CHARS.has(code[end])) {
        if (code[end] === '/' && (code[end + 1] === '/' || code[end + 1] === '*')) break;
        end += 1;
      }
      emit('operator', index, end);
      index = end;
      continue;
    }

    if (PUNCTUATION_CHARS.has(char)) {
      emit('punctuation', index, index + 1);
      index += 1;
      continue;
    }

    emit('punctuation', index, index + 1);
    index += 1;
  }

  return tokens;
}

export function tokenizeLines(code: string, language?: string): Token[][] {
  const tokens = tokenize(code, language);
  const lines: Token[][] = [[]];
  for (const token of tokens) {
    const segments = token.text.split('\n');
    segments.forEach((segment, segmentIndex) => {
      if (segmentIndex > 0) {
        lines.push([]);
      }
      const cleaned = segment.endsWith('\r') ? segment.slice(0, -1) : segment;
      if (cleaned.length > 0) {
        lines[lines.length - 1].push({ type: token.type, text: cleaned });
      }
    });
  }
  return lines;
}

export function getLanguageKeywords(language: string): readonly string[] {
  const resolved = resolveLanguage(language);
  const profile = profileFor(resolved?.id ?? language);
  return profile.keywords;
}
