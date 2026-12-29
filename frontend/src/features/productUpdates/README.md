# productUpdates feature

Product update highlights and about dialog rebuilt from `ProductUpdateSlides-*.js`, `useAppFeatureHighlightCampaigns-*.js` and `about-dialog-*.js`.

- `ProductUpdateSlides.tsx`: slide primitives (`Artwork`, `CopyStack`, `Navigation`, `ProductUpdateSlides`), reduced-motion context, share text/URL builders, and share SVG rendering (`renderShareSvg`).
- `productHighlightCampaigns.tsx`: the four feature highlight campaigns (GitHub App'd, Customize, Auto tiers, Voice control), their artwork, `ProductUpdateHighlights` carousel and `FeatureHighlightBanner`.
- `AboutDialog.tsx`: "About GitHub Copilot" dialog with version and license link.
