import { useEffect, useRef } from 'react';
import type { CSSProperties, KeyboardEvent } from 'react';

export interface OfficeEditableTextProps {
  id?: string;
  value: string;
  readOnly?: boolean;
  ariaLabel?: string;
  className?: string;
  style?: CSSProperties;
  onInput: (value: string) => void;
  onFocus?: () => void;
  onBlur?: () => void;
  onKeyDown?: (event: KeyboardEvent<HTMLDivElement>) => void;
}

export function OfficeEditableText({
  id,
  value,
  readOnly = false,
  ariaLabel,
  className,
  style,
  onInput,
  onFocus,
  onBlur,
  onKeyDown,
}: OfficeEditableTextProps) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const node = ref.current;
    if (node && node.textContent !== value) node.textContent = value;
  }, [value]);

  return (
    <div
      id={id}
      ref={ref}
      role={readOnly ? undefined : 'textbox'}
      aria-label={ariaLabel}
      aria-multiline={false}
      aria-readonly={readOnly || undefined}
      contentEditable={!readOnly}
      suppressContentEditableWarning
      spellCheck={false}
      className={className}
      style={style}
      onInput={(event) => {
        if (readOnly) return;
        onInput(event.currentTarget.textContent ?? '');
      }}
      onFocus={onFocus}
      onBlur={onBlur}
      onKeyDown={onKeyDown}
    />
  );
}
