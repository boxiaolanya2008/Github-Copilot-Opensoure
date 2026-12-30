import { existsSync, readFileSync, statSync } from 'node:fs';
import { inflateSync } from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const desktopDir = fileURLToPath(new URL('../desktop/', import.meta.url));
const publicDir = fileURLToPath(new URL('../frontend/public/', import.meta.url));
const indexHtmlPath = fileURLToPath(new URL('../frontend/index.html', import.meta.url));
const mainCjsPath = fileURLToPath(new URL('../desktop/main.cjs', import.meta.url));

const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

function readPngSize(path: string): { width: number; height: number } {
  const data = readFileSync(path);
  expect(data.subarray(0, 8).equals(PNG_SIGNATURE)).toBe(true);
  return { width: data.readUInt32BE(16), height: data.readUInt32BE(20) };
}

describe('R17-03 application icon assets', () => {
  it('ships a square 512px desktop PNG with a valid signature', () => {
    const path = `${desktopDir}icon.png`;
    expect(existsSync(path)).toBe(true);
    expect(statSync(path).size).toBeGreaterThan(1000);
    expect(readPngSize(path)).toEqual({ width: 512, height: 512 });
  });

  it('ships a multi-size ICO for Windows', () => {
    const path = `${desktopDir}icon.ico`;
    expect(existsSync(path)).toBe(true);
    const data = readFileSync(path);
    expect(data.length).toBeGreaterThan(1000);
    expect(data.readUInt16LE(0)).toBe(0);
    expect(data.readUInt16LE(2)).toBe(1);
    const count = data.readUInt16LE(4);
    expect(count).toBeGreaterThanOrEqual(4);
    const sizes: number[] = [];
    for (let i = 0; i < count; i += 1) {
      const entry = 6 + i * 16;
      const size = data[entry] === 0 ? 256 : data[entry];
      const length = data.readUInt32LE(entry + 8);
      const offset = data.readUInt32LE(entry + 12);
      expect(data.subarray(offset, offset + 8).equals(PNG_SIGNATURE)).toBe(true);
      expect(data.readUInt32BE(offset + 16)).toBe(size);
      expect(offset + length).toBeLessThanOrEqual(data.length);
      sizes.push(size);
    }
    expect(sizes).toEqual(expect.arrayContaining([256, 128, 64, 32]));
  });

  it('ships an SVG vector source reusing the official Octocat mark path verbatim', () => {
    const svg = readFileSync(`${desktopDir}icon.svg`, 'utf8');
    expect(svg).toContain('<svg');
    expect(svg).toContain('viewBox="0 0 512 512"');
    const brand = readFileSync(
      fileURLToPath(new URL('../frontend/src/features/auth/authBrandIcons.tsx', import.meta.url)),
      'utf8',
    );
    const match = brand.match(/OCTOCAT_MARK_PATH =\s*'([^']+)'/);
    expect(match).not.toBeNull();
    expect(svg).toContain(`d="${match![1]}"`);
  });

  it('paints the Octocat mark as a dark cut-out on a white disc over a dark rounded tile', () => {
    const data = readFileSync(`${desktopDir}icon.png`);
    const idat: Buffer[] = [];
    let offset = 8;
    while (offset < data.length) {
      const length = data.readUInt32BE(offset);
      const type = data.toString('ascii', offset + 4, offset + 8);
      if (type === 'IDAT') idat.push(data.subarray(offset + 8, offset + 8 + length));
      offset += 12 + length;
    }
    const raw = inflateSync(Buffer.concat(idat));
    const pixel = (x: number, y: number) => {
      const i = y * (512 * 4 + 1) + 1 + x * 4;
      return [raw[i], raw[i + 1], raw[i + 2], raw[i + 3]];
    };
    const corner = pixel(2, 2);
    expect(corner[3]).toBe(0);
    const tile = pixel(60, 60);
    expect(tile[3]).toBe(255);
    expect(tile[0]).toBeLessThan(80);
    expect(tile[1]).toBeLessThan(80);
    expect(tile[2]).toBeLessThan(80);
    const disc = pixel(120, 256);
    expect(disc).toEqual([255, 255, 255, 255]);
    const head = pixel(256, 220);
    expect(head[0]).toBeLessThan(80);
    expect(head[1]).toBeLessThan(80);
    expect(head[2]).toBeLessThan(80);
  });

  it('exposes the app icon and favicon in frontend/public', () => {
    expect(readPngSize(`${publicDir}app-icon.png`)).toEqual({ width: 512, height: 512 });
    expect(readPngSize(`${publicDir}favicon.png`)).toEqual({ width: 256, height: 256 });
  });
});

describe('R17-03 icon wiring', () => {
  it('passes the platform icon to the Electron BrowserWindow', () => {
    const source = readFileSync(mainCjsPath, 'utf8');
    expect(source).toContain("process.platform === 'win32' ? join(__dirname, 'icon.ico') : join(__dirname, 'icon.png')");
    expect(source).toMatch(/existsSync\(APP_ICON_PATH\) \? \{ icon: APP_ICON_PATH \}/);
  });

  it('references the new icon in index.html', () => {
    const html = readFileSync(indexHtmlPath, 'utf8');
    expect(html).toContain('<link rel="icon" type="image/png" href="/app-icon.png">');
    expect(html).toContain('/favicon.png');
  });
});
