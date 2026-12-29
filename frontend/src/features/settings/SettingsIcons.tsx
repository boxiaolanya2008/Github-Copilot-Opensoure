import type { SVGProps } from 'react';

export interface SettingsIconProps extends Omit<SVGProps<SVGSVGElement>, 'width' | 'height'> {
  size?: number;
}

function createIcon(paths: string[], viewBox = '0 0 16 16') {
  return function SettingsIcon({ size = 16, ...props }: SettingsIconProps) {
    return (
      <svg
        xmlns="http://www.w3.org/2000/svg"
        viewBox={viewBox}
        width={size}
        height={size}
        fill="none"
        stroke="currentColor"
        strokeWidth={1.4}
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
        focusable="false"
        {...props}
      >
        {paths.map((d, index) => (
          <path key={index} d={d} />
        ))}
      </svg>
    );
  };
}

export const GeneralIcon = createIcon([
  'M6.7 1.5h2.6l.4 1.6 1.6.9 1.6-.5 1.3 2.2-1.2 1.1v1.8l1.2 1.1-1.3 2.2-1.6-.5-1.6.9-.4 1.6H6.7l-.4-1.6-1.6-.9-1.6.5-1.3-2.2 1.2-1.1V5.8L1.8 4.7l1.3-2.2 1.6.5 1.6-.9.4-1.6Z',
  'M8 10.2a2.2 2.2 0 1 0 0-4.4 2.2 2.2 0 0 0 0 4.4Z',
]);

export const NotificationsIcon = createIcon([
  'M4 6.5a4 4 0 1 1 8 0c0 3 1.2 4 1.2 4H2.8s1.2-1 1.2-4Z',
  'M6.6 13a1.5 1.5 0 0 0 2.8 0',
]);

export const SessionsIcon = createIcon([
  'M2.5 3.5h11v7.5H7l-3 2.5v-2.5H2.5V3.5Z',
]);

export const ComputerUseIcon = createIcon([
  'M2 3h12v8H2V3Z',
  'M5.5 13.5h5',
  'M8 11v2.5',
]);

export const NetworkIcon = createIcon([
  'M8 1.5a6.5 6.5 0 1 0 0 13 6.5 6.5 0 0 0 0-13Z',
  'M1.5 8h13',
  'M8 1.5c2 2 2 11 0 13-2-2-2-11 0-13Z',
]);

export const PaletteIcon = createIcon([
  'M8 1.5a6.5 6.5 0 0 0 0 13c1 0 1.6-.7 1.6-1.5 0-.9-.6-1.3-.6-2 0-.7.6-1.2 1.4-1.2h1.4c1.4 0 2.7-1.1 2.7-2.8C14.5 4 11.6 1.5 8 1.5Z',
  'M4.6 7.2h.01M6.8 4.7h.01M9.5 4.5h.01M11.8 6.6h.01',
]);

export const ModelProvidersIcon = createIcon([
  'M8 1.5 13.5 4.7v6.6L8 14.5 2.5 11.3V4.7L8 1.5Z',
  'M2.5 4.7 8 7.9l5.5-3.2M8 7.9V14.5',
]);

export const AccessibilityIcon = createIcon([
  'M8 3.4a1.1 1.1 0 1 0 0-2.2 1.1 1.1 0 0 0 0 2.2Z',
  'M2.5 4.9l3.6.7L8 6l1.9-.4 3.6-.7',
  'M8 6v3.5l2.7 5M8 9.5l-2.7 5',
]);

export const CloudProjectsIcon = createIcon([
  'M4.5 12.5h7.2a2.8 2.8 0 0 0 .4-5.6A4 4 0 0 0 4.6 6 3.3 3.3 0 0 0 4.5 12.5Z',
]);

export const VoiceIcon = createIcon([
  'M8 1.8a2.2 2.2 0 0 0-2.2 2.2v3.5a2.2 2.2 0 0 0 4.4 0V4A2.2 2.2 0 0 0 8 1.8Z',
  'M3.8 7.3a4.2 4.2 0 0 0 8.4 0',
  'M8 11.5v2.7M5.5 14.2h5',
]);

export const AccountIcon = createIcon([
  'M8 8a2.8 2.8 0 1 0 0-5.6A2.8 2.8 0 0 0 8 8Z',
  'M2.5 14a5.5 5.5 0 0 1 11 0',
]);

export const GitHubIcon = createIcon([
  'M8 1.5a6.5 6.5 0 0 0-2.1 12.7c.3.1.5-.1.5-.4v-1.3c-1.8.4-2.2-.8-2.2-.8-.3-.8-.7-1-1-1-.6-.4.1-.4.1-.4.7.1 1.1.7 1.1.7.6 1.1 1.6.8 2 .6.1-.5.2-.8.4-1-1.4-.2-2.9-.7-2.9-3.2 0-.7.3-1.3.7-1.8-.1-.2-.3-.9.1-1.8 0 0 .6-.2 1.8.7a6.2 6.2 0 0 1 3.3 0c1.2-.9 1.8-.7 1.8-.7.4.9.2 1.6.1 1.8.4.5.7 1.1.7 1.8 0 2.5-1.5 3-2.9 3.2.2.2.4.6.4 1.2v1.8c0 .3.2.5.5.4A6.5 6.5 0 0 0 8 1.5Z',
]);

export const ExperimentalIcon = createIcon([
  'M6 1.5h4M6.8 1.5v4.2L2.9 12a1.4 1.4 0 0 0 1.2 2.1h7.8a1.4 1.4 0 0 0 1.2-2.1L9.2 5.7V1.5',
  'M4.4 10h7.2',
]);

export const DevelopersIcon = createIcon([
  'M5.5 4.5 2 8l3.5 3.5M10.5 4.5 14 8l-3.5 3.5M9 2.5l-2 11',
]);

export const CompanionDevicesIcon = createIcon([
  'M5.5 2.5h5a1.5 1.5 0 0 1 1.5 1.5v8a1.5 1.5 0 0 1-1.5 1.5h-5A1.5 1.5 0 0 1 4 12V4a1.5 1.5 0 0 1 1.5-1.5Z',
  'M6.5 5h3M6.5 7.5h3M8 11h.01',
]);

export const ManagedSettingsIcon = createIcon([
  'M8 1.5 13 3.5v4.1c0 3-2.1 5.6-5 6.9-2.9-1.3-5-3.9-5-6.9V3.5L8 1.5Z',
  'M5.8 8 7.4 9.6 10.4 6.4',
]);

export const ExpFlagsIcon = createIcon([
  'M3.5 2.5v11',
  'M4 3.5h8l-1.8 2.6L12 8.7H4',
]);

export const AgencyIcon = createIcon([
  'M2.5 13.5V6.5l4-3v10M6.5 13.5V8l5-3v8.5M11.5 13.5V9.5l2-1.5v5.5',
  'M1.5 13.5h13',
]);

export const EnvironmentsIcon = createIcon([
  'M2.5 3.5h11v7h-11v-7Z',
  'M5.5 13.5h5M8 10.5v3',
  'M5 6.5h.01M7 6.5h.01',
]);

export const McpServersIcon = createIcon([
  'M8 1.8 13.2 4.7v5.6L8 13.2 2.8 10.3V4.7L8 1.8Z',
  'M5.2 6.2h5.6v3.6H5.2V6.2Z',
]);

export const PluginsIcon = createIcon([
  'M6 2.5v2.2H4.2A1.2 1.2 0 0 0 3 5.9v2.3h2.2a1.4 1.4 0 1 1 0 2.8H3v2.3A1.2 1.2 0 0 0 4.2 14h2.3v-2.2a1.4 1.4 0 1 1 2.8 0V14h2.3A1.2 1.2 0 0 0 13 12.8V10.5h-2.2a1.4 1.4 0 1 1 0-2.8H13V5.9a1.2 1.2 0 0 0-1.2-1.2H9.5V2.5H6Z',
]);

export const SkillsIcon = createIcon([
  'M8 1.8 9.8 5.4l4 .6-2.9 2.8.7 4L8 11l-3.6 1.8.7-4-2.9-2.8 4-.6L8 1.8Z',
]);

export const SearchIcon = createIcon([
  'M7 11.5a4.5 4.5 0 1 0 0-9 4.5 4.5 0 0 0 0 9Z',
  'M10.3 10.3 14 14',
]);

export const CloseIcon = createIcon(['M3.5 3.5l9 9M12.5 3.5l-9 9']);

export const FolderIcon = createIcon([
  'M1.8 4.2A1.2 1.2 0 0 1 3 3h3l1.4 1.5H13a1.2 1.2 0 0 1 1.2 1.2v6.1A1.2 1.2 0 0 1 13 13H3a1.2 1.2 0 0 1-1.2-1.2V4.2Z',
]);

export const CheckIcon = createIcon(['M3 8.5 6.5 12 13 4.5']);

export const ChevronDownIcon = createIcon(['M4 6l4 4 4-4']);

export const SettingsTabIcon = {
  general: GeneralIcon,
  notifications: NotificationsIcon,
  sessions: SessionsIcon,
  'computer-use': ComputerUseIcon,
  network: NetworkIcon,
  themes: PaletteIcon,
  'model-providers': ModelProvidersIcon,
  accessibility: AccessibilityIcon,
  'cloud-projects': CloudProjectsIcon,
  voice: VoiceIcon,
  account: AccountIcon,
  github: GitHubIcon,
  experimental: ExperimentalIcon,
  developers: DevelopersIcon,
  'companion-devices': CompanionDevicesIcon,
  'managed-settings': ManagedSettingsIcon,
  'exp-flags': ExpFlagsIcon,
  agency: AgencyIcon,
  environments: EnvironmentsIcon,
  'mcp-servers': McpServersIcon,
  plugins: PluginsIcon,
  skills: SkillsIcon,
} as const;
