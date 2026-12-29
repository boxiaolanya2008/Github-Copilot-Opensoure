import type { InlineNode } from './types';

const ESCAPABLE = /[\\`*_{}[\]()#+\-.!~>|$]/;
const WORD_CHAR = /[\p{L}\p{N}]/u;

const EMOJI_SHORTCODES: Record<string, string> = {
  smile: '\u{1F604}',
  smiley: '\u{1F603}',
  grin: '\u{1F601}',
  joy: '\u{1F602}',
  wink: '\u{1F609}',
  thinking: '\u{1F914}',
  '+1': '\u{1F44D}',
  thumbsup: '\u{1F44D}',
  '-1': '\u{1F44E}',
  thumbsdown: '\u{1F44E}',
  tada: '\u{1F389}',
  rocket: '\u{1F680}',
  sparkles: '\u{2728}',
  fire: '\u{1F525}',
  heart: '\u{2764}\u{FE0F}',
  eyes: '\u{1F440}',
  clap: '\u{1F44F}',
  warning: '\u{26A0}\u{FE0F}',
  white_check_mark: '\u{2705}',
  heavy_check_mark: '\u{2714}\u{FE0F}',
  x: '\u{274C}',
  bug: '\u{1F41B}',
  bulb: '\u{1F4A1}',
  memo: '\u{1F4DD}',
  book: '\u{1F4D6}',
  lock: '\u{1F512}',
  key: '\u{1F511}',
  star: '\u{2B50}',
  zap: '\u{26A1}',
  check: '\u{2714}\u{FE0F}',
  question: '\u{2753}',
  exclamation: '\u{2757}',
  wave: '\u{1F44B}',
};

function isWordChar(value: string | undefined): boolean {
  return value !== undefined && WORD_CHAR.test(value);
}

export function stripHtmlComments(input: string): string {
  let output = input.replace(/<!--[\s\S]*?-->/g, '');
  const openIndex = output.lastIndexOf('<!--');
  if (openIndex !== -1) output = output.slice(0, openIndex);
  return output;
}

/** Allows relative URLs and http(s), mailto, tel; rejects script-bearing schemes. */
export function sanitizeUrl(raw: string, allowRasterImageData = false): string | null {
  const url = raw.trim();
  if (!url) return null;
  const compact = url.replace(/[\u0000-\u001f\u007f\s]+/g, '');
  const lowered = compact.toLowerCase();
  if (lowered.startsWith('data:')) {
    return allowRasterImageData && /^data:image\/(png|jpe?g|gif|webp);/i.test(compact) ? compact : null;
  }
  const schemeMatch = /^([a-z][a-z0-9+.-]*):/.exec(lowered);
  if (schemeMatch && !/^(https?|mailto|tel)$/.test(schemeMatch[1])) return null;
  return url;
}

function skipCodeSpan(input: string, start: number): number {
  let run = 0;
  while (input[start + run] === '`') run += 1;
  const fence = '`'.repeat(run);
  const close = input.indexOf(fence, start + run);
  if (close === -1) return start + run;
  let after = close + run;
  while (input[after] === '`') after += 1;
  return after;
}

function findClosingDelimiter(input: string, from: number, delim: string, intrawordGuard: boolean): number {
  let index = from;
  const marker = delim[0];
  while (index < input.length) {
    const ch = input[index];
    if (ch === '\\') {
      index += 2;
      continue;
    }
    if (ch === '`') {
      index = skipCodeSpan(input, index);
      continue;
    }
    if (ch === marker) {
      let run = 0;
      while (input[index + run] === marker) run += 1;
      if (run === delim.length && index > from && input[index - 1] !== '\\') {
        const beforeOk = !/\s/.test(input[index - 1]);
        const after = index + run;
        const afterOk = !intrawordGuard || after >= input.length || !isWordChar(input[after]);
        if (beforeOk && afterOk) return index;
      }
      index += run;
      continue;
    }
    index += 1;
  }
  return -1;
}

function parseEmphasisAt(input: string, index: number): { nodes: InlineNode[]; next: number } | null {
  const ch = input[index];
  if (ch !== '*' && ch !== '_' && ch !== '~') return null;
  if (ch === '~' && input[index + 1] !== '~') return null;

  let run = 0;
  while (input[index + run] === ch) run += 1;

  if (ch === '~') {
    const contentStart = index + 2;
    if (contentStart >= input.length || /\s/.test(input[contentStart])) return null;
    const close = findClosingDelimiter(input, contentStart, '~~', false);
    if (close === -1) return null;
    const inner = input.slice(contentStart, close);
    if (!inner.trim()) return null;
    return { nodes: [{ type: 'strike', children: parseInlineText(inner) }], next: close + 2 };
  }

  if (ch === '_' && isWordChar(input[index - 1])) return null;

  const maxRun = Math.min(run, 3);
  for (let length = maxRun; length >= 1; length -= 1) {
    const delimiter = ch.repeat(length);
    const contentStart = index + length;
    if (contentStart >= input.length || /\s/.test(input[contentStart])) continue;
    const close = findClosingDelimiter(input, contentStart, delimiter, ch === '_');
    if (close === -1) continue;
    const inner = input.slice(contentStart, close);
    if (!inner.trim() || /\s$/.test(inner)) continue;
    const children = parseInlineText(inner);
    const next = close + length;
    if (length === 3) {
      return { nodes: [{ type: 'strong', children: [{ type: 'emphasis', children }] }], next };
    }
    if (length === 2) return { nodes: [{ type: 'strong', children }], next };
    return { nodes: [{ type: 'emphasis', children }], next };
  }
  return null;
}

function findClosingBracket(input: string, openIndex: number): number {
  let depth = 0;
  for (let index = openIndex; index < input.length; index += 1) {
    const ch = input[index];
    if (ch === '\\') {
      index += 1;
      continue;
    }
    if (ch === '[') depth += 1;
    else if (ch === ']') {
      depth -= 1;
      if (depth === 0) return index;
    }
  }
  return -1;
}

function findClosingParen(input: string, openIndex: number): number {
  let depth = 0;
  for (let index = openIndex; index < input.length; index += 1) {
    const ch = input[index];
    if (ch === '\\') {
      index += 1;
      continue;
    }
    if (ch === '\n') return -1;
    if (ch === '(') depth += 1;
    else if (ch === ')') {
      depth -= 1;
      if (depth === 0) return index;
    }
  }
  return -1;
}

function unescapeBackslashes(value: string): string {
  return value.replace(/\\([\\`*_{}[\]()#+\-.!~>|$])/g, '$1');
}

function parseLinkTarget(raw: string): { href: string; title?: string } | null {
  const text = raw.trim();
  if (!text) return null;
  let href = '';
  let rest = '';
  if (text.startsWith('<')) {
    const end = text.indexOf('>');
    if (end === -1) return null;
    href = text.slice(1, end);
    rest = text.slice(end + 1).trim();
  } else {
    const match = /^(\S+)(?:\s+([\s\S]+))?$/.exec(text);
    if (!match) return null;
    href = match[1];
    rest = (match[2] ?? '').trim();
  }
  let title: string | undefined;
  if (rest) {
    const quoted = /^(?:"([\s\S]*)"|'([\s\S]*)'|\(([\s\S]*)\))$/.exec(rest);
    if (quoted) title = quoted[1] ?? quoted[2] ?? quoted[3];
  }
  return { href: unescapeBackslashes(href), title };
}

function findClosingMath(input: string, from: number, delimiter: string): number {
  let index = from;
  while (index < input.length) {
    if (input[index] === '\\') {
      index += 2;
      continue;
    }
    if (input.startsWith(delimiter, index)) return index;
    if (delimiter === '$' && input[index] === '\n') {
      const nextBreak = input.indexOf('\n', index + 1);
      if (nextBreak !== -1 && input.slice(index + 1, nextBreak).trim() === '') return -1;
    }
    index += 1;
  }
  return -1;
}

function tryMath(input: string, index: number): { node: InlineNode; next: number } | null {
  const display = input[index + 1] === '$';
  const delimiter = display ? '$$' : '$';
  const contentStart = index + delimiter.length;
  if (contentStart >= input.length) return null;
  if (display) {
    if (!input.slice(contentStart).trim()) return null;
  } else {
    const first = input[contentStart];
    if (/\s/.test(first)) return null;
  }
  const close = findClosingMath(input, contentStart, delimiter);
  if (close === -1 || close === contentStart) return null;
  const tex = input.slice(contentStart, close);
  if (!display) {
    if (/\s$/.test(tex) || !tex.trim()) return null;
    if (/\d/.test(input[close + 1] ?? '')) return null;
  }
  return { node: { type: 'math', value: tex.trim(), display }, next: close + delimiter.length };
}

function tryLinkOrImage(
  input: string,
  index: number,
): { nodes: InlineNode[]; next: number } | null {
  const isImage = input[index] === '!';
  const bracketStart = isImage ? index + 1 : index;
  if (input[bracketStart] !== '[') return null;
  const labelEnd = findClosingBracket(input, bracketStart);
  if (labelEnd === -1 || input[labelEnd + 1] !== '(') return null;
  const targetEnd = findClosingParen(input, labelEnd + 1);
  if (targetEnd === -1) return null;
  const target = parseLinkTarget(input.slice(labelEnd + 2, targetEnd));
  if (!target) return null;
  const label = input.slice(bracketStart + 1, labelEnd);
  if (isImage) {
    const src = sanitizeUrl(target.href, true);
    if (!src) {
      return { nodes: [{ type: 'text', value: input.slice(index, targetEnd + 1) }], next: targetEnd + 1 };
    }
    const alt = stripInlineMarkup(label).trim();
    return { nodes: [{ type: 'image', src, alt, title: target.title }], next: targetEnd + 1 };
  }
  const href = sanitizeUrl(target.href);
  if (!href) {
    return { nodes: [{ type: 'text', value: input.slice(index, targetEnd + 1) }], next: targetEnd + 1 };
  }
  return {
    nodes: [{ type: 'link', href, title: target.title, children: parseInlineText(label) }],
    next: targetEnd + 1,
  };
}

function stripInlineMarkup(value: string): string {
  return value
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/[*_~`]/g, '');
}

function tryAutolink(input: string, index: number): { nodes: InlineNode[]; next: number } | null {
  const slice = input.slice(index);
  const urlMatch = /^<((?:https?:\/\/|mailto:|tel:)[^\s<>]+)>/i.exec(slice);
  if (urlMatch) {
    const href = sanitizeUrl(urlMatch[1]);
    const label = urlMatch[1].replace(/^mailto:/i, '');
    if (!href) return null;
    return {
      nodes: [{ type: 'link', href, children: [{ type: 'text', value: label }] }],
      next: index + urlMatch[0].length,
    };
  }
  const emailMatch = /^<([A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,})>/.exec(slice);
  if (emailMatch) {
    const address = emailMatch[1];
    return {
      nodes: [{ type: 'link', href: `mailto:${address}`, children: [{ type: 'text', value: address }] }],
      next: index + emailMatch[0].length,
    };
  }
  return null;
}

function tryBareUrl(input: string, index: number): { node: InlineNode; next: number } | null {
  const slice = input.slice(index);
  const match = /^https?:\/\/[^\s<>`]+/i.exec(slice);
  if (!match) return null;
  let raw = match[0];
  while (/[.,;:!?'"]$/.test(raw)) raw = raw.slice(0, -1);
  while (raw.endsWith(')') && countChar(raw, '(') < countChar(raw, ')')) raw = raw.slice(0, -1);
  while (raw.endsWith(']') && countChar(raw, '[') < countChar(raw, ']')) raw = raw.slice(0, -1);
  if (!raw || raw.length <= 'https://'.length) return null;
  const previous = input[index - 1];
  if (previous && /[A-Za-z0-9/@]/.test(previous)) return null;
  const href = sanitizeUrl(raw);
  if (!href) return null;
  return {
    node: { type: 'link', href, children: [{ type: 'text', value: raw }] },
    next: index + raw.length,
  };
}

function countChar(value: string, target: string): number {
  let total = 0;
  for (const ch of value) if (ch === target) total += 1;
  return total;
}

function tryEmojiShortcode(input: string, index: number): { node: InlineNode; next: number } | null {
  const match = /^:([a-z0-9_+-]{2,32}):/.exec(input.slice(index));
  if (!match) return null;
  const emoji = EMOJI_SHORTCODES[match[1]];
  if (!emoji) return null;
  return { node: { type: 'text', value: emoji }, next: index + match[0].length };
}

function parseInlineText(input: string): InlineNode[] {
  const nodes: InlineNode[] = [];
  let buffer = '';
  let index = 0;

  const flush = () => {
    if (buffer) {
      nodes.push({ type: 'text', value: buffer });
      buffer = '';
    }
  };

  while (index < input.length) {
    const ch = input[index];

    if (ch === '\\' && index + 1 < input.length && ESCAPABLE.test(input[index + 1])) {
      buffer += input[index + 1];
      index += 2;
      continue;
    }

    if (ch === '\n') {
      if (/ {2,}$/.test(buffer) || input[index - 1] === '\\') {
        buffer = buffer.replace(/[ \t]+$/, '');
        flush();
        nodes.push({ type: 'break' });
      } else {
        buffer = `${buffer.replace(/[ \t]+$/, '')} `;
      }
      index += 1;
      continue;
    }

    if (ch === '`') {
      let run = 0;
      while (input[index + run] === '`') run += 1;
      const fence = '`'.repeat(run);
      let searchFrom = index + run;
      let close = -1;
      while (searchFrom < input.length) {
        const candidate = input.indexOf(fence, searchFrom);
        if (candidate === -1) break;
        const before = input[candidate - 1];
        const after = input[candidate + run];
        if (before !== '`' && after !== '`') {
          close = candidate;
          break;
        }
        searchFrom = candidate + run;
      }
      if (close !== -1) {
        flush();
        let code = input.slice(index + run, close).replace(/\n/g, ' ');
        if (code.length > 1 && code.startsWith(' ') && code.endsWith(' ') && code.trim()) {
          code = code.slice(1, -1);
        }
        nodes.push({ type: 'code', value: code });
        index = close + run;
        continue;
      }
      buffer += fence;
      index += run;
      continue;
    }

    if (ch === '$') {
      const math = tryMath(input, index);
      if (math) {
        flush();
        nodes.push(math.node);
        index = math.next;
        continue;
      }
      buffer += ch;
      index += 1;
      continue;
    }

    if (ch === '!' || ch === '[') {
      const link = tryLinkOrImage(input, index);
      if (link) {
        flush();
        nodes.push(...link.nodes);
        index = link.next;
        continue;
      }
      buffer += ch;
      index += 1;
      continue;
    }

    if (ch === '<') {
      const auto = tryAutolink(input, index);
      if (auto) {
        flush();
        nodes.push(...auto.nodes);
        index = auto.next;
        continue;
      }
      buffer += ch;
      index += 1;
      continue;
    }

    if (ch === 'h' || ch === 'H') {
      const url = tryBareUrl(input, index);
      if (url) {
        flush();
        nodes.push(url.node);
        index = url.next;
        continue;
      }
      buffer += ch;
      index += 1;
      continue;
    }

    if (ch === ':') {
      const emoji = tryEmojiShortcode(input, index);
      if (emoji) {
        flush();
        nodes.push(emoji.node);
        index = emoji.next;
        continue;
      }
      buffer += ch;
      index += 1;
      continue;
    }

    if (ch === '*' || ch === '_' || ch === '~') {
      const emphasis = parseEmphasisAt(input, index);
      if (emphasis) {
        flush();
        nodes.push(...emphasis.nodes);
        index = emphasis.next;
        continue;
      }
      buffer += ch;
      index += 1;
      continue;
    }

    buffer += ch;
    index += 1;
  }

  flush();
  return nodes;
}

export function parseInline(source: string): InlineNode[] {
  return parseInlineText(stripHtmlComments(source));
}
