import {
  FEATURED_CATEGORY_CONFIG,
  FEATURED_SECTION,
  type FeaturedItem,
} from '@shared/domain/extensions';

interface FeaturedSectionProps {
  items: FeaturedItem[];
  headingId: string;
  label?: string;
  description?: string;
  installedIds?: Set<string>;
  onInstall: (item: FeaturedItem) => void;
  onOpen: (item: FeaturedItem) => void;
}

function FeaturedIcon({ item }: { item: FeaturedItem }) {
  const source = item.icon ?? item.heroIcon;
  if (!source) {
    return (
      <span
        aria-hidden="true"
        className="flex size-8 shrink-0 items-center justify-center rounded-medium border border-muted bg-neutral-muted text-caption font-semibold text-muted"
      >
        {item.name.slice(0, 1)}
      </span>
    );
  }
  return (
    <span aria-hidden="true" className="flex size-8 shrink-0 items-center justify-center overflow-hidden rounded-medium">
      <img src={source} alt="" loading="lazy" className="h-full w-full object-contain" />
    </span>
  );
}

export function FeaturedSection({
  items,
  headingId,
  label = FEATURED_SECTION.label,
  description = FEATURED_SECTION.description,
  installedIds,
  onInstall,
  onOpen,
}: FeaturedSectionProps) {
  if (items.length === 0) return null;
  return (
    <section className="flex flex-col gap-3" aria-labelledby={headingId}>
      <div className="flex flex-col gap-0.5">
        <h2 id={headingId} className="text-title-small font-semibold text-default">
          {label}
        </h2>
        <p className="text-body-small text-muted">{description}</p>
      </div>
      <ul role="list" className="grid grid-cols-1 gap-3 @[40rem]:grid-cols-2 @[64rem]:grid-cols-3">
        {items.map((item) => {
          const installed = installedIds?.has(item.id) ?? false;
          const category = FEATURED_CATEGORY_CONFIG[item.category];
          return (
            <li key={item.id} className="flex min-w-0 flex-col overflow-hidden rounded-medium border border-muted bg-default">
              {item.coverImage ? (
                <button type="button" onClick={() => onOpen(item)} aria-label={`${item.name}, view details`} className="block w-full text-left">
                  <img src={item.coverImage} alt="" loading="lazy" className="h-28 w-full object-cover" />
                </button>
              ) : null}
              <div className="flex min-w-0 flex-1 flex-col gap-2 p-3">
                <div className="flex items-start gap-2">
                  <FeaturedIcon item={item} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-body-ui font-semibold text-default">{item.name}</p>
                    <p className="text-caption text-muted">{category?.categoryLabel ?? item.category}</p>
                  </div>
                </div>
                <p className="line-clamp-2 text-body-small text-muted" data-selectable="true">
                  {item.description}
                </p>
                <div className="mt-auto flex items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => onOpen(item)}
                    className="inline-flex h-7 items-center rounded-medium border border-default px-2.5 text-body-small font-medium text-default"
                  >
                    View details
                  </button>
                  {!installed ? (
                    <button
                      type="button"
                      onClick={() => onInstall(item)}
                      className="inline-flex h-7 items-center rounded-medium bg-button-primary-rest px-2.5 text-body-small font-medium text-on-emphasis hover:bg-button-primary-hover"
                    >
                      Install
                    </button>
                  ) : (
                    <span className="text-caption text-muted">Installed</span>
                  )}
                </div>
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
