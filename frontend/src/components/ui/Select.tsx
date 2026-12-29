import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent as ReactKeyboardEvent,
  type ReactNode,
} from 'react';
import { createPortal } from 'react-dom';
import { cn } from './cn';

export type SelectSize = 'small' | 'medium' | 'large';

export interface SelectOption<T extends string = string> {
  value: T;
  label: string;
  description?: string;
  disabled?: boolean;
  leadingVisual?: ReactNode;
}

export interface SelectProps<T extends string = string> {
  value?: T | null;
  onChange?: (value: T) => void;
  options: ReadonlyArray<SelectOption<T>>;
  placeholder?: string;
  size?: SelectSize;
  disabled?: boolean;
  className?: string;
  id?: string;
  ariaLabel?: string;
  describedBy?: string;
  'aria-label'?: string;
  'aria-describedby'?: string;
  'aria-labelledby'?: string;
}

export function findEnabledIndex(options: ReadonlyArray<{ disabled?: boolean }>, from: number, step: 1 | -1): number {
  const count = options.length;
  if (count === 0) return -1;
  for (let offset = 0; offset < count; offset += 1) {
    const index = (((from + step * offset) % count) + count) % count;
    if (!options[index].disabled) return index;
  }
  return -1;
}

export type SelectKeyAction =
  | { type: 'open' }
  | { type: 'close' }
  | { type: 'move'; index: number }
  | { type: 'commit'; index: number }
  | { type: 'none' };

export function resolveSelectKeyDown(
  options: ReadonlyArray<{ disabled?: boolean }>,
  state: { open: boolean; activeIndex: number },
  key: string,
): SelectKeyAction {
  if (!state.open) {
    return key === 'ArrowDown' || key === 'ArrowUp' || key === 'Enter' || key === ' '
      ? { type: 'open' }
      : { type: 'none' };
  }
  switch (key) {
    case 'ArrowDown': {
      const index = findEnabledIndex(options, state.activeIndex + 1, 1);
      return index >= 0 ? { type: 'move', index } : { type: 'none' };
    }
    case 'ArrowUp': {
      const index = findEnabledIndex(options, state.activeIndex - 1, -1);
      return index >= 0 ? { type: 'move', index } : { type: 'none' };
    }
    case 'Home': {
      const index = findEnabledIndex(options, 0, 1);
      return index >= 0 ? { type: 'move', index } : { type: 'none' };
    }
    case 'End': {
      const index = findEnabledIndex(options, options.length - 1, -1);
      return index >= 0 ? { type: 'move', index } : { type: 'none' };
    }
    case 'Enter':
    case ' ':
      return { type: 'commit', index: state.activeIndex };
    case 'Escape':
    case 'Tab':
      return { type: 'close' };
    default:
      return { type: 'none' };
  }
}

interface PopupPosition {
  top: number;
  left: number;
  minWidth: number;
  maxHeight: number;
}

const POPUP_GAP = 4;
const VIEWPORT_MARGIN = 8;
const MAX_POPUP_HEIGHT = 320;

const SELECT_TRIGGER_BASE =
  'rounded-medium flex w-full min-w-28 max-w-full items-center justify-between gap-2 border edge-full select-none transition-colors bg-default border-control-rest hover:bg-control-hover hover:border-control-rest active:bg-control-active data-popup-open:bg-control-transparent-selected data-disabled:bg-control-disabled data-disabled:border-control-disabled data-disabled:text-control-disabled data-disabled:cursor-not-allowed focus-visible:outline-focus-default focus-visible:outline-2 focus-visible:-outline-offset-1';

const SELECT_SIZES: Record<SelectSize, string> = {
  small: 'h-7 pl-2 pr-1.5 text-body-small',
  medium: 'h-8 pl-3 pr-2.5 text-body-medium',
  large: 'h-10 pl-4 pr-3.5 text-body-medium',
};

const SELECT_POPUP =
  'fixed z-context-menu overflow-y-auto overscroll-contain rounded-large surface-floating bg-clip-padding px-1 py-2 shadow-[var(--shadow-floating-border-medium)]';

const SELECT_ITEM =
  'relative grid w-full grid-cols-[0.875rem_1fr] items-center gap-x-2 rounded-medium min-h-7 px-2 py-1 text-left text-body-ui leading-body-ui cursor-default outline-none select-none data-[selected=true]:bg-control-transparent-selected data-highlighted:bg-control-transparent-hover hover:bg-control-transparent-hover data-disabled:text-control-disabled data-disabled:font-normal';

export function Select<T extends string = string>({
  value,
  onChange,
  options,
  placeholder = 'Select...',
  size = 'medium',
  disabled = false,
  className,
  id,
  ariaLabel,
  describedBy,
  ...aria
}: SelectProps<T>) {
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const [position, setPosition] = useState<PopupPosition | null>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const popupRef = useRef<HTMLDivElement>(null);
  const listId = useId();
  const selected = options.find((option) => option.value === value);
  const selectedIndex = options.findIndex((option) => option.value === value);
  const resolvedAriaLabel = aria['aria-label'] ?? ariaLabel;
  const resolvedDescribedBy = aria['aria-describedby'] ?? describedBy;

  const openMenu = () => {
    if (disabled) return;
    const initial = selectedIndex >= 0 && !options[selectedIndex]?.disabled ? selectedIndex : findEnabledIndex(options, 0, 1);
    setActiveIndex(initial);
    setPosition(null);
    setOpen(true);
  };

  const closeMenu = () => {
    setOpen(false);
    setPosition(null);
  };

  const updatePosition = useCallback(() => {
    const trigger = triggerRef.current;
    if (!trigger) return;
    const popup = popupRef.current;
    const rect = trigger.getBoundingClientRect();
    const viewportWidth = window.innerWidth;
    const viewportHeight = window.innerHeight;
    const minWidth = Math.min(rect.width, Math.max(0, viewportWidth - VIEWPORT_MARGIN * 2));
    const left = Math.min(
      Math.max(VIEWPORT_MARGIN, rect.left),
      Math.max(VIEWPORT_MARGIN, viewportWidth - VIEWPORT_MARGIN - minWidth),
    );
    const spaceBelow = viewportHeight - rect.bottom - POPUP_GAP - VIEWPORT_MARGIN;
    const spaceAbove = rect.top - POPUP_GAP - VIEWPORT_MARGIN;
    const desiredHeight = popup ? popup.scrollHeight : MAX_POPUP_HEIGHT;
    const placeBelow =
      spaceBelow >= Math.min(desiredHeight, MAX_POPUP_HEIGHT) || spaceBelow >= spaceAbove;
    const available = Math.max(80, placeBelow ? spaceBelow : spaceAbove);
    const maxHeight = Math.min(MAX_POPUP_HEIGHT, available);
    const height = Math.min(desiredHeight, maxHeight);
    const top = placeBelow ? rect.bottom + POPUP_GAP : Math.max(VIEWPORT_MARGIN, rect.top - POPUP_GAP - height);
    setPosition((previous) =>
      previous &&
      previous.top === top &&
      previous.left === left &&
      previous.minWidth === minWidth &&
      previous.maxHeight === maxHeight
        ? previous
        : { top, left, minWidth, maxHeight },
    );
  }, []);

  useLayoutEffect(() => {
    if (!open) return;
    updatePosition();
  }, [open, updatePosition]);

  useEffect(() => {
    if (!open) return;
    const handlePointerDown = (event: MouseEvent) => {
      const target = event.target as Node;
      if (triggerRef.current?.contains(target) || popupRef.current?.contains(target)) return;
      closeMenu();
    };
    const handleScroll = (event: Event) => {
      if (popupRef.current?.contains(event.target as Node)) return;
      updatePosition();
    };
    document.addEventListener('mousedown', handlePointerDown);
    window.addEventListener('scroll', handleScroll, true);
    window.addEventListener('resize', updatePosition);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      window.removeEventListener('scroll', handleScroll, true);
      window.removeEventListener('resize', updatePosition);
    };
  }, [open, updatePosition]);

  useEffect(() => {
    if (!open || activeIndex < 0) return;
    const option = popupRef.current?.querySelector<HTMLElement>(`[data-option-index="${activeIndex}"]`);
    option?.scrollIntoView({ block: 'nearest' });
  }, [open, activeIndex]);

  const commitOption = (index: number) => {
    const option = options[index];
    if (!option || option.disabled) return;
    onChange?.(option.value);
    closeMenu();
    triggerRef.current?.focus();
  };

  const handleTriggerKeyDown = (event: ReactKeyboardEvent<HTMLButtonElement>) => {
    if (disabled) return;
    const action = resolveSelectKeyDown(options, { open, activeIndex }, event.key);
    if (action.type === 'none') return;
    if (event.key === 'Tab') {
      closeMenu();
      return;
    }
    event.preventDefault();
    if (action.type === 'open') {
      openMenu();
    } else if (action.type === 'close') {
      event.stopPropagation();
      closeMenu();
    } else if (action.type === 'move') {
      setActiveIndex(action.index);
    } else if (action.type === 'commit') {
      commitOption(action.index);
    }
  };

  const popupStyle: CSSProperties | undefined = position
    ? {
        top: position.top,
        left: position.left,
        minWidth: position.minWidth,
        maxWidth: `calc(100vw - ${VIEWPORT_MARGIN * 2}px)`,
        maxHeight: position.maxHeight,
      }
    : { top: 0, left: 0, visibility: 'hidden' };

  return (
    <div className={cn('relative inline-block align-middle', className)}>
      <button
        ref={triggerRef}
        id={id}
        type="button"
        role="combobox"
        aria-label={resolvedAriaLabel}
        aria-labelledby={aria['aria-labelledby']}
        aria-describedby={resolvedDescribedBy}
        aria-expanded={open}
        aria-haspopup="listbox"
        aria-controls={open ? listId : undefined}
        aria-activedescendant={open && activeIndex >= 0 ? `${listId}-option-${activeIndex}` : undefined}
        data-size={size}
        data-popup-open={open ? '' : undefined}
        data-disabled={disabled ? '' : undefined}
        disabled={disabled}
        className={cn(SELECT_TRIGGER_BASE, SELECT_SIZES[size])}
        onClick={() => (open ? closeMenu() : openMenu())}
        onKeyDown={handleTriggerKeyDown}
      >
        <span className="min-w-0 flex-1 truncate text-left">
          {selected ? selected.label : <span className="text-control-placeholder">{placeholder}</span>}
        </span>
        <span
          className={cn(
            'flex items-center text-muted transition-[rotate] duration-150 ease-out data-popup-open:rotate-180',
          )}
          data-popup-open={open ? '' : undefined}
          aria-hidden="true"
        >
          <svg viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.5">
            <path d="M4 6l4 4 4-4" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </span>
      </button>
      {open && typeof document !== 'undefined'
        ? createPortal(
            <div
              ref={popupRef}
              id={listId}
              role="listbox"
              aria-label={resolvedAriaLabel}
              aria-labelledby={aria['aria-labelledby']}
              data-popup-open=""
              className={SELECT_POPUP}
              style={popupStyle}
            >
              {options.map((option, index) => {
                const isSelected = option.value === value;
                const isActive = index === activeIndex;
                return (
                  <div
                    key={option.value}
                    id={`${listId}-option-${index}`}
                    role="option"
                    aria-selected={isSelected}
                    aria-disabled={option.disabled ? true : undefined}
                    data-option-index={index}
                    data-selected={isSelected ? 'true' : undefined}
                    data-highlighted={isActive && !option.disabled ? '' : undefined}
                    data-disabled={option.disabled ? '' : undefined}
                    className={SELECT_ITEM}
                    onMouseMove={() => {
                      if (!option.disabled && activeIndex !== index) setActiveIndex(index);
                    }}
                    onMouseDown={(event) => event.preventDefault()}
                    onClick={() => commitOption(index)}
                  >
                    <span className="col-start-1 flex size-3.5 items-center justify-center self-start mt-[3px] text-muted">
                      {isSelected ? (
                        <svg
                          viewBox="0 0 16 16"
                          width="14"
                          height="14"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="1.5"
                          aria-hidden="true"
                        >
                          <path d="M3.5 8.5l3 3 6-6.5" strokeLinecap="round" strokeLinejoin="round" />
                        </svg>
                      ) : option.leadingVisual ? (
                        option.leadingVisual
                      ) : null}
                    </span>
                    <span className="col-start-2 min-w-0">
                      <span className="block truncate">{option.label}</span>
                      {option.description ? (
                        <span className="block text-body-ui leading-body-ui font-normal text-muted">
                          {option.description}
                        </span>
                      ) : null}
                    </span>
                  </div>
                );
              })}
            </div>,
            document.body,
          )
        : null}
    </div>
  );
}
