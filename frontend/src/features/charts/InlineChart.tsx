import { useRef, useState, type ReactNode } from 'react';
import { BarChart } from './BarChart';
import { LineChart } from './LineChart';
import { parseChartCode, seriesColor, type NormalizedChart } from './chartSpec';
import { writeClipboard } from '@/features/markdown/CodeBlock';

export type InlineChartVariant = 'inline' | 'panel' | 'bare';

export interface InlineChartProps {
  code: string;
  variant?: InlineChartVariant;
  className?: string;
  onOpenInSidePanel?: () => void;
}

function CopyIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <rect x="5.5" y="5.5" width="8" height="8" rx="1.5" stroke="currentColor" strokeWidth="1.2" />
      <path d="M3.5 10.5V4a1.5 1.5 0 0 1 1.5-1.5h5.5" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" />
    </svg>
  );
}

function CheckIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <path d="M3 8.5 6.5 12 13 4.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function DownloadIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <path d="M8 2.5v8M4.5 7.5 8 11l3.5-3.5M3 13h10" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function PanelIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <rect x="2" y="3" width="12" height="10" rx="1.5" stroke="currentColor" strokeWidth="1.2" />
      <path d="M9.5 3v10" stroke="currentColor" strokeWidth="1.2" />
    </svg>
  );
}

const SVG_STYLE_PROPS = [
  'fill', 'stroke', 'stroke-width', 'stroke-dasharray', 'stroke-linecap', 'stroke-linejoin',
  'font-family', 'font-size', 'opacity', 'fill-opacity', 'stop-color', 'stop-opacity', 'text-anchor',
];

async function rasterizeSvg(svg: SVGSVGElement, scale = 2): Promise<Blob | null> {
  const rect = svg.getBoundingClientRect();
  const width = Math.max(1, Math.round(rect.width || Number(svg.getAttribute('width')) || 640));
  const height = Math.max(1, Math.round(rect.height || Number(svg.getAttribute('height')) || 360));
  const clone = svg.cloneNode(true) as SVGSVGElement;
  const sourceNodes = [svg, ...Array.from(svg.querySelectorAll('*'))];
  const cloneNodes = [clone, ...Array.from(clone.querySelectorAll('*'))];
  sourceNodes.forEach((source, index) => {
    const target = cloneNodes[index];
    if (!(target instanceof SVGElement)) return;
    const computed = window.getComputedStyle(source);
    for (const prop of SVG_STYLE_PROPS) {
      const value = computed.getPropertyValue(prop);
      if (value) target.style.setProperty(prop, value);
    }
  });
  clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
  clone.setAttribute('width', String(width));
  clone.setAttribute('height', String(height));
  clone.removeAttribute('style');
  const markup = new XMLSerializer().serializeToString(clone);
  const svgBlob = new Blob([markup], { type: 'image/svg+xml;charset=utf-8' });
  const url = URL.createObjectURL(svgBlob);
  try {
    const image = await new Promise<HTMLImageElement>((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error('Failed to rasterize chart'));
      img.src = url;
    });
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(width * scale);
    canvas.height = Math.round(height * scale);
    const context = canvas.getContext('2d');
    if (!context) return null;
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    return await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'));
  } finally {
    URL.revokeObjectURL(url);
  }
}

function chartFileName(title?: string): string {
  const slug = (title ?? '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
  return `${slug || 'chart'}.png`;
}

function PieChart({ chart }: { chart: NormalizedChart }) {
  const values = chart.series[0]?.values ?? [];
  const total = values.reduce((sum, value) => sum + Math.max(0, value), 0) || 1;
  const radius = 80;
  const inner = 46;
  let angle = -Math.PI / 2;
  const slices = values.map((raw, index) => {
    const value = Math.max(0, raw);
    const sweep = (value / total) * Math.PI * 2;
    const start = angle;
    const end = angle + sweep;
    angle = end;
    const x1 = 110 + Math.cos(start) * radius;
    const y1 = 100 + Math.sin(start) * radius;
    const x2 = 110 + Math.cos(end) * radius;
    const y2 = 100 + Math.sin(end) * radius;
    const ix1 = 110 + Math.cos(end) * inner;
    const iy1 = 100 + Math.sin(end) * inner;
    const ix2 = 110 + Math.cos(start) * inner;
    const iy2 = 100 + Math.sin(start) * inner;
    const large = sweep > Math.PI ? 1 : 0;
    const d = `M${x1} ${y1} A${radius} ${radius} 0 ${large} 1 ${x2} ${y2} L${ix1} ${iy1} A${inner} ${inner} 0 ${large} 0 ${ix2} ${iy2} Z`;
    return { d, color: seriesColor(index), label: chart.labels[index] ?? String(index + 1) };
  });
  return (
    <svg viewBox="0 0 420 200" style={{ width: '100%', height: 'auto' }} role="img" aria-label={chart.title ?? 'Pie chart'}>
      {slices.map((slice, index) => (
        <path key={index} d={slice.d} fill={slice.color} stroke="var(--background-color-default)" strokeWidth={1} />
      ))}
      {slices.map((slice, index) => (
        <g key={`legend-${index}`}>
          <rect x={240} y={24 + index * 20} width={10} height={10} rx={2} fill={slice.color} />
          <text x={256} y={29 + index * 20} dominantBaseline="central" fontSize={12} fill="var(--text-color-default)">
            {slice.label}
          </text>
        </g>
      ))}
    </svg>
  );
}

function renderChart(chart: NormalizedChart): ReactNode {
  if (chart.kind === 'bar') return <BarChart labels={chart.labels} series={chart.series} title={chart.title} showLegend={chart.series.length > 1} />;
  if (chart.kind === 'pie') return <PieChart chart={chart} />;
  return (
    <LineChart
      labels={chart.labels}
      series={chart.series}
      title={chart.title}
      area={chart.kind === 'area'}
      showLegend={chart.series.length > 1}
    />
  );
}

export function InlineChart({ code, variant = 'inline', className, onOpenInSidePanel }: InlineChartProps) {
  const chart = parseChartCode(code);
  const containerRef = useRef<HTMLDivElement>(null);
  const [copied, setCopied] = useState(false);

  const getSvg = () => containerRef.current?.querySelector('svg') ?? null;

  const handleCopy = async () => {
    const svg = getSvg();
    if (svg && typeof ClipboardItem !== 'undefined' && navigator.clipboard?.write) {
      try {
        const blob = await rasterizeSvg(svg);
        if (blob) {
          await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
          setCopied(true);
          window.setTimeout(() => setCopied(false), 1500);
          return;
        }
      } catch {}
    }
    const ok = await writeClipboard(code);
    if (ok) {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    }
  };

  const handleDownload = async () => {
    const svg = getSvg();
    if (!svg) return;
    try {
      const blob = await rasterizeSvg(svg);
      if (!blob) return;
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = chartFileName(chart?.title);
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      URL.revokeObjectURL(url);
    } catch {}
  };

  const errorBlock = (
    <div
      className={variant === 'panel' ? 'flex flex-col gap-2 p-3' : 'flex flex-col gap-2 pt-2'}
      data-testid="inline-chart-error"
    >
      <div
        role="alert"
        className="flex min-w-0 items-center gap-2 rounded-medium border border-danger-muted bg-danger-muted px-3 py-2 text-body-ui text-danger"
      >
        <span className="min-w-0 flex-1">Couldn&apos;t draw this chart. Ask Copilot to draw it again.</span>
      </div>
      <details className="rounded-medium border border-muted">
        <summary className="cursor-pointer px-3 py-2 text-caption text-muted hover:text-default">Show source code</summary>
        <pre className="overflow-auto border-t border-muted bg-muted p-3 text-caption" data-selectable="true">
          <code>{code}</code>
        </pre>
      </details>
    </div>
  );

  if (variant === 'bare') {
    return (
      <div ref={containerRef} className={className ?? 'size-full'}>
        {chart ? renderChart(chart) : null}
      </div>
    );
  }

  const actionButtonClass =
    'inline-flex size-6 items-center justify-center rounded-small text-muted hover:bg-button-invisible-hover hover:text-default focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-focus-default';

  const actions = (
    <div className="flex items-center gap-1">
      {chart ? (
        <>
          <button type="button" aria-label="Copy chart" title={copied ? 'Copied' : 'Copy chart as PNG'} onClick={() => void handleCopy()} className={actionButtonClass}>
            {copied ? <CheckIcon /> : <CopyIcon />}
          </button>
          <button type="button" aria-label="Download chart PNG" title="Download chart as PNG" onClick={() => void handleDownload()} className={actionButtonClass}>
            <DownloadIcon />
          </button>
        </>
      ) : null}
      {onOpenInSidePanel ? (
        <button type="button" aria-label="Open chart in side panel" title="Open in side panel" onClick={onOpenInSidePanel} className={actionButtonClass}>
          <PanelIcon />
        </button>
      ) : null}
    </div>
  );

  if (variant === 'panel') {
    return (
      <div className={`flex h-full min-h-0 flex-col ${className ?? ''}`} data-testid="inline-chart">
        <div className="flex shrink-0 items-center justify-end border-b border-muted px-2 py-1.5">{actions}</div>
        <div className="min-h-0 flex-1 overflow-auto pt-3">
          {chart ? <div ref={containerRef}>{renderChart(chart)}</div> : errorBlock}
        </div>
      </div>
    );
  }

  return (
    <div className={`group mt-2 ${className ?? ''}`} data-testid="inline-chart">
      <div className="flex justify-start pointer-events-none opacity-0 transition-opacity duration-150 group-hover:pointer-events-auto group-hover:opacity-100 group-focus-within:pointer-events-auto group-focus-within:opacity-100 [@media(hover:none)]:pointer-events-auto [@media(hover:none)]:opacity-100">
        {actions}
      </div>
      {chart ? (
        <div ref={containerRef} className="overflow-x-auto">
          <div className="relative">{renderChart(chart)}</div>
        </div>
      ) : (
        errorBlock
      )}
    </div>
  );
}

export default InlineChart;
