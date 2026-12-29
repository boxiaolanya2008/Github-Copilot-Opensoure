import { createElement, useMemo, type ReactNode } from 'react';
import { parseMarkdownBlocks } from './blockParser';
import { CodeBlock } from './CodeBlock';
import { MathExpression } from './math';
import { MermaidDiagram } from './MermaidDiagram';
import type { InlineNode, MarkdownBlock, MarkdownViewProps } from './types';

const HEADING_TAGS = { 1: 'h1', 2: 'h2', 3: 'h3', 4: 'h4', 5: 'h5', 6: 'h6' } as const;

function isExternalHref(href: string): boolean {
  return /^https?:\/\//i.test(href);
}

function renderInlineNodes(nodes: InlineNode[], keyPrefix: string): ReactNode[] {
  return nodes.map((node, index) => {
    const key = `${keyPrefix}-${index}`;
    switch (node.type) {
      case 'text':
        return <span key={key}>{node.value}</span>;
      case 'strong':
        return <strong key={key}>{renderInlineNodes(node.children, key)}</strong>;
      case 'emphasis':
        return <em key={key}>{renderInlineNodes(node.children, key)}</em>;
      case 'strike':
        return <del key={key}>{renderInlineNodes(node.children, key)}</del>;
      case 'code':
        return (
          <code key={key} className="md-inline-code">
            {node.value}
          </code>
        );
      case 'math':
        return <MathExpression key={key} tex={node.value} display={node.display} />;
      case 'link': {
        const external = isExternalHref(node.href);
        return (
          <a
            key={key}
            className="md-link"
            href={node.href}
            title={node.title}
            target={external ? '_blank' : undefined}
            rel={external ? 'noopener noreferrer' : undefined}
          >
            {renderInlineNodes(node.children, key)}
          </a>
        );
      }
      case 'image':
        return (
          <img
            key={key}
            className="md-image"
            src={node.src}
            alt={node.alt}
            title={node.title}
            loading="lazy"
          />
        );
      case 'break':
        return <br key={key} />;
      default:
        return null;
    }
  });
}

function renderListItemContent(block: MarkdownBlock, keyPrefix: string): ReactNode {
  if (block.type !== 'list') return renderBlock(block, keyPrefix);
  return renderList(block, keyPrefix);
}

function renderList(block: Extract<MarkdownBlock, { type: 'list' }>, keyPrefix: string): ReactNode {
  const ordered = block.ordered;
  const listClass = ordered ? 'md-list md-list--ordered' : 'md-list md-list--unordered';
  return createElement(
    ordered ? 'ol' : 'ul',
    { key: keyPrefix, className: listClass, start: ordered && block.start !== 1 ? block.start : undefined },
    block.items.map((item, itemIndex) => {
      const itemKey = `${keyPrefix}-item-${itemIndex}`;
      const isTask = item.checked !== null;
      return (
        <li key={itemKey} className={isTask ? 'md-list-item md-task-item' : 'md-list-item'}>
          {isTask ? (
            <input
              type="checkbox"
              className="md-task-checkbox"
              checked={item.checked === true}
              readOnly
              tabIndex={-1}
              aria-label={item.checked ? 'Completed task' : 'Incomplete task'}
            />
          ) : null}
          <div className={isTask ? 'md-task-content' : 'md-list-content'}>
            {item.blocks.map((inner, innerIndex) =>
              renderListItemContent(inner, `${itemKey}-${innerIndex}`),
            )}
          </div>
        </li>
      );
    }),
  );
}

function renderBlock(block: MarkdownBlock, key: string): ReactNode {
  switch (block.type) {
    case 'heading': {
      const tag = HEADING_TAGS[block.depth];
      return createElement(
        tag,
        { key, className: `md-heading md-heading--${block.depth}` },
        renderInlineNodes(block.children, key),
      );
    }
    case 'paragraph':
      return (
        <p key={key} className="md-paragraph">
          {renderInlineNodes(block.children, key)}
        </p>
      );
    case 'code':
      return <CodeBlock key={key} code={block.value} language={block.language} />;
    case 'mermaid':
      return <MermaidDiagram key={key} source={block.value} />;
    case 'math':
      return (
        <div key={key} className="md-math-block">
          <MathExpression tex={block.value} display />
        </div>
      );
    case 'blockquote':
      return (
        <blockquote key={key} className="md-blockquote">
          {renderBlocks(block.blocks, key)}
        </blockquote>
      );
    case 'list':
      return <div key={key}>{renderList(block, key)}</div>;
    case 'table':
      return (
        <div key={key} className="md-table-wrap">
          <table className="md-table">
            <thead>
              <tr>
                {block.header.map((cell, column) => (
                  <th
                    key={`${key}-h-${column}`}
                    style={block.alignments[column] ? { textAlign: block.alignments[column] ?? undefined } : undefined}
                  >
                    {renderInlineNodes(cell, `${key}-h-${column}`)}
                  </th>
                ))}
              </tr>
            </thead>
            {block.rows.length > 0 ? (
              <tbody>
                {block.rows.map((row, rowIndex) => (
                  <tr key={`${key}-r-${rowIndex}`}>
                    {row.map((cell, column) => (
                      <td
                        key={`${key}-r-${rowIndex}-${column}`}
                        style={
                          block.alignments[column]
                            ? { textAlign: block.alignments[column] ?? undefined }
                            : undefined
                        }
                      >
                        {renderInlineNodes(cell, `${key}-r-${rowIndex}-${column}`)}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            ) : null}
          </table>
        </div>
      );
    case 'hr':
      return <hr key={key} className="md-hr" />;
    default:
      return null;
  }
}

function renderBlocks(blocks: MarkdownBlock[], keyPrefix: string): ReactNode[] {
  return blocks.map((block, index) => renderBlock(block, `${keyPrefix}-${index}`));
}

export function MarkdownView({ content, streaming = false, className }: MarkdownViewProps) {
  const blocks = useMemo(() => parseMarkdownBlocks(content), [content]);
  const rootClass = className ? `md-root ${className}` : 'md-root';

  return (
    <div className={rootClass} data-streaming={streaming ? 'true' : undefined}>
      {renderBlocks(blocks, 'b')}
      {streaming ? <span className="md-streaming-cursor" aria-hidden="true" /> : null}
    </div>
  );
}

export type { MarkdownViewProps };
