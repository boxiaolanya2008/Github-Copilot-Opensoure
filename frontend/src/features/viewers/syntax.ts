export type CodeTokenKind = 'plain' | 'keyword' | 'string' | 'comment' | 'number' | 'literal';

export interface CodeToken {
  kind: CodeTokenKind;
  text: string;
}

interface SyntaxProfile {
  keywords: ReadonlySet<string>;
  literals: ReadonlySet<string>;
  lineComments: readonly string[];
  blockComment: readonly [string, string] | null;
  stringQuotes: readonly string[];
}

const words = (source: string): ReadonlySet<string> => new Set(source.split(/\s+/).filter(Boolean));

const COMMON_LITERALS = words('true false null undefined NaN Infinity');

const C_LIKE_KEYWORDS = words(`
  abstract as async await break case catch class const continue debugger default delete do else enum export extends
  finally for from function get if implements import in instanceof interface keyof let namespace new of private
  protected public readonly return satisfies set static super switch this throw try type typeof var void while with
  yield declare module require
`);

const C_LIKE_PROFILE: SyntaxProfile = {
  keywords: C_LIKE_KEYWORDS,
  literals: COMMON_LITERALS,
  lineComments: ['//'],
  blockComment: ['/*', '*/'],
  stringQuotes: ['"', "'", '`'],
};

const PYTHON_PROFILE: SyntaxProfile = {
  keywords: words(`
    and as assert async await break class continue def del elif else except finally for from global if import in
    is lambda nonlocal not or pass raise return try while with yield match case
  `),
  literals: words('True False None'),
  lineComments: ['#'],
  blockComment: null,
  stringQuotes: ['"', "'"],
};

const JSON_PROFILE: SyntaxProfile = {
  keywords: new Set(),
  literals: words('true false null'),
  lineComments: [],
  blockComment: null,
  stringQuotes: ['"'],
};

const CSS_PROFILE: SyntaxProfile = {
  keywords: words('@media @import @keyframes @font-face @supports @layer @container'),
  literals: COMMON_LITERALS,
  lineComments: [],
  blockComment: ['/*', '*/'],
  stringQuotes: ['"', "'"],
};

const HTML_PROFILE: SyntaxProfile = {
  keywords: new Set(),
  literals: COMMON_LITERALS,
  lineComments: [],
  blockComment: ['<!--', '-->'],
  stringQuotes: ['"', "'"],
};

const SHELL_PROFILE: SyntaxProfile = {
  keywords: words(`
    if then else elif fi for in do done while until case esac function return export local readonly declare set
    unset source alias cd echo exit trap shift
  `),
  literals: COMMON_LITERALS,
  lineComments: ['#'],
  blockComment: null,
  stringQuotes: ['"', "'"],
};

const GO_PROFILE: SyntaxProfile = {
  keywords: words(`
    break case chan const continue default defer else fallthrough for func go goto if import interface map package
    range return select struct switch type var
  `),
  literals: words('true false nil iota'),
  lineComments: ['//'],
  blockComment: ['/*', '*/'],
  stringQuotes: ['"', "'", '`'],
};

const RUST_PROFILE: SyntaxProfile = {
  keywords: words(`
    as async await break const continue crate dyn else enum extern fn for if impl in let loop match mod move mut
    pub ref return self Self static struct super trait type unsafe use where while
  `),
  literals: words('true false None Some Ok Err'),
  lineComments: ['//'],
  blockComment: ['/*', '*/'],
  stringQuotes: ['"'],
};

const JAVA_PROFILE: SyntaxProfile = {
  keywords: words(`
    abstract assert break case catch class const continue default do else enum extends final finally for goto if
    implements import instanceof interface native new package private protected public return static strictfp super
    switch synchronized this throw throws transient try volatile while var record sealed permits
  `),
  literals: words('true false null'),
  lineComments: ['//'],
  blockComment: ['/*', '*/'],
  stringQuotes: ['"', "'"],
};

const CSHARP_PROFILE: SyntaxProfile = {
  keywords: words(`
    abstract as async await base break case catch checked class const continue default delegate do else enum event
    explicit extern finally fixed for foreach goto if implicit in interface internal is lock namespace new operator
    out override params private protected public readonly ref return sealed sizeof stackalloc static struct switch
    this throw try typeof unchecked unsafe using var virtual void volatile while record init get set
  `),
  literals: words('true false null'),
  lineComments: ['//'],
  blockComment: ['/*', '*/'],
  stringQuotes: ['"', "'"],
};

const CPP_PROFILE: SyntaxProfile = {
  keywords: words(`
    alignas alignof auto bool break case catch char class const constexpr continue default delete do double else
    enum explicit export extern float for friend goto if inline int long namespace new noexcept operator private
    protected public return short signed sizeof static struct switch template this throw try typedef typename
    union unsigned using virtual void volatile while include define ifdef ifndef endif pragma
  `),
  literals: words('true false nullptr NULL'),
  lineComments: ['//'],
  blockComment: ['/*', '*/'],
  stringQuotes: ['"', "'"],
};

const RUBY_PROFILE: SyntaxProfile = {
  keywords: words(`
    alias and begin break case class def defined do else elsif end ensure false for if in module next nil not or
    redo rescue retry return self super then true undef unless until when while yield require
  `),
  literals: words('true false nil'),
  lineComments: ['#'],
  blockComment: null,
  stringQuotes: ['"', "'"],
};

const PHP_PROFILE: SyntaxProfile = {
  keywords: words(`
    abstract and array as break callable case catch class clone const continue declare default do echo else elseif
    empty enddeclare endfor endforeach endif endswitch endwhile enum extends final finally fn for foreach function
    global goto if implements include include_once instanceof insteadof interface isset list match namespace new or
    print private protected public readonly require require_once return static switch throw trait try unset use var
    while xor yield
  `),
  literals: words('true false null TRUE FALSE NULL'),
  lineComments: ['//', '#'],
  blockComment: ['/*', '*/'],
  stringQuotes: ['"', "'"],
};

const SQL_PROFILE: SyntaxProfile = {
  keywords: words(`
    select from where insert into values update set delete create table alter drop index view join left right inner
    outer full on group by order having limit offset union all distinct as and or not null is in like between case
    when then else end primary key foreign references default constraint unique check exists
  `),
  literals: words('true false null'),
  lineComments: ['--'],
  blockComment: ['/*', '*/'],
  stringQuotes: ["'", '"'],
};

const HASH_COMMENT_PROFILE: SyntaxProfile = {
  keywords: new Set(),
  literals: COMMON_LITERALS,
  lineComments: ['#'],
  blockComment: null,
  stringQuotes: ['"', "'"],
};

const DOCKERFILE_PROFILE: SyntaxProfile = {
  keywords: words('FROM RUN CMD LABEL EXPOSE ENV ADD COPY ENTRYPOINT VOLUME USER WORKDIR ARG ONBUILD STOPSIGNAL HEALTHCHECK SHELL'),
  literals: COMMON_LITERALS,
  lineComments: ['#'],
  blockComment: null,
  stringQuotes: ['"', "'"],
};

const MAKEFILE_PROFILE: SyntaxProfile = {
  keywords: words('include define endef ifeq ifneq ifdef ifndef else endif export override'),
  literals: COMMON_LITERALS,
  lineComments: ['#'],
  blockComment: null,
  stringQuotes: ['"', "'"],
};

const PLAIN_PROFILE: SyntaxProfile = {
  keywords: new Set(),
  literals: new Set(),
  lineComments: [],
  blockComment: null,
  stringQuotes: [],
};

const PROFILES: Record<string, SyntaxProfile> = {
  typescript: C_LIKE_PROFILE,
  javascript: C_LIKE_PROFILE,
  kotlin: JAVA_PROFILE,
  python: PYTHON_PROFILE,
  json: JSON_PROFILE,
  css: CSS_PROFILE,
  html: HTML_PROFILE,
  shell: SHELL_PROFILE,
  go: GO_PROFILE,
  rust: RUST_PROFILE,
  java: JAVA_PROFILE,
  csharp: CSHARP_PROFILE,
  cpp: CPP_PROFILE,
  ruby: RUBY_PROFILE,
  php: PHP_PROFILE,
  sql: SQL_PROFILE,
  yaml: HASH_COMMENT_PROFILE,
  toml: HASH_COMMENT_PROFILE,
  properties: HASH_COMMENT_PROFILE,
  dockerfile: DOCKERFILE_PROFILE,
  makefile: MAKEFILE_PROFILE,
  markdown: PLAIN_PROFILE,
  plaintext: PLAIN_PROFILE,
};

const LANGUAGE_ALIASES: Record<string, string> = {
  ts: 'typescript',
  tsx: 'typescript',
  js: 'javascript',
  jsx: 'javascript',
  mjs: 'javascript',
  cjs: 'javascript',
  py: 'python',
  sh: 'shell',
  bash: 'shell',
  zsh: 'shell',
  rs: 'rust',
  cs: 'csharp',
  'c++': 'cpp',
  c: 'cpp',
  h: 'cpp',
  htm: 'html',
  xml: 'html',
  yml: 'yaml',
  scss: 'css',
  less: 'css',
  md: 'markdown',
  rb: 'ruby',
  kt: 'kotlin',
  text: 'plaintext',
  txt: 'plaintext',
};

const profileCache = new Map<string, SyntaxProfile>();

export function getSyntaxProfile(language: string): SyntaxProfile {
  const normalized = language.trim().toLowerCase();
  const key = LANGUAGE_ALIASES[normalized] ?? normalized;
  const cached = profileCache.get(key);
  if (cached) return cached;
  const profile = PROFILES[key] ?? PLAIN_PROFILE;
  profileCache.set(key, profile);
  return profile;
}

const NUMBER_PATTERN = /^(?:0[xX][0-9a-fA-F_]+|0[bB][01_]+|0[oO][0-7_]+|\d[\d_]*(?:\.\d[\d_]*)?(?:[eE][+-]?\d+)?)/;

function isIdentifierStart(char: string): boolean {
  return /[A-Za-z_$]/.test(char);
}

function isIdentifierPart(char: string): boolean {
  return /[A-Za-z0-9_$]/.test(char);
}

export function tokenizeCode(source: string, language: string): CodeToken[][] {
  const profile = getSyntaxProfile(language);
  const lines: CodeToken[][] = [[]];

  const append = (kind: CodeTokenKind, text: string): void => {
    if (!text) return;
    const parts = text.split('\n');
    parts.forEach((part, index) => {
      if (index > 0) lines.push([]);
      if (!part) return;
      const currentLine = lines[lines.length - 1];
      const previous = currentLine[currentLine.length - 1];
      if (previous && previous.kind === kind) previous.text += part;
      else currentLine.push({ kind, text: part });
    });
  };

  const text = source.replace(/\r\n?/g, '\n');
  let cursor = 0;

  while (cursor < text.length) {
    const char = text[cursor];

    if (char === '\n') {
      lines.push([]);
      cursor += 1;
      continue;
    }

    if (profile.blockComment) {
      const [open, close] = profile.blockComment;
      if (text.startsWith(open, cursor)) {
        const end = text.indexOf(close, cursor + open.length);
        const stop = end === -1 ? text.length : end + close.length;
        append('comment', text.slice(cursor, stop));
        cursor = stop;
        continue;
      }
    }

    let matchedLineComment = '';
    for (const marker of profile.lineComments) {
      if (text.startsWith(marker, cursor) && marker.length > matchedLineComment.length) matchedLineComment = marker;
    }
    if (matchedLineComment) {
      const end = text.indexOf('\n', cursor);
      const stop = end === -1 ? text.length : end;
      append('comment', text.slice(cursor, stop));
      cursor = stop;
      continue;
    }

    if (profile.stringQuotes.includes(char)) {
      let scan = cursor + 1;
      let stop = text.length;
      while (scan < text.length) {
        const current = text[scan];
        if (current === '\\') {
          scan += 2;
          continue;
        }
        if (current === char) {
          stop = scan + 1;
          break;
        }
        if (current === '\n' && char !== '`') {
          stop = scan;
          break;
        }
        scan += 1;
      }
      append('string', text.slice(cursor, Math.min(stop, text.length)));
      cursor = Math.min(stop, text.length);
      continue;
    }

    if (/\d/.test(char) && (cursor === 0 || !isIdentifierPart(text[cursor - 1]))) {
      const match = NUMBER_PATTERN.exec(text.slice(cursor));
      if (match) {
        append('number', match[0]);
        cursor += match[0].length;
        continue;
      }
    }

    if (isIdentifierStart(char)) {
      let scan = cursor + 1;
      while (scan < text.length && isIdentifierPart(text[scan])) scan += 1;
      const word = text.slice(cursor, scan);
      if (profile.keywords.has(word)) append('keyword', word);
      else if (profile.literals.has(word)) append('literal', word);
      else append('plain', word);
      cursor = scan;
      continue;
    }

    append('plain', char);
    cursor += 1;
  }

  return lines;
}
