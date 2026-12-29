import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { InlineChart } from '@/features/charts';
import { CodeBlock } from './CodeBlock';
import { MathExpression } from './math';
import { MermaidDiagram } from './MermaidDiagram';
import {
  parseMarkdown,
  slugifyHeading,
  type BlockNode,
  type InlineNode,
  type ListItemNode,
  type TableAlign,
} from './parser';

const SIZE_CLASS = {
  small: 'prose-sm',
  medium: 'prose-base',
  large: 'prose-lg',
} as const;

const UNSAFE_SCHEME_RE = /^(?:javascript|vbscript|file):/i;

export function sanitizeUrl(raw: string, allowImageData: boolean): string | undefined {
  const trimmed = raw.trim();
  if (!trimmed) return undefined;
  const compact = trimmed.replace(/[\u0000-\u0020]/g, '');
  if (UNSAFE_SCHEME_RE.test(compact)) return undefined;
  if (/^data:/i.test(compact)) {
    if (!allowImageData || !/^data:image\/(?:png|jpe?g|gif|webp|avif);/i.test(trimmed)) return undefined;
  }
  return trimmed;
}

function isExternalHref(href: string): boolean {
  return /^(?:https?:)?\/\//i.test(href) || /^mailto:/i.test(href);
}

function renderInline(nodes: InlineNode[], keyPrefix = ''): ReactNode[] {
  return nodes.map((node, index) => {
    const key = `${keyPrefix}${index}`;
    switch (node.type) {
      case 'text':
        return node.text;
      case 'strong':
        return <strong key={key}>{renderInline(node.children, `${key}-`)}</strong>;
      case 'emphasis':
        return <em key={key}>{renderInline(node.children, `${key}-`)}</em>;
      case 'delete':
        return <del key={key}>{renderInline(node.children, `${key}-`)}</del>;
      case 'code':
        return (
          <code key={key} className="bg-muted text-default">
            {node.text}
          </code>
        );
      case 'link': {
        const href = sanitizeUrl(node.href, false);
        const children = renderInline(node.children, `${key}-`);
        if (!href) return <span key={key}>{children}</span>;
        const external = isExternalHref(href);
        return (
          <a
            key={key}
            href={href}
            title={node.title}
            data-selectable="true"
            target={external ? '_blank' : undefined}
            rel={external ? 'noopener noreferrer' : undefined}
            className="!cursor-pointer rounded-small bg-transparent p-0 text-left text-accent hover:underline focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-focus-default"
          >
            {children}
          </a>
        );
      }
      case 'image': {
        const src = sanitizeUrl(node.src, true);
        if (!src) return <span key={key}>{node.alt}</span>;
        return (
          <img
            key={key}
            src={src}
            alt={node.alt}
            title={node.title}
            loading="lazy"
            className="inline max-w-full rounded-medium"
          />
        );
      }
      case 'break':
        return <br key={key} />;
      case 'math':
        return <MathExpression key={key} expression={node.text} display={node.display} />;
    }
  });
}

interface RenderContext {
  headingSlugs: WeakMap<object, string>;
}

function renderListItems(items: ListItemNode[], ctx: RenderContext, keyPrefix: string): ReactNode[] {
  return items.map((item, index) => {
    const key = `${keyPrefix}${index}`;
    const isTask = item.checked !== undefined;
    const content = item.tight
      ? item.children.flatMap((child, childIndex) =>
          child.type === 'paragraph' ? renderInline(child.children, `${key}-p${childIndex}-`) : [renderBlock(child, `${key}-b${childIndex}`, ctx)],
        )
      : item.children.map((child, childIndex) => renderBlock(child, `${key}-b${childIndex}`, ctx));

    if (isTask) {
      return (
        <li key={key} className="task-list-item" data-task-state={item.checked ? 'checked' : 'unchecked'}>
          <span
            role="checkbox"
            tabIndex={-1}
            aria-checked={item.checked}
            aria-disabled="true"
            aria-label={`Task ${index + 1}`}
            data-task-checkbox=""
          />
          {content}
        </li>
      );
    }
    return <li key={key}>{content}</li>;
  });
}

function TableBlock({ node, keyPrefix }: { node: Extract<BlockNode, { type: 'table' }>; keyPrefix: string }) {
  const containerRef = useRef<HTMLDivElement>(null);
  const tableRef = useRef<HTMLTableElement>(null);
  const [overflowing, setOverflowing] = useState(false);

  useEffect(() => {
    const container = containerRef.current;
    const table = tableRef.current;
    if (!container || !table) return;
    const measure = () => setOverflowing(container.scrollWidth > container.clientWidth + 1);
    measure();
    if (typeof ResizeObserver !== 'function') return;
    const observer = new ResizeObserver(measure);
    observer.observe(container);
    observer.observe(table);
    return () => observer.disconnect();
  }, []);

  const alignStyle = (align: TableAlign) => (align ? { textAlign: align } : undefined);

  return (
    <div
      ref={containerRef}
      tabIndex={overflowing ? 0 : undefined}
      role={overflowing ? 'group' : undefined}
      aria-label={overflowing ? 'Scrollable table' : undefined}
      className="markdown-breakout markdown-table-scroll outline-none focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-focus-default"
    >
      <table ref={tableRef}>
        <thead>
          <tr>
            {node.head.map((cell, index) => (
              <th key={index} style={alignStyle(node.align[index] ?? null)}>
                {renderInline(cell, `${keyPrefix}-h${index}-`)}
              </th>
            ))}
          </tr>
        </thead>
        {node.rows.length > 0 ? (
          <tbody>
            {node.rows.map((row, rowIndex) => (
              <tr key={rowIndex}>
                {row.map((cell, cellIndex) => (
                  <td key={cellIndex} style={alignStyle(node.align[cellIndex] ?? null)}>
                    {renderInline(cell, `${keyPrefix}-r${rowIndex}c${cellIndex}-`)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        ) : null}
      </table>
    </div>
  );
}

function renderBlock(block: BlockNode, key: string, ctx: RenderContext): ReactNode {
  switch (block.type) {
    case 'heading': {
      const Tag = `h${block.depth}` as const;
      const headingSlug = ctx.headingSlugs.get(block) ?? slugifyHeading('');
      return (
        <Tag
          key={key}
          data-heading-slug={headingSlug}
          data-heading-legacy-slug={headingSlug}
          data-selectable="true"
        >
          {renderInline(block.children, `${key}-`)}
        </Tag>
      );
    }
    case 'paragraph':
      return <p key={key}>{renderInline(block.children, `${key}-`)}</p>;
    case 'code': {
      const language = block.language ?? '';
      if (language === 'mermaid' || language === 'mmd') {
        return <MermaidDiagram key={key} code={block.code} className="my-4" />;
      }
      if (language === 'chart') {
        return <InlineChart key={key} code={block.code} />;
      }
      return (
        <CodeBlock
          key={key}
          code={block.code}
          language={language || 'plaintext'}
          showHeader
          size="medium"
          className="my-4"
        />
      );
    }
    case 'blockquote':
      return <blockquote key={key}>{block.children.map((child, index) => renderBlock(child, `${key}-${index}`, ctx))}</blockquote>;
    case 'list': {
      const hasTask = block.items.some((item) => item.checked !== undefined);
      const Tag = block.ordered ? 'ol' : 'ul';
      return (
        <Tag
          key={key}
          start={block.ordered && block.start !== 1 ? block.start : undefined}
          dir={hasTask ? 'ltr' : 'auto'}
          className={hasTask ? 'contains-task-list' : undefined}
        >
          {renderListItems(block.items, ctx, `${key}-`)}
        </Tag>
      );
    }
    case 'table':
      return <TableBlock key={key} node={block} keyPrefix={key} />;
    case 'hr':
      return <hr key={key} />;
    case 'math':
      return <MathExpression key={key} expression={block.text} display />;
  }
}

export interface MarkdownViewProps {
  content: string;
  streaming?: boolean;
  className?: string;
  size?: keyof typeof SIZE_CLASS;
  tone?: 'default' | 'muted';
  compact?: boolean;
}

export function MarkdownView({
  content,
  streaming = false,
  className,
  size = 'small',
  tone = 'default',
  compact = false,
}: MarkdownViewProps) {
  const blocks = useMemo(() => parseMarkdown(content), [content]);
  const ctx = useMemo<RenderContext>(() => {
    const headingSlugs = new WeakMap<object, string>();
    const counts = new Map<string, number>();
    const collectHeadings = (list: BlockNode[]) => {
      for (const block of list) {
        if (block.type === 'heading') {
          const base = slugifyHeading(renderPlainHeading(block.children));
          let candidate = base;
          let count = counts.get(base) ?? 0;
          while (counts.has(candidate)) {
            count += 1;
            candidate = `${base}-${count}`;
          }
          counts.set(base, count);
          counts.set(candidate, 0);
          headingSlugs.set(block, candidate);
        } else if (block.type === 'blockquote') {
          collectHeadings(block.children);
        } else if (block.type === 'list') {
          for (const item of block.items) collectHeadings(item.children);
        }
      }
    };
    collectHeadings(blocks);
    return { headingSlugs };
  }, [blocks]);

  const rootClass = [
    'prose',
    SIZE_CLASS[size],
    'w-full',
    'min-w-0',
    'max-w-none',
    tone === 'muted' ? 'text-muted' : 'text-default',
    '[&_.katex-display]:overflow-x-auto',
    '[&_.katex-display]:overflow-y-hidden',
    className ?? '',
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <div
      data-markdown-root=""
      data-markdown-breakout=""
      data-selectable="true"
      data-markdown-compact={compact ? '' : undefined}
      className={rootClass}
    >
      {blocks.map((block, index) => renderBlock(block, `b${index}`, ctx))}
      {streaming ? (
        <span
          data-streaming-cursor=""
          aria-hidden="true"
          className="inline-block animate-pulse align-baseline"
          style={{ width: '0.5ch', height: '1em', marginLeft: '2px', verticalAlign: 'text-bottom', background: 'currentColor' }}
        />
      ) : null}
    </div>
  );
}

function renderPlainHeading(nodes: InlineNode[]): string {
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
          return renderPlainHeading(node.children);
        case 'image':
          return node.alt;
        case 'break':
          return ' ';
      }
    })
    .join('');
}

export default MarkdownView;
