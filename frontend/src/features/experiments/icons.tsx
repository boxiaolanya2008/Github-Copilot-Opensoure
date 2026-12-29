import type { ReactNode, SVGProps } from 'react';

interface IconProps extends Omit<SVGProps<SVGSVGElement>, 'children'> {
  size?: number;
}

function SvgIcon({ size = 16, children, ...rest }: IconProps & { children: ReactNode }) {
  return (
    <svg
      aria-hidden="true"
      width={size}
      height={size}
      viewBox="0 0 16 16"
      fill="currentColor"
      className={rest.className}
      {...rest}
    >
      {children}
    </svg>
  );
}

export function SearchIcon(props: IconProps) {
  return (
    <SvgIcon {...props}>
      <path d="M10.68 11.74a6 6 0 0 1-7.922-8.982 6 6 0 0 1 8.982 7.922l3.04 3.04a.749.749 0 0 1-.326 1.275.749.749 0 0 1-.734-.215ZM11.5 7a4.499 4.499 0 1 0-8.997 0A4.499 4.499 0 0 0 11.5 7Z" />
    </SvgIcon>
  );
}

export function CloseIcon(props: IconProps) {
  return (
    <SvgIcon {...props}>
      <path d="M3.72 3.72a.75.75 0 0 1 1.06 0L8 6.94l3.22-3.22a.749.749 0 0 1 1.275.326.749.749 0 0 1-.215.734L9.06 8l3.22 3.22a.749.749 0 0 1-.326 1.275.749.749 0 0 1-.734-.215L8 9.06l-3.22 3.22a.751.751 0 0 1-1.042-.018.751.751 0 0 1-.018-1.042L6.94 8 3.72 4.78a.75.75 0 0 1 0-1.06Z" />
    </SvgIcon>
  );
}

export function RestartIcon(props: IconProps) {
  return (
    <SvgIcon {...props}>
      <path d="M8 2.5a5.5 5.5 0 0 0-5.5 5.5.75.75 0 0 1-1.5 0 7 7 0 0 1 12.04-4.865V2.25a.75.75 0 0 1 1.5 0v3.25a.75.75 0 0 1-.75.75H10.25a.75.75 0 0 1 0-1.5h1.36A5.5 5.5 0 0 0 8 2.5Zm5.5 5.5a.75.75 0 0 1 .75.75 7 7 0 0 1-12.04 4.865V14a.75.75 0 0 1-1.5 0v-3.25a.75.75 0 0 1 .75-.75h3.25a.75.75 0 0 1 0 1.5H3.44A5.5 5.5 0 0 0 13.5 8a.75.75 0 0 1 .75-.75Z" />
    </SvgIcon>
  );
}

export function NoExperimentsIcon(props: IconProps) {
  return (
    <SvgIcon {...props}>
      <path d="M4.75 0.5a.75.75 0 0 1 .75.75V2h5V1.25a.75.75 0 0 1 1.5 0V2h2A1.75 1.75 0 0 1 15.75 3.75v10.5A1.75 1.75 0 0 1 14 16H2A1.75 1.75 0 0 1 .25 14.25V3.75A1.75 1.75 0 0 1 2 2h2V1.25a.75.75 0 0 1 .75-.75ZM2 3.5a.25.25 0 0 0-.25.25V6h12.5V3.75a.25.25 0 0 0-.25-.25H2Zm12.25 4H1.75v6.75c0 .138.112.25.25.25h12a.25.25 0 0 0 .25-.25Z" />
    </SvgIcon>
  );
}
