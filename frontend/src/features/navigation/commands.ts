import { PATHS } from '@/router/paths';

export interface KeybindingDefault {
  keys: string;
  hintKeys: string[];
  useKeyCode?: boolean;
}

export interface CommandKeyboardPolicy {
  section: string;
  contexts: string[];
  defaultBindings: KeybindingDefault[];
  inFormFields?: boolean;
  repeats?: boolean;
  remappable?: boolean;
  keyArg?: string;
  phase?: 'capture' | 'bubble';
  ignoreShortcutsToggle?: boolean;
}

export interface NavigationCommandDefinition {
  id: string;
  label: string;
  description: string;
  keywords?: string[];
  route?: string;
  keyboard?: CommandKeyboardPolicy;
}

export const NAVIGATION_COMMANDS: readonly NavigationCommandDefinition[] = [
  {
    id: 'navigation.home',
    label: 'Go to Home',
    description: 'Show the home page.',
    keywords: ['go-to-home', 'home'],
    route: PATHS.home,
  },
  {
    id: 'navigation.sign-in',
    label: 'Sign in',
    description: 'Sign in to GitHub.',
    keywords: ['sign in', 'signin', 'login', 'log in', 'account', 'github', 'authenticate'],
    route: PATHS.signIn,
  },
  {
    id: 'navigation.onboarding',
    label: 'Onboarding',
    description: 'Open the onboarding setup flow.',
    keywords: ['onboarding', 'setup', 'welcome', 'get started'],
    route: PATHS.onboardingReset,
  },
  {
    id: 'navigation.get-started',
    label: 'Get started',
    description: 'Getting started checklist',
    keywords: ['get started', 'getting started', 'onboarding', 'checklist', 'setup'],
    route: PATHS.getStarted,
  },
  {
    id: 'navigation.my-copilot',
    label: 'Go to My Copilot',
    description: 'Open My Copilot.',
    route: '/my-copilot',
  },
  {
    id: 'navigation.dashboards',
    label: 'Go to Dashboards',
    description: 'Open Dashboards.',
    route: '/spaces',
  },
  {
    id: 'navigation.issues',
    label: 'Go to Issues',
    description: 'Show your issues.',
    keywords: ['go-to-issues', 'issues', 'my-work'],
    route: '/issues',
  },
  {
    id: 'navigation.pulls',
    label: 'Go to Pull requests',
    description: 'Show your pull requests.',
    keywords: ['go-to-pull-requests', 'pulls', 'prs', 'my-work'],
    route: '/pulls',
  },
  {
    id: 'navigation.security',
    label: 'Go to Security',
    description: 'Open Security.',
    keywords: ['go-to-security', 'security', 'alerts'],
    route: '/security',
  },
  {
    id: 'navigation.automations',
    label: 'Go to Automations',
    description: 'Show your automations.',
    keywords: ['go-to-automations', 'automations', 'tasks'],
    route: '/workflows',
  },
  {
    id: 'navigation.customize',
    label: 'Customize',
    description: 'Manage extensions and integrations.',
    keywords: ['customize', 'extensions', 'plugins', 'skills', 'marketplace'],
    route: '/extensions',
  },
  {
    id: 'navigation.conversation.open',
    label: 'Open conversation',
    description: 'Open an existing chat or project conversation.',
  },
  {
    id: 'navigation.manage-sessions',
    label: 'Manage sessions',
    description: 'Show recent and archived sessions and the disk they use.',
    keywords: ['recent', 'archived', 'storage', 'disk', 'cleanup', 'delete sessions'],
    route: '/chats',
  },
  {
    id: 'navigation.new-session',
    label: 'New session',
    description: 'Start a new session.',
    keywords: ['new', 'new session', 'start', 'create'],
    route: '/new',
  },
  {
    id: 'navigation.search',
    label: 'Search…',
    description: 'Search sessions, workspaces, and GitHub.',
    keywords: ['search', 'find', 'go-to-search'],
    route: '/search',
  },
  {
    id: 'navigation.workspaces',
    label: 'Open workspace',
    description: 'Open the workspaces view.',
    keywords: ['workspace', 'workspaces', 'open workspace'],
    route: '/workspaces',
  },
  {
    id: 'app.workspace.open-folder',
    label: 'Open folder…',
    description: 'Open a local folder in a new session.',
    keywords: ['open folder', 'folder', 'directory', 'local'],
  },
  {
    id: 'navigation.right-panel.toggle',
    label: 'Toggle right panel',
    description: 'Show or hide the right side panel.',
    keywords: ['panel', 'right panel', 'toggle panel'],
  },
  {
    id: 'navigation.history.back',
    label: 'Go back',
    description: 'Navigate to the previous location.',
    keywords: ['back', 'history'],
    keyboard: {
      section: 'Navigation',
      contexts: ['global'],
      defaultBindings: [{ keys: 'mod+[', hintKeys: ['mod', '['] }],
      inFormFields: true,
      repeats: true,
    },
  },
  {
    id: 'navigation.history.forward',
    label: 'Go forward',
    description: 'Navigate to the next location in history.',
    keywords: ['forward', 'history'],
    keyboard: {
      section: 'Navigation',
      contexts: ['global'],
      defaultBindings: [{ keys: 'mod+]', hintKeys: ['mod', ']'] }],
      inFormFields: true,
      repeats: true,
    },
  },
  {
    id: 'navigation.session.previous',
    label: 'Previous session',
    description: 'Navigate to the previous session in the sidebar.',
    keywords: ['previous session', 'navigate'],
    keyboard: {
      section: 'Navigation',
      contexts: ['global'],
      defaultBindings: [{ keys: 'mod+shift+BracketLeft', hintKeys: ['mod', 'shift', '['], useKeyCode: true }],
      inFormFields: true,
      repeats: true,
    },
  },
  {
    id: 'navigation.session.next',
    label: 'Next session',
    description: 'Navigate to the next session in the sidebar.',
    keywords: ['next session', 'navigate'],
    keyboard: {
      section: 'Navigation',
      contexts: ['global'],
      defaultBindings: [{ keys: 'mod+shift+BracketRight', hintKeys: ['mod', 'shift', ']'], useKeyCode: true }],
      inFormFields: true,
      repeats: true,
    },
  },
  {
    id: 'navigation.landmark.previous',
    label: 'Previous region',
    description: 'Move focus to the previous major region of the app.',
    keywords: ['landmark', 'region', 'zone', 'pane', 'skip', 'f6'],
    keyboard: {
      section: 'Navigation',
      contexts: ['global'],
      defaultBindings: [{ keys: 'shift+f6', hintKeys: ['shift', 'F6'] }],
      remappable: false,
      inFormFields: true,
      repeats: true,
      ignoreShortcutsToggle: true,
      phase: 'capture',
    },
  },
  {
    id: 'navigation.landmark.next',
    label: 'Next region',
    description: 'Move focus to the next major region of the app.',
    keywords: ['landmark', 'region', 'zone', 'pane', 'skip', 'f6'],
    keyboard: {
      section: 'Navigation',
      contexts: ['global'],
      defaultBindings: [{ keys: 'f6', hintKeys: ['F6'] }],
      remappable: false,
      inFormFields: true,
      repeats: true,
      ignoreShortcutsToggle: true,
      phase: 'capture',
    },
  },
  {
    id: 'navigation.sidebar.toggle',
    label: 'Toggle sidebar',
    description: 'Show or hide the main sidebar.',
    keywords: ['sidebar', 'toggle'],
    keyboard: {
      section: 'Navigation',
      contexts: ['global'],
      defaultBindings: [{ keys: 'mod+b', hintKeys: ['mod', 'b'] }],
      inFormFields: true,
    },
  },
  {
    id: 'app.settings.open',
    label: 'Open settings',
    description: 'Open Settings.',
    keywords: ['go-to-settings', 'settings', 'preferences'],
    route: '/settings',
    keyboard: {
      section: 'General',
      contexts: ['global'],
      defaultBindings: [{ keys: 'mod+,', hintKeys: ['mod', ','] }],
      inFormFields: true,
    },
  },
  {
    id: 'app.quick-open',
    label: 'Command palette',
    description: 'Open the app-wide quick open dialog.',
    keywords: ['quick open', 'search', 'jump', 'palette'],
    keyboard: {
      section: 'General',
      contexts: ['global'],
      defaultBindings: [
        { keys: 'mod+k', hintKeys: ['mod', 'k'] },
        { keys: 'mod+shift+p', hintKeys: ['mod', 'shift', 'p'] },
      ],
      inFormFields: true,
    },
  },
  {
    id: 'app.shortcuts.help',
    label: 'View keyboard shortcuts',
    description: 'Open the keyboard shortcuts help dialog.',
    keywords: ['keyboard shortcuts', 'hotkeys', 'keybindings', 'bindings', 'commands', 'keys', 'help'],
    keyboard: {
      section: 'General',
      contexts: ['global'],
      defaultBindings: [{ keys: 'shift+?', hintKeys: ['?'] }],
    },
  },
  {
    id: 'app.workspace.jump',
    label: 'Go to session by number',
    description: 'Jump to a visible session by number.',
    keywords: ['switch workspace', 'go to session', 'jump'],
    keyboard: {
      section: 'General',
      contexts: ['global'],
      defaultBindings: [
        {
          keys: 'mod+1,mod+2,mod+3,mod+4,mod+5,mod+6,mod+7,mod+8,mod+9',
          hintKeys: ['mod', '1–9'],
          useKeyCode: true,
        },
      ],
      remappable: false,
      inFormFields: true,
      keyArg: 'position',
    },
  },
  {
    id: 'app.workspace.next-unread',
    label: 'Next unread session',
    description: 'Jump to the next unread session.',
    keywords: ['next unread', 'session'],
    keyboard: {
      section: 'General',
      contexts: ['global'],
      defaultBindings: [{ keys: 'mod+u', hintKeys: ['mod', 'u'] }],
      inFormFields: true,
    },
  },
];

const NAVIGATION_COMMAND_BY_ID = new Map(NAVIGATION_COMMANDS.map((command) => [command.id, command]));

export function getNavigationCommand(commandId: string): NavigationCommandDefinition | undefined {
  return NAVIGATION_COMMAND_BY_ID.get(commandId);
}

export const PALETTE_ACTION_COMMAND_IDS = [
  'navigation.new-session',
  'app.workspace.open-folder',
  'navigation.workspaces',
  'navigation.search',
] as const;

export const PALETTE_VIEW_COMMAND_IDS = [
  'navigation.sidebar.toggle',
  'navigation.right-panel.toggle',
] as const;

export const PALETTE_NAVIGATION_COMMAND_IDS = [
  'navigation.home',
  'navigation.sign-in',
  'navigation.onboarding',
  'navigation.get-started',
  'navigation.my-copilot',
  'navigation.manage-sessions',
  'navigation.issues',
  'navigation.pulls',
  'navigation.automations',
  'navigation.security',
  'navigation.dashboards',
  'navigation.customize',
  'app.settings.open',
] as const;

export const SESSION_NAVIGATION_COMMAND_IDS = [
  'navigation.session.previous',
  'navigation.session.next',
  'app.workspace.next-unread',
] as const;
