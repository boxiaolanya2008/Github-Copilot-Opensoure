import { useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import {
  WORKSPACE_ADD_TAB_OPTIONS,
  workspaceTabKindGlyph,
  type WorkspaceTab,
  type WorkspaceTabKind,
} from '@shared/domain/workspaces';
import { WorkspaceHoverPreviewCard } from './WorkspaceHoverPreviewCard';

export interface WorkspaceTabBarProps {
  tabs: WorkspaceTab[];
  activeTabId: string | null;
  onSelect: (tabId: string) => void;
  onClose?: (tabId: string) => void;
  onAdd?: (kind: WorkspaceTabKind) => void;
  addLabel?: string;
  ariaLabel?: string;
  trailing?: ReactNode;
}

interface PreviewAnchor {
  tabId: string;
  left: number;
  top: number;
}

const SINGLETON_KINDS: WorkspaceTabKind[] = ['chat', 'changes', 'files', 'insights'];
const PREVIEW_CARD_WIDTH = 260;

export function WorkspaceTabBar({
  tabs,
  activeTabId,
  onSelect,
  onClose,
  onAdd,
  addLabel = 'Add tab',
  ariaLabel = 'Workspace tabs',
  trailing,
}: WorkspaceTabBarProps) {
  const [preview, setPreview] = useState<PreviewAnchor | null>(null);
  const [addOpen, setAddOpen] = useState(false);
  const previewTimer = useRef<number | null>(null);
  const addMenuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    return () => {
      if (previewTimer.current !== null) window.clearTimeout(previewTimer.current);
    };
  }, []);

  useEffect(() => {
    if (!addOpen) return;
    const handlePointerDown = (event: PointerEvent) => {
      if (addMenuRef.current && !addMenuRef.current.contains(event.target as Node)) {
        setAddOpen(false);
      }
    };
    document.addEventListener('pointerdown', handlePointerDown);
    return () => document.removeEventListener('pointerdown', handlePointerDown);
  }, [addOpen]);

  const schedulePreview = (tabId: string, anchor: HTMLElement) => {
    if (previewTimer.current !== null) window.clearTimeout(previewTimer.current);
    const rect = anchor.getBoundingClientRect();
    const left = Math.max(8, Math.min(rect.left, window.innerWidth - PREVIEW_CARD_WIDTH - 16));
    previewTimer.current = window.setTimeout(() => {
      setPreview({ tabId, left, top: rect.bottom + 6 });
    }, 350);
  };

  const cancelPreview = () => {
    if (previewTimer.current !== null) {
      window.clearTimeout(previewTimer.current);
      previewTimer.current = null;
    }
    setPreview(null);
  };

  const handleTablistKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (tabs.length === 0) return;
    if (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft') return;
    const currentIndex = tabs.findIndex((tab) => tab.id === activeTabId);
    const baseIndex = currentIndex === -1 ? 0 : currentIndex;
    const delta = event.key === 'ArrowRight' ? 1 : -1;
    const nextTab = tabs[(baseIndex + delta + tabs.length) % tabs.length];
    event.preventDefault();
    onSelect(nextTab.id);
    window.requestAnimationFrame(() => {
      document.getElementById(`ws-tab-${nextTab.id}`)?.focus();
    });
  };

  const addOptions = WORKSPACE_ADD_TAB_OPTIONS.filter((option) => {
    if (!SINGLETON_KINDS.includes(option.kind)) return true;
    return !tabs.some((tab) => tab.kind === option.kind);
  });

  const handleAdd = (kind: WorkspaceTabKind) => {
    setAddOpen(false);
    onAdd?.(kind);
  };

  const previewTab = preview ? tabs.find((tab) => tab.id === preview.tabId) ?? null : null;

  return (
    <div className="ws-tabbar">
      <div className="ws-tablist" role="tablist" aria-label={ariaLabel} onKeyDown={handleTablistKeyDown}>
        {tabs.map((tab) => {
          const isActive = tab.id === activeTabId;
          const isPreviewing = preview?.tabId === tab.id;
          return (
            <div
              key={tab.id}
              className={`ws-tab-item${isActive ? ' is-active' : ''}${isPreviewing ? ' is-previewing' : ''}`}
              role="presentation"
              onMouseEnter={(event) => schedulePreview(tab.id, event.currentTarget)}
              onMouseLeave={cancelPreview}
            >
              <button
                id={`ws-tab-${tab.id}`}
                type="button"
                role="tab"
                aria-selected={isActive}
                aria-controls={`ws-panel-${tab.id}`}
                tabIndex={isActive ? 0 : -1}
                className={`ws-tab${isActive ? ' is-active' : ''}${tab.pinned ? ' is-pinned' : ''}`}
                onClick={() => onSelect(tab.id)}
                onFocus={(event) => schedulePreview(tab.id, event.currentTarget.parentElement ?? event.currentTarget)}
                onBlur={cancelPreview}
              >
                <span className="ws-tab-glyph" aria-hidden="true">
                  {workspaceTabKindGlyph(tab.kind)}
                </span>
                <span className="ws-tab-label">{tab.label}</span>
              </button>
              {tab.closable && onClose ? (
                <button
                  type="button"
                  className="ws-tab-close"
                  aria-label={`Close ${tab.label}`}
                  title="Close tab"
                  onClick={(event) => {
                    event.stopPropagation();
                    if (isPreviewing) cancelPreview();
                    onClose(tab.id);
                  }}
                >
                  ×
                </button>
              ) : null}
            </div>
          );
        })}
      </div>
      <div className="ws-tabbar-actions">
        {onAdd && addOptions.length > 0 ? (
          <div className="ws-add-menu" ref={addMenuRef}>
            <button
              type="button"
              className="ui-btn ui-btn--sm ui-btn--ghost ws-add-tab-btn"
              aria-haspopup="menu"
              aria-expanded={addOpen}
              onClick={() => setAddOpen((open) => !open)}
            >
              <span aria-hidden="true">+</span>
              <span>{addLabel}</span>
            </button>
            {addOpen ? (
              <div className="ws-add-menu-popover" role="menu" aria-label={addLabel}>
                {addOptions.map((option) => (
                  <button
                    key={option.kind}
                    type="button"
                    role="menuitem"
                    className="ws-add-menu-item"
                    onClick={() => handleAdd(option.kind)}
                  >
                    <span className="ws-tab-glyph" aria-hidden="true">
                      {workspaceTabKindGlyph(option.kind)}
                    </span>
                    <span className="ws-add-menu-text">
                      <span className="ws-add-menu-label">{option.label}</span>
                      <span className="ws-add-menu-desc">{option.description}</span>
                    </span>
                  </button>
                ))}
              </div>
            ) : null}
          </div>
        ) : null}
        {trailing}
      </div>

      {preview && previewTab
        ? createPortal(
            <div className="ws-tab-preview-anchor" style={{ left: preview.left, top: preview.top }}>
              <WorkspaceHoverPreviewCard tab={previewTab} />
            </div>,
            document.body,
          )
        : null}
    </div>
  );
}
