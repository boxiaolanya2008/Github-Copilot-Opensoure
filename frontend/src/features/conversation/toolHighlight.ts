export type SyntaxTokenType =
  | 'plain'
  | 'punctuation'
  | 'comment'
  | 'keyword'
  | 'string'
  | 'number'
  | 'constant'
  | 'type'
  | 'function'
  | 'tag'
  | 'property'
  | 'variable'
  | 'operator'
  | 'regexp'
  | 'invalid'
  | 'diff-add'
  | 'diff-del'
  | 'diff-hunk';

export interface SyntaxToken {
  type: string;
  text: string;
}

interface Rule {
  type: SyntaxTokenType;
  re: RegExp;
}

const TOKEN_CLASS: Record<string, string> = {
  plain: 'tok-plain',
  punctuation: 'tok-punctuation',
  comment: 'tok-comment',
  keyword: 'tok-keyword',
  string: 'tok-string',
  number: 'tok-number',
  constant: 'tok-number',
  type: 'tok-type',
  function: 'tok-function',
  tag: 'tok-tag',
  property: 'tok-property',
  variable: 'tok-property',
  operator: 'tok-operator',
  regexp: 'tok-regexp',
  invalid: 'tok-invalid',
  'diff-add': 'tok-diff-add',
  'diff-del': 'tok-diff-del',
  'diff-hunk': 'tok-diff-hunk',
};

// Original bundle syntax tokens are CSS variables set by shikiTheme / github-theme:
// --syntax-color-{comment,keyword,string,constant,entity,tag,variable,regexp,invalid,diff-hunk}.
// Diff tokens reuse the diffBlob sign colors from diffRenderShared.
const TOKEN_COLOR_VAR: Record<string, string> = {
  comment: '--syntax-color-comment',
  keyword: '--syntax-color-keyword',
  string: '--syntax-color-string',
  number: '--syntax-color-constant',
  constant: '--syntax-color-constant',
  type: '--syntax-color-entity',
  function: '--syntax-color-entity',
  tag: '--syntax-color-tag',
  property: '--syntax-color-variable',
  variable: '--syntax-color-variable',
  operator: '--syntax-color-keyword',
  regexp: '--syntax-color-regexp',
  invalid: '--syntax-color-invalid',
  'diff-add': '--text-color-diffBlob-addSign',
  'diff-del': '--text-color-diffBlob-delSign',
  'diff-hunk': '--syntax-color-diff-hunk',
};

export function tokenClassName(type: string): string {
  return TOKEN_CLASS[type] ?? 'tok-plain';
}

export function tokenColorVar(type: string): string | null {
  return TOKEN_COLOR_VAR[type] ?? null;
}

function rule(type: SyntaxTokenType, source: string, flags = ''): Rule {
  return { type, re: new RegExp(source, `y${flags}`) };
}

function pushToken(tokens: SyntaxToken[], type: string, text: string): void {
  if (!text) return;
  const previous = tokens[tokens.length - 1];
  if (previous && previous.type === type) {
    previous.text += text;
    return;
  }
  tokens.push({ type, text });
}

function scanRules(code: string, rules: Rule[]): SyntaxToken[] {
  const tokens: SyntaxToken[] = [];
  let pos = 0;
  while (pos < code.length) {
    let matched = false;
    for (const current of rules) {
      current.re.lastIndex = pos;
      const match = current.re.exec(code);
      if (match && match[0].length > 0) {
        pushToken(tokens, current.type, match[0]);
        pos += match[0].length;
        matched = true;
        break;
      }
    }
    if (!matched) {
      pushToken(tokens, 'plain', code[pos] ?? '');
      pos += 1;
    }
  }
  return tokens;
}

const TS_KEYWORDS =
  'import|export|from|default|const|let|var|function|return|if|else|for|while|do|switch|case|break|continue|new|class|extends|implements|interface|type|enum|async|await|try|catch|finally|throw|typeof|instanceof|in|of|this|super|null|undefined|true|false|void|delete|yield|as|is|keyof|readonly|public|private|protected|static|declare|namespace|module|satisfies';

function tsRules(jsx: boolean): Rule[] {
  const rules: Rule[] = [
    rule('comment', '\\/\\/[^\\n]*|\\/\\*[\\s\\S]*?(?:\\*\\/|$)'),
  ];
  if (jsx) rules.push(rule('tag', '<\\/?[A-Za-z][\\w.:-]*|\\/?>'));
  rules.push(
    rule('string', '"(?:\\\\[\\s\\S]|[^"\\\\\\n])*"|\'(?:\\\\[\\s\\S]|[^\'\\\\\\n])*\'|`(?:\\\\[\\s\\S]|[^`\\\\])*`'),
    rule('keyword', `(?:${TS_KEYWORDS})\\b`),
    rule('type', '\\b(?:string|number|boolean|any|unknown|never|object|symbol|bigint)\\b'),
    rule('function', '[A-Za-z_$][\\w$]*(?=\\s*\\()'),
    rule('type', '[A-Z][\\w$]*'),
    rule('plain', '[A-Za-z_$][\\w$]*'),
    rule('number', '(?:0[xX][\\da-fA-F_]+|0[bB][01_]+|0[oO][0-7_]+|\\d[\\d_]*(?:\\.\\d[\\d_]*)?(?:[eE][+-]?\\d+)?n?)'),
    rule('operator', '[+\\-*/%=<>!&|^~?:]+'),
    rule('punctuation', '[{}()\\[\\];,.]'),
    rule('plain', '\\s+'),
    rule('plain', '[\\s\\S]'),
  );
  return rules;
}

const BASH_KEYWORDS =
  'if|then|else|elif|fi|for|while|until|do|done|case|esac|in|function|return|exit|export|local|readonly|source|alias|unset|set|trap|shift|break|continue|select|time|eval|exec|declare|typeset';
const BASH_BUILTINS =
  'echo|printf|cd|pwd|ls|cat|grep|egrep|fgrep|sed|awk|find|mkdir|rmdir|rm|cp|mv|chmod|chown|chgrp|curl|wget|git|npm|npx|node|python|python3|tar|zip|unzip|touch|head|tail|sort|uniq|wc|cut|tr|xargs|sudo|apt|apt-get|brew|docker|kubectl|chmod|ln|read|test|kill|ps|df|du|env|which|date|sleep|basename|dirname';

const BASH_RULES: Rule[] = [
  rule('comment', '#[^\\n]*'),
  rule('string', '"(?:\\\\[\\s\\S]|[^"\\\\])*"|\'[^\']*\'|\\$\'(?:\\\\[\\s\\S]|[^\'\\\\])*\'|`[^`]*`'),
  rule('variable', '\\$\\{[^}\\n]*\\}|\\$\\([^)\\n]*\\)|\\$[A-Za-z_][A-Za-z0-9_]*|\\$[0-9@#?*!$-]'),
  rule('keyword', `(?:${BASH_KEYWORDS})\\b`),
  rule('function', `(?:${BASH_BUILTINS})\\b`),
  rule('number', '\\b\\d+\\b'),
  rule('constant', '--?[A-Za-z][\\w-]*(?=[\\s=|&;)]|$)'),
  rule('operator', '\\|\\||&&|>>|<<|[|&;<>()]'),
  rule('punctuation', '[{}\\[\\]=,+.!~]'),
  rule('plain', '[A-Za-z_][\\w-]*'),
  rule('plain', '\\s+'),
  rule('plain', '[\\s\\S]'),
];

const POWERSHELL_KEYWORDS =
  'if|else|elseif|switch|foreach|for|while|do|until|function|filter|param|return|break|continue|exit|throw|try|catch|finally|trap|begin|process|end|class|enum|using|workflow|in|not|and|or';
const POWERSHELL_OPERATORS =
  'eq|ne|lt|gt|le|ge|like|notlike|match|notmatch|contains|notcontains|in|notin|replace|split|join|and|or|not|xor|is|isnot|as|band|bor|bnot|bxor|shl|shr';

const POWERSHELL_RULES: Rule[] = [
  rule('comment', '<#[\\s\\S]*?(?:#>|$)|#[^\\n]*'),
  rule('string', '"(?:`[\\s\\S]|""|[^"])*"|\'(?:\'\'|[^\'])*\''),
  rule('variable', '\\$(?:\\{[^}\\n]*\\}|[A-Za-z_][\\w]*|[?$^_])'),
  rule('type', '\\[[A-Za-z_][\\w.\\[\\]]*\\]'),
  rule('keyword', `(?:${POWERSHELL_KEYWORDS})\\b`, 'i'),
  rule('operator', `-(?:${POWERSHELL_OPERATORS})\\b`, 'i'),
  rule('function', '[A-Za-z]+-[A-Za-z][A-Za-z0-9]*\\b'),
  rule('property', '-[A-Za-z_][\\w]*'),
  rule('number', '\\b\\d+(?:\\.\\d+)?\\b'),
  rule('operator', '[-+*/%=!<>&|^~?:.]+'),
  rule('punctuation', '[{}()\\[\\];,]'),
  rule('plain', '[A-Za-z_][\\w]*'),
  rule('plain', '\\s+'),
  rule('plain', '[\\s\\S]'),
];

const JSON_RULES: Rule[] = [
  rule('property', '"(?:\\\\.|[^"\\\\])*"(?=\\s*:)'),
  rule('string', '"(?:\\\\.|[^"\\\\\\n])*"'),
  rule('number', '-?\\d+(?:\\.\\d+)?(?:[eE][+-]?\\d+)?'),
  rule('constant', '\\b(?:true|false|null)\\b'),
  rule('punctuation', '[{}\\[\\]:,]'),
  rule('plain', '\\s+'),
  rule('plain', '[\\s\\S]'),
];

const HTML_RULES: Rule[] = [
  rule('comment', '<!--[\\s\\S]*?(?:-->|$)'),
  rule('keyword', '<!DOCTYPE[^>]*>', 'i'),
  rule('string', '<!\\[CDATA\\[[\\s\\S]*?(?:\\]\\]>|$)'),
  rule('tag', '<\\/?[A-Za-z][\\w:.-]*|\\/?>'),
  rule('property', '[A-Za-z_:][\\w:.-]*(?=\\s*=)'),
  rule('string', '"(?:\\\\.|[^"\\\\\\n])*"|\'(?:\\\\.|[^\'\\\\\\n])*\'|`(?:\\\\.|[^`\\\\])*`'),
  rule('constant', '&[A-Za-z#][\\w#]*;'),
  rule('operator', '[=<>]'),
  rule('plain', '\\s+'),
  rule('plain', '[\\s\\S]'),
];

const CSS_RULES: Rule[] = [
  rule('comment', '\\/\\*[\\s\\S]*?(?:\\*\\/|$)'),
  rule('string', '"(?:\\\\.|[^"\\\\\\n])*"|\'(?:\\\\.|[^\'\\\\\\n])*\'|`(?:\\\\.|[^`\\\\])*`'),
  rule('keyword', '@[A-Za-z-]+'),
  rule('keyword', '!important\\b'),
  rule('property', '(?:--)?[-A-Za-z][\\w-]*(?=\\s*:)'),
  rule('constant', '#[\\da-fA-F]{3,8}\\b'),
  rule('tag', '::?[A-Za-z-][\\w-]*'),
  rule('tag', '\\.[A-Za-z_-][\\w-]*|#[A-Za-z_-][\\w-]*'),
  rule('function', '[-A-Za-z]+(?=\\()'),
  rule('number', '-?\\d+(?:\\.\\d+)?(?:%|px|em|rem|vh|vw|vmin|vmax|ch|ex|pt|pc|cm|mm|in|deg|rad|grad|turn|ms|s|fr|dvh|svh|lvh)?'),
  rule('punctuation', '[{}()\\[\\]:;,>+~]'),
  rule('operator', '[*=/|]'),
  rule('plain', '[-A-Za-z_][\\w-]*'),
  rule('plain', '\\s+'),
  rule('plain', '[\\s\\S]'),
];

const MARKDOWN_INLINE_RULES: Rule[] = [
  rule('string', '`[^`]*`'),
  rule('type', '!?\\[[^\\]\\n]*\\]\\([^)\\n]*\\)'),
  rule('type', '\\*\\*[^*\\n]+\\*\\*|__[^_\\n]+__'),
  rule('type', '\\*[^*\\n]+\\*|_[^_\\n]+_'),
  rule('comment', '~~[^~\\n]+~~'),
  rule('plain', '[\\s\\S]'),
];

function tokenizeMarkdown(code: string): SyntaxToken[] {
  const tokens: SyntaxToken[] = [];
  const lines = code.split('\n');
  let fenced = false;
  lines.forEach((line, index) => {
    if (index > 0) pushToken(tokens, 'plain', '\n');
    if (/^\s*(?:```|~~~)/.test(line)) {
      pushToken(tokens, 'string', line);
      fenced = !fenced;
      return;
    }
    if (fenced) {
      pushToken(tokens, 'string', line);
      return;
    }
    if (/^\s{0,3}#{1,6}(?:\s|$)/.test(line)) {
      pushToken(tokens, 'keyword', line);
      return;
    }
    if (/^\s*(?:[-*+]|\d+[.)])\s+/.test(line)) {
      const marker = /^\s*(?:[-*+]|\d+[.)])\s+/.exec(line)?.[0] ?? '';
      pushToken(tokens, 'punctuation', marker);
      for (const token of scanRules(line.slice(marker.length), MARKDOWN_INLINE_RULES)) {
        pushToken(tokens, token.type, token.text);
      }
      return;
    }
    const quote = /^\s{0,3}>\s?/.exec(line);
    if (quote) {
      pushToken(tokens, 'comment', quote[0]);
      for (const token of scanRules(line.slice(quote[0].length), MARKDOWN_INLINE_RULES)) {
        pushToken(tokens, token.type, token.text);
      }
      return;
    }
    if (/^\s*(?:-{3,}|\*{3,}|_{3,})\s*$/.test(line)) {
      pushToken(tokens, 'punctuation', line);
      return;
    }
    for (const token of scanRules(line, MARKDOWN_INLINE_RULES)) {
      pushToken(tokens, token.type, token.text);
    }
  });
  return tokens;
}

function tokenizeDiff(code: string): SyntaxToken[] {
  const tokens: SyntaxToken[] = [];
  code.split('\n').forEach((line, index) => {
    if (index > 0) pushToken(tokens, 'plain', '\n');
    if (/^\+/.test(line)) {
      pushToken(tokens, 'diff-add', '+');
      pushToken(tokens, 'plain', line.slice(1));
    } else if (/^-/.test(line)) {
      pushToken(tokens, 'diff-del', '-');
      pushToken(tokens, 'plain', line.slice(1));
    } else if (/^@@/.test(line)) {
      pushToken(tokens, 'diff-hunk', line);
    } else {
      pushToken(tokens, 'plain', line);
    }
  });
  return tokens;
}

type CanonicalLanguage = 'ts' | 'tsx' | 'bash' | 'powershell' | 'json' | 'html' | 'css' | 'markdown' | 'diff' | 'plaintext';

export function normalizeLanguage(language: string | undefined): CanonicalLanguage {
  const raw = (language ?? '').trim().toLowerCase().replace(/^language-/, '').replace(/^\./, '');
  switch (raw) {
    case 'ts':
    case 'typescript':
    case 'mts':
    case 'cts':
      return 'ts';
    case 'tsx':
      return 'tsx';
    case 'js':
    case 'javascript':
    case 'mjs':
    case 'cjs':
      return 'ts';
    case 'jsx':
      return 'tsx';
    case 'bash':
    case 'sh':
    case 'shell':
    case 'zsh':
    case 'shellscript':
    case 'console':
      return 'bash';
    case 'powershell':
    case 'ps1':
    case 'pwsh':
    case 'psm1':
    case 'psd1':
      return 'powershell';
    case 'json':
    case 'jsonc':
    case 'json5':
      return 'json';
    case 'html':
    case 'htm':
    case 'xml':
    case 'svg':
    case 'xhtml':
    case 'vue':
      return 'html';
    case 'css':
    case 'scss':
    case 'less':
      return 'css';
    case 'markdown':
    case 'md':
    case 'mdx':
      return 'markdown';
    case 'diff':
    case 'patch':
      return 'diff';
    default:
      return 'plaintext';
  }
}

export function tokenizeCode(code: string, language: string): Array<{ type: string; text: string }> {
  if (!code) return [];
  const canonical = normalizeLanguage(language);
  switch (canonical) {
    case 'ts':
      return scanRules(code, tsRules(false));
    case 'tsx':
      return scanRules(code, tsRules(true));
    case 'bash':
      return scanRules(code, BASH_RULES);
    case 'powershell':
      return scanRules(code, POWERSHELL_RULES);
    case 'json':
      return scanRules(code, JSON_RULES);
    case 'html':
      return scanRules(code, HTML_RULES);
    case 'css':
      return scanRules(code, CSS_RULES);
    case 'markdown':
      return tokenizeMarkdown(code);
    case 'diff':
      return tokenizeDiff(code);
    default:
      return [{ type: 'plain', text: code }];
  }
}
