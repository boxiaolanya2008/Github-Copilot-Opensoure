import type { ReactNode } from 'react';

function renderInline(text: string, keyPrefix: string): ReactNode[] {
  const nodes: ReactNode[] = [];
  const pattern = /(`[^`]+`|\*\*[^*]+\*\*|\[[^\]]+\]\([^)]+\))/g;
  let cursor = 0;
  let match: RegExpExecArray | null;
  let index = 0;
  while ((match = pattern.exec(text))) {
    if (match.index > cursor) nodes.push(text.slice(cursor, match.index));
    const token = match[0];
    const key = `${keyPrefix}-${index}`;
    if (token.startsWith('`')) {
      nodes.push(
        <code key={key} className="rounded-small bg-neutral-muted px-1 py-0.5 font-mono text-body-small">
          {token.slice(1, -1)}
        </code>,
      );
    } else if (token.startsWith('**')) {
      nodes.push(
        <strong key={key} className="font-semibold">
          {token.slice(2, -2)}
        </strong>,
      );
    } else {
      const linkMatch = /^\[([^\]]+)\]\(([^)]+)\)$/.exec(token);
      if (linkMatch) {
        nodes.push(
          <a key={key} href={linkMatch[2]} target="_blank" rel="noreferrer" className="text-accent underline-offset-2 hover:underline">
            {linkMatch[1]}
          </a>,
        );
      } else {
        nodes.push(token);
      }
    }
    cursor = match.index + token.length;
    index += 1;
  }
  if (cursor < text.length) nodes.push(text.slice(cursor));
  return nodes;
}

export function MarkdownContent({ text }: { text: string }) {
  const lines = text.replace(/\r\n/g, '\n').split('\n');
  const blocks: ReactNode[] = [];
  let index = 0;
  let blockKey = 0;
  while (index < lines.length) {
    const line = lines[index];
    if (line.trim() === '') {
      index += 1;
      continue;
    }
    const fence = /^```(\w*)/.exec(line);
    if (fence) {
      const codeLines: string[] = [];
      index += 1;
      while (index < lines.length && !lines[index].startsWith('```')) {
        codeLines.push(lines[index]);
        index += 1;
      }
      index += 1;
      blocks.push(
        <pre key={`b-${blockKey}`} className="overflow-auto rounded-medium border border-default bg-muted p-3 font-mono text-body-small leading-[20px]">
          <code>{codeLines.join('\n')}</code>
        </pre>,
      );
      blockKey += 1;
      continue;
    }
    const heading = /^(#{1,6})\s+(.*)$/.exec(line);
    if (heading) {
      const level = heading[1].length;
      const content = renderInline(heading[2], `h-${blockKey}`);
      if (level === 1) blocks.push(<h1 key={`b-${blockKey}`} className="border-b border-muted pb-2 text-title-large font-semibold">{content}</h1>);
      else if (level === 2) blocks.push(<h2 key={`b-${blockKey}`} className="border-b border-muted pb-1.5 text-title-small font-semibold">{content}</h2>);
      else if (level === 3) blocks.push(<h3 key={`b-${blockKey}`} className="text-body-large font-semibold">{content}</h3>);
      else blocks.push(<h4 key={`b-${blockKey}`} className="text-body-medium font-semibold">{content}</h4>);
      blockKey += 1;
      index += 1;
      continue;
    }
    if (/^\s*[-*+]\s+/.test(line) || /^\s*\d+\.\s+/.test(line)) {
      const ordered = /^\s*\d+\.\s+/.test(line);
      const items: string[] = [];
      while (index < lines.length && (ordered ? /^\s*\d+\.\s+/.test(lines[index]) : /^\s*[-*+]\s+/.test(lines[index]))) {
        items.push(lines[index].replace(/^\s*(?:[-*+]|\d+\.)\s+/, ''));
        index += 1;
      }
      const ListTag = ordered ? 'ol' : 'ul';
      blocks.push(
        <ListTag key={`b-${blockKey}`} className={`flex flex-col gap-1 pl-6 ${ordered ? 'list-decimal' : 'list-disc'}`}>
          {items.map((item, itemIndex) => (
            <li key={itemIndex}>{renderInline(item, `li-${blockKey}-${itemIndex}`)}</li>
          ))}
        </ListTag>,
      );
      blockKey += 1;
      continue;
    }
    const paragraph: string[] = [];
    while (
      index < lines.length &&
      lines[index].trim() !== '' &&
      !/^(#{1,6})\s+/.test(lines[index]) &&
      !lines[index].startsWith('```')
    ) {
      paragraph.push(lines[index]);
      index += 1;
    }
    blocks.push(
      <p key={`b-${blockKey}`} className="text-body-ui leading-body-ui">
        {renderInline(paragraph.join(' '), `p-${blockKey}`)}
      </p>,
    );
    blockKey += 1;
  }
  return <div className="flex min-w-0 flex-col gap-3 break-words text-default">{blocks}</div>;
}
