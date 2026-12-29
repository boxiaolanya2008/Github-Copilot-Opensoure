import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const PICKER_DIR = '../frontend/src/features/workspacePicker/';
const API_PATH = fileURLToPath(new URL(`${PICKER_DIR}api.ts`, import.meta.url));
const STRINGS_PATH = fileURLToPath(new URL(`${PICKER_DIR}strings.ts`, import.meta.url));
const PICKER_INDEX_PATH = fileURLToPath(new URL(`${PICKER_DIR}index.tsx`, import.meta.url));
const FOLDER_PICKER_HOOK_PATH = fileURLToPath(new URL(`${PICKER_DIR}useFolderPicker.ts`, import.meta.url));
const DIALOG_PATH = fileURLToPath(new URL(`${PICKER_DIR}WorkspacePickerDialog.tsx`, import.meta.url));
const WORKSPACES_DOMAIN_PATH = fileURLToPath(
  new URL('../shared/src/domain/workspaces.ts', import.meta.url),
);
const PR_LIST_PATH = fileURLToPath(
  new URL('../frontend/src/features/pullRequests/PullRequestListView.tsx', import.meta.url),
);
const PR_DETAIL_PATH = fileURLToPath(
  new URL('../frontend/src/features/pullRequests/PullRequestDetailView.tsx', import.meta.url),
);

function readSource(path: string): string {
  return readFileSync(path, 'utf8').replace(/\r\n/g, '\n');
}

describe('workspacePicker api native folder picker', () => {
  const api = readSource(API_PATH);
  const domain = readSource(WORKSPACES_DOMAIN_PATH);

  it('invokes the pick_local_folder command through wsInvoke', () => {
    expect(domain).toContain("'pick_local_folder'");
    expect(api).toMatch(/WORKSPACE_PICK_LOCAL_FOLDER_COMMAND|'pick_local_folder'/);
    expect(api).toMatch(/export async function pickLocalFolder\s*\(/);
    expect(api).toMatch(/wsInvoke<[\s\S]*?>\([\s\S]*?pick_local_folder|wsInvoke<[\s\S]*?>\([\s\S]*?WORKSPACE_PICK_LOCAL_FOLDER_COMMAND/);
  });

  it('normalizes {path, cancelled, error} responses', () => {
    const body = api.slice(api.indexOf('export async function pickLocalFolder'));
    expect(body).toContain('result?.path');
    expect(body).toContain('result?.cancelled');
    expect(body).toContain('result?.error');
    expect(body).toMatch(/return\s*\{[\s\S]*path[\s\S]*cancelled/);
  });

  it('exposes folder picker strings', () => {
    const strings = readSource(STRINGS_PATH);
    expect(strings).toContain('selectFolderTitle');
    expect(strings).toContain('folderPickerUnavailable');
  });
});

describe('useFolderPicker hook contract', () => {
  it('exists and exports useFolderPicker', () => {
    expect(existsSync(FOLDER_PICKER_HOOK_PATH)).toBe(true);
    const source = readSource(FOLDER_PICKER_HOOK_PATH);
    expect(source).toMatch(/export function useFolderPicker\s*\(/);
  });

  it('calls the native picker and only opens picked paths', () => {
    const source = readSource(FOLDER_PICKER_HOOK_PATH);
    expect(source).toMatch(/import\s*\{[^}]*pickLocalFolder[^}]*\}\s*from\s*['"]\.\/api['"]/);
    expect(source).toContain('pickLocalFolder(');
    expect(source).toContain('optionsRef.current.onPicked(');
    const pickStart = source.indexOf('const pickFolder');
    expect(pickStart).toBeGreaterThan(-1);
    const pickBody = source.slice(pickStart);
    const cancelIndex = pickBody.search(/cancelled\s*\|\||!result\.path/);
    const pickedIndex = pickBody.indexOf('onPicked(');
    expect(cancelIndex).toBeGreaterThan(-1);
    expect(cancelIndex).toBeLessThan(pickedIndex);
    expect(pickBody.slice(cancelIndex, pickedIndex)).toMatch(/return;/);
  });

  it('falls back to the directory browser on picker failure', () => {
    const source = readSource(FOLDER_PICKER_HOOK_PATH);
    expect(source).toContain('onFallback');
    expect(source).toContain('result.error');
    expect(source).toMatch(/catch\s*\{/);
    expect(source).toContain('folderPickerUnavailable');
    expect(source).toMatch(/busyRef\.current|if\s*\(busy\)/);
  });
});

describe('WorkspacePickerDialog modal contract', () => {
  const source = existsSync(DIALOG_PATH) ? readSource(DIALOG_PATH) : '';
  const modalSource = source.includes('<Dialog')
    ? readSource(fileURLToPath(new URL('../frontend/src/components/ui/Dialog.tsx', import.meta.url)))
    : source;

  it('exists and renders a modal dialog in a portal with Escape handling', () => {
    expect(existsSync(DIALOG_PATH)).toBe(true);
    expect(modalSource).toContain("import { createPortal } from 'react-dom'");
    expect(modalSource).toMatch(/createPortal\([\s\S]*document\.body/);
    expect(modalSource).toMatch(/role="dialog"|role='dialog'/);
    expect(modalSource).toContain('aria-modal="true"');
    expect(modalSource).toContain("event.key === 'Escape'");
    expect(source).toMatch(/export function WorkspacePickerDialog/);
  });

  it('uses the workspace picker panel with native folder picker and selection callbacks', () => {
    const pickerSource = readSource(
      fileURLToPath(new URL(`${PICKER_DIR}WorkspacePicker.tsx`, import.meta.url)),
    );
    expect(source).toMatch(/WorkspacePickerPanel|WorkspacePicker\b/);
    expect(source).toMatch(/onClose/);
    expect(source).toMatch(/onSelect/);
    expect(source).toMatch(/\bopen\b/);
    expect(pickerSource).toMatch(/pick_local_folder|pickLocalFolder|useFolderPicker/);
  });

  it('is re-exported alongside the legacy WorkspacePicker', () => {
    const index = readSource(PICKER_INDEX_PATH);
    expect(index).toContain('WorkspacePicker');
    expect(index).toContain('WorkspacePickerDialog');
  });
});

describe('Pull requests header layout regression', () => {
  function headerBlock(source: string): string {
    return /<header[\s\S]*?<\/header>/.exec(source)?.[0] ?? '';
  }

  it('keeps the PullRequestListView title inside a normal flow header without overlapping absolute icons', () => {
    const source = readSource(PR_LIST_PATH);
    const header = headerBlock(source);
    expect(header).not.toBe('');
    expect(header).toContain('Pull requests');
    expect(header).not.toMatch(/\babsolute\b/);
    expect(header).not.toMatch(/\binset-[xy0-9]|-top-|-left-|translate-x-\[-/);
    expect(header).toMatch(/flex[\s\S]*items-(center|baseline)/);
  });

  it('does not position an icon over the PullRequestDetailView heading', () => {
    const source = readSource(PR_DETAIL_PATH);
    const header = headerBlock(source);
    if (!header) return;
    const titleIndex = header.search(/<h1[\s>]/);
    expect(titleIndex).toBeGreaterThan(-1);
    expect(header).not.toMatch(/\babsolute\b/);
  });
});
