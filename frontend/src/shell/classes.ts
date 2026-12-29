export const GHOST_ICON_BUTTON_CLASS = [
  'group relative select-none cursor-default rounded-medium font-semibold align-middle transition-[background-color,color,border-color,box-shadow] duration-150',
  'disabled:cursor-not-allowed aria-disabled:cursor-not-allowed data-[disabled]:cursor-not-allowed',
  'focus-visible:outline-focus-default focus-visible:outline-2 focus-visible:-outline-offset-1 focus:z-raised',
  'flex items-center justify-center shrink-0',
  'text-button-invisible-rest hover:text-button-invisible-hover active:text-button-invisible-active disabled:text-button-invisible-disabled aria-disabled:text-button-invisible-disabled',
  'bg-button-invisible-rest hover:bg-button-invisible-hover active:bg-button-invisible-active disabled:bg-button-invisible-disabled aria-disabled:bg-button-invisible-disabled',
  'border border-button-invisible-rest hover:border-button-invisible-hover disabled:border-button-invisible-disabled aria-disabled:border-button-invisible-disabled',
  'button-muted-rest:bg-button-invisible-rest button-muted-rest:border-button-invisible-rest',
  'button-enabled:aria-expanded:bg-button-invisible-active button-enabled:aria-pressed:bg-button-invisible-active button-enabled:aria-pressed:text-button-invisible-active button-enabled:aria-pressed:hover:bg-button-invisible-active button-enabled:aria-pressed:hover:text-button-invisible-active',
  'text-muted hover:text-muted button-muted-rest:text-muted',
  'button-enabled:focus-visible:bg-button-invisible-hover button-enabled:aria-pressed:text-muted button-enabled:aria-pressed:hover:text-muted button-enabled:aria-pressed:active:text-button-invisible-active button-enabled:aria-pressed:bg-button-invisible-rest button-enabled:aria-pressed:hover:bg-button-invisible-hover button-enabled:aria-pressed:active:bg-button-invisible-active!',
  'size-7 [&_svg]:size-4',
].join(' ');

export const DEFAULT_SMALL_BUTTON_CLASS = [
  'group relative select-none cursor-default rounded-medium font-semibold align-middle transition-[background-color,color,border-color,box-shadow] duration-150',
  'disabled:cursor-not-allowed aria-disabled:cursor-not-allowed data-[disabled]:cursor-not-allowed',
  'focus-visible:outline-focus-default focus-visible:outline-2 focus-visible:-outline-offset-1 focus:z-raised',
  'flex items-stretch',
  'text-button-default-rest hover:text-button-default-hover active:text-button-default-active disabled:text-button-default-disabled aria-disabled:text-button-default-disabled',
  'shadow-button-default-rest disabled:shadow-none aria-disabled:shadow-none [background-clip:var(--button-default-background-clip,border-box)]',
  'bg-button-default-rest hover:bg-button-default-hover active:bg-button-default-active disabled:bg-button-default-disabled aria-disabled:bg-button-default-disabled',
  'border border-button-default-rest hover:border-button-default-hover active:border-button-default-active disabled:border-button-default-disabled aria-disabled:border-button-default-disabled',
  'button-muted-rest:bg-button-default-rest button-muted-rest:border-button-default-rest button-muted-rest:shadow-button-default-rest',
  'button-enabled:aria-expanded:bg-button-default-active button-enabled:aria-pressed:bg-button-default-active button-enabled:aria-pressed:text-button-default-active button-enabled:aria-pressed:border-button-default-active button-enabled:aria-pressed:hover:bg-button-default-active',
  'button-muted-rest:text-button-default-rest',
  '**:data-[component="leadingVisual"]:text-muted **:data-[component="trailingVisual"]:text-muted',
  'disabled:**:data-[component="leadingVisual"]:text-button-default-disabled disabled:**:data-[component="trailingVisual"]:text-button-default-disabled',
  'aria-disabled:**:data-[component="leadingVisual"]:text-button-default-disabled aria-disabled:**:data-[component="trailingVisual"]:text-button-default-disabled',
  'button-muted-rest:**:data-[component="leadingVisual"]:text-muted button-muted-rest:**:data-[component="trailingVisual"]:text-muted',
  'w-auto text-body-small h-7 px-2 min-w-fit pr-1.5 pl-1.5',
].join(' ');

export const SIDEBAR_ROW_CONTENT_CLASS = [
  'relative grid min-w-0 flex-1 rounded-medium px-2 cursor-default text-left text-default',
  'grid-cols-[1fr] has-data-leading-visual:grid-cols-[auto_1fr] has-data-trailing-visual:grid-cols-[1fr_auto] has-data-leading-visual:has-data-trailing-visual:grid-cols-[auto_1fr_auto]',
  'data-[selected=true]:bg-control-transparent-selected',
  'focus-visible:outline-focus-default focus-visible:outline-2 focus-visible:-outline-offset-1',
  'not-data-[selected=true]:focus-visible:bg-control-transparent-hover focus:z-raised hover:bg-control-transparent-hover',
  'items-center py-1.5 gap-1.5 text-body-ui leading-body-ui',
].join(' ');

export const SIDEBAR_NAV_ITEM_CLASS = [
  SIDEBAR_ROW_CONTENT_CLASS,
  '!rounded-[6px] group/nav-item',
  'data-[sidebar-file-drop-active]:border-overlay data-[sidebar-file-drop-active]:border-overlay-2 data-[sidebar-file-drop-active]:border-overlay-accent-emphasis data-[sidebar-file-drop-active]:after:transition-none!',
].join(' ');

export const SECTION_HEADER_CLASS = [
  'relative flex min-h-7 min-w-0 items-center rounded-medium',
  'group-data-[roving-focused=true]/sidebar-section:outline-solid group-data-[roving-focused=true]/sidebar-section:outline-2 group-data-[roving-focused=true]/sidebar-section:-outline-offset-1 group-data-[roving-focused=true]/sidebar-section:outline-focus-default',
].join(' ');

export const SECTION_DISCLOSURE_TITLE_CLASS = 'group/section-disclosure-header min-w-0 flex-1';

export const SECTION_DISCLOSURE_BUTTON_CLASS = [
  'group/section-disclosure group/section-disclosure-header flex min-w-0 w-full cursor-default items-center gap-1 rounded-small text-left',
  'text-caption leading-caption font-medium text-muted',
  'focus-visible:outline-2 focus-visible:-outline-offset-1 focus-visible:outline-focus-default',
].join(' ');

export const SECTION_DISCLOSURE_CHEVRON_CLASS =
  'shrink-0 translate-y-px text-muted opacity-0 group-hover/section-disclosure-header:opacity-100 group-focus/section-disclosure:opacity-100 group-data-[roving-focused=true]/section-disclosure:opacity-100';

export const TREE_EMPTY_ROW_CLASS = [
  'min-h-8 pr-3 pt-1.5 text-body-ui text-muted pl-2 list-none rounded-medium outline-none',
  'data-[roving-focused=true]:outline-solid data-[roving-focused=true]:outline-2 data-[roving-focused=true]:-outline-offset-1 data-[roving-focused=true]:outline-focus-default',
].join(' ');

export const TREE_ITEM_CLASS = 'group/tree-item block rounded-medium outline-none focus:z-raised';

export const REPOSITORY_GROUP_ROW_CLASS = [
  'group/repo-row relative flex min-w-0 items-center rounded-medium',
  'group-data-[roving-focused=true]/tree-item:outline-solid group-data-[roving-focused=true]/tree-item:outline-2 group-data-[roving-focused=true]/tree-item:-outline-offset-1 group-data-[roving-focused=true]/tree-item:outline-focus-default',
  'hover:bg-control-transparent-hover data-popup-open:bg-control-transparent-selected has-[button:focus-visible]:bg-control-transparent-hover select-none',
].join(' ');

export const REPOSITORY_GROUP_CONTENT_CLASS = [
  'group relative grid min-w-0 flex-1 items-center !rounded-[6px] px-2 cursor-default text-left text-default gap-1.5 py-1',
  'text-body-ui leading-body-ui grid-cols-[auto_1fr]',
  'focus-visible:outline-focus-default focus-visible:outline-2 focus-visible:-outline-offset-1 focus:z-raised',
  '!min-h-8 !py-1 !cursor-default !pr-1.5',
].join(' ');

export const REPOSITORY_GROUP_TRAILING_CLASS = [
  'relative flex shrink-0 items-center justify-end w-0',
  'group-hover/repo-row:mr-1.5 focus-within:mr-1.5 group-data-[roving-focused=true]/tree-item:mr-1.5',
  'group-hover/repo-row:w-6 focus-within:w-6 group-data-[roving-focused=true]/tree-item:w-6',
  'group-data-[popup-open]/repo-row:!mr-0 group-data-[popup-open]/repo-row:!w-0',
].join(' ');

export const REPOSITORY_GROUP_ACTIONS_CLASS = [
  'peer relative flex shrink-0 !cursor-default items-center justify-end rounded-small bg-muted',
  '[background-image:linear-gradient(var(--background-color-control-transparent-hover),var(--background-color-control-transparent-hover))] gap-2 w-6',
  'pointer-events-none opacity-0 group-hover/repo-row:pointer-events-auto group-hover/repo-row:opacity-100 focus-within:pointer-events-auto focus-within:opacity-100',
  'group-data-[roving-focused=true]/tree-item:pointer-events-auto group-data-[roving-focused=true]/tree-item:opacity-100',
  'group-data-[popup-open]/repo-row:!pointer-events-none group-data-[popup-open]/repo-row:!opacity-0',
].join(' ');

export const REPOSITORY_GROUP_ACTION_BUTTON_CLASS =
  'flex size-6 shrink-0 cursor-default items-center justify-center rounded-small text-muted hover:bg-control-transparent-hover hover:text-default focus:z-raised focus-visible:outline-2 focus-visible:-outline-offset-1 focus-visible:outline-focus-default focus-visible:bg-control-transparent-hover';

export const REPOSITORY_GROUP_LABEL_MASK_CLASS =
  'block min-w-0 truncate group-hover/repo-row:text-clip group-hover/repo-row:[mask-image:linear-gradient(to_right,black_calc(100%_-_24px),transparent)] group-hover/repo-row:[-webkit-mask-image:linear-gradient(to_right,black_calc(100%_-_24px),transparent)] group-focus-within/repo-row:text-clip group-focus-within/repo-row:[mask-image:linear-gradient(to_right,black_calc(100%_-_24px),transparent)] group-focus-within/repo-row:[-webkit-mask-image:linear-gradient(to_right,black_calc(100%_-_24px),transparent)] group-data-[popup-open]/repo-row:!text-ellipsis group-data-[popup-open]/repo-row:![mask-image:none] group-data-[popup-open]/repo-row:![-webkit-mask-image:none]';

export const SIDEBAR_FOOTER_USER_ROW_CLASS = [
  'flex h-7 w-full items-center gap-2 rounded-medium px-1 text-left text-body-ui text-default transition-colors',
  'hover:bg-control-transparent-hover',
  'outline-focus-default focus:z-raised focus-visible:outline-2 focus-visible:-outline-offset-1',
].join(' ');

export const WORKSPACE_HEADER_TITLE_BUTTON_CLASS =
  'group/view-title flex h-7 min-w-0 cursor-pointer items-center rounded-medium -mx-1 px-1 transition-colors hover:bg-button-invisible-hover aria-expanded:bg-button-invisible-hover focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-focus-default';
