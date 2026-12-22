// Minimal .xlsx writer: one sheet, real dates and numbers, no dependency. An .xlsx is a zip of XML files (stored, not compressed).
const enc = new TextEncoder();
const CRC = Uint32Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1; return n; });
const crc32 = b => { let c = -1; for (const x of b) c = CRC[(c ^ x) & 255] ^ (c >>> 8); return ~c >>> 0; };

function zip(files) {
  const parts = [], central = [];
  let pos = 0;
  const push = (list, b) => { list.push(b); return b.length; };
  const header = (sig, fields) => {
    const v = new DataView(new ArrayBuffer(4 + fields.reduce((n, f) => n + f[0], 0)));
    v.setUint32(0, sig, true);
    let o = 4;
    for (const [size, val] of fields) { size === 4 ? v.setUint32(o, val, true) : v.setUint16(o, val, true); o += size; }
    return new Uint8Array(v.buffer);
  };
  for (const [name, text] of files) {
    const n = enc.encode(name), data = enc.encode(text), start = pos;
    // version, flags, method (0 = stored), time, date (1980-01-01), crc, sizes, name length, extra length
    const common = [[2, 20], [2, 0], [2, 0], [2, 0], [2, 33], [4, crc32(data)], [4, data.length], [4, data.length], [2, n.length], [2, 0]];
    pos += push(parts, header(0x04034b50, common)) + push(parts, n) + push(parts, data);
    central.push(header(0x02014b50, [[2, 20], ...common, [2, 0], [2, 0], [2, 0], [4, 0], [4, start]]), n);
  }
  const size = central.reduce((s, b) => s + b.length, 0);
  const all = [...parts, ...central, header(0x06054b50, [[2, 0], [2, 0], [2, files.length], [2, files.length], [4, size], [4, pos], [2, 0]])];
  const out = new Uint8Array(all.reduce((s, b) => s + b.length, 0));
  let o = 0;
  for (const b of all) { out.set(b, o); o += b.length; }
  return out;
}

const xml = s => String(s).replace(/[\x00-\x08\x0b\x0c\x0e-\x1f\ufffe\uffff]/g, '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const HEAD = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
const NS = 'http://schemas.openxmlformats.org/';
const text = s => `<c t="inlineStr"><is><t xml:space="preserve">${xml(s)}</t></is></c>`; // text cells never run as formulas
const money = c => (c == null ? '<c/>' : `<c s="2"><v>${c / 100}</v></c>`);
const date = iso => (iso ? `<c s="1"><v>${Date.parse(iso) / 864e5 + 25569}</v></c>` : '<c/>'); // Excel day number

/** result.transactions -> .xlsx bytes (Uint8Array), same columns as the CSV. */
export function toXLSX(result) {
  const row = cells => `<row>${cells.join('')}</row>`;
  const accounts = result.transactions.some(t => t.account), files = result.transactions.some(t => t.file);
  const rows = [
    row(['Date', 'Value date', 'Description', 'Amount', 'Debit', 'Credit', 'Balance', ...(accounts ? ['Account'] : []), ...(files ? ['Statement'] : [])].map(text)),
    ...result.transactions.map(t => row([date(t.date), date(t.valueDate), text(t.description), money(t.amount),
      money(t.amount < 0 ? -t.amount : null), money(t.amount > 0 ? t.amount : null), money(t.balance), ...(accounts ? [text(t.account ?? '')] : []), ...(files ? [text(t.file)] : [])])),
  ];
  const widths = [12, 12, 50, 13, 13, 13, 13].map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join('');
  return zip([
    ['[Content_Types].xml', `${HEAD}<Types xmlns="${NS}package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>`],
    ['_rels/.rels', `${HEAD}<Relationships xmlns="${NS}package/2006/relationships"><Relationship Id="rId1" Type="${NS}officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`],
    ['xl/workbook.xml', `${HEAD}<workbook xmlns="${NS}spreadsheetml/2006/main" xmlns:r="${NS}officeDocument/2006/relationships"><sheets><sheet name="Transactions" sheetId="1" r:id="rId1"/></sheets></workbook>`],
    ['xl/_rels/workbook.xml.rels', `${HEAD}<Relationships xmlns="${NS}package/2006/relationships"><Relationship Id="rId1" Type="${NS}officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="${NS}officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`],
    // cell styles: 0 = default, 1 = date (built-in 14, follows the user's locale), 2 = amount (built-in 4)
    ['xl/styles.xml', `${HEAD}<styleSheet xmlns="${NS}spreadsheetml/2006/main"><fonts count="1"><font><sz val="11"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border/></borders><cellStyleXfs count="1"><xf/></cellStyleXfs><cellXfs count="3"><xf/><xf numFmtId="14" applyNumberFormat="1"/><xf numFmtId="4" applyNumberFormat="1"/></cellXfs></styleSheet>`],
    ['xl/worksheets/sheet1.xml', `${HEAD}<worksheet xmlns="${NS}spreadsheetml/2006/main"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols>${widths}</cols><sheetData>${rows.join('')}</sheetData></worksheet>`],
  ]);
}
