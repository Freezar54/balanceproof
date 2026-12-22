import './compat.js'; // first: pdf.js uses it while loading
import * as pdfjsLib from './vendor/pdf.min.mjs';
import { extractPages } from './pdfread.js';
import { readScan, readPicture } from './ocr.js';
import { parseStatement, toCSV, toQuickBooks, linkStatements } from './parser.js';
import { toXLSX } from './xlsx.js';
import { toOFX, currencyOf } from './ofx.js';
import { FREE_PER_DAY, freeLeft, useFree, activate, isPro } from './license.js';
import { POLAR, PRO_PRICE } from './config.js';
import { translator, looseKey } from './lang.js';

pdfjsLib.GlobalWorkerOptions.workerSrc = new URL('./pdf-worker.js', import.meta.url).href;

const $ = id => document.getElementById(id);
const t = translator(document.documentElement.lang);
const store = localStorage;
const docs = []; // { name, pages } kept so a change of options re-parses without re-reading; { name, locked: File } waits for its password; { name, page, count } is a scan being read
let pro = false;

const el = (tag, props = {}, ...kids) => {
  const e = Object.assign(document.createElement(tag), props);
  e.append(...kids.filter(k => k != null));
  return e;
};
const money = c => (c == null ? '' : (c / 100).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 }));
const signed = c => (c > 0 ? '+' : c < 0 ? '−' : '') + money(Math.abs(c));

const WARN_TEXT = {
  'no-text': 'No readable text was found in this file. If it is a scan, try a sharper one (300 dpi, straight).',
  'no-transactions': 'No transactions were found. If this is a text PDF, tell us the bank name so we can add its layout.',
};
const warnText = w => t(...(WARN_TEXT[w.split(':')[0]] ? [WARN_TEXT[w.split(':')[0]]] : looseKey(w.replace(/^[\w-]+:\s*/, ''))));

/** Saves the rows in the format picked in the options: .xlsx, one of the two CSV styles, or .ofx (one file per account). */
function save(name, result, currency) {
  const fmt = $('fmt').value;
  const files = fmt === 'ofx' ? toOFX(result, { name, currency }).map(f => [f.suffix + '.ofx', 'application/x-ofx', f.data])
    : fmt === 'qb' ? toQuickBooks(result).map(f => [`-quickbooks${f.suffix}.csv`, 'text/csv;charset=utf-8', f.data]) : [fmt === 'xlsx'
    ? ['.xlsx', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', toXLSX(result)]
    : ['.csv', 'text/csv;charset=utf-8', toCSV(result, fmt === 'eu' ? { delimiter: ';', decimal: ',' } : {})]];
  for (const [ext, type, data] of files) {
    const a = el('a', { href: URL.createObjectURL(new Blob([data], { type })), download: name + ext });
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }
}
const fmtName = () => ({ xlsx: 'Excel', ofx: 'OFX', qb: 'QuickBooks CSV' }[$('fmt').value] || 'CSV');

function updatePlan() {
  const left = freeLeft(store);
  const chip = $('plan');
  chip.textContent = pro ? 'Pro' : t('Free · {} of {} downloads left today', left, FREE_PER_DAY);
  chip.classList.toggle('empty', !pro && left === 0);
}

function recon(r) {
  const { status, diff, runningChecked, runningBad } = r.check;
  const part = (lbl, v) => el('span', {}, el('span', { className: 'lbl', textContent: lbl }), el('b', { textContent: v }));
  const op = t => el('span', { className: 'op', textContent: t });
  if (r.opening != null && r.closing != null) {
    const box = el('div', { className: 'recon' + (status === 'mismatch' ? ' bad' : '') },
      part(t('Opening balance'), money(r.opening)), op('+'), part(t('Transactions'), signed(r.totals.net)), op('='),
      part(status === 'mismatch' ? t('Calculated closing') : t('Closing balance'), money(r.opening + r.totals.net)));
    if (status === 'mismatch') box.append(part(t('Statement says'), money(r.closing)));
    return box;
  }
  if (status === 'verified-running') return el('div', { className: 'recon' }, part(t('Running balances checked'), t('{} of {}, all match', runningChecked, runningChecked)));
  if (status === 'mismatch') return el('div', { className: 'recon bad' }, part(t('Running balances'), t('{} of {} do not match', runningBad, runningChecked)));
  return null;
}

const STATUS = {
  verified: ['ok', t('✓ Reconciled')],
  'verified-running': ['ok', t('✓ Reconciled')],
  mismatch: ['bad', t('✗ Does not reconcile')],
  unverified: ['unk', t('? Not verified')],
};

/** Protected PDF: asks for its password, which is used here and never stored or sent. */
function lockedCard(doc) {
  const input = el('input', { type: 'password', required: true, autocomplete: 'off', ariaLabel: t('PDF password') });
  const form = el('form', { className: 'keyform' }, input, el('button', { textContent: t('Open') }));
  form.onsubmit = async e => {
    e.preventDefault();
    const password = input.value;
    // months of statements often share one password: try it on every file still locked
    for (const d of docs.filter(d => d.locked)) {
      try {
        await load(d, d.locked, password);
      } catch (err) {
        if (err?.name !== 'PasswordException') Object.assign(d, { error: t('This file could not be read as a PDF or a picture.'), locked: null });
        else if (d === doc) d.wrong = true;
      }
    }
    render();
  };
  return el('article', { className: 'result' },
    el('header', {}, el('h3', { textContent: doc.name }), el('span', { className: 'status unk', textContent: t('Password needed') })),
    el('p', { className: 'note' + (doc.wrong ? ' bad' : ''), textContent: t(doc.wrong ? 'Wrong password. Try again.' : 'This PDF is password-protected. Type its password to read it: it stays in your browser.') }),
    el('footer', {}, form));
}

/** Keeps the last value per document: with 24 statements open, a new file must not read and draw the others again. */
function memo(doc, slot, key, make) {
  if (doc[slot]?.key !== key) doc[slot] = { key, value: make() };
  return doc[slot].value;
}

const parse = doc => memo(doc, 'parsed', $('order').value, () => read(doc));
function read(doc) {
  const r = parseStatement(doc.pages, { dateOrder: $('order').value });
  // a misread first or last row does not show in running balances: a scan needs both the opening and the closing balance
  if (doc.scanned && r.check.status === 'verified-running') r.check.status = 'unverified';
  return r;
}

const card = doc => (doc.pages ? memo(doc, 'card', [$('order').value, $('fmt').value, pro].join(), () => draw(doc)) : draw(doc));
function draw(doc) {
  const { name, pages, error } = doc;
  if (doc.locked) return lockedCard(doc);
  if (!pages && !error) return el('article', { className: 'result' }, el('header', {}, el('h3', { textContent: name }), el('span', { className: 'status unk', role: 'status', textContent: doc.count ? t('Reading the scan: page {} of {}…', doc.page, doc.count) : '…' })), el('footer'));
  if (error) return el('article', { className: 'result' }, el('header', {}, el('h3', { textContent: name }), el('span', { className: 'status bad', textContent: t('Could not read') })), el('p', { className: 'note bad', textContent: error }), el('footer'));
  const r = parse(doc);
  const [cls, label] = STATUS[r.check.status];
  const notes = [];
  if (r.check.status === 'mismatch') notes.push(el('p', { className: 'note bad', textContent: r.check.diff ? t('Off by {}. At least one row is missing or misread: check the rows before importing.', money(Math.abs(r.check.diff))) : t('Some running balances do not match: check the rows before importing.') }));
  if (r.check.status === 'unverified' && r.transactions.length) notes.push(el('p', { className: 'note', textContent: t(r.check.runningChecked ? 'The balances do not prove every row. Compare the rows with the PDF.' : 'This statement shows no balances, so the rows could not be checked.') }));
  if (r.check.status === 'verified-running') notes.push(el('p', { className: 'note', textContent: t('No opening or closing balance found: a row missing at the very start or end would go unseen.') }));
  if (r.card) notes.push(el('p', { className: 'note', textContent: t('Read as a credit card statement: purchases are negative, payments and refunds positive, and a negative balance is what you owe.') }));
  if (doc.scanned && r.transactions.length) notes.push(el('p', { className: 'note', textContent: t('This statement was read from an image. The balances check the amounts, not the dates or the text: look them over.') }));
  notes.push(...r.warnings.map(w => el('p', { className: 'note', textContent: warnText(w) })));

  const currency = currencyOf(pages, r.dateOrder);
  if ($('fmt').value === 'ofx' && r.transactions.length) notes.push(el('p', { className: 'note', textContent: t('OFX file in {}. Check that this is the currency of the account.', currency) + (r.closings ? ' ' + t('One file per account: allow several downloads if your browser asks.') : '') }));
  if ($('fmt').value === 'qb' && r.transactions.length) {
    const order = r.dateOrder === 'MDY' ? 'MM/DD/YYYY' : 'DD/MM/YYYY', several = toQuickBooks(r).length > 1;
    notes.push(el('p', { className: 'note', textContent: t('When QuickBooks asks for the date format, pick {}.', order) + (several ? ' ' + t('Several files (one per account, 999 rows at most): allow several downloads if your browser asks.') : '') }));
  }

  const dl = el('button', { type: 'button', disabled: !r.transactions.length },
    el('span', { textContent: t('Download {} · {} rows', fmtName(), r.transactions.length) }));
  dl.onclick = () => download(name.replace(/\.(pdf|jpe?g|png|webp)$/i, ''), r, currency);

  const tile = (lbl, v) => el('div', { className: 'tile' }, el('span', { textContent: lbl }), el('b', { textContent: v }));
  return el('article', { className: 'result' },
    el('header', {},
      el('div', {}, el('h3', { textContent: name }),
        el('p', { className: 'meta', textContent: t('{} transactions · dates read as {}', r.transactions.length, r.dateOrder === 'MDY' ? t('month/day') : t('day/month')) })),
      el('span', { className: `status ${cls}`, textContent: label })),
    recon(r),
    el('div', { className: 'tiles' },
      tile(t('Money in'), money(r.totals.credits)), tile(t('Money out'), money(-r.totals.debits)), tile(t('Transactions'), String(r.transactions.length))),
    ...notes,
    r.transactions.length ? el('div', { className: 'tablewrap' }, el('table', {},
      el('thead', {}, el('tr', {}, el('th', { textContent: 'Date' }), el('th', { textContent: t('Description') }), el('th', { className: 'n', textContent: t('Amount') }), el('th', { className: 'n', textContent: t('Balance') }))),
      el('tbody', {}, ...r.transactions.map(row => el('tr', {},
        el('td', { textContent: row.date }),
        el('td', { textContent: row.description }),
        el('td', { className: 'n ' + (row.amount < 0 ? 'neg' : 'pos'), textContent: signed(row.amount) }),
        el('td', { className: 'n', textContent: money(row.balance) })))))) : null,
    el('footer', {}, dl, pro ? null : el('small', { textContent: t('Free plan: counts as 1 of your daily downloads.') })));
}

function download(name, result, currency) {
  if (!pro && !useFree(store)) {
    $('keymsg').className = 'msg err';
    $('keymsg').textContent = t("You have used today's {} free downloads. Pro removes the limit; the free count resets tomorrow.", FREE_PER_DAY);
    $('pricing').scrollIntoView();
    return;
  }
  save(name, result, currency);
  updatePlan();
}

/** Notes about the statements as a series: a month missing or dropped twice. */
function links(ok) {
  const { linked, breaks, copies } = linkStatements(ok.map(d => ({ name: d.name, result: parse(d) })));
  const note = (cls, text) => el('p', { className: 'note ' + cls, textContent: text });
  return [
    ...copies.map(([a, b]) => note('bad', t('{} has the same rows as {}. Merging would count them twice.', a, b))),
    ...breaks.map(b => note('', t('{} opens at {}, but no earlier file here closes at that balance. A statement may be missing before it, or it is another account.', b.name, money(b.opening)))),
    linked ? note('good', t('✓ These statements follow each other: each one opens at the balance where the previous one closed.')) : null,
  ].filter(Boolean);
}

function render() {
  const ok = docs.filter(d => d.pages);
  const merge = el('button', { type: 'button', className: 'ghost', disabled: ok.length < 2, title: pro ? '' : t('Pro feature') },
    el('span', { textContent: pro ? t('Merge all into one file') : t('Merge all into one file · Pro') }));
  merge.onclick = () => {
    if (!pro) { $('pricing').scrollIntoView(); return; }
    // OFX and QuickBooks files go into one account, so one currency and one kind of account each; the other formats take everything, with the name of the statement on each row.
    const groups = new Map();
    for (const d of ok) {
      const card = !!parse(d).card, currency = currencyOf(d.pages, parse(d).dateOrder), key = ['ofx', 'qb'].includes($('fmt').value) ? `-${currency}${card ? '-card' : ''}` : '';
      if (!groups.has(key)) groups.set(key, { transactions: [], dateOrder: parse(d).dateOrder, card, currency });
      groups.get(key).transactions.push(...parse(d).transactions.map(t => ({ ...t, file: d.name })));
    }
    for (const [key, g] of groups) {
      g.transactions.sort((a, b) => a.date.localeCompare(b.date));
      save('statements-merged' + (groups.size > 1 ? key : ''), g, g.currency);
    }
  };
  const clear = el('button', { type: 'button', className: 'ghost', textContent: t('Clear') });
  clear.onclick = () => { docs.length = 0; render(); };
  $('results').replaceChildren(...(docs.length ? [
    el('div', { className: 'results-bar' }, el('h2', { textContent: t(docs.length > 1 ? '{} statements' : '{} statement', docs.length) }), el('div', { className: 'samples' }, merge, clear)),
    ...links(ok), ...docs.map(card)] : []));
}

const PICTURE = /^image\/(jpeg|png|webp)$/;
const bytes = async file => new Uint8Array(await file.arrayBuffer());

let worker; // one PDF engine for all files: starting one takes longer than reading a statement

/** Reads the PDF or picture into doc.pages. PDF pages without text are pictures: they go through the scan reader. */
async function load(doc, file, password) {
  const onPage = (page, count) => { Object.assign(doc, { page, count }); render(); };
  if (PICTURE.test(file.type)) {
    doc.scanned = true;
    doc.pages = await readPicture(file, onPage);
    return;
  }
  const pages = await extractPages(pdfjsLib, await bytes(file), password, worker ??= new pdfjsLib.PDFWorker({}));
  doc.locked = null;
  if (pages.flat().length >= 5 * pages.length) { doc.pages = pages; return; }
  try {
    doc.pages = await readScan(pdfjsLib, await bytes(file), password, onPage);
    doc.scanned = true;
  } catch (e) {
    console.error(e);
    doc.error = t('The scan reader could not start. Check your connection and try again.');
  }
}

async function addFiles(list) {
  for (const f of list) {
    const doc = { name: f.name };
    docs.unshift(doc);
    try {
      await load(doc, f);
    } catch (e) {
      Object.assign(doc, e?.name === 'PasswordException' ? { locked: f } : { error: t('This file could not be read as a PDF or a picture.') });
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
drop.ondrop = e => { e.preventDefault(); drop.classList.remove('over'); addFiles([...e.dataTransfer.files].filter(f => /pdf$/i.test(f.type) || PICTURE.test(f.type) || /\.pdf$/i.test(f.name))); };
$('order').onchange = $('fmt').onchange = render;
document.querySelectorAll('[data-sample]').forEach(b => {
  b.onclick = async () => addFiles([new File([await (await fetch(new URL('samples/' + b.dataset.sample, import.meta.url))).blob()], b.dataset.sample)]);
});

$('freeN').textContent = FREE_PER_DAY;
$('proPrice').textContent = t(PRO_PRICE);
const buy = $('buy');
if (POLAR.checkoutUrl) buy.href = POLAR.checkoutUrl;
else { buy.textContent = t('Pro launches soon'); buy.removeAttribute('href'); buy.setAttribute('aria-disabled', 'true'); buy.classList.add('ghost'); }

$('activate').onclick = async () => {
  const msg = $('keymsg'), key = $('key').value;
  if (!key.trim()) return;
  msg.className = 'msg'; msg.textContent = t('Checking…');
  try {
    await activate(store, key, POLAR);
    pro = true; $('key').value = '';
    msg.className = 'msg ok'; msg.textContent = t('Pro is active on this browser. Thank you!');
    updatePlan(); render();
  } catch (e) {
    msg.className = 'msg err';
    msg.textContent = e instanceof TypeError ? t('Could not reach the license server. Check your connection and try again.') : t(...looseKey(e.message));
  }
};

updatePlan();
isPro(store, POLAR).then(p => { pro = p; updatePlan(); render(); });
