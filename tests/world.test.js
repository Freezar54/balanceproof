// Made-up statements in the layouts used outside Europe and the US. No real bank data.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { currencyOf } from '../web/ofx.js';
import { pages } from '../tools/build-pages.mjs';
import { parseStatement, parseAmount, matchDate } from '../web/parser.js';

const R = 'right';
/** rows: [gap above, [text, x, 'right'?]...] -> one page of positioned text, 5 points per character. */
const page = rows => { let y = 800; return rows.flatMap(([gap, ...cells]) => { y -= gap; return cells.map(([str, x, side]) => ({ str, x: side ? x - str.length * 5 : x, y, w: str.length * 5 })); }); };
const read = (head, rows) => parseStatement([page([[20, ...head], ...rows.map(r => [14, ...r])])]);
const same = (r, amounts, dates, status = 'verified') => {
  assert.deepEqual(r.transactions.map(t => t.amount), amounts);
  assert.deepEqual(r.transactions.map(t => t.date), dates);
  assert.equal(r.check.status, status);
};

test('India: Withdrawal Amt. / Deposit Amt. / Closing Balance, lakh grouping, two-digit years', () => {
  const r = read([['Date', 30], ['Narration', 90], ['Chq./Ref.No.', 230], ['Value Dt', 310], ['Withdrawal Amt.', 430, R], ['Deposit Amt.', 505, R], ['Closing Balance', 590, R]], [
    [['01/04/26', 30], ['UPI-GROCERY STORE', 90], ['0000609112345678', 230], ['01/04/26', 310], ['1,250.00', 430, R], ['1,48,750.00', 590, R]],
    [['15/04/26', 30], ['NEFT CR-ACME LTD', 90], ['N105260012345', 230], ['15/04/26', 310], ['2,00,000.00', 505, R], ['3,48,750.00', 590, R]],
    [['28/04/26', 30], ['RENT', 90], ['0000609198765432', 230], ['28/04/26', 310], ['25,000.50', 430, R], ['3,23,749.50', 590, R]],
  ]);
  same(r, [-125000, 20000000, -2500050], ['2026-04-01', '2026-04-15', '2026-04-28'], 'verified-running');
});
test('India: columns that touch each other are still told apart', () => {
  const r = read([['Date', 30], ['Narration', 90], ['Chq./Ref.No.', 200], ['Value Dt', 281], ['Withdrawal Amt.', 420, R], ['Deposit Amt.', 481, R], ['Closing Balance', 557, R]], [
    [['01/04/26', 30], ['UPI-STORE', 90], ['0000609112345678', 200], ['01/04/26', 280], ['1,250.00', 420, R], ['1,48,750.00', 557, R]],
    [['15/04/26', 30], ['ACME LTD', 90], ['0000609112345679', 200], ['16/04/26', 280], ['50,000.00', 481, R], ['1,98,750.00', 557, R]],
  ]);
  same(r, [-125000, 5000000], ['2026-04-01', '2026-04-15'], 'verified-running');
  assert.equal(r.transactions[1].valueDate, '2026-04-16');
});
test('India: Txn Date as 15-Apr-2026, one amount with a separate DR/CR column', () => {
  const r = read([['Txn Date', 30], ['Particulars', 110], ['Amount (INR)', 380, R], ['Dr/Cr', 410], ['Balance (INR)', 560, R]], [
    [['Opening Balance', 110], ['10,000.00', 560, R]],
    [['02-Apr-2026', 30], ['ATM WDL', 110], ['500.00', 380, R], ['DR', 410], ['9,500.00', 560, R]],
    [['15-Apr-2026', 30], ['SALARY', 110], ['52,000.00', 380, R], ['CR', 410], ['61,500.00', 560, R]],
    [['Closing Balance', 110], ['61,500.00', 560, R]],
  ]);
  same(r, [-50000, 5200000], ['2026-04-02', '2026-04-15']);
});
test('Brazil: Valor with D/C, daily balance lines are not transactions', () => {
  const r = read([['Data', 30], ['Histórico', 100], ['Documento', 280], ['Valor R$', 430, R], ['Saldo R$', 560, R]], [
    [['SALDO ANTERIOR', 100], ['1.000,00 C', 560, R]],
    [['05/01/2026', 30], ['PIX RECEBIDO', 100], ['123456', 280], ['2.500,00 C', 430, R]],
    [['05/01/2026', 30], ['PAGAMENTO BOLETO', 100], ['123457', 280], ['300,10 D', 430, R]],
    [['05/01/2026', 30], ['SALDO DO DIA', 100], ['3.199,90 C', 560, R]],
    [['20/01/2026', 30], ['TARIFA', 100], ['123458', 280], ['19,90 D', 430, R], ['3.180,00 C', 560, R]],
    [['SALDO FINAL', 100], ['3.180,00 C', 560, R]],
  ]);
  same(r, [250000, -30010, -1990], ['2026-01-05', '2026-01-05', '2026-01-20']);
});
test('Mexico: Retiros / Depósitos, "05 ENE" dates, $ amounts', () => {
  const r = read([['Fecha', 30], ['Concepto', 100], ['Retiros', 380, R], ['Depósitos', 470, R], ['Saldo', 560, R]], [
    [['Saldo inicial al 31 de diciembre de 2025', 100], ['$5,000.00', 560, R]],
    [['05 ENE', 30], ['SPEI RECIBIDO', 100], ['$12,500.00', 470, R], ['$17,500.00', 560, R]],
    [['16 ENE', 30], ['COMPRA TIENDA', 100], ['$1,250.75', 380, R], ['$16,249.25', 560, R]],
    [['Saldo final al 31 de enero de 2026', 100], ['$16,249.25', 560, R]],
  ]);
  same(r, [1250000, -125075], ['2026-01-05', '2026-01-16']);
});
test('Spain keeps "Valor" as the value date', () => {
  const r = read([['Fecha', 30], ['Valor', 90], ['Concepto', 150], ['Importe', 430, R], ['Saldo', 560, R]], [
    [['Saldo anterior', 150], ['100,00', 560, R]],
    [['14/01/2026', 30], ['15/01/2026', 90], ['RECIBO LUZ', 150], ['-40,00', 430, R], ['60,00', 560, R]],
  ]);
  same(r, [-4000], ['2026-01-14'], 'verified-running');
  assert.equal(r.transactions[0].valueDate, '2026-01-15');
});
test('Australia and Canada: Withdrawals ($) / Deposits ($) / Balance ($), "02 Jan" dates', () => {
  const r = read([['Date', 30], ['Transaction Details', 100], ['Withdrawals ($)', 380, R], ['Deposits ($)', 470, R], ['Balance ($)', 560, R]], [
    [['2026', 30]],
    [['Balance brought forward', 100], ['250.00', 560, R]],
    [['02 Jan', 30], ['EFTPOS', 100], ['25.00', 380, R], ['225.00', 560, R]],
    [['19 Jan', 30], ['PAY', 100], ['1,900.00', 470, R], ['2,125.00', 560, R]],
    [['Balance carried forward', 100], ['2,125.00', 560, R]],
  ]);
  assert.deepEqual([r.transactions.map(t => t.amount), r.check.status], [[-2500, 190000], 'verified']);
});
test('South Africa: only money in is marked Cr, year first dates', () => {
  const r = read([['Date', 30], ['Description', 110], ['Amount', 430, R], ['Balance', 560, R]], [
    [['Opening Balance', 110], ['1 000.00Cr', 560, R]],
    [['2026/01/05', 30], ['FUEL', 110], ['350.00', 430, R], ['650.00Cr', 560, R]],
    [['2026/01/25', 30], ['SALARY', 110], ['15 000.00Cr', 430, R], ['15 650.00Cr', 560, R]],
    [['Closing Balance', 110], ['15 650.00Cr', 560, R]],
  ]);
  same(r, [-35000, 1500000], ['2026-01-05', '2026-01-25']);
});
test('Poland, Sweden, Turkey, Indonesia: local column names', () => {
  same(read([['Data operacji', 30], ['Opis', 120], ['Kwota', 430, R], ['Saldo po operacji', 560, R]], [
    [['Saldo początkowe', 120], ['1 000,00 PLN', 560, R]], [['2026-01-14', 30], ['BIEDRONKA', 120], ['-45,50 PLN', 430, R], ['954,50 PLN', 560, R]], [['Saldo końcowe', 120], ['954,50 PLN', 560, R]],
  ]), [-4550], ['2026-01-14']);
  same(read([['Bokföringsdag', 30], ['Text', 120], ['Belopp', 430, R], ['Saldo', 560, R]], [
    [['Ingående saldo', 120], ['500,00', 560, R]], [['2026-01-14', 30], ['ICA', 120], ['-100,00', 430, R], ['400,00', 560, R]], [['Utgående saldo', 120], ['400,00', 560, R]],
  ]), [-10000], ['2026-01-14']);
  same(read([['Tarih', 30], ['Açıklama', 120], ['Tutar', 430, R], ['Bakiye', 560, R]], [
    [['14.01.2026', 30], ['MARKET', 120], ['-100,00 TL', 430, R], ['400,00 TL', 560, R]], [['15.01.2026', 30], ['HAVALE', 120], ['1.250,00 TL', 430, R], ['1.650,00 TL', 560, R]],
  ]), [-10000, 125000], ['2026-01-14', '2026-01-15'], 'verified-running');
  same(read([['Tanggal', 30], ['Keterangan', 120], ['Mutasi', 430, R], ['Saldo', 560, R]], [
    [['Saldo awal', 120], ['5,000,000.00', 560, R]], [['14/01/2026', 30], ['TRSF E-BANKING', 120], ['250,000.00 DB', 430, R], ['4,750,000.00', 560, R]], [['Saldo akhir', 120], ['4,750,000.00', 560, R]],
  ]), [-25000000], ['2026-01-14']);
});
test('Currencies without cents: whole amounts are read, and still checked', () => {
  const chile = close => read([['Fecha', 30], ['Descripción', 110], ['N° Doc', 300], ['Cargos', 380, R], ['Abonos', 470, R], ['Saldo', 560, R]], [
    [['Saldo inicial', 110], ['$1.500.000', 560, R]],
    [['14/01/2026', 30], ['COMPRA', 110], ['4412', 300], ['$990', 380, R], ['$1.499.010', 560, R]],
    [['15/01/2026', 30], ['SUELDO', 110], ['4413', 300], ['$850.000', 470, R], ['$2.349.010', 560, R]],
    [['Saldo final', 110], [close, 560, R]],
  ]);
  same(chile('$2.349.010'), [-99000, 85000000], ['2026-01-14', '2026-01-15']);
  assert.ok(!chile('$2.349.011').check.status.startsWith('verified'));
});
test('Amounts and dates written around the world', () => {
  for (const [s, cents, sign] of [['₹1,23,456.78', 12345678, 0], ['R$ 1.234,56', 123456, 0], ['-R$ 50,00', 5000, -1], ['AED 1,000.00', 100000, 0], ['RM 45.10', 4510, 0], ['HK$45.10', 4510, 0], ['1.234,56 zł', 123456, 0], ['1 234,56 kr', 123456, 0], ['250.00 DB', 25000, -1], ['250,00 D', 25000, -1], ['250,00 C', 25000, 1], ['Rs. 99.00', 9900, 0]]) assert.deepEqual(parseAmount(s), { cents, sign }, s);
  for (const s of ['15-Apr-2026', '15-Apr-26 UPI', '15/abr/2026', '15 de abril de 2026', '15 abril 2026', '2026/04/15', '2026.04.15', 'April 15, 2026']) { const d = matchDate(s); assert.deepEqual(d && [d.a, d.b, d.y], [15, 4, 2026], s); }
  for (const s of ['ABC 12.34', '12-34-56 7.00', '2026']) assert.equal(parseAmount(s), null, s);
});
test('Currency of the statement, from symbols or codes, words in descriptions ignored', () => {
  const of = (...str) => currencyOf([str.map(s => ({ str: s }))], 'DMY');
  assert.deepEqual([of('R$ 10,00', 'PIX'), of('₹1,00,000.00'), of('Valor R$', '10,00 D'), of('Statement of account (INR)'), of('12,00 zł'), of('$5.00', 'PEN SHOP'), of('$5.00', 'MXN'), of('RM 5.00')],
    ['BRL', 'INR', 'BRL', 'INR', 'PLN', 'USD', 'MXN', 'MYR']);
});
test('Home pages match their template: run "npm run build" after a change', () => {
  for (const [file, html] of Object.entries(pages())) assert.equal(readFileSync(new URL('../web/' + file, import.meta.url), 'utf8').replace(/\r\n/g, '\n'), html, file);
});
