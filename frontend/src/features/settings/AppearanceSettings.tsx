import {
  COLOR_VISION_PROFILES,
  GRAPHICS_MODES,
  THEME_COLOR_MODES,
  THEME_MODES,
  THEME_NAMES,
  ZOOM_LEVELS,
  formatZoomPercent,
} from '@shared/domain/settings';
import { updateSetting, useSetting } from '@/stores/settingsStore';
import { SegmentedControl, SelectField, TextField, ToggleSwitch } from './SettingsControls';
import { SettingsGroup, SettingsRow } from './SettingsRow';

const THEME_MODE_LABELS: Record<(typeof THEME_MODES)[number], string> = {
  system: 'System',
  light: 'Light',
  dark: 'Dark',
};

const COLOR_MODE_LABELS: Record<(typeof THEME_COLOR_MODES)[number], string> = {
  default: 'Default',
  dim: 'Dimmed',
  'high-contrast': 'High contrast',
  colorblind: 'Color blind (legacy)',
};

const PREVIEW_LINES = [
  { kind: 'add', text: '+ const message = `Hello, ${name}!`;' },
  { kind: 'context', text: '  return message; // welcome' },
  { kind: 'remove', text: '− return "Hi, " + name;' },
] as const;

export function AppearanceSettings() {
  const mode = useSetting<string>('appearance.theme.mode');
  const themeName = useSetting<string>('appearance.theme.name');
  const colorMode = useSetting<string>('appearance.theme.colorMode');
  const highContrast = useSetting<boolean>('appearance.theme.highContrast');
  const colorVisionProfile = useSetting<string>('appearance.theme.colorVisionProfile');
  const themeImage = useSetting<string | null>('appearance.theme.image');
  const graphicsMode = useSetting<string>('appearance.graphicsMode');
  const zoom = useSetting<number>('appearance.zoom');

  const profileMeta = COLOR_VISION_PROFILES.find((profile) => profile.value === colorVisionProfile) ?? COLOR_VISION_PROFILES[0];
  const graphicsMeta = GRAPHICS_MODES.find((entry) => entry.value === graphicsMode) ?? GRAPHICS_MODES[0];

  return (
    <div className="settings-section">
      <SettingsGroup title="Theme" description="Customize the app's color palette.">
        <div className="settings-theme-preview" data-theme-preview="" aria-label="Theme preview">
          <div className="settings-theme-preview__bar">
            <span className="settings-theme-preview__dot" style={{ background: 'var(--danger)' }} />
            <span className="settings-theme-preview__dot" style={{ background: 'var(--warning)' }} />
            <span className="settings-theme-preview__dot" style={{ background: 'var(--success)' }} />
            <span className="settings-theme-preview__label">
              {themeName} · {COLOR_MODE_LABELS[colorMode as (typeof THEME_COLOR_MODES)[number] ?? 'default']}
            </span>
          </div>
          <pre className="settings-theme-preview__code">
            {PREVIEW_LINES.map((line) => (
              <span key={line.text} className={`settings-theme-preview__line settings-theme-preview__line--${line.kind}`}>
                {line.text}
              </span>
            ))}
          </pre>
        </div>
        <SettingsRow title="Mode" description="Follow the operating system or lock the app to light or dark.">
          <SegmentedControl
            label="Theme mode"
            value={mode as (typeof THEME_MODES)[number]}
            options={THEME_MODES.map((value) => ({ value, label: THEME_MODE_LABELS[value] }))}
            onChange={(next) => void updateSetting('appearance.theme.mode', next)}
          />
        </SettingsRow>
        <SettingsRow title="Palette" description="Pick the base color palette for the interface.">
          <SelectField
            label="Palette"
            value={themeName}
            options={THEME_NAMES.map((value) => ({ value, label: value }))}
            onChange={(next) => void updateSetting('appearance.theme.name', next)}
          />
        </SettingsRow>
        <SettingsRow title="Color mode" description="Adjust contrast and saturation of the palette.">
          <SelectField
            label="Color mode"
            value={colorMode}
            options={THEME_COLOR_MODES.map((value) => ({ value, label: COLOR_MODE_LABELS[value] }))}
            onChange={(next) => void updateSetting('appearance.theme.colorMode', next)}
          />
        </SettingsRow>
        <SettingsRow title="High contrast" description="Increase contrast between text, controls and backgrounds.">
          <ToggleSwitch
            label="High contrast"
            checked={highContrast}
            onChange={(next) => void updateSetting('appearance.theme.highContrast', next)}
          />
        </SettingsRow>
        <SettingsRow title="Color vision profile" description={profileMeta.description}>
          <SelectField
            label="Color vision profile"
            value={colorVisionProfile}
            options={COLOR_VISION_PROFILES.map((profile) => ({ value: profile.value, label: profile.label }))}
            onChange={(next) => void updateSetting('appearance.theme.colorVisionProfile', next)}
          />
        </SettingsRow>
        <SettingsRow title="Background image" description="Optional image shown behind the home view. Leave empty for none." stacked>
          <TextField
            label="Background image"
            value={themeImage ?? ''}
            placeholder="https://… or a local image path"
            onCommit={(next) => {
              const trimmed = next.trim();
              void updateSetting('appearance.theme.image', trimmed.length > 0 ? trimmed : null);
            }}
          />
        </SettingsRow>
      </SettingsGroup>

      <SettingsGroup title="Display" description="Scale and graphics settings for the whole app.">
        <SettingsRow title="Zoom" description="Scale the whole interface for larger text and controls.">
          <SelectField
            label="Zoom"
            value={String(zoom)}
            options={ZOOM_LEVELS.map((value) => ({ value: String(value), label: formatZoomPercent(value) }))}
            onChange={(next) => void updateSetting('appearance.zoom', Number(next))}
          />
        </SettingsRow>
        <SettingsRow title="Graphics mode" description={graphicsMeta.description}>
          <SelectField
            label="Graphics mode"
            value={graphicsMode}
            options={GRAPHICS_MODES.map((entry) => ({ value: entry.value, label: entry.label }))}
            onChange={(next) => void updateSetting('appearance.graphicsMode', next)}
          />
        </SettingsRow>
      </SettingsGroup>
    </div>
  );
}
