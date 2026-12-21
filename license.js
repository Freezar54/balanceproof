// Free quota and Pro license. Only the license key is ever sent over the network, never a statement.
// shortcut: the free quota lives in localStorage and can be reset by a determined user; fine while revenue is small.

export const FREE_PER_DAY = 3;
const localDay = () => new Date().toLocaleDateString('sv'); // YYYY-MM-DD, local time

export function freeLeft(store, day = localDay()) {
  const u = JSON.parse(store.getItem('bp-usage') || '{}');
  return u.day === day ? Math.max(0, FREE_PER_DAY - u.count) : FREE_PER_DAY;
}

/** Spends one free download. Returns false when today's quota is used up. */
export function useFree(store, day = localDay()) {
  const left = freeLeft(store, day);
  if (!left) return false;
  store.setItem('bp-usage', JSON.stringify({ day, count: FREE_PER_DAY - left + 1 }));
  return true;
}

// Polar public endpoint, made for browsers and apps: no secret involved. 404 = unknown, revoked, expired or other product.
// shortcut: no device activations, so one key works in any number of browsers; turn on Polar "Limit Activations" if keys get shared.
async function validate(key, cfg, fetchFn) {
  const r = await fetchFn(cfg.api + '/v1/customer-portal/license-keys/validate', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({ key, organization_id: cfg.organizationId, benefit_id: cfg.benefitId }),
  });
  if (r.ok) return true;
  if (r.status === 404) return false;
  throw new Error(`The license server answered ${r.status}. Please try again later.`);
}

/** Checks a Polar license key and remembers it on this browser. Throws a user-readable Error when refused. */
export async function activate(store, key, cfg, fetchFn = fetch) {
  if (!cfg.organizationId || !cfg.benefitId) throw new Error('Pro is not on sale yet.');
  key = key.trim();
  if (!(await validate(key, cfg, fetchFn))) throw new Error('This license key is not valid, has expired, or is for another product.');
  store.setItem('bp-license', JSON.stringify({ key, checked: Date.now() }));
}

/** True when a valid license is stored. Rechecks with Polar once a week; offline or server trouble keeps Pro. */
export async function isPro(store, cfg, fetchFn = fetch) {
  const l = JSON.parse(store.getItem('bp-license') || 'null');
  if (!l) return false;
  if (Date.now() - l.checked < 7 * 864e5) return true;
  try {
    if (!(await validate(l.key, cfg, fetchFn))) { store.removeItem('bp-license'); return false; }
    store.setItem('bp-license', JSON.stringify({ ...l, checked: Date.now() }));
  } catch { /* offline: keep Pro, recheck next visit */ }
  return true;
}
