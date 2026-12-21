import { test } from 'node:test';
import assert from 'node:assert/strict';
import { FREE_PER_DAY, freeLeft, useFree, activate, isPro } from '../web/license.js';

const memStore = () => { const m = new Map(); return { getItem: k => m.get(k) ?? null, setItem: (k, v) => m.set(k, v), removeItem: k => m.delete(k) }; };
const fakeFetch = reply => async (url, opts) => { const status = reply(url, JSON.parse(opts.body)); return { ok: status === 200, status }; };

test('free quota: N per day, resets the next day', () => {
  const s = memStore();
  for (let i = 0; i < FREE_PER_DAY; i++) assert.equal(useFree(s, '2026-12-21'), true);
  assert.equal(useFree(s, '2026-12-21'), false);
  assert.equal(freeLeft(s, '2026-12-21'), 0);
  assert.equal(freeLeft(s, '2026-12-22'), FREE_PER_DAY);
  assert.equal(useFree(s, '2026-12-22'), true);
});

test('license: valid Polar key accepted, refused otherwise, dropped when revoked', async () => {
  const cfg = { api: 'https://sandbox-api.polar.sh', organizationId: 'org-1', benefitId: 'ben-1' };
  let revoked = false;
  const polar = fakeFetch((url, body) => {
    assert.equal(url, 'https://sandbox-api.polar.sh/v1/customer-portal/license-keys/validate');
    assert.deepEqual(body, { key: body.key, organization_id: 'org-1', benefit_id: 'ben-1' });
    return body.key === 'KEY-1' && !revoked ? 200 : 404;
  });
  const s = memStore();
  await activate(s, ' KEY-1 ', cfg, polar);
  assert.equal(await isPro(s, cfg, polar), true); // fresh: no network recheck

  await assert.rejects(activate(memStore(), 'KEY-OTHER', cfg, polar), /not valid/);
  await assert.rejects(activate(memStore(), 'KEY-1', { ...cfg, benefitId: null }, polar), /not on sale/);
  await assert.rejects(activate(memStore(), 'KEY-1', cfg, fakeFetch(() => 500)), /answered 500/);

  // a week later: server trouble keeps Pro, then the subscription ends and Pro is dropped
  const old = () => s.setItem('bp-license', JSON.stringify({ ...JSON.parse(s.getItem('bp-license')), checked: 0 }));
  old();
  assert.equal(await isPro(s, cfg, fakeFetch(() => 503)), true);
  revoked = true;
  assert.equal(await isPro(s, cfg, polar), false);
  assert.equal(s.getItem('bp-license'), null);
});
