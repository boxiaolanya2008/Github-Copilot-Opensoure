import type { SVGProps } from 'react';

export interface SettingsIconProps extends Omit<SVGProps<SVGSVGElement>, 'width' | 'height'> {
  size?: number;
}

function createIcon(paths: string[]) {
  return function SettingsIcon({ size = 16, ...props }: SettingsIconProps) {
    return (
      <svg
        xmlns="http://www.w3.org/2000/svg"
        viewBox="0 0 16 16"
        width={size}
        height={size}
        fill="none"
        stroke="currentColor"
        strokeWidth={1.4}
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
        focusable="false"
        className="block shrink-0"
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
  'M6.7 1.5 H9.3 L9.7 3.1 L11.3 4 L12.9 3.5 L14.2 5.7 L13 6.8 V9.2 L14.2 10.3 L12.9 12.5 L11.3 12 L9.7 12.9 L9.3 14.5 H6.7 L6.3 12.9 L4.7 12 L3.1 12.5 L1.8 10.3 L3 9.2 V6.8 L1.8 5.7 L3.1 3.5 L4.7 4 L6.3 3.1 Z',
  'M8 10.2 a 2.2 2.2 0 1 0 0 -4.4 a 2.2 2.2 0 0 0 0 4.4 Z',
]);

export const NotificationsIcon = createIcon([
  'M3.46 6.04 a 4.54 4.54 0 1 1 9.07 0 c0 3.4 1.36 4.54 1.36 4.54 H2.1 s1.36 -1.13 1.36 -4.54 Z',
  'M6.41 13.41 a 1.7 1.7 0 0 0 3.18 0',
]);

export const SessionsIcon = createIcon(['M1.5 2.09 h13 v8.86 H6.82 l-3.55 2.95 v-2.95 H1.5 V2.09 Z']);

export const ComputerUseIcon = createIcon([
  'M1.5 2.31 h13 v8.67 H1.5 V2.31 Z',
  'M5.29 13.69 h5.42',
  'M8 10.98 v2.71',
]);

export const NetworkIcon = createIcon([
  'M8 1.5 a 6.5 6.5 0 1 0 0 13 a 6.5 6.5 0 0 0 0 -13 Z',
  'M1.5 8 h13',
  'M8 1.5 c2 2 2 11 0 13 c-2 -2 -2 -11 0 -13 Z',
]);

export const PaletteIcon = createIcon([
  'M8 1.5 a 6.5 6.5 0 0 0 0 13 c1 0 1.6 -0.7 1.6 -1.5 c0 -0.9 -0.6 -1.3 -0.6 -2 c0 -0.7 0.6 -1.2 1.4 -1.2 h1.4 c1.4 0 2.7 -1.1 2.7 -2.8 C14.5 4 11.6 1.5 8 1.5 Z',
  'M4.6 7.2 h0.01 M6.8 4.7 h0.01 M9.5 4.5 h0.01 M11.8 6.6 h0.01',
]);

export const ModelProvidersIcon = createIcon([
  'M8 1.5 L13.5 4.7 v6.6 L8 14.5 L2.5 11.3 V4.7 L8 1.5 Z',
  'M2.5 4.7 L8 7.9 l5.5 -3.2 M8 7.9 V14.5',
]);

export const AccessibilityIcon = createIcon([
  'M8 3.65 a 1.08 1.08 0 1 0 0 -2.15 a 1.08 1.08 0 0 0 0 2.15 Z',
  'M2.62 5.12 l3.52 0.68 L8 6.19 l1.86 -0.39 l3.52 -0.68',
  'M8 6.19 v3.42 l2.64 4.89 M8 9.61 l-2.64 4.89',
]);

export const CloudProjectsIcon = createIcon(['M4.2 12.41 h7.26 a 2.82 2.82 0 0 0 0.4 -5.65 A 4.04 4.04 0 0 0 4.3 5.85 A 3.33 3.33 0 0 0 4.2 12.41 Z']);

export const VoiceIcon = createIcon([
  'M8 1.5 a 2.31 2.31 0 0 0 -2.31 2.31 v3.67 a 2.31 2.31 0 0 0 4.61 0 V3.81 A 2.31 2.31 0 0 0 8 1.5 Z',
  'M3.6 7.27 a 4.4 4.4 0 0 0 8.81 0',
  'M8 11.67 v2.83 M5.38 14.5 h5.24',
]);

export const AccountIcon = createIcon([
  'M8 7.78 a 3.14 3.14 0 1 0 0 -6.28 A 3.14 3.14 0 0 0 8 7.78 Z',
  'M1.84 14.5 a 6.16 6.16 0 0 1 12.33 0',
]);

export const GitHubIcon = createIcon(['M8.13 1.63 a 6.47 6.47 0 0 0 -2.09 12.65 c0.3 0.1 0.5 -0.1 0.5 -0.4 v-1.29 c-1.79 0.4 -2.19 -0.8 -2.19 -0.8 c-0.3 -0.8 -0.7 -1 -1 -1 c-0.6 -0.4 0.1 -0.4 0.1 -0.4 c0.7 0.1 1.1 0.7 1.1 0.7 c0.6 1.1 1.59 0.8 1.99 0.6 c0.1 -0.5 0.2 -0.8 0.4 -1 c-1.39 -0.2 -2.89 -0.7 -2.89 -3.19 c0 -0.7 0.3 -1.29 0.7 -1.79 c-0.1 -0.2 -0.3 -0.9 0.1 -1.79 c0 0 0.6 -0.2 1.79 0.7 a 6.17 6.17 0 0 1 3.29 0 c1.2 -0.9 1.79 -0.7 1.79 -0.7 c0.4 0.9 0.2 1.59 0.1 1.79 c0.4 0.5 0.7 1.1 0.7 1.79 c0 2.49 -1.49 2.99 -2.89 3.19 c0.2 0.2 0.4 0.6 0.4 1.2 v1.79 c0 0.3 0.2 0.5 0.5 0.4 A 6.47 6.47 0 0 0 8.13 1.63 Z']);

export const ExperimentalIcon = createIcon([
  'M5.94 1.5 h4.13 M6.76 1.5 v4.33 L2.74 12.33 a 1.44 1.44 0 0 0 1.24 2.17 h8.05 a 1.44 1.44 0 0 0 1.24 -2.17 L9.24 5.83 V1.5',
  'M4.29 10.27 h7.43',
]);

export const DevelopersIcon = createIcon(['M5.29 4.21 L1.5 8 l3.79 3.79 M10.71 4.21 L14.5 8 l-3.79 3.79 M9.08 2.04 l-2.17 11.92']);

export const CompanionDevicesIcon = createIcon([
  'M5.05 1.5 h5.91 a 1.77 1.77 0 0 1 1.77 1.77 v9.45 a 1.77 1.77 0 0 1 -1.77 1.77 h-5.91 A 1.77 1.77 0 0 1 3.27 12.73 V3.27 a 1.77 1.77 0 0 1 1.77 -1.77 Z',
  'M6.23 4.45 h3.55 M6.23 7.41 h3.55 M8 11.55 h0.01',
]);

export const ManagedSettingsIcon = createIcon([
  'M8 1.5 L13 3.5 v4.1 c0 3 -2.1 5.6 -5 6.9 c-2.9 -1.3 -5 -3.9 -5 -6.9 V3.5 L8 1.5 Z',
  'M5.8 8 L7.4 9.6 L10.4 6.4',
]);

export const ExpFlagsIcon = createIcon([
  'M2.98 1.5 v13',
  'M3.57 2.68 h9.45 l-2.13 3.07 L13.02 8.83 H3.57',
]);

export const AgencyIcon = createIcon([
  'M2.5 13 V6 l4 -3 v10 M6.5 13 V7.5 l5 -3 v8.5 M11.5 13 V9 l2 -1.5 v5.5',
  'M1.5 13 h13',
]);

export const EnvironmentsIcon = createIcon([
  'M1.5 2.09 h13 v8.27 h-13 v-8.27 Z',
  'M5.05 13.91 h5.91 M8 10.36 v3.55',
  'M4.45 5.64 h0.01 M6.82 5.64 h0.01',
]);

export const McpServersIcon = createIcon([
  'M8 1.5 L13.93 4.81 v6.39 L8 14.5 L2.07 11.19 V4.81 L8 1.5 Z',
  'M4.81 6.52 h6.39 v4.11 H4.81 V6.52 Z',
]);

export const PluginsIcon = createIcon(['M5.74 1.5 v2.48 H3.71 A 1.35 1.35 0 0 0 2.36 5.34 v2.6 h2.48 a 1.58 1.58 0 1 1 0 3.16 H2.36 v2.6 A 1.35 1.35 0 0 0 3.71 14.48 h2.6 v-2.48 a 1.58 1.58 0 1 1 3.16 0 V14.48 h2.6 A 1.35 1.35 0 0 0 13.64 13.13 V10.53 h-2.48 a 1.58 1.58 0 1 1 0 -3.16 H13.64 V5.34 a 1.35 1.35 0 0 0 -1.35 -1.35 H9.69 V1.5 H5.74 Z']);

export const SkillsIcon = createIcon(['M8 1.84 L10.02 5.87 l4.48 0.67 l-3.25 3.14 l0.78 4.48 L8 12.15 l-4.03 2.02 l0.78 -4.48 l-3.25 -3.14 l4.48 -0.67 L8 1.84 Z']);

export const UpdatesIcon = createIcon([
  'M8 1.8 v7.4',
  'M5 6.4 L8 9.4 L11 6.4',
  'M2.4 10.8 V13 a 1.2 1.2 0 0 0 1.2 1.2 h8.8 a 1.2 1.2 0 0 0 1.2 -1.2 v-2.2',
]);

export const SearchIcon = createIcon([
  'M6.75 11.25 a 4.5 4.5 0 1 0 0 -9 a 4.5 4.5 0 0 0 0 9 Z',
  'M10.05 10.05 L13.75 13.75',
]);

export const CloseIcon = createIcon(['M3.5 3.5 l9 9 M12.5 3.5 l-9 9']);

export const FolderIcon = createIcon(['M1.8 4.2 A 1.2 1.2 0 0 1 3 3 h3 l1.4 1.5 H13 a 1.2 1.2 0 0 1 1.2 1.2 v6.1 A 1.2 1.2 0 0 1 13 13 H3 a 1.2 1.2 0 0 1 -1.2 -1.2 V4.2 Z']);

export const CheckIcon = createIcon(['M3 8.25 L6.5 11.75 L13 4.25']);

export const ChevronDownIcon = createIcon(['M4 6 l4 4 l4 -4']);

export const SettingsTabIcon = {
  general: GeneralIcon,
  updates: UpdatesIcon,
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
