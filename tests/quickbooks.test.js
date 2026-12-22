import { test } from 'node:test';
import assert from 'node:assert/strict';
import { toQuickBooks } from '../web/parser.js';

const row = (date, description, amount, extra) => ({ date, description, amount, balance: null, ...extra });

test('QuickBooks: three columns, signed amounts, dates in the order of the statement, no live formula', () => {
  const transactions = [row('2026-04-03', 'SHOP, "MAIN" ST', -123456), row('2026-04-15', '=1+1', 5)];
  assert.deepEqual(toQuickBooks({ transactions, dateOrder: 'MDY' }), [{ suffix: '', data: 'Date,Description,Amount\r\n04/03/2026,"SHOP, ""MAIN"" ST",-1234.56\r\n04/15/2026,\'=1+1,0.05\r\n' }]);
  assert.match(toQuickBooks({ transactions, dateOrder: 'DMY' })[0].data, /\r\n03\/04\/2026,/);
});
test('QuickBooks: never over 1,000 lines or 350 KB, no row lost, one file per account', () => {
  const many = Array.from({ length: 2100 }, (_, i) => row('2026-04-03', 'É'.repeat(400), i + 1, { account: i < 2000 ? 1 : 2 }));
  const files = toQuickBooks({ transactions: many, dateOrder: 'DMY' });
  assert.deepEqual(files.map(f => f.suffix), ['-account-1-part-1', '-account-1-part-2', '-account-1-part-3', '-account-2']);
  const lines = files.map(f => f.data.trimEnd().split('\r\n').length);
  assert.ok(Math.max(...lines) <= 1000);
  assert.equal(lines.reduce((a, b) => a + b, 0) - files.length, 2100);
  for (const f of files) assert.ok(Buffer.byteLength(f.data) <= 350 * 1024);
});
