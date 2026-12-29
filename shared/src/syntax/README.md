# @copilot-rebuild/shared / syntax

Catalogues and a dependency-free lexer shared by the frontend syntax highlighting and theme pickers.

- `catalog.ts` — `LANGUAGES` (95 language descriptors: id, name, aliases, extensions), `THEMES` (66 editor colour themes
  extracted from the source bundle: id, name, type, background, foreground), path/alias resolution helpers.
- `tokenizer.ts` — `tokenize(code, language)` returning `{ type, text }[]` tokens (`comment`, `string`, `number`,
  `keyword`, `operator`, `identifier`, `punctuation`, `whitespace`), `tokenizeLines(code, language)` for line-oriented
  renderers, and `getLanguageKeywords(language)`.

Import from the frontend via `@shared/syntax`, or from packages via `@copilot-rebuild/shared/syntax`.
