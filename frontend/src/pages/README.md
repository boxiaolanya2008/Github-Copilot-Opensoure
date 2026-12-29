# frontend/src/pages

Route-level page components, one default export per route, wired in `frontend/src/router/routes.tsx`.

Pages are thin composition shells: they read route params, call the domain feature components under `frontend/src/features/**` and render them inside the app shell outlet. Route → page mapping is fixed in `docs/SPEC.md` §3.
