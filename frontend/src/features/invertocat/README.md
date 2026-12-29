# Invertocat Canvas (`features/invertocat`)

`InvertocatCanvas` is a dependency-free SVG reconstruction of the Invertocat mascot canvas. It renders the octopus-cat
mark with cutout face, whiskers, and five animated tentacles.

## Usage

```tsx
import { InvertocatCanvas } from '@/features/invertocat';

<InvertocatCanvas
  title="Invertocat"
  theme="light"
  animated
  height={360}
  onThemeChange={(theme) => console.log(theme)}
/>;
```

## Props

- `theme` / `defaultTheme`: `'light' | 'dark' | 'invert' | 'brand'`
- `animated` / `defaultAnimated`: continuous tentacle sway, bob, and blink
- `showControls` (default `true`): theme swatches, play/pause animation, wave button
- `caption`: caption line below the stage, pass empty string to hide
- `height`: stage height in pixels (default `360`)
- `onThemeChange`, `onAnimatedChange`: change notifications

Clicking the mascot triggers a 1.1 s wave animation; `prefers-reduced-motion` disables animations via CSS.
