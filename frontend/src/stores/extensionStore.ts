import { createStore, useStore } from '@/lib/store';
import { invoke, rpcErrorMessage } from '@/lib/transport';
import {
  EXTENSIONS_RPC,
  type ConnectorRecord,
  type ConnectorsListResult,
  type ExtensionKind,
  type ExtensionRecord,
  type ExtensionsListResult,
  type McpListServersResult,
  type McpSaveServerParams,
  type McpSaveServerResult,
  type McpServerRecord,
  type SkillRecord,
  type SkillsListResult,
} from '@shared/domain/extensions';

export type ExtensionTab = 'extensions' | 'mcp' | 'skills' | 'connectors' | 'plugins';

export const EXTENSION_TABS: { id: ExtensionTab; label: string }[] = [
  { id: 'extensions', label: 'Extensions' },
  { id: 'mcp', label: 'MCP' },
  { id: 'skills', label: 'Skills' },
  { id: 'connectors', label: 'Connectors' },
  { id: 'plugins', label: 'Plugins' },
];

export type LoadStatus = 'idle' | 'loading' | 'ready' | 'error';

export interface McpEditorState {
  open: boolean;
  serverId: string | null;
}

export interface ExtensionState {
  activeTab: ExtensionTab;
  loadStatus: LoadStatus;
  loadError: string | null;
  extensions: ExtensionRecord[];
  plugins: ExtensionRecord[];
  mcpServers: McpServerRecord[];
  skills: SkillRecord[];
  connectors: ConnectorRecord[];
  selectedByTab: Record<ExtensionTab, string | null>;
  query: string;
  pendingKeys: string[];
  actionError: string | null;
  actionNotice: string | null;
  mcpEditor: McpEditorState;
}

const EMPTY_SELECTION: Record<ExtensionTab, string | null> = {
  extensions: null,
  mcp: null,
  skills: null,
  connectors: null,
  plugins: null,
};

const initialState: ExtensionState = {
  activeTab: 'extensions',
  loadStatus: 'idle',
  loadError: null,
  extensions: [],
  plugins: [],
  mcpServers: [],
  skills: [],
  connectors: [],
  selectedByTab: { ...EMPTY_SELECTION },
  query: '',
  pendingKeys: [],
  actionError: null,
  actionNotice: null,
  mcpEditor: { open: false, serverId: null },
};

const store = createStore<ExtensionState>(initialState);

export const extensionStore = store;

export function useExtensionStore<U>(selector: (state: ExtensionState) => U): U {
  return useStore(store, selector);
}

function addPending(key: string): void {
  store.setState((state) => ({ pendingKeys: state.pendingKeys.includes(key) ? state.pendingKeys : [...state.pendingKeys, key] }));
}

function removePending(key: string): void {
  store.setState((state) => ({ pendingKeys: state.pendingKeys.filter((item) => item !== key) }));
}

function replaceBySlug<T extends { slug: string }>(list: T[], next: T): T[] {
  return list.some((item) => item.slug === next.slug) ? list.map((item) => (item.slug === next.slug ? next : item)) : [...list, next];
}

function replaceById<T extends { id: string }>(list: T[], next: T): T[] {
  return list.some((item) => item.id === next.id) ? list.map((item) => (item.id === next.id ? next : item)) : [...list, next];
}

function applyExtensionRecord(record: ExtensionRecord): void {
  store.setState((state) => {
    if (record.kind === 'extension') {
      return { extensions: replaceBySlug(state.extensions, record) };
    }
    if (record.kind === 'plugin') {
      return { plugins: replaceBySlug(state.plugins, record) };
    }
    if (record.kind === 'mcp') {
      return {
        mcpServers: state.mcpServers.map((server) =>
          server.slug === record.slug ? { ...server, enabled: record.enabled, config: record.config } : server,
        ),
      };
    }
    if (record.kind === 'skill') {
      return {
        skills: state.skills.map((skill) => (skill.slug === record.slug ? { ...skill, enabled: record.enabled } : skill)),
      };
    }
    return {
      connectors: state.connectors.map((connector) =>
        connector.slug === record.slug ? { ...connector, enabled: record.enabled } : connector,
      ),
    };
  });
}

export async function loadExtensions(options: { silent?: boolean } = {}): Promise<void> {
  const current = store.getState();
  if (current.loadStatus === 'loading') return;
  const hasData =
    current.extensions.length > 0 ||
    current.plugins.length > 0 ||
    current.mcpServers.length > 0 ||
    current.skills.length > 0 ||
    current.connectors.length > 0;
  store.setState({ loadStatus: 'loading', loadError: options.silent && hasData ? current.loadError : null });

  try {
    const [extensionList, pluginList, mcpList, skillList, connectorList] = await Promise.all([
      invoke<ExtensionsListResult>(EXTENSIONS_RPC.list, { kind: 'extension' satisfies ExtensionKind }),
      invoke<ExtensionsListResult>(EXTENSIONS_RPC.list, { kind: 'plugin' satisfies ExtensionKind }),
      invoke<McpListServersResult>(EXTENSIONS_RPC.mcpListServers),
      invoke<SkillsListResult>(EXTENSIONS_RPC.skillsList),
      invoke<ConnectorsListResult>(EXTENSIONS_RPC.connectorsList),
    ]);
    store.setState({
      extensions: extensionList.extensions,
      plugins: pluginList.extensions,
      mcpServers: mcpList.servers,
      skills: skillList.skills,
      connectors: connectorList.connectors,
      loadStatus: 'ready',
      loadError: null,
    });
  } catch (err) {
    store.setState({ loadStatus: 'error', loadError: rpcErrorMessage(err) });
  }
}

export function setActiveTab(tab: ExtensionTab): void {
  store.setState({ activeTab: tab, query: '', actionError: null, actionNotice: null });
}

export function setQuery(query: string): void {
  store.setState({ query });
}

export function selectItem(tab: ExtensionTab, id: string | null): void {
  store.setState((state) => ({ selectedByTab: { ...state.selectedByTab, [tab]: id } }));
}

export function clearFeedback(): void {
  store.setState({ actionError: null, actionNotice: null });
}

export function openMcpEditor(serverId: string | null): void {
  store.setState({ mcpEditor: { open: true, serverId }, actionError: null });
}

export function closeMcpEditor(): void {
  store.setState({ mcpEditor: { open: false, serverId: null }, actionError: null });
}

export async function installExtension(slug: string): Promise<void> {
  const key = `install:${slug}`;
  addPending(key);
  store.setState({ actionError: null, actionNotice: null });
  try {
    const result = await invoke<{ extension: ExtensionRecord }>(EXTENSIONS_RPC.install, { slug });
    applyExtensionRecord(result.extension);
    store.setState({ actionNotice: `Installed ${result.extension.name}.` });
  } catch (err) {
    store.setState({ actionError: rpcErrorMessage(err) });
  } finally {
    removePending(key);
  }
}

export async function uninstallExtension(slug: string): Promise<void> {
  const key = `uninstall:${slug}`;
  addPending(key);
  store.setState({ actionError: null, actionNotice: null });
  try {
    const result = await invoke<{ extension: ExtensionRecord }>(EXTENSIONS_RPC.uninstall, { slug });
    applyExtensionRecord(result.extension);
    store.setState({ actionNotice: `Uninstalled ${result.extension.name}.` });
  } catch (err) {
    store.setState({ actionError: rpcErrorMessage(err) });
  } finally {
    removePending(key);
  }
}

export async function setExtensionEnabled(slug: string, enabled: boolean): Promise<void> {
  const key = `toggle:${slug}`;
  addPending(key);
  store.setState({ actionError: null, actionNotice: null });
  try {
    const result = await invoke<{ extension: ExtensionRecord }>(EXTENSIONS_RPC.setEnabled, { slug, enabled });
    applyExtensionRecord(result.extension);
  } catch (err) {
    store.setState({ actionError: rpcErrorMessage(err) });
  } finally {
    removePending(key);
  }
}

export async function updateExtensionConfig(slug: string, config: Record<string, unknown>): Promise<boolean> {
  const key = `config:${slug}`;
  addPending(key);
  store.setState({ actionError: null, actionNotice: null });
  try {
    const result = await invoke<{ extension: ExtensionRecord }>(EXTENSIONS_RPC.updateConfig, { slug, config });
    applyExtensionRecord(result.extension);
    store.setState({ actionNotice: `Saved settings for ${result.extension.name}.` });
    return true;
  } catch (err) {
    store.setState({ actionError: rpcErrorMessage(err) });
    return false;
  } finally {
    removePending(key);
  }
}

export async function saveMcpServer(input: McpSaveServerParams): Promise<boolean> {
  const key = input.id ? `mcp-save:${input.id}` : 'mcp-save:new';
  addPending(key);
  store.setState({ actionError: null, actionNotice: null });
  try {
    const result = await invoke<McpSaveServerResult>(EXTENSIONS_RPC.mcpSaveServer, input);
    store.setState((state) => ({
      mcpServers: replaceById(state.mcpServers, result.server),
      selectedByTab: { ...state.selectedByTab, mcp: result.server.id },
      mcpEditor: { open: false, serverId: null },
      actionNotice: input.id ? `Updated ${result.server.name}.` : `Added ${result.server.name}.`,
    }));
    return true;
  } catch (err) {
    store.setState({ actionError: rpcErrorMessage(err) });
    return false;
  } finally {
    removePending(key);
  }
}

export async function removeMcpServer(id: string): Promise<boolean> {
  const key = `mcp-remove:${id}`;
  addPending(key);
  store.setState({ actionError: null, actionNotice: null });
  try {
    await invoke<{ removed: boolean }>(EXTENSIONS_RPC.mcpRemoveServer, { id });
    store.setState((state) => ({
      mcpServers: state.mcpServers.filter((server) => server.id !== id),
      selectedByTab: { ...state.selectedByTab, mcp: state.selectedByTab.mcp === id ? null : state.selectedByTab.mcp },
      actionNotice: 'Server removed.',
    }));
    return true;
  } catch (err) {
    store.setState({ actionError: rpcErrorMessage(err) });
    return false;
  } finally {
    removePending(key);
  }
}

export async function connectConnector(id: string): Promise<void> {
  const key = `connector:${id}`;
  addPending(key);
  store.setState({ actionError: null, actionNotice: null });
  try {
    const result = await invoke<{ connector: ConnectorRecord }>(EXTENSIONS_RPC.connectorsConnect, { id });
    store.setState((state) => ({
      connectors: replaceById(state.connectors, result.connector),
      actionNotice: `Connected ${result.connector.name}.`,
    }));
  } catch (err) {
    store.setState({ actionError: rpcErrorMessage(err) });
  } finally {
    removePending(key);
  }
}

export async function disconnectConnector(id: string): Promise<void> {
  const key = `connector:${id}`;
  addPending(key);
  store.setState({ actionError: null, actionNotice: null });
  try {
    const result = await invoke<{ connector: ConnectorRecord }>(EXTENSIONS_RPC.connectorsDisconnect, { id });
    store.setState((state) => ({
      connectors: replaceById(state.connectors, result.connector),
      actionNotice: `Disconnected ${result.connector.name}.`,
    }));
  } catch (err) {
    store.setState({ actionError: rpcErrorMessage(err) });
  } finally {
    removePending(key);
  }
}
