import { useEffect, useRef, useState, type KeyboardEvent } from 'react';

function escapeHtml(value: string): string {
  return value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

export interface EditableTextBlockProps {
  text: string;
  placeholder?: string;
  className?: string;
  ariaLabel?: string;
  readOnly?: boolean;
  autoFocus?: boolean;
  onChange: (text: string) => void;
  onKeyDown?: (event: KeyboardEvent<HTMLDivElement>) => void;
  onFocus?: () => void;
}

function placeCaretAtEnd(element: HTMLElement) {
  const selection = window.getSelection();
  if (!selection) {
    return;
  }
  const range = document.createRange();
  range.selectNodeContents(element);
  range.collapse(false);
  selection.removeAllRanges();
  selection.addRange(range);
}

export function EditableTextBlock({
  text,
  placeholder,
  className,
  ariaLabel,
  readOnly = false,
  autoFocus = false,
  onChange,
  onKeyDown,
  onFocus,
}: EditableTextBlockProps) {
  const elementRef = useRef<HTMLDivElement | null>(null);
  const [initialHtml] = useState(() => escapeHtml(text));

  useEffect(() => {
    const element = elementRef.current;
    if (!element) {
      return;
    }
    if (element.textContent !== text) {
      element.textContent = text;
      if (document.activeElement === element) {
        placeCaretAtEnd(element);
      }
    }
  }, [text]);

  useEffect(() => {
    if (!autoFocus) {
      return;
    }
    const element = elementRef.current;
    if (!element) {
      return;
    }
    element.focus();
    placeCaretAtEnd(element);
  }, [autoFocus]);

  const classes = ['editable-text', className ?? ''].filter(Boolean).join(' ');

  return (
    <div
      ref={elementRef}
      className={classes}
      contentEditable={!readOnly}
      suppressContentEditableWarning
      dangerouslySetInnerHTML={{ __html: initialHtml }}
      role="textbox"
      aria-multiline="false"
      aria-label={ariaLabel}
      aria-readonly={readOnly}
      data-placeholder={placeholder}
      spellCheck
      onInput={(event) => onChange(event.currentTarget.textContent ?? '')}
      onKeyDown={onKeyDown}
      onFocus={onFocus}
      onClick={(event) => event.stopPropagation()}
    />
  );
}
