import { test } from 'node:test';
import assert from 'node:assert/strict';
import { crc32 } from 'node:zlib';
import { toXLSX } from '../web/xlsx.js';
import { toCSV } from '../web/parser.js';

/** Reads back a stored zip through its central directory: { name: text }, checking every CRC. */
function unzip(buf) {
  const v = Buffer.from(buf), end = v.length - 22, files = {};
  assert.equal(v.readUInt32LE(end), 0x06054b50);
  let p = v.readUInt32LE(end + 16);
  for (let i = 0; i < v.readUInt16LE(end + 10); i++) {
    const crc = v.readUInt32LE(p + 16), size = v.readUInt32LE(p + 24), nameLen = v.readUInt16LE(p + 28), at = v.readUInt32LE(p + 42);
    const name = v.toString('utf8', p + 46, p + 46 + nameLen);
    const data = v.subarray(at + 30 + nameLen, at + 30 + nameLen + size);
    assert.equal(crc32(data), crc, name);
    files[name] = data.toString('utf8');
    p += 46 + nameLen;
  }
  return files;
}

test('XLSX: valid archive, real dates and numbers, text is escaped and never a formula', () => {
  const files = unzip(toXLSX({ transactions: [
    { date: '2026-01-02', valueDate: '', description: '=1+1 <A&B> café', amount: -8990, balance: 0 },
    { date: '2026-01-03', valueDate: '2026-01-04', description: 'x', amount: 5, balance: null },
  ] }));
  const sheet = files['xl/worksheets/sheet1.xml'];
  assert.ok(sheet.includes('<c s="1"><v>46024</v></c><c/>')); // 2026-01-02 in Excel days, no value date
  assert.ok(sheet.includes('=1+1 &lt;A&amp;B&gt; café</t>') && !sheet.includes('<f>'));
  assert.ok(sheet.includes('<c s="2"><v>-89.9</v></c><c s="2"><v>89.9</v></c><c/><c s="2"><v>0</v></c>'));
  assert.ok(sheet.includes('<c s="2"><v>0.05</v></c>'));
});
test('A merged file says which statement each row comes from, next to the account when there is one', () => {
  const row = (file, account) => ({ date: '2026-01-05', valueDate: '', description: 'A', amount: 100, balance: null, file, account });
  assert.match(toCSV({ transactions: [row('jan.pdf'), row('=feb.pdf')] }), /Balance,Statement\r\n.*,jan\.pdf\r\n.*,'=feb\.pdf\r\n$/);
  assert.match(toCSV({ transactions: [row('jan.pdf', 2)] }), /Account,Statement\r\n.*,2,jan\.pdf\r\n$/);
  const sheet = unzip(toXLSX({ transactions: [row('a&b.pdf')] }))['xl/worksheets/sheet1.xml'];
  assert.ok(String(sheet).includes('>Statement<') && String(sheet).includes('>a&amp;b.pdf<'));
});
