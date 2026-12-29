import { TERMINAL_FONT_OPTIONS, THEME_MODES, buildTerminalCssFontStack } from '@shared/domain/settings';
import { updateSetting, useSetting } from '@/stores/settingsStore';
import { SelectField } from './SettingsControls';
import { SettingsGroup, SettingsRow } from './SettingsRow';

const TERMINAL_MODE_LABELS: Record<(typeof THEME_MODES)[number], string> = {
  system: 'Match app',
  light: 'Light',
  dark: 'Dark',
};

const WEBGL_OPTIONS = [
  { value: 'auto', label: 'Automatic' },
  { value: 'on', label: 'On' },
  { value: 'off', label: 'Off' },
] as const;

export function TerminalSettings() {
  const terminalMode = useSetting<string>('appearance.terminal.mode');
  const fontFamily = useSetting<string | null>('terminal.fontFamily');
  const webgl = useSetting<boolean | null>('terminal.webgl');

  const webglValue = webgl === null || webgl === undefined ? 'auto' : webgl ? 'on' : 'off';
  const fontStack = buildTerminalCssFontStack(fontFamily);

  return (
    <div className="settings-section">
      <SettingsGroup title="Appearance" description="How embedded terminals pick their colors and font.">
        <SettingsRow title="Terminal appearance" description="Follow the app theme or force a light or dark terminal palette.">
          <SelectField
            label="Terminal appearance"
            value={terminalMode}
            options={THEME_MODES.map((value) => ({ value, label: TERMINAL_MODE_LABELS[value] }))}
            onChange={(next) => void updateSetting('appearance.terminal.mode', next)}
          />
        </SettingsRow>
        <SettingsRow title="Terminal font" description="Font family used for terminal output.">
          <SelectField
            label="Terminal font"
            value={fontFamily ?? ''}
            options={TERMINAL_FONT_OPTIONS.map((option) => ({ value: option.value, label: option.label }))}
            onChange={(next) => void updateSetting('terminal.fontFamily', next.length > 0 ? next : null)}
          />
        </SettingsRow>
        <div className="settings-terminal-preview" aria-label="Terminal preview">
          <div className="settings-terminal-preview__line settings-terminal-preview__line--prompt">octocat@github:~/project$ npm run build</div>
          <div className="settings-terminal-preview__line" style={{ fontFamily: fontStack }}>
            added 42 packages, and audited 43 packages in 1.2s
          </div>
          <div className="settings-terminal-preview__line settings-terminal-preview__line--success" style={{ fontFamily: fontStack }}>
            build completed successfully
          </div>
        </div>
      </SettingsGroup>

      <SettingsGroup title="Rendering" description="Graphics settings for embedded terminals.">
        <SettingsRow title="Terminal WebGL rendering" description="Use your graphics card to draw embedded terminals. Turn it off if you see rendering artifacts.">
          <SelectField
            label="Terminal WebGL rendering"
            value={webglValue}
            options={WEBGL_OPTIONS}
            onChange={(next) => {
              const value = next === 'auto' ? null : next === 'on';
              void updateSetting('terminal.webgl', value);
            }}
          />
        </SettingsRow>
      </SettingsGroup>
    </div>
  );
}
