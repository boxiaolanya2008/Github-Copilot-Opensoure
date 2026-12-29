import { useEffect, useMemo } from 'react';
import {
  EXTENSION_FILTERS,
  EXTENSION_SECTION_ORDER,
  EXTENSION_TYPE_DESCRIPTIONS,
  EXTENSION_TYPE_EMPTY_MESSAGES,
  EXTENSION_TYPE_LABELS,
  filterLabel,
  filterMatchesType,
  matchesExtensionQuery,
  type ExtensionFilter,
  type ExtensionItem,
  type ExtensionType,
} from '@shared/domain/extensions';
import {
  bindExtensionEvents,
  extensionSelectors,
  extensionStore,
  loadExtensions,
  removeExtensionEntry,
  removeMcpServer,
  saveExtensionEntry,
  saveMcpServer,
  toggleItem,
  useExtensionStore,
} from '@/stores/extensionStore';
import { searchAriaLabel, searchPlaceholder } from './constants';
import { ExtensionEntryDialog } from './ExtensionEntryDialog';
import { ExtensionRow } from './ExtensionRow';
import { ItemDetailsDialog } from './ItemDetailsDialog';
import { MarketplaceSearch } from './MarketplaceSearch';
import { McpServerDialog } from './McpServerDialog';
import { PopoverMenu, type PopoverAction } from './PopoverMenu';

function SectionHeader({
  id,
  label,
  description,
  count,
  action,
}: {
  id: string;
  label: string;
  description: string;
  count?: number;
  action?: { label: string; onClick: () => void };
}) {
  return (
    <div className="flex items-start justify-between gap-3 border-b border-muted pb-3">
      <div className="min-w-0 flex-1">
        <h2 id={id} className="flex items-center gap-2 text-title-small font-semibold text-default">
          <span>{label}</span>
          {count !== undefined ? <span className="text-caption font-normal text-muted">{count}</span> : null}
        </h2>
        <p className="mt-0.5 text-body-small text-muted">{description}</p>
      </div>
      {action ? (
        <button
          type="button"
          onClick={action.onClick}
          className="inline-flex h-7 shrink-0 items-center rounded-medium border border-default bg-button-default-rest px-2.5 text-body-small font-medium text-default hover:bg-button-default-hover"
        >
          {action.label}
        </button>
      ) : null}
    </div>
  );
}

export function ExtensionsView() {
  const items = useExtensionStore(extensionSelectors.items);
  const pending = useExtensionStore(extensionSelectors.pending);
  const filter = useExtensionStore(extensionSelectors.filter);
  const searchQuery = useExtensionStore(extensionSelectors.searchQuery);
  const dialog = useExtensionStore(extensionSelectors.dialog);
  const status = useExtensionStore(extensionSelectors.status);
  const error = useExtensionStore(extensionSelectors.error);
  const actionError = useExtensionStore(extensionSelectors.actionError);
  const connectorNote = useExtensionStore(extensionSelectors.connectorNote);

  useEffect(() => {
    const unbind = bindExtensionEvents();
    if (extensionStore.getState().status === 'idle') void loadExtensions();
    return () => {
      unbind();
    };
  }, []);

  const queryActive = searchQuery.trim().length > 0;

  const filteredItems = useMemo(
    () => items.filter((item) => filterMatchesType(item, filter) && matchesExtensionQuery(item, searchQuery)),
    [items, filter, searchQuery],
  );

  const grouped = useMemo(() => {
    const map = new Map<ExtensionType, ExtensionItem[]>();
    for (const type of EXTENSION_SECTION_ORDER) map.set(type, []);
    for (const item of filteredItems) {
      const bucket = map.get(item.type);
      if (bucket) bucket.push(item);
    }
    return map;
  }, [filteredItems]);

  const counts = useMemo(() => {
    const base: Record<ExtensionType, number> = { mcp: 0, skill: 0, extension: 0, connector: 0 };
    for (const item of items) base[item.type] += 1;
    return base;
  }, [items]);

  const totalItems = items.length;
  const visibleTypes = EXTENSION_SECTION_ORDER.filter((type) => filter === 'all' || type === filter);

  const setFilter = (next: ExtensionFilter) => {
    extensionStore.setState({ filter: next });
  };

  const openDialog = (next: NonNullable<typeof dialog>) => extensionStore.setState({ dialog: next, actionError: null });
  const closeDialog = () => extensionStore.setState({ dialog: null, actionError: null });

  const handleToggle = (item: ExtensionItem, enabled: boolean) => {
    void toggleItem(item, enabled);
  };

  const handleEdit = (item: ExtensionItem) => {
    if (item.type === 'mcp') openDialog({ kind: 'edit-mcp', itemId: item.id });
    else if (item.type === 'extension') openDialog({ kind: 'edit-entry', itemId: item.id });
  };

  const handleDetails = (item: ExtensionItem) => openDialog({ kind: 'details', itemId: item.id });

  const handleRemove = (item: ExtensionItem) => {
    if (item.type === 'mcp') void removeMcpServer(item);
    else if (item.type === 'extension') void removeExtensionEntry(item);
  };

  const handleSubmitMcp = (params: { id?: string; name: string; config: Parameters<typeof saveMcpServer>[0]['config'] }) =>
    saveMcpServer(params);

  const handleSubmitEntry = (params: Parameters<typeof saveExtensionEntry>[0]) => saveExtensionEntry(params);

  const dialogItem =
    dialog && (dialog.kind === 'edit-mcp' || dialog.kind === 'edit-entry' || dialog.kind === 'details')
      ? items.find((item) => item.id === dialog.itemId) ?? null
      : null;

  const addActions: PopoverAction[] = [
    { key: 'mcp', label: 'Add MCP server…', onClick: () => openDialog({ kind: 'add-mcp' }) },
    { key: 'extension', label: 'Add extension…', onClick: () => openDialog({ kind: 'add-entry' }) },
  ];

  const retryLoad = () => {
    extensionStore.setState({ status: 'idle' });
    void loadExtensions();
  };

  const showMarketplace = filter === 'all' || filter === 'extension';

  return (
    <div className="@container flex h-full min-h-0 flex-col overflow-hidden bg-default">
      <header className="flex shrink-0 flex-col gap-3 border-b border-muted px-6 py-4" data-customize-header="">
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="text-title-medium font-semibold text-default">Customize</h1>
          <div
            role="tablist"
            aria-label="Customize filters"
            data-customize-category-tabs-root=""
            className="flex min-w-0 flex-1 flex-wrap items-center gap-1"
          >
            {EXTENSION_FILTERS.map((entry) => (
              <button
                key={entry.id}
                type="button"
                role="tab"
                aria-selected={filter === entry.id}
                onClick={() => setFilter(entry.id)}
                className={`inline-flex h-7 items-center rounded-medium px-2.5 text-body-ui font-medium focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-focus-default ${
                  filter === entry.id ? 'bg-neutral-muted text-default' : 'text-muted hover:text-default'
                }`}
              >
                {entry.label}
              </button>
            ))}
          </div>
          <div className="flex items-center gap-2">
            <div className="relative">
              <input
                type="search"
                value={searchQuery}
                onChange={(event) => extensionStore.setState({ searchQuery: event.target.value })}
                placeholder={searchPlaceholder(filter)}
                aria-label={searchAriaLabel(filter)}
                className="h-8 w-64 rounded-medium border border-default bg-default pl-2.5 pr-7 text-body-ui text-default"
              />
              {searchQuery ? (
                <button
                  type="button"
                  aria-label="Clear search"
                  onClick={() => extensionStore.setState({ searchQuery: '' })}
                  className="absolute right-1 top-1/2 inline-flex size-5 -translate-y-1/2 items-center justify-center rounded-small text-muted hover:text-default"
                >
                  ×
                </button>
              ) : null}
            </div>
            <PopoverMenu
              label="Add"
              testId="extensions-add-menu-trigger"
              triggerClassName="inline-flex h-8 items-center gap-1 whitespace-nowrap rounded-medium bg-button-primary-rest px-2 text-body-ui font-medium text-on-emphasis hover:bg-button-primary-hover focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-focus-default"
              trigger={
                <span className="inline-flex items-center gap-1">
                  <span aria-hidden="true">＋</span>
                  <span>Add</span>
                </span>
              }
              actions={addActions}
            />
          </div>
        </div>
        {actionError ? (
          <p role="alert" className="text-body-ui text-danger" data-selectable="true">
            {actionError}
          </p>
        ) : null}
      </header>

      <div className="min-h-0 flex-1 overflow-y-auto px-6 py-4">
        {status === 'error' ? (
          <div className="flex flex-col items-center gap-3 py-16 text-center">
            <h2 className="text-title-small font-semibold text-default">Couldn’t load extensions</h2>
            <p className="text-body-ui text-muted">{error}</p>
            <button
              type="button"
              onClick={retryLoad}
              className="inline-flex h-8 items-center rounded-medium border border-default bg-button-default-rest px-3 text-body-ui font-medium text-default hover:bg-button-default-hover"
            >
              Retry
            </button>
          </div>
        ) : status === 'loading' && items.length === 0 ? (
          <p className="py-8 text-center text-body-ui text-muted">Loading extensions…</p>
        ) : (
          <div className="flex flex-col gap-9">
            {totalItems === 0 && !queryActive ? (
              <div className="flex flex-col items-center gap-3 py-10 text-center">
                <span className="flex size-12 items-center justify-center rounded-full bg-neutral-muted text-muted">
                  <span aria-hidden="true">＋</span>
                </span>
                <div>
                  <p className="text-body-ui font-medium text-default">Nothing configured yet</p>
                  <p className="mt-1 text-caption text-muted">
                    Add an MCP server or an extension, or place a SKILL.md in ~/.copilot/skills or .github/skills.
                  </p>
                </div>
                <div className="mt-2 flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => openDialog({ kind: 'add-mcp' })}
                    className="inline-flex h-8 items-center rounded-medium bg-button-primary-rest px-3 text-body-ui font-medium text-on-emphasis hover:bg-button-primary-hover"
                  >
                    Add MCP server
                  </button>
                  <button
                    type="button"
                    onClick={() => openDialog({ kind: 'add-entry' })}
                    className="inline-flex h-8 items-center rounded-medium border border-default bg-button-default-rest px-3 text-body-ui font-medium text-default hover:bg-button-default-hover"
                  >
                    Add extension
                  </button>
                </div>
              </div>
            ) : null}

            {queryActive && filteredItems.length === 0 ? (
              <div className="flex flex-col items-center gap-3 py-8 text-center">
                <h3 className="text-body-ui font-medium text-default">No results</h3>
                <p className="text-body-ui text-muted">Nothing in {filterLabel(filter).toLowerCase()} matches “{searchQuery.trim()}”.</p>
                <button
                  type="button"
                  onClick={() => extensionStore.setState({ searchQuery: '' })}
                  className="inline-flex h-7 items-center rounded-medium border border-default px-2.5 text-body-small font-medium text-default"
                >
                  Clear search
                </button>
              </div>
            ) : (
              visibleTypes.map((type) => {
                const sectionItems = grouped.get(type) ?? [];
                const addAction =
                  type === 'mcp'
                    ? { label: 'Add MCP server', onClick: () => openDialog({ kind: 'add-mcp' }) }
                    : type === 'extension'
                      ? { label: 'Add extension', onClick: () => openDialog({ kind: 'add-entry' }) }
                      : undefined;
                const headingId = `extensions-${type}-heading`;
                return (
                  <section key={type} className="flex flex-col" aria-labelledby={headingId}>
                    <SectionHeader
                      id={headingId}
                      label={EXTENSION_TYPE_LABELS[type]}
                      description={EXTENSION_TYPE_DESCRIPTIONS[type]}
                      count={sectionItems.length > 0 ? sectionItems.length : undefined}
                      action={addAction}
                    />
                    {sectionItems.length > 0 ? (
                      <ul role="list" aria-labelledby={headingId} className="divide-y divide-muted rounded-medium border border-muted">
                        {sectionItems.map((item) => (
                          <ExtensionRow
                            key={item.id}
                            item={item}
                            pending={pending}
                            onToggle={handleToggle}
                            onEdit={handleEdit}
                            onDetails={handleDetails}
                            onRemove={handleRemove}
                          />
                        ))}
                      </ul>
                    ) : (
                      <div className="flex flex-col items-center gap-3 py-8 text-center">
                        <p className="text-body-ui text-muted">
                          {type === 'connector' ? connectorNote : EXTENSION_TYPE_EMPTY_MESSAGES[type]}
                        </p>
                        {addAction && totalItems > 0 ? (
                          <button
                            type="button"
                            onClick={addAction.onClick}
                            className="inline-flex h-7 items-center rounded-medium border border-default bg-button-default-rest px-2.5 text-body-small font-medium text-default hover:bg-button-default-hover"
                          >
                            {addAction.label}
                          </button>
                        ) : null}
                      </div>
                    )}
                  </section>
                );
              })
            )}

            {showMarketplace ? <MarketplaceSearch /> : null}
          </div>
        )}
      </div>

      <footer
        className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t border-muted px-6 py-2 text-caption text-muted"
        data-extensions-footer=""
      >
        <span>
          {counts.mcp} MCP servers · {counts.skill} skills · {counts.extension} extensions · {counts.connector} connectors
        </span>
        <span>
          {totalItems === 0
            ? 'Not configured — add an MCP server, extension, or SKILL.md to get started.'
            : 'Connectors not configured.'}
        </span>
      </footer>

      {dialog?.kind === 'add-mcp' ? (
        <McpServerDialog item={null} onSubmit={handleSubmitMcp} onClose={closeDialog} />
      ) : null}
      {dialog?.kind === 'edit-mcp' && dialogItem ? (
        <McpServerDialog item={dialogItem} onSubmit={handleSubmitMcp} onClose={closeDialog} />
      ) : null}
      {dialog?.kind === 'add-entry' ? (
        <ExtensionEntryDialog item={null} prefill={dialog.prefill} onSubmit={handleSubmitEntry} onClose={closeDialog} />
      ) : null}
      {dialog?.kind === 'edit-entry' && dialogItem ? (
        <ExtensionEntryDialog item={dialogItem} onSubmit={handleSubmitEntry} onClose={closeDialog} />
      ) : null}
      {dialog?.kind === 'details' && dialogItem ? (
        <ItemDetailsDialog
          item={dialogItem}
          busyLabel={pending[dialogItem.id]}
          onClose={closeDialog}
          onToggle={handleToggle}
          onEdit={handleEdit}
          onRemove={handleRemove}
        />
      ) : null}
    </div>
  );
}
