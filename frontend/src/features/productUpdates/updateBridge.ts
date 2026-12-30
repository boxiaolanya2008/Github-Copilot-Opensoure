import type { UpdateChannel, UpdateStatus } from '@shared/domain/updates';
import { updateStatusText } from '@shared/domain/updates';

export interface DesktopUpdateBridge {
  isDesktop?: boolean;
  getAppVersion?: () => Promise<string>;
  checkForUpdates?: () => Promise<UpdateStatus>;
  downloadUpdate?: () => Promise<UpdateStatus>;
  installUpdate?: () => Promise<UpdateStatus>;
  getUpdateStatus?: () => Promise<UpdateStatus>;
  onUpdateStatus?: (callback: (status: UpdateStatus) => void) => (() => void) | void;
  offUpdateStatus?: (callback?: (status: UpdateStatus) => void) => void;
}

interface UpdateBridgeWindow extends Window {
  copilotDesktop?: DesktopUpdateBridge;
}

export function getUpdateBridge(): DesktopUpdateBridge | null {
  if (typeof window === 'undefined') return null;
  const bridge = (window as UpdateBridgeWindow).copilotDesktop;
  if (!bridge || typeof bridge.checkForUpdates !== 'function') return null;
  return bridge;
}

export function isDesktopUpdateSupported(): boolean {
  return getUpdateBridge() !== null;
}

export const UPDATE_CHANNEL_OPTIONS: ReadonlyArray<{ value: UpdateChannel; label: string }> = [
  { value: 'stable', label: 'Stable' },
  { value: 'beta', label: 'Beta' },
];

export function describeUpdateStatus(status: UpdateStatus | null): string {
  if (!status) return 'Check for updates';
  return updateStatusText(status);
}

export function updateProgressLabel(status: UpdateStatus): string | null {
  if (status.state !== 'downloading') return null;
  return typeof status.progress === 'number' ? `${status.progress}%` : null;
}

export function isTerminalUpdateError(status: UpdateStatus | null): boolean {
  return status?.state === 'error';
}
