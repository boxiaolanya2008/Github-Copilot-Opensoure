import type { LucideIcon } from '@/assets/icons';
import {
  ArchiveIcon,
  BookOpenIcon,
  CodeXmlIcon,
  CpuIcon,
  DatabaseIcon,
  FileCodeIcon,
  FileIcon,
  FileTextIcon,
  FolderIcon,
  GlobeIcon,
  ImageIcon,
  LockIcon,
  PaletteIcon,
  SettingsIcon,
  Table2Icon,
  TerminalIcon,
} from '@/assets/icons';
import { joinClassNames } from './composerStrings';

export type FileTypeIconKind =
  | 'image'
  | 'json'
  | 'html'
  | 'css'
  | 'js'
  | 'ts'
  | 'md'
  | 'py'
  | 'rs'
  | 'go'
  | 'java'
  | 'kt'
  | 'c'
  | 'cpp'
  | 'cs'
  | 'rb'
  | 'php'
  | 'sh'
  | 'yml'
  | 'toml'
  | 'xml'
  | 'sql'
  | 'txt'
  | 'csv'
  | 'lock'
  | 'env'
  | 'dat'
  | 'exe'
  | 'zip'
  | 'pdf'
  | 'folder'
  | 'default';

const EXTENSION_KINDS: Record<string, FileTypeIconKind> = {
  png: 'image',
  jpg: 'image',
  jpeg: 'image',
  gif: 'image',
  webp: 'image',
  bmp: 'image',
  ico: 'image',
  svg: 'image',
  avif: 'image',
  json: 'json',
  jsonc: 'json',
  html: 'html',
  htm: 'html',
  css: 'css',
  scss: 'css',
  sass: 'css',
  less: 'css',
  js: 'js',
  mjs: 'js',
  cjs: 'js',
  jsx: 'js',
  ts: 'ts',
  mts: 'ts',
  cts: 'ts',
  tsx: 'ts',
  md: 'md',
  mdx: 'md',
  markdown: 'md',
  py: 'py',
  pyi: 'py',
  rs: 'rs',
  go: 'go',
  java: 'java',
  kt: 'kt',
  kts: 'kt',
  c: 'c',
  h: 'c',
  cpp: 'cpp',
  cc: 'cpp',
  cxx: 'cpp',
  hpp: 'cpp',
  hh: 'cpp',
  hxx: 'cpp',
  cs: 'cs',
  rb: 'rb',
  php: 'php',
  sh: 'sh',
  bash: 'sh',
  zsh: 'sh',
  fish: 'sh',
  ps1: 'sh',
  bat: 'sh',
  cmd: 'sh',
  yml: 'yml',
  yaml: 'yml',
  toml: 'toml',
  xml: 'xml',
  xsl: 'xml',
  xslt: 'xml',
  sql: 'sql',
  txt: 'txt',
  log: 'txt',
  text: 'txt',
  csv: 'csv',
  tsv: 'csv',
  lock: 'lock',
  env: 'env',
  dat: 'dat',
  bin: 'dat',
  exe: 'exe',
  msi: 'exe',
  dll: 'exe',
  so: 'exe',
  dylib: 'exe',
  zip: 'zip',
  tar: 'zip',
  gz: 'zip',
  rar: 'zip',
  '7z': 'zip',
  tgz: 'zip',
  bz2: 'zip',
  xz: 'zip',
  pdf: 'pdf',
};

const KIND_GLYPHS: Record<FileTypeIconKind, LucideIcon> = {
  image: ImageIcon,
  json: CodeXmlIcon,
  html: GlobeIcon,
  css: PaletteIcon,
  js: FileCodeIcon,
  ts: FileCodeIcon,
  md: BookOpenIcon,
  py: FileCodeIcon,
  rs: FileCodeIcon,
  go: FileCodeIcon,
  java: FileCodeIcon,
  kt: FileCodeIcon,
  c: FileCodeIcon,
  cpp: FileCodeIcon,
  cs: FileCodeIcon,
  rb: FileCodeIcon,
  php: FileCodeIcon,
  sh: TerminalIcon,
  yml: SettingsIcon,
  toml: SettingsIcon,
  xml: CodeXmlIcon,
  sql: DatabaseIcon,
  txt: FileTextIcon,
  csv: Table2Icon,
  lock: LockIcon,
  env: LockIcon,
  dat: DatabaseIcon,
  exe: CpuIcon,
  zip: ArchiveIcon,
  pdf: FileTextIcon,
  folder: FolderIcon,
  default: FileIcon,
};

export function resolveFileTypeIcon(name: string): FileTypeIconKind {
  if (!name) return 'default';
  const normalized = name.trim().toLowerCase().replace(/\\/g, '/');
  if (!normalized) return 'default';
  if (normalized === 'folder' || normalized.endsWith('/')) return 'folder';
  const base = normalized.slice(normalized.lastIndexOf('/') + 1);
  if (base === '.env' || base.startsWith('.env.')) return 'env';
  const dot = base.lastIndexOf('.');
  if (dot <= 0) return 'default';
  const extension = base.slice(dot + 1);
  return EXTENSION_KINDS[extension] ?? 'default';
}

export interface FileTypeIconProps {
  name: string;
  size?: number;
  className?: string;
  kind?: 'file' | 'folder';
}

export function FileTypeIcon({ name, size = 16, className, kind }: FileTypeIconProps) {
  const resolved = kind === 'folder' ? 'folder' : resolveFileTypeIcon(name);
  const Glyph = KIND_GLYPHS[resolved];
  return (
    <span
      data-file-icon-kind={resolved}
      aria-hidden="true"
      className={joinClassNames('inline-flex shrink-0 items-center justify-center', className)}
      style={{ width: size, height: size }}
    >
      <Glyph size={size} />
    </span>
  );
}
