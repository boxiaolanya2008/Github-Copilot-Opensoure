#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const STYLES_DIR = path.join(ROOT, 'frontend', 'src', 'styles', 'original');
const REL_STYLES_DIR = 'frontend/src/styles/original';
const BASELINE_REF = process.env.CSS_BASELINE_REF || 'css-baseline';
const MANIFEST_FILE = 'index.css';
const PART_PATTERN = /^(.+)\.part(\d+)\.css$/;

const USAGE = `Usage: node tools/css-verify.mjs [--list] [--json]

Semantically compares every CSS file in ${REL_STYLES_DIR} with the original
copied into git ${BASELINE_REF}. Comments are dropped and all whitespace outside
strings is removed before comparing token strings. Split part files are
concatenated in index.css import order; for split stylesheets, consecutive
top-level @layer utilities blocks are merged back into one before comparing
with their original. Legacy hashed filenames (see CSS_RENAME_MAP) are mapped to
their readable domain names on both sides, so the script works before and after
the rename.

Options:
  --list   Show one row per logical stylesheet (and its parts) with current
           bytes, lines, identical status and the first difference location.
  --json   Print the full report as JSON (takes precedence over --list).
  --help   Show this message.

Exit code: 0 when every file is semantically identical, 1 when any differs,
2 on invocation or git errors.`;

const CSS_WHITESPACE = new Set([' ', '\t', '\n', '\r', '\f', '\v']);

export const CSS_RENAME_MAP = Object.freeze({
  'App-qt0aIhk0.css': 'app-base.css',
  'App-DVxaXLQC.css': 'app-sidebar.css',
  'main-DsiH8pLb.css': 'github-theme.css',
  'button-group-DiUIKMiU.css': 'button-group.css',
  'katex-B-Q3nfDX.css': 'katex.css',
  'run-CoxA8VCs.css': 'run.css',
  'useWorkspaceRemoteHostPresentation-BkcnZlNn.css': 'workspace-remote-host.css',
  'composer-extras-C8inzfFZ.css': 'composer-extras.css',
  'composer-CoBxeWEg.css': 'composer.css',
  'voiceIntroScript-QKHT4vGL.css': 'voice-intro.css',
  'YearInReviewSnow-Cp-6J0zf.css': 'year-in-review-snow.css',
  'comments-plugin-yirAY_9P.css': 'comments-plugin.css',
  'DiffViewer-B4azO_hV.css': 'diff-viewer.css',
  'StartupPermissionPrompt-t9wv_ozH.css': 'startup-permission-prompt.css',
  'ActivityTicker-DW8PNh-p.css': 'activity-ticker.css',
  'sidebar-section-C-jXQqG8.css': 'sidebar-section.css',
  'MarkdownFileEditor-BzVRpXFy.css': 'markdown-file-editor.css',
  'DiffSurfaceV4-BGsAOV3i.css': 'diff-surface.css',
  'useConversationTaskOpener-Fs_o9AXK.css': 'conversation-task-opener.css',
  'vendor-terminal-DkTCHfhq.css': 'vendor-terminal.css',
  'UniverWorkbookCanvas-CloOBRRW.css': 'univer-workbook-canvas.css',
  'launch-DhkZbs-q.css': 'launch.css',
});

const LEGACY_BY_CANONICAL = new Map(
  Object.entries(CSS_RENAME_MAP).map(([legacyName, canonicalName]) => [canonicalName, legacyName]),
);

export function canonicalStylesheetName(name) {
  const cleaned = name.replace(/^\.\//, '');
  const partMatch = PART_PATTERN.exec(cleaned);
  const logicalName = partMatch ? `${partMatch[1]}.css` : cleaned;
  const canonicalLogical = CSS_RENAME_MAP[logicalName] ?? logicalName;
  return partMatch ? canonicalLogical.replace(/\.css$/, `.part${partMatch[2]}.css`) : canonicalLogical;
}

export function legacyStylesheetName(canonicalName) {
  return LEGACY_BY_CANONICAL.get(canonicalName) ?? canonicalName;
}

export function parseArgs(argv) {
  const options = { list: false, json: false, help: false };
  for (const arg of argv) {
    if (arg === '--list') options.list = true;
    else if (arg === '--json') options.json = true;
    else if (arg === '--help' || arg === '-h') options.help = true;
    else {
      console.error(`Unknown argument: ${arg}\n\n${USAGE}`);
      process.exit(2);
    }
  }
  return options;
}

export function normalizeCss(raw) {
  const out = [];
  const map = [];
  const length = raw.length;
  let i = raw.charCodeAt(0) === 0xfeff ? 1 : 0;

  while (i < length) {
    const ch = raw[i];

    if (ch === '/' && raw[i + 1] === '*') {
      const end = raw.indexOf('*/', i + 2);
      i = end === -1 ? length : end + 2;
      continue;
    }

    if (ch === '"' || ch === "'") {
      const quote = ch;
      out.push(ch);
      map.push(i);
      i += 1;
      while (i < length) {
        const c = raw[i];
        out.push(c);
        map.push(i);
        if (c === '\\' && i + 1 < length) {
          out.push(raw[i + 1]);
          map.push(i + 1);
          i += 2;
          continue;
        }
        i += 1;
        if (c === quote) break;
      }
      continue;
    }

    if (ch === '\\' && i + 1 < length) {
      out.push(ch);
      map.push(i);
      out.push(raw[i + 1]);
      map.push(i + 1);
      i += 2;
      continue;
    }

    if (CSS_WHITESPACE.has(ch)) {
      i += 1;
      continue;
    }

    out.push(ch);
    map.push(i);
    i += 1;
  }

  return { text: out.join(''), map: Int32Array.from(map) };
}

function blankComments(raw) {
  const chars = raw.split('');
  const length = raw.length;
  let i = raw.charCodeAt(0) === 0xfeff ? 1 : 0;
  while (i < length) {
    const ch = raw[i];
    if (ch === '"' || ch === "'") {
      const quote = ch;
      i += 1;
      while (i < length) {
        const c = raw[i];
        if (c === '\\' && i + 1 < length) {
          i += 2;
          continue;
        }
        i += 1;
        if (c === quote) break;
      }
      continue;
    }
    if (ch === '/' && raw[i + 1] === '*') {
      const end = raw.indexOf('*/', i + 2);
      const stop = end === -1 ? length : end + 2;
      for (let j = i; j < stop; j += 1) {
        if (chars[j] !== '\n' && chars[j] !== '\r') chars[j] = ' ';
      }
      i = stop;
      continue;
    }
    i += 1;
  }
  return chars.join('');
}

export function parseImports(raw) {
  const cleaned = blankComments(raw);
  const regex = /@import\s+(?:url\(\s*)?(?:(['"])([^'"]+)\1|([^\s;)]+))/g;
  const imports = [];
  let match;
  while ((match = regex.exec(cleaned)) !== null) {
    imports.push({ path: (match[2] ?? match[3]).trim(), index: match.index });
  }
  return imports;
}

export function normalizeImportPath(importPath) {
  return importPath.replace(/^\.\//, '');
}

function buildLineStarts(raw) {
  const starts = [0];
  for (let i = 0; i < raw.length; i += 1) {
    if (raw.charCodeAt(i) === 10) starts.push(i + 1);
  }
  return starts;
}

function offsetToLineCol(lineStarts, offset) {
  let low = 0;
  let high = lineStarts.length - 1;
  while (low < high) {
    const mid = (low + high + 1) >> 1;
    if (lineStarts[mid] <= offset) low = mid;
    else high = mid - 1;
  }
  return { line: low + 1, column: offset - lineStarts[low] + 1 };
}

function countLines(raw) {
  if (raw.length === 0) return 0;
  let lines = 0;
  for (let i = 0; i < raw.length; i += 1) {
    if (raw.charCodeAt(i) === 10) lines += 1;
  }
  if (raw[raw.length - 1] !== '\n') lines += 1;
  return lines;
}

function makeSegment(file, raw) {
  return {
    file,
    raw,
    lineStarts: buildLineStarts(raw),
    norm: normalizeCss(raw),
  };
}

function loadCurrentSegment(file) {
  const absolutePath = path.join(STYLES_DIR, file);
  if (!fs.existsSync(absolutePath)) return null;
  const raw = fs.readFileSync(absolutePath, 'utf8');
  const bytes = fs.statSync(absolutePath).size;
  return { segment: makeSegment(file, raw), bytes, lines: countLines(raw) };
}

function gitShowBaseline(relPath) {
  try {
    const output = execFileSync('git', ['-C', ROOT, 'show', `${BASELINE_REF}:${relPath}`], {
      maxBuffer: 256 * 1024 * 1024,
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    return output.toString('utf8');
  } catch (error) {
    throw new Error(`git show ${BASELINE_REF}:${relPath} failed: ${error.message}`);
  }
}

function combineSegments(segments) {
  const text = segments.map((entry) => entry.norm.text).join('');
  return { text, segments };
}

function makeSnippet(text, index, maxLength = 60) {
  const slice = text.slice(index, index + maxLength);
  const ellipsis = index + maxLength < text.length ? '…' : '';
  return JSON.stringify(slice) + ellipsis;
}

function skipString(text, index) {
  const quote = text[index];
  const length = text.length;
  let i = index + 1;
  while (i < length) {
    const ch = text[i];
    if (ch === '\\' && i + 1 < length) {
      i += 2;
      continue;
    }
    i += 1;
    if (ch === quote) break;
  }
  return i;
}

function findTopLevelLayerUtilitiesBlocks(text) {
  const blocks = [];
  const length = text.length;
  let i = 0;
  let ruleStart = 0;

  while (i < length) {
    const ch = text[i];
    if (ch === '"' || ch === "'") {
      i = skipString(text, i);
      continue;
    }
    if (ch === '\\' && i + 1 < length) {
      i += 2;
      continue;
    }
    if (ch === '{') {
      const prelude = text.slice(ruleStart, i).toLowerCase();
      let depth = 0;
      let j = i;
      let closeBrace = -1;
      while (j < length) {
        const c = text[j];
        if (c === '"' || c === "'") {
          j = skipString(text, j);
          continue;
        }
        if (c === '\\' && j + 1 < length) {
          j += 2;
          continue;
        }
        if (c === '{') depth += 1;
        else if (c === '}') {
          depth -= 1;
          if (depth === 0) {
            closeBrace = j;
            break;
          }
        }
        j += 1;
      }
      if (closeBrace === -1) break;
      if (prelude === '@layerutilities') {
        blocks.push({ start: ruleStart, openBrace: i, closeBrace });
      }
      i = closeBrace + 1;
      ruleStart = i;
      continue;
    }
    if (ch === ';' || ch === '}') {
      ruleStart = i + 1;
    }
    i += 1;
  }
  return blocks;
}

export function mergeConsecutiveLayerUtilities(combined) {
  const sourceText = combined.text;
  const blocks = findTopLevelLayerUtilitiesBlocks(sourceText);
  if (blocks.length < 2) return combined;

  const runs = [];
  let currentRun = [blocks[0]];
  for (let i = 1; i < blocks.length; i += 1) {
    if (blocks[i].start === blocks[i - 1].closeBrace + 1) {
      currentRun.push(blocks[i]);
    } else {
      if (currentRun.length > 1) runs.push(currentRun);
      currentRun = [blocks[i]];
    }
  }
  if (currentRun.length > 1) runs.push(currentRun);
  if (runs.length === 0) return combined;

  const pieces = [];
  let cursor = 0;
  for (const run of runs) {
    const first = run[0];
    const last = run[run.length - 1];
    pieces.push({ start: cursor, end: first.openBrace + 1 });
    for (const block of run) {
      pieces.push({ start: block.openBrace + 1, end: block.closeBrace });
    }
    pieces.push({ start: last.closeBrace, end: last.closeBrace + 1 });
    cursor = last.closeBrace + 1;
  }
  pieces.push({ start: cursor, end: sourceText.length });

  const keptParts = [];
  const originMap = [];
  for (const piece of pieces) {
    keptParts.push(sourceText.slice(piece.start, piece.end));
    for (let i = piece.start; i < piece.end; i += 1) originMap.push(i);
  }

  return {
    text: keptParts.join(''),
    segments: combined.segments,
    originMap: Int32Array.from(originMap),
    sourceLength: sourceText.length,
  };
}

function locateInCombined(combined, index) {
  const atEnd = index >= combined.text.length;
  let sourceIndex;
  if (atEnd) {
    sourceIndex = combined.originMap ? combined.sourceLength : combined.text.length;
  } else {
    sourceIndex = combined.originMap ? combined.originMap[index] : index;
  }

  let offset = 0;
  for (const segment of combined.segments) {
    const segmentLength = segment.norm.text.length;
    if (sourceIndex < offset + segmentLength) {
      const local = sourceIndex - offset;
      const rawOffset = segment.norm.map[local];
      const { line, column } = offsetToLineCol(segment.lineStarts, rawOffset);
      return {
        file: segment.file,
        line,
        column,
        rawOffset,
        snippet: makeSnippet(combined.text, index),
      };
    }
    offset += segmentLength;
  }

  const last = combined.segments[combined.segments.length - 1];
  if (!last) return null;
  const rawOffset = last.raw.length;
  const endLineStart = last.lineStarts[last.lineStarts.length - 1];
  return {
    file: last.file,
    line: last.lineStarts.length,
    column: rawOffset - endLineStart + 1,
    rawOffset,
    snippet: '',
  };
}

function findFirstDiff(currentText, baselineText) {
  const limit = Math.min(currentText.length, baselineText.length);
  let index = 0;
  while (index < limit && currentText.charCodeAt(index) === baselineText.charCodeAt(index)) {
    index += 1;
  }
  if (index === currentText.length && index === baselineText.length) return null;
  return index;
}

function compareNormalized(currentCombined, baselineCombined) {
  const diffIndex = findFirstDiff(currentCombined.text, baselineCombined.text);
  if (diffIndex === null) return null;
  return {
    normalizedIndex: diffIndex,
    current: locateInCombined(currentCombined, diffIndex),
    original: locateInCombined(baselineCombined, diffIndex),
  };
}

function buildCurrentManifest() {
  const manifestPath = path.join(STYLES_DIR, MANIFEST_FILE);
  if (!fs.existsSync(manifestPath)) {
    throw new Error(`Missing ${MANIFEST_FILE} in ${REL_STYLES_DIR}`);
  }
  const raw = fs.readFileSync(manifestPath, 'utf8');
  const bytes = fs.statSync(manifestPath).size;
  const lineStarts = buildLineStarts(raw);
  const imports = parseImports(raw);
  const groups = [];
  const groupByName = new Map();
  const warnings = [];

  for (const entry of imports) {
    const file = normalizeImportPath(entry.path);
    if (/^[a-z]+:/i.test(file) || file.startsWith('//')) continue;
    const partMatch = PART_PATTERN.exec(file);
    const rawLogicalName = partMatch ? `${partMatch[1]}.css` : file;
    const logicalName = canonicalStylesheetName(rawLogicalName);
    const lastGroup = groups[groups.length - 1];
    let group = groupByName.get(logicalName);

    if (!group) {
      group = { logicalName, sources: [], warnings: [] };
      groups.push(group);
      groupByName.set(logicalName, group);
    } else if (!lastGroup || lastGroup.logicalName !== logicalName) {
      group.warnings.push(`imports for ${logicalName} are not contiguous in index.css`);
    }

    group.sources.push({
      file,
      partNumber: partMatch ? Number(partMatch[2]) : null,
      importIndex: entry.index,
      importLine: offsetToLineCol(lineStarts, entry.index).line,
    });
  }

  for (const group of groups) {
    const partNumbers = group.sources.filter((s) => s.partNumber !== null).map((s) => s.partNumber);
    if (partNumbers.length > 0) {
      if (partNumbers.length !== group.sources.length) {
        group.warnings.push(`mixes part files and a monolithic file for ${group.logicalName}`);
      }
      const ordered = partNumbers.every((value, idx) => value === idx + 1);
      if (!ordered) {
        group.warnings.push(`part numbers for ${group.logicalName} are not 1..${partNumbers.length} in import order`);
      }
    }
    for (const warning of group.warnings) warnings.push(warning);
  }

  return {
    raw,
    bytes,
    lines: countLines(raw),
    lineStarts,
    imports,
    groups,
    groupByName,
    warnings,
  };
}

function buildBaselineManifest() {
  const raw = gitShowBaseline(`${REL_STYLES_DIR}/${MANIFEST_FILE}`);
  const lineStarts = buildLineStarts(raw);
  const imports = parseImports(raw);
  const names = [];
  const positions = [];
  const logicalFiles = new Map();
  for (const entry of imports) {
    const file = normalizeImportPath(entry.path);
    if (/^[a-z]+:/i.test(file) || file.startsWith('//')) continue;
    const partMatch = PART_PATTERN.exec(file);
    const rawLogicalName = partMatch ? `${partMatch[1]}.css` : file;
    const logicalName = canonicalStylesheetName(rawLogicalName);
    if (!logicalFiles.has(logicalName)) logicalFiles.set(logicalName, rawLogicalName);
    names.push(logicalName);
    positions.push({
      file: MANIFEST_FILE,
      line: offsetToLineCol(lineStarts, entry.index).line,
      column: offsetToLineCol(lineStarts, entry.index).column,
      rawOffset: entry.index,
      importPath: file,
    });
  }
  return { raw, lineStarts, imports, names, positions, logicalFiles };
}

function compareManifest(currentManifest, baselineManifest) {
  const currentNames = currentManifest.groups.map((group) => group.logicalName);
  const baselineNames = baselineManifest.names;
  const limit = Math.min(currentNames.length, baselineNames.length);
  let diffIndex = 0;
  while (diffIndex < limit && currentNames[diffIndex] === baselineNames[diffIndex]) {
    diffIndex += 1;
  }
  const identical = diffIndex === currentNames.length && diffIndex === baselineNames.length;
  if (identical) return { identical: true, firstDiff: null, currentNames, baselineNames };

  const currentLocation = currentManifest.groups[diffIndex]
    ? (() => {
        const source = currentManifest.groups[diffIndex].sources[0];
        const { line, column } = offsetToLineCol(currentManifest.lineStarts, source.importIndex);
        return {
          file: MANIFEST_FILE,
          line,
          column,
          rawOffset: source.importIndex,
          snippet: JSON.stringify(currentNames[diffIndex] ?? null),
        };
      })()
    : {
        file: MANIFEST_FILE,
        line: currentManifest.lineStarts.length,
        column: currentManifest.raw.length - currentManifest.lineStarts[currentManifest.lineStarts.length - 1] + 1,
        rawOffset: currentManifest.raw.length,
        snippet: '',
      };

  const baselinePosition = baselineManifest.positions[diffIndex];
  const originalLocation = baselinePosition
    ? {
        file: MANIFEST_FILE,
        line: baselinePosition.line,
        column: baselinePosition.column,
        rawOffset: baselinePosition.rawOffset,
        snippet: JSON.stringify(baselineNames[diffIndex] ?? null),
      }
    : {
        file: MANIFEST_FILE,
        line: baselineManifest.lineStarts.length,
        column:
          baselineManifest.raw.length -
          baselineManifest.lineStarts[baselineManifest.lineStarts.length - 1] +
          1,
        rawOffset: baselineManifest.raw.length,
        snippet: '',
      };

  return {
    identical: false,
    firstDiff: {
      normalizedIndex: diffIndex,
      current: currentLocation,
      original: originalLocation,
    },
    currentNames,
    baselineNames,
  };
}

function buildStylesheetEntry(logicalName, baselineRaw, currentGroup) {
  const baselineCombined = combineSegments([makeSegment(logicalName, baselineRaw)]);
  const entry = {
    name: logicalName,
    kind: 'stylesheet',
    status: 'PASS',
    identical: true,
    bytes: 0,
    lines: 0,
    parts: [],
    imports: currentGroup ? currentGroup.sources.map((s) => s.file) : [],
    firstDiff: null,
    reason: null,
    warnings: currentGroup ? [...currentGroup.warnings] : [],
  };

  if (!currentGroup) {
    entry.status = 'FAIL';
    entry.identical = false;
    entry.reason = 'not imported by current index.css';
    return entry;
  }

  const segments = [];
  const missingFiles = [];
  for (const source of currentGroup.sources) {
    const loaded = loadCurrentSegment(source.file);
    if (!loaded) {
      missingFiles.push(source.file);
      entry.parts.push({ file: source.file, bytes: 0, lines: 0, missing: true });
      continue;
    }
    entry.bytes += loaded.bytes;
    entry.lines += loaded.lines;
    entry.parts.push({ file: source.file, bytes: loaded.bytes, lines: loaded.lines });
    segments.push(loaded.segment);
  }

  if (missingFiles.length > 0) {
    entry.status = 'FAIL';
    entry.identical = false;
    entry.reason = `missing file(s): ${missingFiles.join(', ')}`;
    return entry;
  }

  const currentCombined = combineSegments(segments);
  const currentComparable =
    currentGroup.sources.length > 1 ? mergeConsecutiveLayerUtilities(currentCombined) : currentCombined;
  const firstDiff = compareNormalized(currentComparable, baselineCombined);
  if (firstDiff) {
    entry.status = 'FAIL';
    entry.identical = false;
    entry.firstDiff = firstDiff;
  }
  return entry;
}

function collectUnreferencedFiles(currentManifest) {
  const importedFiles = new Set(currentManifest.imports.map((entry) => normalizeImportPath(entry.path)));
  const entries = fs.readdirSync(STYLES_DIR, { withFileTypes: true });
  const unreferenced = [];
  for (const dirent of entries) {
    if (!dirent.isFile() || !dirent.name.endsWith('.css')) continue;
    if (dirent.name === MANIFEST_FILE) continue;
    if (!importedFiles.has(dirent.name)) unreferenced.push(dirent.name);
  }
  unreferenced.sort();
  return unreferenced;
}

function formatLocation(location) {
  if (!location) return '(end)';
  const snippet = location.snippet ? ` ${location.snippet}` : '';
  return `${location.file}:${location.line}:${location.column}${snippet}`;
}

function formatFirstDiff(firstDiff) {
  if (!firstDiff) return '-';
  return `norm#${firstDiff.normalizedIndex}: ${formatLocation(firstDiff.current)} != HEAD ${formatLocation(
    firstDiff.original,
  )}`;
}

function buildReport() {
  const currentManifest = buildCurrentManifest();
  const baselineManifest = buildBaselineManifest();
  const manifestComparison = compareManifest(currentManifest, baselineManifest);
  const entries = [];

  entries.push({
    name: MANIFEST_FILE,
    kind: 'manifest',
    status: manifestComparison.identical ? 'PASS' : 'FAIL',
    identical: manifestComparison.identical,
    bytes: currentManifest.bytes,
    lines: currentManifest.lines,
    parts: [],
    imports: manifestComparison.currentNames,
    baselineImports: manifestComparison.baselineNames,
    firstDiff: manifestComparison.firstDiff,
    reason: manifestComparison.identical ? null : 'import order or logical stylesheet set differs from HEAD',
    warnings: [...currentManifest.warnings],
  });

  const baselineNames = new Set(baselineManifest.names);
  for (const logicalName of baselineManifest.names) {
    const baselineFile = baselineManifest.logicalFiles.get(logicalName) ?? legacyStylesheetName(logicalName);
    const baselineRaw = gitShowBaseline(`${REL_STYLES_DIR}/${baselineFile}`);
    const currentGroup = currentManifest.groupByName.get(logicalName) ?? null;
    entries.push(buildStylesheetEntry(logicalName, baselineRaw, currentGroup));
  }

  for (const group of currentManifest.groups) {
    if (baselineNames.has(group.logicalName)) continue;
    let bytes = 0;
    let lines = 0;
    const parts = [];
    const missing = [];
    for (const source of group.sources) {
      const loaded = loadCurrentSegment(source.file);
      if (!loaded) {
        missing.push(source.file);
        parts.push({ file: source.file, bytes: 0, lines: 0, missing: true });
        continue;
      }
      bytes += loaded.bytes;
      lines += loaded.lines;
      parts.push({ file: source.file, bytes: loaded.bytes, lines: loaded.lines });
    }
    entries.push({
      name: group.logicalName,
      kind: 'stylesheet',
      status: 'FAIL',
      identical: false,
      bytes,
      lines,
      parts,
      imports: group.sources.map((s) => s.file),
      firstDiff: null,
      reason: missing.length > 0 ? `not present in HEAD and missing files: ${missing.join(', ')}` : 'not present in HEAD baseline',
      warnings: [...group.warnings],
    });
  }

  for (const file of collectUnreferencedFiles(currentManifest)) {
    const loaded = loadCurrentSegment(file);
    entries.push({
      name: file,
      kind: 'unreferenced',
      status: 'FAIL',
      identical: false,
      bytes: loaded ? loaded.bytes : 0,
      lines: loaded ? loaded.lines : 0,
      parts: [],
      imports: [],
      firstDiff: null,
      reason: 'CSS file exists on disk but is not imported by index.css',
      warnings: [],
    });
  }

  const failed = entries.filter((entry) => !entry.identical);
  return {
    baseline: BASELINE_REF,
    directory: REL_STYLES_DIR,
    total: entries.length,
    passed: entries.length - failed.length,
    failed: failed.length,
    ok: failed.length === 0,
    entries,
  };
}

function padEnd(value, width) {
  return value.length >= width ? value : value + ' '.repeat(width - value.length);
}

function padStart(value, width) {
  return value.length >= width ? value : ' '.repeat(width - value.length) + value;
}

function printList(report) {
  const rows = [];
  for (const entry of report.entries) {
    const label =
      entry.kind === 'manifest'
        ? `${entry.name} (manifest)`
        : entry.kind === 'unreferenced'
          ? `${entry.name} (unreferenced)`
          : entry.parts.length > 1
            ? `${entry.name} [${entry.parts.length} parts]`
            : entry.name;
    rows.push({
      label,
      bytes: String(entry.bytes),
      lines: String(entry.lines),
      status: entry.identical ? 'IDENTICAL' : 'DIFFERENT',
      detail: entry.identical
        ? entry.warnings.length > 0
          ? `- (warnings: ${entry.warnings.join('; ')})`
          : '-'
        : entry.firstDiff
          ? formatFirstDiff(entry.firstDiff)
          : `- (${entry.reason ?? 'differs'})`,
    });
    if (entry.parts.length > 1) {
      for (const part of entry.parts) {
        rows.push({
          label: `  ${part.file}`,
          bytes: String(part.bytes),
          lines: String(part.lines),
          status: part.missing ? 'MISSING' : 'part',
          detail: part.missing ? 'file not found' : '',
        });
      }
    }
  }

  const headers = { label: 'FILE', bytes: 'BYTES', lines: 'LINES', status: 'STATUS', detail: 'FIRST DIFF' };
  const widths = {
    label: Math.max(headers.label.length, ...rows.map((row) => row.label.length)),
    bytes: Math.max(headers.bytes.length, ...rows.map((row) => row.bytes.length)),
    lines: Math.max(headers.lines.length, ...rows.map((row) => row.lines.length)),
    status: Math.max(headers.status.length, ...rows.map((row) => row.status.length)),
  };

  console.log(
    `${padEnd(headers.label, widths.label)}  ${padStart(headers.bytes, widths.bytes)}  ${padStart(
      headers.lines,
      widths.lines,
    )}  ${padEnd(headers.status, widths.status)}  ${headers.detail}`,
  );
  for (const row of rows) {
    console.log(
      `${padEnd(row.label, widths.label)}  ${padStart(row.bytes, widths.bytes)}  ${padStart(
        row.lines,
        widths.lines,
      )}  ${padEnd(row.status, widths.status)}  ${row.detail}`,
    );
  }
}

function printDefault(report) {
  console.log(`CSS semantic verification (${REL_STYLES_DIR} vs git ${BASELINE_REF})`);
  for (const entry of report.entries) {
    if (entry.identical) {
      const warningSuffix = entry.warnings.length > 0 ? ` (warnings: ${entry.warnings.join('; ')})` : '';
      console.log(`PASS ${entry.name}${warningSuffix}`);
    } else {
      console.log(`FAIL ${entry.name}: ${formatFirstDiff(entry.firstDiff)}${entry.reason ? ` [${entry.reason}]` : ''}`);
    }
  }
}

function printSummary(report) {
  const verdict = report.ok ? 'PASS' : 'FAIL';
  console.log(`Summary: ${verdict} — ${report.passed}/${report.total} identical, ${report.failed} different`);
}

function main() {
  const options = parseArgs(process.argv.slice(2));
  if (options.help) {
    console.log(USAGE);
    return 0;
  }

  let report;
  try {
    report = buildReport();
  } catch (error) {
    console.error(`css-verify error: ${error.message}`);
    return 2;
  }

  if (options.json) {
    process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
  } else if (options.list) {
    printList(report);
    printSummary(report);
  } else {
    printDefault(report);
    printSummary(report);
  }

  return report.ok ? 0 : 1;
}

const invokedDirectly = process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href;
if (invokedDirectly) {
  process.exitCode = main();
}
