export {
  LANGUAGES,
  THEMES,
  normalizeLanguageKey,
  resolveLanguage,
  detectLanguageFromPath,
  resolveTheme,
  themesByTone,
  isDarkTheme,
  defaultThemeForTone,
} from './catalog';
export type { SyntaxLanguage, SyntaxTheme, ThemeTone } from './catalog';
export { tokenize, tokenizeLines, getLanguageKeywords } from './tokenizer';
export type { Token, TokenType } from './tokenizer';
