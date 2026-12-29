export const FOCUS_NAV_ATTRIBUTE = 'data-f6-nav';
export const FOCUS_NAV_ORDER_ATTRIBUTE = 'data-f6-nav-order';
export const FOCUS_TARGET_ATTRIBUTE = 'data-f6-focus-target';
export const FOCUSED_ATTRIBUTE = 'data-f6-nav-focused';
export const FOCUS_RING_ATTRIBUTE = 'data-f6-nav-ring';
export const UTILITY_REGION_LABEL = 'Utility';
export const FOCUS_NAV_SELECTOR = `[${FOCUS_NAV_ATTRIBUTE}]`;
export const FOCUS_TRAP_SELECTOR =
  '[data-f6-focus-trap][data-open], [role="dialog"][aria-modal="true"], [role="alertdialog"][aria-modal="true"]';

let focusedElement: HTMLElement | null = null;
let ringElement: HTMLDivElement | null = null;
let ringCleanup: (() => void) | null = null;
let ringFrame = 0;

export function isFocusTrapOpen(active: Element | null = document.activeElement): boolean {
  return !active?.closest(FOCUS_TRAP_SELECTOR) && document.querySelector(FOCUS_TRAP_SELECTOR) !== null;
}

export function isMenuOpenFor(active: Element | null = document.activeElement): boolean {
  const menu = (active?.ownerDocument ?? document).activeElement?.closest('[role="menu"]');
  return menu != null && !(active && menu.contains(active));
}

export interface FocusNavOptions {
  nativelyFocusable?: boolean;
  focusTarget?: string;
  order?: 'before-parent';
}

export function focusNavAttributes(options?: FocusNavOptions): Record<string, string | number> {
  const attributes: Record<string, string | number> = options?.nativelyFocusable
    ? { [FOCUS_NAV_ATTRIBUTE]: '' }
    : { [FOCUS_NAV_ATTRIBUTE]: '', tabIndex: -1 };
  if (options?.focusTarget) attributes[FOCUS_TARGET_ATTRIBUTE] = options.focusTarget;
  if (options?.order) attributes[FOCUS_NAV_ORDER_ATTRIBUTE] = options.order;
  return attributes;
}

export function isFocusNavVisible(element: HTMLElement): boolean {
  if (
    element.hasAttribute('data-f6-nav-hidden') ||
    element.closest('[inert], [aria-hidden="true"]') ||
    element.matches(':disabled')
  ) {
    return false;
  }
  if (element.offsetParent === null && getComputedStyle(element).position !== 'fixed') return false;
  const rect = element.getBoundingClientRect();
  return rect.width > 0 && rect.height > 0;
}

export function collectFocusNavElements(root: Document | HTMLElement = document): HTMLElement[] {
  const candidates = root.querySelectorAll<HTMLElement>(FOCUS_NAV_SELECTOR);
  const result: HTMLElement[] = [];
  for (const candidate of candidates) {
    if (isFocusNavVisible(candidate)) result.push(candidate);
  }
  for (let index = 0; index < result.length; index += 1) {
    const element = result[index];
    if (element.getAttribute(FOCUS_NAV_ORDER_ATTRIBUTE) !== 'before-parent') continue;
    const parent = element.parentElement?.closest<HTMLElement>(FOCUS_NAV_SELECTOR);
    if (!parent) continue;
    const parentIndex = result.indexOf(parent);
    if (parentIndex < 0 || parentIndex >= index) continue;
    result.splice(index, 1);
    result.splice(parentIndex, 0, element);
  }
  return result;
}

function findActiveIndex(elements: HTMLElement[], active: Element | null): number {
  if (!active) return -1;
  let match = -1;
  for (let index = 0; index < elements.length; index += 1) {
    const element = elements[index];
    if (element === active || element.contains(active)) {
      if (match === -1 || elements[match].contains(element)) match = index;
    }
  }
  return match;
}

function positionRing(element: HTMLElement): void {
  if (!ringElement) return;
  const rect = element.getBoundingClientRect();
  ringElement.hidden = rect.width === 0 || rect.height === 0;
  ringElement.style.left = `${rect.left}px`;
  ringElement.style.top = `${rect.top}px`;
  ringElement.style.width = `${rect.width}px`;
  ringElement.style.height = `${rect.height}px`;
  ringElement.style.borderRadius = getComputedStyle(element).borderRadius;
}

function onRingFrame(): void {
  if (!focusedElement) return;
  if (!focusedElement.isConnected) {
    clearFocusRing();
    return;
  }
  positionRing(focusedElement);
}

function clearFocusRing(): void {
  focusedElement?.removeAttribute(FOCUSED_ATTRIBUTE);
  focusedElement = null;
  ringElement?.remove();
  ringElement = null;
  ringCleanup?.();
  ringCleanup = null;
  document.removeEventListener('focusin', clearFocusRing, true);
  if (ringFrame) {
    cancelAnimationFrame(ringFrame);
    ringFrame = 0;
  }
}

function showFocusRing(element: HTMLElement): void {
  clearFocusRing();
  if (!ringElement) {
    ringElement = document.createElement('div');
    ringElement.setAttribute(FOCUS_RING_ATTRIBUTE, '');
    ringElement.setAttribute('aria-hidden', 'true');
  }
  element.setAttribute(FOCUSED_ATTRIBUTE, '');
  focusedElement = element;
  document.body.appendChild(ringElement);
  document.addEventListener('focusin', clearFocusRing, true);
  const tick = () => {
    if (!focusedElement) return;
    if (!focusedElement.isConnected) {
      clearFocusRing();
      return;
    }
    positionRing(focusedElement);
    ringFrame = requestAnimationFrame(tick);
  };
  ringFrame = requestAnimationFrame(tick);
  ringCleanup = () => {
    if (ringFrame) cancelAnimationFrame(ringFrame);
    ringFrame = 0;
  };
}

function focusNonTabStop(element: HTMLElement): boolean {
  if (!element.matches(`${FOCUS_NAV_SELECTOR}[tabindex="-1"]`)) return false;
  element.focus();
  if (element.contains(element.ownerDocument.activeElement)) showFocusRing(element);
  return true;
}

export function moveFocusNav(direction: 1 | -1, current: Element | null = document.activeElement): HTMLElement | null {
  if (document.querySelector(FOCUS_TRAP_SELECTOR)) return null;
  const elements = collectFocusNavElements();
  if (elements.length === 0) return null;
  const activeIndex = findActiveIndex(elements, current);
  const nextIndex =
    activeIndex === -1
      ? direction === 1
        ? 0
        : elements.length - 1
      : (activeIndex + direction + elements.length) % elements.length;
  const next = elements[nextIndex];
  const focusTargetSelector = next.getAttribute(FOCUS_TARGET_ATTRIBUTE);
  const focusTarget = focusTargetSelector ? next.querySelector<HTMLElement>(focusTargetSelector) : null;
  if (focusTarget && focusTarget !== next) focusTarget.focus();
  else if (!focusNonTabStop(next)) next.focus();
  return next;
}
