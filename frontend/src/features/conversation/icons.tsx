import type { SVGProps } from 'react';

export interface ConversationIconProps extends Omit<SVGProps<SVGSVGElement>, 'width' | 'height'> {
  size?: number;
}

// Rebuilt conversation rows floor every glyph at 14px (source bundle renders some at 12px, figure 10).
export const CONVERSATION_ICON_SIZE = {
  thought: 14,
  tool: 14,
  action: 14,
} as const;

export const DEFAULT_CONVERSATION_ICON_SIZE = CONVERSATION_ICON_SIZE.action;

function baseProps({ size = DEFAULT_CONVERSATION_ICON_SIZE, className, ...rest }: ConversationIconProps) {
  return {
    width: size,
    height: size,
    viewBox: '0 0 16 16',
    fill: 'currentColor',
    'aria-hidden': true,
    focusable: 'false',
    className,
    ...rest,
  } as SVGProps<SVGSVGElement>;
}

export function CopilotMarkIcon(props: ConversationIconProps) {
  return (
    <svg {...baseProps(props)}>
      <path d="M6.766 11.328c-2.063-.25-3.516-1.734-3.516-3.656 0-.781.281-1.625.75-2.188-.203-.515-.172-1.609.063-2.062.625-.078 1.468.25 1.968.703.594-.187 1.219-.281 1.985-.281.765 0 1.39.094 1.953.265.484-.437 1.344-.765 1.969-.687.218.422.25 1.515.046 2.047.5.593.766 1.39.766 2.203 0 1.922-1.453 3.375-3.547 3.64.531.344.89 1.094.89 1.954v1.625c0 .468.391.734.86.547C13.781 14.359 16 11.53 16 8.03 16 3.61 12.406 0 7.984 0 3.563 0 0 3.61 0 8.031a7.88 7.88 0 0 0 5.172 7.422c.422.156.828-.125.828-.547v-1.25c-.219.094-.5.156-.75.156-1.031 0-1.64-.562-2.078-1.609-.172-.422-.36-.672-.719-.719-.187-.015-.25-.093-.25-.187 0-.188.313-.328.625-.328.453 0 .844.281 1.25.86.313.452.64.655 1.031.655s.641-.14 1-.5c.266-.265.47-.5.657-.656" />
    </svg>
  );
}

export function ThoughtBalloonIcon(props: ConversationIconProps) {
  return (
    <svg {...baseProps(props)}>
      <path d="M8 1.5a5.25 5.25 0 0 0-4.9 7.13 .5.5 0 0 0 .1.2l-.62 2.47a.5.5 0 0 0 .62.61l2.5-.64a.5.5 0 0 0 .17-.09A5.25 5.25 0 1 0 8 1.5Zm0 1.5a3.75 3.75 0 1 1-2.1 6.86.5.5 0 0 0-.42-.07l-1.52.39.37-1.52a.5.5 0 0 0-.07-.42A3.75 3.75 0 0 1 8 3Zm-1.75 3a.75.75 0 1 0 0 1.5.75.75 0 0 0 0-1.5Zm3.5 0a.75.75 0 1 0 0 1.5.75.75 0 0 0 0-1.5Z" />
    </svg>
  );
}

export function LightbulbIcon(props: ConversationIconProps) {
  return (
    <svg {...baseProps(props)}>
      <path d="M8 1.5c-2.363 0-4 1.69-4 3.75 0 .984.424 1.625.984 2.304l.214.253c.223.264.47.556.673.848.284.411.537.896.621 1.49a.75.75 0 0 1-1.484.211c-.04-.282-.163-.547-.37-.847a8.456 8.456 0 0 0-.542-.68c-.084-.1-.173-.205-.268-.32C3.201 7.75 2.5 6.766 2.5 5.25 2.5 2.31 4.863 0 8 0s5.5 2.31 5.5 5.25c0 1.516-.701 2.5-1.312 3.328-.095.115-.184.22-.268.32-.167.198-.33.413-.542.68-.207.3-.33.565-.37.847a.751.751 0 0 1-1.485-.212c.084-.593.337-1.078.621-1.489.203-.292.45-.584.673-.848.075-.088.147-.173.214-.253.56-.679.984-1.32.984-2.304 0-2.06-1.637-3.75-4-3.75ZM5.75 12h4.5a.75.75 0 0 1 0 1.5h-4.5a.75.75 0 0 1 0-1.5Zm1 2.5h2.5a.75.75 0 0 1 0 1.5h-2.5a.75.75 0 0 1 0-1.5Z" />
    </svg>
  );
}

export function SpinnerIcon({ className, ...props }: ConversationIconProps) {
  return (
    <svg
      {...baseProps({ ...props, className: className ? `animate-spin ${className}` : 'animate-spin' })}
      fill="none"
      data-icon="spinner"
    >
      <circle cx="8" cy="8" r="6" stroke="currentColor" strokeOpacity="0.25" strokeWidth="2" />
      <path d="M14 8a6 6 0 0 0-6-6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

export function CheckIcon(props: ConversationIconProps) {
  return (
    <svg {...baseProps(props)}>
      <path d="M13.78 4.22a.75.75 0 0 1 0 1.06l-7.25 7.25a.75.75 0 0 1-1.06 0L2.22 9.28a.751.751 0 0 1 .018-1.042.751.751 0 0 1 1.042-.018L6 10.94l6.72-6.72a.75.75 0 0 1 1.06 0Z" />
    </svg>
  );
}

export function CheckCircleIcon(props: ConversationIconProps) {
  return (
    <svg {...baseProps(props)}>
      <path d="M8 0a8 8 0 1 1 0 16A8 8 0 0 1 8 0ZM1.5 8a6.5 6.5 0 1 0 13 0 6.5 6.5 0 0 0-13 0Zm10.28-2.03a.75.75 0 0 1 0 1.06l-4.25 4.25a.75.75 0 0 1-1.06 0L4.22 9.03a.751.751 0 0 1 .018-1.042.751.751 0 0 1 1.042-.018L7 9.69l3.72-3.72a.75.75 0 0 1 1.06 0Z" />
    </svg>
  );
}

export function SuccessIcon(props: ConversationIconProps) {
  return <CheckCircleIcon {...props} />;
}

export function XIcon(props: ConversationIconProps) {
  return (
    <svg {...baseProps(props)}>
      <path d="M3.72 3.72a.75.75 0 0 1 1.06 0L8 6.94l3.22-3.22a.749.749 0 0 1 1.275.326.749.749 0 0 1-.215.734L9.06 8l3.22 3.22a.749.749 0 0 1-.326 1.275.749.749 0 0 1-.734-.215L8 9.06l-3.22 3.22a.751.751 0 0 1-1.042-.018.751.751 0 0 1-.018-1.042L6.94 8 3.72 4.78a.75.75 0 0 1 0-1.06Z" />
    </svg>
  );
}

export const CloseIcon = XIcon;

export function XCircleIcon(props: ConversationIconProps) {
  return (
    <svg {...baseProps(props)}>
      <path d="M8 0a8 8 0 1 1 0 16A8 8 0 0 1 8 0ZM1.5 8a6.5 6.5 0 1 0 13 0 6.5 6.5 0 0 0-13 0Zm4.72-1.72a.75.75 0 0 1 1.06 0L8 6.94l.72-.72a.75.75 0 1 1 1.06 1.06L9.06 8l.72.72a.75.75 0 1 1-1.06 1.06L8 9.06l-.72.72a.75.75 0 1 1-1.06-1.06L6.94 8l-.72-.72a.75.75 0 0 1 0-1.06Z" />
    </svg>
  );
}

export function ErrorIcon(props: ConversationIconProps) {
  return <XCircleIcon {...props} />;
}

export function FailureIcon(props: ConversationIconProps) {
  return <XCircleIcon {...props} />;
}

export function WarningIcon(props: ConversationIconProps) {
  return (
    <svg {...baseProps(props)}>
      <path d="M6.457 1.047c.659-1.234 2.427-1.234 3.086 0l6.082 11.378A1.75 1.75 0 0 1 14.082 15H1.918a1.75 1.75 0 0 1-1.543-2.575Zm1.763.707a.25.25 0 0 0-.44 0L1.698 13.132a.25.25 0 0 0 .22.368h12.164a.25.25 0 0 0 .22-.368Zm.53 3.996v2.5a.75.75 0 0 1-1.5 0v-2.5a.75.75 0 0 1 1.5 0ZM9 11a1 1 0 1 1-2 0 1 1 0 0 1 2 0Z" />
    </svg>
  );
}

export const AlertIcon = WarningIcon;

export function ChevronRightIcon(props: ConversationIconProps) {
  return (
    <svg {...baseProps(props)}>
      <path d="M6.22 3.22a.75.75 0 0 1 1.06 0l4.25 4.25a.75.75 0 0 1 0 1.06l-4.25 4.25a.75.75 0 0 1-1.06-1.06L9.94 8 6.22 4.28a.75.75 0 0 1 0-1.06Z" />
    </svg>
  );
}

export function ChevronDownIcon(props: ConversationIconProps) {
  return (
    <svg {...baseProps(props)}>
      <path d="M12.78 5.22a.749.749 0 0 1 0 1.06l-4.25 4.25a.749.749 0 0 1-1.06 0L3.22 6.28a.749.749 0 1 1 1.06-1.06L8 8.939l3.72-3.719a.749.749 0 0 1 1.06 0Z" />
    </svg>
  );
}

export function ChevronUpIcon(props: ConversationIconProps) {
  return (
    <svg {...baseProps(props)}>
      <path d="M3.22 10.78a.749.749 0 0 1 0-1.06l4.25-4.25a.749.749 0 0 1 1.06 0l4.25 4.25a.749.749 0 1 1-1.06 1.06L8 7.061l-3.72 3.719a.749.749 0 0 1-1.06 0Z" />
    </svg>
  );
}

export function ChevronLeftIcon(props: ConversationIconProps) {
  return (
    <svg {...baseProps(props)}>
      <path d="M9.78 3.22a.749.749 0 0 1 0 1.06L6.061 8l3.719 3.72a.749.749 0 1 1-1.06 1.06L4.47 8.53a.749.749 0 0 1 0-1.06l4.25-4.25a.749.749 0 0 1 1.06 0Z" />
    </svg>
  );
}

export function TerminalIcon(props: ConversationIconProps) {
  return (
    <svg {...baseProps(props)}>
      <path d="M2.75 2.5h10.5c.97 0 1.75.78 1.75 1.75v7.5c0 .97-.78 1.75-1.75 1.75H2.75C1.78 13.5 1 12.72 1 11.75v-7.5C1 3.28 1.78 2.5 2.75 2.5Zm0 1.5c-.14 0-.25.11-.25.25v7.5c0 .14.11.25.25.25h10.5c.14 0 .25-.11.25-.25v-7.5c0-.14-.11-.25-.25-.25H2.75Zm1.6 1.97a.5.5 0 0 1 .7.03l2 2a.5.5 0 0 1 0 .72l-2 2a.5.5 0 0 1-.7-.72L5.88 8.5 4.35 6.97a.5.5 0 0 1 0-.7v-.02Zm3.4 3.53h3a.5.5 0 1 1 0 1h-3a.5.5 0 1 1 0-1Z" />
    </svg>
  );
}

export const BashIcon = TerminalIcon;

export function FileIcon(props: ConversationIconProps) {
  return (
    <svg {...baseProps(props)}>
      <path d="M3.75 1.5h5.19c.46 0 .9.18 1.23.51l2.32 2.32c.33.33.51.77.51 1.23v7.69c0 .97-.78 1.75-1.75 1.75h-7.5c-.97 0-1.75-.78-1.75-1.75V3.25c0-.97.78-1.75 1.75-1.75Zm0 1.5c-.14 0-.25.11-.25.25v9.5c0 .14.11.25.25.25h7.5c.14 0 .25-.11.25-.25V5.75h-2.25c-.41 0-.75-.34-.75-.75V3H3.75Z" />
    </svg>
  );
}

export function ReadFileIcon(props: ConversationIconProps) {
  return <FileIcon {...props} />;
}

export function WriteFileIcon(props: ConversationIconProps) {
  return (
    <svg {...baseProps(props)}>
      <path d="M3.75 1.5h5.19c.46 0 .9.18 1.23.51l2.32 2.32c.33.33.51.77.51 1.23v2.69a.75.75 0 0 1-1.5 0V5.75h-2.25c-.41 0-.75-.34-.75-.75V3H3.75c-.14 0-.25.11-.25.25v9.5c0 .14.11.25.25.25h4a.75.75 0 0 1 0 1.5h-4c-.97 0-1.75-.78-1.75-1.75V3.25c0-.97.78-1.75 1.75-1.75Z" />
      <path d="M12.25 8.5a.75.75 0 0 1 .53.22l2.5 2.5a.75.75 0 0 1-1.06 1.06l-1.22-1.22v2.69a.75.75 0 0 1-1.5 0V11.06L10.28 12.28a.75.75 0 0 1-1.06-1.06l2.5-2.5a.75.75 0 0 1 .53-.22Z" />
    </svg>
  );
}

export function EditFileIcon(props: ConversationIconProps) {
  return (
    <svg {...baseProps(props)}>
      <path d="M11.013 1.427a1.75 1.75 0 0 1 2.474 0l1.086 1.086a1.75 1.75 0 0 1 0 2.474l-8.61 8.61c-.21.21-.47.364-.756.445l-3.251.93a.75.75 0 0 1-.927-.928l.929-3.25c.081-.286.235-.547.445-.758l8.61-8.61Zm.176 4.823L9.75 4.81l-6.286 6.287a.253.253 0 0 0-.064.108l-.558 1.953 1.953-.558a.253.253 0 0 0 .108-.064Zm1.238-3.763a.25.25 0 0 0-.354 0L10.811 3.75l1.439 1.44 1.263-1.263a.25.25 0 0 0 0-.354Z" />
    </svg>
  );
}

export const EditIcon = EditFileIcon;

export function CreateFileIcon(props: ConversationIconProps) {
  return (
    <svg {...baseProps(props)}>
      <path d="M3.75 1.5h5.19c.46 0 .9.18 1.23.51l2.32 2.32c.33.33.51.77.51 1.23v1.19a.75.75 0 0 1-1.5 0V5.75h-2.25c-.41 0-.75-.34-.75-.75V3H3.75c-.14 0-.25.11-.25.25v9.5c0 .14.11.25.25.25h4a.75.75 0 0 1 0 1.5h-4c-.97 0-1.75-.78-1.75-1.75V3.25c0-.97.78-1.75 1.75-1.75Z" />
      <path d="M12.25 8.5a.75.75 0 0 1 .75.75v1.75h1.75a.75.75 0 0 1 0 1.5H13v1.75a.75.75 0 0 1-1.5 0v-1.75H9.75a.75.75 0 0 1 0-1.5h1.75V9.25a.75.75 0 0 1 .75-.75Z" />
    </svg>
  );
}

export const FilePlusIcon = CreateFileIcon;

export function DeleteFileIcon(props: ConversationIconProps) {
  return (
    <svg {...baseProps(props)}>
      <path d="M6.5 1.75V3h3V1.75a.25.25 0 0 0-.25-.25h-2.5a.25.25 0 0 0-.25.25ZM5 1.75C5 .784 5.784 0 6.75 0h2.5C10.216 0 11 .784 11 1.75V3h2.25a.75.75 0 0 1 0 1.5h-.57l-.66 6.6A1.75 1.75 0 0 1 10.278 12.7h-4.556A1.75 1.75 0 0 1 3.98 11.1l-.66-6.6H2.75a.75.75 0 0 1 0-1.5H5V1.75Zm.04 2.75.61 6.1a.25.25 0 0 0 .248.225h4.204a.25.25 0 0 0 .249-.225l.609-6.1H5.04Z" />
    </svg>
  );
}

export const TrashIcon = DeleteFileIcon;

export function SearchIcon(props: ConversationIconProps) {
  return (
    <svg {...baseProps(props)}>
      <path d="M7 2a5 5 0 0 1 3.96 8.06l2.99 2.99a.5.5 0 1 1-.7.7l-3-2.98A5 5 0 1 1 7 2Zm0 1.5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7Z" />
    </svg>
  );
}

export function GlobeIcon(props: ConversationIconProps) {
  return (
    <svg {...baseProps(props)}>
      <path d="M8 0a8 8 0 1 1 0 16A8 8 0 0 1 8 0ZM5.78 8.75a9.64 9.64 0 0 0 1.363 4.177c.255.426.542.832.857 1.215.245-.296.551-.705.857-1.215A9.64 9.64 0 0 0 10.22 8.75Zm4.44-1.5a9.64 9.64 0 0 0-1.363-4.177c-.306-.51-.612-.919-.857-1.215a9.927 9.927 0 0 0-.857 1.215A9.64 9.64 0 0 0 5.78 7.25Zm-5.944 1.5H1.543a6.507 6.507 0 0 0 4.666 5.5c-.123-.181-.24-.365-.352-.552-.715-1.192-1.437-2.874-1.581-4.948Zm-2.733-1.5h2.733c.144-2.074.866-3.756 1.58-4.948.12-.197.237-.381.353-.552a6.507 6.507 0 0 0-4.666 5.5Zm10.181 1.5c-.144 2.074-.866 3.756-1.58 4.948-.12.197-.237.381-.353.552a6.507 6.507 0 0 0 4.666-5.5Zm2.733-1.5a6.507 6.507 0 0 0-4.666-5.5c.123.181.24.365.352.552.715 1.192 1.437 2.874 1.581 4.948Z" />
    </svg>
  );
}

export const WebIcon = GlobeIcon;

export function GlobIcon(props: ConversationIconProps) {
  return (
    <svg {...baseProps(props)}>
      <path d="M2 2.75C2 1.784 2.784 1 3.75 1h5.5c.966 0 1.75.784 1.75 1.75V7h1.25a.75.75 0 0 1 .53.22l2.5 2.5a.75.75 0 0 1 .22.53v2.5A1.75 1.75 0 0 1 13.75 14.5h-9.5A1.75 1.75 0 0 1 2.5 12.75Zm1.75-.25a.25.25 0 0 0-.25.25v10c0 .138.112.25.25.25h9.5a.25.25 0 0 0 .25-.25v-2h-2.25A1.75 1.75 0 0 1 9.5 11V2.5Zm7 9.5h2.19l-2.19-2.19V12Z" />
    </svg>
  );
}

export const FileSearchIcon = GlobIcon;

export function McpIcon(props: ConversationIconProps) {
  return (
    <svg {...baseProps(props)}>
      <path d="M5 1a.75.75 0 0 1 .75.75V4h4.5V1.75a.75.75 0 0 1 1.5 0V4h.5A1.75 1.75 0 0 1 14 5.75v2.5A3.75 3.75 0 0 1 8.75 12v2.25a.75.75 0 0 1-1.5 0V12A3.75 3.75 0 0 1 2 8.25v-2.5A1.75 1.75 0 0 1 3.75 4h.5V1.75A.75.75 0 0 1 5 1Zm-1.25 4.5a.25.25 0 0 0-.25.25v2.5c0 1.243 1.007 2.25 2.25 2.25h4.5c1.243 0 2.25-1.007 2.25-2.25v-2.5a.25.25 0 0 0-.25-.25Z" />
      <path d="M5.75 7h.01a.75.75 0 0 1 0 1.5h-.01a.75.75 0 0 1 0-1.5Zm4.5 0h.01a.75.75 0 0 1 0 1.5h-.01a.75.75 0 0 1 0-1.5Z" />
    </svg>
  );
}

export const PlugIcon = McpIcon;

export function PlanIcon(props: ConversationIconProps) {
  return (
    <svg {...baseProps(props)}>
      <path d="M3.75 1h8.5C13.216 1 14 1.784 14 2.75v10.5A1.75 1.75 0 0 1 12.25 15h-8.5A1.75 1.75 0 0 1 2 13.25V2.75C2 1.784 2.784 1 3.75 1Zm0 1.5a.25.25 0 0 0-.25.25v10.5c0 .138.112.25.25.25h8.5a.25.25 0 0 0 .25-.25V2.75a.25.25 0 0 0-.25-.25H12V7H4V2.5Zm1.5.5v3.5h5.5V3H5.25ZM6 8.75h5a.75.75 0 0 1 0 1.5H6a.75.75 0 0 1 0-1.5Zm0 2.5h3.5a.75.75 0 0 1 0 1.5H6a.75.75 0 0 1 0-1.5Z" />
    </svg>
  );
}

export function TodoIcon(props: ConversationIconProps) {
  return (
    <svg {...baseProps(props)}>
      <path d="M2.75 1h10.5C14.216 1 15 1.784 15 2.75v10.5A1.75 1.75 0 0 1 13.25 15H2.75A1.75 1.75 0 0 1 1 13.25V2.75C1 1.784 1.784 1 2.75 1Zm0 1.5a.25.25 0 0 0-.25.25v10.5c0 .138.112.25.25.25h10.5a.25.25 0 0 0 .25-.25V2.75a.25.25 0 0 0-.25-.25ZM7 4.75h4.5a.75.75 0 0 1 0 1.5H7a.75.75 0 0 1 0-1.5Zm0 2.75h4.5a.75.75 0 0 1 0 1.5H7a.75.75 0 0 1 0-1.5Zm0 2.75h4.5a.75.75 0 0 1 0 1.5H7a.75.75 0 0 1 0-1.5ZM4.25 4.5a.75.75 0 1 1 0 1.5.75.75 0 0 1 0-1.5Zm0 2.75a.75.75 0 1 1 0 1.5.75.75 0 0 1 0-1.5Zm0 2.75a.75.75 0 1 1 0 1.5.75.75 0 0 1 0-1.5Z" />
    </svg>
  );
}

export const TasklistIcon = TodoIcon;

export function ApprovalIcon(props: ConversationIconProps) {
  return (
    <svg {...baseProps(props)}>
      <path d="M8.533.133a1.75 1.75 0 0 0-1.066 0l-5.25 1.68A1.75 1.75 0 0 0 1 3.373v3.972a6.473 6.473 0 0 0 1.906 4.582l3.72 3.63a1.75 1.75 0 0 0 2.448 0l3.72-3.63A6.473 6.473 0 0 0 15 7.345V3.373a1.75 1.75 0 0 0-1.217-1.56Zm-1.066 1.5a.25.25 0 0 1 .152 0l5.25 1.68a.25.25 0 0 1 .173.24v3.972a4.973 4.973 0 0 1-1.467 3.522l-3.72 3.63a.25.25 0 0 1-.35 0l-3.72-3.63A4.973 4.973 0 0 1 2.5 7.345V3.373a.25.25 0 0 1 .174-.24ZM10.72 5.72a.75.75 0 0 1 0 1.06l-3.25 3.25a.75.75 0 0 1-1.06 0L4.7 8.318a.751.751 0 0 1 .018-1.042.751.751 0 0 1 1.042-.018L7 8.44l2.66-2.66a.75.75 0 0 1 1.06 0Z" />
    </svg>
  );
}

export const ShieldCheckIcon = ApprovalIcon;

export function QuestionIcon(props: ConversationIconProps) {
  return (
    <svg {...baseProps(props)}>
      <path d="M8 0a8 8 0 1 1 0 16A8 8 0 0 1 8 0ZM1.5 8a6.5 6.5 0 1 0 13 0 6.5 6.5 0 0 0-13 0Zm4.75-3.5a2.25 2.25 0 0 1 4.5 0c0 .856-.478 1.598-1.187 1.979-.443.238-.674.532-.77.886-.049.182-.073.374-.073.585a.75.75 0 0 1-1.5 0c0-.376.042-.741.133-1.08.27-.996.94-1.565 1.65-1.95.31-.168.497-.417.497-.703a.75.75 0 0 0-1.5 0 .75.75 0 0 1-1.5 0ZM8 12a1 1 0 1 0 0-2 1 1 0 0 0 0 2Z" />
    </svg>
  );
}

export function AttachmentIcon(props: ConversationIconProps) {
  return (
    <svg {...baseProps(props)}>
      <path d="M12.212 3.02a1.753 1.753 0 0 0-2.478.003l-5.83 5.83a3.007 3.007 0 0 0-.88 2.127c0 .795.315 1.551.88 2.116.567.567 1.333.89 2.126.89.79 0 1.548-.321 2.116-.89l5.48-5.48a.75.75 0 0 1 1.061 1.06l-5.48 5.48a4.492 4.492 0 0 1-3.177 1.33c-1.2 0-2.345-.487-3.187-1.33a4.483 4.483 0 0 1-1.32-3.177c0-1.195.475-2.341 1.32-3.186l5.83-5.83a3.008 3.008 0 0 1 5.55 2.112c0 .803-.312 1.554-.878 2.12l-5.219 5.22a1.503 1.503 0 0 1-2.126 0 1.502 1.502 0 0 1 0-2.125l4.06-4.06a.75.75 0 1 1 1.06 1.06l-4.06 4.06a.005.005 0 0 0-.002.002.002.002 0 0 0 .002.002l5.22-5.22a1.753 1.753 0 0 0 .002-2.478Z" />
    </svg>
  );
}

export const PaperclipIcon = AttachmentIcon;

export function IssueIcon(props: ConversationIconProps) {
  return (
    <svg {...baseProps(props)}>
      <path d="M8 9.5a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3Z" />
      <path d="M8 0a8 8 0 1 1 0 16A8 8 0 0 1 8 0ZM1.5 8a6.5 6.5 0 1 0 13 0 6.5 6.5 0 0 0-13 0Z" />
    </svg>
  );
}

export const IssueOpenedIcon = IssueIcon;

export function PullRequestIcon(props: ConversationIconProps) {
  return (
    <svg {...baseProps(props)}>
      <path d="M1.5 3.25a2.25 2.25 0 1 1 3 2.122v5.256a2.251 2.251 0 1 1-1.5 0V5.372A2.25 2.25 0 0 1 1.5 3.25Zm5.677-.177L9.573.677A.25.25 0 0 1 10 .854V2.5h1A2.5 2.5 0 0 1 13.5 5v5.628a2.251 2.251 0 1 1-1.5 0V5a1 1 0 0 0-1-1h-1v1.646a.25.25 0 0 1-.427.177L7.177 3.427a.25.25 0 0 1 0-.354ZM3.75 2.5a.75.75 0 1 0 0 1.5.75.75 0 0 0 0-1.5Zm0 9.5a.75.75 0 1 0 0 1.5.75.75 0 0 0 0-1.5Zm8.25.75a.75.75 0 1 0 1.5 0 .75.75 0 0 0-1.5 0Z" />
    </svg>
  );
}

export const GitPullRequestIcon = PullRequestIcon;

export function GistIcon(props: ConversationIconProps) {
  return (
    <svg {...baseProps(props)}>
      <path d="m11.28 3.22 4.25 4.25a.75.75 0 0 1 0 1.06l-4.25 4.25a.749.749 0 0 1-1.275-.326.749.749 0 0 1 .215-.734L13.94 8l-3.72-3.72a.749.749 0 0 1 .326-1.275.749.749 0 0 1 .734.215Zm-6.56 0a.751.751 0 0 1 1.042.018.751.751 0 0 1 .018 1.042L2.06 8l3.72 3.72a.749.749 0 0 1-.326 1.275.749.749 0 0 1-.734-.215L.47 8.53a.75.75 0 0 1 0-1.06Z" />
    </svg>
  );
}

export const CodeIcon = GistIcon;

export function CopyIcon(props: ConversationIconProps) {
  return (
    <svg {...baseProps(props)}>
      <path d="M0 6.75C0 5.78.78 5 1.75 5h1a.75.75 0 0 1 0 1.5h-1a.25.25 0 0 0-.25.25v7.5c0 .14.11.25.25.25h7.5a.25.25 0 0 0 .25-.25v-1a.75.75 0 0 1 1.5 0v1c0 .97-.78 1.75-1.75 1.75h-7.5C.78 16 0 15.22 0 14.25v-7.5Z" />
      <path d="M5.75 1h6.5C13.22 1 14 1.78 14 2.75v6.5c0 .97-.78 1.75-1.75 1.75h-6.5C4.78 11 4 10.22 4 9.25v-6.5C4 1.78 4.78 1 5.75 1Zm0 1.5a.25.25 0 0 0-.25.25v6.5c0 .14.11.25.25.25h6.5a.25.25 0 0 0 .25-.25v-6.5a.25.25 0 0 0-.25-.25h-6.5Z" />
    </svg>
  );
}

export function StopIcon(props: ConversationIconProps) {
  return (
    <svg {...baseProps(props)}>
      <path d="M3.75 2h8.5C13.216 2 14 2.784 14 3.75v8.5A1.75 1.75 0 0 1 12.25 14h-8.5A1.75 1.75 0 0 1 2 12.25v-8.5C2 2.784 2.784 2 3.75 2Z" />
    </svg>
  );
}

export function RetryIcon(props: ConversationIconProps) {
  return (
    <svg {...baseProps(props)}>
      <path d="M1.705 8.005a.75.75 0 0 1 .834.656 5.5 5.5 0 0 0 9.691 2.832.75.75 0 0 1 1.092 1.026A7 7 0 0 1 1.05 8.84a.75.75 0 0 1 .656-.834ZM8 2.5a5.5 5.5 0 0 1 4.871 2.95.75.75 0 0 1 1.091-1.028A7 7 0 0 0 1.05 7.16a.75.75 0 0 1 1.49.17A5.5 5.5 0 0 1 8 2.5Z" />
    </svg>
  );
}

export const RefreshIcon = RetryIcon;

export function ClockIcon(props: ConversationIconProps) {
  return (
    <svg {...baseProps(props)}>
      <path d="M8 0a8 8 0 1 1 0 16A8 8 0 0 1 8 0ZM1.5 8a6.5 6.5 0 1 0 13 0 6.5 6.5 0 0 0-13 0Zm7-3.25v2.992l2.028.812a.75.75 0 0 1-.557 1.392l-2.5-1A.751.751 0 0 1 7 8.25v-3.5a.75.75 0 0 1 1.5 0Z" />
    </svg>
  );
}

export function ArrowDownIcon(props: ConversationIconProps) {
  return (
    <svg {...baseProps(props)}>
      <path d="M8.75 2.75a.75.75 0 0 0-1.5 0v8.19L3.22 6.91a.75.75 0 0 0-1.06 1.06l5.31 5.31a.75.75 0 0 0 1.06 0l5.31-5.31a.75.75 0 0 0-1.06-1.06L8.75 10.94V2.75Z" />
    </svg>
  );
}

export function ModelIcon(props: ConversationIconProps) {
  return (
    <svg {...baseProps(props)}>
      <path d="M8 1.5a.75.75 0 0 1 .72.54l.9 2.68 2.66.9a.75.75 0 0 1 0 1.41l-2.66.9-.9 2.68a.75.75 0 0 1-1.44 0l-.9-2.68-2.66-.9a.75.75 0 0 1 0-1.41l2.66-.9.9-2.68A.75.75 0 0 1 8 1.5Zm4.5 8.5a.5.5 0 0 1 .48.36l.44 1.32 1.32.44a.5.5 0 0 1 0 .96l-1.32.44-.44 1.32a.5.5 0 0 1-.96 0l-.44-1.32-1.32-.44a.5.5 0 0 1 0-.96l1.32-.44.44-1.32A.5.5 0 0 1 12.5 10Z" />
    </svg>
  );
}

export function ToolIcon(props: ConversationIconProps) {
  return (
    <svg {...baseProps(props)}>
      <path d="M10.6 1.86a3.75 3.75 0 0 1 3.54 5.02.5.5 0 0 1-.82.18L11.25 5.0 9.5 6.75l2.06 2.07a.5.5 0 0 1-.18.82 3.75 3.75 0 0 1-5.02-3.54L2.3 10.15a1.75 1.75 0 1 0 2.47 2.47l4.14-4.06a3.75 3.75 0 0 1 1.69-6.7ZM4.06 11.0a.75.75 0 1 1-1.06 1.06.75.75 0 0 1 1.06-1.06Z" />
    </svg>
  );
}
