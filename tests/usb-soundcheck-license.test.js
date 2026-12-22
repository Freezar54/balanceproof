import { test } from 'node:test';
import assert from 'node:assert/strict';
import { activate, isPaid, freeLeft, spend, FREE_FIXES } from '../web/usb-soundcheck/license.js';

const store = () => { const m = new Map(); return { getItem: k => m.get(k) ?? null, setItem: (k, v) => m.set(k, v), removeItem: k => m.delete(k) }; };
const cfg = { api: 'x', organizationId: 'o', benefitId: 'b' };
const answer = status => async () => ({ ok: status === 200, status });

test('free fixes run out and never go negative', () => {
  const s = store(); for (let i = 0; i < FREE_FIXES + 2; i++) spend(s);
  assert.equal(freeLeft(s), 0);
});
test('a valid key unlocks, a wrong one does not', async () => {
  const s = store();
  await assert.rejects(activate(s, 'bad', cfg, answer(404)), /not valid/);
  assert.equal(await isPaid(s, cfg, answer(200)), false);
  await activate(s, ' good ', cfg, answer(200));
  assert.equal(await isPaid(s, cfg, answer(404)), true, 'no recheck within a week');
});
test('weekly recheck: revoked key is dropped, server trouble keeps it', async () => {
  const s = store(), old = JSON.stringify({ key: 'k', checked: 0 });
  s.setItem('us-license', old); assert.equal(await isPaid(s, cfg, answer(500)), true);
  s.setItem('us-license', old); assert.equal(await isPaid(s, cfg, answer(404)), false);
  assert.equal(s.getItem('us-license'), null);
});
