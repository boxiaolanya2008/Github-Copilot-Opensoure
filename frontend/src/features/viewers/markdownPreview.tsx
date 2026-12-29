import { useEffect, useMemo, useState, type ComponentType, type ReactNode } from 'react';
import { cx } from '@/lib/utils';

export interface MarkdownViewContract {
  content: string;
  className?: string;
  streaming?: boolean;
}

type MarkdownViewComponent = ComponentType<MarkdownViewContract>;

const remoteMarkdownLoaders: Record<string, () => Promise<{ MarkdownView?: MarkdownViewComponent }>> = {
  ...import.meta.glob<{ MarkdownView?: MarkdownViewComponent }>('../markdown/index.tsx'),
  ...import.meta.glob<{ MarkdownView?: MarkdownViewComponent }>('../markdown/index.ts'),
};

let resolvedMarkdownView: MarkdownViewComponent | null = null;
let markdownViewPromise: Promise<MarkdownViewComponent | null> | null = null;

function loadRemoteMarkdownView(): Promise<MarkdownViewComponent | null> {
  if (markdownViewPromise) return markdownViewPromise;
  markdownViewPromise = (async () => {
    for (const loadModule of Object.values(remoteMarkdownLoaders)) {
      try {
        const loaded = await loadModule();
        if (loaded && typeof loaded.MarkdownView === 'function') return loaded.MarkdownView;
      } catch {
        continue;
      }
    }
    return null;
  })();
  return markdownViewPromise;
}

export function useRemoteMarkdownView(): MarkdownViewComponent | null {
  const [component, setComponent] = useState<MarkdownViewComponent | null>(resolvedMarkdownView);

  useEffect(() => {
    if (resolvedMarkdownView) return;
    let active = true;
    void loadRemoteMarkdownView().then((loaded) => {
      if (loaded) resolvedMarkdownView = loaded;
      if (active) setComponent(loaded);
    });
    return () => {
      active = false;
    };
  }, []);

  return component;
}

function isSafeUrl(url: string): boolean {
  const trimmed = url.trim();
  if (!trimmed) return false;
  if (/^(https?:|mailto:|tel:)/i.test(trimmed)) return true;
  return !/^[a-z][a-z0-9+.-]*:/i.test(trimmed);
}

function renderInline(text: string, keyPrefix: string): ReactNode[] {
  const nodes: ReactNode[] = [];
  let buffer = '';
  let cursor = 0;
  let counter = 0;

  const pushBuffer = (): void => {
    if (!buffer) return;
    nodes.push(buffer);
    buffer = '';
  };
  const pushNode = (node: ReactNode): void => {
    pushBuffer();
    nodes.push(node);
  };

  while (cursor < text.length) {
    const char = text[cursor];

    if (char === '\\' && cursor + 1 < text.length) {
      buffer += text[cursor + 1];
      cursor += 2;
      continue;
    }

    if (char === '\n') {
      pushNode(<br key={`${keyPrefix}-br-${counter++}`} />);
      cursor += 1;
      continue;
    }

    if (char === '`') {
      let tickCount = 1;
      while (text[cursor + tickCount] === '`') tickCount += 1;
      const marker = '`'.repeat(tickCount);
      const end = text.indexOf(marker, cursor + tickCount);
      if (end !== -1) {
        const code = text.slice(cursor + tickCount, end);
        pushNode(<code key={`${keyPrefix}-code-${counter++}`}>{code.length > 1 ? code.replace(/^ | $/g, '') : code}</code>);
        cursor = end + tickCount;
        continue;
      }
    }

    if (text.startsWith('![', cursor)) {
      const labelEnd = text.indexOf('](', cursor + 2);
      const urlEnd = labelEnd === -1 ? -1 : text.indexOf(')', labelEnd + 2);
      if (labelEnd !== -1 && urlEnd !== -1) {
        const alt = text.slice(cursor + 2, labelEnd);
        const src = text.slice(labelEnd + 2, urlEnd).trim();
        if (isSafeUrl(src)) {
          pushNode(<img key={`${keyPrefix}-img-${counter++}`} src={src} alt={alt} loading="lazy" />);
          cursor = urlEnd + 1;
          continue;
        }
      }
    }

    if (char === '[') {
      const labelEnd = text.indexOf('](', cursor + 1);
      const urlEnd = labelEnd === -1 ? -1 : text.indexOf(')', labelEnd + 2);
      if (labelEnd !== -1 && urlEnd !== -1) {
        const label = text.slice(cursor + 1, labelEnd);
        const href = text.slice(labelEnd + 2, urlEnd).trim();
        if (isSafeUrl(href)) {
          pushNode(
            <a key={`${keyPrefix}-link-${counter++}`} href={href} target="_blank" rel="noreferrer noopener">
              {renderInline(label || href, `${keyPrefix}-link-${counter}`)}
            </a>,
          );
          cursor = urlEnd + 1;
          continue;
        }
      }
    }

    const strongMarker = text.startsWith('**', cursor) ? '**' : text.startsWith('__', cursor) ? '__' : null;
    if (strongMarker) {
      const end = text.indexOf(strongMarker, cursor + 2);
      if (end > cursor + 2) {
        pushNode(
          <strong key={`${keyPrefix}-strong-${counter++}`}>
            {renderInline(text.slice(cursor + 2, end), `${keyPrefix}-strong-${counter}`)}
          </strong>,
        );
        cursor = end + 2;
        continue;
      }
    }

    if (text.startsWith('~~', cursor)) {
      const end = text.indexOf('~~', cursor + 2);
      if (end > cursor + 2) {
        pushNode(
          <del key={`${keyPrefix}-del-${counter++}`}>
            {renderInline(text.slice(cursor + 2, end), `${keyPrefix}-del-${counter}`)}
          </del>,
        );
        cursor = end + 2;
        continue;
      }
    }

    if (char === '*' || char === '_') {
      const insideWord = char === '_' && cursor > 0 && /[A-Za-z0-9]/.test(text[cursor - 1]);
      if (!insideWord) {
        const end = text.indexOf(char, cursor + 1);
        if (end > cursor + 1) {
          pushNode(
            <em key={`${keyPrefix}-em-${counter++}`}>
              {renderInline(text.slice(cursor + 1, end), `${keyPrefix}-em-${counter}`)}
            </em>,
          );
          cursor = end + 1;
          continue;
        }
      }
    }

    buffer += char;
    cursor += 1;
  }

  pushBuffer();
  return nodes;
}

const LIST_PATTERN = /^\s{0,3}([-*+]|\d{1,9}[.)])\s+(.*)$/;
const TASK_PATTERN = /^\[([ xX])\]\s+(.*)$/;
const HEADING_PATTERN = /^\s{0,3}(#{1,6})\s+(.*?)\s*#*\s*$/;
const DIVIDER_PATTERN = /^\s{0,3}([-*_])(?:\s*\1){2,}\s*$/;
const QUOTE_PATTERN = /^\s{0,3}>\s?/;
const FENCE_PATTERN = /^\s{0,3}(`{3,}|~{3,})\s*([^\s`]*)\s*$/;

function isFenceClose(line: string, fenceChar: string, minLength: number): boolean {
  const trimmed = line.trim();
  if (trimmed.length < minLength) return false;
  return [...trimmed].every((char) => char === fenceChar);
}

function startsBlock(line: string): boolean {
  return (
    FENCE_PATTERN.test(line) ||
    HEADING_PATTERN.test(line) ||
    DIVIDER_PATTERN.test(line) ||
    QUOTE_PATTERN.test(line) ||
    LIST_PATTERN.test(line)
  );
}

function renderMarkdownBlocks(source: string, keyPrefix: string): ReactNode[] {
  const lines = source.replace(/\r\n?/g, '\n').split('\n');
  const blocks: ReactNode[] = [];
  let cursor = 0;
  let counter = 0;
  const nextKey = (label: string): string => `${keyPrefix}-${label}-${counter++}`;

  while (cursor < lines.length) {
    const line = lines[cursor];

    if (!line.trim()) {
      cursor += 1;
      continue;
    }

    const fenceMatch = FENCE_PATTERN.exec(line);
    if (fenceMatch) {
      const fenceChar = fenceMatch[1][0];
      const fenceLength = fenceMatch[1].length;
      const language = fenceMatch[2];
      cursor += 1;
      const codeLines: string[] = [];
      while (cursor < lines.length && !isFenceClose(lines[cursor], fenceChar, fenceLength)) {
        codeLines.push(lines[cursor]);
        cursor += 1;
      }
      if (cursor < lines.length) cursor += 1;
      blocks.push(
        <div className="fv-md-code" key={nextKey('code')}>
          {language ? <div className="fv-md-code__lang">{language}</div> : null}
          <pre>
            <code>{codeLines.join('\n')}</code>
          </pre>
        </div>,
      );
      continue;
    }

    const headingMatch = HEADING_PATTERN.exec(line);
    if (headingMatch) {
      const level = headingMatch[1].length;
      const content = headingMatch[2];
      const key = nextKey('heading');
      const children = renderInline(content, key);
      if (level === 1) blocks.push(<h1 key={key}>{children}</h1>);
      else if (level === 2) blocks.push(<h2 key={key}>{children}</h2>);
      else if (level === 3) blocks.push(<h3 key={key}>{children}</h3>);
      else if (level === 4) blocks.push(<h4 key={key}>{children}</h4>);
      else if (level === 5) blocks.push(<h5 key={key}>{children}</h5>);
      else blocks.push(<h6 key={key}>{children}</h6>);
      cursor += 1;
      continue;
    }

    if (DIVIDER_PATTERN.test(line)) {
      blocks.push(<hr key={nextKey('divider')} />);
      cursor += 1;
      continue;
    }

    if (QUOTE_PATTERN.test(line)) {
      const quoteLines: string[] = [];
      while (cursor < lines.length && QUOTE_PATTERN.test(lines[cursor])) {
        quoteLines.push(lines[cursor].replace(QUOTE_PATTERN, ''));
        cursor += 1;
      }
      const key = nextKey('quote');
      blocks.push(<blockquote key={key}>{renderMarkdownBlocks(quoteLines.join('\n'), key)}</blockquote>);
      continue;
    }

    const listMatch = LIST_PATTERN.exec(line);
    if (listMatch) {
      const ordered = /\d/.test(listMatch[1]);
      const items: ReactNode[] = [];
      while (cursor < lines.length) {
        const itemMatch = LIST_PATTERN.exec(lines[cursor]);
        if (!itemMatch) break;
        if (/\d/.test(itemMatch[1]) !== ordered) break;
        const itemText = itemMatch[2];
        const itemKey = nextKey('item');
        const taskMatch = TASK_PATTERN.exec(itemText);
        if (taskMatch) {
          items.push(
            <li key={itemKey} className="fv-md-task-item">
              <input type="checkbox" checked={taskMatch[1].toLowerCase() === 'x'} readOnly disabled />
              <span>{renderInline(taskMatch[2], itemKey)}</span>
            </li>,
          );
        } else {
          items.push(<li key={itemKey}>{renderInline(itemText, itemKey)}</li>);
        }
        cursor += 1;
      }
      const key = nextKey('list');
      if (ordered) {
        const startMatch = listMatch[1].match(/^(\d+)/);
        const start = startMatch ? Number(startMatch[1]) : 1;
        blocks.push(
          <ol key={key} start={start === 1 ? undefined : start}>
            {items}
          </ol>,
        );
      } else {
        blocks.push(<ul key={key}>{items}</ul>);
      }
      continue;
    }

    const paragraphLines: string[] = [line];
    cursor += 1;
    while (cursor < lines.length && lines[cursor].trim() && !startsBlock(lines[cursor])) {
      paragraphLines.push(lines[cursor]);
      cursor += 1;
    }
    const key = nextKey('paragraph');
    blocks.push(<p key={key}>{renderInline(paragraphLines.join('\n'), key)}</p>);
  }

  return blocks;
}

export interface MarkdownPreviewProps {
  content: string;
  className?: string;
}

export function BuiltinMarkdownPreview({ content, className }: MarkdownPreviewProps) {
  const blocks = useMemo(() => renderMarkdownBlocks(content, 'md'), [content]);
  return <div className={cx('fv-markdown-preview', className)}>{blocks}</div>;
}

export function MarkdownPreview({ content, className }: MarkdownPreviewProps) {
  const RemoteMarkdownView = useRemoteMarkdownView();
  if (RemoteMarkdownView) {
    return <RemoteMarkdownView content={content} className={cx('fv-markdown-preview', className)} />;
  }
  return <BuiltinMarkdownPreview content={content} className={className} />;
}
