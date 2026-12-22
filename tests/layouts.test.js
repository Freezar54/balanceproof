// Column layouts modelled on common bank styles (synthetic data, no real statement).
// Each row is [y-step down, [text, x, 'right'?], ...]; items go straight to the parser, without a PDF.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseStatement } from '../web/parser.js';

const CHAR = 4.5;
const page = rows => {
  let y = 800;
  return rows.flatMap(([dy, ...cells]) => {
    y -= dy;
    return cells.map(([str, x, align]) => ({ str, y, w: str.length * CHAR, x: align ? x - str.length * CHAR : x }));
  });
};
const R = 'right';
const check = (r, amounts, dates, status = 'verified') => {
  assert.deepEqual(r.transactions.map(t => t.amount), amounts);
  assert.deepEqual(r.transactions.map(t => t.date), dates);
  assert.equal(r.check.status, status);
};

test('UK: date printed once per day, balance once per day, brought/carried forward', () => {
  const r = parseStatement([page([
    [0, ['1 January to 31 January 2026', 50]],
    [30, ['Date', 50], ['Payment type and details', 110], ['Paid out', 400, R], ['Paid in', 470, R], ['Balance', 550, R]],
    [14, ['31 Dec 25', 50], ['BALANCE BROUGHT FORWARD', 110], ['1,000.00', 550, R]],
    [14, ['02 Jan 26', 50], ['DD  COUNCIL TAX', 110], ['120.00', 400, R]],
    [14, ['VIS  TESCO STORES', 110], ['30.50', 400, R], ['849.50', 550, R]],
    [14, ['05 Jan 26', 50], ['CR  ACME LTD', 110], ['500.00', 470, R]],
    [14, ['INVOICE 12', 125]],
    [14, ['VIS  PRET', 110], ['4.50', 400, R], ['1,345.00', 550, R]],
    [14, ['31 Jan 26', 50], ['BALANCE CARRIED FORWARD', 110], ['1,345.00', 550, R]],
  ])]);
  check(r, [-12000, -3050, 50000, -450], ['2026-01-02', '2026-01-02', '2026-01-05', '2026-01-05']);
  assert.equal(r.transactions[2].description, 'CR ACME LTD INVOICE 12');
});

test('US: header on two lines, daily ending balance', () => {
  const r = parseStatement([page([
    [0, ['Statement period 01/01/2026 to 01/31/2026', 50]],
    [30, ['Deposits/', 400, R], ['Withdrawals/', 470, R], ['Ending daily', 550, R]],
    [10, ['Date', 50], ['Description', 110], ['Additions', 400, R], ['Subtractions', 470, R], ['balance', 550, R]],
    [14, ['Beginning balance on 1/1', 110], ['$1,000.00', 550, R]],
    [14, ['1/2', 50], ['Purchase authorized', 110], ['20.00', 470, R]],
    [14, ['1/2', 50], ['Payroll', 110], ['900.00', 400, R], ['1,880.00', 550, R]],
    [14, ['1/20', 50], ['Rent', 110], ['800.00', 470, R], ['1,080.00', 550, R]],
    [14, ['Ending balance on 1/31', 110], ['1,080.00', 550, R]],
    [14, ['Totals', 110], ['$900.00', 400, R], ['$820.00', 470, R]],
  ])]);
  check(r, [-2000, 90000, -80000], ['2026-01-02', '2026-01-02', '2026-01-20']);
});

test('US: separate deposit and withdrawal sections, unsigned amounts', () => {
  const r = parseStatement([page([
    [0, ['January 1, 2026 through January 31, 2026', 50]],
    [20, ['Beginning Balance', 50], ['$500.00', 550, R]],
    [20, ['DEPOSITS AND ADDITIONS', 50]],
    [14, ['DATE', 50], ['DESCRIPTION', 110], ['AMOUNT', 550, R]],
    [14, ['01/05', 50], ['ACH Credit', 110], ['$700.00', 550, R]],
    [14, ['Total Deposits and Additions', 50], ['$700.00', 550, R]],
    [20, ['ELECTRONIC WITHDRAWALS', 50]],
    [14, ['DATE', 50], ['DESCRIPTION', 110], ['AMOUNT', 550, R]],
    [14, ['01/16', 50], ['Utility', 110], ['$90.00', 550, R]],
    [14, ['Total Electronic Withdrawals', 50], ['$90.00', 550, R]],
    [20, ['DAILY ENDING BALANCE', 50]],
    [14, ['DATE', 50], ['AMOUNT', 200, R]],
    [14, ['01/05', 50], ['$1,200.00', 200, R]],
    [14, ['01/16', 50], ['1,110.00', 200, R]],
    [20, ['Ending Balance', 50], ['$1,110.00', 550, R]],
  ])]);
  check(r, [70000, -9000], ['2026-01-05', '2026-01-16']);
});

test('France: same "solde créditeur au" wording for opening and closing, dotted dates', () => {
  const r = parseStatement([page([
    [0, ['du 31 décembre 2025 au 31 janvier 2026', 50]],
    [30, ['Date', 50], ['Nature des opérations', 110], ['Valeur', 330], ['Débit', 450, R], ['Crédit', 530, R]],
    [14, ['SOLDE CREDITEUR AU 31.12.2025', 110], ['1 000,00', 530, R]],
    [14, ['05.01', 50], ['PRLV SEPA FREE', 110], ['05.01', 330], ['19,99', 450, R]],
    [14, ['12.01', 50], ['VIR SEPA RECU', 110], ['12.01', 330], ['200,00', 530, R]],
    [14, ['TOTAL DES OPERATIONS', 110], ['19,99', 450, R], ['200,00', 530, R]],
    [14, ['SOLDE CREDITEUR AU 31.01.2026', 110], ['1 180,01', 530, R]],
  ])]);
  check(r, [-1999, 20000], ['2026-01-05', '2026-01-12']);
});

test('France: two date columns "Date opé." and "Date valeur"', () => {
  const r = parseStatement([page([
    [0, ['Date d\'arrêté : 30 janvier 2026', 50]],
    [30, ['Date opé.', 50], ['Date valeur', 95], ['Libellé des opérations', 150], ['Débit', 450, R], ['Crédit', 530, R]],
    [14, ['Ancien solde créditeur au 31.12.2025', 150], ['300,00', 530, R]],
    [14, ['05.01', 50], ['06.01', 95], ['Prlv Orange', 150], ['30,00', 450, R]],
    [14, ['09.01', 50], ['09.01', 95], ['Virement', 150], ['1 100,50', 530, R]],
    [14, ['Nouveau solde créditeur au 30.01.2026', 150], ['1 370,50', 530, R]],
  ])]);
  check(r, [-3000, 110050], ['2026-01-05', '2026-01-09']);
  assert.equal(r.transactions[0].valueDate, '2026-01-06');
  assert.equal(r.transactions[0].description, 'Prlv Orange');
});

test('Germany: "Kontostand am" twice, amount columns "Betrag Soll/Haben EUR"', () => {
  const r = parseStatement([page([
    [30, ['Datum', 50], ['Erläuterung', 110], ['Betrag Soll EUR', 450, R], ['Betrag Haben EUR', 550, R]],
    [14, ['Kontostand am 30.12.2025, Auszug Nr. 12', 110], ['400,00', 550, R]],
    [14, ['02.01.2026', 50], ['Kartenzahlung', 110], ['-25,00', 450, R]],
    [14, ['15.01.2026', 50], ['Gutschrift', 110], ['1.000,00', 550, R]],
    [14, ['Kontostand am 30.01.2026 um 20:01 Uhr', 110], ['1.375,00', 550, R]],
  ])]);
  check(r, [-2500, 100000], ['2026-01-02', '2026-01-15']);
});

test('Germany: "Zu Ihren Lasten / Zu Ihren Gunsten", trailing minus', () => {
  const r = parseStatement([page([
    [30, ['Angaben zu den Umsätzen', 50], ['Valuta', 300], ['Zu Ihren Lasten', 450, R], ['Zu Ihren Gunsten', 550, R]],
    [14, ['Alter Kontostand vom 31.12.2025', 50], ['100,00', 550, R]],
    [14, ['Buchungsdatum: 05.01.2026', 50]],
    [14, ['Miete', 50], ['05.01', 300], ['60,00-', 450, R]],
    [14, ['Neuer Kontostand vom 31.01.2026', 50], ['40,00', 550, R]],
  ])]);
  check(r, [-6000], ['2026-01-05']);
});

test('Overdrawn opening and closing balances', () => {
  const r = parseStatement([page([
    [30, ['Date', 50], ['Libellé', 110], ['Débit', 450, R], ['Crédit', 530, R]],
    [14, ['SOLDE DEBITEUR AU 31/12/2025', 110], ['50,00', 450, R]],
    [14, ['03/01/2026', 50], ['CB', 110], ['10,00', 450, R]],
    [14, ['SOLDE DEBITEUR AU 31/01/2026', 110], ['60,00', 450, R]],
  ])]);
  check(r, [-1000], ['2026-01-03']);
});

test('Spain and Italy headers', () => {
  const es = parseStatement([page([
    [30, ['Fecha', 50], ['Concepto', 110], ['Importe', 450, R], ['Saldo', 550, R]],
    [14, ['Saldo anterior', 110], ['100,00', 550, R]],
    [14, ['02/01/2026', 50], ['Compra', 110], ['-20,00', 450, R], ['80,00', 550, R]],
    [14, ['Saldo final', 110], ['80,00', 550, R]],
  ])]);
  check(es, [-2000], ['2026-01-02']);
  const it = parseStatement([page([
    [30, ['Data', 50], ['Valuta', 110], ['Descrizione', 170], ['Dare', 450, R], ['Avere', 550, R]],
    [14, ['Saldo iniziale', 170], ['100,00', 550, R]],
    [14, ['02/01/2026', 50], ['03/01/2026', 110], ['Bonifico', 170], ['20,00', 450, R]],
    [14, ['Saldo finale', 170], ['80,00', 550, R]],
  ])]);
  check(it, [-2000], ['2026-01-02']);
});
