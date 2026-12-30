export function filterCatalogModels(models: readonly string[], query: string): string[] {
  const needle = query.trim().toLowerCase();
  if (!needle) return [...models];
  return models.filter((model) => model.toLowerCase().includes(needle));
}

export function selectAllModels(models: readonly string[]): string[] {
  return Array.from(new Set(models));
}

export function toggleModelSelection(selected: readonly string[], model: string): string[] {
  return selected.includes(model) ? selected.filter((item) => item !== model) : [...selected, model];
}

export function applyCatalogSelection(catalog: readonly string[], selected: readonly string[]): string {
  const chosen = new Set(selected);
  const ordered: string[] = [];
  const seen = new Set<string>();
  for (const model of catalog) {
    if (!chosen.has(model) || seen.has(model)) continue;
    seen.add(model);
    ordered.push(model);
  }
  return ordered.join('\n');
}
