import { test } from 'node:test';
import assert from 'node:assert/strict';
import { toItems, flatten } from '../web/ocr.js';

test('Scan: words of a line share its height, close words join, far words are other columns', () => {
  const k = 300 / 72, word = (text, x0, x1) => ({ text, bbox: { x0: x0 * k, x1: x1 * k } });
  const line = { baseline: { y0: 100 * k }, bbox: { y0: 92 * k, y1: 102 * k }, words: [word('01/05/2026', 30, 70), word('CARD', 100, 120), word('4821', 123, 140), word('1,234.56', 400, 440)] };
  assert.deepEqual(toItems([{ paragraphs: [{ lines: [line] }] }], 842).map(i => [i.str, Math.round(i.x), Math.round(i.y), Math.round(i.w)]),
    [['01/05/2026', 30, 742, 40], ['CARD 4821', 100, 742, 40], ['1,234.56', 400, 742, 40]]);
  assert.deepEqual(toItems(null, 842), []);
});
test('Scan: a missed slash is put back only under other dates', () => {
  const k = 300 / 72, at = (text, x, y) => ({ baseline: { y0: y * k }, bbox: { y0: (y - 8) * k, y1: y * k }, words: [{ text, bbox: { x0: x * k, x1: (x + 30) * k } }] });
  const read = lines => toItems([{ paragraphs: [{ lines }] }], 842).map(i => i.str);
  assert.deepEqual(read([at('12/22', 30, 100), at('1231', 31, 115), at('9999', 30, 130), at('1231', 200, 115)]), ['12/22', '12/31', '9999', '1231']);
  assert.deepEqual(read([at('02.04.2026', 30, 100), at('0304.2026', 30, 115), at('05042026', 30, 130)]), ['02.04.2026', '03.04.2026', '05.04.2026']);
  assert.deepEqual(read([at('1231', 30, 100)]), ['1231']);
});
test('Photo: a shadow is removed, the letters stay dark', () => {
  const W = 256, H = 256, px = new Uint8ClampedArray(W * H * 4), light = x => 230 - x * 0.6;
  for (let y = 0, i = 0; y < H; y++) for (let x = 0; x < W; x++, i += 4) { const ink = y % 16 < 2 && x % 8 < 4; px.fill(ink ? light(x) * 0.3 : light(x), i, i + 3); px[i + 3] = 255; }
  let small;
  const context = (w, h, data) => ({
    getImageData: () => ({ data }), createImageData: (a, b) => ({ data: new Uint8ClampedArray(a * b * 4) }), putImageData: image => { data.set(image.data); },
    drawImage: () => { for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) for (let c = 0; c < 4; c++) data[(y * w + x) * 4 + c] = small.data[((y >> 5) * small.width + (x >> 5)) * 4 + c]; },
  });
  const page = { width: W, height: H, getContext: () => context(W, H, px) };
  small = { getContext() { this.data = new Uint8ClampedArray(this.width * this.height * 4); return context(this.width, this.height, this.data); } };

  const copy = page.getContext; page.getContext = () => { const c = copy(); let first = true; return { ...c, getImageData: () => ({ data: first ? (first = false, px.slice()) : px }) }; };
  flatten(page, small);
  const at = (x, y) => px[(y * W + x) * 4];
  // the paper at 254 starts at 78; this fake canvas stretches in blocks, a browser does it smoothly
  for (const x of [6, 126, 254]) assert.ok(at(x, 8) > 200, `paper at ${x}: ${at(x, 8)}`);
  for (const x of [1, 121, 249]) assert.ok(at(x, 0) < 100, `ink at ${x}: ${at(x, 0)}`);
});
