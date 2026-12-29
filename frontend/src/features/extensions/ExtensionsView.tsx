import { useEffect, useMemo } from 'react';
import {
  CUSTOMIZE_FILTERS,
  CUSTOMIZE_SURFACES,
  CUSTOMIZE_SURFACE_LABELS,
  EXTENSION_CATEGORY_CONFIG,
  EXTENSION_COMMANDS,
  FEATURED_CATEGORY_CONFIG,
  FEATURED_EDITOR_PICKS,
  FEATURED_ITEMS,
  FILTER_TO_EXTENSION_TYPE,
  filterMatchesExtension,
  searchLabelForFilter,
  type CustomizeFilter,
  type CustomizeSurface,
  type ExtensionItem,
  type ExtensionType,
  type FeaturedItem,
} from '@shared/domain/extensions';
import { wsInvoke } from '@/protocol/client';
import {
  addMarketplace,
  bindExtensionEvents,
  connectConnector,
  deleteSkill,
  disconnectConnector,
  extensionSelectors,
  extensionStore,
  installExtension,
  installPlugin,
  loadExtensions,
  refreshMcpServers,
  removeMarketplace,
  removeMcpServer,
  saveMcpServer,
  setExtensionEnabled,
  setPluginsEnabled,
  setSkillEnabled,
  uninstallExtension,
  useExtensionStore,
} from '@/stores/extensionStore';
import { EXTENSION_SECTION_ORDER, searchAriaLabel, searchPlaceholder } from './constants';
import { ExtensionRow } from './ExtensionRow';
import { FeaturedSection } from './FeaturedSection';
import { ItemDetailsDialog } from './ItemDetailsDialog';
import { McpServerDialog } from './McpServerDialog';
import { AddMarketplaceDialog, InstallPluginDialog, ManageMarketplacesDialog } from './MarketplaceDialogs';
import { PopoverMenu, type PopoverAction } from './PopoverMenu';

function matchesQuery(item: ExtensionItem, query: string): boolean {
  const needle = query.trim().toLowerCase();
  if (!needle) return true;
  const haystack = [item.name, item.rawName, item.description, item.secondaryLabel ?? '', ...(item.tags ?? []), ...(item.categories ?? [])]
    .join(' ')
    .toLowerCase();
  return needle.split(/\s+/).every((term) => haystack.includes(term));
}

function sectionBrowseLabel(type: ExtensionType): string {
  if (type === 'mcp') return 'Add server';
  if (type === 'plugin') return 'Browse plugins';
  if (type === 'skill') return 'Browse skills';
  if (type === 'canvas') return 'Browse canvas extensions';
  if (type === 'agent-extension') return 'Browse extensions';
  return 'Browse';
}

function SectionHeader({
  id,
  label,
  description,
  learnMoreUrl,
  count,
  action,
}: {
  id: string;
  label: string;
  description: string;
  learnMoreUrl?: string;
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
        <p className="mt-0.5 text-body-small text-muted">
          {description}
          {learnMoreUrl ? (
            <>
              {' '}
              <a
                href={learnMoreUrl}
                target="_blank"
                rel="noreferrer"
                aria-label="Learn more. Opens in a new browser tab."
                className="inline-flex items-center gap-0.5 text-link hover:underline"
              >
                Learn more
              </a>
            </>
          ) : null}
        </p>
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

function ItemSection({
  type,
  items,
  filtering,
  pending,
  onInstall,
  onUninstall,
  onToggle,
  onEdit,
  onDetails,
  onRemove,
  onConnect,
  onDisconnect,
  onDeleteSkill,
  onBrowse,
}: {
  type: ExtensionType;
  items: ExtensionItem[];
  filtering: boolean;
  pending: Record<string, string>;
  onInstall: (item: ExtensionItem) => void;
  onUninstall: (item: ExtensionItem) => void;
  onToggle: (item: ExtensionItem, enabled: boolean) => void;
  onEdit: (item: ExtensionItem) => void;
  onDetails: (item: ExtensionItem) => void;
  onRemove: (item: ExtensionItem) => void;
  onConnect: (item: ExtensionItem) => void;
  onDisconnect: (item: ExtensionItem) => void;
  onDeleteSkill: (item: ExtensionItem) => void;
  onBrowse: (filter: CustomizeFilter) => void;
}) {
  const config = EXTENSION_CATEGORY_CONFIG[type];
  const headingId = `installed-${type}-heading`;
  if (filtering && items.length === 0) return null;
  const filterId: CustomizeFilter =
    (Object.entries(FILTER_TO_EXTENSION_TYPE).find(([, value]) => value === type)?.[0] as CustomizeFilter | undefined) ?? 'all';
  const browseAction =
    type === 'connector'
      ? undefined
      : {
          label: sectionBrowseLabel(type),
          onClick: () => onBrowse(filterId),
        };
  return (
    <section className="flex flex-col" aria-labelledby={headingId}>
      <SectionHeader
        id={headingId}
        label={config.label}
        description={config.description}
        learnMoreUrl={config.learnMoreUrl}
        count={items.length > 0 ? items.length : undefined}
        action={items.length === 0 ? undefined : browseAction}
      />
      {items.length > 0 ? (
        <ul role="list" aria-labelledby={headingId} className="divide-y divide-muted rounded-medium border border-muted">
          {items.map((item) => (
            <ExtensionRow
              key={item.id}
              item={item}
              pending={pending}
              onInstall={onInstall}
              onUninstall={onUninstall}
              onToggle={onToggle}
              onEdit={onEdit}
              onDetails={onDetails}
              onRemove={onRemove}
              onConnect={onConnect}
              onDisconnect={onDisconnect}
              onDeleteSkill={onDeleteSkill}
            />
          ))}
        </ul>
      ) : (
        <div className="flex flex-col items-center gap-3 py-8 text-center">
          <p className="text-body-ui text-muted">You don’t have any {config.emptyLabel} installed.</p>
          {browseAction ? (
            <button
              type="button"
              onClick={browseAction.onClick}
              className="inline-flex h-7 items-center rounded-medium border border-default bg-button-default-rest px-2.5 text-body-small font-medium text-default hover:bg-button-default-hover"
            >
              {browseAction.label}
            </button>
          ) : null}
        </div>
      )}
    </section>
  );
}

export function ExtensionsView() {
  const items = useExtensionStore(extensionSelectors.items);
  const pending = useExtensionStore(extensionSelectors.pending);
  const surface = useExtensionStore(extensionSelectors.surface);
  const filter = useExtensionStore(extensionSelectors.filter);
  const searchQuery = useExtensionStore(extensionSelectors.searchQuery);
  const dialog = useExtensionStore(extensionSelectors.dialog);
  const status = useExtensionStore(extensionSelectors.status);
  const error = useExtensionStore(extensionSelectors.error);
  const actionError = useExtensionStore(extensionSelectors.actionError);
  const marketplaces = useExtensionStore(extensionSelectors.marketplaces);
  const marketplacesError = useExtensionStore(extensionSelectors.marketplacesError);

  useEffect(() => {
    const unbind = bindExtensionEvents();
    if (extensionStore.getState().status === 'idle') void loadExtensions();
    wsInvoke(EXTENSION_COMMANDS.subscribeMcpStatus).catch(() => undefined);
    return () => {
      unbind();
    };
  }, []);

  const filterDescriptor = CUSTOMIZE_FILTERS.find((entry) => entry.id === filter) ?? CUSTOMIZE_FILTERS[0];
  const isAllTypes = filter === 'all';
  const queryActive = searchQuery.trim().length > 0;

  const surfaceScoped = useMemo(() => {
    return items.filter((item) => {
      if (surface === 'installed' && !item.installed) return false;
      if (surface === 'organization' && !item.managed) return false;
      if (!filterMatchesExtension(item, filter)) return false;
      return matchesQuery(item, searchQuery);
    });
  }, [items, surface, filter, searchQuery]);

  const grouped = useMemo(() => {
    const map = new Map<ExtensionType, ExtensionItem[]>();
    for (const type of EXTENSION_SECTION_ORDER) map.set(type, []);
    for (const item of surfaceScoped) {
      const bucket = map.get(item.type);
      if (bucket) bucket.push(item);
    }
    return map;
  }, [surfaceScoped]);

  const installedIds = useMemo(() => new Set(items.filter((item) => item.installed).map((item) => item.id)), [items]);

  const featuredItems = useMemo(() => {
    return FEATURED_ITEMS.filter((feature) => {
      if (filter !== 'all') {
        const match = FILTER_TO_EXTENSION_TYPE[filter];
        const featureCategory = feature.category === 'plugins' ? 'plugin' : feature.category === 'skills' ? 'skill' : feature.category;
        if (match !== featureCategory) return false;
      }
      if (!queryActive) return true;
      const needle = searchQuery.trim().toLowerCase();
      return (
        feature.name.toLowerCase().includes(needle) ||
        feature.description.toLowerCase().includes(needle) ||
        (feature.searchTerms ?? []).some((term) => term.toLowerCase().includes(needle)) ||
        (feature.aliases ?? []).some((alias) => alias.toLowerCase().includes(needle))
      );
    });
  }, [filter, queryActive, searchQuery]);

  const setSurface = (next: CustomizeSurface) => {
    extensionStore.setState({ surface: next, filter: 'all', selectedId: null });
  };

  const setFilter = (next: CustomizeFilter) => {
    extensionStore.setState({ filter: next });
  };

  const openAddMcp = () => extensionStore.setState({ dialog: { kind: 'add-mcp' }, actionError: null });
  const openInstallPlugin = () => extensionStore.setState({ dialog: { kind: 'install-plugin' }, actionError: null });
  const openManageMarketplaces = () => extensionStore.setState({ dialog: { kind: 'manage-marketplaces' }, actionError: null });
  const openAddMarketplace = () => extensionStore.setState({ dialog: { kind: 'add-marketplace' }, actionError: null });
  const openDetails = (item: ExtensionItem) => extensionStore.setState({ dialog: { kind: 'details', itemId: item.id }, selectedId: item.id });
  const closeDialog = () => extensionStore.setState({ dialog: null, actionError: null });

  const handleInstall = (item: ExtensionItem) => {
    void installExtension(item);
  };

  const handleUninstall = (item: ExtensionItem) => {
    void uninstallExtension(item);
  };

  const handleToggle = (item: ExtensionItem, enabled: boolean) => {
    if (item.type === 'plugin') {
      void setPluginsEnabled([item.rawName], enabled);
      return;
    }
    if (item.type === 'skill') {
      void setSkillEnabled(item, enabled);
      return;
    }
    void setExtensionEnabled(item, enabled);
  };

  const handleEdit = (item: ExtensionItem) => extensionStore.setState({ dialog: { kind: 'edit-mcp', itemId: item.id }, actionError: null });

  const handleRemove = (item: ExtensionItem) => {
    if (item.type === 'mcp') void removeMcpServer(item);
    else if (item.type === 'skill') void deleteSkill(item);
    else void uninstallExtension(item);
  };

  const handleConnect = (item: ExtensionItem) => {
    if (item.type === 'mcp') void refreshMcpServers();
    else void connectConnector(item);
  };

  const handleDisconnect = (item: ExtensionItem) => {
    void disconnectConnector(item);
  };

  const handleDeleteSkill = (item: ExtensionItem) => {
    void deleteSkill(item);
  };

  const handleBrowse = (filterId: CustomizeFilter) => {
    extensionStore.setState({ surface: 'discover', filter: filterId });
  };

  const handleFeaturedOpen = (feature: FeaturedItem) => {
    const match = items.find(
      (item) =>
        item.name === feature.name ||
        item.rawName === feature.serverName ||
        item.rawName === feature.skillName ||
        item.rawName === feature.id,
    );
    if (match) openDetails(match);
  };

  const handleFeaturedInstall = (feature: FeaturedItem) => {
    const match = items.find(
      (item) =>
        item.name === feature.name ||
        item.rawName === feature.serverName ||
        item.rawName === feature.skillName ||
        item.rawName === feature.id,
    );
    if (match && !match.installed) {
      void installExtension(match);
      return;
    }
    if (feature.install?.source) void installPlugin(feature.install.source, feature.install.marketplaceSource);
  };

  const dialogItem = dialog && (dialog.kind === 'details' || dialog.kind === 'edit-mcp') ? items.find((item) => item.id === dialog.itemId) ?? null : null;

  const renderingSections = EXTENSION_SECTION_ORDER.filter((type) => {
    if (filter === 'all') return true;
    if (type === 'connector') return filter === 'mcp-servers';
    return FILTER_TO_EXTENSION_TYPE[filter] === type;
  });

  const showFeatured = surface === 'discover' && !queryActive && featuredItems.length > 0;
  const filtering = queryActive;
  const discoverEmpty = surface === 'discover' && surfaceScoped.length === 0 && featuredItems.length === 0;
  const installedEmpty = surface === 'installed' && !queryActive && !items.some((item) => item.installed);
  const organizationEmpty = surface === 'organization' && surfaceScoped.length === 0;

  const filterActions: PopoverAction[] = CUSTOMIZE_FILTERS.map((entry) => ({
    key: entry.id,
    label: filter === entry.id ? `✓ ${entry.label}` : entry.label,
    description: entry.description,
    onClick: () => setFilter(entry.id),
  }));

  const addActions: PopoverAction[] = [
    { key: 'mcp', label: 'MCP Server…', onClick: openAddMcp },
    { key: 'plugin', label: 'Plugin…', onClick: openInstallPlugin },
    { key: 'install', label: 'Install…', onClick: openInstallPlugin },
  ];

  const headerActions: PopoverAction[] = [
    { key: 'install-plugin', label: 'Install plugin…', onClick: openInstallPlugin },
    { key: 'manage-marketplaces', label: 'Manage marketplaces…', onClick: openManageMarketplaces },
  ];

  const retryLoad = () => {
    extensionStore.setState({ status: 'idle' });
    void loadExtensions();
  };

  return (
    <div className="@container flex h-full min-h-0 flex-col overflow-hidden bg-default">
      <header className="flex shrink-0 flex-col gap-3 border-b border-muted px-6 py-4" data-customize-header="">
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="text-title-medium font-semibold text-default">Customize</h1>
          <div
            role="tablist"
            aria-label="Customize sections"
            data-customize-category-tabs-root=""
            className="flex min-w-0 flex-1 flex-wrap items-center gap-1"
          >
            {CUSTOMIZE_SURFACES.map((entry) => (
              <button
                key={entry}
                type="button"
                role="tab"
                aria-selected={surface === entry}
                onClick={() => setSurface(entry)}
                className={`inline-flex h-7 items-center rounded-medium px-2.5 text-body-ui font-medium focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-focus-default ${
                  surface === entry ? 'bg-neutral-muted text-default' : 'text-muted hover:text-default'
                }`}
              >
                {CUSTOMIZE_SURFACE_LABELS[entry]}
              </button>
            ))}
          </div>
          <div className="flex items-center gap-2">
            <div className="relative">
              <input
                type="search"
                value={searchQuery}
                onChange={(event) => extensionStore.setState({ searchQuery: event.target.value })}
                placeholder={searchPlaceholder(surface, searchLabelForFilter(filter), isAllTypes, filter)}
                aria-label={searchAriaLabel(surface, searchLabelForFilter(filter), isAllTypes, filter)}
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
              label={`Filter by type: ${filterDescriptor.label}`}
              testId="customize-type-filter-trigger"
              trigger={
                <span className="inline-flex h-8 items-center gap-1 whitespace-nowrap px-2 text-body-ui font-medium text-muted">
                  {filterDescriptor.label}
                  <span aria-hidden="true">▾</span>
                </span>
              }
              triggerClassName="inline-flex items-center rounded-medium hover:bg-neutral-muted focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-focus-default"
              actions={filterActions}
            />
            <PopoverMenu
              label="Customize actions"
              trigger={<span aria-hidden="true">⋯</span>}
              actions={headerActions}
            />
            <PopoverMenu
              label="Add extension"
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
        {marketplacesError ? (
          <p role="alert" className="text-body-ui text-danger" data-selectable="true">
            {marketplacesError}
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
        ) : installedEmpty ? (
          <div className="flex flex-col items-center gap-3 py-16 text-center">
            <span className="flex size-12 items-center justify-center rounded-full bg-neutral-muted text-muted">
              <span aria-hidden="true">＋</span>
            </span>
            <div>
              <p className="text-body-ui font-medium text-default">Nothing installed</p>
              <p className="mt-1 text-caption text-muted">Browse the catalog to find MCP servers, plugins, skills, extensions, and canvases.</p>
            </div>
            <button
              type="button"
              onClick={() => extensionStore.setState({ surface: 'discover', filter: 'all' })}
              className="mt-2 inline-flex h-8 items-center rounded-medium bg-button-primary-rest px-3 text-body-ui font-medium text-on-emphasis hover:bg-button-primary-hover"
            >
              Browse catalog
            </button>
          </div>
        ) : organizationEmpty ? (
          <div className="flex flex-col items-center gap-3 py-16 text-center">
            <p className="text-body-ui text-muted">Your organization hasn’t shared any plugins.</p>
          </div>
        ) : queryActive && surfaceScoped.length === 0 && featuredItems.length === 0 ? (
          <div className="flex flex-col items-center gap-3 py-8 text-center">
            <h3 className="text-body-ui font-medium text-default">No results</h3>
            <button
              type="button"
              onClick={() => extensionStore.setState({ searchQuery: '' })}
              className="inline-flex h-7 items-center rounded-medium border border-default px-2.5 text-body-small font-medium text-default"
            >
              Clear search
            </button>
          </div>
        ) : (
          <div className="flex flex-col gap-9">
            {showFeatured ? (
              <div className="flex flex-col gap-6">
                <FeaturedSection
                  items={featuredItems.filter((item) => FEATURED_EDITOR_PICKS.includes(item.id))}
                  headingId="featured-picks-heading"
                  installedIds={installedIds}
                  onInstall={handleFeaturedInstall}
                  onOpen={handleFeaturedOpen}
                />
                {(['mcp', 'plugins', 'skills', 'canvas'] as const)
                  .filter((category) => filter === 'all' || (filter === 'mcp-servers' && category === 'mcp') || (filter === 'plugins' && category === 'plugins') || (filter === 'skills' && category === 'skills') || (filter === 'canvas' && category === 'canvas'))
                  .map((category) => {
                    const categoryItems = featuredItems.filter((item) => item.category === category);
                    if (categoryItems.length === 0) return null;
                    const config = FEATURED_CATEGORY_CONFIG[category];
                    return (
                      <FeaturedSection
                        key={category}
                        items={categoryItems}
                        headingId={`featured-${category}-heading`}
                        label={config.categoryLabel}
                        description={config.featuredDescription}
                        installedIds={installedIds}
                        onInstall={handleFeaturedInstall}
                        onOpen={handleFeaturedOpen}
                      />
                    );
                  })}
              </div>
            ) : null}

            {discoverEmpty ? (
              <div className="flex flex-col items-center gap-3 py-8 text-center">
                <p className="text-body-ui text-muted">
                  No {filterDescriptor.searchLabel} available.
                </p>
              </div>
            ) : (
              renderingSections.map((type) => {
                const sectionItems = grouped.get(type) ?? [];
                if (surface === 'discover' && sectionItems.length === 0) return null;
                if (surface === 'organization' && sectionItems.length === 0) return null;
                if (surface === 'organization') {
                  return (
                    <section key={type} className="flex flex-col" aria-labelledby={`org-${type}-heading`}>
                      <SectionHeader
                        id={`org-${type}-heading`}
                        label={EXTENSION_CATEGORY_CONFIG[type].label}
                        description={EXTENSION_CATEGORY_CONFIG[type].description}
                        learnMoreUrl={EXTENSION_CATEGORY_CONFIG[type].learnMoreUrl}
                        count={sectionItems.length || undefined}
                      />
                      <ul role="list" className="divide-y divide-muted rounded-medium border border-muted">
                        {sectionItems.map((item) => (
                          <ExtensionRow
                            key={item.id}
                            item={item}
                            pending={pending}
                            onInstall={handleInstall}
                            onUninstall={handleUninstall}
                            onToggle={handleToggle}
                            onEdit={handleEdit}
                            onDetails={openDetails}
                            onRemove={handleRemove}
                            onConnect={handleConnect}
                            onDisconnect={handleDisconnect}
                            onDeleteSkill={handleDeleteSkill}
                          />
                        ))}
                      </ul>
                    </section>
                  );
                }
                return (
                  <ItemSection
                    key={type}
                    type={type}
                    items={sectionItems}
                    filtering={filtering && surface === 'installed'}
                    pending={pending}
                    onInstall={handleInstall}
                    onUninstall={handleUninstall}
                    onToggle={handleToggle}
                    onEdit={handleEdit}
                    onDetails={openDetails}
                    onRemove={handleRemove}
                    onConnect={handleConnect}
                    onDisconnect={handleDisconnect}
                    onDeleteSkill={handleDeleteSkill}
                    onBrowse={handleBrowse}
                  />
                );
              })
            )}

            {surface === 'discover' && queryActive && surfaceScoped.length === 0 && featuredItems.length > 0 ? (
              <p className="text-body-ui text-muted">No results</p>
            ) : null}
          </div>
        )}
      </div>

      {dialog?.kind === 'add-mcp' ? (
        <McpServerDialog item={null} onSubmit={saveMcpServer} onClose={closeDialog} />
      ) : null}
      {dialog?.kind === 'edit-mcp' && dialogItem ? (
        <McpServerDialog item={dialogItem} onSubmit={saveMcpServer} onClose={closeDialog} />
      ) : null}
      {dialog?.kind === 'details' && dialogItem ? (
        <ItemDetailsDialog
          item={dialogItem}
          busyLabel={pending[dialogItem.id]}
          onClose={closeDialog}
          onInstall={handleInstall}
          onUninstall={handleUninstall}
          onToggle={handleToggle}
          onEdit={handleEdit}
          onRemove={handleRemove}
          onDeleteSkill={handleDeleteSkill}
          onConnect={handleConnect}
        />
      ) : null}
      {dialog?.kind === 'add-marketplace' ? (
        <AddMarketplaceDialog
          onAdd={(source) => addMarketplace(source)}
          onClose={closeDialog}
        />
      ) : null}
      {dialog?.kind === 'manage-marketplaces' ? (
        <ManageMarketplacesDialog
          marketplaces={marketplaces}
          onRemove={(name) => void removeMarketplace(name)}
          onAdd={openAddMarketplace}
          onClose={closeDialog}
        />
      ) : null}
      {dialog?.kind === 'install-plugin' ? (
        <InstallPluginDialog onInstall={(spec) => installPlugin(spec)} onClose={closeDialog} />
      ) : null}
    </div>
  );
}
