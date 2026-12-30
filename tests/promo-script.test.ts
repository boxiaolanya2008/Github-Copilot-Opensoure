import { describe, expect, it, vi } from 'vitest';

// Vite 5's resolver does not know Node 24's node:sqlite; index.mjs -> demo-env.mjs imports it at module load.
vi.mock('node:sqlite', () => ({ DatabaseSync: class DatabaseSync {} }));

import {
  DEFAULT_STORYBOARD,
  buildStoryboardTimeline,
  escapeDrawtext as storyboardEscapeDrawtext,
  resampleFrames,
} from '../scripts/promo/storyboard.mjs';
import {
  buildFfmpegArgs,
  escapeDrawtext as composeEscapeDrawtext,
  parseJpegSize,
} from '../scripts/promo/compose.mjs';
import { parseArgs } from '../scripts/promo/index.mjs';

function jpegWithSof(width: number, height: number): Buffer {
  const sof = Buffer.alloc(19);
  sof[0] = 0xff;
  sof[1] = 0xc0;
  sof.writeUInt16BE(17, 2);
  sof[4] = 8;
  sof.writeUInt16BE(height, 5);
  sof.writeUInt16BE(width, 7);
  return Buffer.concat([Buffer.from([0xff, 0xd8]), sof, Buffer.from([0xff, 0xd9])]);
}

describe('buildStoryboardTimeline', () => {
  it('默认分镜共 8 段、总时长 38s、按 at 顺序无重叠', () => {
    const { steps, totalDuration } = buildStoryboardTimeline(DEFAULT_STORYBOARD);
    expect(steps).toHaveLength(8);
    expect(totalDuration).toBe(38);
    expect(steps.map((s) => s.id)).toEqual([
      'intro',
      'home',
      'new-session',
      'prompt',
      'stream',
      'sidebar',
      'settings',
      'outro',
    ]);
    expect(steps[0]).toMatchObject({ at: 0, duration: 2.5, end: 2.5, caption: '' });
    expect(steps[4]).toMatchObject({ id: 'stream', at: 15, duration: 10, end: 25 });
    expect(steps[4].caption).toContain('流式输出');
    for (let i = 1; i < steps.length; i += 1) {
      expect(steps[i].at).toBeGreaterThanOrEqual(steps[i - 1].end);
    }
  });

  it('字幕窗口与 voice 回退到 caption', () => {
    const { steps } = buildStoryboardTimeline([
      { id: 'a', at: 0, duration: 1.5, caption: '第一段' },
      { id: 'b', at: 1.5, duration: 2, caption: '第二段', voice: '旁白' },
    ]);
    expect(steps[0]).toMatchObject({ end: 1.5, caption: '第一段', voice: '第一段' });
    expect(steps[1]).toMatchObject({ end: 3.5, caption: '第二段', voice: '旁白' });
  });

  it('缺省 id 自动编号', () => {
    const { steps } = buildStoryboardTimeline([{ at: 0, duration: 1 }]);
    expect(steps[0].id).toBe('step-1');
  });

  it('空数组/非数组抛 TypeError', () => {
    expect(() => buildStoryboardTimeline([])).toThrow(TypeError);
    expect(() => buildStoryboardTimeline(null as never)).toThrow(TypeError);
  });

  it('重复 id、乱序、重叠、非法 at/duration 均抛错', () => {
    expect(() =>
      buildStoryboardTimeline([
        { id: 'x', at: 0, duration: 1 },
        { id: 'x', at: 1, duration: 1 },
      ]),
    ).toThrow(/duplicate/);
    expect(() =>
      buildStoryboardTimeline([
        { id: 'a', at: 2, duration: 1 },
        { id: 'b', at: 1, duration: 1 },
      ]),
    ).toThrow(/ascending/);
    expect(() =>
      buildStoryboardTimeline([
        { id: 'a', at: 0, duration: 3 },
        { id: 'b', at: 2, duration: 1 },
      ]),
    ).toThrow(/overlaps/);
    expect(() => buildStoryboardTimeline([{ id: 'a', at: -1, duration: 1 }])).toThrow(RangeError);
    expect(() => buildStoryboardTimeline([{ id: 'a', at: 0, duration: 0 }])).toThrow(RangeError);
    expect(() => buildStoryboardTimeline([{ id: 'a', at: Number.NaN, duration: 1 }])).toThrow(RangeError);
  });
});

describe('resampleFrames', () => {
  const frames = [
    { t: 0.0, file: 'a.jpg' },
    { t: 0.2, file: 'b.jpg' },
    { t: 0.9, file: 'c.jpg' },
  ];

  it('按固定 fps 输出 ceil(duration*fps) 帧并取最近的一帧', () => {
    const out = resampleFrames(frames, { fps: 5, durationSec: 1 });
    expect(out).toHaveLength(5);
    expect(out).toEqual(['a.jpg', 'b.jpg', 'b.jpg', 'b.jpg', 'c.jpg']);
  });

  it('空档重复上一帧，超出末尾也保持最后一帧', () => {
    const out = resampleFrames([{ t: 0, file: 'only.jpg' }], { fps: 4, durationSec: 1 });
    expect(out).toEqual(['only.jpg', 'only.jpg', 'only.jpg', 'only.jpg']);
    const sparse = resampleFrames(
      [
        { t: 0, file: 'first.jpg' },
        { t: 1.2, file: 'late.jpg' },
      ],
      { fps: 2, durationSec: 1 },
    );
    expect(sparse).toEqual(['first.jpg', 'first.jpg']);
  });

  it('首帧晚于 0 时用首帧填充开头', () => {
    const out = resampleFrames([{ t: 0.6, file: 'late.jpg' }], { fps: 5, durationSec: 1 });
    expect(out).toEqual(['late.jpg', 'late.jpg', 'late.jpg', 'late.jpg', 'late.jpg']);
  });

  it('未排序输入按时间排序、丢弃非法项', () => {
    const out = resampleFrames(
      [
        { t: 0.9, file: 'c.jpg' },
        { t: 0.2, file: 'b.jpg' },
        { t: 0, file: 'a.jpg' },
        { t: 'bad', file: 'x.jpg' },
        null,
      ] as never,
      { fps: 5, durationSec: 1 },
    );
    expect(out).toEqual(['a.jpg', 'b.jpg', 'b.jpg', 'b.jpg', 'c.jpg']);
  });

  it('空输入返回空数组', () => {
    expect(resampleFrames([], { fps: 15, durationSec: 38 })).toEqual([]);
    expect(resampleFrames(undefined as never, { fps: 15, durationSec: 1 })).toEqual([]);
  });

  it('非法 fps / durationSec 抛 RangeError', () => {
    expect(() => resampleFrames(frames, { fps: 0, durationSec: 1 })).toThrow(RangeError);
    expect(() => resampleFrames(frames, { fps: 5, durationSec: -1 })).toThrow(RangeError);
    expect(() => resampleFrames(frames, { fps: Number.NaN, durationSec: 1 })).toThrow(RangeError);
  });
});

describe('escapeDrawtext (storyboard)', () => {
  it('转义冒号、引号、反斜杠、逗号、分号、百分号并压平换行', () => {
    expect(storyboardEscapeDrawtext("a:b'c\\d,e;f%g")).toBe("a\\:b\\'c\\\\d\\,e\\;f\\%g");
    expect(storyboardEscapeDrawtext('第一行\n第二行\r\n第三行')).toBe('第一行 第二行 第三行');
    expect(storyboardEscapeDrawtext(null as never)).toBe('');
    expect(storyboardEscapeDrawtext('原样')).toBe('原样');
  });
});

describe('escapeDrawtext (compose)', () => {
  it('额外转义方括号', () => {
    expect(composeEscapeDrawtext('[x]:y')).toBe('\\[x\\]\\:y');
    expect(composeEscapeDrawtext("C:\\fonts\\a.ttf 'q' 50%")).toBe("C\\:\\\\fonts\\\\a.ttf \\'q\\' 50\\%");
    expect(composeEscapeDrawtext(undefined as never)).toBe('');
  });
});

describe('parseJpegSize', () => {
  it('解析 SOF0 宽高', () => {
    expect(parseJpegSize(jpegWithSof(1280, 800))).toEqual({ width: 1280, height: 800 });
  });

  it('跳过 APP0 等段后找到 SOF2', () => {
    const app0 = Buffer.from([0xff, 0xe0, 0x00, 0x10, ...new Array(14).fill(0x41)]);
    const sof2 = jpegWithSof(640, 480);
    const buf = Buffer.concat([Buffer.from([0xff, 0xd8]), app0, sof2.subarray(2)]);
    expect(parseJpegSize(buf)).toEqual({ width: 640, height: 480 });
  });

  it('非 JPEG 抛错，无 SOF 抛错', () => {
    expect(() => parseJpegSize(Buffer.from('not a jpeg'))).toThrow(/SOI/);
    expect(() => parseJpegSize(Buffer.from([0xff, 0xd8, 0xff, 0xd9]))).toThrow(/SOF/);
    expect(() => parseJpegSize(Buffer.alloc(2))).toThrow(/SOI/);
  });
});

describe('buildFfmpegArgs', () => {
  const base = {
    framesPattern: 'C:/tmp/frames/frame-%05d.jpg',
    fps: 15,
    durationSec: 38,
    width: 1280,
    height: 800,
    fontFile: 'C:/Windows/Fonts/msyh.ttc',
    captions: [
      { start: 2.5, end: 6.5, text: '工作区 · 会话 · 仓库，一屏掌握' },
      { start: 7, end: 6, text: 'ignored-window' },
      { start: 10, end: 12, text: '' },
    ],
    intro: { title: 'GitHub Copilot Desktop · 重建版', subtitle: '本地优先的 AI 编程工作台', durationSec: 2.5 },
    outro: { headline: 'npm start 即刻体验', repo: 'boxiaolanya2008/github-app-opensoure', license: 'MIT', durationSec: 4 },
    outPath: 'C:/out/promo.mp4',
  };

  it('包含输入、帧率、编码参数与输出路径', () => {
    const args = buildFfmpegArgs(base);
    expect(args.slice(0, 8)).toEqual([
      '-y',
      '-hide_banner',
      '-loglevel',
      'error',
      '-framerate',
      '15',
      '-start_number',
      '1',
    ]);
    expect(args[args.indexOf('-i') + 1]).toBe(base.framesPattern);
    expect(args).toContain('-t');
    expect(args[args.indexOf('-t') + 1]).toBe('38');
    expect(args).toContain('-an');
    for (const flag of ['-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '18', '-preset', 'medium', '-movflags', '+faststart']) {
      expect(args).toContain(flag);
    }
    expect(args[args.length - 1]).toBe('C:/out/promo.mp4');
  });

  it('通过 -vf 叠加片头、字幕与片尾 drawtext', () => {
    const args = buildFfmpegArgs(base);
    const vf = args[args.indexOf('-vf') + 1];
    expect(vf).toContain('fontfile=\'C\\:/Windows/Fonts/msyh.ttc\'');
    expect(vf).toContain('enable=\'between(t,2.5,6.5)\'');
    expect(vf).toContain("text='工作区 · 会话 · 仓库，一屏掌握'");
    expect(vf).toContain("enable='between(t,0,2.5)'");
    expect(vf).toContain("text='GitHub Copilot Desktop · 重建版'");
    expect(vf).toContain("enable='between(t,34,38)'");
    expect(vf).toContain("text='npm start 即刻体验'");
    expect(vf).toContain('fontsize=30');
    expect(vf).toContain('x=(w-text_w)/2');
    expect(vf).not.toContain('ignored-window');
    expect(vf.split('drawtext=').length - 1).toBe(6);
  });

  it('textfile 模式使用转义路径且不带 text=', () => {
    const args = buildFfmpegArgs({
      ...base,
      captions: [{ start: 1, end: 2, file: 'C:/tmp/cap 1.txt' }],
      intro: null,
      outro: null,
    });
    const vf = args[args.indexOf('-vf') + 1];
    expect(vf).toContain("textfile='C\\:/tmp/cap 1.txt'");
    expect(vf).not.toContain('intro');
    expect(vf.split('drawbox=').length - 1).toBe(1);
    expect(vf.split('drawtext=').length - 1).toBe(1);
  });

  it('无任何叠加时不输出 -vf，奇数尺寸追加 scale 偶数化', () => {
    const none = buildFfmpegArgs({ framesPattern: 'f-%05d.jpg', fps: 10, durationSec: 2, outPath: 'o.mp4' });
    expect(none).not.toContain('-vf');
    const odd = buildFfmpegArgs({
      framesPattern: 'f-%05d.jpg',
      fps: 10,
      durationSec: 2,
      width: 641,
      height: 481,
      captions: [{ start: 0, end: 1, text: 'x' }],
      outPath: 'o.mp4',
    });
    expect(odd[odd.indexOf('-vf') + 1].startsWith('scale=640:480')).toBe(true);
  });

  it('有音轨时映射视频与音频并转 AAC', () => {
    const args = buildFfmpegArgs({ ...base, audioArgs: ['-i', 'C:/tmp/voice.wav'] });
    const idx = args.indexOf('C:/tmp/voice.wav');
    expect(args[idx - 1]).toBe('-i');
    for (const flag of ['-map', '0:v', '1:a', '-c:a', 'aac', '-b:a', '128k', '-shortest']) {
      expect(args).toContain(flag);
    }
    expect(args).not.toContain('-an');
  });
});

describe('parseArgs (index.mjs)', () => {
  it('默认值', () => {
    const opts = parseArgs([]);
    expect(opts).toMatchObject({
      fps: 15,
      port: 7801,
      keepTemp: false,
      noAudio: false,
      noDownload: false,
      headed: true,
      help: false,
    });
    expect(opts.out.replace(/\\/g, '/')).toMatch(/\/promo-output$/);
  });

  it('覆盖各参数（空格与等号两种写法）', () => {
    const opts = parseArgs([
      '--out',
      'C:/tmp/promo-out',
      '--fps=24',
      '--port',
      '8001',
      '--keep-temp',
      '--no-audio',
      '--no-download',
    ]);
    expect(opts.out.replace(/\\/g, '/')).toBe('C:/tmp/promo-out');
    expect(opts.fps).toBe(24);
    expect(opts.port).toBe(8001);
    expect(opts.keepTemp).toBe(true);
    expect(opts.noAudio).toBe(true);
    expect(opts.noDownload).toBe(true);
    expect(parseArgs(['--fps', '20']).fps).toBe(20);
    expect(parseArgs(['--out=C:/x/y']).out.replace(/\\/g, '/')).toBe('C:/x/y');
    expect(parseArgs(['-h']).help).toBe(true);
  });

  it('非法值抛错', () => {
    expect(() => parseArgs(['--fps', '4'])).toThrow(/fps/);
    expect(() => parseArgs(['--fps=31'])).toThrow(/fps/);
    expect(() => parseArgs(['--fps', 'abc'])).toThrow(/fps/);
    expect(() => parseArgs(['--fps', '12.5'])).toThrow(/fps/);
    expect(() => parseArgs(['--port', '0'])).toThrow(/port/);
    expect(() => parseArgs(['--port=70000'])).toThrow(/port/);
    expect(() => parseArgs(['--out'])).toThrow(/requires a value/);
    expect(() => parseArgs(['--out', '--fps'])).toThrow(/requires a value/);
    expect(() => parseArgs(['--unknown'])).toThrow(/Unknown argument/);
  });

  it('--help 跳过数值校验', () => {
    expect(parseArgs(['--help', '--fps', '1']).help).toBe(true);
  });
});
