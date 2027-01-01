import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from 'react';
import { createPortal } from 'react-dom';
import { computeComposerMenuPosition, type MenuPosition } from './ComposerMenu';
import { joinClassNames } from './composerStrings';

export interface SlashCommandOption {
  key: string;
  command: string;
  description: string;
  badge?: string;
  query?: string;
}

export interface SlashCommandMenuProps {
  open: boolean;
  options: SlashCommandOption[];
  activeIndex: number;
  onActiveIndexChange: (index: number) => void;
  onSelect: (option: SlashCommandOption) => void;
  onClose: () => void;
  className?: string;
}

// Original typeahead popup (CopilotRefStatusProvider-DFn...js `ic`, maxHeight `tc=288`, row estimate `nc=32`).
const MENU_MAX_HEIGHT = 288;
const EDGE = 8;
const GAP = 4;

// Original slash row (CopilotRefStatusProvider `oc`/`cc`) with explicit min-height and line-height so
// flex layouts can never collapse the row and overlap the command name with its description.
const ROW_CLASS =
  'relative flex w-full min-h-8 shrink-0 items-start gap-2 rounded-medium px-2.5 py-1.5 text-left text-body-small leading-body-small outline-none select-none focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-focus-default';
// Original accent-selected treatment (`ac` with accentSelected): hover fill plus the left accent bar.
const ROW_SELECTED_CLASS =
  'bg-control-transparent-hover after:absolute after:top-1/2 after:-left-0.5 after:h-5 after:w-1 after:-translate-y-1/2 after:rounded-full after:bg-accent-emphasis after:content-[""]';

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

interface ScrollRect {
  top: number;
  bottom: number;
}

interface ScrollableList {
  getBoundingClientRect(): ScrollRect;
  scrollTop: number;
}

interface ScrollOption {
  getBoundingClientRect(): ScrollRect;
  scrollIntoView?(options?: ScrollIntoViewOptions): void;
}

function samePosition(a: MenuPosition | null, b: MenuPosition): boolean {
  if (!a) return false;
  return a.top === b.top && a.bottom === b.bottom && a.left === b.left && a.right === b.right
    && a.width === b.width && a.maxHeight === b.maxHeight;
}

export function ensureOptionVisible(list: ScrollableList, option: ScrollOption): void {
  const listRect = list.getBoundingClientRect();
  const optionRect = option.getBoundingClientRect();
  const above = optionRect.top < listRect.top;
  const below = optionRect.bottom > listRect.bottom;
  if (!above && !below) return;
  if (typeof option.scrollIntoView === 'function') {
    option.scrollIntoView({ block: 'nearest' });
    return;
  }
  if (above) list.scrollTop -= listRect.top - optionRect.top;
  else list.scrollTop += optionRect.bottom - listRect.bottom;
}

// Original `Rr`: matched characters render as a muted accent highlight inside the name/description.
function highlightMatch(text: string, query: string, prefix = ''): ReactNode {
  const needle = query.trim().replace(/^\//, '');
  if (!needle) return <>{`${prefix}${text}`}</>;
  const parts = text.split(new RegExp(`(${escapeRegExp(needle)})`, 'ig'));
  if (parts.length === 1) return <>{`${prefix}${text}`}</>;
  let offset = 0;
  return (
    <>
      {prefix ? <span>{prefix}</span> : null}
      {parts.map((part) => {
        const key = `${offset}-${part}`;
        offset += part.length;
        if (!part) return null;
        return part.toLowerCase() === needle.toLowerCase() ? (
          <mark key={key} className="rounded-small bg-accent-muted text-accent">
            {part}
          </mark>
        ) : (
          <span key={key}>{part}</span>
        );
      })}
    </>
  );
}

export function SlashCommandMenu({
  open,
  options,
  activeIndex,
  onActiveIndexChange,
  onSelect,
  onClose,
  className,
}: SlashCommandMenuProps) {
  const anchorRef = useRef<HTMLSpanElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const [position, setPosition] = useState<MenuPosition | null>(null);
  const [thumb, setThumb] = useState({ height: 0, top: 0, opacity: 0 });

  const updatePosition = useCallback((event?: Event) => {
    const list = listRef.current;
    const target = event?.target;
    if (list && target instanceof Node && list.contains(target)) return;
    const anchor = anchorRef.current;
    if (!anchor) return;
    const rect = anchor.getBoundingClientRect();
    const computed = computeComposerMenuPosition({
      rect,
      viewport: { width: window.innerWidth, height: window.innerHeight },
      side: 'top',
      align: 'start',
      anchorWidth: true,
    });
    const next: MenuPosition = { ...computed, maxHeight: Math.min(computed.maxHeight, MENU_MAX_HEIGHT + GAP + EDGE) };
    setPosition((previous) => (samePosition(previous, next) ? previous : next));
  }, []);

  useLayoutEffect(() => {
    if (!open) {
      setPosition(null);
      return;
    }
    updatePosition();
    window.addEventListener('resize', updatePosition);
    window.addEventListener('scroll', updatePosition, true);
    return () => {
      window.removeEventListener('resize', updatePosition);
      window.removeEventListener('scroll', updatePosition, true);
    };
  }, [open, updatePosition]);

  const listMaxHeight = useMemo(() => {
    const available = position?.maxHeight ?? MENU_MAX_HEIGHT;
    return Math.max(120, Math.min(MENU_MAX_HEIGHT, available));
  }, [position]);

  const updateScrollbar = useCallback(() => {
    const list = listRef.current;
    if (!list) return;
    const { clientHeight, scrollHeight, scrollTop } = list;
    if (clientHeight <= 0 || scrollHeight <= clientHeight + 1) {
      setThumb((previous) => (previous.opacity === 0 && previous.height === 0 ? previous : { height: 0, top: 0, opacity: 0 }));
      return;
    }
    const height = Math.max(20, (clientHeight * clientHeight) / scrollHeight);
    const range = scrollHeight - clientHeight;
    const top = range > 0 ? (scrollTop / range) * (clientHeight - height) : 0;
    setThumb((previous) =>
      previous.height === height && previous.top === top && previous.opacity === 1
        ? previous
        : { height, top, opacity: 1 },
    );
  }, []);

  useEffect(() => {
    if (!open) return;
    const list = listRef.current;
    if (!list) return;
    updateScrollbar();
    list.addEventListener('scroll', updateScrollbar, { passive: true });
    const observer = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(updateScrollbar) : null;
    observer?.observe(list);
    return () => {
      list.removeEventListener('scroll', updateScrollbar);
      observer?.disconnect();
    };
  }, [open, options.length, updateScrollbar]);

  useEffect(() => {
    if (!open) return;
    const list = listRef.current;
    if (!list) return;
    const option = list.querySelector<HTMLElement>(`[data-typeahead-option-index="${activeIndex}"]`);
    if (!option) return;
    ensureOptionVisible(list, option);
    updateScrollbar();
  }, [activeIndex, options.length, open, updateScrollbar]);

  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.isComposing || event.defaultPrevented) return;
      if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
        if (options.length === 0) return;
        event.preventDefault();
        event.stopPropagation();
        const delta = event.key === 'ArrowDown' ? 1 : -1;
        onActiveIndexChange((activeIndex + delta + options.length) % options.length);
        return;
      }
      if (event.key === 'Enter' || event.key === 'Tab') {
        if (options.length === 0) return;
        event.preventDefault();
        event.stopPropagation();
        const option = options[activeIndex] ?? options[0];
        if (option) onSelect(option);
        return;
      }
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        onClose();
      }
    };
    document.addEventListener('keydown', handleKeyDown, true);
    return () => document.removeEventListener('keydown', handleKeyDown, true);
  }, [open, options, activeIndex, onActiveIndexChange, onSelect, onClose]);

  if (!open) return null;

  const style: CSSProperties = {
    position: 'fixed',
    zIndex: 80,
    ...(position?.top !== undefined ? { top: position.top } : {}),
    ...(position?.bottom !== undefined ? { bottom: position.bottom } : {}),
    ...(position?.left !== undefined ? { left: position.left } : {}),
    ...(position?.right !== undefined ? { right: position.right } : {}),
    ...(position?.width !== undefined ? { width: position.width } : {}),
    maxWidth: 'calc(100vw - 1rem)',
    backgroundColor: 'var(--background-color-floating, var(--surface-fill-floating, var(--background-color-default, #ffffff)))',
    color: 'var(--text-color-default, #1f2328)',
    border: '1px solid var(--border-color-muted, var(--shadow-border-ring-color, #d1d9e0))',
    borderRadius: 'var(--border-radius-large, 12px)',
    boxShadow: 'var(--shadow-floating-border-medium, 0 8px 24px rgba(0, 0, 0, 0.16))',
    visibility: position ? undefined : 'hidden',
  };

  return (
    <>
      <span ref={anchorRef} aria-hidden="true" className="pointer-events-none absolute inset-0" />
      {createPortal(
        <div
          ref={menuRef}
          data-composer-menu=""
          data-rich-composer-typeahead-menu=""
          role="dialog"
          style={style}
          className={joinClassNames(
            'z-context-menu flex min-w-48 flex-col rounded-large surface-floating bg-clip-padding p-2 text-default',
            className,
          )}
          onMouseDown={(event) => event.preventDefault()}
        >
          <div className="relative flex min-h-0 flex-col">
            <div
              ref={listRef}
              role="listbox"
              aria-label="Slash command, skill, and MCP suggestions"
              className="relative min-h-0 overflow-y-auto overscroll-contain outline-none"
              style={{ maxHeight: listMaxHeight, scrollbarWidth: 'none' }}
            >
              {options.length === 0 ? (
                <div className="px-2.5 py-1.5 text-body-small text-muted">No results found.</div>
              ) : (
                options.map((option, index) => {
                  const selected = index === activeIndex;
                  return (
                    <div
                      key={option.key}
                      id={`slash-option-${option.key}`}
                      role="option"
                      tabIndex={-1}
                      aria-selected={selected}
                      data-highlighted={selected ? '' : undefined}
                      data-typeahead-option-index={index}
                      className={joinClassNames(ROW_CLASS, selected && ROW_SELECTED_CLASS)}
                      onMouseDown={(event) => event.preventDefault()}
                      onPointerMove={() => {
                        if (!selected) onActiveIndexChange(index);
                      }}
                      onClick={() => onSelect(option)}
                    >
                      <span className="flex min-w-0 flex-1 items-center gap-2 text-body-small">
                        <span className="shrink-0 font-semibold text-default">
                          {highlightMatch(option.command.startsWith('/') ? option.command.slice(1) : option.command, option.query ?? '', '/')}
                        </span>
                        {option.description ? (
                          <span
                            data-typeahead-option-description=""
                            className="min-w-0 flex-1 truncate text-muted"
                          >
                            {highlightMatch(option.description, option.query ?? '')}
                          </span>
                        ) : null}
                        {option.badge ? (
                          <span className="shrink-0 text-body-small text-muted">{option.badge}</span>
                        ) : null}
                      </span>
                    </div>
                  );
                })
              )}
            </div>
            <div
              aria-hidden="true"
              data-testid="custom-scrollbar-thumb"
              className="pointer-events-none absolute right-0.5 top-0 z-20 w-2 rounded-full transition-colors"
              style={{
                height: thumb.height,
                transform: `translateY(${thumb.top}px)`,
                opacity: thumb.opacity,
                backgroundColor: 'var(--app-scrollbar-thumb-color, rgba(110, 118, 129, 0.4))',
              }}
            />
          </div>
        </div>,
        document.body,
      )}
    </>
  );
}
