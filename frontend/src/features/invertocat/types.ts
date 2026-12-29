export type InvertocatTheme = 'light' | 'dark' | 'invert' | 'brand';

export interface InvertocatPalette {
  background: string;
  ink: string;
  accent: string;
  label: string;
}

export interface InvertocatCanvasProps {
  title?: string;
  theme?: InvertocatTheme;
  defaultTheme?: InvertocatTheme;
  animated?: boolean;
  defaultAnimated?: boolean;
  showControls?: boolean;
  caption?: string;
  height?: number;
  onThemeChange?: (theme: InvertocatTheme) => void;
  onAnimatedChange?: (animated: boolean) => void;
}
