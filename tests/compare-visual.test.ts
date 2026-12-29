import { describe, expect, it } from 'vitest';
import zlib from 'node:zlib';
import { compareDom, comparePixels, decodePng, parseArgs, pngDimensions } from '../scripts/compare-visual.mjs';

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n += 1) {
    let c = n;
    for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(buffer: Buffer): number {
  let crc = 0xffffffff;
  for (const byte of buffer) crc = CRC_TABLE[(crc ^ byte) & 0xff] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

function chunk(type: string, data: Buffer): Buffer {
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length, 0);
  const typeAndData = Buffer.concat([Buffer.from(type, 'latin1'), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(typeAndData), 0);
  return Buffer.concat([length, typeAndData, crc]);
}

function encodePng(width: number, height: number, channels: 3 | 4, pixels: number[], filterPerRow?: number[]): Buffer {
  const colorType = channels === 4 ? 6 : 2;
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;
  ihdr[9] = colorType;
  const stride = width * channels;
  const raw = Buffer.alloc(height * (stride + 1));
  for (let y = 0; y < height; y += 1) {
    const filter = filterPerRow?.[y] ?? 0;
    raw[y * (stride + 1)] = filter;
    for (let x = 0; x < stride; x += 1) {
      const value = pixels[y * stride + x] & 0xff;
      const left = x >= channels ? pixels[y * stride + x - channels] & 0xff : 0;
      raw[y * (stride + 1) + 1 + x] = filter === 1 ? (value - left) & 0xff : value;
    }
  }
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', zlib.deflateSync(raw)),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

describe('PNG helpers', () => {
  it('rejects non-PNG buffers in pngDimensions', () => {
    expect(pngDimensions(Buffer.from('not a png at all, definitely longer than 24 bytes'))).toBeNull();
    expect(pngDimensions(Buffer.alloc(4))).toBeNull();
  });

  it('reads dimensions from a generated PNG', () => {
    const png = encodePng(3, 2, 3, new Array(18).fill(10));
    expect(pngDimensions(png)).toEqual({ width: 3, height: 2 });
  });

  it('decodes RGB pixels with filter type 0 and 1', () => {
    const pixels = [255, 0, 0, 0, 255, 0, 0, 0, 255, 10, 20, 30, 40, 50, 60, 70, 80, 90];
    const png = encodePng(3, 2, 3, pixels, [0, 1]);
    const decoded = decodePng(png);
    expect(decoded.width).toBe(3);
    expect(decoded.height).toBe(2);
    expect(decoded.channels).toBe(3);
    expect([...decoded.pixels]).toEqual(pixels);
  });

  it('decodes RGBA pixels', () => {
    const pixels = [1, 2, 3, 4, 5, 6, 7, 8];
    const decoded = decodePng(encodePng(2, 1, 4, pixels));
    expect(decoded.channels).toBe(4);
    expect([...decoded.pixels]).toEqual(pixels);
  });
});

describe('comparePixels', () => {
  it('reports zero diff for identical images', () => {
    const base = [255, 0, 0, 0, 255, 0, 0, 0, 255, 1, 2, 3];
    const result = comparePixels(encodePng(2, 2, 3, base), encodePng(2, 2, 3, base));
    expect(result.sameDimensions).toBe(true);
    expect(result.differentPixels).toBe(0);
    expect(result.diffRatio).toBe(0);
    expect(result.meanAbsDiff).toBe(0);
  });

  it('counts differing pixels and mean channel delta', () => {
    const a = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
    const b = [255, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
    const result = comparePixels(encodePng(2, 2, 3, a), encodePng(2, 2, 3, b));
    expect(result.differentPixels).toBe(1);
    expect(result.diffRatio).toBeCloseTo(0.25);
    expect(result.meanAbsDiff).toBeCloseTo(255 / 12 / 255);
  });

  it('flags size mismatches without pixel statistics', () => {
    const result = comparePixels(encodePng(2, 2, 3, new Array(12).fill(0)), encodePng(1, 1, 3, new Array(3).fill(0)));
    expect(result.sameDimensions).toBe(false);
    expect(result.diffRatio).toBeUndefined();
  });
});

describe('compareDom', () => {
  it('computes text and class overlap while ignoring scripts and styles', () => {
    const original =
      '<html><head><style>.a{color:red}</style></head><body><div class="sidebar active"><span>Pull requests</span><script>window.secret = "ignore-me";</script></div></body></html>';
    const rebuilt = '<html><body><div class="sidebar"><span>Pull requests</span><p>Extra</p></div></body></html>';
    const result = compareDom(original, rebuilt);
    expect(result.textSimilarity).toBeGreaterThan(0);
    expect(result.missingText.map((t: { key: string }) => t.key)).not.toContain('ignore-me');
    expect(result.missingClasses.map((c: { key: string }) => c.key)).toContain('active');
    expect(result.extraText.map((t: { key: string }) => t.key)).toContain('Extra');
  });

  it('returns full similarity for identical documents', () => {
    const html = '<div class="a b">Hello world</div>';
    const result = compareDom(html, html);
    expect(result.textSimilarity).toBe(1);
    expect(result.classSimilarity).toBe(1);
    expect(result.missingClasses).toEqual([]);
  });
});

describe('parseArgs', () => {
  it('fills defaults for the root route', () => {
    const options = parseArgs([]);
    expect(options.route).toBe('/');
    expect(options.originalUrl).toBe('http://127.0.0.1:8766/__original-bootstrap.html');
    expect(options.newUrl).toBe('http://127.0.0.1:5173/');
  });

  it('derives the new URL from the route and honours overrides', () => {
    const options = parseArgs(['/pulls', '--wait=1000', '--new-url=http://localhost:6000/pulls']);
    expect(options.route).toBe('/pulls');
    expect(options.newUrl).toBe('http://localhost:6000/pulls');
    expect(options.waitMs).toBe(1000);
    const derived = parseArgs(['/issues']);
    expect(derived.newUrl).toBe('http://127.0.0.1:5173/issues');
  });
});
