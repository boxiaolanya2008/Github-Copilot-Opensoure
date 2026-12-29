export type ShortcutContext = 'global' | 'palette' | 'workspace';

export interface ShortcutCommand {
  id: string;
  label: string;
  description: string;
  keywords: string[];
  section: 'General' | 'Navigation';
  contexts: ShortcutContext[];
  defaultBindings: string[];
  inFormFields?: boolean;
  repeats?: boolean;
  showsInPalette?: boolean;
}

export const SHORTCUT_COMMANDS: ShortcutCommand[] = [
  {
    id: 'app.quick-open',
    label: 'Command palette',
    description: 'Open the app-wide quick open dialog.',
    keywords: ['quick open', 'search', 'jump', 'palette'],
    section: 'General',
    contexts: ['global'],
    defaultBindings: ['mod+k', 'mod+shift+p'],
    inFormFields: true,
    showsInPalette: false,
  },
  {
    id: 'navigation.history.back',
    label: 'Go back',
    description: 'Navigate to the previous location in history.',
    keywords: ['back', 'history'],
    section: 'Navigation',
    contexts: ['global'],
    defaultBindings: ['mod+['],
    inFormFields: true,
  },
  {
    id: 'navigation.history.forward',
    label: 'Go forward',
    description: 'Navigate to the next location in history.',
    keywords: ['forward', 'history'],
    section: 'Navigation',
    contexts: ['global'],
    defaultBindings: ['mod+]'],
    inFormFields: true,
    repeats: true,
  },
  {
    id: 'navigation.sidebar.toggle',
    label: 'Toggle sidebar',
    description: 'Show or hide the main sidebar.',
    keywords: ['sidebar', 'toggle'],
    section: 'Navigation',
    contexts: ['global'],
    defaultBindings: ['mod+b'],
    inFormFields: true,
  },
  {
    id: 'navigation.landmark.next',
    label: 'Next region',
    description: 'Move keyboard focus to the next landmark region.',
    keywords: ['region', 'landmark', 'f6'],
    section: 'Navigation',
    contexts: ['global'],
    defaultBindings: ['f6'],
    inFormFields: true,
    repeats: true,
  },
  {
    id: 'navigation.landmark.previous',
    label: 'Previous region',
    description: 'Move keyboard focus to the previous landmark region.',
    keywords: ['region', 'landmark', 'f6'],
    section: 'Navigation',
    contexts: ['global'],
    defaultBindings: ['shift+f6'],
    inFormFields: true,
    repeats: true,
  },
  {
    id: 'navigation.session.previous',
    label: 'Previous session',
    description: 'Navigate to the previous session in the sidebar.',
    keywords: ['previous session', 'navigate'],
    section: 'Navigation',
    contexts: ['global'],
    defaultBindings: ['mod+shift+bracketleft'],
    inFormFields: true,
    repeats: true,
  },
  {
    id: 'navigation.session.next',
    label: 'Next session',
    description: 'Navigate to the next session in the sidebar.',
    keywords: ['next session', 'navigate'],
    section: 'Navigation',
    contexts: ['global'],
    defaultBindings: ['mod+shift+bracketright'],
    inFormFields: true,
    repeats: true,
  },
  {
    id: 'workspace.create',
    label: 'New session',
    description: 'Start a new session with a prompt.',
    keywords: ['new session', 'new chat', 'create'],
    section: 'General',
    contexts: ['global'],
    defaultBindings: ['mod+n'],
    inFormFields: true,
  },
  {
    id: 'app.settings.open',
    label: 'Open settings',
    description: 'Open the app settings.',
    keywords: ['settings', 'preferences'],
    section: 'General',
    contexts: ['global'],
    defaultBindings: ['mod+,'],
    inFormFields: true,
    showsInPalette: false,
  },
];

const commandIndex = new Map<string, ShortcutCommand>(SHORTCUT_COMMANDS.map((command) => [command.id, command]));

export function getShortcutCommand(commandId: string): ShortcutCommand | undefined {
  return commandIndex.get(commandId);
}

export function listShortcutCommands(context?: ShortcutContext): ShortcutCommand[] {
  if (!context) return SHORTCUT_COMMANDS;
  return SHORTCUT_COMMANDS.filter((command) => command.contexts.includes(context));
}
