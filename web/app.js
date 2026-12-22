import * as pdfjsLib from './vendor/pdf.min.mjs';
import { extractPages } from './pdfread.js';
import { parseStatement, toCSV } from './parser.js';
import { toXLSX } from './xlsx.js';
import { FREE_PER_DAY, freeLeft, useFree, activate, isPro } from './license.js';
import { POLAR, PRO_PRICE } from './config.js';

pdfjsLib.GlobalWorkerOptions.workerSrc = './vendor/pdf.worker.min.mjs';

const $ = id => document.getElementById(id);
const store = localStorage;
const docs = []; // { name, pages } kept so a change of options re-parses without re-reading
let pro = false;

const el = (tag, props = {}, ...kids) => {
  const e = Object.assign(document.createElement(tag), props);
  e.append(...kids.filter(k => k != null));
  return e;
};
const money = c => (c == null ? '' : (c / 100).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 }));
const signed = c => (c > 0 ? '+' : c < 0 ? '−' : '') + money(Math.abs(c));

const WARN_TEXT = {
  'no-text': 'This PDF has no text layer (probably a scan or photo). Scanned statements are not supported yet.',
  'no-transactions': 'No transactions were found. If this is a text PDF, tell us the bank name so we can add its layout.',
};
const warnText = w => WARN_TEXT[w.split(':')[0]] || w.replace(/^[\w-]+:\s*/, '');

/** Saves the rows in the format picked in the options: .xlsx or one of the two CSV styles. */
function save(name, result) {
  const fmt = $('fmt').value;
  const [ext, type, data] = fmt === 'xlsx'
    ? ['.xlsx', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', toXLSX(result)]
    : ['.csv', 'text/csv;charset=utf-8', toCSV(result, fmt === 'eu' ? { delimiter: ';', decimal: ',' } : {})];
  const a = el('a', { href: URL.createObjectURL(new Blob([data], { type })), download: name + ext });
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
const fmtName = () => ($('fmt').value === 'xlsx' ? 'Excel' : 'CSV');

function updatePlan() {
  const left = freeLeft(store);
  const chip = $('plan');
  chip.textContent = pro ? 'Pro' : `Free · ${left} of ${FREE_PER_DAY} downloads left today`;
  chip.classList.toggle('empty', !pro && left === 0);
}

function recon(r) {
  const { status, diff, runningChecked, runningBad } = r.check;
  const part = (lbl, v) => el('span', {}, el('span', { className: 'lbl', textContent: lbl }), el('b', { textContent: v }));
  const op = t => el('span', { className: 'op', textContent: t });
  if (r.opening != null && r.closing != null) {
    const box = el('div', { className: 'recon' + (status === 'mismatch' ? ' bad' : '') },
      part('Opening balance', money(r.opening)), op('+'), part('Transactions', signed(r.totals.net)), op('='),
      part(status === 'mismatch' ? 'Calculated closing' : 'Closing balance', money(r.opening + r.totals.net)));
    if (status === 'mismatch') box.append(part('Statement says', money(r.closing)));
    return box;
  }
  if (status === 'verified-running') return el('div', { className: 'recon' }, part('Running balances checked', `${runningChecked} of ${runningChecked}, all match`));
  if (status === 'mismatch') return el('div', { className: 'recon bad' }, part('Running balances', `${runningBad} of ${runningChecked} do not match`));
  return null;
}

const STATUS = {
  verified: ['ok', '✓ Reconciled'],
  'verified-running': ['ok', '✓ Reconciled'],
  mismatch: ['bad', '✗ Does not reconcile'],
  unverified: ['unk', '? Not verified'],
};

function card({ name, pages, error }) {
  if (error) return el('article', { className: 'result' }, el('header', {}, el('h3', { textContent: name }), el('span', { className: 'status bad', textContent: 'Could not read' })), el('p', { className: 'note bad', textContent: error }), el('footer'));
  const r = parseStatement(pages, { dateOrder: $('order').value });
  const [cls, label] = STATUS[r.check.status];
  const notes = [];
  if (r.check.status === 'mismatch') notes.push(el('p', { className: 'note bad', textContent: r.check.diff ? `Off by ${money(Math.abs(r.check.diff))}. At least one row is missing or misread: check the rows before importing.` : 'Some running balances do not match: check the rows before importing.' }));
  if (r.check.status === 'unverified' && r.transactions.length) notes.push(el('p', { className: 'note', textContent: 'This statement shows no balances, so the rows could not be checked.' }));
  notes.push(...r.warnings.map(w => el('p', { className: 'note', textContent: warnText(w) })));

  const dl = el('button', { type: 'button', disabled: !r.transactions.length },
    el('span', { textContent: `Download ${fmtName()} · ${r.transactions.length} rows` }));
  dl.onclick = () => download(name.replace(/\.pdf$/i, ''), r);

  const tile = (lbl, v) => el('div', { className: 'tile' }, el('span', { textContent: lbl }), el('b', { textContent: v }));
  return el('article', { className: 'result' },
    el('header', {},
      el('div', {}, el('h3', { textContent: name }),
        el('p', { className: 'meta', textContent: `${r.transactions.length} transactions · dates read as ${r.dateOrder === 'MDY' ? 'month/day' : 'day/month'}` })),
      el('span', { className: `status ${cls}`, textContent: label })),
    recon(r),
    el('div', { className: 'tiles' },
      tile('Money in', money(r.totals.credits)), tile('Money out', money(-r.totals.debits)), tile('Transactions', String(r.transactions.length))),
    ...notes,
    r.transactions.length ? el('div', { className: 'tablewrap' }, el('table', {},
      el('thead', {}, el('tr', {}, el('th', { textContent: 'Date' }), el('th', { textContent: 'Description' }), el('th', { className: 'n', textContent: 'Amount' }), el('th', { className: 'n', textContent: 'Balance' }))),
      el('tbody', {}, ...r.transactions.map(t => el('tr', {},
        el('td', { textContent: t.date }),
        el('td', { textContent: t.description }),
        el('td', { className: 'n ' + (t.amount < 0 ? 'neg' : 'pos'), textContent: signed(t.amount) }),
        el('td', { className: 'n', textContent: money(t.balance) })))))) : null,
    el('footer', {}, dl, pro ? null : el('small', { textContent: 'Free plan: counts as 1 of your daily downloads.' })));
}

function download(name, result) {
  if (!pro && !useFree(store)) {
    $('keymsg').className = 'msg err';
    $('keymsg').textContent = `You have used today's ${FREE_PER_DAY} free downloads. Pro removes the limit; the free count resets tomorrow.`;
    $('pricing').scrollIntoView();
    return;
  }
  save(name, result);
  updatePlan();
}

function render() {
  const ok = docs.filter(d => !d.error);
  const merge = el('button', { type: 'button', className: 'ghost', disabled: ok.length < 2, title: pro ? '' : 'Pro feature' },
    el('span', { textContent: pro ? 'Merge all into one file' : 'Merge all into one file · Pro' }));
  merge.onclick = () => {
    if (!pro) { $('pricing').scrollIntoView(); return; }
    const all = ok.flatMap(d => parseStatement(d.pages, { dateOrder: $('order').value }).transactions).sort((a, b) => a.date.localeCompare(b.date));
    save('statements-merged', { transactions: all });
  };
  const clear = el('button', { type: 'button', className: 'ghost', textContent: 'Clear' });
  clear.onclick = () => { docs.length = 0; render(); };
  $('results').replaceChildren(...(docs.length ? [
    el('div', { className: 'results-bar' }, el('h2', { textContent: `${docs.length} statement${docs.length > 1 ? 's' : ''}` }), el('div', { className: 'samples' }, merge, clear)),
    ...docs.map(card)] : []));
}

async function addFiles(list) {
  for (const f of list) {
    try {
      docs.unshift({ name: f.name, pages: await extractPages(pdfjsLib, new Uint8Array(await f.arrayBuffer())) });
    } catch (e) {
      docs.unshift({ name: f.name, error: e?.name === 'PasswordException' ? 'This PDF is password-protected. Open it, print it to a new PDF without a password, then try again.' : 'This file could not be read as a PDF.' });
    }
    render();
  }
  $('results').scrollIntoView({ block: 'start' });
}

// ---- wiring
const drop = $('drop'), file = $('file');
file.onchange = () => { addFiles([...file.files]); file.value = ''; };
drop.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); file.click(); } };
drop.ondragover = e => { e.preventDefault(); drop.classList.add('over'); };
drop.ondragleave = () => drop.classList.remove('over');
drop.ondrop = e => { e.preventDefault(); drop.classList.remove('over'); addFiles([...e.dataTransfer.files].filter(f => /pdf$/i.test(f.type) || /\.pdf$/i.test(f.name))); };
$('order').onchange = $('fmt').onchange = render;
document.querySelectorAll('[data-sample]').forEach(b => {
  b.onclick = async () => addFiles([new File([await (await fetch('samples/' + b.dataset.sample)).blob()], b.dataset.sample)]);
});

$('freeN').textContent = FREE_PER_DAY;
$('proPrice').textContent = PRO_PRICE;
const buy = $('buy');
if (POLAR.checkoutUrl) buy.href = POLAR.checkoutUrl;
else { buy.textContent = 'Pro launches soon'; buy.removeAttribute('href'); buy.setAttribute('aria-disabled', 'true'); buy.classList.add('ghost'); }

$('activate').onclick = async () => {
  const msg = $('keymsg'), key = $('key').value;
  if (!key.trim()) return;
  msg.className = 'msg'; msg.textContent = 'Checking…';
  try {
    await activate(store, key, POLAR);
    pro = true; $('key').value = '';
    msg.className = 'msg ok'; msg.textContent = 'Pro is active on this browser. Thank you!';
    updatePlan(); render();
  } catch (e) {
    msg.className = 'msg err';
    msg.textContent = e instanceof TypeError ? 'Could not reach the license server. Check your connection and try again.' : e.message;
  }
};

updatePlan();
isPro(store, POLAR).then(p => { pro = p; updatePlan(); render(); });
