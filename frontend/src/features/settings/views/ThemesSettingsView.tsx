import {
  THEME_PALETTE_NAMES,
  type AppearanceMode,
  type ThemePaletteName,
} from '@shared/domain/settings';
import { updateSetting, useSetting } from '@/stores/settingsStore';
import { SettingsSection } from '../SettingsSection';
import { SettingsRow } from '../SettingsRow';
import { SettingsSegmentedControl, SettingsSelect, SettingsSwitch } from '../SettingsControls';
import { sectionMeta } from '../meta';

const MODE_OPTIONS: ReadonlyArray<{ value: AppearanceMode; label: string }> = [
  { value: 'system', label: 'System' },
  { value: 'light', label: 'Light' },
  { value: 'dark', label: 'Dark' },
];

const TERMINAL_FONT_OPTIONS = [
  { value: '', label: 'Default' },
  { value: 'Monaspace Neon', label: 'Monaspace Neon' },
  { value: 'Monaspace Argon', label: 'Monaspace Argon' },
  { value: 'Monaspace Xenon', label: 'Monaspace Xenon' },
];

const PALETTE_SWATCH: Record<ThemePaletteName, { light: string; dark: string }> = {
  GitHub: { light: '#ffffff', dark: '#0d1117' },
  'GitHub Dimmed': { light: '#ffffff', dark: '#22272e' },
};

function PaletteCard({
  name,
  colorMode,
  active,
  onSelect,
}: {
  name: ThemePaletteName;
  colorMode: 'light' | 'dark';
  active: boolean;
  onSelect: () => void;
}) {
  return (
    <button
      type="button"
      aria-label={name}
      aria-selected={active}
      data-theme-card-name={name}
      onClick={onSelect}
      className={`group relative flex min-w-0 cursor-pointer flex-col rounded-medium border text-left transition-[border-color,background-color] outline-none ${
        active ? 'border-accent-muted bg-default' : 'border-muted hover:border-default hover:bg-default'
      }`}
    >
      <div className="relative h-20 overflow-hidden rounded-t-medium" style={{ background: PALETTE_SWATCH[name][colorMode] }}>
        <div
          className="absolute left-3 top-3 h-2 w-14 rounded-full"
          style={{ background: colorMode === 'dark' ? '#30363d' : '#d0d7de' }}
        />
        <div
          className="absolute left-3 top-8 h-2 w-24 rounded-full"
          style={{ background: colorMode === 'dark' ? '#3fb950' : '#1a7f37' }}
        />
      </div>
      <div className="flex min-w-0 flex-wrap items-center gap-1.5 px-2 py-2">
        <span className="min-w-0 flex-1 basis-20 break-words text-body-ui text-default">{name}</span>
        {active && (
          <span aria-hidden="true" className="ml-auto shrink-0 rounded-medium bg-accent-muted px-1.5 py-px text-caption text-accent">
            Active
          </span>
        )}
      </div>
    </button>
  );
}

export function ThemesSettingsView() {
  const palette = useSetting<string>('appearance.theme.name');
  const mode = useSetting<string>('appearance.theme.mode');
  const highContrast = useSetting<boolean>('appearance.theme.highContrast');
  const terminalMode = useSetting<string>('appearance.terminal.mode');
  const terminalFont = useSetting<string | null>('terminal.fontFamily');
  const terminalWebgl = useSetting<boolean | null>('terminal.webgl');

  const effectiveMode: 'light' | 'dark' =
    mode === 'dark' ? 'dark' : mode === 'light' ? 'light' : typeof window !== 'undefined' && window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';

  return (
    <div className="space-y-9">
      <SettingsSection
        meta={{ ...sectionMeta('themes-mode'), title: 'Mode', description: 'Light or dark appearance.' }}
        control={(descriptionId) => (
          <SettingsSegmentedControl
            label="Mode"
            value={mode as AppearanceMode}
            describedBy={descriptionId}
            options={MODE_OPTIONS}
            onChange={(value) => void updateSetting('appearance.theme.mode', value)}
          />
        )}
      />

      <SettingsSection meta={{ ...sectionMeta('themes-palette'), title: 'Palettes', description: 'Choose your colors.' }}>
        <div className="mt-4 grid grid-cols-2 gap-3 @md:grid-cols-3">
          {THEME_PALETTE_NAMES.map((name) => (
            <PaletteCard
              key={name}
              name={name}
              colorMode={effectiveMode}
              active={palette === name}
              onSelect={() => void updateSetting('appearance.theme.name', name)}
            />
          ))}
        </div>
        <div className="mt-4">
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
        </div>
      </SettingsSection>

      <SettingsSection
        meta={{
          ...sectionMeta('themes-terminal'),
          title: 'Terminal appearance',
          description: "Customize the terminal's mode independently from the app.",
        }}
      >
        <div className="mt-5 space-y-5">
          <SettingsRow title="Terminal appearance" description="Choose terminal appearance: System, Light, or Dark." subSettingId="mode">
            {(descriptionId) => (
              <SettingsSegmentedControl
                label="Terminal appearance"
                value={terminalMode as AppearanceMode}
                describedBy={descriptionId}
                options={MODE_OPTIONS}
                onChange={(value) => void updateSetting('appearance.terminal.mode', value)}
              />
            )}
          </SettingsRow>
          <SettingsRow title="Terminal font" description="Set the font used for embedded terminals." subSettingId="font">
            {(descriptionId) => (
              <SettingsSelect
                label="Terminal font"
                value={terminalFont ?? ''}
                describedBy={descriptionId}
                options={TERMINAL_FONT_OPTIONS}
                onChange={(value) => void updateSetting('terminal.fontFamily', value === '' ? null : value)}
              />
            )}
          </SettingsRow>
          <SettingsRow
            title="Terminal WebGL rendering"
            description="Use your graphics card to draw embedded terminals. Turn it off if you see display problems. Changes apply immediately."
            subSettingId="webgl"
          >
            {(descriptionId) => (
              <SettingsSwitch
                label="Terminal WebGL rendering"
                checked={terminalWebgl !== false}
                describedBy={descriptionId}
                onCheckedChange={(checked) => void updateSetting('terminal.webgl', checked)}
              />
            )}
          </SettingsRow>
        </div>
      </SettingsSection>
    </div>
  );
}

export default ThemesSettingsView;
