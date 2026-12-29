export type ThemeTone = 'light' | 'dark' | 'dimmed';

export interface SyntaxLanguage {
  id: string;
  name: string;
  aliases: readonly string[];
  extensions: readonly string[];
}

export interface SyntaxTheme {
  id: string;
  name: string;
  type: ThemeTone;
  background: string;
  foreground: string;
}

interface LanguageSpec {
  id: string;
  name: string;
  aliases?: readonly string[];
  extensions?: readonly string[];
}

const LANGUAGE_SPECS: readonly LanguageSpec[] = [
  { id: 'abap', name: 'ABAP', aliases: ['abap'], extensions: ['.abap'] },
  { id: 'angular-html', name: 'Angular HTML', aliases: ['angular-html', 'angular'], extensions: ['.component.html'] },
  { id: 'astro', name: 'Astro', aliases: ['astro'], extensions: ['.astro'] },
  { id: 'awk', name: 'AWK', aliases: ['awk'], extensions: ['.awk'] },
  { id: 'bat', name: 'Batch', aliases: ['bat', 'batch', 'cmd'], extensions: ['.bat', '.cmd'] },
  { id: 'c', name: 'C', aliases: ['c'], extensions: ['.c', '.h'] },
  { id: 'csharp', name: 'C#', aliases: ['csharp', 'cs', 'c#'], extensions: ['.cs', '.csx'] },
  { id: 'cpp', name: 'C++', aliases: ['cpp', 'c++', 'cc', 'cxx'], extensions: ['.cpp', '.cc', '.cxx', '.hpp', '.hh', '.hxx'] },
  { id: 'clojure', name: 'Clojure', aliases: ['clojure', 'clj'], extensions: ['.clj', '.cljs', '.cljc', '.edn'] },
  { id: 'cmake', name: 'CMake', aliases: ['cmake'], extensions: ['CMakeLists.txt', '.cmake'] },
  { id: 'cobol', name: 'COBOL', aliases: ['cobol'], extensions: ['.cob', '.cbl'] },
  { id: 'coffeescript', name: 'CoffeeScript', aliases: ['coffeescript', 'coffee'], extensions: ['.coffee'] },
  { id: 'css', name: 'CSS', aliases: ['css'], extensions: ['.css'] },
  { id: 'd', name: 'D', aliases: ['d'], extensions: ['.d'] },
  { id: 'dart', name: 'Dart', aliases: ['dart'], extensions: ['.dart'] },
  { id: 'diff', name: 'Diff', aliases: ['diff', 'patch'], extensions: ['.diff', '.patch'] },
  { id: 'dockerfile', name: 'Dockerfile', aliases: ['dockerfile', 'docker'], extensions: ['Dockerfile', '.dockerfile'] },
  { id: 'dotenv', name: 'Dotenv', aliases: ['dotenv', 'env'], extensions: ['.env'] },
  { id: 'elixir', name: 'Elixir', aliases: ['elixir', 'ex'], extensions: ['.ex', '.exs'] },
  { id: 'elm', name: 'Elm', aliases: ['elm'], extensions: ['.elm'] },
  { id: 'erlang', name: 'Erlang', aliases: ['erlang', 'erl'], extensions: ['.erl', '.hrl'] },
  { id: 'fish', name: 'Fish', aliases: ['fish'], extensions: ['.fish'] },
  { id: 'fortran', name: 'Fortran', aliases: ['fortran', 'f90'], extensions: ['.f', '.f90', '.f95'] },
  { id: 'fsharp', name: 'F#', aliases: ['fsharp', 'fs', 'f#'], extensions: ['.fs', '.fsi', '.fsx'] },
  { id: 'glsl', name: 'GLSL', aliases: ['glsl', 'shader'], extensions: ['.glsl', '.vert', '.frag'] },
  { id: 'go', name: 'Go', aliases: ['go', 'golang'], extensions: ['.go'] },
  { id: 'graphql', name: 'GraphQL', aliases: ['graphql', 'gql'], extensions: ['.graphql', '.gql'] },
  { id: 'groovy', name: 'Groovy', aliases: ['groovy'], extensions: ['.groovy', '.gradle'] },
  { id: 'haml', name: 'Ruby Haml', aliases: ['haml'], extensions: ['.haml'] },
  { id: 'haskell', name: 'Haskell', aliases: ['haskell', 'hs'], extensions: ['.hs', '.lhs'] },
  { id: 'hcl', name: 'HCL', aliases: ['hcl', 'terraform'], extensions: ['.hcl', '.tf', '.tfvars'] },
  { id: 'html', name: 'HTML', aliases: ['html'], extensions: ['.html', '.htm'] },
  { id: 'html-derivative', name: 'HTML (Derivative)', aliases: ['html-derivative'], extensions: ['.xhtml'] },
  { id: 'http', name: 'HTTP', aliases: ['http'], extensions: ['.http', '.rest'] },
  { id: 'ini', name: 'INI', aliases: ['ini', 'properties'], extensions: ['.ini', '.cfg', '.properties'] },
  { id: 'java', name: 'Java', aliases: ['java'], extensions: ['.java'] },
  { id: 'javascript', name: 'JavaScript', aliases: ['javascript', 'js', 'mjs', 'cjs'], extensions: ['.js', '.mjs', '.cjs'] },
  { id: 'jinja', name: 'Jinja', aliases: ['jinja', 'jinja2'], extensions: ['.jinja', '.jinja2', '.j2'] },
  { id: 'json', name: 'JSON', aliases: ['json'], extensions: ['.json'] },
  { id: 'json5', name: 'JSON5', aliases: ['json5'], extensions: ['.json5'] },
  { id: 'jsonc', name: 'JSON with Comments', aliases: ['jsonc'], extensions: ['.jsonc'] },
  { id: 'jsx', name: 'JSX', aliases: ['jsx'], extensions: ['.jsx'] },
  { id: 'julia', name: 'Julia', aliases: ['julia', 'jl'], extensions: ['.jl'] },
  { id: 'kotlin', name: 'Kotlin', aliases: ['kotlin', 'kt'], extensions: ['.kt', '.kts'] },
  { id: 'latex', name: 'LaTeX', aliases: ['latex', 'tex'], extensions: ['.tex', '.latex'] },
  { id: 'less', name: 'Less', aliases: ['less'], extensions: ['.less'] },
  { id: 'lisp', name: 'Common Lisp', aliases: ['lisp', 'common-lisp'], extensions: ['.lisp', '.lsp'] },
  { id: 'lua', name: 'Lua', aliases: ['lua'], extensions: ['.lua'] },
  { id: 'makefile', name: 'Makefile', aliases: ['makefile', 'make'], extensions: ['Makefile', '.mk'] },
  { id: 'markdown', name: 'Markdown', aliases: ['markdown', 'md'], extensions: ['.md', '.markdown', '.mdx'] },
  { id: 'matlab', name: 'MATLAB', aliases: ['matlab'], extensions: ['.m'] },
  { id: 'nim', name: 'Nim', aliases: ['nim'], extensions: ['.nim'] },
  { id: 'nix', name: 'Nix', aliases: ['nix'], extensions: ['.nix'] },
  { id: 'objective-c', name: 'Objective-C', aliases: ['objective-c', 'objc', 'obj-c'], extensions: ['.m', '.mm'] },
  { id: 'ocaml', name: 'OCaml', aliases: ['ocaml'], extensions: ['.ml', '.mli'] },
  { id: 'pascal', name: 'Pascal', aliases: ['pascal', 'delphi'], extensions: ['.pas', '.pp'] },
  { id: 'perl', name: 'Perl', aliases: ['perl', 'pl'], extensions: ['.pl', '.pm'] },
  { id: 'php', name: 'PHP', aliases: ['php'], extensions: ['.php'] },
  { id: 'plaintext', name: 'Plain Text', aliases: ['plaintext', 'text', 'txt'], extensions: ['.txt'] },
  { id: 'powershell', name: 'PowerShell', aliases: ['powershell', 'ps1', 'pwsh'], extensions: ['.ps1', '.psm1', '.psd1'] },
  { id: 'prisma', name: 'Prisma', aliases: ['prisma'], extensions: ['.prisma'] },
  { id: 'prolog', name: 'Prolog', aliases: ['prolog'], extensions: ['.pl', '.pro'] },
  { id: 'protobuf', name: 'Protocol Buffers', aliases: ['protobuf', 'proto'], extensions: ['.proto'] },
  { id: 'pug', name: 'Pug', aliases: ['pug', 'jade'], extensions: ['.pug'] },
  { id: 'python', name: 'Python', aliases: ['python', 'py'], extensions: ['.py', '.pyi', '.pyw'] },
  { id: 'r', name: 'R', aliases: ['r'], extensions: ['.r', '.R'] },
  { id: 'razor', name: 'ASP.NET Razor', aliases: ['razor', 'cshtml'], extensions: ['.cshtml', '.razor'] },
  { id: 'regexp', name: 'RegExp', aliases: ['regexp', 'regex', 're'], extensions: [] },
  { id: 'ruby', name: 'Ruby', aliases: ['ruby', 'rb'], extensions: ['.rb', '.rake', '.gemspec'] },
  { id: 'rust', name: 'Rust', aliases: ['rust', 'rs'], extensions: ['.rs'] },
  { id: 'sass', name: 'Sass', aliases: ['sass'], extensions: ['.sass'] },
  { id: 'scala', name: 'Scala', aliases: ['scala'], extensions: ['.scala', '.sc'] },
  { id: 'scheme', name: 'Scheme', aliases: ['scheme'], extensions: ['.scm', '.ss'] },
  { id: 'scss', name: 'SCSS', aliases: ['scss'], extensions: ['.scss'] },
  { id: 'shellscript', name: 'Shell', aliases: ['shellscript', 'shell', 'sh', 'bash', 'zsh'], extensions: ['.sh', '.bash', '.zsh'] },
  { id: 'solidity', name: 'Solidity', aliases: ['solidity', 'sol'], extensions: ['.sol'] },
  { id: 'sql', name: 'SQL', aliases: ['sql'], extensions: ['.sql'] },
  { id: 'svelte', name: 'Svelte', aliases: ['svelte'], extensions: ['.svelte'] },
  { id: 'swift', name: 'Swift', aliases: ['swift'], extensions: ['.swift'] },
  { id: 'tcl', name: 'Tcl', aliases: ['tcl'], extensions: ['.tcl'] },
  { id: 'toml', name: 'TOML', aliases: ['toml'], extensions: ['.toml'] },
  { id: 'tsx', name: 'TSX', aliases: ['tsx'], extensions: ['.tsx'] },
  { id: 'typescript', name: 'TypeScript', aliases: ['typescript', 'ts', 'cts', 'mts'], extensions: ['.ts', '.cts', '.mts'] },
  { id: 'vb', name: 'Visual Basic', aliases: ['vb', 'vbnet'], extensions: ['.vb'] },
  { id: 'verilog', name: 'Verilog', aliases: ['verilog', 'sv'], extensions: ['.v', '.sv', '.svh'] },
  { id: 'vhdl', name: 'VHDL', aliases: ['vhdl'], extensions: ['.vhd', '.vhdl'] },
  { id: 'viml', name: 'Vim Script', aliases: ['viml', 'vim'], extensions: ['.vim'] },
  { id: 'vue', name: 'Vue', aliases: ['vue'], extensions: ['.vue'] },
  { id: 'wasm', name: 'WebAssembly', aliases: ['wasm', 'wat'], extensions: ['.wat', '.wast'] },
  { id: 'xml', name: 'XML', aliases: ['xml', 'svg', 'plist'], extensions: ['.xml', '.svg', '.xsl', '.plist'] },
  { id: 'yaml', name: 'YAML', aliases: ['yaml', 'yml'], extensions: ['.yml', '.yaml'] },
  { id: 'zig', name: 'Zig', aliases: ['zig'], extensions: ['.zig'] },
];

export const LANGUAGES: readonly SyntaxLanguage[] = LANGUAGE_SPECS.map((spec) => ({
  id: spec.id,
  name: spec.name,
  aliases: spec.aliases ?? [spec.id],
  extensions: spec.extensions ?? [],
}));

export const THEMES: readonly SyntaxTheme[] = [
  { id: 'andromeeda', name: 'Andromeeda', type: 'dark', background: '#23262E', foreground: '#D5CED9' },
  { id: 'aurora-x', name: 'Aurora X', type: 'dark', background: '#07090F', foreground: '#576daf' },
  { id: 'ayu-dark', name: 'Ayu Dark', type: 'dark', background: '#10141c', foreground: '#bfbdb6' },
  { id: 'ayu-light', name: 'Ayu Light', type: 'light', background: '#fcfcfc', foreground: '#5c6166' },
  { id: 'ayu-mirage', name: 'Ayu Mirage', type: 'dark', background: '#242936', foreground: '#cccac2' },
  { id: 'catppuccin-frappe', name: 'Catppuccin Frappé', type: 'dark', background: '#303446', foreground: '#c6d0f5' },
  { id: 'catppuccin-latte', name: 'Catppuccin Latte', type: 'light', background: '#eff1f5', foreground: '#4c4f69' },
  { id: 'catppuccin-macchiato', name: 'Catppuccin Macchiato', type: 'dark', background: '#24273a', foreground: '#cad3f5' },
  { id: 'catppuccin-mocha', name: 'Catppuccin Mocha', type: 'dark', background: '#1e1e2e', foreground: '#cdd6f4' },
  { id: 'dark-plus', name: 'Dark+', type: 'dark', background: '#1E1E1E', foreground: '#D4D4D4' },
  { id: 'dracula', name: 'Dracula', type: 'dark', background: '#282A36', foreground: '#F8F8F2' },
  { id: 'dracula-soft', name: 'Dracula Soft', type: 'dark', background: '#282A36', foreground: '#f6f6f4' },
  { id: 'everforest-dark', name: 'Everforest Dark', type: 'dark', background: '#2d353b', foreground: '#d3c6aa' },
  { id: 'everforest-light', name: 'Everforest Light', type: 'light', background: '#fdf6e3', foreground: '#5c6a72' },
  { id: 'github-dark', name: 'GitHub Dark', type: 'dark', background: '#24292e', foreground: '#e1e4e8' },
  { id: 'github-dark-default', name: 'GitHub Dark Default', type: 'dark', background: '#0d1117', foreground: '#e6edf3' },
  { id: 'github-dark-dimmed', name: 'GitHub Dark Dimmed', type: 'dimmed', background: '#22272e', foreground: '#adbac7' },
  { id: 'github-dark-high-contrast', name: 'GitHub Dark High Contrast', type: 'dark', background: '#0a0c10', foreground: '#f0f3f6' },
  { id: 'github-light', name: 'GitHub Light', type: 'light', background: '#ffffff', foreground: '#24292e' },
  { id: 'github-light-default', name: 'GitHub Light Default', type: 'light', background: '#ffffff', foreground: '#1f2328' },
  { id: 'github-light-high-contrast', name: 'GitHub Light High Contrast', type: 'light', background: '#ffffff', foreground: '#0e1116' },
  { id: 'gruvbox-dark-hard', name: 'Gruvbox Dark Hard', type: 'dark', background: '#1d2021', foreground: '#ebdbb2' },
  { id: 'gruvbox-dark-medium', name: 'Gruvbox Dark Medium', type: 'dark', background: '#282828', foreground: '#ebdbb2' },
  { id: 'gruvbox-dark-soft', name: 'Gruvbox Dark Soft', type: 'dark', background: '#32302f', foreground: '#ebdbb2' },
  { id: 'gruvbox-light-hard', name: 'Gruvbox Light Hard', type: 'light', background: '#f9f5d7', foreground: '#3c3836' },
  { id: 'gruvbox-light-medium', name: 'Gruvbox Light Medium', type: 'light', background: '#fbf1c7', foreground: '#3c3836' },
  { id: 'gruvbox-light-soft', name: 'Gruvbox Light Soft', type: 'light', background: '#f2e5bc', foreground: '#3c3836' },
  { id: 'horizon', name: 'Horizon', type: 'dark', background: '#1C1E26', foreground: '#D5D8DA' },
  { id: 'horizon-bright', name: 'Horizon Bright', type: 'light', background: '#FDF0ED', foreground: '#06060C' },
  { id: 'houston', name: 'Houston', type: 'dark', background: '#17191e', foreground: '#eef0f9' },
  { id: 'kanagawa-dragon', name: 'Kanagawa Dragon', type: 'dark', background: '#181616', foreground: '#C5C9C5' },
  { id: 'kanagawa-lotus', name: 'Kanagawa Lotus', type: 'light', background: '#F2ECBC', foreground: '#545464' },
  { id: 'kanagawa-wave', name: 'Kanagawa Wave', type: 'dark', background: '#1F1F28', foreground: '#DCD7BA' },
  { id: 'laserwave', name: 'Laserwave', type: 'dark', background: '#27212e', foreground: '#ffffff' },
  { id: 'light-plus', name: 'Light+', type: 'light', background: '#FFFFFF', foreground: '#000000' },
  { id: 'material-theme', name: 'Material Theme', type: 'dark', background: '#263238', foreground: '#EEFFFF' },
  { id: 'material-theme-darker', name: 'Material Theme Darker', type: 'dark', background: '#212121', foreground: '#EEFFFF' },
  { id: 'material-theme-lighter', name: 'Material Theme Lighter', type: 'light', background: '#FAFAFA', foreground: '#90A4AE' },
  { id: 'material-theme-ocean', name: 'Material Theme Ocean', type: 'dark', background: '#0F111A', foreground: '#babed8' },
  { id: 'material-theme-palenight', name: 'Material Theme Palenight', type: 'dark', background: '#292D3E', foreground: '#babed8' },
  { id: 'min-dark', name: 'Min Dark', type: 'dark', background: '#1f1f1f', foreground: '#888888' },
  { id: 'min-light', name: 'Min Light', type: 'light', background: '#ffffff', foreground: '#212121' },
  { id: 'monokai', name: 'Monokai', type: 'dark', background: '#272822', foreground: '#f8f8f2' },
  { id: 'night-owl', name: 'Night Owl', type: 'dark', background: '#011627', foreground: '#d6deeb' },
  { id: 'night-owl-light', name: 'Night Owl Light', type: 'light', background: '#FBFBFB', foreground: '#403f53' },
  { id: 'nord', name: 'Nord', type: 'dark', background: '#2e3440', foreground: '#d8dee9' },
  { id: 'one-dark-pro', name: 'One Dark Pro', type: 'dark', background: '#282c34', foreground: '#abb2bf' },
  { id: 'one-light', name: 'One Light', type: 'light', background: '#FAFAFA', foreground: '#383A42' },
  { id: 'plastic', name: 'Plastic', type: 'dark', background: '#21252B', foreground: '#A9B2C3' },
  { id: 'poimandres', name: 'Poimandres', type: 'dark', background: '#1b1e28', foreground: '#a6accd' },
  { id: 'red', name: 'Red', type: 'dark', background: '#390000', foreground: '#F8F8F8' },
  { id: 'rose-pine', name: 'Rosé Pine', type: 'dark', background: '#191724', foreground: '#e0def4' },
  { id: 'rose-pine-dawn', name: 'Rosé Pine Dawn', type: 'light', background: '#faf4ed', foreground: '#575279' },
  { id: 'rose-pine-moon', name: 'Rosé Pine Moon', type: 'dark', background: '#232136', foreground: '#e0def4' },
  { id: 'slack-dark', name: 'Slack Dark', type: 'dark', background: '#222222', foreground: '#E6E6E6' },
  { id: 'slack-ochin', name: 'Slack Ochin', type: 'light', background: '#ffffff', foreground: '#000000' },
  { id: 'snazzy-light', name: 'Snazzy Light', type: 'light', background: '#FAFBFC', foreground: '#565869' },
  { id: 'solarized-dark', name: 'Solarized Dark', type: 'dark', background: '#002B36', foreground: '#839496' },
  { id: 'solarized-light', name: 'Solarized Light', type: 'light', background: '#FDF6E3', foreground: '#657B83' },
  { id: 'synthwave-84', name: "SynthWave '84", type: 'dark', background: '#262335', foreground: '#ffffff' },
  { id: 'tokyo-night', name: 'Tokyo Night', type: 'dark', background: '#1a1b26', foreground: '#a9b1d6' },
  { id: 'vesper', name: 'Vesper', type: 'dark', background: '#101010', foreground: '#ffffff' },
  { id: 'vitesse-black', name: 'Vitesse Black', type: 'dark', background: '#000000', foreground: '#dbd7ca' },
  { id: 'vitesse-dark', name: 'Vitesse Dark', type: 'dark', background: '#121212', foreground: '#dbd7ca' },
  { id: 'vitesse-light', name: 'Vitesse Light', type: 'light', background: '#ffffff', foreground: '#393a34' },
];

const LANGUAGE_BY_KEY = new Map<string, SyntaxLanguage>();
for (const language of LANGUAGES) {
  LANGUAGE_BY_KEY.set(language.id, language);
  for (const alias of language.aliases) {
    if (!LANGUAGE_BY_KEY.has(alias)) LANGUAGE_BY_KEY.set(alias, language);
  }
}

const THEME_BY_ID = new Map(THEMES.map((theme) => [theme.id, theme]));

const LANGUAGE_BY_EXTENSION = new Map<string, SyntaxLanguage>();
for (const language of LANGUAGES) {
  for (const extension of language.extensions) {
    const key = extension.toLowerCase();
    if (!LANGUAGE_BY_EXTENSION.has(key) && extension.startsWith('.')) {
      LANGUAGE_BY_EXTENSION.set(key, language);
    }
  }
}

const LANGUAGE_BY_FILE_NAME = new Map<string, SyntaxLanguage>();
for (const language of LANGUAGES) {
  for (const extension of language.extensions) {
    if (!extension.startsWith('.')) LANGUAGE_BY_FILE_NAME.set(extension.toLowerCase(), language);
  }
}

export function normalizeLanguageKey(value: string): string {
  return value.trim().toLowerCase();
}

export function resolveLanguage(identifier: string | null | undefined): SyntaxLanguage | undefined {
  if (!identifier) return undefined;
  const language = LANGUAGE_BY_KEY.get(normalizeLanguageKey(identifier));
  if (language) return language;
  const withoutDot = normalizeLanguageKey(identifier).replace(/^\./, '');
  return LANGUAGE_BY_KEY.get(withoutDot);
}

export function detectLanguageFromPath(filePath: string): SyntaxLanguage | undefined {
  const fileName = filePath.split(/[\\/]/).pop() ?? '';
  const loweredName = fileName.toLowerCase();
  const named = LANGUAGE_BY_FILE_NAME.get(loweredName);
  if (named) return named;
  if (loweredName === '.env' || loweredName.startsWith('.env.')) return resolveLanguage('dotenv');
  const dotIndex = loweredName.lastIndexOf('.');
  if (dotIndex <= 0 && !loweredName.startsWith('.')) return undefined;
  const extension = loweredName.slice(dotIndex);
  if (loweredName.endsWith('.d.ts')) return resolveLanguage('typescript');
  return LANGUAGE_BY_EXTENSION.get(extension);
}

export function resolveTheme(identifier: string | null | undefined): SyntaxTheme | undefined {
  if (!identifier) return undefined;
  return THEME_BY_ID.get(normalizeLanguageKey(identifier));
}

export function themesByTone(type: ThemeTone): readonly SyntaxTheme[] {
  return THEMES.filter((theme) => theme.type === type);
}

export function isDarkTheme(theme: SyntaxTheme): boolean {
  return theme.type !== 'light';
}

export function defaultThemeForTone(tone: 'light' | 'dark'): SyntaxTheme {
  const preferredId = tone === 'dark' ? 'github-dark-default' : 'github-light-default';
  return resolveTheme(preferredId) ?? THEMES[0];
}
