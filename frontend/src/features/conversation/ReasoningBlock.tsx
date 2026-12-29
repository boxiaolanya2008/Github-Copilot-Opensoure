import { useState } from 'react';
import { cx } from '@/lib/utils';

interface ReasoningBlockProps {
  text: string;
  defaultOpen?: boolean;
  streaming?: boolean;
}

export function ReasoningBlock({ text, defaultOpen = false, streaming = false }: ReasoningBlockProps) {
  const [open, setOpen] = useState(defaultOpen);

  return (
    <div className={cx('conv-reasoning', open && 'is-open')}>
      <button
        type="button"
        className="conv-reasoning-toggle"
        aria-expanded={open}
        onClick={() => setOpen((current) => !current)}
      >
        <span className="conv-reasoning-chevron" aria-hidden="true">
          <svg viewBox="0 0 12 12" width="10" height="10">
            <path fill="currentColor" d="M4 2l4 4-4 4z" />
          </svg>
        </span>
        <span className="conv-reasoning-label">{streaming ? 'Thinking' : 'Thought process'}</span>
      </button>
      {open && <div className="conv-reasoning-body">{text}</div>}
    </div>
  );
}
