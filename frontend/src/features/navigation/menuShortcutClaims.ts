export const MENU_RESERVED_SHORTCUTS = ['navigation.sidebar.toggle', 'undo', 'redo'] as const;

export interface MenuShortcutScope {
  root: Element;
  routes: readonly string[];
  shouldRoute: (event: KeyboardEvent) => boolean;
}

const scopes = new Set<MenuShortcutScope>();
const claimedOrigins = new WeakMap<KeyboardEvent, Element>();

export function registerMenuShortcutScope(
  root: Element,
  routes: readonly string[],
  shouldRoute: (event: KeyboardEvent) => boolean = () => true,
): () => void {
  const scope: MenuShortcutScope = { root, routes, shouldRoute };
  scopes.add(scope);
  return () => {
    scopes.delete(scope);
  };
}

export function findMenuShortcutScope(active: Element | null, commandId: string): MenuShortcutScope | null {
  if (!active) return null;
  let best: MenuShortcutScope | null = null;
  for (const scope of scopes) {
    if (!scope.routes.includes(commandId)) continue;
    if (scope.root !== active && !scope.root.contains(active)) continue;
    if (
      best === null ||
      (best.root !== scope.root && best.root.contains(scope.root))
    ) {
      best = scope;
    }
  }
  return best;
}

export function getMenuShortcutOrigin(event: KeyboardEvent): Element | null {
  return claimedOrigins.get(event) ?? null;
}

export function dispatchMenuShortcut(active: Element | null, commandId: string, init: KeyboardEventInit = {}): boolean {
  const scope = findMenuShortcutScope(active, commandId);
  if (!scope) return false;
  const event = new KeyboardEvent('keydown', init);
  claimedOrigins.set(event, scope.root);
  if (!scope.shouldRoute(event)) return !scope.root.dispatchEvent(event);
  scope.root.dispatchEvent(event);
  return true;
}
