'use strict';

const { contextBridge, ipcRenderer } = require('electron');

const DEEP_LINK_EVENT = 'myapp://';
const DEEP_LINK_CHANNEL = 'myapp-auth';
const DEEP_LINK_STORAGE_KEY = 'myapp:auth:callback';

const listeners = new Set();
const pendingLinks = [];

function toPageUrl(url) {
  if (typeof url !== 'string' || !url.toLowerCase().startsWith('myapp://')) return null;
  return url;
}

function deliverToPage(url) {
  try {
    window.dispatchEvent(new CustomEvent(DEEP_LINK_EVENT, { detail: url }));
  } catch {
    // CustomEvent bridging is best effort across isolated worlds.
  }
  try {
    if (typeof BroadcastChannel === 'function') {
      const channel = new BroadcastChannel(DEEP_LINK_CHANNEL);
      channel.postMessage({ type: DEEP_LINK_CHANNEL, url });
      channel.close();
    }
  } catch {
    // BroadcastChannel is optional.
  }
}

function receiveDeepLink(rawUrl) {
  const url = toPageUrl(rawUrl);
  if (!url) return;
  if (listeners.size > 0) {
    for (const listener of listeners) {
      try {
        listener(url);
      } catch {
        // A failing subscriber must not break delivery to others.
      }
    }
    deliverToPage(url);
    return;
  }
  pendingLinks.push(url);
  try {
    window.localStorage.setItem(DEEP_LINK_STORAGE_KEY, url);
  } catch {
    // Storage can be unavailable; onDeepLink replay still covers late subscribers.
  }
}

function onDeepLink(callback) {
  if (typeof callback !== 'function') return () => {};
  listeners.add(callback);
  const queued = pendingLinks.splice(0);
  for (const url of queued) {
    try {
      callback(url);
    } catch {
      // Ignore subscriber errors.
    }
  }
  return () => {
    listeners.delete(callback);
  };
}

function openExternal(url) {
  return ipcRenderer.invoke('copilot:open-external', url);
}

function toggleMaximize() {
  ipcRenderer.send('copilot:window-toggle-maximize');
}

function startDragging() {
  ipcRenderer.send('copilot:window-drag');
}

function revealItem(targetPath) {
  return ipcRenderer.invoke('copilot:reveal-item', targetPath);
}

function openPath(targetPath) {
  return ipcRenderer.invoke('copilot:open-path', targetPath);
}

function checkForUpdates(options) {
  return ipcRenderer.invoke('copilot:update-check', options && typeof options === 'object' ? options : {});
}

function setUpdatePreferences(preferences) {
  return ipcRenderer.invoke('copilot:update-preferences', preferences && typeof preferences === 'object' ? preferences : {});
}

function downloadUpdate() {
  return ipcRenderer.invoke('copilot:update-download');
}

function installUpdate() {
  return ipcRenderer.invoke('copilot:update-install');
}

function getUpdateStatus() {
  return ipcRenderer.invoke('copilot:update-status');
}

function getAppVersion() {
  return ipcRenderer.invoke('copilot:app-version');
}

const updateStatusListeners = new Set();

function onUpdateStatus(callback) {
  if (typeof callback !== 'function') return () => {};
  updateStatusListeners.add(callback);
  return () => {
    updateStatusListeners.delete(callback);
  };
}

function offUpdateStatus(callback) {
  if (callback) updateStatusListeners.delete(callback);
  else updateStatusListeners.clear();
}

contextBridge.exposeInMainWorld('copilotDesktop', {
  isDesktop: true,
  platform: process.platform,
  openExternal,
  toggleMaximize,
  startDragging,
  revealItem,
  openPath,
  onDeepLink,
  getAppVersion,
  checkForUpdates,
  setUpdatePreferences,
  downloadUpdate,
  installUpdate,
  getUpdateStatus,
  onUpdateStatus,
  offUpdateStatus,
});

contextBridge.exposeInMainWorld('__COPILOT_DESKTOP_SIM__', true);

ipcRenderer.on('copilot:deep-link', (_event, url) => {
  receiveDeepLink(url);
});

ipcRenderer.on('copilot:update-status', (_event, status) => {
  for (const listener of updateStatusListeners) {
    try {
      listener(status);
    } catch {
      // A failing subscriber must not break delivery to others.
    }
  }
});

const TITLEBAR_STYLE_ID = 'copilot-desktop-titlebar-regions';
const TITLEBAR_DRAG_CSS = [
  '[data-tauri-drag-region]:not([data-tauri-drag-region="false"]){-webkit-app-region:drag}',
  '[data-tauri-drag-region="false"],',
  '[data-tauri-drag-region]:not([data-tauri-drag-region="false"]) button,',
  '[data-tauri-drag-region]:not([data-tauri-drag-region="false"]) a,',
  '[data-tauri-drag-region]:not([data-tauri-drag-region="false"]) input,',
  '[data-tauri-drag-region]:not([data-tauri-drag-region="false"]) textarea,',
  '[data-tauri-drag-region]:not([data-tauri-drag-region="false"]) select,',
  '[data-tauri-drag-region]:not([data-tauri-drag-region="false"]) label,',
  '[data-tauri-drag-region]:not([data-tauri-drag-region="false"]) [contenteditable="true"],',
  '[data-tauri-drag-region]:not([data-tauri-drag-region="false"]) [role="button"],',
  '[data-tauri-drag-region]:not([data-tauri-drag-region="false"]) [role="link"]{-webkit-app-region:no-drag}',
].join('\n');

function installNativeTitlebarRegions() {
  // Windows uses titleBarStyle:hidden with titleBarOverlay; Chromium moves and double-click-maximizes draggable regions natively.
  if (process.platform !== 'win32') return;
  if (typeof document === 'undefined' || !document.head) return;
  if (document.getElementById(TITLEBAR_STYLE_ID)) return;
  const style = document.createElement('style');
  style.id = TITLEBAR_STYLE_ID;
  style.textContent = TITLEBAR_DRAG_CSS;
  document.head.appendChild(style);
}

if (document.readyState === 'loading') {
  window.addEventListener('DOMContentLoaded', installNativeTitlebarRegions, { once: true });
} else {
  installNativeTitlebarRegions();
}

function isInteractiveTarget(target) {
  if (!(target instanceof Element)) return true;
  return Boolean(
    target.closest(
      'button, a, input, textarea, select, label, [contenteditable="true"], [role="button"], [role="link"], [data-tauri-drag-region="false"]',
    ),
  );
}

function findDragRegion(target) {
  if (!(target instanceof Element)) return null;
  const region = target.closest('[data-tauri-drag-region]');
  if (!region) return null;
  if (region.getAttribute('data-tauri-drag-region') === 'false') return null;
  return region;
}

window.addEventListener(
  'mousedown',
  (event) => {
    if (event.button !== 0 || event.defaultPrevented) return;
    if (event.detail >= 2) return;
    if (isInteractiveTarget(event.target)) return;
    if (!findDragRegion(event.target)) return;
    ipcRenderer.send('copilot:window-drag');
  },
  true,
);
