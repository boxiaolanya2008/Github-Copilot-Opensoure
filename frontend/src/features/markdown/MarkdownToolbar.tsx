import type { MarkdownFormatAction, MarkdownSnippet, MarkdownToolbarProps } from './types';

export const MARKDOWN_FORMAT_SNIPPETS: Record<MarkdownFormatAction, MarkdownSnippet> = {
  bold: { before: '**', after: '**', placeholder: 'bold text' },
  italic: { before: '*', after: '*', placeholder: 'italic text' },
  strikethrough: { before: '~~', after: '~~', placeholder: 'strikethrough' },
  heading: { before: '## ', after: '', placeholder: 'Heading', linePrefix: '## ' },
  link: { before: '[', after: '](https://)', placeholder: 'link text' },
  inlineCode: { before: '`', after: '`', placeholder: 'code' },
  codeBlock: { before: '```\n', after: '\n```', placeholder: 'code' },
  quote: { before: '> ', after: '', placeholder: 'quote', linePrefix: '> ' },
  bulletList: { before: '- ', after: '', placeholder: 'list item', linePrefix: '- ' },
  numberedList: { before: '1. ', after: '', placeholder: 'list item', linePrefix: '1. ' },
  taskList: { before: '- [ ] ', after: '', placeholder: 'task', linePrefix: '- [ ] ' },
  table: {
    before: '| Column 1 | Column 2 |\n| --- | --- |\n| ',
    after: ' |  |',
    placeholder: 'value',
  },
  horizontalRule: { before: '\n---\n', after: '', placeholder: '' },
};

const FORMAT_ACTIONS: MarkdownFormatAction[] = [
  'bold',
  'italic',
  'strikethrough',
  'heading',
  'link',
  'inlineCode',
  'codeBlock',
  'quote',
  'bulletList',
  'numberedList',
  'taskList',
  'table',
  'horizontalRule',
];

const ACTION_LABELS: Record<MarkdownFormatAction, { label: string; title: string }> = {
  bold: { label: 'B', title: 'Bold' },
  italic: { label: 'I', title: 'Italic' },
  strikethrough: { label: 'S', title: 'Strikethrough' },
  heading: { label: 'H', title: 'Heading' },
  link: { label: 'Link', title: 'Link' },
  inlineCode: { label: 'Code', title: 'Inline code' },
  codeBlock: { label: 'Block', title: 'Code block' },
  quote: { label: 'Quote', title: 'Blockquote' },
  bulletList: { label: 'List', title: 'Bulleted list' },
  numberedList: { label: '1.', title: 'Numbered list' },
  taskList: { label: 'Task', title: 'Task list' },
  table: { label: 'Table', title: 'Table' },
  horizontalRule: { label: 'Rule', title: 'Horizontal rule' },
};

export function MarkdownToolbar({ onAction, disabled = false, className, actions }: MarkdownToolbarProps) {
  const visibleActions = actions ?? FORMAT_ACTIONS;
  return (
    <div
      className={className ? `md-toolbar ${className}` : 'md-toolbar'}
      role="toolbar"
      aria-label="Markdown formatting"
    >
      {visibleActions.map((action) => {
        const meta = ACTION_LABELS[action];
        return (
          <button
            key={action}
            type="button"
            className={`md-toolbar-button md-toolbar-button--${action}`}
            title={meta.title}
            aria-label={meta.title}
            disabled={disabled}
            onClick={() => onAction?.(action, MARKDOWN_FORMAT_SNIPPETS[action])}
          >
            {meta.label}
          </button>
        );
      })}
    </div>
  );
}
