import { SearchIcon } from '../SettingsIcons';

export function ExperimentalSettingsView() {
  return (
    <section data-section-id="experimental-experiments" className="flex h-full flex-col">
      <div
        data-settings-header=""
        className="sticky -top-6 z-20 -ml-5 bg-overlay pl-5 pt-6 pb-3 backdrop-blur-md"
      >
        <div className="flex items-center gap-2">
          <div className="relative min-w-0 flex-1">
            <span
              aria-hidden="true"
              className="pointer-events-none absolute left-2 top-1/2 z-10 flex size-5 -translate-y-1/2 items-center justify-center text-muted"
            >
              <SearchIcon size={16} />
            </span>
            <input
              type="search"
              placeholder="Filter 0 experiments…"
              aria-label="Filter experiments"
              autoComplete="off"
              autoCorrect="off"
              autoCapitalize="off"
              spellCheck={false}
              className="w-full rounded-medium border border-control-rest bg-default py-1.5 pl-[34px] pr-8 text-body-ui text-default placeholder:text-control-placeholder"
            />
          </div>
        </div>
      </div>
      <div className="flex flex-1 flex-col items-center justify-center gap-1 py-10 text-center">
        <h2 className="text-body-ui font-semibold text-default">No experiments found</h2>
        <p className="text-body-ui text-muted">No experiments match your current filters.</p>
      </div>
    </section>
  );
}

export default ExperimentalSettingsView;
