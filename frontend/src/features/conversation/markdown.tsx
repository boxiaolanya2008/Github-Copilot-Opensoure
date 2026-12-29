import { createElement, type ReactNode } from 'react';
import { cx } from '@/lib/utils';
import { CodeBlock } from './CodeBlock';

const ESCAPABLE = new Set(['*', '_', '`', '~', '\\', '[', ']', '(', ')', '#', '>', '-', '+', '.', '!']);
const SAFE_HREF = /^(https?:\/\/|mailto:|\/|#)/i;

function isSafeHref(href: string): boolean {
  return SAFE_HREF.test(href.trim());
}

function countRun(text: string, start: number, char: string): number {
  let end = start;
  while (end < text.length && text[end] === char) end += 1;
  return end - start;
}

function parseInline(text: string, keyPrefix: string): ReactNode[] {
  const nodes: ReactNode[] = [];
  let buffer = '';
  let index = 0;
  let cursor = 0;

  const flushText = () => {
    if (buffer.length > 0) {
      nodes.push(buffer);
      buffer = '';
    }
  };
  const pushNode = (node: ReactNode) => {
    flushText();
    nodes.push(node);
    index += 1;
  };
  const nextKey = (kind: string) => `${keyPrefix}-${kind}-${index}`;

  while (cursor < text.length) {
    const char = text[cursor];

    if (char === '\\' && cursor + 1 < text.length && ESCAPABLE.has(text[cursor + 1])) {
      buffer += text[cursor + 1];
      cursor += 2;
      continue;
    }

    if (char === '`') {
      const run = countRun(text, cursor, '`');
      const fence = '`'.repeat(run);
      const close = text.indexOf(fence, cursor + run);
      if (close !== -1) {
        let inner = text.slice(cursor + run, close);
        if (inner.length > 1 && inner.startsWith(' ') && inner.endsWith(' ') && inner.trim().length > 0) {
          inner = inner.slice(1, -1);
        }
        pushNode(
          <code key={nextKey('code')} className="conv-inline-code">
            {inner}
          </code>,
        );
        cursor = close + run;
        continue;
      }
    }

    if (text.startsWith('**', cursor) || text.startsWith('__', cursor)) {
      const marker = text.slice(cursor, cursor + 2);
      const close = text.indexOf(marker, cursor + 2);
      if (close > cursor + 2) {
        const inner = text.slice(cursor + 2, close);
        pushNode(<strong key={nextKey('strong')}>{parseInline(inner, nextKey('strong'))}</strong>);
        cursor = close + 2;
        continue;
      }
    }

    if (text.startsWith('~~', cursor)) {
      const close = text.indexOf('~~', cursor + 2);
      if (close > cursor + 2) {
        const inner = text.slice(cursor + 2, close);
        pushNode(<del key={nextKey('del')}>{parseInline(inner, nextKey('del'))}</del>);
        cursor = close + 2;
        continue;
      }
    }

    if (char === '*' || char === '_') {
      const next = text[cursor + 1];
      if (next && !/\s/.test(next)) {
        const close = text.indexOf(char, cursor + 2);
        if (close > cursor + 1 && !/\n/.test(text.slice(cursor + 1, close))) {
          const inner = text.slice(cursor + 1, close);
          if (inner.trim().length > 0) {
            pushNode(<em key={nextKey('em')}>{parseInline(inner, nextKey('em'))}</em>);
            cursor = close + 1;
            continue;
          }
        }
      }
    }

    if (char === '[') {
      const match = /^\[([^\]]+)\]\(([^)\s]+)\)/.exec(text.slice(cursor));
      if (match) {
        const label = match[1];
        const href = match[2];
        if (isSafeHref(href)) {
          const external = /^https?:\/\//i.test(href);
          pushNode(
            <a
              key={nextKey('link')}
              href={href}
              className="conv-link"
              {...(external ? { target: '_blank', rel: 'noreferrer noopener' } : {})}
            >
              {parseInline(label, nextKey('link'))}
            </a>,
          );
        } else {
          pushNode(<span key={nextKey('link')}>{parseInline(label, nextKey('link'))}</span>);
        }
        cursor += match[0].length;
        continue;
      }
    }

    buffer += char;
    cursor += 1;
  }

  flushText();
  return nodes;
}

function renderInlineLines(lines: string[], keyPrefix: string): ReactNode[] {
  const nodes: ReactNode[] = [];
  lines.forEach((line, lineIndex) => {
    if (lineIndex > 0) nodes.push(<br key={`${keyPrefix}-br-${lineIndex}`} />);
    nodes.push(...parseInline(line, `${keyPrefix}-l${lineIndex}`));
  });
  return nodes;
}

const FENCE_PATTERN = /^\s*(```|~~~)\s*([\w+-]*)\s*$/;
const HEADING_PATTERN = /^(#{1,6})\s+(.*)$/;
const HR_PATTERN = /^\s*([-*_])(?:\s*\1){2,}\s*$/;
const QUOTE_PATTERN = /^\s*>\s?/;
const UNORDERED_LIST_PATTERN = /^\s*[-*+]\s+/;
const ORDERED_LIST_PATTERN = /^\s*\d+[.)]\s+/;

function isBlockStart(line: string): boolean {
  return (
    FENCE_PATTERN.test(line) ||
    HEADING_PATTERN.test(line) ||
    HR_PATTERN.test(line) ||
    QUOTE_PATTERN.test(line) ||
    UNORDERED_LIST_PATTERN.test(line) ||
    ORDERED_LIST_PATTERN.test(line)
  );
}

function parseBlocks(source: string, keyPrefix: string): ReactNode[] {
  const lines = source.replace(/\r\n?/g, '\n').split('\n');
  const blocks: ReactNode[] = [];
  let cursor = 0;
  let blockIndex = 0;

  while (cursor < lines.length) {
    const line = lines[cursor];
    if (line.trim() === '') {
      cursor += 1;
      continue;
    }

    const fenceMatch = FENCE_PATTERN.exec(line);
    if (fenceMatch) {
      const fence = fenceMatch[1];
      const language = fenceMatch[2] ?? '';
      const codeLines: string[] = [];
      cursor += 1;
      while (cursor < lines.length && !lines[cursor].trimStart().startsWith(fence)) {
        codeLines.push(lines[cursor]);
        cursor += 1;
      }
      if (cursor < lines.length) cursor += 1;
      blocks.push(<CodeBlock key={`${keyPrefix}-code-${blockIndex}`} code={codeLines.join('\n')} language={language} />);
      blockIndex += 1;
      continue;
    }

    const headingMatch = HEADING_PATTERN.exec(line);
    if (headingMatch) {
      const level = headingMatch[1].length;
      const content = headingMatch[2].replace(/\s+#+\s*$/, '');
      const key = `${keyPrefix}-h-${blockIndex}`;
      blocks.push(
        createElement(
          `h${level}`,
          { key, className: `conv-heading conv-heading--${level}` },
          ...parseInline(content, key),
        ),
      );
      blockIndex += 1;
      cursor += 1;
      continue;
    }

    if (HR_PATTERN.test(line)) {
      blocks.push(<hr key={`${keyPrefix}-hr-${blockIndex}`} className="conv-hr" />);
      blockIndex += 1;
      cursor += 1;
      continue;
    }

    if (QUOTE_PATTERN.test(line)) {
      const quoteLines: string[] = [];
      while (cursor < lines.length && QUOTE_PATTERN.test(lines[cursor])) {
        quoteLines.push(lines[cursor].replace(QUOTE_PATTERN, ''));
        cursor += 1;
      }
      const key = `${keyPrefix}-quote-${blockIndex}`;
      blocks.push(
        <blockquote key={key} className="conv-quote">
          {parseBlocks(quoteLines.join('\n'), key)}
        </blockquote>,
      );
      blockIndex += 1;
      continue;
    }

    if (UNORDERED_LIST_PATTERN.test(line) || ORDERED_LIST_PATTERN.test(line)) {
      const ordered = ORDERED_LIST_PATTERN.test(line);
      const itemPattern = ordered ? ORDERED_LIST_PATTERN : UNORDERED_LIST_PATTERN;
      const items: string[] = [];
      while (cursor < lines.length && itemPattern.test(lines[cursor])) {
        items.push(lines[cursor].replace(itemPattern, ''));
        cursor += 1;
      }
      const key = `${keyPrefix}-list-${blockIndex}`;
      blocks.push(
        createElement(
          ordered ? 'ol' : 'ul',
          { key, className: ordered ? 'conv-list conv-list--ordered' : 'conv-list conv-list--unordered' },
          ...items.map((item, itemIndex) => (
            <li key={`${key}-item-${itemIndex}`}>{parseInline(item, `${key}-item-${itemIndex}`)}</li>
          )),
        ),
      );
      blockIndex += 1;
      continue;
    }

    const paragraphLines: string[] = [line];
    cursor += 1;
    while (cursor < lines.length && lines[cursor].trim() !== '' && !isBlockStart(lines[cursor])) {
      paragraphLines.push(lines[cursor]);
      cursor += 1;
    }
    const key = `${keyPrefix}-p-${blockIndex}`;
    blocks.push(
      <p key={key} className="conv-paragraph">
        {renderInlineLines(paragraphLines, key)}
      </p>,
    );
    blockIndex += 1;
  }

  return blocks;
}

interface MarkdownContentProps {
  text: string;
  className?: string;
}

export function MarkdownContent({ text, className }: MarkdownContentProps) {
  return <div className={cx('conv-markdown', className)}>{parseBlocks(text, 'md')}</div>;
}
