export const CONVERSATION_TREE_LINE_CLASS =
  'pointer-events-none absolute top-0 bottom-0 left-[6.5px] w-0 border-l border-muted';

export interface ConversationTreeLineProps {
  active?: boolean;
  className?: string;
}

export function ConversationTreeLine({ active = false, className }: ConversationTreeLineProps) {
  const classes = className ? `${CONVERSATION_TREE_LINE_CLASS} ${className}` : CONVERSATION_TREE_LINE_CLASS;
  return (
    <div
      aria-hidden="true"
      data-conversation-tree-line=""
      data-active={active ? '' : undefined}
      className={classes}
    />
  );
}

export default ConversationTreeLine;
