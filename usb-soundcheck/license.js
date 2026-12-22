// Free fixes and paid license. Only the license key ever leaves the computer.
// shortcut: the free count lives in localStorage and can be reset by a determined user; fine while revenue is small.
export const FREE_FIXES = 5;
export const freeLeft = store => Math.max(0, FREE_FIXES - (Number(store.getItem('us-used')) || 0));
export const spend = store => store.setItem('us-used', String((Number(store.getItem('us-used')) || 0) + 1));

async function validate(key, cfg, fetchFn) {
  const r = await fetchFn(cfg.api + '/v1/customer-portal/license-keys/validate', {
    method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({ key, organization_id: cfg.organizationId, benefit_id: cfg.benefitId }),
  });
  if (r.ok) return true;
  if (r.status === 404) return false;
  throw new Error(`The license server answered ${r.status}. Please try again later.`);
}

export async function activate(store, key, cfg, fetchFn = fetch) {
  if (!cfg.benefitId) throw new Error('Not on sale yet.');
  key = key.trim();
  if (!(await validate(key, cfg, fetchFn))) throw new Error('This license key is not valid, or is for another product.');
  store.setItem('us-license', JSON.stringify({ key, checked: Date.now() }));
}

/** Rechecks once a week. Offline or server trouble keeps the license: nobody should lose it on a gig night. */
export async function isPaid(store, cfg, fetchFn = fetch) {
  const l = JSON.parse(store.getItem('us-license') || 'null');
  if (!l) return false;
  if (Date.now() - l.checked < 7 * 864e5) return true;
  try {
    if (!(await validate(l.key, cfg, fetchFn))) { store.removeItem('us-license'); return false; }
    store.setItem('us-license', JSON.stringify({ ...l, checked: Date.now() }));
  } catch { /* offline: keep it, recheck next visit */ }
  return true;
}
