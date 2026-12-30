# productUpdates feature

Product update highlights and the about dialog. Announcements come from the backend `product_updates` / `updates_check` commands (GitHub Releases when a release repository is configured); no campaign copy is hardcoded in the frontend.

- `ProductUpdateSlides.tsx`: slide primitives (`Artwork`, `CopyStack`, `Navigation`, `ProductUpdateSlides`), reduced-motion context, share text/URL builders, and share SVG rendering (`renderShareSvg`).
- `productHighlightCampaigns.tsx`: generic `ProductUpdateHighlights` carousel and `FeatureHighlightBanner` rendered from real update data.
- `ProductUpdatesPanel.tsx`: loads real announcements and release check status, shows empty/error/loading states and the current app version.
- `AboutDialog.tsx`: "About GitHub Copilot" dialog; version comes from the backend health response, falling back to the package version.
- `updateBridge.ts`: desktop update bridge (`window.copilotDesktop` check/download/install/status) and status copy helpers used by the Updates settings view.
