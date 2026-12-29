export const VOICE_DOCK_ATTRIBUTE = 'data-voice-dock';

export const VOICE_DOCK_ROLES = {
  pane: 'pane',
  floor: 'floor',
  footer: 'footer',
  side: 'side',
} as const;

export const VOICE_DOCK_SELECTORS = {
  pane: `[${VOICE_DOCK_ATTRIBUTE}="pane"]`,
  floor: `[${VOICE_DOCK_ATTRIBUTE}="floor"]`,
  footer: `[${VOICE_DOCK_ATTRIBUTE}="footer"]`,
  side: `[${VOICE_DOCK_ATTRIBUTE}="side"]`,
} as const;

export const VOICE_DOCK_FLOOR_GAP = 8;
export const VOICE_DOCK_FOOTER_INSET = 18;
export const VOICE_DOCK_PILL_INSET = 16;
export const VOICE_DOCK_MAX_PILL_WIDTH = 460;

export interface VoiceDockBox {
  left: number;
  top: number;
  width: number;
  height: number;
}

export interface VoiceDockGeometry {
  pane: VoiceDockBox;
  floors: VoiceDockBox[];
  footerHeight?: number;
}

export interface VoiceDockViewport {
  width: number;
  height: number;
}

export interface VoiceDockPlacement {
  x: number;
  bottom: number;
  maxWidth: number;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export function measureVoiceDockBox(rect: DOMRect | { left: number; top: number; width: number; height: number }): VoiceDockBox {
  return { left: rect.left, top: rect.top, width: rect.width, height: rect.height };
}

export function layoutVoiceDock({ pane, floors, footerHeight }: VoiceDockGeometry, viewport: VoiceDockViewport): VoiceDockPlacement {
  const centerY = pane.top + pane.height / 2;
  const floorTop = floors.reduce<number | null>((best, floor) => {
    if (floor.top < centerY) return best;
    return best === null || floor.top < best ? floor.top : best;
  }, null);
  const paneBottom = pane.top + pane.height;
  const bottom =
    floorTop === null
      ? footerHeight === undefined
        ? paneBottom - VOICE_DOCK_FOOTER_INSET
        : paneBottom - footerHeight - VOICE_DOCK_FLOOR_GAP
      : floorTop - VOICE_DOCK_FLOOR_GAP;
  return {
    x: clamp(pane.left + pane.width / 2, 0, viewport.width),
    bottom: clamp(bottom, 0, viewport.height),
    maxWidth: Math.max(0, Math.min(VOICE_DOCK_MAX_PILL_WIDTH, pane.width - VOICE_DOCK_PILL_INSET * 2)),
  };
}

export function findVoiceDockPane(element: Element | null | undefined): Element | null {
  return element?.closest(VOICE_DOCK_SELECTORS.pane) ?? null;
}

export function resolveVoiceDockPane(element: Element | null | undefined): Element | null {
  if (!element || element.closest(VOICE_DOCK_SELECTORS.side)) return null;
  return findVoiceDockPane(element);
}

export function isElementMeasurable(element: Element): element is HTMLElement {
  if (!element.isConnected || element.closest('[inert]')) return false;
  const rect = element.getBoundingClientRect();
  if (rect.width === 0 || rect.height === 0) return false;
  return getComputedStyle(element).visibility !== 'hidden';
}
