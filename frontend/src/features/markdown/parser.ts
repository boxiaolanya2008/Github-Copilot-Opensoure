export type InlineNode =
  | { type: 'text'; text: string }
  | { type: 'strong'; children: InlineNode[] }
  | { type: 'emphasis'; children: InlineNode[] }
  | { type: 'delete'; children: InlineNode[] }
  | { type: 'code'; text: string }
  | { type: 'link'; href: string; title?: string; children: InlineNode[] }
  | { type: 'image'; src: string; alt: string; title?: string }
  | { type: 'break' }
  | { type: 'math'; text: string; display: boolean };

export type TableAlign = 'left' | 'center' | 'right' | null;

export interface ListItemNode {
  children: BlockNode[];
  checked?: boolean;
  tight?: boolean;
}

export type BlockNode =
  | { type: 'heading'; depth: 1 | 2 | 3 | 4 | 5 | 6; children: InlineNode[] }
  | { type: 'paragraph'; children: InlineNode[] }
  | { type: 'code'; language?: string; code: string }
  | { type: 'blockquote'; children: BlockNode[] }
  | { type: 'list'; ordered: boolean; start: number; items: ListItemNode[] }
  | { type: 'table'; align: TableAlign[]; head: InlineNode[][]; rows: InlineNode[][][] }
  | { type: 'hr' }
  | { type: 'math'; text: string };

const FENCE_RE = /^ {0,3}(`{3,}|~{3,})(.*)$/;
const HEADING_RE = /^ {0,3}(#{1,6})(?:[ \t]+|$)(.*?)[ \t]*#*[ \t]*$/;
const HR_RE = /^ {0,3}([-*_])(?:[ \t]*\1){2,}[ \t]*$/;
const UL_RE = /^( {0,3})([-*+])[ \t]+(.*)$/;
const OL_RE = /^( {0,3})(\d{1,9})[.)][ \t]+(.*)$/;
const QUOTE_RE = /^ {0,3}>[ ]?(.*)$/;
const TABLE_DELIM_RE = /^[ \t]*\|?[ \t]*:?-{1,}:?[ \t]*(?:\|[ \t]*:?-{1,}:?[ \t]*)+\|?[ \t]*$/;

function isBlank(line: string): boolean {
  return line.trim() === '';
}

function indentOf(line: string): number {
  let n = 0;
  while (n < line.length && line[n] === ' ') n += 1;
  return n;
}

function startsBlock(lines: string[], index: number): boolean {
  const line = lines[index];
  if (isBlank(line)) return true;
  if (FENCE_RE.test(line)) return true;
  if (HEADING_RE.test(line)) return true;
  if (HR_RE.test(line)) return true;
  if (QUOTE_RE.test(line)) return true;
  if (UL_RE.test(line) || OL_RE.test(line)) return true;
  if (line.trim().startsWith('$$')) return true;
  if (line.includes('|') && index + 1 < lines.length && TABLE_DELIM_RE.test(lines[index + 1])) return true;
  return false;
}

function splitTableRow(line: string): string[] {
  let row = line.trim();
  if (row.startsWith('|')) row = row.slice(1);
  if (row.endsWith('|') && !row.endsWith('\\|')) row = row.slice(0, -1);
  const cells: string[] = [];
  let current = '';
  for (let i = 0; i < row.length; i += 1) {
    const ch = row[i];
    if (ch === '\\' && row[i + 1] === '|') {
      current += '|';
      i += 1;
    } else if (ch === '|') {
      cells.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  cells.push(current.trim());
  return cells;
}

function parseAlignments(line: string): TableAlign[] {
  return splitTableRow(line).map((cell) => {
    const trimmed = cell.trim();
    const left = trimmed.startsWith(':');
    const right = trimmed.endsWith(':');
    if (left && right) return 'center';
    if (right) return 'right';
    if (left) return 'left';
    return null;
  });
}

function parseList(lines: string[], start: number, ordered: boolean): { node: BlockNode; next: number } {
  const first = lines[start];
  const baseIndent = indentOf(first);
  const items: ListItemNode[] = [];
  let firstStart = 1;
  let index = start;
  let loose = false;

  while (index < lines.length) {
    const line = lines[index];
    if (isBlank(line)) {
      let lookahead = index + 1;
      while (lookahead < lines.length && isBlank(lines[lookahead])) lookahead += 1;
      if (lookahead >= lines.length) break;
      const nextLine = lines[lookahead];
      const nextIndent = indentOf(nextLine);
      const nextUl = UL_RE.exec(nextLine);
      const nextOl = OL_RE.exec(nextLine);
      if ((nextUl || nextOl) && nextIndent === baseIndent) {
        loose = true;
        index = lookahead;
        continue;
      }
      if (nextIndent > baseIndent) {
        loose = true;
        index = lookahead;
        continue;
      }
      break;
    }

    const indent = indentOf(line);
    if (indent < baseIndent) break;
    const ul = UL_RE.exec(line);
    const ol = OL_RE.exec(line);
    const marker = ordered ? ol : ul;
    if (indent === baseIndent) {
      if (!marker) break;
      if (ordered && ol && items.length === 0) firstStart = Number(ol[2]);
      const rest = ordered ? ol![3] : ul![3];
      const itemLines: string[] = [rest];
      const contentIndent = indent + (ordered ? ol![2].length + 2 : 2);
      let itemBlank = false;
      index += 1;
      while (index < lines.length) {
        const inner = lines[index];
        if (isBlank(inner)) {
          let lookahead = index + 1;
          while (lookahead < lines.length && isBlank(lines[lookahead])) lookahead += 1;
          if (lookahead < lines.length && indentOf(lines[lookahead]) > baseIndent) {
            for (let k = index; k < lookahead; k += 1) itemLines.push('');
            itemBlank = true;
            index = lookahead;
            continue;
          }
          break;
        }
        if (indentOf(inner) <= baseIndent) break;
        const strip = Math.min(indentOf(inner), contentIndent);
        itemLines.push(inner.slice(strip));
        index += 1;
      }
      let checked: boolean | undefined;
      const task = /^\[([ xX])\][ \t]+(.*)$/.exec(itemLines[0]);
      if (task) {
        checked = task[1].toLowerCase() === 'x';
        itemLines[0] = task[2];
      }
      items.push({ children: parseMarkdown(itemLines.join('\n')), checked, tight: !itemBlank && !loose });
      continue;
    }

    if (indent > baseIndent) {
      index += 1;
      continue;
    }
    break;
  }

  return {
    node: { type: 'list', ordered, start: firstStart, items },
    next: index,
  };
}

export function parseMarkdown(source: string): BlockNode[] {
  const lines = source.replace(/\r\n?/g, '\n').split('\n');
  const blocks: BlockNode[] = [];
  let index = 0;

  while (index < lines.length) {
    const line = lines[index];

    if (isBlank(line)) {
      index += 1;
      continue;
    }

    const fence = FENCE_RE.exec(line);
    if (fence) {
      const marker = fence[1];
      const markerChar = marker[0];
      const markerLen = marker.length;
      const info = fence[2].trim();
      const language = info ? info.split(/\s+/)[0].toLowerCase() : undefined;
      const body: string[] = [];
      index += 1;
      const closeRe = new RegExp(`^ {0,3}${markerChar === '`' ? '`' : '~'}{${markerLen},}[ \\t]*$`);
      while (index < lines.length && !closeRe.test(lines[index])) {
        body.push(lines[index]);
        index += 1;
      }
      if (index < lines.length) index += 1;
      blocks.push({ type: 'code', language, code: body.join('\n') });
      continue;
    }

    const trimmed = line.trim();
    if (trimmed.startsWith('$$')) {
      const after = trimmed.slice(2);
      if (after.endsWith('$$') && after.length >= 2) {
        const inner = after.slice(0, -2).trim();
        if (inner) blocks.push({ type: 'math', text: inner });
        index += 1;
        continue;
      }
      const body: string[] = after ? [after] : [];
      index += 1;
      let closed = false;
      while (index < lines.length) {
        const current = lines[index].trim();
        if (current.endsWith('$$')) {
          const before = current.slice(0, -2).trim();
          if (before) body.push(before);
          closed = true;
          index += 1;
          break;
        }
        body.push(lines[index]);
        index += 1;
      }
      if (closed) blocks.push({ type: 'math', text: body.join('\n').trim() });
      else blocks.push({ type: 'paragraph', children: [{ type: 'text', text: line }] });
      continue;
    }

    const heading = HEADING_RE.exec(line);
    if (heading) {
      const depth = Math.min(6, heading[1].length) as 1 | 2 | 3 | 4 | 5 | 6;
      blocks.push({ type: 'heading', depth, children: parseInline(heading[2].trim()) });
      index += 1;
      continue;
    }

    if (HR_RE.test(line)) {
      blocks.push({ type: 'hr' });
      index += 1;
      continue;
    }

    if (QUOTE_RE.test(line)) {
      const quoteLines: string[] = [];
      while (index < lines.length) {
        const quote = QUOTE_RE.exec(lines[index]);
        if (quote) {
          quoteLines.push(quote[1]);
          index += 1;
          continue;
        }
        if (isBlank(lines[index])) break;
        if (startsBlock(lines, index)) break;
        quoteLines.push(lines[index]);
        index += 1;
      }
      blocks.push({ type: 'blockquote', children: parseMarkdown(quoteLines.join('\n')) });
      continue;
    }

    const isOrdered = OL_RE.test(line);
    if (isOrdered || UL_RE.test(line)) {
      const result = parseList(lines, index, isOrdered);
      blocks.push(result.node);
      index = result.next;
      continue;
    }

    if (line.includes('|') && index + 1 < lines.length && TABLE_DELIM_RE.test(lines[index + 1])) {
      const align = parseAlignments(lines[index + 1]);
      const head = splitTableRow(line).map((cell) => parseInline(cell));
      const rows: InlineNode[][][] = [];
      index += 2;
      while (index < lines.length && !isBlank(lines[index]) && lines[index].includes('|') && !startsBlock(lines, index)) {
        const cells = splitTableRow(lines[index]);
        rows.push(cells.map((cell) => parseInline(cell)));
        index += 1;
      }
      blocks.push({ type: 'table', align, head, rows });
      continue;
    }

    const paragraphLines: string[] = [line];
    index += 1;
    while (index < lines.length && !startsBlock(lines, index)) {
      paragraphLines.push(lines[index]);
      index += 1;
    }
    blocks.push({ type: 'paragraph', children: parseInline(paragraphLines.join('\n')) });
  }

  return blocks;
}

function findClosing(text: string, start: number, marker: string): number {
  let i = start;
  while (i < text.length) {
    if (text[i] === '\\') {
      i += 2;
      continue;
    }
    if (text.startsWith(marker, i)) return i;
    if (text[i] === '`') {
      const run = /^`+/.exec(text.slice(i))![0].length;
      const close = findBacktickClose(text, i + run, run);
      if (close >= 0) {
        i = close + run;
        continue;
      }
    }
    i += 1;
  }
  return -1;
}

function findBacktickClose(text: string, start: number, run: number): number {
  let i = start;
  while (i < text.length) {
    if (text[i] === '`') {
      const length = /^`+/.exec(text.slice(i))![0].length;
      if (length === run) return i;
      i += length;
      continue;
    }
    i += 1;
  }
  return -1;
}

function parseBracketDestination(text: string, openParen: number): { href: string; title?: string; end: number } | null {
  let i = openParen + 1;
  while (i < text.length && /[ \t\n]/.test(text[i])) i += 1;
  let href = '';
  if (text[i] === '<') {
    const close = text.indexOf('>', i + 1);
    if (close < 0) return null;
    href = text.slice(i + 1, close);
    i = close + 1;
  } else {
    let depth = 0;
    const startHref = i;
    while (i < text.length) {
      const ch = text[i];
      if (ch === '\\' && i + 1 < text.length) {
        i += 2;
        continue;
      }
      if (ch === '(') depth += 1;
      if (ch === ')') {
        if (depth === 0) break;
        depth -= 1;
      }
      if (/\s/.test(ch)) break;
      i += 1;
    }
    href = text.slice(startHref, i);
  }
  while (i < text.length && /[ \t\n]/.test(text[i])) i += 1;
  let title: string | undefined;
  if (text[i] === '"' || text[i] === "'" || text[i] === '(') {
    const quote = text[i] === '(' ? ')' : text[i];
    const close = text.indexOf(quote, i + 1);
    if (close < 0) return null;
    title = text.slice(i + 1, close);
    i = close + 1;
    while (i < text.length && /[ \t\n]/.test(text[i])) i += 1;
  }
  if (text[i] !== ')') return null;
  return { href: href.replace(/\\([!-/:-@[-`{-~])/g, '$1'), title, end: i + 1 };
}

function findMatchingBracket(text: string, openBracket: number): number {
  let depth = 0;
  for (let i = openBracket; i < text.length; i += 1) {
    const ch = text[i];
    if (ch === '\\') {
      i += 1;
      continue;
    }
    if (ch === '`') {
      const run = /^`+/.exec(text.slice(i))![0].length;
      const close = findBacktickClose(text, i + run, run);
      if (close >= 0) {
        i = close + run - 1;
        continue;
      }
    }
    if (ch === '[') depth += 1;
    else if (ch === ']') {
      depth -= 1;
      if (depth === 0) return i;
    }
  }
  return -1;
}

function isWordChar(ch: string | undefined): boolean {
  return ch !== undefined && /[A-Za-z0-9]/.test(ch);
}

function pushText(nodes: InlineNode[], text: string): void {
  if (!text) return;
  const last = nodes[nodes.length - 1];
  if (last && last.type === 'text') last.text += text;
  else nodes.push({ type: 'text', text });
}

function parseEmphasis(text: string, pos: number, nodes: InlineNode[]): number {
  const ch = text[pos];
  const double = text[pos + 1] === ch;
  const marker = double ? ch + ch : ch;
  const after = text[pos + marker.length];
  if (after === undefined || after === ' ' || after === '\n') return -1;
  if (ch === '_' && isWordChar(text[pos - 1])) return -1;
  if (!double && text[pos + 1] === ch) return -1;
  let search = pos + marker.length;
  while (search < text.length) {
    const close = findClosing(text, search, marker);
    if (close < 0) return -1;
    const before = text[close - 1];
    const afterClose = text[close + marker.length];
    if (before !== ' ' && before !== '\n') {
      if (ch === '_' && isWordChar(afterClose)) {
        search = close + marker.length;
        continue;
      }
      if (marker.length === 1 && text[close + 1] === ch && !double) {
        search = close + 2;
        continue;
      }
      const inner = text.slice(pos + marker.length, close);
      if (inner.trim().length === 0) return -1;
      nodes.push({
        type: double ? 'strong' : 'emphasis',
        children: parseInline(inner),
      });
      return close + marker.length;
    }
    search = close + marker.length;
  }
  return -1;
}

function parseMathAt(text: string, pos: number, nodes: InlineNode[]): number {
  const isDisplay = text[pos + 1] === '$';
  const opener = isDisplay ? '$$' : '$';
  const start = pos + opener.length;
  if (!isDisplay && (text[start] === undefined || /\s/.test(text[start]))) return -1;
  let close = start;
  while (close < text.length) {
    if (text[close] === '\\') {
      close += 2;
      continue;
    }
    if (text[close] === '$') {
      if (isDisplay) {
        if (text[close + 1] === '$') break;
      } else if (text[close - 1] !== ' ' && text[close - 1] !== '\n') {
        break;
      }
    }
    if (text[close] === '\n' && !isDisplay) return -1;
    close += 1;
  }
  if (close >= text.length) return -1;
  const inner = text.slice(start, close);
  if (!inner.trim()) return -1;
  nodes.push({ type: 'math', text: inner.trim(), display: isDisplay });
  return close + opener.length;
}

export function parseInline(source: string, depth = 0): InlineNode[] {
  const text = source;
  const nodes: InlineNode[] = [];
  let i = 0;
  if (depth > 24) return [{ type: 'text', text }];

  while (i < text.length) {
    const ch = text[i];

    if (ch === '\\') {
      const next = text[i + 1];
      if (next === '\n') {
        nodes.push({ type: 'break' });
        i += 2;
        continue;
      }
      if (next !== undefined && /[!-/:-@[-`{-~]/.test(next)) {
        pushText(nodes, next);
        i += 2;
        continue;
      }
      pushText(nodes, ch);
      i += 1;
      continue;
    }

    if (ch === '`') {
      const run = /^`+/.exec(text.slice(i))![0].length;
      const close = findBacktickClose(text, i + run, run);
      if (close >= 0) {
        let code = text.slice(i + run, close).replace(/\n/g, ' ');
        if (code.length > 1 && code.startsWith(' ') && code.endsWith(' ') && code.trim().length > 0) {
          code = code.slice(1, -1);
        }
        nodes.push({ type: 'code', text: code });
        i = close + run;
        continue;
      }
      pushText(nodes, text.slice(i, i + run));
      i += run;
      continue;
    }

    if (ch === '!' && text[i + 1] === '[') {
      const closeBracket = findMatchingBracket(text, i + 1);
      if (closeBracket > 0 && text[closeBracket + 1] === '(') {
        const dest = parseBracketDestination(text, closeBracket + 1);
        if (dest) {
          const alt = text.slice(i + 2, closeBracket).replace(/[\[\]]/g, '');
          nodes.push({ type: 'image', src: dest.href, alt, title: dest.title });
          i = dest.end;
          continue;
        }
      }
    }

    if (ch === '[') {
      const closeBracket = findMatchingBracket(text, i);
      if (closeBracket > 0 && text[closeBracket + 1] === '(') {
        const dest = parseBracketDestination(text, closeBracket + 1);
        if (dest) {
          const label = text.slice(i + 1, closeBracket);
          nodes.push({
            type: 'link',
            href: dest.href,
            title: dest.title,
            children: parseInline(label, depth + 1),
          });
          i = dest.end;
          continue;
        }
      }
    }

    if (ch === '<') {
      const auto = /^<((?:https?:\/\/|mailto:)[^\s<>]+)>/i.exec(text.slice(i));
      if (auto) {
        const href = auto[1];
        nodes.push({
          type: 'link',
          href,
          children: [{ type: 'text', text: href.replace(/^mailto:/i, '') }],
        });
        i += auto[0].length;
        continue;
      }
      pushText(nodes, '<');
      i += 1;
      continue;
    }

    if (ch === '$') {
      const end = parseMathAt(text, i, nodes);
      if (end > i) {
        i = end;
        continue;
      }
      pushText(nodes, ch);
      i += 1;
      continue;
    }

    if (ch === '~' && text[i + 1] === '~') {
      const close = findClosing(text, i + 2, '~~');
      if (close > 0 && text.slice(i + 2, close).trim()) {
        nodes.push({ type: 'delete', children: parseInline(text.slice(i + 2, close), depth + 1) });
        i = close + 2;
        continue;
      }
    }

    if (ch === '*' || ch === '_') {
      if (ch === '_' && isWordChar(text[i - 1]) && !(text[i + 1] === '_' && !isWordChar(text[i + 2]))) {
        pushText(nodes, ch);
        i += 1;
        continue;
      }
      const end = parseEmphasis(text, i, nodes);
      if (end > i) {
        i = end;
        continue;
      }
      pushText(nodes, ch);
      i += 1;
      continue;
    }

    if (ch === '\n') {
      pushText(nodes, '\n');
      i += 1;
      continue;
    }

    if (ch === 'h' || ch === 'w') {
      const prev = text[i - 1];
      if (!isWordChar(prev) && prev !== '/') {
        const bare = /^(?:https?:\/\/[^\s<>()]+|www\.[^\s<>()]+)/i.exec(text.slice(i));
        if (bare) {
          const raw = bare[0].replace(/[.,;:!?]+$/, '');
          const href = raw.startsWith('www.') ? `https://${raw}` : raw;
          nodes.push({ type: 'link', href, children: [{ type: 'text', text: raw }] });
          i += raw.length;
          continue;
        }
      }
    }

    let next = i + 1;
    while (next < text.length && !'\\`![<$~*_\nhw'.includes(text[next])) next += 1;
    pushText(nodes, text.slice(i, next));
    i = next;
  }

  return nodes;
}

export function inlinePlainText(nodes: InlineNode[]): string {
  return nodes
    .map((node) => {
      switch (node.type) {
        case 'text':
        case 'code':
        case 'math':
          return node.text;
        case 'strong':
        case 'emphasis':
        case 'delete':
        case 'link':
          return inlinePlainText(node.children);
        case 'image':
          return node.alt;
        case 'break':
          return ' ';
      }
    })
    .join('');
}

export function slugifyHeading(text: string): string {
  const slug = text
    .trim()
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s-]/gu, '')
    .replace(/\s+/g, '-');
  return slug || 'section';
}
