import {
  forwardRef,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type ReactNode,
} from 'react';
import { createPortal } from 'react-dom';
import { formatCommandKeybinding } from './keybindingsStore';

export interface PaletteItem {
  id: string;
  label?: string;
  value?: string;
  description?: string;
  hint?: ReactNode;
  icon?: ReactNode;
  commandId?: string;
  disabled?: boolean;
  disabledDescription?: string;
  unavailableReason?: () => string | null;
  keepOpenOnSelect?: boolean;
  selected?: boolean;
  page?: PalettePage;
  onSelect?: () => void;
  onSelectAfterClose?: () => void;
  renderLabel?: () => ReactNode;
}

export interface PaletteGroup {
  id?: string;
  value: string;
  items: PaletteItem[];
  loading?: boolean;
  emptyMessage?: string;
  limit?: number;
  rankLast?: boolean;
}

export interface PalettePage {
  id: string;
  placeholder?: string;
  dynamic?: boolean;
  items?: PaletteGroup[];
  footer?: ReactNode;
  onSubmit?: (value: string) => boolean | void;
  keepOpenOnSubmit?: boolean;
  hasCustomBody?: boolean;
  renderBody?: (value: string) => ReactNode;
  onExit?: () => void;
}

export interface CommandPaletteProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  groups?: PaletteGroup[];
  initialPage?: PalettePage;
  placeholder?: string;
  dialogLabel?: string;
  onCommand?: (commandId: string) => void;
  autoFocus?: boolean;
}

const PALETTE_ITEM_CLASS = [
  'group relative flex cursor-default items-center rounded-medium py-1.5',
  'text-body-ui text-default font-normal outline-none',
  'data-highlighted:bg-control-transparent-active',
  'gap-3 pr-3 pl-3',
].join(' ');

const PALETTE_SURFACE_CLASS =
  'surface-floating bg-muted fixed pixel-center z-dialog w-full rounded-large flex flex-col overflow-hidden origin-center shadow-[var(--shadow-floating-border-small)] [transition:max-width_300ms_ease-out,height_300ms_ease-out,top_300ms_ease-out,background-color_300ms_ease-out] data-starting-style:transition-none data-ending-style:transition-none data-ending-style:opacity-0 outline-none motion-reduce:transition-none';

const PALETTE_BACKDROP_CLASS =
  'fixed inset-0 z-dialog bg-[var(--background-color-overlay-backdrop)] transition-none';

function itemMatchesQuery(item: PaletteItem, query: string): boolean {
  const haystack = [item.label ?? '', item.value ?? '', item.description ?? ''].join(' ').toLowerCase();
  return query
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean)
    .every((term) => haystack.includes(term));
}

function itemSelectable(item: PaletteItem): boolean {
  return !item.disabled && item.unavailableReason?.() == null;
}

interface PaletteRowProps {
  item: PaletteItem;
  highlighted: boolean;
  onHover: () => void;
  onActivate: () => void;
}

const PaletteRow = forwardRef<HTMLDivElement, PaletteRowProps>(function PaletteRow(
  { item, highlighted, onHover, onActivate },
  ref,
) {
  const keybindingHint = item.commandId ? formatCommandKeybinding(item.commandId) : '';
  const hint = item.hint ?? (keybindingHint ? <kbd className="inline-block align-middle select-none font-sans text-[11px] leading-2.5 border border-muted bg-muted text-default rounded-small shadow-[inset_0_-1px_0_var(--border-color-muted)] py-1 px-1">{keybindingHint}</kbd> : null);
  const description = item.disabled ? item.disabledDescription ?? null : item.description ?? null;
  const showTrailing = !highlighted && Boolean(description || hint);
  const rowClass = [PALETTE_ITEM_CLASS, highlighted ? 'bg-control-transparent-active' : '', item.disabled ? 'opacity-50' : '']
    .filter(Boolean)
    .join(' ');

  return (
    <div
      ref={ref}
      role="option"
      aria-selected={highlighted}
      aria-disabled={item.disabled ? true : undefined}
      data-command={item.commandId}
      data-highlighted={highlighted ? '' : undefined}
      className={rowClass}
      onMouseMove={onHover}
      onClick={onActivate}
    >
      {item.icon ? (
        <span className="flex shrink-0 items-center justify-center" aria-hidden="true">
          {item.icon}
        </span>
      ) : null}
      <div className="min-w-0 flex-1 truncate">{item.renderLabel ? item.renderLabel() : item.label}</div>
      {showTrailing ? (
        <div
          data-command-palette-trailing-content=""
          className="flex min-w-0 shrink-0 items-center gap-3 pl-2 max-w-[50%]"
        >
          <div className="flex min-w-0 items-center gap-3">
            {description ? <div className="min-w-0 text-caption text-muted truncate">{description}</div> : null}
            {hint ? <span className="shrink-0">{hint}</span> : null}
          </div>
        </div>
      ) : null}
    </div>
  );
});

function Portal({ children }: { children: ReactNode }) {
  if (typeof document === 'undefined') return null;
  let container = document.getElementById('portal-root');
  if (!container) {
    container = document.createElement('div');
    container.id = 'portal-root';
    document.body.appendChild(container);
  }
  return createPortal(children, container);
}

export const CommandPalette = forwardRef<HTMLDivElement, CommandPaletteProps>(function CommandPalette(
  {
    open,
    onOpenChange,
    groups = [],
    initialPage,
    placeholder = 'Search or jump to...',
    dialogLabel = 'Command palette',
    onCommand,
    autoFocus = true,
  },
  forwardedRef,
) {
  const [pages, setPages] = useState<PalettePage[]>([]);
  const [query, setQuery] = useState('');
  const [highlightedIndex, setHighlightedIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const surfaceRef = useRef<HTMLDivElement | null>(null);
  const wasOpenRef = useRef(false);

  const setSurfaceRef = useCallback(
    (node: HTMLDivElement | null) => {
      surfaceRef.current = node;
      if (typeof forwardedRef === 'function') forwardedRef(node);
      else if (forwardedRef) forwardedRef.current = node;
    },
    [forwardedRef],
  );

  useEffect(() => {
    if (open && !wasOpenRef.current) {
      setPages(initialPage ? [initialPage] : []);
      setQuery(initialPage?.dynamic ? '' : '');
      setHighlightedIndex(0);
    } else if (!open && wasOpenRef.current) {
      setQuery('');
      setPages((current) => {
        for (let index = current.length - 1; index >= 0; index -= 1) current[index]?.onExit?.();
        return [];
      });
    }
    wasOpenRef.current = open;
  }, [open, initialPage]);

  useEffect(() => {
    if (!open) return;
    if (autoFocus) inputRef.current?.focus();
  }, [open, autoFocus]);

  const currentPage = pages[pages.length - 1];
  const effectiveGroups = currentPage?.hasCustomBody ? [] : currentPage?.items ?? groups;
  const activePlaceholder = currentPage?.placeholder ?? placeholder;

  const filteredGroups = useMemo(() => {
    const trimmed = query.trim();
    if (!trimmed) {
      return effectiveGroups.map((group) => ({
        ...group,
        items: group.limit === undefined ? group.items : group.items.slice(0, group.limit),
      }));
    }
    return effectiveGroups
      .map((group) => {
        const matched = group.items.filter((item) => itemMatchesQuery(item, trimmed));
        const limit = group.limit ?? group.items.length;
        return { ...group, items: matched.slice(0, limit) };
      })
      .filter((group) => group.items.length > 0 || group.loading || group.emptyMessage);
  }, [effectiveGroups, query]);

  const flatItems = useMemo(() => filteredGroups.flatMap((group) => group.items), [filteredGroups]);
  const selectableIndices = useMemo(
    () => flatItems.map((item, index) => (itemSelectable(item) ? index : -1)).filter((index) => index >= 0),
    [flatItems],
  );

  useEffect(() => {
    setHighlightedIndex(0);
  }, [query, pages.length]);

  const highlightedFlatIndex = selectableIndices[Math.min(highlightedIndex, Math.max(selectableIndices.length - 1, 0))] ?? -1;

  const popPage = useCallback(() => {
    setPages((current) => {
      const next = current.slice(0, -1);
      const removed = current[current.length - 1];
      removed?.onExit?.();
      return next;
    });
    setQuery('');
  }, []);

  useEffect(() => {
    if (!open) return;
    const onDocumentKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || event.defaultPrevented) return;
      event.preventDefault();
      if (pages.length > 0) popPage();
      else onOpenChange(false);
    };
    document.addEventListener('keydown', onDocumentKeyDown);
    return () => document.removeEventListener('keydown', onDocumentKeyDown);
  }, [open, pages.length, popPage, onOpenChange]);

  const close = useCallback(
    (restoreFocus = true) => {
      onOpenChange(false);
      if (!restoreFocus) return;
      const active = document.activeElement;
      if (active instanceof HTMLElement && surfaceRef.current?.contains(active)) active.blur();
    },
    [onOpenChange],
  );

  const activateItem = useCallback(
    (item: PaletteItem) => {
      const reason = item.unavailableReason?.();
      if (reason !== null && reason !== undefined) return;
      if (item.disabled) return;
      if (item.page) {
        setPages((current) => [...current, item.page as PalettePage]);
        setQuery('');
        return;
      }
      if (item.onSelect) item.onSelect();
      else if (item.commandId && onCommand) onCommand(item.commandId);
      if (item.keepOpenOnSelect) return;
      item.onSelectAfterClose?.();
      close();
    },
    [close, onCommand],
  );

  const onInputKeyDown = (event: ReactKeyboardEvent<HTMLInputElement>) => {
    if (event.nativeEvent.isComposing) return;
    const key = event.key;
    if (key === 'ArrowDown' || key === 'ArrowUp') {
      if (selectableIndices.length === 0) return;
      event.preventDefault();
      const delta = key === 'ArrowDown' ? 1 : -1;
      setHighlightedIndex((current) => (current + delta + selectableIndices.length) % selectableIndices.length);
      return;
    }
    if (key === 'Enter') {
      event.preventDefault();
      if (currentPage?.onSubmit && query.trim()) {
        const handled = currentPage.onSubmit(query.trim());
        if (handled === false) return;
        setQuery('');
        if (!currentPage.keepOpenOnSubmit) {
          currentPage.onExit?.();
          setPages([]);
          close();
        }
        return;
      }
      const item = flatItems[highlightedFlatIndex];
      if (item) activateItem(item);
      return;
    }
    if (key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      if (pages.length > 0) popPage();
      else close();
      return;
    }
    if (key === 'Backspace' && query.length === 0 && pages.length > 0) {
      event.preventDefault();
      popPage();
    }
  };

  if (!open || typeof document === 'undefined') return null;

  const showEmpty = filteredGroups.every((group) => group.items.length === 0) && !filteredGroups.some((group) => group.loading);

  return (
    <Portal>
      <div
        data-window-backdrop=""
        className={PALETTE_BACKDROP_CLASS}
        style={{ background: 'var(--background-color-overlay-backdrop)' }}
        onClick={() => close()}
      />
      <div
        ref={setSurfaceRef}
        data-dialog-layer="floating"
        data-dialog-surface=""
        role="dialog"
        aria-modal="true"
        aria-label={dialogLabel}
        className={PALETTE_SURFACE_CLASS}
        style={{
          maxWidth: 'min(640px, calc(100vw - 4rem))',
          height: 'min(400px, calc(100vh - 8rem))',
        }}
      >
        <div aria-live="polite" className="sr-only" data-testid="command-palette-announce" />
        <div className="relative flex">
          {pages.length > 0 ? (
            <span className="flex shrink-0 items-center pl-1.5">
              <button
                type="button"
                aria-label="Back"
                className="inline-flex size-6 shrink-0 items-center justify-center rounded-medium text-muted hover:bg-button-invisible-hover hover:text-default focus-visible:outline-focus-default focus-visible:outline-2"
                onClick={popPage}
              >
                <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
                  <path d="M10 3.5 5.5 8 10 12.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </button>
            </span>
          ) : null}
          <input
            ref={inputRef}
            data-pending-input-focus-target={initialPage ? undefined : ''}
            spellCheck={false}
            autoComplete="off"
            className={`flex-1 min-w-0 py-3 text-body-ui text-default outline-0 ${
              pages.length > 0 ? 'pl-2' : 'pl-4'
            } pr-4`}
            aria-label={activePlaceholder}
            placeholder={activePlaceholder}
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            onKeyDown={onInputKeyDown}
          />
        </div>
        <div
          ref={listRef}
          className="flex min-h-0 flex-1 flex-col overflow-y-auto overflow-x-hidden border-t border-muted scroll-pt-9 scroll-pb-2 outline-0 px-2 pb-2 pt-3 transition-opacity duration-150 ease-out motion-reduce:transition-none opacity-100"
        >
          {currentPage?.hasCustomBody && currentPage.renderBody ? (
            currentPage.renderBody(query)
          ) : currentPage?.onSubmit ? (
            <div className="flex flex-1 items-center justify-center px-4 text-center">
              <div className="text-body-ui text-disabled">Press Enter to save, Escape to cancel</div>
            </div>
          ) : (
            <>
              {showEmpty ? (
                <div className="flex flex-1 items-center justify-center empty:hidden">
                  <div className="px-4 text-center text-body-ui text-disabled">No results found</div>
                </div>
              ) : null}
              <div className="max-h-[min(23rem,var(--available-height))] overscroll-contain outline-0">
                {filteredGroups.map((group) => (
                  <div key={group.id ?? group.value} className="group relative block pb-2 last:pb-0">
                    {group.value ? (
                      <div className="px-3 py-1.5 text-caption font-semibold text-muted">{group.value}</div>
                    ) : null}
                    {group.items.map((item) => {
                      const flatIndex = flatItems.indexOf(item);
                      return (
                        <PaletteRow
                          key={item.id}
                          item={item}
                          highlighted={flatIndex === highlightedFlatIndex}
                          onHover={() => {
                            const selectablePos = selectableIndices.indexOf(flatIndex);
                            if (selectablePos >= 0) setHighlightedIndex(selectablePos);
                          }}
                          onActivate={() => activateItem(item)}
                        />
                      );
                    })}
                    {group.items.length === 0 && group.emptyMessage ? (
                      <div className="px-3 py-1.5 text-body-ui text-muted">{group.emptyMessage}</div>
                    ) : null}
                  </div>
                ))}
              </div>
            </>
          )}
        </div>
        {currentPage?.footer ? (
          <div className="shrink-0 border-t border-muted px-3 py-2">{currentPage.footer}</div>
        ) : null}
      </div>
    </Portal>
  );
});

export default CommandPalette;
