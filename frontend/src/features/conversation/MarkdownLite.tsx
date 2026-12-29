import { Fragment, type ReactNode } from 'react';

const INLINE_PATTERN = /(`[^`]+`|\*\*[^*]+\*\*|\*[^*\n]+\*|\[[^\]]+\]\([^)\s]+\))/g;

function isSafeHref(href: string): boolean {
  return /^(https?:|mailto:)/i.test(href.trim());
}

function renderInline(text: string, keyPrefix: string): ReactNode[] {
  const nodes: ReactNode[] = [];
  let lastIndex = 0;
  let index = 0;
  for (const match of text.matchAll(INLINE_PATTERN)) {
    const start = match.index ?? 0;
    if (start > lastIndex) nodes.push(text.slice(lastIndex, start));
    const token = match[0];
    const key = `${keyPrefix}-${index++}`;
    if (token.startsWith('`')) {
      nodes.push(
        <code key={key} className="rounded-small bg-neutral-muted px-1 font-mono text-body-small">
          {token.slice(1, -1)}
        </code>,
      );
    } else if (token.startsWith('**')) {
      nodes.push(<strong key={key}>{renderInline(token.slice(2, -2), key)}</strong>);
    } else if (token.startsWith('[')) {
      const split = token.indexOf('](');
      const label = token.slice(1, split);
      const href = token.slice(split + 2, -1);
      nodes.push(
        isSafeHref(href) ? (
          <a key={key} href={href} target="_blank" rel="noreferrer noopener" className="text-accent underline">
            {label}
          </a>
        ) : (
          <Fragment key={key}>{label}</Fragment>
        ),
      );
    } else {
      nodes.push(<em key={key}>{renderInline(token.slice(1, -1), key)}</em>);
    }
    lastIndex = start + token.length;
  }
  if (lastIndex < text.length) nodes.push(text.slice(lastIndex));
  return nodes;
}

function renderTextWithBreaks(text: string, keyPrefix: string): ReactNode[] {
  const lines = text.split('\n');
  const nodes: ReactNode[] = [];
  lines.forEach((line, lineIndex) => {
    if (lineIndex > 0) nodes.push(<br key={`${keyPrefix}-br-${lineIndex}`} />);
    nodes.push(...renderInline(line, `${keyPrefix}-l${lineIndex}`));
  });
  return nodes;
}

interface Block {
  kind: 'paragraph' | 'heading' | 'code' | 'list' | 'quote' | 'hr';
  level?: number;
  ordered?: boolean;
  language?: string;
  lines: string[];
}

function parseBlocks(source: string): Block[] {
  const lines = source.replace(/\r\n?/g, '\n').split('\n');
  const blocks: Block[] = [];
  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    const fence = line.match(/^```(\S*)/);
    if (fence) {
      const codeLines: string[] = [];
      i += 1;
      while (i < lines.length && !lines[i].startsWith('```')) {
        codeLines.push(lines[i]);
        i += 1;
      }
      if (i < lines.length) i += 1;
      blocks.push({ kind: 'code', language: fence[1] || undefined, lines: codeLines });
      continue;
    }
    if (line.trim().length === 0) {
      i += 1;
      continue;
    }
    const heading = line.match(/^(#{1,4})\s+(.*)$/);
    if (heading) {
      blocks.push({ kind: 'heading', level: heading[1].length, lines: [heading[2]] });
      i += 1;
      continue;
    }
    if (/^\s*(?:-{3,}|\*{3,}|_{3,})\s*$/.test(line)) {
      blocks.push({ kind: 'hr', lines: [] });
      i += 1;
      continue;
    }
    if (/^\s*>\s?/.test(line)) {
      const quoteLines: string[] = [];
      while (i < lines.length && /^\s*>\s?/.test(lines[i])) {
        quoteLines.push(lines[i].replace(/^\s*>\s?/, ''));
        i += 1;
      }
      blocks.push({ kind: 'quote', lines: quoteLines });
      continue;
    }
    const unordered = /^\s*[-*+]\s+/;
    const ordered = /^\s*\d+[.)]\s+/;
    if (unordered.test(line) || ordered.test(line)) {
      const isOrdered = ordered.test(line);
      const itemLines: string[] = [];
      while (i < lines.length && (isOrdered ? ordered : unordered).test(lines[i])) {
        itemLines.push(lines[i].replace(isOrdered ? ordered : unordered, ''));
        i += 1;
      }
      blocks.push({ kind: 'list', ordered: isOrdered, lines: itemLines });
      continue;
    }
    const paragraphLines: string[] = [line];
    i += 1;
    while (
      i < lines.length &&
      lines[i].trim().length > 0 &&
      !/^```/.test(lines[i]) &&
      !/^(#{1,4})\s+/.test(lines[i]) &&
      !/^\s*(?:[-*+]|\d+[.)])\s+/.test(lines[i]) &&
      !/^\s*>\s?/.test(lines[i])
    ) {
      paragraphLines.push(lines[i]);
      i += 1;
    }
    blocks.push({ kind: 'paragraph', lines: paragraphLines });
  }
  return blocks;
}

function renderBlock(block: Block, index: number): ReactNode {
  const key = `b${index}`;
  switch (block.kind) {
    case 'code':
      return (
        <div key={key} data-component="code-block" className="my-2 overflow-hidden rounded-medium border border-muted bg-default">
          <pre className="m-0 overflow-x-auto p-3 font-mono text-code-block leading-code-block">
            <code>{block.lines.join('\n')}</code>
          </pre>
        </div>
      );
    case 'heading': {
      const level = block.level ?? 1;
      const className =
        level === 1
          ? 'text-body-large font-semibold'
          : level === 2
            ? 'text-body-medium font-semibold'
            : 'text-body-ui font-semibold';
      const content = renderInline(block.lines[0] ?? '', key);
      if (level === 1) return <h1 key={key} className={className}>{content}</h1>;
      if (level === 2) return <h2 key={key} className={className}>{content}</h2>;
      if (level === 3) return <h3 key={key} className={className}>{content}</h3>;
      return <h4 key={key} className={className}>{content}</h4>;
    }
    case 'list': {
      const items = block.lines.map((item, itemIndex) => (
        <li key={`${key}-${itemIndex}`}>{renderTextWithBreaks(item, `${key}-${itemIndex}`)}</li>
      ));
      return block.ordered ? (
        <ol key={key} className="list-decimal pl-5">
          {items}
        </ol>
      ) : (
        <ul key={key} className="list-disc pl-5">
          {items}
        </ul>
      );
    }
    case 'quote':
      return (
        <blockquote key={key} className="border-l-4 border-muted pl-4 text-muted">
          {block.lines.map((line, lineIndex) => (
            <p key={`${key}-${lineIndex}`}>{renderInline(line, `${key}-${lineIndex}`)}</p>
          ))}
        </blockquote>
      );
    case 'hr':
      return <hr key={key} className="border-muted" />;
    default:
      return <p key={key}>{renderTextWithBreaks(block.lines.join('\n'), key)}</p>;
  }
}

export interface MarkdownLiteProps {
  text: string;
  className?: string;
  streaming?: boolean;
}

export function MarkdownLite({ text, className, streaming }: MarkdownLiteProps) {
  const blocks = parseBlocks(text);
  return (
    <div className={className ? `prose ${className}` : 'prose'} data-markdown-root="">
      {blocks.map(renderBlock)}
      {streaming ? <span className="ml-0.5 inline-block h-4 w-0.5 animate-pulse bg-current align-text-bottom" aria-hidden="true" /> : null}
    </div>
  );
}
