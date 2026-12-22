// Run: npm test   (builds the fake statements, reads them with pdf.js, checks every parsed value)
import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import * as pdfjsLib from 'pdfjs-dist/legacy/build/pdf.mjs';
import { makeAll } from './make-fixtures.js';
import { extractPages } from '../web/pdfread.js';
import { parseStatement, parseAmount, matchDate, toCSV } from '../web/parser.js';

const load = async name => parseStatement(await extractPages(pdfjsLib, new Uint8Array(await readFile(new URL(`./fixtures/${name}`, import.meta.url)))));
const pick = r => r.transactions.map(t => [t.date, t.description, t.amount]);

before(makeAll);

test('amount formats', () => {
  assert.deepEqual(parseAmount('1 234,56'), { cents: 123456, sign: 0 });
  assert.deepEqual(parseAmount('-1,234.56'), { cents: 123456, sign: -1 });
  assert.deepEqual(parseAmount('+2.850,00'), { cents: 285000, sign: 1 });
  assert.deepEqual(parseAmount('(12.00)'), { cents: 1200, sign: -1 });
  assert.deepEqual(parseAmount('45.10 DR'), { cents: 4510, sign: -1 });
  assert.deepEqual(parseAmount('$3,210.45'), { cents: 321045, sign: 0 });
  assert.deepEqual(parseAmount("1'234.50 CHF"), { cents: 123450, sign: 0 });
  assert.equal(parseAmount('FACTURE 2026'), null);
  assert.equal(parseAmount('12.5'), null);
});

test('date formats', () => {
  assert.equal(matchDate('31/12/2025 x').y, 2025);
  assert.deepEqual([matchDate('12 janv. 2026').a, matchDate('12 janv. 2026').b], [12, 1]);
  assert.deepEqual([matchDate('Jan 5, 2026').a, matchDate('Jan 5, 2026').b], [5, 1]);
  assert.equal(matchDate('12 Rue de Paris'), null);
  assert.equal(matchDate('45/13'), null);
});

test('French Débit/Crédit, 2 pages, wrapped line, totals ignored', async () => {
  const r = await load('fr-debit-credit.pdf');
  assert.deepEqual(pick(r), [
    ['2026-01-02', 'PRLV SEPA EDF', -8990],
    ['2026-01-05', 'CB CARREFOUR 03/01', -6432],
    ['2026-01-08', 'VIR SEPA RECU / DE: CLIENT ALPHA REF: FACTURE 2026-001', 125000],
    ['2026-01-15', 'LOYER JANVIER', -75000],
    ['2026-01-20', 'CB AMAZON MARKETPLACE', -101549],
    ['2026-01-28', 'REMBOURSEMENT SECU', 2310],
  ]);
  assert.equal(r.transactions[4].valueDate, '2026-01-21');
  assert.equal(r.opening, 250000);
  assert.equal(r.closing, 185339);
  assert.equal(r.check.status, 'verified');
  assert.equal(r.dateOrder, 'DMY');
});

test('US month/day, year rollover, running balance verified', async () => {
  const r = await load('us-running-balance.pdf');
  assert.equal(r.dateOrder, 'MDY');
  assert.deepEqual(pick(r).map(t => t[0]), ['2025-12-16', '2025-12-22', '2025-12-31', '2026-01-03', '2026-01-09']);
  assert.deepEqual(r.transactions.map(t => t.amount), [245000, -120000, -5678, 10000, -20000]);
  assert.equal(r.transactions[4].balance, 430367);
  assert.equal(r.check.status, 'verified');
  assert.equal(r.check.runningChecked, 5);
});

test('wrong closing balance is reported, not hidden', async () => {
  const r = await load('us-mismatch.pdf');
  assert.equal(r.check.status, 'mismatch');
  assert.equal(r.check.diff, -9);
});

test('German signed amounts with value dates', async () => {
  const r = await load('de-signed.pdf');
  assert.deepEqual(pick(r), [
    ['2026-01-02', 'Lastschrift Stadtwerke München', -4560],
    ['2026-01-05', 'Gehalt Januar Muster GmbH', 285000],
    ['2026-01-07', 'Kartenzahlung REWE', -12345],
    ['2026-01-30', 'Dauerauftrag Miete', -110000],
  ]);
  assert.equal(r.transactions[2].valueDate, '2026-01-06');
  assert.equal(r.check.status, 'verified');
});

test('no header: signs inferred from running balance', async () => {
  const r = await load('noheader-iso.pdf');
  assert.deepEqual(pick(r), [
    ['2026-03-02', 'Coffee shop', -350],
    ['2026-03-03', 'Refund', 1000],
    ['2026-03-05', 'Groceries', -4520],
  ]);
  assert.equal(r.check.status, 'verified-running');
});

test('scanned PDF gives a clear warning', async () => {
  const r = await load('scanned.pdf');
  assert.equal(r.transactions.length, 0);
  assert.ok(r.warnings.some(w => w.startsWith('no-text')));
});

test('password-protected PDF: refused without the right password, read with it', async () => {
  const read = async pw => extractPages(pdfjsLib, new Uint8Array(await readFile(new URL('./protected.pdf', import.meta.url))), pw);
  await assert.rejects(read(), { name: 'PasswordException' });
  await assert.rejects(read('nope'), { name: 'PasswordException' });
  assert.equal(parseStatement(await read('demo-1234')).check.status, 'verified');
});

test('samples offered on the home page: India and Brazil', async () => {
  const india = await load('india.pdf'), brazil = await load('brazil.pdf');
  assert.deepEqual(pick(india).map(t => t[2]), [-125000, 20000000, -4500000, -342050, 81200]);
  assert.equal(india.check.status, 'verified-running');
  assert.deepEqual(pick(brazil).map(t => t[2]), [250000, -38090, -185000, -3990]);
  assert.equal(brazil.check.status, 'verified');
});

test('CSV: European format, quoting, formula injection neutralised', async () => {
  const r = await load('fr-debit-credit.pdf');
  const csv = toCSV(r, { delimiter: ';', decimal: ',' });
  assert.ok(csv.startsWith('\uFEFFDate;Value date;Description;Amount;Debit;Credit;Balance\r\n'));
  assert.ok(csv.includes('2026-01-02;2026-01-02;PRLV SEPA EDF;-89,90;89,90;;\r\n'));
  const evil = toCSV({ transactions: [{ date: '2026-01-01', valueDate: '', description: '=HYPERLINK("x")', amount: -100, balance: null }] });
  assert.ok(evil.includes(`"'=HYPERLINK(""x"")"`));
});

test('December statement printed in January keeps December in the old year', () => {
  const it = (str, x, y) => ({ str, x, y, w: str.length * 4.5 });
  const page = [
    it('Printed on 05/01/2026', 50, 800),
    it('Date', 50, 760), it('Description', 110, 760), it('Debit', 420, 760), it('Credit', 500, 760),
    it('Opening balance', 110, 745), it('100,00', 500, 745),
    it('15/12', 50, 730), it('COFFEE', 110, 730), it('3,50', 420, 730),
    it('30/12', 50, 715), it('SALARY', 110, 715), it('50,00', 500, 715),
  ];
  const r = parseStatement([page]);
  assert.deepEqual(r.transactions.map(t => t.date), ['2025-12-15', '2025-12-30']);
});
