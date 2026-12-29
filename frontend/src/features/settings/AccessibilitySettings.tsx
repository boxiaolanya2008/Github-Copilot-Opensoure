import {
  ANNOUNCEMENT_CATEGORIES,
  DEFAULT_ANNOUNCEMENTS,
  DIFFERENTIATE_WITHOUT_COLOR_OPTIONS,
  REDUCE_MOTION_OPTIONS,
  TOAST_DURATION_OPTIONS,
  type AnnouncementPreferences,
} from '@shared/domain/settings';
import { updateSetting, useSetting } from '@/stores/settingsStore';
import { SelectField, ToggleSwitch } from './SettingsControls';
import { SettingsGroup, SettingsRow } from './SettingsRow';

function AnnouncementRow({ categoryKey, slug, label }: { categoryKey: keyof AnnouncementPreferences; slug: string; label: string }) {
  const announcements = useSetting<AnnouncementPreferences>('accessibility.announcements');
  const current = { ...DEFAULT_ANNOUNCEMENTS, ...announcements };
  return (
    <SettingsRow title={label} settingId={slug}>
      <ToggleSwitch
        label={`${label} announcements`}
        checked={Boolean(current[categoryKey])}
        onChange={(next) => void updateSetting('accessibility.announcements', { ...current, [categoryKey]: next })}
      />
    </SettingsRow>
  );
}

export function AccessibilitySettings() {
  const keyboardShortcuts = useSetting<boolean>('accessibility.keyboardShortcuts');
  const shiftTabCyclesModes = useSetting<boolean>('accessibility.shiftTabCyclesModes');
  const interactionHints = useSetting<boolean>('accessibility.interactionHints');
  const differentiateWithoutColor = useSetting<string>('accessibility.differentiateWithoutColor');
  const reduceMotion = useSetting<string>('accessibility.reduceMotion');
  const showUnderlines = useSetting<boolean>('accessibility.showUnderlines');
  const screenReaderTranscriptMode = useSetting<boolean>('accessibility.screenReaderTranscriptMode');
  const hideNavigationHint = useSetting<boolean>('accessibility.hideNavigationHint');
  const pointerOnHover = useSetting<boolean>('accessibility.pointerOnHover');
  const errorToastDurationMs = useSetting<number>('accessibility.errorToastDurationMs');
  const announcementToastDurationMs = useSetting<number>('accessibility.announcementToastDurationMs');

  return (
    <div className="settings-section">
      <SettingsGroup title="Display" description="Control motion, color and pointer cues across the interface.">
        <SettingsRow title="Reduce motion" description="System follows your operating system. Always disables app animations and transitions. Never ignores the system reduced-motion preference.">
          <SelectField
            label="Reduce motion"
            value={reduceMotion}
            options={REDUCE_MOTION_OPTIONS.map((option) => ({ value: option.value, label: option.label }))}
            onChange={(next) => void updateSetting('accessibility.reduceMotion', next)}
          />
        </SettingsRow>
        <SettingsRow title="Differentiate without color" description="Add shapes and labels so status is not conveyed by color alone.">
          <SelectField
            label="Differentiate without color"
            value={differentiateWithoutColor}
            options={DIFFERENTIATE_WITHOUT_COLOR_OPTIONS.map((option) => ({ value: option.value, label: option.label }))}
            onChange={(next) => void updateSetting('accessibility.differentiateWithoutColor', next)}
          />
        </SettingsRow>
        <SettingsRow title="Show underlines" description="Make links easier to distinguish from surrounding text.">
          <ToggleSwitch
            label="Show underlines"
            checked={showUnderlines}
            onChange={(next) => void updateSetting('accessibility.showUnderlines', next)}
          />
        </SettingsRow>
        <SettingsRow title="Show pointer on hover" description="Use a pointer cursor over buttons and links.">
          <ToggleSwitch
            label="Show pointer on hover"
            checked={pointerOnHover}
            onChange={(next) => void updateSetting('accessibility.pointerOnHover', next)}
          />
        </SettingsRow>
      </SettingsGroup>

      <SettingsGroup title="Keyboard" description="Keyboard shortcuts and navigation hints.">
        <SettingsRow title="Use keyboard shortcuts" description="Enable or disable all keyboard shortcuts.">
          <ToggleSwitch
            label="Use keyboard shortcuts"
            checked={keyboardShortcuts}
            onChange={(next) => void updateSetting('accessibility.keyboardShortcuts', next)}
          />
        </SettingsRow>
        <SettingsRow
          title="Cycle agent modes with Shift + Tab"
          description="Move between agent modes without leaving the composer."
          disabled={!keyboardShortcuts}
        >
          <ToggleSwitch
            label="Cycle agent modes with Shift + Tab"
            checked={shiftTabCyclesModes}
            disabled={!keyboardShortcuts}
            onChange={(next) => void updateSetting('accessibility.shiftTabCyclesModes', next)}
          />
        </SettingsRow>
        <SettingsRow title="Show navigation hint" description="Display hints about moving between regions with the keyboard.">
          <ToggleSwitch
            label="Show navigation hint"
            checked={!hideNavigationHint}
            onChange={(next) => void updateSetting('accessibility.hideNavigationHint', !next)}
          />
        </SettingsRow>
        <SettingsRow title="Interaction hints" description="Show contextual hints for interactive controls.">
          <ToggleSwitch
            label="Interaction hints"
            checked={interactionHints}
            onChange={(next) => void updateSetting('accessibility.interactionHints', next)}
          />
        </SettingsRow>
      </SettingsGroup>

      <SettingsGroup title="Notifications" description="Control which notifications appear and how long they are displayed.">
        <SettingsRow title="Error duration" description="How long error toasts stay on screen.">
          <SelectField
            label="Error toast duration"
            value={String(errorToastDurationMs)}
            options={TOAST_DURATION_OPTIONS.map((option) => ({ value: String(option.value), label: option.label }))}
            onChange={(next) => void updateSetting('accessibility.errorToastDurationMs', Number(next))}
          />
        </SettingsRow>
        <SettingsRow title="Announcement duration" description="How long accessibility announcements stay on screen.">
          <SelectField
            label="Announcement toast duration"
            value={String(announcementToastDurationMs)}
            options={TOAST_DURATION_OPTIONS.map((option) => ({ value: String(option.value), label: option.label }))}
            onChange={(next) => void updateSetting('accessibility.announcementToastDurationMs', Number(next))}
          />
        </SettingsRow>
      </SettingsGroup>

      <SettingsGroup title="Announcements" description="Set what types of Copilot activity are announced to screen readers.">
        {ANNOUNCEMENT_CATEGORIES.map((category) => (
          <AnnouncementRow key={category.key} categoryKey={category.key} slug={category.slug} label={category.label} />
        ))}
      </SettingsGroup>

      <SettingsGroup title="Conversation transcript" description="Screen reader behavior for streaming conversations.">
        <SettingsRow
          title="Stabilize transcript for screen readers"
          description="Turn this on if your screen reader jumps to new content while a response streams. It keeps earlier messages stable and can use more memory in long conversations."
        >
          <ToggleSwitch
            label="Stabilize transcript for screen readers"
            checked={screenReaderTranscriptMode}
            onChange={(next) => void updateSetting('accessibility.screenReaderTranscriptMode', next)}
          />
        </SettingsRow>
      </SettingsGroup>
    </div>
  );
}
