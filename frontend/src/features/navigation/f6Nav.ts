export const F6_NAV_ATTRIBUTE = 'data-f6-nav';
export const F6_NAV_ORDER_ATTRIBUTE = 'data-f6-nav-order';
export const F6_FOCUS_TARGET_ATTRIBUTE = 'data-f6-focus-target';
export const F6_NAV_FOCUSED_ATTRIBUTE = 'data-f6-nav-focused';
export const F6_NAV_RING_ATTRIBUTE = 'data-f6-nav-ring';
export const F6_NAV_UTILITY_REGION = 'Utility';
export const F6_NAV_SELECTOR = `[${F6_NAV_ATTRIBUTE}]`;
export const F6_NAV_FOCUS_TRAP_SELECTOR =
  '[data-f6-focus-trap][data-open], [role="dialog"][aria-modal="true"], [role="alertdialog"][aria-modal="true"]';

export function isFocusTrappedOutside(element?: Element | null): boolean {
  const trapped = element?.closest(F6_NAV_FOCUS_TRAP_SELECTOR);
  if (trapped) return false;
  return document.querySelector(F6_NAV_FOCUS_TRAP_SELECTOR) !== null;
}

export function hasForeignOpenMenu(element?: Element | null): boolean {
  const ownerDocument = element?.ownerDocument ?? document;
  const activeMenu = ownerDocument.activeElement?.closest('[role="menu"]');
  return activeMenu != null && !(element && activeMenu.contains(element));
}

export interface F6NavOptions {
  nativelyFocusable?: boolean;
  focusTarget?: string;
  order?: 'before-parent' | string;
}

export function getF6NavProps(options?: F6NavOptions): Record<string, string | number> {
  const props: Record<string, string | number> = {};
  if (options?.nativelyFocusable) props[F6_NAV_ATTRIBUTE] = '';
  else {
    props[F6_NAV_ATTRIBUTE] = '';
    props.tabIndex = -1;
  }
  if (options?.focusTarget) props[F6_FOCUS_TARGET_ATTRIBUTE] = options.focusTarget;
  if (options?.order) props[F6_NAV_ORDER_ATTRIBUTE] = options.order;
  return props;
}

export function isF6NavElementVisible(element: Element): boolean {
  if (
    element.hasAttribute('data-f6-nav-hidden') ||
    element.closest("[inert], [aria-hidden='true']") ||
    element.matches(':disabled')
  ) {
    return false;
  }
  if (element instanceof HTMLElement || element instanceof SVGElement) {
    const style = getComputedStyle(element);
    if (element instanceof HTMLElement && element.offsetParent === null && style.position !== 'fixed') return false;
  }
  const rect = element.getBoundingClientRect();
  return rect.width > 0 && rect.height > 0;
}

export function getF6NavElements(root: Document | Element = document): Element[] {
  const candidates = Array.from(root.querySelectorAll(F6_NAV_SELECTOR));
  const visible = candidates.filter(isF6NavElementVisible);
  for (let index = 0; index < visible.length; index += 1) {
    const element = visible[index];
    if (element.getAttribute(F6_NAV_ORDER_ATTRIBUTE) !== 'before-parent') continue;
    const parent = element.parentElement?.closest(F6_NAV_SELECTOR);
    if (!parent) continue;
    const parentIndex = visible.indexOf(parent);
    if (parentIndex < 0 || parentIndex >= index) continue;
    visible.splice(index, 1);
    visible.splice(parentIndex, 0, element);
  }
  return visible;
}

export function findF6NavIndex(elements: Element[], activeElement: Element | null): number {
  if (!activeElement) return -1;
  let found = -1;
  for (let index = 0; index < elements.length; index += 1) {
    const element = elements[index];
    if (element === activeElement || element.contains(activeElement)) {
      if (found === -1 || elements[found].contains(element)) found = index;
    }
  }
  return found;
}

let focusedElement: Element | null = null;
let ringElement: HTMLDivElement | null = null;
let ringCleanup: (() => void) | null = null;

function positionRing(element: Element): void {
  if (!ringElement) return;
  const rect = element.getBoundingClientRect();
  ringElement.hidden = rect.width === 0 || rect.height === 0;
  ringElement.style.left = `${rect.left}px`;
  ringElement.style.top = `${rect.top}px`;
  ringElement.style.width = `${rect.width}px`;
  ringElement.style.height = `${rect.height}px`;
  ringElement.style.borderRadius = getComputedStyle(element).borderRadius;
}

function repositionRing(): void {
  if (focusedElement) {
    if (!focusedElement.isConnected) {
      clearF6NavFocusRing();
      return;
    }
    positionRing(focusedElement);
  }
}

export function clearF6NavFocusRing(): void {
  if (focusedElement) {
    focusedElement.removeAttribute(F6_NAV_FOCUSED_ATTRIBUTE);
    focusedElement = null;
  }
  ringElement?.remove();
  ringCleanup?.();
  ringCleanup = null;
  document.removeEventListener('focusin', clearF6NavFocusRing, true);
}

function trackRing(element: Element): () => void {
  const update = () => repositionRing();
  window.addEventListener('resize', update);
  window.addEventListener('scroll', update, true);
  let observer: ResizeObserver | null = null;
  if (typeof ResizeObserver === 'function') {
    observer = new ResizeObserver(update);
    observer.observe(element);
  }
  return () => {
    window.removeEventListener('resize', update);
    window.removeEventListener('scroll', update, true);
    observer?.disconnect();
  };
}

export function showF6NavFocusRing(element: Element): void {
  clearF6NavFocusRing();
  if (!ringElement) {
    ringElement = document.createElement('div');
    ringElement.setAttribute(F6_NAV_RING_ATTRIBUTE, '');
    ringElement.setAttribute('aria-hidden', 'true');
  }
  element.setAttribute(F6_NAV_FOCUSED_ATTRIBUTE, '');
  focusedElement = element;
  document.body.appendChild(ringElement);
  document.addEventListener('focusin', clearF6NavFocusRing, true);
  ringCleanup = trackRing(element);
  positionRing(element);
}

export function focusF6NavElement(element: Element): boolean {
  if (element.matches(`${F6_NAV_SELECTOR}[tabindex="-1"]`)) {
    (element as HTMLElement).focus();
    if (element.contains(element.ownerDocument.activeElement)) showF6NavFocusRing(element);
    return true;
  }
  return false;
}

export function focusNextF6NavRegion(direction: 1 | -1, activeElement: Element | null = document.activeElement): void {
  if (document.querySelector(F6_NAV_FOCUS_TRAP_SELECTOR)) return;
  const elements = getF6NavElements();
  if (elements.length === 0) return;
  const currentIndex = findF6NavIndex(elements, activeElement);
  const nextIndex =
    currentIndex === -1
      ? direction === 1
        ? 0
        : elements.length - 1
      : (currentIndex + direction + elements.length) % elements.length;
  const next = elements[nextIndex];
  const targetSelector = next.getAttribute(F6_FOCUS_TARGET_ATTRIBUTE);
  const target = targetSelector ? next.querySelector(targetSelector) : null;
  if (target && target !== next) (target as HTMLElement).focus();
  else if (!focusF6NavElement(next)) (next as HTMLElement).focus();
}

export function installF6NavKeyboardHandler(): () => void {
  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key !== 'F6' || event.defaultPrevented) return;
    if (isFocusTrappedOutside(document.activeElement)) return;
    if (hasForeignOpenMenu(document.activeElement)) return;
    event.preventDefault();
    focusNextF6NavRegion(event.shiftKey ? -1 : 1);
  };
  window.addEventListener('keydown', onKeyDown, true);
  return () => window.removeEventListener('keydown', onKeyDown, true);
}
