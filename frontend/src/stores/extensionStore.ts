import { createStore, useStore, type Store } from '@/lib/store';
import { onServerEvent, wsInvoke } from '@/protocol/client';
import {
  CONNECTORS_UNAVAILABLE_NOTE,
  EXTENSION_COMMANDS,
  type ConnectorsResponse,
  type ExtensionEntryKind,
  type ExtensionFilter,
  type ExtensionItem,
  type ExtensionSurface,
  type ExtensionsListResponse,
  type MarketplaceRepository,
  type MarketplaceSearchResponse,
  type McpServerConfig,
} from '@shared/domain/extensions';

export interface EntryPrefill {
  name?: string;
  location?: string;
  kind?: ExtensionEntryKind;
  description?: string;
  version?: string;
}

export type ExtensionDialog =
  | { kind: 'add-mcp' }
  | { kind: 'edit-mcp'; itemId: string }
  | { kind: 'add-entry'; prefill?: EntryPrefill }
  | { kind: 'edit-entry'; itemId: string }
  | { kind: 'details'; itemId: string }
  | null;

export interface MarketplaceState {
  status: 'idle' | 'loading' | 'loaded' | 'error';
  query: string;
  items: MarketplaceRepository[];
  error: string | null;
}

export interface ExtensionState {
  status: 'idle' | 'loading' | 'loaded' | 'error';
  error: string | null;
  items: ExtensionItem[];
  connectorNote: string;
  surface: ExtensionSurface;
  filter: ExtensionFilter;
  searchQuery: string;
  dialog: ExtensionDialog;
  pending: Record<string, string>;
  actionError: string | null;
  marketplace: MarketplaceState;
}

interface ItemResponse {
  item?: ExtensionItem;
  server?: ExtensionItem;
  entry?: ExtensionItem;
  skill?: ExtensionItem;
  ok?: boolean;
}

const initialState: ExtensionState = {
  status: 'idle',
  error: null,
  items: [],
  connectorNote: CONNECTORS_UNAVAILABLE_NOTE,
  surface: 'installed',
  filter: 'all',
  searchQuery: '',
  dialog: null,
  pending: {},
  actionError: null,
  marketplace: { status: 'idle', query: '', items: [], error: null },
};

export const extensionStore: Store<ExtensionState> = createStore<ExtensionState>(initialState);

function errorMessage(error: unknown): string {
  if (error instanceof Error && error.message) return error.message;
  return 'Couldn’t reach the local server. Try again.';
}

function setPending(id: string, label: string | null): void {
  extensionStore.setState((state) => {
    const next = { ...state.pending };
    if (label === null) delete next[id];
    else next[id] = label;
    return { pending: next };
  });
}

function upsertItem(item: ExtensionItem): void {
  extensionStore.setState((state) => {
    const exists = state.items.some((entry) => entry.id === item.id);
    return { items: exists ? state.items.map((entry) => (entry.id === item.id ? item : entry)) : [...state.items, item] };
  });
}

function removeItem(itemId: string): void {
  extensionStore.setState((state) => ({
    items: state.items.filter((entry) => entry.id !== itemId),
    dialog: state.dialog && 'itemId' in state.dialog && state.dialog.itemId === itemId ? null : state.dialog,
  }));
}

export async function loadExtensions(): Promise<void> {
  if (extensionStore.getState().status === 'loading') return;
  extensionStore.setState({ status: 'loading', error: null });
  try {
    const [extensionsResponse, connectorsResponse] = await Promise.all([
      wsInvoke<ExtensionsListResponse>(EXTENSION_COMMANDS.extensionsList),
      wsInvoke<ConnectorsResponse>(EXTENSION_COMMANDS.connectorsList),
    ]);
    extensionStore.setState({
      status: 'loaded',
      error: null,
      items: extensionsResponse.items ?? [],
      connectorNote: connectorsResponse.note || CONNECTORS_UNAVAILABLE_NOTE,
    });
  } catch (error) {
    extensionStore.setState({ status: 'error', error: errorMessage(error) });
  }
}

export async function saveMcpServer(params: { id?: string; name: string; config: McpServerConfig; description?: string }): Promise<string | null> {
  extensionStore.setState({ actionError: null });
  try {
    const response = await wsInvoke<ItemResponse>(EXTENSION_COMMANDS.mcpSaveServer, {
      id: params.id,
      name: params.name,
      config: params.config,
      description: params.description,
    });
    const saved = response.item ?? response.server;
    if (saved) upsertItem(saved);
    extensionStore.setState({ dialog: null });
    return null;
  } catch (error) {
    const message = errorMessage(error);
    extensionStore.setState({ actionError: message });
    return message;
  }
}

export async function removeMcpServer(item: ExtensionItem): Promise<void> {
  setPending(item.id, 'Removing…');
  extensionStore.setState({ actionError: null });
  try {
    await wsInvoke(EXTENSION_COMMANDS.mcpRemoveServer, { id: item.id });
    removeItem(item.id);
  } catch (error) {
    extensionStore.setState({ actionError: errorMessage(error) });
  } finally {
    setPending(item.id, null);
  }
}

export async function toggleMcpServer(item: ExtensionItem, enabled: boolean): Promise<void> {
  extensionStore.setState({ actionError: null });
  try {
    const response = await wsInvoke<ItemResponse>(EXTENSION_COMMANDS.mcpToggleServer, { id: item.id, enabled });
    if (response.item ?? response.server) upsertItem((response.item ?? response.server)!);
  } catch (error) {
    extensionStore.setState({ actionError: errorMessage(error) });
  }
}

export async function toggleSkill(item: ExtensionItem, enabled: boolean): Promise<void> {
  extensionStore.setState({ actionError: null });
  try {
    const response = await wsInvoke<ItemResponse>(EXTENSION_COMMANDS.skillsSetEnabled, { id: item.id, enabled });
    if (response.skill ?? response.item) upsertItem((response.skill ?? response.item)!);
  } catch (error) {
    extensionStore.setState({ actionError: errorMessage(error) });
  }
}

export async function saveExtensionEntry(params: {
  id?: string;
  name: string;
  kind: ExtensionEntryKind;
  location: string;
  description?: string;
  version?: string;
}): Promise<string | null> {
  extensionStore.setState({ actionError: null });
  try {
    const response = await wsInvoke<ItemResponse>(EXTENSION_COMMANDS.entrySave, params);
    if (response.item ?? response.entry) upsertItem((response.item ?? response.entry)!);
    extensionStore.setState({ dialog: null });
    return null;
  } catch (error) {
    const message = errorMessage(error);
    extensionStore.setState({ actionError: message });
    return message;
  }
}

export async function removeExtensionEntry(item: ExtensionItem): Promise<void> {
  setPending(item.id, 'Removing…');
  extensionStore.setState({ actionError: null });
  try {
    await wsInvoke(EXTENSION_COMMANDS.entryRemove, { id: item.id });
    removeItem(item.id);
  } catch (error) {
    extensionStore.setState({ actionError: errorMessage(error) });
  } finally {
    setPending(item.id, null);
  }
}

export async function toggleExtensionEntry(item: ExtensionItem, enabled: boolean): Promise<void> {
  extensionStore.setState({ actionError: null });
  try {
    const response = await wsInvoke<ItemResponse>(EXTENSION_COMMANDS.entrySetEnabled, { id: item.id, enabled });
    if (response.item ?? response.entry) upsertItem((response.item ?? response.entry)!);
  } catch (error) {
    extensionStore.setState({ actionError: errorMessage(error) });
  }
}

export async function toggleItem(item: ExtensionItem, enabled: boolean): Promise<void> {
  if (item.type === 'mcp') return toggleMcpServer(item, enabled);
  if (item.type === 'skill') return toggleSkill(item, enabled);
  if (item.type === 'extension') return toggleExtensionEntry(item, enabled);
}

export async function searchMarketplace(query: string): Promise<void> {
  extensionStore.setState((state) => ({
    marketplace: { ...state.marketplace, status: 'loading', query, error: null },
  }));
  try {
    const response = await wsInvoke<MarketplaceSearchResponse>(EXTENSION_COMMANDS.marketplaceSearch, { query });
    extensionStore.setState((state) => ({
      marketplace: { ...state.marketplace, status: 'loaded', items: response.items ?? [], error: null },
    }));
  } catch (error) {
    extensionStore.setState((state) => ({
      marketplace: { ...state.marketplace, status: 'error', items: [], error: errorMessage(error) },
    }));
  }
}

let stopListening: (() => void) | null = null;

export function bindExtensionEvents(): () => void {
  if (stopListening) return stopListening;
  const unsubscribe = onServerEvent((event) => {
    const type = String(event.type ?? '');
    if (type === 'extensions_changed' || type === 'mcp_status' || type === 'mcp_server_changed' || type === 'skills_changed') {
      void loadExtensions();
    }
  });
  stopListening = () => {
    unsubscribe();
    stopListening = null;
  };
  return stopListening;
}

export function useExtensionStore<U>(selector: (state: ExtensionState) => U): U {
  return useStore(extensionStore, selector);
}

export const extensionSelectors = {
  status: (state: ExtensionState) => state.status,
  items: (state: ExtensionState) => state.items,
  connectorNote: (state: ExtensionState) => state.connectorNote,
  surface: (state: ExtensionState) => state.surface,
  filter: (state: ExtensionState) => state.filter,
  searchQuery: (state: ExtensionState) => state.searchQuery,
  dialog: (state: ExtensionState) => state.dialog,
  pending: (state: ExtensionState) => state.pending,
  error: (state: ExtensionState) => state.error,
  actionError: (state: ExtensionState) => state.actionError,
  marketplace: (state: ExtensionState) => state.marketplace,
};
