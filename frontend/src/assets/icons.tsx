import {
  createContext,
  createElement,
  forwardRef,
  useContext,
  type ForwardRefExoticComponent,
  type ReactNode,
  type RefAttributes,
  type SVGProps,
} from 'react';
import { ICON_DEFINITIONS, type IconNode } from './iconNodes';

export type { IconNode } from './iconNodes';

export interface LucideProps extends Omit<SVGProps<SVGSVGElement>, 'ref'> {
  size?: number | string;
  absoluteStrokeWidth?: boolean;
  nonScalingStroke?: boolean;
}

export type LucideIcon = ForwardRefExoticComponent<LucideProps & RefAttributes<SVGSVGElement>>;

interface IconDefaultAttributes {
  xmlns: string;
  width: number;
  height: number;
  viewBox: string;
  fill: string;
  stroke: string;
  strokeWidth: number;
  strokeLinecap: 'round';
  strokeLinejoin: 'round';
}

const DEFAULT_ATTRIBUTES: IconDefaultAttributes = {
  xmlns: 'http://www.w3.org/2000/svg',
  width: 24,
  height: 24,
  viewBox: '0 0 24 24',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 2,
  strokeLinecap: 'round',
  strokeLinejoin: 'round',
};

export interface IconContextValue {
  color?: string;
  size?: number;
  strokeWidth?: number;
  absoluteStrokeWidth?: boolean;
  nonScalingStroke?: boolean;
  className?: string;
}

export const IconContext = createContext<IconContextValue | null>(null);

export function toPascalCase(input: string): string {
  let out = '';
  let capitalizeNext = false;
  for (const ch of input) {
    if (ch === '-' || ch === '_' || ch <= ' ') {
      capitalizeNext = out.length > 0;
      continue;
    }
    if (out.length === 0) out += ch.toLowerCase();
    else if (capitalizeNext) out += ch.toUpperCase();
    else out += ch;
    capitalizeNext = false;
  }
  return out;
}

function mergeClassNames(...values: Array<string | undefined>): string {
  return values
    .filter((value, index, list): value is string => !!value && value.trim() !== '' && list.indexOf(value) === index)
    .join(' ')
    .trim();
}

function hasAccessibilityProp(props: LucideProps, children: ReactNode): boolean {
  for (const key of Object.keys(props)) {
    if (key.startsWith('aria-') || key === 'role' || key === 'title') return true;
  }
  return !!children;
}

interface IconComponentProps extends LucideProps {
  icon: IconDefinitionWithNode;
}

interface IconDefinitionWithNode {
  name: string;
  node: IconNode;
  aliases?: readonly string[];
}

const IconSvg = forwardRef<SVGSVGElement, IconComponentProps>(function IconSvg(
  {
    icon,
    color,
    size,
    width,
    height,
    strokeWidth,
    absoluteStrokeWidth,
    nonScalingStroke,
    className = '',
    children,
    ...rest
  },
  ref,
) {
  const context = useContext(IconContext) ?? {};
  const resolvedSize = size ?? context.size ?? DEFAULT_ATTRIBUTES.width;
  const resolvedStrokeWidth = strokeWidth ?? context.strokeWidth ?? DEFAULT_ATTRIBUTES.strokeWidth;
  const computedStrokeWidth = absoluteStrokeWidth ?? context.absoluteStrokeWidth
    ? (Number(resolvedStrokeWidth) * DEFAULT_ATTRIBUTES.width) /
      Number(size ?? width ?? DEFAULT_ATTRIBUTES.width)
    : resolvedStrokeWidth;
  const aliasClasses = (icon.aliases ?? []).map((alias) => `lucide-${alias}`);
  const classes = mergeClassNames(
    context.className,
    'lucide',
    `lucide-${icon.name}`,
    ...aliasClasses,
    className,
  );
  const attributes: Record<string, unknown> = { ...DEFAULT_ATTRIBUTES };
  if (color ?? context.color) attributes.stroke = color ?? context.color;
  if (size != null) {
    attributes.width = size;
    attributes.height = size;
  }
  if (width != null) attributes.width = width;
  if (height != null) attributes.height = height;
  attributes.strokeWidth = computedStrokeWidth;
  if (classes) attributes.className = classes;
  if (!hasAccessibilityProp({ ...rest, className, strokeWidth }, children)) attributes['aria-hidden'] = 'true';
  return createElement(
    'svg',
    { ref, ...attributes, ...rest },
    ...icon.node.map(([tag, nodeAttrs, textContent]) => {
      const attrs: Record<string, unknown> = nonScalingStroke
        ? { vectorEffect: 'non-scaling-stroke', ...nodeAttrs }
        : { ...nodeAttrs };
      return createElement(tag, attrs, textContent);
    }),
    ...(children == null ? [] : Array.isArray(children) ? children : [children]),
  );
});

export function createLucideIcon(
  name: string,
  node?: IconNode,
  aliases: readonly string[] = [],
): LucideIcon {
  if (node == null) throw new Error('[lucide]: iconNode is required when icon name is used');
  const definition: IconDefinitionWithNode = {
    name,
    node,
    ...(aliases.length > 0 ? { aliases } : {}),
  };
  const IconComponent = forwardRef<SVGSVGElement, LucideProps>(({ className, ...props }, ref) =>
    createElement(IconSvg, { ref, icon: definition, className, ...props }),
  );
  const pascalName = toPascalCase(name);
  IconComponent.displayName = pascalName.charAt(0).toUpperCase() + pascalName.slice(1);
  return IconComponent;
}

const definitionsByName = new Map<string, IconDefinitionWithNode>(
  ICON_DEFINITIONS.map((definition) => [definition.name, definition]),
);

export const ICONS: Record<string, LucideIcon> = {};
for (const definition of ICON_DEFINITIONS) {
  const component = createLucideIcon(definition.name, definition.node, definition.aliases);
  ICONS[definition.name] = component;
  for (const alias of definition.aliases ?? []) ICONS[alias] = component;
}

export const iconNames: readonly string[] = ICON_DEFINITIONS.map((definition) => definition.name);

export interface IconProps extends LucideProps {
  name: string;
}

export function Icon({ name, ...props }: IconProps) {
  const component = ICONS[name];
  if (!component) return null;
  return component(props);
}

export interface CopilotMarkProps extends Omit<SVGProps<SVGSVGElement>, 'ref'> {
  size?: number | string;
}

export const COPILOT_MARK_PATH =
  'M6.766 11.328c-2.063-.25-3.516-1.734-3.516-3.656 0-.781.281-1.625.75-2.188-.203-.515-.172-1.609.063-2.062.625-.078 1.468.25 1.968.703.594-.187 1.219-.281 1.985-.281.765 0 1.39.094 1.953.265.484-.437 1.344-.765 1.969-.687.218.422.25 1.515.046 2.047.5.593.766 1.39.766 2.203 0 1.922-1.453 3.375-3.547 3.64.531.344.89 1.094.89 1.954v1.625c0 .468.391.734.86.547C13.781 14.359 16 11.53 16 8.03 16 3.61 12.406 0 7.984 0 3.563 0 0 3.61 0 8.031a7.88 7.88 0 0 0 5.172 7.422c.422.156.828-.125.828-.547v-1.25c-.219.094-.5.156-.75.156-1.031 0-1.64-.562-2.078-1.609-.172-.422-.36-.672-.719-.719-.187-.015-.25-.093-.25-.187 0-.188.313-.328.625-.328.453 0 .844.281 1.25.86.313.452.64.655 1.031.655s.641-.14 1-.5c.266-.265.47-.5.657-.656';

export function CopilotMark({ size = 48, className, ...rest }: CopilotMarkProps) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width={size}
      height={size}
      viewBox="0 0 16 16"
      fill="currentColor"
      aria-hidden="true"
      className={className}
      {...rest}
    >
      <path d={COPILOT_MARK_PATH} />
    </svg>
  );
}

export function hasIconDefinition(name: string): boolean {
  return definitionsByName.has(name);
}

// Named icon components derived from the original Lucide definitions (name + "Icon").
export const ActivityIcon = ICONS["activity"];
export const AlignCenterHorizontalIcon = ICONS["align-center-horizontal"];
export const AlignCenterVerticalIcon = ICONS["align-center-vertical"];
export const AlignEndHorizontalIcon = ICONS["align-end-horizontal"];
export const AlignEndVerticalIcon = ICONS["align-end-vertical"];
export const AlignHorizontalDistributeCenterIcon = ICONS["align-horizontal-distribute-center"];
export const AlignStartHorizontalIcon = ICONS["align-start-horizontal"];
export const AlignStartVerticalIcon = ICONS["align-start-vertical"];
export const AlignVerticalDistributeCenterIcon = ICONS["align-vertical-distribute-center"];
export const AppWindowMacIcon = ICONS["app-window-mac"];
export const ArchiveIcon = ICONS["archive"];
export const ArchiveRestoreIcon = ICONS["archive-restore"];
export const ArrowDownIcon = ICONS["arrow-down"];
export const ArrowDownAZIcon = ICONS["arrow-down-a-z"];
export const ArrowDownToLineIcon = ICONS["arrow-down-to-line"];
export const ArrowDownWideNarrowIcon = ICONS["arrow-down-wide-narrow"];
export const ArrowLeftIcon = ICONS["arrow-left"];
export const ArrowLeftToLineIcon = ICONS["arrow-left-to-line"];
export const ArrowRightIcon = ICONS["arrow-right"];
export const ArrowRightLeftIcon = ICONS["arrow-right-left"];
export const ArrowRightToLineIcon = ICONS["arrow-right-to-line"];
export const ArrowUpIcon = ICONS["arrow-up"];
export const ArrowUpRightIcon = ICONS["arrow-up-right"];
export const ArrowUpToLineIcon = ICONS["arrow-up-to-line"];
export const ArrowUpWideNarrowIcon = ICONS["arrow-up-wide-narrow"];
export const ArrowUpZAIcon = ICONS["arrow-up-z-a"];
export const BanIcon = ICONS["ban"];
export const BaselineIcon = ICONS["baseline"];
export const BellIcon = ICONS["bell"];
export const BellDotIcon = ICONS["bell-dot"];
export const BetweenHorizontalEndIcon = ICONS["between-horizontal-end"];
export const BetweenVerticalEndIcon = ICONS["between-vertical-end"];
export const BlocksIcon = ICONS["blocks"];
export const BoldIcon = ICONS["bold"];
export const BookIcon = ICONS["book"];
export const BookOpenIcon = ICONS["book-open"];
export const BookSearchIcon = ICONS["book-search"];
export const BookUpIcon = ICONS["book-up"];
export const BookmarkIcon = ICONS["bookmark"];
export const BotIcon = ICONS["bot"];
export const BringToFrontIcon = ICONS["bring-to-front"];
export const BugIcon = ICONS["bug"];
export const BuildingComplexIcon = ICONS["building-complex"];
export const CalendarIcon = ICONS["calendar"];
export const CalendarCheck2Icon = ICONS["calendar-check-2"];
export const CalendarPlusIcon = ICONS["calendar-plus"];
export const CaseSensitiveIcon = ICONS["case-sensitive"];
export const ChartNoAxesCombinedIcon = ICONS["chart-no-axes-combined"];
export const ChartPieIcon = ICONS["chart-pie"];
export const ChartSplineIcon = ICONS["chart-spline"];
export const CheckIcon = ICONS["check"];
export const ChevronDownIcon = ICONS["chevron-down"];
export const ChevronLeftIcon = ICONS["chevron-left"];
export const ChevronRightIcon = ICONS["chevron-right"];
export const ChevronUpIcon = ICONS["chevron-up"];
export const ChevronsDownUpIcon = ICONS["chevrons-down-up"];
export const ChevronsUpDownIcon = ICONS["chevrons-up-down"];
export const CircleIcon = ICONS["circle"];
export const CircleAlertIcon = ICONS["circle-alert"];
export const CircleCheckIcon = ICONS["circle-check"];
export const CircleDashedIcon = ICONS["circle-dashed"];
export const CircleDotIcon = ICONS["circle-dot"];
export const CircleMinusIcon = ICONS["circle-minus"];
export const CirclePauseIcon = ICONS["circle-pause"];
export const CirclePlayIcon = ICONS["circle-play"];
export const CirclePlusIcon = ICONS["circle-plus"];
export const CircleQuestionMarkIcon = ICONS["circle-question-mark"];
export const CircleSlashIcon = ICONS["circle-slash"];
export const CircleXIcon = ICONS["circle-x"];
export const ClipboardIcon = ICONS["clipboard"];
export const ClipboardCheckIcon = ICONS["clipboard-check"];
export const ClockIcon = ICONS["clock"];
export const Clock3Icon = ICONS["clock-3"];
export const CloudIcon = ICONS["cloud"];
export const CodeIcon = ICONS["code"];
export const CodeXmlIcon = ICONS["code-xml"];
export const Columns2Icon = ICONS["columns-2"];
export const Columns3Icon = ICONS["columns-3"];
export const ComponentIcon = ICONS["component"];
export const ConstructionIcon = ICONS["construction"];
export const CopyIcon = ICONS["copy"];
export const CpuIcon = ICONS["cpu"];
export const CrosshairIcon = ICONS["crosshair"];
export const DatabaseIcon = ICONS["database"];
export const Dice5Icon = ICONS["dice-5"];
export const DiffIcon = ICONS["diff"];
export const DotIcon = ICONS["dot"];
export const DownloadIcon = ICONS["download"];
export const EllipsisIcon = ICONS["ellipsis"];
export const ExpandIcon = ICONS["expand"];
export const ExternalLinkIcon = ICONS["external-link"];
export const EyeIcon = ICONS["eye"];
export const EyeOffIcon = ICONS["eye-off"];
export const FaceAngryIcon = ICONS["face-angry"];
export const FaceGrinningIcon = ICONS["face-grinning"];
export const FaceNeutralIcon = ICONS["face-neutral"];
export const FaceSlightlyFrowningIcon = ICONS["face-slightly-frowning"];
export const FaceSlightlySmilingIcon = ICONS["face-slightly-smiling"];
export const FaceSlightlySmilingPlusIcon = ICONS["face-slightly-smiling-plus"];
export const FileIcon = ICONS["file"];
export const FileCodeIcon = ICONS["file-code"];
export const FileMinusIcon = ICONS["file-minus"];
export const FilePlusIcon = ICONS["file-plus"];
export const FileSymlinkIcon = ICONS["file-symlink"];
export const FileTextIcon = ICONS["file-text"];
export const FlameIcon = ICONS["flame"];
export const FlaskConicalIcon = ICONS["flask-conical"];
export const FoldVerticalIcon = ICONS["fold-vertical"];
export const FolderIcon = ICONS["folder"];
export const FolderBookmarkIcon = ICONS["folder-bookmark"];
export const FolderDotIcon = ICONS["folder-dot"];
export const FolderGitIcon = ICONS["folder-git"];
export const FolderGit2Icon = ICONS["folder-git-2"];
export const FolderOpenIcon = ICONS["folder-open"];
export const FolderOpenDotIcon = ICONS["folder-open-dot"];
export const FolderPlusIcon = ICONS["folder-plus"];
export const FolderSearchIcon = ICONS["folder-search"];
export const FolderTreeIcon = ICONS["folder-tree"];
export const FolderUpIcon = ICONS["folder-up"];
export const FoldersIcon = ICONS["folders"];
export const ForwardIcon = ICONS["forward"];
export const FunnelIcon = ICONS["funnel"];
export const Gamepad2Icon = ICONS["gamepad-2"];
export const GitBranchIcon = ICONS["git-branch"];
export const GitBranchPlusIcon = ICONS["git-branch-plus"];
export const GitCommitHorizontalIcon = ICONS["git-commit-horizontal"];
export const GitForkIcon = ICONS["git-fork"];
export const GitMergeIcon = ICONS["git-merge"];
export const GitMergeConflictIcon = ICONS["git-merge-conflict"];
export const GitPullRequestIcon = ICONS["git-pull-request"];
export const GitPullRequestClosedIcon = ICONS["git-pull-request-closed"];
export const GitPullRequestCreateIcon = ICONS["git-pull-request-create"];
export const GitPullRequestDraftIcon = ICONS["git-pull-request-draft"];
export const GlobeIcon = ICONS["globe"];
export const Grid2x2Icon = ICONS["grid-2x2"];
export const GripVerticalIcon = ICONS["grip-vertical"];
export const HammerIcon = ICONS["hammer"];
export const HardDriveIcon = ICONS["hard-drive"];
export const HashIcon = ICONS["hash"];
export const HeadingIcon = ICONS["heading"];
export const HeartIcon = ICONS["heart"];
export const HourglassIcon = ICONS["hourglass"];
export const HouseIcon = ICONS["house"];
export const ImageIcon = ICONS["image"];
export const ImageOffIcon = ICONS["image-off"];
export const InboxIcon = ICONS["inbox"];
export const InfinityIcon = ICONS["infinity"];
export const InfoIcon = ICONS["info"];
export const ItalicIcon = ICONS["italic"];
export const KeyboardIcon = ICONS["keyboard"];
export const LaptopIcon = ICONS["laptop"];
export const LayersIcon = ICONS["layers"];
export const Layers2Icon = ICONS["layers-2"];
export const LayoutDashboardIcon = ICONS["layout-dashboard"];
export const LayoutGridIcon = ICONS["layout-grid"];
export const LayoutGridCirclesIcon = ICONS["layout-grid-circles"];
export const LayoutListIcon = ICONS["layout-list"];
export const LifeBuoyIcon = ICONS["life-buoy"];
export const LightbulbIcon = ICONS["lightbulb"];
export const LinkIcon = ICONS["link"];
export const ListIcon = ICONS["list"];
export const ListChecksIcon = ICONS["list-checks"];
export const ListIndentDecreaseIcon = ICONS["list-indent-decrease"];
export const ListIndentIncreaseIcon = ICONS["list-indent-increase"];
export const ListOrderedIcon = ICONS["list-ordered"];
export const ListPlusIcon = ICONS["list-plus"];
export const ListTodoIcon = ICONS["list-todo"];
export const ListTreeIcon = ICONS["list-tree"];
export const LoaderCircleIcon = ICONS["loader-circle"];
export const LockIcon = ICONS["lock"];
export const LockOpenIcon = ICONS["lock-open"];
export const LogOutIcon = ICONS["log-out"];
export const LogsIcon = ICONS["logs"];
export const LollipopIcon = ICONS["lollipop"];
export const MailIcon = ICONS["mail"];
export const MapPinIcon = ICONS["map-pin"];
export const MaximizeIcon = ICONS["maximize"];
export const Maximize2Icon = ICONS["maximize-2"];
export const MemoryStickIcon = ICONS["memory-stick"];
export const MessageCircleIcon = ICONS["message-circle"];
export const MessageCircleCheckIcon = ICONS["message-circle-check"];
export const MessageCircleDashedIcon = ICONS["message-circle-dashed"];
export const MessageCircleHeartIcon = ICONS["message-circle-heart"];
export const MessageCircleOffIcon = ICONS["message-circle-off"];
export const MessageCirclePlusIcon = ICONS["message-circle-plus"];
export const MessageCircleQuestionMarkIcon = ICONS["message-circle-question-mark"];
export const MessageCircleReplyIcon = ICONS["message-circle-reply"];
export const MessageSquareCodeIcon = ICONS["message-square-code"];
export const MessageSquareQuoteIcon = ICONS["message-square-quote"];
export const MessageSquareShareIcon = ICONS["message-square-share"];
export const MessageSquareTextIcon = ICONS["message-square-text"];
export const MessagesSquareIcon = ICONS["messages-square"];
export const MicIcon = ICONS["mic"];
export const MicroscopeIcon = ICONS["microscope"];
export const MilestoneIcon = ICONS["milestone"];
export const MinimizeIcon = ICONS["minimize"];
export const Minimize2Icon = ICONS["minimize-2"];
export const MinusIcon = ICONS["minus"];
export const MonitorIcon = ICONS["monitor"];
export const MoonIcon = ICONS["moon"];
export const MousePointerClickIcon = ICONS["mouse-pointer-click"];
export const MoveHorizontalIcon = ICONS["move-horizontal"];
export const NotebookTextIcon = ICONS["notebook-text"];
export const OctagonAlertIcon = ICONS["octagon-alert"];
export const OctagonMinusIcon = ICONS["octagon-minus"];
export const PackageIcon = ICONS["package"];
export const PaintBucketIcon = ICONS["paint-bucket"];
export const PaletteIcon = ICONS["palette"];
export const PanelLeftCloseIcon = ICONS["panel-left-close"];
export const PanelLeftOpenIcon = ICONS["panel-left-open"];
export const PanelRightIcon = ICONS["panel-right"];
export const PaperclipIcon = ICONS["paperclip"];
export const PauseIcon = ICONS["pause"];
export const PencilIcon = ICONS["pencil"];
export const PencilLineIcon = ICONS["pencil-line"];
export const PersonStandingIcon = ICONS["person-standing"];
export const PictureInPicture2Icon = ICONS["picture-in-picture-2"];
export const PilcrowIcon = ICONS["pilcrow"];
export const PinIcon = ICONS["pin"];
export const PinOffIcon = ICONS["pin-off"];
export const PlayIcon = ICONS["play"];
export const PlugIcon = ICONS["plug"];
export const PlusIcon = ICONS["plus"];
export const QuoteIcon = ICONS["quote"];
export const RadioIcon = ICONS["radio"];
export const Redo2Icon = ICONS["redo-2"];
export const RefreshCcwIcon = ICONS["refresh-ccw"];
export const RefreshCwIcon = ICONS["refresh-cw"];
export const RemoveFormattingIcon = ICONS["remove-formatting"];
export const ReplyIcon = ICONS["reply"];
export const RocketIcon = ICONS["rocket"];
export const RotateCcwIcon = ICONS["rotate-ccw"];
export const RotateCcwClockIcon = ICONS["rotate-ccw-clock"];
export const RotateCwIcon = ICONS["rotate-cw"];
export const Rows2Icon = ICONS["rows-2"];
export const ScreenShareIcon = ICONS["screen-share"];
export const SearchIcon = ICONS["search"];
export const SearchCodeIcon = ICONS["search-code"];
export const SendIcon = ICONS["send"];
export const SendToBackIcon = ICONS["send-to-back"];
export const ServerIcon = ICONS["server"];
export const SettingsIcon = ICONS["settings"];
export const Settings2Icon = ICONS["settings-2"];
export const ShapesIcon = ICONS["shapes"];
export const ShieldIcon = ICONS["shield"];
export const ShieldCheckIcon = ICONS["shield-check"];
export const ShieldLockIcon = ICONS["shield-lock"];
export const ShieldOffIcon = ICONS["shield-off"];
export const SignalIcon = ICONS["signal"];
export const SignalHighIcon = ICONS["signal-high"];
export const SignalLowIcon = ICONS["signal-low"];
export const SignalMediumIcon = ICONS["signal-medium"];
export const SignalZeroIcon = ICONS["signal-zero"];
export const SlidersHorizontalIcon = ICONS["sliders-horizontal"];
export const SmartphoneIcon = ICONS["smartphone"];
export const SparklesIcon = ICONS["sparkles"];
export const SplitIcon = ICONS["split"];
export const SquareIcon = ICONS["square"];
export const SquareArrowOutUpRightIcon = ICONS["square-arrow-out-up-right"];
export const SquareCheckIcon = ICONS["square-check"];
export const SquareDashedMousePointerIcon = ICONS["square-dashed-mouse-pointer"];
export const SquareDotIcon = ICONS["square-dot"];
export const SquareKanbanIcon = ICONS["square-kanban"];
export const SquareMinusIcon = ICONS["square-minus"];
export const SquarePenIcon = ICONS["square-pen"];
export const SquarePlusIcon = ICONS["square-plus"];
export const StarIcon = ICONS["star"];
export const StoreIcon = ICONS["store"];
export const StrikethroughIcon = ICONS["strikethrough"];
export const SubscriptIcon = ICONS["subscript"];
export const SunIcon = ICONS["sun"];
export const SuperscriptIcon = ICONS["superscript"];
export const SwatchBookIcon = ICONS["swatch-book"];
export const SwordsIcon = ICONS["swords"];
export const Table2Icon = ICONS["table-2"];
export const TablePropertiesIcon = ICONS["table-properties"];
export const TabletSmartphoneIcon = ICONS["tablet-smartphone"];
export const TagIcon = ICONS["tag"];
export const TerminalIcon = ICONS["terminal"];
export const TextAlignCenterIcon = ICONS["text-align-center"];
export const TextAlignEndIcon = ICONS["text-align-end"];
export const TextAlignJustifyIcon = ICONS["text-align-justify"];
export const TextAlignStartIcon = ICONS["text-align-start"];
export const ThumbsDownIcon = ICONS["thumbs-down"];
export const ThumbsUpIcon = ICONS["thumbs-up"];
export const TimerIcon = ICONS["timer"];
export const TrashIcon = ICONS["trash"];
export const TriangleAlertIcon = ICONS["triangle-alert"];
export const TypeIcon = ICONS["type"];
export const UnderlineIcon = ICONS["underline"];
export const Undo2Icon = ICONS["undo-2"];
export const UnfoldVerticalIcon = ICONS["unfold-vertical"];
export const UnlinkIcon = ICONS["unlink"];
export const UploadIcon = ICONS["upload"];
export const UserRoundIcon = ICONS["user-round"];
export const UserRoundPlusIcon = ICONS["user-round-plus"];
export const UsersRoundIcon = ICONS["users-round"];
export const VideoIcon = ICONS["video"];
export const Volume2Icon = ICONS["volume-2"];
export const WandIcon = ICONS["wand"];
export const WandSparklesIcon = ICONS["wand-sparkles"];
export const WifiOffIcon = ICONS["wifi-off"];
export const WorkflowIcon = ICONS["workflow"];
export const WrenchIcon = ICONS["wrench"];
export const XIcon = ICONS["x"];
export const ZapIcon = ICONS["zap"];
export const ZoomInIcon = ICONS["zoom-in"];
export const ZoomOutIcon = ICONS["zoom-out"];
