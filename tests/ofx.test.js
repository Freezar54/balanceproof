import { test } from 'node:test';
import assert from 'node:assert/strict';
import { toOFX, currencyOf } from '../web/ofx.js';

const row = (date, description, amount, extra) => ({ date, description, amount, balance: null, ...extra });
const text = f => Buffer.from(f.data).toString('latin1');
const ids = s => [...s.matchAll(/<FITID>(.+)\r/g)].map(m => m[1]);
const one = (transactions, rest) => text(toOFX({ transactions, closing: 100, check: {}, ...rest }, { name: 'relevé janvier', currency: 'EUR' })[0]);

test('OFX: amounts, dates, balance, escaped text in Latin-1, long text kept in the memo', () => {
  const long = 'VIREMENT DE CAFÉ <A&B> POUR LA FACTURE 2026-001';
  const s = one([row('2026-01-05', long, -5), row('2026-01-02', 'Œuvre 12 €', 123456)]);
  assert.match(s, /<TRNTYPE>DEBIT\r\n<DTPOSTED>20260105\r\n<TRNAMT>-0\.05\r\n/);
  assert.match(s, /<TRNAMT>1234\.56\r\n.*\r\n<NAME>OEuvre 12 EUR\r\n<\/STMTTRN>/);
  assert.ok(s.includes('<MEMO>VIREMENT DE CAFÉ &lt;A&amp;B&gt; POUR LA FACTURE 2026-001\r\n'));
  assert.match(s, /<DTSTART>20260102\r\n<DTEND>20260105\r\n/);
  assert.match(s, /<BALAMT>1\.00\r\n<DTASOF>20260105/);
  assert.match(s, /<ACCTID>RELEVEJANVIER\r/);
});
test('OFX: ids are unique in a file and stable across overlapping statements', () => {
  const a = row('2026-01-05', 'CAFE', -250), b = row('2026-01-06', 'PAIN', -120);
  const first = ids(one([a, a, b])), second = ids(one([b, row('2026-01-09', 'CAFE', -250)]));
  assert.equal(new Set(first).size, 3);
  assert.equal(second[0], first[2]);
  assert.ok(!first.includes(second[1]));
});
test('OFX: one file per account with its own balance; a merged file claims no balance', () => {
  const rows = [row('2026-01-05', 'A', -1000, { account: 1 }), row('2026-01-17', 'B', 2500, { account: 2 })];
  const files = toOFX({ transactions: rows, closing: 61500, closings: [9000, 52500], check: {} }, { name: 'x', currency: 'EUR' });
  assert.deepEqual(files.map(f => f.suffix), ['-account-1', '-account-2']);
  assert.deepEqual(files.map(f => /<BALAMT>(.+)\r/.exec(text(f))[1]), ['90.00', '525.00']);
  assert.ok(!text(toOFX({ transactions: [row('2026-01-05', 'A', 1, { balance: 5 })] }, { name: 'm', currency: 'EUR' })[0]).includes('LEDGERBAL'));
});
test('OFX: a credit card is written as a card, and every tag that is opened is closed', () => {
  const rows = [row('2026-03-15', 'SHOP', -12050)], card = one(rows, { card: true, closing: -32050 }), bank = one(rows);
  assert.match(card, /<CREDITCARDMSGSRSV1>\r\n<CCSTMTTRNRS>[^]+<CCSTMTRS>\r\n<CURDEF>EUR\r\n<CCACCTFROM>\r\n<ACCTID>RELEVEJANVIER\r\n<\/CCACCTFROM>[^]+<BALAMT>-320\.50/);
  assert.ok(!/BANKID|ACCTTYPE|<STMTRS/.test(card));
  assert.match(bank, /<BANKMSGSRSV1>[^]+<BANKACCTFROM>\r\n<BANKID>000000000\r\n<ACCTID>RELEVEJANVIER\r\n<ACCTTYPE>CHECKING\r\n<\/BANKACCTFROM>/);
  for (const s of [card, bank]) {
    const open = [];
    for (const [, end, tag, value] of s.matchAll(/<(\/?)([A-Z0-9]+)>([^\r]*)/g)) if (end) assert.equal(open.pop(), tag); else if (!value) open.push(tag);
    assert.deepEqual(open, []);
  }
});
test('Currency: code first, then symbol, then the date style', () => {
  const p = (...s) => [s.map(str => ({ str }))];
  assert.equal(currencyOf(p('$5.00', '$6.00', 'All amounts in CAD')), 'CAD');
  assert.equal(currencyOf(p('£5.00', '£1.00', '$3')), 'GBP');
  assert.equal(currencyOf(p('5,00'), 'DMY'), 'EUR');
  assert.equal(currencyOf(p('5.00'), 'MDY'), 'USD');
});
