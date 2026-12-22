import { test } from 'node:test';
import assert from 'node:assert/strict';
import { linkStatements } from '../web/parser.js';

const month = (name, date, opening, amount, extra) => ({ name, result: { opening, closing: opening + amount, transactions: [{ date, amount, description: 'X', balance: null }], ...extra } });
const jan = month('jan', '2026-01-10', 100, 50), feb = month('feb', '2026-02-10', 150, -30), mar = month('mar', '2026-03-10', 120, 5);

test('Months in any order follow each other', () => assert.deepEqual(linkStatements([mar, jan, feb]), { linked: true, breaks: [], copies: [] }));
test('A missing month is named', () => assert.deepEqual(linkStatements([jan, mar]), { linked: false, breaks: [{ name: 'mar', opening: 120 }], copies: [] }));
test('The same statement twice is named, and does not hide the series', () => {
  assert.deepEqual(linkStatements([jan, { ...jan, name: 'jan (1)' }, feb]), { linked: true, breaks: [], copies: [['jan (1)', 'jan']] });
});
test('Two accounts mixed together give one note, not one per month', () => {
  const other = [month('a', '2026-01-11', 9000, 1), month('b', '2026-02-11', 9001, 1), month('c', '2026-03-11', 9002, 1)];
  assert.deepEqual(linkStatements([jan, feb, mar, ...other]).breaks, [{ name: 'a', opening: 9000 }]);
});
test('Running balances stand in for missing opening and closing balances', () => {
  const r = (date, amount, balance) => ({ opening: null, closing: null, transactions: [{ date, amount, balance, description: '' }] });
  assert.equal(linkStatements([{ name: '1', result: r('2026-01-10', 50, 150) }, { name: '2', result: r('2026-02-10', -30, 120) }]).linked, true);
});
test('No claim when one statement shows no balance, or there is only one', () => {
  assert.equal(linkStatements([jan]).linked, false);
  const none = { name: 'x', result: { opening: null, closing: null, transactions: [{ date: '2026-02-02', amount: 1, balance: null, description: '' }] } };
  assert.equal(linkStatements([jan, feb, none]).linked, false);
});
