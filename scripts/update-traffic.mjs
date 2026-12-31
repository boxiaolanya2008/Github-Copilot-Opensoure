#!/usr/bin/env node
// Fetches GitHub repository traffic (views and clones) and renders the stats block in README.md / README-ZH.md
// plus a daily trend chart at docs/stats/traffic.svg. Requires a token with repo push access
// (GITHUB_TOKEN or `gh auth token`).
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const REPO = process.env.TRAFFIC_REPO || 'boxiaolanya2008/github-app-opensoure';
const START_MARK = '<!-- TRAFFIC:START -->';
const END_MARK = '<!-- TRAFFIC:END -->';

function token() {
  if (process.env.GITHUB_TOKEN) return process.env.GITHUB_TOKEN;
  if (process.env.GH_TOKEN) return process.env.GH_TOKEN;
  try {
    return execFileSync('gh', ['auth', 'token'], { encoding: 'utf8' }).trim();
  } catch {
    return '';
  }
}

async function api(path) {
  const t = token();
  const headers = { Accept: 'application/vnd.github+json', 'User-Agent': 'copilot-traffic' };
  if (t) headers.Authorization = `Bearer ${t}`;
  const res = await fetch(`https://api.github.com/repos/${REPO}${path}`, { headers });
  if (!res.ok) throw new Error(`GitHub API ${path} -> HTTP ${res.status}: ${await res.text()}`);
  return res.json();
}

function dayKey(iso) {
  return iso.slice(0, 10);
}

function fillDays(series) {
  const byDay = new Map(series.map((d) => [dayKey(d.timestamp), d]));
  const days = series.map((d) => dayKey(d.timestamp)).sort();
  if (days.length === 0) return [];
  const start = new Date(`${days[0]}T00:00:00Z`);
  const end = new Date(`${days[days.length - 1]}T00:00:00Z`);
  const out = [];
  for (let t = start.getTime(); t <= end.getTime(); t += 86400000) {
    const k = new Date(t).toISOString().slice(0, 10);
    const d = byDay.get(k);
    out.push({ date: k, views: Number(d?.count ?? 0), uniques: Number(d?.uniques ?? 0) });
  }
  return out;
}

function renderSvg(views, clones) {
  const days = [...new Set([...views, ...clones].map((d) => d.date))].sort();
  const v = new Map(views.map((d) => [d.date, d]));
  const c = new Map(clones.map((d) => [d.date, d]));
  const W = 760, H = 260, left = 44, right = 16, top = 22, bottom = 42;
  const plotW = W - left - right, plotH = H - top - bottom;
  const maxV = Math.max(1, ...days.map((d) => v.get(d)?.views ?? 0));
  const maxC = Math.max(1, ...days.map((d) => c.get(d)?.clones ?? 0));
  const max = Math.max(maxV, maxC);
  const stepX = days.length > 1 ? plotW / (days.length - 1) : plotW;
  const x = (i) => left + i * stepX;
  const y = (n) => top + plotH - (n / max) * plotH;
  const path = (fn) => days.map((d, i) => `${i === 0 ? 'M' : 'L'}${x(i).toFixed(1)} ${y(fn(d)).toFixed(1)}`).join(' ');
  const bars = days.map((d, i) => {
    const n = c.get(d)?.clones ?? 0;
    if (n === 0) return '';
    const bw = Math.max(4, Math.min(16, stepX * 0.55));
    return `<rect x="${(x(i) - bw / 2).toFixed(1)}" y="${(top + plotH - (n / max) * plotH).toFixed(1)}" width="${bw.toFixed(1)}" height="${((n / max) * plotH).toFixed(1)}" rx="2" class="bar" opacity="0.6"><title>${d} clones: ${n}</title></rect>`;
  }).join('');
  const vLine = path((d) => v.get(d)?.views ?? 0);
  const cLine = path((d) => c.get(d)?.clones ?? 0);
  const ticks = 4;
  const grid = Array.from({ length: ticks + 1 }, (_, i) => {
    const n = Math.round((max / ticks) * i);
    const yy = y(n);
    return `<line x1="${left}" y1="${yy.toFixed(1)}" x2="${W - right}" y2="${yy.toFixed(1)}" class="grid" stroke-dasharray="3 3" opacity="0.9"/><text x="${left - 6}" y="${(yy + 4).toFixed(1)}" text-anchor="end" class="axis" font-size="10">${n}</text>`;
  }).join('');
  const labelEvery = Math.max(1, Math.ceil(days.length / 7));
  const xLabels = days.map((d, i) => (i % labelEvery === 0 || i === days.length - 1
    ? `<text x="${x(i).toFixed(1)}" y="${H - 14}" text-anchor="middle" class="axis" font-size="10">${d.slice(5)}</text>` : '')).join('');
  const lastV = days.length ? `<text x="${W - right}" y="${top - 6}" text-anchor="end" class="lbl-views" font-size="11">Views ${v.get(days[days.length - 1])?.views ?? 0}</text>` : '';
  const lastC = days.length ? `<text x="${left + 120}" y="${top - 6}" text-anchor="middle" class="lbl-clones" font-size="11">Clones ${c.get(days[days.length - 1])?.clones ?? 0}</text>` : '';
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" font-family="Segoe UI, system-ui, sans-serif">
  <style>
    .bg { fill: #ffffff; }
    .grid { stroke: #d0d7de; }
    .axis { fill: #57606a; }
    .bar { fill: #afb8c1; }
    .line-views { stroke: #0969da; }
    .line-clones { stroke: #6e7781; }
    .lbl-views { fill: #0969da; }
    .lbl-clones { fill: #6e7781; }
    @media (prefers-color-scheme: dark) {
      .bg { fill: #0d1117; }
      .grid { stroke: #30363d; }
      .axis { fill: #8b949e; }
      .bar { fill: #8b949e; }
      .line-views { stroke: #58a6ff; }
      .line-clones { stroke: #8b949e; }
      .lbl-views { fill: #58a6ff; }
      .lbl-clones { fill: #8b949e; }
    }
  </style>
  <rect class="bg" width="${W}" height="${H}" rx="12"/>
  ${grid}
  ${bars}
  <path d="${cLine}" fill="none" class="line-clones" stroke-width="2" stroke-dasharray="4 3"/>
  <path d="${vLine}" fill="none" class="line-views" stroke-width="2.5"/>
  ${xLabels}
  ${lastV}${lastC}
  <text x="${left}" y="${H - 2}" class="lbl-views" font-size="10">— Views (daily)</text>
  <text x="${left + 96}" y="${H - 2}" class="lbl-clones" font-size="10">- - Clones (daily)</text>
</svg>`;
}

function renderBlocks(viewsData, clonesData) {
  const totalViews = Number(viewsData.count ?? 0);
  const uniqueViews = Number(viewsData.uniques ?? 0);
  const totalClones = Number(clonesData.count ?? 0);
  const uniqueClones = Number(clonesData.uniques ?? 0);
  const updated = new Date().toISOString().slice(0, 10);
  const en = [
    START_MARK,
    '## Repo traffic',
    '',
    '| Metric | Last 14 days | Unique |',
    '|---|---:|---:|',
    `| Clones | ${totalClones} | ${uniqueClones} |`,
    `| Views | ${totalViews} | ${uniqueViews} |`,
    '',
    'Daily trend (GitHub only exposes the last 14 days):',
    '',
    '![Traffic trend](docs/stats/traffic.svg)',
    '',
    `_Updated ${updated} via \`scripts/update-traffic.mjs\`._`,
    END_MARK,
  ].join('\n');
  const zh = [
    START_MARK,
    '## 仓库访问统计',
    '',
    '| 指标 | 最近 14 天 | 独立数 |',
    '|---|---:|---:|',
    `| 克隆 | ${totalClones} | ${uniqueClones} |`,
    `| 查看 | ${totalViews} | ${uniqueViews} |`,
    '',
    '每日趋势（GitHub 仅提供最近 14 天）：',
    '',
    '![访问趋势](docs/stats/traffic.svg)',
    '',
    `_由 \`scripts/update-traffic.mjs\` 更新于 ${updated}。_`,
    END_MARK,
  ].join('\n');
  return { 'README.md': en, 'README-ZH.md': zh };
}

function applyBlock(file, block) {
  let text = readFileSync(file, 'utf8');
  const start = text.indexOf(START_MARK);
  const end = text.indexOf(END_MARK);
  if (start >= 0 && end > start) {
    text = `${text.slice(0, start)}${block}${text.slice(end + END_MARK.length)}`;
  } else {
    text = `${text.trimEnd()}\n\n${block}\n`;
  }
  writeFileSync(file, text);
}

async function main() {
  const [views, clones] = await Promise.all([api('/traffic/views'), api('/traffic/clones')]);
  mkdirSync(resolve(ROOT, 'docs/stats'), { recursive: true });
  writeFileSync(resolve(ROOT, 'docs/stats/traffic.json'), JSON.stringify({ repo: REPO, updatedAt: new Date().toISOString(), views, clones }, null, 2) + '\n');
  writeFileSync(resolve(ROOT, 'docs/stats/traffic.svg'), renderSvg(fillDays(views.views ?? []), fillDays(clones.clones ?? [])));
  for (const [name, block] of Object.entries(renderBlocks(views, clones))) {
    applyBlock(resolve(ROOT, name), block);
  }
  console.log(`updated traffic stats: views=${views.count} (${views.uniques} unique), clones=${clones.count} (${clones.uniques} unique)`);
}

main().catch((error) => {
  console.error(`[update-traffic] ${error instanceof Error ? error.message : String(error)}`);
  process.exit(1);
});
