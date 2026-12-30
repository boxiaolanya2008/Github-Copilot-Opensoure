import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  applyCatalogSelection,
  filterCatalogModels,
  selectAllModels,
  toggleModelSelection,
} from '../frontend/src/features/modelProviders/catalogSelection';

const ROOT = path.resolve(__dirname, '..');

function read(rel: string): string {
  return fs.readFileSync(path.join(ROOT, rel), 'utf8');
}

const CATALOG = ['gpt-4o', 'gpt-4o-mini', 'o3-mini', 'claude-sonnet-4-6'];

describe('catalog selection helpers', () => {
  it('defaults to selecting every catalog model', () => {
    expect(selectAllModels(CATALOG)).toEqual(CATALOG);
    expect(selectAllModels([...CATALOG, 'gpt-4o'])).toEqual(CATALOG);
  });

  it('filters models case-insensitively and ignores whitespace', () => {
    expect(filterCatalogModels(CATALOG, '')).toEqual(CATALOG);
    expect(filterCatalogModels(CATALOG, '  ')).toEqual(CATALOG);
    expect(filterCatalogModels(CATALOG, 'GPT')).toEqual(['gpt-4o', 'gpt-4o-mini']);
    expect(filterCatalogModels(CATALOG, 'sonnet')).toEqual(['claude-sonnet-4-6']);
    expect(filterCatalogModels(CATALOG, 'missing')).toEqual([]);
  });

  it('toggles a single model without mutating the input', () => {
    const initial = selectAllModels(CATALOG);
    const toggledOff = toggleModelSelection(initial, 'o3-mini');
    expect(toggledOff).toEqual(['gpt-4o', 'gpt-4o-mini', 'claude-sonnet-4-6']);
    expect(initial).toEqual(CATALOG);
    const toggledOn = toggleModelSelection(toggledOff, 'o3-mini');
    expect(toggledOn).toEqual(['gpt-4o', 'gpt-4o-mini', 'claude-sonnet-4-6', 'o3-mini']);
  });

  it('writes selected models in catalog order and removes duplicates', () => {
    expect(applyCatalogSelection(CATALOG, ['claude-sonnet-4-6', 'gpt-4o', 'claude-sonnet-4-6'])).toBe(
      'gpt-4o\nclaude-sonnet-4-6',
    );
    expect(applyCatalogSelection(['a', 'b', 'a', 'c'], ['c', 'a', 'a'])).toBe('a\nc');
    expect(applyCatalogSelection(CATALOG, ['unknown-model'])).toBe('');
    expect(applyCatalogSelection(CATALOG, [])).toBe('');
  });
});

describe('model provider form alignment and catalog dialog contract', () => {
  const indexSource = read('frontend/src/features/modelProviders/index.tsx');
  const dialogSource = read('frontend/src/features/modelProviders/ModelCatalogDialog.tsx');

  it('aligns the display name and provider fields in the form grid', () => {
    expect(indexSource).toContain('grid grid-cols-1 gap-x-4 gap-y-3 @md:grid-cols-2 @md:items-start');
    expect(indexSource).toMatch(/flex min-w-0 flex-col gap-1[\s\S]*?label htmlFor="model-provider-name" className="flex h-5 items-center text-body-small font-medium text-default"/);
    expect(indexSource).toMatch(/flex min-w-0 flex-col gap-1[\s\S]*?label htmlFor="model-provider-kind" className="flex h-5 items-center text-body-small font-medium text-default"/);
    expect(indexSource).toContain('data-testid="model-provider-name-input"');
    expect(indexSource).toContain('data-testid="model-provider-field-kind"');
    expect(indexSource).toMatch(/id="model-provider-name"[\s\S]*?className="h-8 w-full/);
    expect(indexSource).toContain('data-testid="model-provider-kind-description"');
    const gridEnd = indexSource.indexOf('model-provider-kind-description');
    expect(gridEnd).toBeGreaterThan(indexSource.indexOf('@md:grid-cols-2 @md:items-start'));
    expect(indexSource).toContain('LLM_PROVIDER_DESCRIPTIONS[form.kind]');
  });

  it('opens the catalog dialog instead of overwriting modelsText directly', () => {
    expect(indexSource).toContain("import { ModelCatalogDialog } from './ModelCatalogDialog'");
    expect(indexSource).toContain('setCatalogModels(result.models ?? [])');
    expect(indexSource).not.toContain("updateForm({ modelsText: (result.models ?? []).join('\\n') })");
    expect(indexSource).toContain('applyCatalogSelection(catalogModels, selected)');
  });

  it('exposes the dialog test ids, copy and selection behavior', () => {
    expect(dialogSource).toContain('data-testid="model-catalog-dialog"');
    expect(dialogSource).toContain('placeholder="Search models…"');
    expect(dialogSource).toContain('data-testid="model-catalog-search"');
    expect(dialogSource).toContain('data-testid="model-catalog-select-all"');
    expect(dialogSource).toContain('data-testid="model-catalog-clear-all"');
    expect(dialogSource).toContain('data-testid="model-catalog-item"');
    expect(dialogSource).toContain('data-testid="model-catalog-count"');
    expect(dialogSource).toContain('data-testid="model-catalog-cancel"');
    expect(dialogSource).toContain('data-testid="model-catalog-confirm"');
    expect(dialogSource).toContain('Select all');
    expect(dialogSource).toContain('Clear all');
    expect(dialogSource).toContain('No models match the filter.');
    expect(dialogSource).toContain('Add selected models');
    expect(dialogSource).toContain('Cancel');
    expect(dialogSource).toContain('selectAllModels(models)');
    expect(dialogSource).toContain('filterCatalogModels(models, query)');
  });

  it('registers the subsystem documentation', () => {
    expect(read('docs/research/94-model-providers.md')).toContain('ModelCatalogDialog');
    expect(read('docs/subsystems/94-model-providers.md')).toContain('model-catalog-dialog');
  });
});
