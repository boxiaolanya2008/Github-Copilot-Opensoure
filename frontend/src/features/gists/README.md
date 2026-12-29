# Gists Canvas (`features/gists`)

`GistsCanvas` reconstructs the gist explorer, file viewer, and editor surface: gist list with visibility badges,
filtering and sort orders (`name-asc`, `name-desc`, `updated`, `created`), multiple files per gist, inline rename with
validation, delete confirmations, copy link/contents, attach-to-prompt, and truncation notices.

## Usage

```tsx
import { GistsCanvas } from '@/features/gists';

<GistsCanvas
  gists={gists}
  accountId={accountId}
  onOpenFile={(gistId, filename) => selectGistFile(gistId, filename)}
  onSaveGist={(gist) => api.saveGist(gist)}
  onDeleteGist={(gistId) => api.deleteGist(gistId)}
  onAttachToPrompt={(gist, file) => attachToComposer(gist, file)}
/>;
```

Without `gists` the component uses demo data and mutates it locally. Toolbar UI state (`openGist`, `accountId`,
`explorerOpen`, `sortOrder`) is persisted in localStorage under `gists-canvas-state` with the `{ state, version: 0 }`
payload used by the original app (`persistState` defaults to `true`).

## Helpers (`gistsState.ts`)

`normalizeGistsCanvasState`, `loadGistsCanvasState`, `saveGistsCanvasState`, `sortGists`, `filterGists`,
`validateGistFilename`, `gistDisplayName`, `gistFileLanguage`, `formatGistRelativeTime`, `findGist`, `findGistFile`.

See [docs/subsystems/34-office-canvases.md](../../../../../docs/subsystems/34-office-canvases.md) for contracts.
