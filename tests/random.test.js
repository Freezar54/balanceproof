// Thousands of made-up statements in random layouts. A green badge with wrong rows is the one thing that must never happen.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseStatement } from '../web/parser.js';

let seed = +process.env.SEED || 1;
const rnd = () => ((seed = (seed * 48271) % 2147483647) / 2147483647);
const int = (a, b) => a + Math.floor(rnd() * (b - a + 1)), pick = a => a[int(0, a.length - 1)];
const two = n => String(n).padStart(2, '0');

const group = (n, sep) => n.replace(/\B(?=(\d{3})+$)/g, sep);
const lakh = n => (n.length <= 3 ? n : n.slice(0, -3).replace(/\B(?=(\d{2})+$)/g, ',') + ',' + n.slice(-3));
const NUMBERS = {
  us: c => group(String(Math.floor(c / 100)), ',') + '.' + two(c % 100), eu: c => group(String(Math.floor(c / 100)), '.') + ',' + two(c % 100),
  fr: c => group(String(Math.floor(c / 100)), ' ') + ',' + two(c % 100), ch: c => group(String(Math.floor(c / 100)), "'") + '.' + two(c % 100),
  in: c => lakh(String(Math.floor(c / 100))) + '.' + two(c % 100), za: c => group(String(Math.floor(c / 100)), ' ') + '.' + two(c % 100),
};
const MON = { en: 'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec', es: 'ENE FEB MAR ABR MAY JUN JUL AGO SEP OCT NOV DIC', pt: 'jan fev mar abr mai jun jul ago set out nov dez' };
const DATES = {
  dmy: d => `${two(d.d)}/${two(d.m)}/2026`, dot: d => `${two(d.d)}.${two(d.m)}.2026`, dm2: d => `${two(d.d)}/${two(d.m)}/26`, iso: d => `2026-${two(d.m)}-${two(d.d)}`,
  mdy: d => `${two(d.m)}/${two(d.d)}/2026`, mon: d => `${two(d.d)} ${MON.en.split(' ')[d.m - 1]} 2026`, dash: d => `${two(d.d)}-${MON.en.split(' ')[d.m - 1]}-2026`,
  es: d => `${two(d.d)} ${MON.es.split(' ')[d.m - 1]}`, pt: d => `${two(d.d)}/${MON.pt.split(' ')[d.m - 1]}/2026`,
};
const NAMES = [
  // date, description, debit, credit, amount, balance, opening, closing, number styles, date styles
  ['Date', 'Description', 'Withdrawals', 'Deposits', 'Amount', 'Balance', 'Opening balance', 'Closing balance', ['us'], ['mdy', 'mon', 'iso']],
  ['Date', 'Narration', 'Withdrawal Amt.', 'Deposit Amt.', 'Amount', 'Closing Balance', 'Opening balance', 'Closing balance', ['in', 'us'], ['dm2', 'dash', 'dmy']],
  ['Date', 'Details', 'Paid out', 'Paid in', 'Amount', 'Balance', 'Balance brought forward', 'Balance carried forward', ['us', 'za'], ['mon', 'dmy']],
  ['Data', 'Histórico', 'Débito', 'Crédito', 'Valor', 'Saldo', 'Saldo anterior', 'Saldo final', ['eu'], ['dmy', 'pt']],
  ['Fecha', 'Descripción', 'Cargos', 'Abonos', 'Importe', 'Saldo', 'Saldo anterior', 'Saldo final', ['eu', 'us'], ['dmy', 'es']],
  ['Datum', 'Verwendungszweck', 'Soll', 'Haben', 'Betrag', 'Saldo', 'Alter Saldo', 'Neuer Saldo', ['eu', 'ch'], ['dot']],
  ['Date', 'Libellé', 'Débit', 'Crédit', 'Montant', 'Solde', 'Ancien solde', 'Nouveau solde', ['fr', 'eu'], ['dmy']],
  ['Data', 'Descrizione', 'Dare', 'Avere', 'Importo', 'Saldo', 'Saldo iniziale', 'Saldo finale', ['eu'], ['dmy', 'dot']],
];
const WORDS = ['CARD 4821', 'TRANSFER ACME LTD', 'RENT 04/2026', 'INVOICE 1.250', 'STORE 24 7', 'PAYPAL *SHOP', 'REF 20260415', 'SALARY', 'FEE', 'Müller & Söhne', 'CAFÉ 12', '10 DOWNING ST', 'AMAZON 3,5 KG', 'ATM 15.30'];

function statement({ hard = false, damage = false } = {}) {
  const [date, desc, debit, credit, amount, balance, opening, closing, numbers, dates] = pick(NAMES);
  const num = NUMBERS[pick(numbers)], day = DATES[pick(dates)], split = rnd() < 0.5, running = rnd() < 0.7, ends = !running || rnd() < 0.5, wraps = rnd() < 0.3;
  const odd = p => hard && rnd() < p, once = odd(0.3), reverse = running && !ends && odd(0.3), sparse = running && ends && odd(0.3), repeat = odd(0.6), foot = odd(0.5), jitter = odd(0.4);
  const signs = pick(['minus', 'trailing', 'suffix']);
  let bal = int(-50000, 90000000), y = 760;
  const items = [], page = [], put = (str, x, right) => page.push({ str, x: (right ? x - str.length * 4 : x) + (jitter ? rnd() * 2 - 1 : 0), y: y + (jitter ? rnd() - 0.5 : 0), w: str.length * 4 });
  const signed = c => (c < 0 ? '-' : '') + num(Math.abs(c));
  const header = () => { put(date, 30); put(desc, 100); if (split) { put(debit, 380, 1); put(credit, 460, 1); } else put(amount, 440, 1); if (running) put(balance, 560, 1); };
  header();
  if (ends) { y -= 14; put(opening, 100); put(signed(bal), running ? 560 : split ? 460 : 440, 1); }
  const truth = [], start = int(1, 12), rows = [];
  let d = { d: 1, m: start };
  for (let i = int(3, 40); i--;) {
    const before = d;
    d = { d: Math.min(28, d.d + int(0, 2)), m: d.m };
    const c = int(1, rnd() < 0.2 ? 30000000 : 90000) * (rnd() < 0.6 ? -1 : 1);
    bal += c;
    rows.push({ d, c, bal, same: rows.length && before.d === d.d });
  }
  // without opening and closing balances, nothing on the page can prove the very first and last rows
  const broken = damage ? int(1, rows.length - 2) : -1, how = pick(['gone', 'amount']);
  if (reverse) rows.reverse().forEach((r, i) => (r.same = i && rows[i - 1].d.d === r.d.d));
  rows.forEach((r, i) => {
    truth.push(r.c);
    if (i === broken && how === 'gone') return;
    y -= 14;
    if (y < 60) {
      if (foot) { y = 30; put('Page 1 of 3', 280); put('Example Bank plc, 1 High Street, registered no. 12345', 100); }
      items.push([...page]); page.length = 0; y = 760;
      if (repeat) { header(); y -= 14; }
    }
    const c = i === broken ? r.c + 100 * int(1, 9) * Math.sign(r.c) : r.c, abs = num(Math.abs(c));
    if (!(once && r.same) || y === 760) put(day(r.d), 30);
    put(pick(WORDS), 100);
    if (split) put(abs, c < 0 ? 380 : 460, 1);
    else put(signs === 'minus' ? signed(c) : signs === 'trailing' ? abs + (c < 0 ? '-' : '') : abs + (c < 0 ? ' DR' : ' CR'), 440, 1);
    if (running && !(sparse && rows[i + 1]?.same)) put(signed(r.bal), 560, 1);
    if (wraps && rnd() < 0.4) { y -= 11; put(pick(WORDS), 100); }
  });
  if (ends) { y -= 14; put(closing, 100); put(signed(bal), running ? 560 : split ? 460 : 440, 1); }
  items.push(page);
  return { pages: items, truth, how, kind: { date, once, reverse, sparse, repeat, foot, jitter, split, running, ends, wraps, signs: split ? '' : signs, num: num(123456789), day: day({ d: 15, m: 4 }) } };
}

function run(n, options) {
  const lying = [], missed = {}, seen = { green: 0, red: 0, unsure: 0 };
  for (let i = 0; i < n; i++) {
    const s = statement(options), r = parseStatement(s.pages), green = r.check.status.startsWith('verified');
    const got = r.transactions.map(t => t.amount), right = [got, [...got].reverse()].some(g => JSON.stringify(g) === JSON.stringify(s.truth)); // newest first may be turned around
    if (r.check.status !== 'unverified') seen[green ? 'green' : 'red']++;
    if (green && (!right || options?.damage)) lying.push({ ...s.kind, how: s.how, got: r.transactions.length, want: s.truth.length, i });
    // amounts printed without any sign and no opening balance: the first one cannot be known, saying so is the right answer
    else if (r.check.status === 'unverified' && r.warnings.some(w => w.startsWith('sign-guess'))) seen.unsure++;
    else if (!green) { const k = JSON.stringify(s.kind); (missed[k] ||= [0, r.check.status, right, r.transactions.length, s.truth.length, right ? '' : JSON.stringify([s.truth, got, s.pages.map(p => p.map(c => c.str + '@' + Math.round(c.x)).join(' ')).join(' // ').slice(0, 500)])])[0]++; }
  }
  if (process.env.SHOW) console.log(options, seen, 'LYING', lying.length, lying.slice(0, 8), 'MISSED', Object.keys(missed).length, Object.entries(missed).slice(0, 14));
  return { lying: lying.length, missed: Object.keys(missed).length };
}

test('Random statements: all read, all green', () => assert.deepEqual(run(2000), { lying: 0, missed: 0 }));
test('Random harder statements: date printed once per day, newest first, balance once per day, repeated headers, footers', () => assert.deepEqual(run(2000, { hard: true }), { lying: 0, missed: 0 }));
test('Random statements with one row missing or changed: never green', () => assert.equal(run(2000, { damage: true }).lying, 0));
test('Same, harder layouts', () => assert.equal(run(2000, { hard: true, damage: true }).lying, 0));
