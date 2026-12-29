import type { SVGProps } from 'react';

export interface ConversationIconProps extends Omit<SVGProps<SVGSVGElement>, 'width' | 'height'> {
  size?: number;
}

function baseProps({ size = 14, className, ...rest }: ConversationIconProps) {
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

export function TerminalIcon(props: ConversationIconProps) {
  return (
    <svg {...baseProps(props)}>
      <path d="M2.75 2.5h10.5c.97 0 1.75.78 1.75 1.75v7.5c0 .97-.78 1.75-1.75 1.75H2.75C1.78 13.5 1 12.72 1 11.75v-7.5C1 3.28 1.78 2.5 2.75 2.5Zm0 1.5c-.14 0-.25.11-.25.25v7.5c0 .14.11.25.25.25h10.5c.14 0 .25-.11.25-.25v-7.5c0-.14-.11-.25-.25-.25H2.75Zm1.6 1.97a.5.5 0 0 1 .7.03l2 2a.5.5 0 0 1 0 .72l-2 2a.5.5 0 1 1-.7-.72L5.88 8.5 4.35 6.97a.5.5 0 0 1 0-.7v-.02Zm3.4 3.53h3a.5.5 0 1 1 0 1h-3a.5.5 0 1 1 0-1Z" />
    </svg>
  );
}

export function FileIcon(props: ConversationIconProps) {
  return (
    <svg {...baseProps(props)}>
      <path d="M3.75 1.5h5.19c.46 0 .9.18 1.23.51l2.32 2.32c.33.33.51.77.51 1.23v7.69c0 .97-.78 1.75-1.75 1.75h-7.5c-.97 0-1.75-.78-1.75-1.75V3.25c0-.97.78-1.75 1.75-1.75Zm0 1.5c-.14 0-.25.11-.25.25v9.5c0 .14.11.25.25.25h7.5c.14 0 .25-.11.25-.25V5.75h-2.25c-.41 0-.75-.34-.75-.75V3H3.75Z" />
    </svg>
  );
}

export function SearchIcon(props: ConversationIconProps) {
  return (
    <svg {...baseProps(props)}>
      <path d="M7 2a5 5 0 0 1 3.96 8.06l2.99 2.99a.5.5 0 1 1-.7.7l-3-2.98A5 5 0 1 1 7 2Zm0 1.5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7Z" />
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

export function ChevronRightIcon(props: ConversationIconProps) {
  return (
    <svg {...baseProps(props)}>
      <path d="M6.22 3.22a.75.75 0 0 1 1.06 0l4.25 4.25a.75.75 0 0 1 0 1.06l-4.25 4.25a.75.75 0 0 1-1.06-1.06L9.94 8 6.22 4.28a.75.75 0 0 1 0-1.06Z" />
    </svg>
  );
}

export function CopyIcon(props: ConversationIconProps) {
  return (
    <svg {...baseProps(props)}>
      <path d="M0 6.75C0 5.78.78 5 1.75 5h1a.75.75 0 0 1 0 1.5h-1a.25.25 0 0 0-.25.25v7.5c0 .14.11.25.25.25h7.5a.25.25 0 0 0 .25-.25v-1a.75.75 0 0 1 1.5 0v1c0 .97-.78 1.75-1.75 1.75h-7.5C.78 16 0 15.22 0 14.25v-7.5Z" />
      <path d="M5.75 1h6.5C13.22 1 14 1.78 14 2.75v6.5c0 .97-.78 1.75-1.75 1.75h-6.5C4.78 11 4 10.22 4 9.25v-6.5C4 1.78 4.78 1 5.75 1Zm0 1.5a.25.25 0 0 0-.25.25v6.5c0 .14.11.25.25.25h6.5a.25.25 0 0 0 .25-.25v-6.5a.25.25 0 0 0-.25-.25h-6.5Z" />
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
