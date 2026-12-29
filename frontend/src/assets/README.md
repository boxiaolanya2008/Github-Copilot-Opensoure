# frontend/src/assets

Typed wrappers around the original bundle's icon set and static public assets. Nothing here invents a new visual style: the Lucide
icon nodes are extracted verbatim from `github-exe-extracted/assets/icons-BkU4bVZY.js`, and every URL points at a file already
present under `frontend/public/` at its original path.

## Modules

| File | Contents |
|---|---|
| `iconNodes.ts` | 308 Lucide icon definitions (`ICON_DEFINITIONS`, `ICON_NODES`) extracted from `icons-BkU4bVZY.js`, including `aliases` (`arrow-down-az`, `sort-desc`, `alert-circle`, ...). |
| `icons.tsx` | Lucide-compatible renderer (`createLucideIcon`, `IconContext`, `Icon`) plus one named component per icon (`ActivityIcon`, `ChevronDownIcon`, ...), `ICONS` map (canonical + alias names), `iconNames`, and `CopilotMark` (path copied from the original `index.html` startup loader). |
| `publicAssets.ts` | Original font stacks (`FONT_SANS`, `FONT_SANS_DISPLAY`, `FONT_MONO`), path builders for `/app-icons`, `/canvas-icons`, `/connector-icons`, `/mcp-icons`, `/model-icons`, `/universe-connectors`, `/images/universe`, `/featured-assets`, `/icons` tray icons, and first-paint theme constants. |
| `index.ts` | Barrel re-exporting both modules. |

## Usage

```tsx
import { ActivityIcon, Icon, CopilotMark, appIconUrl, modelIconUrl } from '@/assets';

<ActivityIcon size={16} className="text-muted" />
<Icon name="git-pull-request" size={16} />
<img src={appIconUrl('cursor')} alt="" />
<img src={modelIconUrl('github', 'light') ?? ''} alt="" />
<CopilotMark size={48} className="startup-loader-mark" />
```

Rendering matches the original Lucide component contract: `svg` defaults `width/height=24`, `viewBox="0 0 24 24"`, `fill="none"`,
`stroke="currentColor"`, `stroke-width=2`, round caps/joins, classes `lucide lucide-<name>` plus alias classes, `aria-hidden="true"`
unless children or an `aria-*` / `role` / `title` prop is passed, and `absoluteStrokeWidth` scales the stroke by `24 / size`.

## Source

- Icons: `github-app-no-soure/files/github-exe-extracted/assets/icons-BkU4bVZY.js`
- Static files: `frontend/public/**` (copied from `github-exe-extracted/`; verified 0 missing URLs — see `docs/research/03-design-system.md`)
- Badges/connectors/brand artwork beyond Lucide (Invertocat canvas, featured cards, MCP/app/model icons) are delivered as image files
  through the URL builders above, not as re-drawn SVGs.
