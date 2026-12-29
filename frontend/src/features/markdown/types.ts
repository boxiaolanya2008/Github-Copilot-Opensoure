export type HeadingDepth = 1 | 2 | 3 | 4 | 5 | 6;

export type TableAlignment = 'left' | 'center' | 'right' | null;

export type InlineNode =
  | { type: 'text'; value: string }
  | { type: 'strong'; children: InlineNode[] }
  | { type: 'emphasis'; children: InlineNode[] }
  | { type: 'strike'; children: InlineNode[] }
  | { type: 'code'; value: string }
  | { type: 'math'; value: string; display: boolean }
  | { type: 'link'; href: string; title?: string; children: InlineNode[] }
  | { type: 'image'; src: string; alt: string; title?: string }
  | { type: 'break' };

export interface MarkdownListItem {
  /** Null when the item is a plain list item rather than a task item. */
  checked: boolean | null;
  blocks: MarkdownBlock[];
}

export type MarkdownBlock =
  | { type: 'heading'; depth: HeadingDepth; children: InlineNode[] }
  | { type: 'paragraph'; children: InlineNode[] }
  | { type: 'code'; language: string; value: string; closed: boolean }
  | { type: 'mermaid'; value: string }
  | { type: 'math'; value: string }
  | { type: 'blockquote'; blocks: MarkdownBlock[] }
  | { type: 'list'; ordered: boolean; start: number; items: MarkdownListItem[] }
  | {
      type: 'table';
      alignments: TableAlignment[];
      header: InlineNode[][];
      rows: InlineNode[][][];
    }
  | { type: 'hr' };

export interface MarkdownViewProps {
  content: string;
  streaming?: boolean;
  className?: string;
}

export interface CommentEntry {
  id: string;
  author: string;
  body: string;
  avatarUrl?: string;
  createdAt?: string;
  resolved?: boolean;
  replies?: CommentEntry[];
}

export interface CommentThreadProps {
  comments: CommentEntry[];
  resolved?: boolean;
  className?: string;
  onReply?: (commentId: string | null, body: string) => void;
  onResolve?: (resolved: boolean) => void;
}

export type MarkdownFormatAction =
  | 'bold'
  | 'italic'
  | 'strikethrough'
  | 'heading'
  | 'link'
  | 'inlineCode'
  | 'codeBlock'
  | 'quote'
  | 'bulletList'
  | 'numberedList'
  | 'taskList'
  | 'table'
  | 'horizontalRule';

export interface MarkdownSnippet {
  before: string;
  after: string;
  placeholder: string;
  linePrefix?: string;
}

export interface MarkdownToolbarProps {
  onAction?: (action: MarkdownFormatAction, snippet: MarkdownSnippet) => void;
  disabled?: boolean;
  className?: string;
  actions?: MarkdownFormatAction[];
}
