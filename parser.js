// BalanceProof core: turns positioned PDF text into bank transactions and checks the balances.
// Pure functions, no DOM: the same file runs in the browser and in Node tests.
// Money is kept in integer cents to avoid float drift.

export const norm = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();

const MONTHS = {
  jan: 1, janv: 1, january: 1, janvier: 1, januar: 1, jaenner: 1, gen: 1, ene: 1,
  feb: 2, fev: 2, fevr: 2, february: 2, fevrier: 2, februar: 2, febr: 2,
  mar: 3, mars: 3, march: 3, marz: 3, maerz: 3, mrz: 3,
  apr: 4, avr: 4, april: 4, avril: 4, abr: 4,
  may: 5, mai: 5, mag: 5,
  jun: 6, juin: 6, june: 6, juni: 6, giu: 6,
  jul: 7, juil: 7, july: 7, juillet: 7, juli: 7, lug: 7,
  aug: 8, aout: 8, august: 8, ago: 8,
  sep: 9, sept: 9, september: 9, septembre: 9, set: 9,
  oct: 10, okt: 10, october: 10, octobre: 10, oktober: 10, ott: 10,
  nov: 11, november: 11, novembre: 11,
  dec: 12, dez: 12, december: 12, decembre: 12, dezember: 12, dic: 12,
};

// ---------- amounts ----------
const NUM = String.raw`\d{1,3}(?:[ .,'\u00a0\u202f]\d{3})+[.,]\d{2}|\d+[.,]\d{2}`;
const CUR = String.raw`(?:€|\$|£|EUR|USD|CHF|GBP)`;
const AMOUNT_RE = new RegExp(String.raw`^\(?([-+\u2212])?\s*${CUR}?\s*([-+\u2212])?\s*(${NUM})\s*${CUR}?\s*\)?\s*([-+\u2212]|CR|DR|Cr|Dr|cr|dr|S|H)?$`);

/** Parse "1 234,56", "-1,234.56", "(12.00)", "45.10 DR"... -> { cents, sign } with sign -1/0/+1 from the text only. */
export function parseAmount(text) {
  const t = text.replace(/[\u00a0\u202f]/g, ' ').trim();
  const m = AMOUNT_RE.exec(t);
  if (!m) return null;
  const [, s1, s2, num, suf = ''] = m;
  const cents = parseInt(num.replace(/\D/g, ''), 10); // regex guarantees exactly 2 decimals
  const minus = [s1, s2, suf].some(s => s === '-' || s === '\u2212') || /^dr$/i.test(suf) || suf === 'S' || (t.startsWith('(') && t.endsWith(')'));
  const plus = [s1, s2, suf].some(s => s === '+') || /^cr$/i.test(suf) || suf === 'H';
  return { cents, sign: minus ? -1 : plus ? 1 : 0 };
}

// ---------- dates ----------
const DATE_ISO = /^(\d{4})-(\d{2})-(\d{2})(?!\d)/;
const DATE_NUM = /^(\d{1,2})[./-](\d{1,2})(?:[./-](\d{4}|\d{2}))?(?![\d.,])/;
const DATE_DMON = /^(\d{1,2})\.?\s*([A-Za-zÀ-ÿ]{3,9})\.?(?:\s+(\d{4}))?(?![A-Za-zÀ-ÿ\d])/;
const DATE_MOND = /^([A-Za-zÀ-ÿ]{3,9})\.?\s+(\d{1,2})(?:,?\s+(\d{4}))?(?!\d)/;

const year4 = y => (y == null ? null : y.length === 2 ? 2000 + +y : +y);

/** Date at the start of text. Numeric d/m order is resolved later: returns {a, b, y, numeric, len}. */
export function matchDate(text) {
  let m;
  if ((m = DATE_ISO.exec(text))) return { a: +m[3], b: +m[2], y: +m[1], numeric: false, len: m[0].length };
  if ((m = DATE_NUM.exec(text))) {
    const a = +m[1], b = +m[2];
    const ok = (a >= 1 && a <= 31 && b >= 1 && b <= 12) || (b >= 1 && b <= 31 && a >= 1 && a <= 12);
    return ok ? { a, b, y: year4(m[3]), numeric: true, len: m[0].length } : null;
  }
  if ((m = DATE_DMON.exec(text))) {
    const mon = MONTHS[norm(m[2])];
    if (mon && +m[1] >= 1 && +m[1] <= 31) return { a: +m[1], b: mon, y: year4(m[3]), numeric: false, len: m[0].length };
  }
  if ((m = DATE_MOND.exec(text))) {
    const mon = MONTHS[norm(m[1])];
    if (mon && +m[2] >= 1 && +m[2] <= 31) return { a: +m[2], b: mon, y: year4(m[3]), numeric: false, len: m[0].length };
  }
  return null;
}

// ---------- layout ----------
/** pages: [[{str, x, y, w}]] (pdf.js coordinates, y grows upward) -> lines top to bottom. */
export function buildLines(pages) {
  const lines = [];
  pages.forEach((items, page) => {
    const rows = [];
    for (const it of items) {
      if (!it.str || !it.str.trim()) continue;
      let row = rows.find(r => Math.abs(r.y - it.y) <= 2.5);
      if (!row) rows.push((row = { y: it.y, page, cells: [] }));
      row.cells.push({ text: it.str.trim(), x: it.x, x2: it.x + (it.w || 0) });
    }
    rows.sort((a, b) => b.y - a.y);
    for (const r of rows) {
      r.cells.sort((a, b) => a.x - b.x);
      // glue fragments of one word/number that the PDF wrote as separate pieces
      const merged = [];
      for (const c of r.cells) {
        const last = merged[merged.length - 1];
        if (last && c.x - last.x2 < 1.5) { last.text += (c.x - last.x2 > 0.4 ? ' ' : '') + c.text; last.x2 = c.x2; }
        else merged.push({ ...c });
      }
      r.cells = merged;
      r.text = merged.map(c => c.text).join(' ');
      lines.push(r);
    }
  });
  return lines;
}

const COLS = {
  date: ['date', 'datum', 'buchungstag', 'buchung', 'date operation', 'date de l operation', 'fecha', 'data', 'posting date', 'transaction date', 'boekdatum'],
  value: ['valeur', 'date valeur', 'date de valeur', 'value date', 'valuta', 'wert', 'wertstellung', 'val'],
  debit: ['debit', 'debits', 'withdrawal', 'withdrawals', 'paid out', 'money out', 'payments', 'soll', 'belastung', 'afschrijving', 'retrait', 'retraits', 'addebiti', 'uscite', 'cargo', 'cargos'],
  credit: ['credit', 'credits', 'deposit', 'deposits', 'paid in', 'money in', 'haben', 'gutschrift', 'bijschrijving', 'versement', 'versements', 'accrediti', 'entrate', 'abono', 'abonos'],
  amount: ['amount', 'montant', 'betrag', 'bedrag', 'importo', 'importe', 'umsatz'],
  balance: ['balance', 'solde', 'saldo', 'kontostand'],
};
const cleanHeader = t => norm(t).replace(/\(.*?\)/g, '').replace(/\b(eur|usd|gbp|chf|in)\b|[€$£:.'*]/g, ' ').replace(/\s+/g, ' ').trim();
const colOf = t => { const c = cleanHeader(t); return Object.keys(COLS).find(k => COLS[k].includes(c)) || null; };

function headerCols(line) {
  const cols = line.cells.map(c => ({ kind: colOf(c.text), x: c.x, x2: c.x2 })).filter(c => c.kind);
  const money = cols.filter(c => ['debit', 'credit', 'amount'].includes(c.kind)).length;
  return money >= 1 && cols.length >= 2 ? cols : null;
}

function nearestCol(cols, cell) {
  let best = null, bestD = Infinity;
  for (const c of cols) {
    const gap = Math.max(0, c.x - cell.x2, cell.x - c.x2);
    const d = gap * 1000 + Math.abs((c.x + c.x2) / 2 - (cell.x + cell.x2) / 2);
    if (d < bestD) { bestD = d; best = c; }
  }
  return best;
}

const OPENING = ['opening balance', 'previous balance', 'beginning balance', 'starting balance', 'balance brought forward', 'brought forward', 'solde precedent', 'ancien solde', 'solde initial', 'solde de debut', 'anfangssaldo', 'alter kontostand', 'alter saldo', 'saldo alt', 'vorheriger kontostand', 'beginsaldo', 'oud saldo', 'saldo iniziale', 'saldo inicial', 'saldo anterior'];
const CLOSING = ['closing balance', 'ending balance', 'new balance', 'final balance', 'nouveau solde', 'solde final', 'solde de fin', 'endsaldo', 'neuer kontostand', 'neuer saldo', 'saldo neu', 'eindsaldo', 'nieuw saldo', 'saldo finale', 'saldo final'];
const balanceKind = n => (OPENING.some(k => n.includes(k)) ? 'open' : CLOSING.some(k => n.includes(k)) ? 'close' : null);

// ---------- main ----------
/**
 * pages: [[{str, x, y, w}]]. options.dateOrder: 'auto' | 'DMY' | 'MDY'.
 * Returns { transactions, opening, closing, totals, check, warnings, dateOrder }.
 */
export function parseStatement(pages, options = {}) {
  const warnings = [];
  const lines = buildLines(pages);
  const textItems = pages.reduce((n, p) => n + p.length, 0);
  if (textItems < 5 * Math.max(1, pages.length)) warnings.push('no-text: this PDF looks scanned (no text layer). OCR is not supported yet.');

  let cols = null, opening = null, closing = null, last = null;
  const rows = [];
  const fullDates = []; // dates printed with a year anywhere (period, balances): anchor the statement's year

  for (const line of lines) {
    const n = norm(line.text);
    for (const m of line.text.matchAll(/\b(?:(\d{1,2})[./-](\d{1,2})[./-](\d{4})|(\d{4})-(\d{2})-\d{2})\b/g))
      fullDates.push(m[4] ? { y: +m[4], month: +m[5] } : { a: +m[1], b: +m[2], y: +m[3], numeric: true });
    const d = matchDate(line.cells[0].text);

    if (!d) {
      const h = headerCols(line);
      if (h) { cols = h; last = null; continue; }
    }

    const kind = balanceKind(n);
    if (kind) {
      const amts = line.cells.map(c => ({ c, a: parseAmount(c.text) })).filter(v => v.a);
      if (amts.length) {
        const { c, a } = amts[amts.length - 1];
        const col = cols && nearestCol(cols, c);
        const neg = a.sign < 0 || col?.kind === 'debit' || /debiteur|overdrawn|\bdr\b/.test(n);
        const v = neg ? -a.cents : a.cents;
        if (kind === 'open' && opening == null) opening = v;
        if (kind === 'close') closing = v;
      }
      last = null;
      continue;
    }

    if (d) {
      const row = { page: line.page, date: d, value: null, desc: [], cents: null, sign: 0, balance: null, descX: null };
      line.cells.forEach((cell, i) => {
        let text = cell.text;
        if (i === 0) { text = text.slice(d.len).trim(); if (!text) return; }
        const col = cols && nearestCol(cols, cell);
        const amt = parseAmount(text);
        const asDate = matchDate(text);
        if (col?.kind === 'value' && asDate && asDate.len === text.length) { row.value = asDate; return; }
        if (amt && (!cols || ['debit', 'credit', 'amount', 'balance'].includes(col?.kind))) {
          if (!cols) { (row.amts ||= []).push(amt); return; }
          if (col.kind === 'balance') { row.balance = amt.sign < 0 ? -amt.cents : amt.cents; return; }
          if (row.cents != null) { row.desc.push(text); return; }
          row.cents = amt.cents;
          row.sign = col.kind === 'debit' ? -1 : col.kind === 'credit' ? 1 : amt.sign;
          return;
        }
        if (!cols && asDate && asDate.len === text.length && !row.amts && !row.desc.length && !row.value) { row.value = asDate; return; }
        if (row.descX == null) row.descX = i === 0 ? cell.x + 20 : cell.x;
        row.desc.push(text);
      });
      if (row.amts) { // no header: "amount [balance]"
        const a = row.amts;
        const amt = a.length >= 2 ? a[a.length - 2] : a[0];
        row.cents = amt.cents; row.sign = amt.sign;
        if (a.length >= 2) row.balance = a[a.length - 1].sign < 0 ? -a[a.length - 1].cents : a[a.length - 1].cents;
        delete row.amts;
      }
      if (row.cents == null) { last = null; continue; }
      row.lastY = line.y;
      rows.push(row);
      last = row;
      continue;
    }

    // description continuation: no date, no amount, just below the previous row, aligned with its text
    const hasAmount = line.cells.some(c => parseAmount(c.text));
    if (last && !hasAmount && line.page === last.page && last.lastY - line.y < 18 && line.cells[0].x >= (last.descX ?? 0) - 5) {
      last.desc.push(line.text);
      last.lastY = line.y;
    } else last = null;
  }

  // ---- date order and years
  let order = options.dateOrder && options.dateOrder !== 'auto' ? options.dateOrder : null;
  if (!order) {
    const nums = [];
    for (const line of lines) {
      const d = matchDate(line.cells[0].text);
      if (d?.numeric) nums.push(d);
      for (const m of line.text.matchAll(/\b(\d{1,2})[./-](\d{1,2})[./-]\d{2,4}\b/g)) nums.push({ a: +m[1], b: +m[2] });
    }
    if (nums.some(d => d.a > 12)) order = 'DMY';
    else if (nums.some(d => d.b > 12)) order = 'MDY';
    else {
      order = /\$/.test(lines.map(l => l.text).join(' ')) ? 'MDY' : 'DMY';
      if (nums.length) warnings.push(`date-order-guess: day/month order could not be proven, assumed ${order}.`);
    }
  }
  const dm = d => (d.numeric && order === 'MDY' ? { day: d.b, month: d.a } : { day: d.a, month: d.b });
  // walk backwards from the latest printed date so Dec→Jan statements get the right years
  const monthOf = d => d.month ?? dm(d).month;
  const now = new Date();
  const anchor = fullDates.reduce((best, d) => (d.y * 12 + monthOf(d) > best.y * 12 + best.month ? { y: d.y, month: monthOf(d) } : best),
    fullDates.length ? { y: 0, month: 0 } : { y: now.getFullYear(), month: now.getMonth() + 1 });
  if (!fullDates.length && rows.some(r => r.date.y == null)) warnings.push('no-year: year not found in the statement, current year used.');
  let year = anchor.y, nextMonth = null;
  for (const r of [...rows].reverse()) {
    const { month } = dm(r.date);
    if (r.date.y != null) year = r.date.y;
    else if (nextMonth == null ? month > anchor.month : month > nextMonth + 6) year--;
    nextMonth = month;
    r.year = year;
  }
  const iso = (y, m, d) => `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
  for (const r of rows) {
    const { day, month } = dm(r.date);
    r.iso = iso(r.year, month, day);
    if (r.value) {
      const v = dm(r.value);
      let vy = r.value.y ?? r.year;
      if (r.value.y == null && v.month - month > 6) vy--;
      if (r.value.y == null && month - v.month > 6) vy++;
      r.valueIso = iso(vy, v.month, v.day);
    }
  }

  // ---- signs not given by a column or the text: use running balance, then statement convention
  let prevBal = opening;
  for (const r of rows) {
    if (r.sign === 0 && prevBal != null && r.balance != null) {
      if (prevBal + r.cents === r.balance) r.sign = 1;
      else if (prevBal - r.cents === r.balance) r.sign = -1;
    }
    if (r.balance != null) prevBal = r.balance;
    else if (prevBal != null && r.sign !== 0) prevBal += r.sign * r.cents;
  }
  const hasMinus = rows.some(r => r.sign < 0), hasPlus = rows.some(r => r.sign > 0);
  const unsigned = rows.filter(r => r.sign === 0);
  if (unsigned.length) {
    const fill = hasPlus && !hasMinus ? -1 : 1;
    unsigned.forEach(r => (r.sign = fill));
    if (!(hasPlus || hasMinus)) warnings.push(`sign-guess: ${unsigned.length} amount(s) had no debit/credit marker and were counted as credits.`);
  }

  const transactions = rows.map(r => ({
    date: r.iso, valueDate: r.valueIso || '', description: r.desc.join(' ').replace(/\s+/g, ' ').trim(),
    amount: r.sign * r.cents, balance: r.balance, page: r.page + 1,
  }));

  // ---- checks
  const credits = transactions.filter(t => t.amount > 0).reduce((s, t) => s + t.amount, 0);
  const debits = transactions.filter(t => t.amount < 0).reduce((s, t) => s + t.amount, 0);
  const net = credits + debits;
  let running = 0, runningBad = 0, bal = opening;
  for (const t of transactions) {
    if (bal != null) bal += t.amount;
    if (t.balance != null) {
      if (bal != null) { running++; if (bal !== t.balance) runningBad++; }
      bal = t.balance;
    }
  }
  let check;
  if (opening != null && closing != null) {
    const diff = opening + net - closing;
    check = { status: diff === 0 && runningBad === 0 ? 'verified' : 'mismatch', diff, runningChecked: running, runningBad };
  } else if (running > 0) {
    check = { status: runningBad === 0 ? 'verified-running' : 'mismatch', diff: null, runningChecked: running, runningBad };
  } else check = { status: 'unverified', diff: null, runningChecked: 0, runningBad: 0 };
  if (!transactions.length) warnings.push('no-transactions: no dated line with an amount was found.');

  return { transactions, opening, closing, totals: { credits, debits, net, count: transactions.length }, check, warnings, dateOrder: order };
}

// ---------- export ----------
const fmt = (cents, dec) => (cents == null ? '' : (cents < 0 ? '-' : '') + (Math.abs(cents) / 100).toFixed(2).replace('.', dec));

/** CSV for Excel/Sheets/accounting import. Cells that start like a formula are neutralised (CSV injection). */
export function toCSV(result, { delimiter = ',', decimal = '.' } = {}) {
  const q = v => {
    let s = String(v);
    if (/^[=+\-@\t\r]/.test(s) && !/^-?\d/.test(s)) s = "'" + s;
    return /["\n\r]/.test(s) || s.includes(delimiter) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const head = ['Date', 'Value date', 'Description', 'Amount', 'Debit', 'Credit', 'Balance'];
  const body = result.transactions.map(t => [
    t.date, t.valueDate, t.description, fmt(t.amount, decimal),
    t.amount < 0 ? fmt(-t.amount, decimal) : '', t.amount > 0 ? fmt(t.amount, decimal) : '', fmt(t.balance, decimal),
  ]);
  return '\uFEFF' + [head, ...body].map(r => r.map(q).join(delimiter)).join('\r\n') + '\r\n';
}
