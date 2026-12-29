import { parseInline } from './inlineParser';
import type { HeadingDepth, MarkdownBlock, MarkdownListItem, TableAlignment } from './types';

const FENCE_OPEN = /^ {0,3}(`{3,}|~{3,})(.*)$/;
const ATX_HEADING = /^ {0,3}(#{1,6})(?:[ \t]+(.*))?$/;
const THEMATIC_BREAK = /^ {0,3}(?:(?:\*[ \t]*){3,}|(?:-[ \t]*){3,}|(?:_[ \t]*){3,})$/;
const BLOCKQUOTE = /^ {0,3}> ?(.*)$/;
const LIST_ITEM = /^( *)([-+*]|\d{1,9}[.)])(?:[ \t]+(.*)|[ \t]*)$/;
const SETEXT_UNDERLINE = /^ {0,3}(=+|-+)[ \t]*$/;
const TABLE_SEPARATOR = /^ {0,3}\|?[ \t]*:?-+:?[ \t]*(?:\|[ \t]*:?-+:?[ \t]*)*\|?[ \t]*$/;
const TASK_MARKER = /^\[([ xX])\](?:[ \t]+([\s\S]*))?$/;

export function parseMarkdownBlocks(source: string): MarkdownBlock[] {
  const normalized = source.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
  return parseLines(normalized.split('\n'));
}

function skipCommentBlock(lines: string[], startIndex: number): number {
  let index = startIndex;
  while (index < lines.length) {
    const line = lines[index];
    index += 1;
    if (line.includes('-->')) break;
  }
  return index;
}

function parseLanguageTag(info: string): string {
  const first = info.trim().split(/\s+/)[0] ?? '';
  return first.replace(/^\{?\.?/, '').replace(/\}$/, '').toLowerCase();
}

function matchFenceClose(line: string, marker: string): boolean {
  const trimmed = line.trim();
  if (trimmed.length < marker.length) return false;
  if (!trimmed.startsWith(marker)) return false;
  for (const ch of trimmed) if (ch !== marker[0]) return false;
  return true;
}

function splitTableRow(line: string): string[] {
  let trimmed = line.trim();
  if (trimmed.startsWith('|')) trimmed = trimmed.slice(1);
  if (trimmed.endsWith('|') && !trimmed.endsWith('\\|')) trimmed = trimmed.slice(0, -1);
  const cells: string[] = [];
  let current = '';
  let escaped = false;
  let inCode = false;
  for (const ch of trimmed) {
    if (escaped) {
      current += ch;
      escaped = false;
      continue;
    }
    if (ch === '\\') {
      current += ch;
      escaped = true;
      continue;
    }
    if (ch === '`') {
      inCode = !inCode;
      current += ch;
      continue;
    }
    if (ch === '|' && !inCode) {
      cells.push(current.trim());
      current = '';
      continue;
    }
    current += ch;
  }
  cells.push(current.trim());
  return cells;
}

function parseAlignment(cell: string): TableAlignment {
  const trimmed = cell.trim();
  if (!/^:?-+:?$/.test(trimmed)) return null;
  const left = trimmed.startsWith(':');
  const right = trimmed.endsWith(':');
  if (left && right) return 'center';
  if (left) return 'left';
  if (right) return 'right';
  return null;
}

function isTableStart(lines: string[], index: number): boolean {
  const headerLine = lines[index];
  const separatorLine = lines[index + 1];
  if (separatorLine === undefined) return false;
  if (!headerLine.includes('|') && !separatorLine.includes('|')) return false;
  if (!TABLE_SEPARATOR.test(separatorLine)) return false;
  if (!separatorLine.includes('|') && !headerLine.includes('|')) return false;
  return true;
}

function isBlockStarter(lines: string[], index: number): boolean {
  const line = lines[index];
  if (!line.trim()) return true;
  if (/^ {0,3}<!--/.test(line)) return true;
  if (FENCE_OPEN.test(line)) return true;
  if (ATX_HEADING.test(line)) return true;
  if (BLOCKQUOTE.test(line)) return true;
  if (THEMATIC_BREAK.test(line)) return true;
  if (/^ {0,3}\$\$/.test(line)) return true;
  if (LIST_ITEM.test(line)) return true;
  if (index + 1 < lines.length && isTableStart(lines, index)) return true;
  return false;
}

function parseLines(lines: string[]): MarkdownBlock[] {
  const blocks: MarkdownBlock[] = [];
  let index = 0;

  while (index < lines.length) {
    const line = lines[index];

    if (!line.trim()) {
      index += 1;
      continue;
    }

    if (/^ {0,3}<!--/.test(line)) {
      index = skipCommentBlock(lines, index);
      continue;
    }

    const fence = FENCE_OPEN.exec(line);
    if (fence && !(fence[1][0] === '`' && fence[2].includes('`'))) {
      const marker = fence[1];
      const language = parseLanguageTag(fence[2]);
      const codeLines: string[] = [];
      let closed = false;
      index += 1;
      while (index < lines.length) {
        if (FENCE_OPEN.test(lines[index]) && matchFenceClose(lines[index], marker)) {
          closed = true;
          index += 1;
          break;
        }
        codeLines.push(lines[index]);
        index += 1;
      }
      const value = codeLines.join('\n');
      if (language === 'mermaid') blocks.push({ type: 'mermaid', value });
      else blocks.push({ type: 'code', language, value, closed });
      continue;
    }

    const trimmed = line.trim();
    if (trimmed.startsWith('$$')) {
      const afterOpen = trimmed.slice(2);
      if (afterOpen.length >= 2 && afterOpen.endsWith('$$')) {
        blocks.push({ type: 'math', value: afterOpen.slice(0, -2).trim() });
        index += 1;
        continue;
      }
      const mathLines: string[] = [];
      if (afterOpen) mathLines.push(afterOpen);
      index += 1;
      while (index < lines.length) {
        const current = lines[index].trim();
        index += 1;
        if (current.endsWith('$$')) {
          const content = current.slice(0, -2);
          if (content) mathLines.push(content);
          break;
        }
        mathLines.push(lines[index - 1]);
      }
      blocks.push({ type: 'math', value: mathLines.join('\n').trim() });
      continue;
    }

    const heading = ATX_HEADING.exec(line);
    if (heading) {
      const depth = heading[1].length as HeadingDepth;
      const content = (heading[2] ?? '').replace(/[ \t]+#+[ \t]*$/, '').trim();
      blocks.push({ type: 'heading', depth, children: parseInline(content) });
      index += 1;
      continue;
    }

    if (BLOCKQUOTE.test(line)) {
      const quotedLines: string[] = [];
      while (index < lines.length) {
        const match = BLOCKQUOTE.exec(lines[index]);
        if (!match) break;
        quotedLines.push(match[1]);
        index += 1;
      }
      blocks.push({ type: 'blockquote', blocks: parseLines(quotedLines) });
      continue;
    }

    if (isTableStart(lines, index)) {
      const headerCells = splitTableRow(line);
      const alignments = splitTableRow(lines[index + 1]).map(parseAlignment);
      const columnCount = headerCells.length;
      const rows: ReturnType<typeof parseInline>[][] = [];
      index += 2;
      while (index < lines.length) {
        const rowLine = lines[index];
        if (!rowLine.trim() || !rowLine.includes('|')) break;
        if (FENCE_OPEN.test(rowLine) || ATX_HEADING.test(rowLine) || BLOCKQUOTE.test(rowLine)) break;
        const cells = splitTableRow(rowLine);
        const normalizedCells: string[] = [];
        for (let column = 0; column < columnCount; column += 1) normalizedCells.push(cells[column] ?? '');
        rows.push(normalizedCells.map((cell) => parseInline(cell)));
        index += 1;
      }
      blocks.push({
        type: 'table',
        alignments: Array.from({ length: columnCount }, (_, column) => alignments[column] ?? null),
        header: headerCells.map((cell) => parseInline(cell)),
        rows,
      });
      continue;
    }

    if (THEMATIC_BREAK.test(line)) {
      blocks.push({ type: 'hr' });
      index += 1;
      continue;
    }

    if (LIST_ITEM.test(line)) {
      const parsed = parseList(lines, index);
      blocks.push(parsed.block);
      index = parsed.next;
      continue;
    }

    const paragraphLines: string[] = [line];
    index += 1;
    let setextDepth: HeadingDepth | null = null;
    while (index < lines.length) {
      const next = lines[index];
      if (!next.trim()) break;
      const setext = SETEXT_UNDERLINE.exec(next);
      if (setext) {
        setextDepth = setext[1][0] === '=' ? 1 : 2;
        index += 1;
        break;
      }
      if (isBlockStarter(lines, index)) break;
      paragraphLines.push(next);
      index += 1;
    }
    const paragraphText = paragraphLines.join('\n');
    if (setextDepth !== null) {
      blocks.push({ type: 'heading', depth: setextDepth, children: parseInline(paragraphText) });
    } else {
      blocks.push({ type: 'paragraph', children: parseInline(paragraphText) });
    }
  }

  return blocks;
}

interface ParsedList {
  block: Extract<MarkdownBlock, { type: 'list' }>;
  next: number;
}

function leadingSpaces(line: string): number {
  let count = 0;
  while (line[count] === ' ') count += 1;
  return count;
}

function isOrderedMarker(marker: string): boolean {
  return /\d/.test(marker);
}

function parseList(lines: string[], startIndex: number): ParsedList {
  const firstMatch = LIST_ITEM.exec(lines[startIndex]);
  const baseIndent = firstMatch?.[1].length ?? 0;
  const ordered = firstMatch ? isOrderedMarker(firstMatch[2]) : false;
  const start = ordered && firstMatch ? Number.parseInt(firstMatch[2], 10) || 1 : 1;
  const items: MarkdownListItem[] = [];
  let index = startIndex;

  while (index < lines.length) {
    const match = LIST_ITEM.exec(lines[index]);
    if (!match) break;
    if (match[1].length !== baseIndent) break;
    if (isOrderedMarker(match[2]) !== ordered) break;

    const prefixLength = match[0].length - (match[3] ?? '').length;
    const itemLines: string[] = [match[3] ?? ''];
    index += 1;

    while (index < lines.length) {
      const current = lines[index];
      if (!current.trim()) {
        let lookahead = index;
        while (lookahead < lines.length && !lines[lookahead].trim()) lookahead += 1;
        if (lookahead >= lines.length) {
          index = lookahead;
          break;
        }
        const nextLine = lines[lookahead];
        const nextIndent = leadingSpaces(nextLine);
        if (nextIndent > baseIndent) {
          for (let blank = index; blank < lookahead; blank += 1) itemLines.push('');
          index = lookahead;
          continue;
        }
        index = lookahead;
        break;
      }

      const nextItem = LIST_ITEM.exec(current);
      if (nextItem && nextItem[1].length <= baseIndent) break;

      const indent = leadingSpaces(current);
      if (indent > baseIndent) {
        const strip = Math.min(indent, prefixLength);
        itemLines.push(current.slice(strip));
        index += 1;
        continue;
      }

      if (isBlockStarter(lines, index)) break;
      itemLines.push(current);
      index += 1;
    }

    while (itemLines.length > 0 && !itemLines[itemLines.length - 1].trim()) itemLines.pop();

    let checked: boolean | null = null;
    const taskMatch = TASK_MARKER.exec(itemLines[0] ?? '');
    if (taskMatch) {
      checked = taskMatch[1] !== ' ';
      itemLines[0] = taskMatch[2] ?? '';
    }

    const blocks = parseLines(itemLines);
    if (blocks.length > 0 || checked !== null) items.push({ checked, blocks });

    const following = index < lines.length ? LIST_ITEM.exec(lines[index]) : null;
    if (!following || following[1].length !== baseIndent || isOrderedMarker(following[2]) !== ordered) {
      break;
    }
  }

  return { block: { type: 'list', ordered, start, items }, next: index };
}
