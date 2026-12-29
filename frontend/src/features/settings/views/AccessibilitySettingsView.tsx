import {
  ANNOUNCEMENT_KEYS,
  TOAST_DURATION_OPTIONS,
  type AnnouncementKey,
} from '@shared/domain/settings';
import { updateSetting, useSetting } from '@/stores/settingsStore';
import { SettingsSection } from '../SettingsSection';
import { SettingsRow } from '../SettingsRow';
import { SettingsSegmentedControl, SettingsSelect, SettingsSwitch } from '../SettingsControls';
import { sectionMeta } from '../meta';

const MOTION_OPTIONS = [
  { value: 'system', label: 'System' },
  { value: 'always', label: 'Always' },
  { value: 'never', label: 'Never' },
] as const;

const DIFFERENTIATE_OPTIONS = [
  { value: 'system', label: 'System' },
  { value: 'on', label: 'On' },
  { value: 'off', label: 'Off' },
] as const;

const ZOOM_OPTIONS = [
  { value: '0.75', label: '75%' },
  { value: '0.9', label: '90%' },
  { value: '1', label: '100%' },
  { value: '1.1', label: '110%' },
  { value: '1.25', label: '125%' },
  { value: '1.5', label: '150%' },
  { value: '1.75', label: '175%' },
  { value: '2', label: '200%' },
];

const COLOR_VISION_OPTIONS = [
  { value: 'none', label: 'No adjustment' },
  { value: 'protanopia', label: 'Red color blind' },
  { value: 'deuteranopia', label: 'Green color blind' },
  { value: 'tritanopia', label: 'Blue-yellow color blind' },
];

const DURATION_OPTIONS = TOAST_DURATION_OPTIONS.map((option) => ({
  value: String(option.value),
  label: option.label,
}));

const ANNOUNCEMENT_LABELS: Record<AnnouncementKey, string> = {
  reasoning: 'Reasoning',
  toolCalls: 'Tool calls',
  codeSearch: 'Code search',
  fileRead: 'Reading files',
  fileCreate: 'Creating files',
  fileEdit: 'Editing files',
  cliCommand: 'Running CLI commands',
  cliExit: 'CLI commands finish running',
  modelChange: 'Changing models and agents',
  compaction: 'Compacting the conversation',
};

const ANNOUNCEMENT_SUB_IDS: Record<AnnouncementKey, string> = {
  reasoning: 'reasoning',
  toolCalls: 'tool-calls',
  codeSearch: 'code-search',
  fileRead: 'reading-files',
  fileCreate: 'creating-files',
  fileEdit: 'editing-files',
  cliCommand: 'cli-commands',
  cliExit: 'cli-exit',
  modelChange: 'model-change',
  compaction: 'compaction',
};

export function AccessibilitySettingsView() {
  const zoom = useSetting<number>('appearance.zoom');
  const reduceMotion = useSetting<string>('accessibility.reduceMotion');
  const highContrast = useSetting<boolean>('appearance.theme.highContrast');
  const colorVisionProfile = useSetting<string>('appearance.theme.colorVisionProfile');
  const pointerOnHover = useSetting<boolean>('accessibility.pointerOnHover');
  const showUnderlines = useSetting<boolean>('accessibility.showUnderlines');
  const differentiate = useSetting<string>('accessibility.differentiateWithoutColor');
  const errorToastDurationMs = useSetting<number>('accessibility.errorToastDurationMs');
  const announcementToastDurationMs = useSetting<number>('accessibility.announcementToastDurationMs');
  const hideNavigationHint = useSetting<boolean>('accessibility.hideNavigationHint');
  const interactionHints = useSetting<boolean>('accessibility.interactionHints');
  const announcements = useSetting<Record<string, boolean>>('accessibility.announcements');
  const keyboardShortcuts = useSetting<boolean>('accessibility.keyboardShortcuts');
  const shiftTabCyclesModes = useSetting<boolean>('accessibility.shiftTabCyclesModes');
  const screenReaderTranscriptMode = useSetting<boolean>('accessibility.screenReaderTranscriptMode');

  const setAnnouncement = (key: AnnouncementKey, enabled: boolean) => {
    void updateSetting('accessibility.announcements', { ...announcements, [key]: enabled });
  };

  return (
    <div className="space-y-9">
      <SettingsSection meta={{ ...sectionMeta('accessibility-display'), title: 'Display', description: 'Adjust zoom, contrast, cursor behavior, color distinctions, and motion.' }}>
        <div className="mt-5 space-y-5">
          <SettingsRow title="Zoom" description="Scale the whole interface for larger text and controls." subSettingId="zoom">
            {(descriptionId) => (
              <SettingsSelect
                label="Zoom"
                value={String(zoom)}
                describedBy={descriptionId}
                options={ZOOM_OPTIONS}
                onChange={(value) => void updateSetting('appearance.zoom', Number(value))}
              />
            )}
          </SettingsRow>
          <SettingsRow
            title="Reduce motion"
            description="Follow your operating system or always or never reduce app animations."
            subSettingId="reduce-motion"
          >
            {(descriptionId) => (
              <SettingsSegmentedControl
                label="Reduce motion"
                value={reduceMotion as 'system' | 'always' | 'never'}
                describedBy={descriptionId}
                options={MOTION_OPTIONS}
                onChange={(value) => void updateSetting('accessibility.reduceMotion', value)}
              />
            )}
          </SettingsRow>
          <SettingsRow title="High contrast" description="Strengthen text, borders, and controls." subSettingId="high-contrast">
            {(descriptionId) => (
              <SettingsSwitch
                label="High contrast"
                checked={highContrast}
                describedBy={descriptionId}
                onCheckedChange={(checked) => void updateSetting('appearance.theme.highContrast', checked)}
              />
            )}
          </SettingsRow>
          <SettingsRow title="Color filters" description="Adjust colors for color blindness." subSettingId="color-filters">
            {(descriptionId) => (
              <SettingsSelect
                label="Color filters"
                value={colorVisionProfile}
                describedBy={descriptionId}
                options={COLOR_VISION_OPTIONS}
                onChange={(value) => void updateSetting('appearance.theme.colorVisionProfile', value)}
              />
            )}
          </SettingsRow>
          <SettingsRow
            title="Show pointer on hover"
            description="Use a pointer cursor over buttons and links."
            subSettingId="show-pointer-on-hover"
          >
            {(descriptionId) => (
              <SettingsSwitch
                label="Show pointer on hover"
                checked={pointerOnHover}
                describedBy={descriptionId}
                onCheckedChange={(checked) => void updateSetting('accessibility.pointerOnHover', checked)}
              />
            )}
          </SettingsRow>
          <SettingsRow
            title="Show underlines"
            description="Make links easier to distinguish from surrounding text."
            subSettingId="show-underlines"
          >
            {(descriptionId) => (
              <SettingsSwitch
                label="Show underlines"
                checked={showUnderlines}
                describedBy={descriptionId}
                onCheckedChange={(checked) => void updateSetting('accessibility.showUnderlines', checked)}
              />
            )}
          </SettingsRow>
          <SettingsRow
            title="Differentiate without color"
            description="Choose whether switches show On/Off labels, I/O symbols and whether charts use texture."
            subSettingId="differentiate-without-color"
          >
            {(descriptionId) => (
              <SettingsSegmentedControl
                label="Differentiate without color"
                value={differentiate as 'system' | 'on' | 'off'}
                describedBy={descriptionId}
                options={DIFFERENTIATE_OPTIONS}
                onChange={(value) => void updateSetting('accessibility.differentiateWithoutColor', value)}
              />
            )}
          </SettingsRow>
        </div>
      </SettingsSection>

      <SettingsSection
        meta={{
          id: 'accessibility-notifications',
          title: 'Notifications',
          description: 'Control which notifications appear and how long they are displayed.',
        }}
      >
        <div className="mt-5 space-y-5">
          <SettingsRow title="Error duration" description="Problems that require immediate attention." subSettingId="error-duration">
            {(descriptionId) => (
              <SettingsSelect
                label="Error duration"
                value={String(errorToastDurationMs)}
                describedBy={descriptionId}
                options={DURATION_OPTIONS}
                onChange={(value) => void updateSetting('accessibility.errorToastDurationMs', Number(value))}
              />
            )}
          </SettingsRow>
          <SettingsRow
            title="Announcement duration"
            description="Updates that don't require immediate attention."
            subSettingId="announcement-duration"
          >
            {(descriptionId) => (
              <SettingsSelect
                label="Announcement duration"
                value={String(announcementToastDurationMs)}
                describedBy={descriptionId}
                options={DURATION_OPTIONS}
                onChange={(value) => void updateSetting('accessibility.announcementToastDurationMs', Number(value))}
              />
            )}
          </SettingsRow>
          <SettingsRow
            title="Show navigation hint"
            description="Display a tip about using F6 after multiple Tab key presses."
            subSettingId="navigation-hint"
          >
            {(descriptionId) => (
              <SettingsSwitch
                label="Show navigation hint"
                checked={!hideNavigationHint}
                describedBy={descriptionId}
                onCheckedChange={(checked) => void updateSetting('accessibility.hideNavigationHint', !checked)}
              />
            )}
          </SettingsRow>
        </div>
      </SettingsSection>

      <SettingsSection
        meta={{
          id: 'accessibility-announcements',
          title: 'Announcements',
          description: 'Control what content is announced by a screen reader.',
        }}
      >
        <div className="mt-5 space-y-5">
          <SettingsRow
            title="Interaction hints"
            description="Announce keys to press for atypical interactions."
            subSettingId="interaction-hints"
          >
            {(descriptionId) => (
              <SettingsSwitch
                label="Interaction hints"
                checked={interactionHints}
                describedBy={descriptionId}
                onCheckedChange={(checked) => void updateSetting('accessibility.interactionHints', checked)}
              />
            )}
          </SettingsRow>
          {ANNOUNCEMENT_KEYS.map((key) => (
            <SettingsRow key={key} title={ANNOUNCEMENT_LABELS[key]} subSettingId={ANNOUNCEMENT_SUB_IDS[key]}>
              {(descriptionId) => (
                <SettingsSwitch
                  label={ANNOUNCEMENT_LABELS[key]}
                  checked={announcements?.[key] !== false}
                  describedBy={descriptionId}
                  onCheckedChange={(checked) => setAnnouncement(key, checked)}
                />
              )}
            </SettingsRow>
          ))}
        </div>
      </SettingsSection>

      <SettingsSection
        meta={{
          id: 'accessibility-keyboard-shortcuts-toggle',
          title: 'Keyboard',
          description: 'Control whether the app responds to keyboard shortcuts.',
        }}
      >
        <div className="mt-5 space-y-5">
          <SettingsRow
            title="Use keyboard shortcuts"
            description="Enable or disable all keyboard shortcuts."
            subSettingId="use-keyboard-shortcuts"
          >
            {(descriptionId) => (
              <SettingsSwitch
                label="Use keyboard shortcuts"
                checked={keyboardShortcuts}
                describedBy={descriptionId}
                onCheckedChange={(checked) => void updateSetting('accessibility.keyboardShortcuts', checked)}
              />
            )}
          </SettingsRow>
          <SettingsRow
            title="Cycle agent modes with Shift + Tab"
            description="Sets Copilot to Interactive, Plan, or Autopilot. Requires Use keyboard shortcuts enabled."
            subSettingId="cycle-agent-modes"
          >
            {(descriptionId) => (
              <SettingsSwitch
                label="Cycle agent modes with Shift + Tab"
                checked={shiftTabCyclesModes}
                disabled={!keyboardShortcuts}
                describedBy={descriptionId}
                onCheckedChange={(checked) => void updateSetting('accessibility.shiftTabCyclesModes', checked)}
              />
            )}
          </SettingsRow>
        </div>
      </SettingsSection>

      <SettingsSection
        meta={{
          id: 'accessibility-keyboard',
          title: 'Keyboard shortcuts',
          description: 'View and remap shortcuts for every command.',
        }}
      />

      <SettingsSection
        meta={{
          id: 'accessibility-conversation-transcript',
          title: 'Conversation transcript',
          description: 'Adjust how conversation content behaves with screen readers.',
        }}
      >
        <div className="mt-5 space-y-5">
          <SettingsRow
            title="Stabilize transcript for screen readers"
            description="Turn this on if your screen reader jumps to new content while a response streams. It keeps earlier messages stable and can use more memory in long conversations."
            subSettingId="screen-reader-transcript-mode"
          >
            {(descriptionId) => (
              <SettingsSwitch
                label="Stabilize transcript for screen readers"
                checked={screenReaderTranscriptMode}
                describedBy={descriptionId}
                onCheckedChange={(checked) => void updateSetting('accessibility.screenReaderTranscriptMode', checked)}
              />
            )}
          </SettingsRow>
        </div>
      </SettingsSection>
    </div>
  );
}

export default AccessibilitySettingsView;
