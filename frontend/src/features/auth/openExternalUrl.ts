interface TauriInvokeWindow extends Window {
  __TAURI__?: { core?: { invoke?: (command: string, args?: Record<string, unknown>) => Promise<unknown> } };
}

export async function openExternalUrl(url: string): Promise<boolean> {
  const invoke = (window as TauriInvokeWindow).__TAURI__?.core?.invoke;
  if (invoke) {
    await invoke('plugin:opener|open_url', { url });
    return true;
  }
  window.open(url, '_blank', 'noopener,noreferrer');
  return true;
}
