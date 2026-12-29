import { createStore, useStore, type Store } from '@/lib/store';
import { onServerEvent, wsInvoke } from '@/protocol/client';
import {
  EXTENSION_COMMANDS,
  type CustomizeFilter,
  type CustomizeSurface,
  type ExtensionItem,
  type McpServerConfig,
  type PluginMarketplace,
} from '@shared/domain/extensions';

export type ExtensionDialog =
  | { kind: 'add-mcp' }
  | { kind: 'edit-mcp'; itemId: string }
  | { kind: 'details'; itemId: string }
  | { kind: 'add-marketplace' }
  | { kind: 'manage-marketplaces' }
  | { kind: 'install-plugin' }
  | null;

export interface ExtensionState {
  status: 'idle' | 'loading' | 'loaded' | 'error';
  error: string | null;
  items: ExtensionItem[];
  mcpServers: ExtensionItem[];
  connectors: ExtensionItem[];
  skills: ExtensionItem[];
  plugins: ExtensionItem[];
  marketplaces: PluginMarketplace[];
  marketplacesError: string | null;
  marketplacesLoaded: boolean;
  surface: CustomizeSurface;
  filter: CustomizeFilter;
  searchQuery: string;
  selectedId: string | null;
  dialog: ExtensionDialog;
  pending: Record<string, string>;
  actionError: string | null;
  connectorsLoaded: boolean;
  operations: Record<string, { phase: 'idle' | 'connecting' | 'authenticating' | 'disconnecting'; error: string | null }>;
}

interface ExtensionsListResponse {
  items: ExtensionItem[];
}

interface McpServersResponse {
  servers: ExtensionItem[];
}

interface ConnectorsResponse {
  connectors: ExtensionItem[];
  plugins: ExtensionItem[];
}

interface SkillsResponse {
  skills: ExtensionItem[];
}

interface PluginsResponse {
  plugins: ExtensionItem[];
}

interface MarketplacesResponse {
  marketplaces: PluginMarketplace[];
}

interface ItemResponse {
  item?: ExtensionItem;
  server?: ExtensionItem;
  connector?: ExtensionItem;
  skill?: ExtensionItem;
  plugin?: ExtensionItem;
  marketplace?: PluginMarketplace;
  marketplaces?: PluginMarketplace[];
  plugins?: ExtensionItem[];
  ok?: boolean;
}

const initialState: ExtensionState = {
  status: 'idle',
  error: null,
  items: [],
  mcpServers: [],
  connectors: [],
  skills: [],
  plugins: [],
  marketplaces: [],
  marketplacesError: null,
  marketplacesLoaded: false,
  surface: 'discover',
  filter: 'all',
  searchQuery: '',
  selectedId: null,
  dialog: null,
  pending: {},
  actionError: null,
  connectorsLoaded: false,
  operations: {},
};

export const extensionStore: Store<ExtensionState> = createStore<ExtensionState>(initialState);

function errorMessage(error: unknown): string {
  if (error instanceof Error && error.message) return error.message;
  return 'Copilot couldn’t reach GitHub. Try again.';
}

function setPending(id: string, label: string | null): void {
  extensionStore.setState((state) => {
    const next = { ...state.pending };
    if (label === null) delete next[id];
    else next[id] = label;
    return { pending: next };
  });
}

function replaceItem(item: ExtensionItem): void {
  extensionStore.setState((state) => {
    const replace = (list: ExtensionItem[]): ExtensionItem[] => {
      if (!list.some((entry) => entry.id === item.id)) return list;
      return list.map((entry) => (entry.id === item.id ? item : entry));
    };
    const items = state.items.some((entry) => entry.id === item.id)
      ? state.items.map((entry) => (entry.id === item.id ? item : entry))
      : [...state.items, item];
    return {
      items,
      mcpServers: item.type === 'mcp' ? replace(state.mcpServers) : state.mcpServers,
      connectors: item.type === 'connector' ? replace(state.connectors) : state.connectors,
      skills: item.type === 'skill' ? replace(state.skills) : state.skills,
      plugins: item.type === 'plugin' ? replace(state.plugins) : state.plugins,
    };
  });
}

function removeItem(itemId: string): void {
  extensionStore.setState((state) => ({
    items: state.items.filter((entry) => entry.id !== itemId),
    mcpServers: state.mcpServers.filter((entry) => entry.id !== itemId),
    connectors: state.connectors.filter((entry) => entry.id !== itemId),
    skills: state.skills.filter((entry) => entry.id !== itemId),
    plugins: state.plugins.filter((entry) => entry.id !== itemId),
    selectedId: state.selectedId === itemId ? null : state.selectedId,
  }));
}

export async function loadExtensions(): Promise<void> {
  if (extensionStore.getState().status === 'loading') return;
  extensionStore.setState({ status: 'loading', error: null });
  try {
    const [itemsResponse, serversResponse, connectorsResponse, skillsResponse, pluginsResponse, marketplacesResponse] = await Promise.all([
      wsInvoke<ExtensionsListResponse>(EXTENSION_COMMANDS.extensionsList),
      wsInvoke<McpServersResponse>(EXTENSION_COMMANDS.mcpListServers),
      wsInvoke<ConnectorsResponse>(EXTENSION_COMMANDS.connectorsList),
      wsInvoke<SkillsResponse>(EXTENSION_COMMANDS.skillsList),
      wsInvoke<PluginsResponse>(EXTENSION_COMMANDS.pluginsList),
      wsInvoke<MarketplacesResponse>(EXTENSION_COMMANDS.marketplacesList),
    ]);
    extensionStore.setState({
      status: 'loaded',
      error: null,
      items: itemsResponse.items ?? [],
      mcpServers: serversResponse.servers ?? [],
      connectors: connectorsResponse.connectors ?? [],
      connectorsLoaded: true,
      skills: skillsResponse.skills ?? [],
      plugins: pluginsResponse.plugins ?? [],
      marketplaces: marketplacesResponse.marketplaces ?? [],
      marketplacesLoaded: true,
      marketplacesError: null,
    });
  } catch (error) {
    extensionStore.setState({ status: 'error', error: errorMessage(error) });
  }
}

export async function refreshMcpServers(): Promise<void> {
  try {
    const response = await wsInvoke<McpServersResponse>(EXTENSION_COMMANDS.refreshMcpStatus);
    extensionStore.setState({ mcpServers: response.servers ?? [] });
  } catch (error) {
    extensionStore.setState({ actionError: errorMessage(error) });
  }
}

export async function installExtension(item: ExtensionItem): Promise<void> {
  setPending(item.id, 'Installing…');
  extensionStore.setState({ actionError: null });
  try {
    const response = await wsInvoke<ItemResponse>(EXTENSION_COMMANDS.extensionsInstall, { id: item.id });
    if (response.item) replaceItem(response.item);
  } catch (error) {
    extensionStore.setState({ actionError: errorMessage(error) });
  } finally {
    setPending(item.id, null);
  }
}

export async function uninstallExtension(item: ExtensionItem): Promise<void> {
  setPending(item.id, 'Removing…');
  extensionStore.setState({ actionError: null });
  try {
    const response = await wsInvoke<ItemResponse>(EXTENSION_COMMANDS.extensionsUninstall, { id: item.id });
    if (response.item) replaceItem(response.item);
  } catch (error) {
    extensionStore.setState({ actionError: errorMessage(error) });
  } finally {
    setPending(item.id, null);
  }
}

export async function setExtensionEnabled(item: ExtensionItem, enabled: boolean): Promise<void> {
  replaceItem({ ...item, enabled });
  extensionStore.setState({ actionError: null });
  try {
    const response = await wsInvoke<ItemResponse>(EXTENSION_COMMANDS.extensionsSetEnabled, { id: item.id, enabled });
    if (response.item) replaceItem(response.item);
  } catch (error) {
    replaceItem(item);
    extensionStore.setState({ actionError: errorMessage(error) });
  }
}

export async function saveMcpServer(params: { oldName?: string; name: string; config: McpServerConfig }): Promise<boolean> {
  extensionStore.setState({ actionError: null });
  try {
    const response = await wsInvoke<ItemResponse>(EXTENSION_COMMANDS.mcpSaveServer, {
      old_name: params.oldName,
      name: params.name,
      config: params.config,
    });
    if (response.server) replaceItem(response.server);
    extensionStore.setState((state) => ({
      dialog: null,
      selectedId: response.server?.id ?? state.selectedId,
    }));
    return true;
  } catch (error) {
    extensionStore.setState({ actionError: errorMessage(error) });
    return false;
  }
}

export async function removeMcpServer(item: ExtensionItem): Promise<void> {
  setPending(item.id, 'Removing…');
  extensionStore.setState({ actionError: null });
  try {
    await wsInvoke(EXTENSION_COMMANDS.mcpRemoveServer, { name: item.rawName });
    removeItem(item.id);
    extensionStore.setState((state) => ({ dialog: state.dialog?.kind === 'edit-mcp' && state.dialog.itemId === item.id ? null : state.dialog }));
  } catch (error) {
    extensionStore.setState({ actionError: errorMessage(error) });
  } finally {
    setPending(item.id, null);
  }
}

export async function setMcpServersEnabled(names: string[], enabled: boolean): Promise<void> {
  extensionStore.setState({ actionError: null });
  try {
    const response = await wsInvoke<{ servers?: ExtensionItem[] }>(EXTENSION_COMMANDS.mcpSetServersEnabled, { names, enabled });
    for (const server of response.servers ?? []) replaceItem(server);
  } catch (error) {
    extensionStore.setState({ actionError: errorMessage(error) });
  }
}

export async function connectConnector(item: ExtensionItem): Promise<void> {
  const key = item.rawName;
  setPending(item.id, 'Connecting…');
  extensionStore.setState((state) => ({
    actionError: null,
    operations: { ...state.operations, [key]: { phase: 'connecting', error: null } },
  }));
  try {
    const response = await wsInvoke<ItemResponse>(EXTENSION_COMMANDS.connectorsConnect, { name: item.rawName });
    if (response.connector) replaceItem(response.connector);
    extensionStore.setState((state) => ({
      operations: { ...state.operations, [key]: { phase: 'idle', error: null } },
    }));
  } catch (error) {
    const message = errorMessage(error);
    extensionStore.setState((state) => ({
      actionError: message,
      operations: { ...state.operations, [key]: { phase: 'idle', error: message } },
    }));
  } finally {
    setPending(item.id, null);
  }
}

export async function disconnectConnector(item: ExtensionItem): Promise<void> {
  const key = item.rawName;
  setPending(item.id, 'Disconnecting…');
  extensionStore.setState((state) => ({
    actionError: null,
    operations: { ...state.operations, [key]: { phase: 'disconnecting', error: null } },
  }));
  try {
    const response = await wsInvoke<ItemResponse>(EXTENSION_COMMANDS.connectorsDisconnect, { name: item.rawName });
    if (response.connector) replaceItem(response.connector);
  } catch (error) {
    extensionStore.setState({ actionError: errorMessage(error) });
  } finally {
    setPending(item.id, null);
    extensionStore.setState((state) => ({
      operations: { ...state.operations, [key]: { phase: 'idle', error: null } },
    }));
  }
}

export async function setSkillEnabled(item: ExtensionItem, enabled: boolean): Promise<void> {
  replaceItem({ ...item, enabled });
  extensionStore.setState({ actionError: null });
  try {
    const response = await wsInvoke<ItemResponse>(EXTENSION_COMMANDS.skillsSetEnabled, { name: item.rawName, enabled });
    if (response.skill) replaceItem(response.skill);
  } catch (error) {
    replaceItem(item);
    extensionStore.setState({ actionError: errorMessage(error) });
  }
}

export async function deleteSkill(item: ExtensionItem): Promise<void> {
  setPending(item.id, 'Removing…');
  extensionStore.setState({ actionError: null });
  try {
    await wsInvoke(EXTENSION_COMMANDS.skillsDelete, { name: item.rawName });
    removeItem(item.id);
    extensionStore.setState((state) => ({ dialog: state.dialog?.kind === 'details' && state.dialog.itemId === item.id ? null : state.dialog }));
  } catch (error) {
    extensionStore.setState({ actionError: errorMessage(error) });
  } finally {
    setPending(item.id, null);
  }
}

export async function installPlugin(source: string, marketplaceSource?: string): Promise<boolean> {
  extensionStore.setState({ actionError: null });
  try {
    const response = await wsInvoke<ItemResponse>(EXTENSION_COMMANDS.pluginsInstall, {
      source,
      marketplace_source: marketplaceSource,
    });
    if (response.plugin) replaceItem(response.plugin);
    extensionStore.setState({ dialog: null });
    return true;
  } catch (error) {
    extensionStore.setState({ actionError: errorMessage(error) });
    return false;
  }
}

export async function uninstallPlugin(item: ExtensionItem): Promise<void> {
  setPending(item.id, 'Uninstalling…');
  extensionStore.setState({ actionError: null });
  try {
    const response = await wsInvoke<ItemResponse>(EXTENSION_COMMANDS.pluginsUninstall, { name: item.rawName });
    if (response.plugin) replaceItem(response.plugin);
  } catch (error) {
    extensionStore.setState({ actionError: errorMessage(error) });
  } finally {
    setPending(item.id, null);
  }
}

export async function setPluginsEnabled(names: string[], enabled: boolean): Promise<void> {
  extensionStore.setState({ actionError: null });
  try {
    const response = await wsInvoke<ItemResponse>(EXTENSION_COMMANDS.pluginsSetEnabled, { names, enabled });
    for (const plugin of response.plugins ?? []) replaceItem(plugin);
  } catch (error) {
    extensionStore.setState({ actionError: errorMessage(error) });
  }
}

export async function addMarketplace(source: string, name?: string): Promise<boolean> {
  extensionStore.setState({ actionError: null, marketplacesError: null });
  try {
    const response = await wsInvoke<ItemResponse>(EXTENSION_COMMANDS.marketplacesAdd, { source, name });
    if (response.marketplaces) {
      extensionStore.setState({ marketplaces: response.marketplaces, marketplacesLoaded: true });
    }
    return true;
  } catch (error) {
    const message = errorMessage(error);
    extensionStore.setState({ marketplacesError: message, actionError: message });
    return false;
  }
}

export async function removeMarketplace(name: string): Promise<void> {
  extensionStore.setState({ actionError: null });
  try {
    const response = await wsInvoke<ItemResponse>(EXTENSION_COMMANDS.marketplacesRemove, { name });
    if (response.marketplaces) extensionStore.setState({ marketplaces: response.marketplaces });
  } catch (error) {
    extensionStore.setState({ actionError: errorMessage(error) });
  }
}

export async function browseMarketplace(name: string): Promise<void> {
  try {
    await wsInvoke(EXTENSION_COMMANDS.marketplacesBrowse, { name });
  } catch (error) {
    extensionStore.setState({ actionError: errorMessage(error) });
  }
}

let stopListening: (() => void) | null = null;

export function bindExtensionEvents(): () => void {
  if (stopListening) return stopListening;
  const unsubscribe = onServerEvent((event) => {
    const type = String(event.type ?? '');
    if (
      type === 'extensions_changed' ||
      type === 'mcp_status' ||
      type === 'mcp_server_changed' ||
      type === 'connector_status' ||
      type === 'skills_changed' ||
      type === 'plugins_changed' ||
      type === 'marketplaces_changed'
    ) {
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
  mcpServers: (state: ExtensionState) => state.mcpServers,
  connectors: (state: ExtensionState) => state.connectors,
  skills: (state: ExtensionState) => state.skills,
  plugins: (state: ExtensionState) => state.plugins,
  marketplaces: (state: ExtensionState) => state.marketplaces,
  surface: (state: ExtensionState) => state.surface,
  filter: (state: ExtensionState) => state.filter,
  searchQuery: (state: ExtensionState) => state.searchQuery,
  dialog: (state: ExtensionState) => state.dialog,
  pending: (state: ExtensionState) => state.pending,
  error: (state: ExtensionState) => state.error,
  actionError: (state: ExtensionState) => state.actionError,
  marketplacesError: (state: ExtensionState) => state.marketplacesError,
  selectedId: (state: ExtensionState) => state.selectedId,
};
