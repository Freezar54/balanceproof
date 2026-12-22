import { test } from 'node:test';
import assert from 'node:assert/strict';
import { toItems } from '../web/ocr.js';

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
