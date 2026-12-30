import type { UpdateChannel, UpdateStatus } from '@shared/domain/updates';
import { updateStatusText } from '@shared/domain/updates';

export interface UpdatePreferences {
  autoUpdate?: boolean;
  channel?: UpdateChannel;
}

export interface DesktopUpdateBridge {
  isDesktop?: boolean;
  getAppVersion?: () => Promise<string>;
  checkForUpdates?: (options?: UpdatePreferences) => Promise<UpdateStatus>;
  setUpdatePreferences?: (preferences: UpdatePreferences) => Promise<UpdatePreferences>;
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

export const UPDATE_CHANNEL_OPTIONS: ReadonlyArray<{ value: 'stable' | 'prerelease'; label: string }> = [
  { value: 'stable', label: 'Stable' },
  { value: 'prerelease', label: 'Beta' },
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
