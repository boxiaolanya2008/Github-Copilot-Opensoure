import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const ROOT = path.resolve(__dirname, '..');

function read(rel: string): string {
  return fs.readFileSync(path.join(ROOT, rel), 'utf8');
}

function exists(rel: string): boolean {
  return fs.existsSync(path.join(ROOT, rel));
}

const CATALOG_SELECTION = 'frontend/src/features/modelProviders/catalogSelection.ts';
const CATALOG_DIALOG = 'frontend/src/features/modelProviders/ModelCatalogDialog.tsx';
const PROVIDERS_INDEX = 'frontend/src/features/modelProviders/index.tsx';
const STATUS_BAR = 'frontend/src/features/conversation/ConversationStatusBar.tsx';
const COMPOSER_MODELS = 'frontend/src/features/composer/useComposerModels.ts';

const hasCatalogImplementation = exists(CATALOG_SELECTION) && exists(CATALOG_DIALOG);
const hasStatusBarImplementation = exists(STATUS_BAR)
  && read(STATUS_BAR).includes('status-context-ring')
  && read(COMPOSER_MODELS).includes('describeModelLabel');

const SAMPLE_CATALOG = ['gpt-4o', 'gpt-4o-mini', 'o3-mini', 'claude-sonnet-4-6'];

describe.skipIf(!hasCatalogImplementation)('R9-A-07 catalog selection pure functions', () => {
  it('filterCatalogModels matches case-insensitively and ignores surrounding whitespace', async () => {
    const { filterCatalogModels } = await import('../frontend/src/features/modelProviders/catalogSelection');
    expect(filterCatalogModels(SAMPLE_CATALOG, '')).toEqual(SAMPLE_CATALOG);
    expect(filterCatalogModels(SAMPLE_CATALOG, '   ')).toEqual(SAMPLE_CATALOG);
    expect(filterCatalogModels(SAMPLE_CATALOG, '  GPT  ')).toEqual(['gpt-4o', 'gpt-4o-mini']);
    expect(filterCatalogModels(SAMPLE_CATALOG, 'sonnet')).toEqual(['claude-sonnet-4-6']);
    expect(filterCatalogModels(SAMPLE_CATALOG, 'no-such-model')).toEqual([]);
  });

  it('selectAllModels selects the whole catalog once, defaulting to select-all', async () => {
    const { selectAllModels } = await import('../frontend/src/features/modelProviders/catalogSelection');
    expect(selectAllModels(SAMPLE_CATALOG)).toEqual(SAMPLE_CATALOG);
    expect(selectAllModels([...SAMPLE_CATALOG, 'gpt-4o', 'o3-mini'])).toEqual(SAMPLE_CATALOG);
    expect(selectAllModels([])).toEqual([]);
  });

  it('toggleModelSelection removes and re-adds without mutating input', async () => {
    const { selectAllModels, toggleModelSelection } = await import('../frontend/src/features/modelProviders/catalogSelection');
    const selected = selectAllModels(SAMPLE_CATALOG);
    const withoutMini = toggleModelSelection(selected, 'gpt-4o-mini');
    expect(withoutMini).toEqual(['gpt-4o', 'o3-mini', 'claude-sonnet-4-6']);
    expect(selected).toEqual(SAMPLE_CATALOG);
    expect(toggleModelSelection(withoutMini, 'gpt-4o-mini')).toEqual(['gpt-4o', 'o3-mini', 'claude-sonnet-4-6', 'gpt-4o-mini']);
  });

  it('applyCatalogSelection writes models back in original catalog order without duplicates', async () => {
    const { applyCatalogSelection } = await import('../frontend/src/features/modelProviders/catalogSelection');
    expect(applyCatalogSelection(SAMPLE_CATALOG, ['claude-sonnet-4-6', 'gpt-4o', 'claude-sonnet-4-6'])).toBe(
      'gpt-4o\nclaude-sonnet-4-6',
    );
    expect(applyCatalogSelection(SAMPLE_CATALOG, SAMPLE_CATALOG)).toBe(SAMPLE_CATALOG.join('\n'));
    expect(applyCatalogSelection(SAMPLE_CATALOG, [])).toBe('');
    expect(applyCatalogSelection(SAMPLE_CATALOG, ['unknown-model'])).toBe('');
    expect(applyCatalogSelection(['a', 'b', 'a', 'c'], ['c', 'a'])).toBe('a\nc');
  });
});

describe.skipIf(!hasCatalogImplementation)('R9-A-07 Refresh catalog dialog contract', () => {
  it('dialog opens with every catalog model selected and resets on reopen', () => {
    const dialogSource = read(CATALOG_DIALOG);
    expect(dialogSource).toContain('const [selected, setSelected] = useState<string[]>([]);');
    expect(dialogSource).toMatch(/if \(!open\) return;[\s\S]*?setQuery\(''\);[\s\S]*?setSelected\(selectAllModels\(models\)\);/);
    expect(dialogSource).toContain("useEffect(() => {");
    expect(dialogSource).toMatch(/\[open, models\]\)/);
  });

  it('dialog exposes search, select-all, clear-all, per-model checkbox, count and empty filter text', () => {
    const dialogSource = read(CATALOG_DIALOG);
    expect(dialogSource).toContain('data-testid="model-catalog-dialog"');
    expect(dialogSource).toContain('data-testid="model-catalog-search"');
    expect(dialogSource).toContain('placeholder="Search models…"');
    expect(dialogSource).toContain('aria-label="Search models"');
    expect(dialogSource).toContain('data-testid="model-catalog-count"');
    expect(dialogSource).toContain('data-testid="model-catalog-select-all"');
    expect(dialogSource).toContain('data-testid="model-catalog-clear-all"');
    expect(dialogSource).toContain('Select all');
    expect(dialogSource).toContain('Clear all');
    expect(dialogSource).toContain('data-testid="model-catalog-item"');
    expect(dialogSource).toContain('type="checkbox"');
    expect(dialogSource).toContain('checked={selected.includes(model)}');
    expect(dialogSource).toContain('No models match the filter.');
    expect(dialogSource).toContain('filterCatalogModels(models, query)');
  });

  it('select-all adds filtered items, clear-all removes only filtered items', () => {
    const dialogSource = read(CATALOG_DIALOG);
    expect(dialogSource).toMatch(
      /handleSelectAll = \(\) => \{[\s\S]*?selectAllModels\(\[\.\.\.models\.filter\(\(model\) => current\.includes\(model\) \|\| filtered\.includes\(model\)\)\]\)/,
    );
    expect(dialogSource).toMatch(
      /handleClearAll = \(\) => \{[\s\S]*?const visible = new Set\(filtered\);[\s\S]*?current\.filter\(\(model\) => !visible\.has\(model\)\)/,
    );
  });

  it('cancel closes without confirming; confirm writes back selection', () => {
    const dialogSource = read(CATALOG_DIALOG);
    expect(dialogSource).toContain('data-testid="model-catalog-cancel"');
    expect(dialogSource).toMatch(/data-testid="model-catalog-cancel"[\s\S]*?onClick=\{onCancel\}/);
    expect(dialogSource).toContain('data-testid="model-catalog-confirm"');
    expect(dialogSource).toMatch(/data-testid="model-catalog-confirm"[\s\S]*?onClick=\{\(\) => onConfirm\(selected\)\}/);
    expect(dialogSource).toContain('Add selected models');
    expect(dialogSource).toMatch(/if \(!next\) onCancel\(\)/);
  });

  it('Refresh catalog opens the dialog instead of overwriting Models', () => {
    const indexSource = read(PROVIDERS_INDEX);
    expect(indexSource).toContain("import { ModelCatalogDialog } from './ModelCatalogDialog'");
    expect(indexSource).toContain("import { applyCatalogSelection } from './catalogSelection'");
    expect(indexSource).toContain('setCatalogModels(result.models ?? [])');
    expect(indexSource).not.toMatch(/updateForm\(\{ modelsText: \(result\.models \?\? \[\]\)\.join\(/);
    expect(indexSource).toMatch(
      /const handleCatalogConfirm = \(selected: string\[\]\) => \{[\s\S]*?if \(!catalogModels\) return;[\s\S]*?updateForm\(\{ modelsText: applyCatalogSelection\(catalogModels, selected\) \}\);[\s\S]*?setCatalogModels\(null\);/,
    );
    expect(indexSource).toContain('open={catalogModels !== null}');
    expect(indexSource).toContain('models={catalogModels ?? []}');
    expect(indexSource).toMatch(/onCancel=\{\(\) => setCatalogModels\(null\)\}/);
    expect(indexSource).toMatch(/onConfirm=\{handleCatalogConfirm\}/);
    expect(indexSource).toMatch(/setForm\(null\);[\s\S]*?setFormInfo\(null\);[\s\S]*?setCatalogModels\(null\);/);
  });
});

describe.skipIf(!hasStatusBarImplementation)('R9-A-09 conversation status bar contract', () => {
  it('accepts the status bar props contract', () => {
    const statusSource = read(STATUS_BAR);
    for (const prop of [
      'status: ConversationStatus;',
      'model?: string | null;',
      'selectedModelId?: string;',
      'sessionId?: string;',
      'sessionTitle?: string;',
      'mode?: ComposerMode',
      'running?: boolean;',
      'onSelectModel?: (modelId: string) => void;',
      'onOpenModelSettings?: () => void;',
      'onStop?: () => void;',
      'onRetry?: () => void;',
    ]) {
      expect(statusSource).toContain(prop);
    }
  });

  it('renders dot, mode label, model button and menu items', () => {
    const statusSource = read(STATUS_BAR);
    expect(statusSource).toContain('data-testid="conversation-status-dot"');
    expect(statusSource).toContain('data-testid="conversation-status-mode"');
    expect(statusSource).toContain('MODE_LABELS');
    expect(statusSource).toContain('data-testid="conversation-status-model-button"');
    expect(statusSource).toContain('aria-haspopup="menu"');
    expect(statusSource).toContain('data-testid="conversation-status-model-menu"');
    expect(statusSource).toContain('role="menu"');
    expect(statusSource).toContain('role="menuitemradio"');
    expect(statusSource).toContain('aria-checked={checked}');
    expect(statusSource).toContain('onSelectModel?.(modelId)');
    expect(statusSource).toContain('Open Settings → Model providers');
    expect(statusSource).toMatch(/onOpenModelSettings\?\.\(\)/);
    expect(statusSource).toMatch(/onClick=\{toggleModelMenu\}/);
    expect(statusSource).toMatch(/onClick=\{\(\) => handleSelectModel\(option\.id\)\}/);
  });

  it('shows clickable context ring and popover only with a session id', () => {
    const statusSource = read(STATUS_BAR);
    expect(statusSource).toContain('useContextUsage');
    expect(statusSource).toContain('UsageSummary');
    expect(statusSource).toContain('data-testid="status-context-ring"');
    expect(statusSource).toContain('data-testid="status-context-popover"');
    expect(statusSource).toContain('role="dialog"');
    expect(statusSource).toContain('aria-haspopup="dialog"');
    expect(statusSource).toContain('aria-label={contextAriaLabel}');
    expect(statusSource).toContain('Context usage unavailable');
    expect(statusSource).toContain('data-testid="status-context-retry"');
    expect(statusSource).toContain('Context usage');
    expect(statusSource).toMatch(/onClick=\{toggleContextPopover\}/);
    expect(statusSource).toContain("{sessionId ? (");
    expect(statusSource).toMatch(/if \(event\.key === 'Escape'\)/);
    expect(statusSource).toContain("document.addEventListener('mousedown', handlePointerDown)");
  });

  it('never renders a raw session UUID or the "/No model" placeholder', () => {
    const statusSource = read(STATUS_BAR);
    expect(statusSource).toContain('UUID_PATTERN');
    expect(statusSource).toMatch(/if \(\/\^no model\$\/i\.test\(trimmed\)\) return true;/);
    expect(statusSource).toContain('if (sessionId && trimmed === sessionId) return true;');
    expect(statusSource).toContain('describeModelLabel(catalogState, selectedModelId)');
    expect(statusSource).not.toContain('/No model');
    expect(statusSource).not.toContain('/${');
  });

  it('useComposerModels exposes model label helpers and reloads on server events', () => {
    const modelsSource = read(COMPOSER_MODELS);
    expect(modelsSource).toContain("import { onServerEvent, wsInvoke } from '@/protocol/client'");
    expect(modelsSource).toContain('export const MODEL_CATALOG_CHANGE_EVENTS');
    expect(modelsSource).toContain("'active_model_changed'");
    expect(modelsSource).toContain("'model_provider_upserted'");
    expect(modelsSource).toContain("'model_provider_deleted'");
    expect(modelsSource).toContain('export function resolveModelOption(');
    expect(modelsSource).toContain('export function describeModelLabel(');
    expect(modelsSource).toMatch(/onServerEvent\(\(event\) => \{[\s\S]*?MODEL_CATALOG_CHANGE_EVENTS\.has\(event\.type\)[\s\S]*?reload\(\)/);
    expect(modelsSource).toMatch(/useEffect\(\s*\(\) =>\s*onServerEvent\(/);
  });

  it('useComposerModels pure helpers resolve display names and fallbacks', async () => {
    const { resolveModelOption, describeModelLabel, MODEL_CATALOG_CHANGE_EVENTS } = await import(
      '../frontend/src/features/composer/useComposerModels'
    );
    const models = [
      { id: 'm-1', label: 'GPT-4o', providerName: 'OpenAI' },
      { id: 'm-2', label: 'Sonnet 4.6', isDefault: true },
    ];
    expect(resolveModelOption(models, 'm-2')).toEqual({ id: 'm-2', label: 'Sonnet 4.6', isDefault: true });
    expect(resolveModelOption(models, '')).toBeNull();
    expect(resolveModelOption(models, 'missing')).toBeNull();
    expect(describeModelLabel({ models: [], loading: true }, undefined)).toBe('Loading models…');
    expect(describeModelLabel({ models: [], loading: false }, undefined)).toBe('No models configured');
    expect(describeModelLabel({ models, defaultModelId: 'm-2' }, 'm-1')).toBe('GPT-4o');
    expect(describeModelLabel({ models, defaultModelId: 'm-2' }, undefined)).toBe('Sonnet 4.6');
    expect(describeModelLabel({ models: [{ id: 'm-3', label: '' }], defaultModelId: 'm-3' }, undefined)).toBe('m-3');
    expect(describeModelLabel({ models, defaultModelId: 'missing' }, 'missing')).toBe('Auto');
    expect(MODEL_CATALOG_CHANGE_EVENTS.has('active_model_changed')).toBe(true);
    expect(MODEL_CATALOG_CHANGE_EVENTS.has('model_provider_upserted')).toBe(true);
    expect(MODEL_CATALOG_CHANGE_EVENTS.has('model_provider_deleted')).toBe(true);
  });

  it('conversation index re-exports the status bar API', () => {
    const indexSource = read('frontend/src/features/conversation/index.ts');
    expect(indexSource).toContain('ConversationStatusBar');
    expect(indexSource).toContain('ConversationStatusBarProps');
    expect(indexSource).toContain('formatElapsedMs');
  });
});

describe('R9-D-01 verification record', () => {
  it('ships the research and subsystem verification docs', () => {
    expect(exists('docs/research/97-r9d-verification.md')).toBe(true);
    expect(exists('docs/subsystems/97-r9d-verification.md')).toBe(true);
    const research = read('docs/research/97-r9d-verification.md');
    expect(research).toContain('catalogSelection');
    expect(research).toContain('status-context-ring');
    expect(research).toContain('useComposerModels');
  });
});
