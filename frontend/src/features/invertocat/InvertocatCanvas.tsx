import { useEffect, useRef, useState } from 'react';
import type {
  InvertocatCanvasProps,
  InvertocatPalette,
  InvertocatTheme,
} from './types';

export const INVERTOCAT_PALETTES: Record<InvertocatTheme, InvertocatPalette> = {
  light: { background: '#ffffff', ink: '#1f2328', accent: '#0969da', label: 'Light' },
  dark: { background: '#0d1117', ink: '#f0f6fc', accent: '#58a6ff', label: 'Dark' },
  invert: { background: '#1f2328', ink: '#ffffff', accent: '#2f81f7', label: 'Invert' },
  brand: { background: '#1a7f37', ink: '#ffffff', accent: '#aceebb', label: 'Brand' },
};

export const INVERTOCAT_THEMES: InvertocatTheme[] = ['light', 'dark', 'invert', 'brand'];

const DEFAULT_CAPTION = 'Click the Invertocat to wave its tentacles.';
const WAVE_DURATION_MS = 1100;

export function InvertocatCanvas({
  title,
  theme,
  defaultTheme,
  animated,
  defaultAnimated,
  showControls = true,
  caption = DEFAULT_CAPTION,
  height = 360,
  onThemeChange,
  onAnimatedChange,
}: InvertocatCanvasProps) {
  const [innerTheme, setInnerTheme] = useState<InvertocatTheme>(theme ?? defaultTheme ?? 'light');
  const [innerAnimated, setInnerAnimated] = useState(animated ?? defaultAnimated ?? true);
  const [waving, setWaving] = useState(false);
  const waveTimerRef = useRef<number | null>(null);

  const resolvedTheme = theme ?? innerTheme;
  const isAnimated = animated ?? innerAnimated;
  const palette = INVERTOCAT_PALETTES[resolvedTheme];

  useEffect(() => {
    if (waveTimerRef.current !== null) {
      window.clearTimeout(waveTimerRef.current);
      waveTimerRef.current = null;
    }
    setWaving(false);
  }, [resolvedTheme]);

  useEffect(() => {
    return () => {
      if (waveTimerRef.current !== null) {
        window.clearTimeout(waveTimerRef.current);
      }
    };
  }, []);

  const applyTheme = (nextTheme: InvertocatTheme) => {
    setInnerTheme(nextTheme);
    onThemeChange?.(nextTheme);
  };

  const applyAnimated = (nextAnimated: boolean) => {
    setInnerAnimated(nextAnimated);
    onAnimatedChange?.(nextAnimated);
  };

  const triggerWave = () => {
    setWaving(false);
    if (waveTimerRef.current !== null) {
      window.clearTimeout(waveTimerRef.current);
    }
    window.requestAnimationFrame(() => {
      setWaving(true);
      waveTimerRef.current = window.setTimeout(() => {
        setWaving(false);
        waveTimerRef.current = null;
      }, WAVE_DURATION_MS);
    });
  };

  const svgClasses = [
    'invertocat-svg',
    isAnimated ? 'is-animated' : '',
    waving ? 'is-waving' : '',
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <section className="invertocat-canvas" aria-label={title ?? 'Invertocat'}>
      <header className="invertocat-header">
        <span className="invertocat-title">{title ?? 'Invertocat'}</span>
        <span className="invertocat-meta">
          {palette.label} · {isAnimated ? 'Animated' : 'Still'}
        </span>
      </header>

      <div className="invertocat-stage" style={{ height, backgroundColor: palette.background }}>
        <button
          type="button"
          className="invertocat-mascot-button"
          aria-label="Wave the Invertocat"
          onClick={triggerWave}
        >
          <svg
            className={svgClasses}
            viewBox="0 0 400 420"
            aria-hidden="true"
            focusable="false"
            preserveAspectRatio="xMidYMid meet"
          >
            <g className="invertocat-figure">
              <ellipse
                className="invertocat-shadow"
                cx="200"
                cy="400"
                rx="98"
                ry="11"
                fill={palette.ink}
                opacity="0.16"
              />

              <g className="invertocat-tentacles" fill="none" stroke={palette.ink} strokeWidth="24" strokeLinecap="round">
                <path className="invertocat-tentacle invertocat-tentacle--1" d="M146 306 C130 332 124 352 131 378" />
                <path className="invertocat-tentacle invertocat-tentacle--2" d="M172 314 C164 340 162 358 168 384" />
                <path className="invertocat-tentacle invertocat-tentacle--3" d="M200 316 C200 340 198 360 200 388" />
                <path className="invertocat-tentacle invertocat-tentacle--4" d="M228 314 C236 340 238 358 232 384" />
                <path className="invertocat-tentacle invertocat-tentacle--5" d="M254 306 C270 332 276 352 269 378" />
              </g>

              <path
                d="M133 202 C124 240 123 276 131 304 C142 332 258 332 269 304 C277 276 276 240 267 202 Z"
                fill={palette.ink}
              />

              <path d="M120 92 L104 24 L168 58 Z" fill={palette.ink} stroke={palette.ink} strokeWidth="10" strokeLinejoin="round" />
              <path d="M280 92 L296 24 L232 58 Z" fill={palette.ink} stroke={palette.ink} strokeWidth="10" strokeLinejoin="round" />

              <path
                d="M200 42 C258 42 306 84 306 142 C306 198 262 230 200 230 C138 230 94 198 94 142 C94 84 142 42 200 42 Z"
                fill={palette.ink}
              />

              <g fill={palette.background}>
                <ellipse className="invertocat-eye invertocat-eye--left" cx="166" cy="140" rx="20" ry="25" />
                <ellipse className="invertocat-eye invertocat-eye--right" cx="234" cy="140" rx="20" ry="25" />
                <ellipse cx="200" cy="171" rx="9" ry="6" />
              </g>

              <g fill="none" stroke={palette.background} strokeWidth="5" strokeLinecap="round">
                <path d="M200 179 C200 192 188 196 177 190" />
                <path d="M200 179 C200 192 212 196 223 190" />
                <path d="M116 166 L84 158" />
                <path d="M116 180 L84 186" />
                <path d="M284 166 L316 158" />
                <path d="M284 180 L316 186" />
              </g>
            </g>
          </svg>
        </button>
      </div>

      {showControls ? (
        <div className="invertocat-controls" role="toolbar" aria-label="Invertocat controls">
          <div className="invertocat-theme-group" role="group" aria-label="Theme">
            {INVERTOCAT_THEMES.map((themeOption) => {
              const isActive = themeOption === resolvedTheme;
              return (
                <button
                  key={themeOption}
                  type="button"
                  className={
                    isActive
                      ? 'invertocat-theme-button is-active'
                      : 'invertocat-theme-button'
                  }
                  aria-pressed={isActive}
                  onClick={() => applyTheme(themeOption)}
                >
                  <span
                    className="invertocat-swatch"
                    style={{
                      backgroundColor: INVERTOCAT_PALETTES[themeOption].background,
                      borderColor: INVERTOCAT_PALETTES[themeOption].ink,
                    }}
                    aria-hidden="true"
                  />
                  {INVERTOCAT_PALETTES[themeOption].label}
                </button>
              );
            })}
          </div>
          <div className="invertocat-action-group">
            <button
              type="button"
              className="invertocat-button"
              aria-pressed={isAnimated}
              onClick={() => applyAnimated(!isAnimated)}
            >
              {isAnimated ? 'Pause animation' : 'Play animation'}
            </button>
            <button type="button" className="invertocat-button" onClick={triggerWave}>
              Wave
            </button>
          </div>
        </div>
      ) : null}

      {caption ? <p className="invertocat-caption">{caption}</p> : null}
    </section>
  );
}
