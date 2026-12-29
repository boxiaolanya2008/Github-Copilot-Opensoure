import { useEffect, useRef } from 'react';
import { SCREEN_READER_NOTICE_ASSERTIVE_ID, SCREEN_READER_NOTICE_POLITE_ID } from '@shared/domain/notifications';

export interface AnnounceOptions {
  assertive?: boolean;
  element?: HTMLElement | null;
}

export type AnnounceHandler = (text: string, options?: AnnounceOptions) => boolean;

let customAnnounceHandler: AnnounceHandler | null = null;

export function setAnnounceHandler(handler: AnnounceHandler | null): void {
  customAnnounceHandler = handler;
}

export function resolveNoticeRegion(options?: AnnounceOptions): HTMLElement | null {
  if (options?.element) return options.element;
  if (typeof document === 'undefined') return null;
  const id = options?.assertive ? SCREEN_READER_NOTICE_ASSERTIVE_ID : SCREEN_READER_NOTICE_POLITE_ID;
  return document.getElementById(id);
}

export function readAnnounceableText(element: HTMLElement): string {
  return (element.getAttribute('aria-label') || element.innerText || '').trim();
}

export function writeAnnouncement(text: string, options?: AnnounceOptions): void {
  if (typeof document === 'undefined') return;
  if (customAnnounceHandler?.(text, options)) return;
  const region = resolveNoticeRegion(options);
  if (!region) return;
  region.textContent = region.textContent === text ? `${text}\u00A0` : text;
}

export function announceElement(element: HTMLElement, options?: AnnounceOptions): void {
  writeAnnouncement(readAnnounceableText(element), options);
}

export function clearAnnouncement(text: string, options?: AnnounceOptions): boolean {
  if (typeof document === 'undefined') return false;
  const region = resolveNoticeRegion(options);
  if (!region) return false;
  const current = region.textContent ?? '';
  if (current !== text && current !== `${text}\u00A0`) return false;
  region.textContent = '';
  return true;
}

export interface UseAnnounceOptions {
  assertive?: boolean;
  element?: HTMLElement | null;
  enabled?: boolean;
  onceKey?: string;
}

export function useAnnounce(message: string | undefined | null, options?: UseAnnounceOptions): void {
  const lastKeyRef = useRef<string | undefined>(undefined);
  const assertive = options?.assertive ?? false;
  const element = options?.element;
  const enabled = options?.enabled ?? true;
  const onceKey = options?.onceKey;

  useEffect(() => {
    if (!message) {
      lastKeyRef.current = undefined;
      return;
    }
    if (!enabled) return;
    if (onceKey !== undefined && lastKeyRef.current === onceKey) return;
    writeAnnouncement(message, { assertive, element });
    lastKeyRef.current = onceKey;
  }, [message, assertive, element, enabled, onceKey]);
}
