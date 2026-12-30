import { useCallback, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { Dialog } from '@/components/ui/Dialog';
import { prepareSettingsTab } from './api';
import { WORKSPACE_PICKER_STRINGS as STRINGS } from './strings';
import type { PickerWorkspace } from './types';
import { WorkspacePickerPanel } from './WorkspacePicker';

export interface WorkspacePickerDialogProps {
  open: boolean;
  onClose: () => void;
  onSelect: (workspace: PickerWorkspace, path: string) => void;
  onNewSession?: (workspaceId: string) => void;
  value?: string | null;
}

const FOCUSABLE_SELECTOR =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

function activeModalElement(): HTMLElement | null {
  return document.querySelector<HTMLElement>('[role="dialog"][aria-modal="true"]');
}

export function WorkspacePickerDialog({ open, onClose, onSelect, onNewSession, value = null }: WorkspacePickerDialogProps) {
  const navigate = useNavigate();
  const returnFocusRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (!open) return;
    returnFocusRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    return () => {
      const target = returnFocusRef.current;
      returnFocusRef.current = null;
      if (target && target.isConnected) target.focus({ preventScroll: true });
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Tab') return;
      const dialog = activeModalElement();
      if (!dialog) return;
      const focusable = Array.from(dialog.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)).filter(
        (element) => !element.hasAttribute('disabled') && element.tabIndex !== -1,
      );
      if (focusable.length === 0) {
        event.preventDefault();
        dialog.focus({ preventScroll: true });
        return;
      }
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      const active = document.activeElement;
      if (event.shiftKey && (active === first || active === dialog || !dialog.contains(active))) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && (active === last || !dialog.contains(active))) {
        event.preventDefault();
        first.focus();
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [open]);

  const handleSelect = useCallback(
    (workspace: PickerWorkspace | null) => {
      if (!workspace) return;
      onSelect(workspace, workspace.path);
      onClose();
    },
    [onSelect, onClose],
  );

  const handleNewSession = useCallback(
    (workspaceId: string) => {
      onNewSession?.(workspaceId);
      onClose();
    },
    [onNewSession, onClose],
  );

  const handleConnectGithub = useCallback(() => {
    prepareSettingsTab('account');
    onClose();
    navigate('/settings');
  }, [navigate, onClose]);

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) onClose();
      }}
      title={STRINGS.whereToWork}
      width="large"
      height="auto"
      padding="none"
    >
      {open ? (
        <WorkspacePickerPanel
          value={value}
          onSelect={handleSelect}
          onConnectGithub={handleConnectGithub}
          onNewSession={onNewSession ? handleNewSession : undefined}
          showHeading={false}
          maxHeightClassName="max-h-[min(560px,70vh)]"
        />
      ) : null}
    </Dialog>
  );
}
