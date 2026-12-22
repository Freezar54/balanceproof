import { inspect, judge, headerPatch, to24, PLAYERS, EXT } from './audio.js';
import { activate, isPaid, freeLeft, spend } from './license.js';
import { POLAR } from './config.js';
import { demo } from './demo.js';
import { translator } from './lang.js';

const $ = id => document.getElementById(id);
const el = (t, props = {}, ...kids) => { const e = Object.assign(document.createElement(t), props); e.append(...kids); return e; };
const tr = translator(document.documentElement.lang);
const canWrite = 'showDirectoryPicker' in window;
let tracks = [], root = null, paid = false, busy = false, note = '';

for (const [id, p] of Object.entries(PLAYERS)) $('player').append(new Option(tr(p.name), id));
$('player').value = localStorage.getItem('us-player') || 'all';
$('player').onchange = () => { localStorage.setItem('us-player', $('player').value); render(); };

async function* walk(dir, path = '') {
  for await (const h of dir.values()) {
    if (h.name.startsWith('.') || /^(PIONEER|\$RECYCLE\.BIN|System Volume Information)$/i.test(h.name)) continue;
    if (h.kind === 'directory') yield* walk(h, path + h.name + '/');
    else if (EXT.test(h.name)) yield { path: path + h.name, name: h.name, handle: h, getFile: () => h.getFile() };
  }
}

async function check(t) {
  try { t.info = await inspect(await t.getFile()); }
  catch (e) { t.info = { type: '?', broken: true }; }
}

async function scan(source) {
  busy = true; tracks = []; note = '';
  try {
    let shown = 0;
    for await (const t of source) {
      await check(t); tracks.push(t);
      if (Date.now() - shown > 150) { shown = Date.now(); $('status').textContent = tr(`Checking… ${tracks.length} tracks`); await new Promise(r => setTimeout(r)); }
    }
  } catch (e) { note = tr(`Stopped after ${tracks.length} tracks: ${e.message}`); }
  busy = false; render();
}

$('pick').onclick = async () => {
  if (busy) return;
  if (!canWrite) return $('files').click();
  try { root = await showDirectoryPicker({ id: 'music' }); } catch (e) { if (e.name !== 'AbortError') { $('status').textContent = e.message; } return; }
  scan(walk(root));
};
$('files').onchange = () => { root = null; scan([...$('files').files].filter(f => EXT.test(f.name) && !/(^|\/)(\.|PIONEER\/)/i.test(f.webkitRelativePath)).map(f => ({ path: f.webkitRelativePath || f.name, name: f.name, getFile: async () => f }))); };
$('demo').onclick = () => { if (!busy) { root = null; scan(demo()); } };

const problems = t => judge(t.info, t.name, $('player').value);
const action = p => p.some(x => x.fix) && p.every(x => x.fix) ? p[0].fix : null;

function render() {
  const bad = tracks.map(t => ({ t, p: problems(t) })).filter(x => x.p.length || x.t.fixed), open = bad.filter(x => x.p.length), can = open.filter(x => action(x.p));
  document.body.classList.toggle('done', tracks.length > 0);
  $('status').textContent = note || (tracks.length ? '' : tr('No audio files found there.'));
  if (!tracks.length) return $('out').replaceChildren();
  const isDemo = tracks[0].demo, left = freeLeft(localStorage);
  const head = el('div', { className: 'sum ' + (open.length ? 'bad' : 'good') },
    el('strong', { textContent: tr(open.length ? `${open.length} of ${tracks.length} tracks may not play` : `All ${tracks.length} tracks look fine`) }),
    el('span', { textContent: tr(PLAYERS[$('player').value].name) + (isDemo ? tr(' · made-up example') : '') }));
  if (can.length && !isDemo) {
    const n = paid ? can.length : Math.min(can.length, left);
    const b = el('button', { className: 'main', disabled: !n, textContent: tr(n ? `${root ? 'Fix' : 'Download'} ${n} ${n > 1 ? 'tracks' : 'track'}` : 'Free fixes used up') });
    b.onclick = () => fix(can.slice(0, n).map(x => x.t));
    head.append(b);
    if (!paid) head.append(el('span', { className: 'small', textContent: tr(`${left} free ${left === 1 ? 'fix' : 'fixes'} left`) }));
  }
  const rows = bad.slice(0, 500).map(({ t, p }) => el('li', {},
    el('div', {}, el('b', { textContent: t.name }), el('small', { textContent: t.path.slice(0, -t.name.length) || ' ' })),
    el('p', { textContent: t.error ? tr(t.error) : p.length ? p.map(x => tr(x.text)).join('. ') : tr(t.fixed) }),
    el('span', { className: 'tag ' + (t.error ? 'no' : !p.length ? 'ok' : action(p) ? 'can' : 'no'), textContent: tr(t.error ? 'Not changed' : !p.length ? 'Fixed' : action(p) ? 'Can be fixed' : 'Replace or convert') })));
  $('out').replaceChildren(head, el('ul', {}, ...rows));
  if (bad.length > 500) $('out').append(el('p', { textContent: tr(`And ${bad.length - 500} more.`) }));
}

async function fixOne(t) {
  const kind = action(problems(t)), file = await t.getFile(), i = t.info;
  const patch = headerPatch(i);
  if (!t.handle) {
    const parts = kind === 'header' ? [file.slice(0, patch.at), patch.bytes, file.slice(patch.at + 2)] : [];
    if (kind === 'convert') for await (const x of to24(file, i)) parts.push(new Blob([x]));
    const blob = new Blob(parts, { type: 'audio/wav' }), a = el('a', { href: URL.createObjectURL(blob), download: t.name });
    a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 60000);
    t.getFile = async () => blob;
  } else {
    // The browser writes to a temporary copy and swaps it in on close(), so a failure leaves the original untouched.
    const w = await t.handle.createWritable({ keepExistingData: kind === 'header' });
    try {
      if (kind === 'header') await w.write({ type: 'write', position: patch.at, data: patch.bytes });
      else for await (const x of to24(file, i)) await w.write(x);
      await w.close();
    } catch (e) { await w.abort().catch(() => {}); throw e; }
  }
  await check(t);
  if (problems(t).length) throw new Error('Written, but the check still fails');
  t.fixed = kind === 'header' ? 'Header corrected, audio unchanged' : 'Converted to 24-bit';
}

async function fix(list) {
  if (busy) return;
  if (root && await root.requestPermission({ mode: 'readwrite' }) !== 'granted') { note = tr('The browser needs your permission to change the files.'); return render(); }
  busy = true; let n = 0;
  document.querySelectorAll('#out button').forEach(b => b.disabled = true);
  for (const t of list) {
    $('status').textContent = tr(`Fixing ${++n} of ${list.length}: ${t.name}`);
    try { delete t.error; await fixOne(t); if (!paid) spend(localStorage); }
    catch (e) { t.error = e.name === 'QuotaExceededError' ? 'Not enough free space: a temporary copy is needed.' : e.message; }
  }
  busy = false; note = ''; render();
}

if (!canWrite) $('hint').textContent = tr('This browser can check a folder but cannot change files in it, so fixed tracks are downloaded. Chrome or Edge on a computer can fix them in place.');
if (POLAR.checkoutUrl) $('buy').href = POLAR.checkoutUrl; else $('sale').hidden = true;
$('keyform').onsubmit = async e => {
  e.preventDefault(); $('keymsg').textContent = tr('Checking…');
  try { await activate(localStorage, $('key').value, POLAR); paid = true; $('keymsg').textContent = tr('Thank you. Unlimited fixes are on in this browser.'); if (tracks.length) render(); }
  catch (x) { $('keymsg').textContent = tr(x instanceof TypeError ? 'Could not reach the license server. Check your connection and try again.' : x.message); }
};
isPaid(localStorage, POLAR).then(p => { paid = p; if (p) $('keymsg').textContent = tr('Unlimited fixes are on in this browser.'); if (tracks.length) render(); });
