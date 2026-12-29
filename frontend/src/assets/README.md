# frontend/src/assets

Shared visual primitives for the rebuilt frontend.

- `icons.tsx` — inline SVG icon set (`Icon` map keyed by kebab-case name, individual `*Icon` components, `IconGlyph`),
  all accepting `IconProps { size?, className?, title? }`.
- `branding.ts` — brand constants, font stacks, original font-face metadata and catalogues of source icon assets
  (connector, universe connector, model provider, MCP, app, featured, universe image, tray names).
- `Logo.tsx` — `CopilotMark`, `CopilotLogo` and `CopilotWordmark` components.
- `styles.css` — brand font-face fallbacks, font utility classes, `.icon` baseline and syntax token colour variables.
- `manifest.json` — source asset names and purpose; binaries (woff/ttf/glb/mp4/large png) are intentionally not copied.
