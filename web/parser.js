// BalanceProof core: turns positioned PDF text into bank transactions and checks the balances.
// Pure functions, no DOM: the same file runs in the browser and in Node tests.
// Money is kept in integer cents to avoid float drift.

export const norm = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[łøı]/g, c => ({ ł: 'l', ø: 'o', ı: 'i' })[c]).replace(/\u2019/g, "'").replace(/\s+/g, ' ').trim();

const MONTHS = {};
[
  'jan janv january janvier januar jaenner januari janeiro gen gennaio ene enero',
  'feb fev fevr february fevrier februar febr februari fevereiro febbraio febrero',
  'mar mars march marz maerz mrz maart marco marzo maret mrt',
  'apr avr april avril abr abril aprile',
  'may mai mag maj mei maio maggio mayo',
  'jun juin june juni junho giu giugno junio',
  'jul juil july juillet juli julho lug luglio julio',
  'aug aout august ago agosto augustus augusti agustus agt',
  'sep sept september septembre set setembro settembre septiembre setiembre',
  'oct okt october octobre oktober out outubro ott ottobre octubre',
  'nov november novembre novembro noviembre',
  'dec dez december decembre dezember dezembro dic dicembre diciembre des desember',
].forEach((names, i) => names.split(' ').forEach(n => (MONTHS[n] = i + 1)));

// ---------- amounts ----------
const NUM = String.raw`\d{1,2}(?:,\d{2})+,\d{3}\.\d{2}|\d{1,3}(?:[ .,'\u00a0\u202f]\d{3})+[.,]\d{2}|\d+[.,]\d{2}`;
export const CODE = 'EUR|USD|GBP|CHF|CAD|AUD|NZD|SGD|HKD|INR|PKR|BDT|LKR|NPR|JPY|CNY|KRW|IDR|MYR|PHP|THB|VND|AED|SAR|QAR|KWD|ILS|EGP|MAD|NGN|KES|GHS|ZAR|BRL|MXN|ARS|CLP|COP|PEN|UYU|SEK|NOK|DKK|PLN|CZK|HUF|RON|BGN|TRY|UAH';
const CUR = String.raw`(?:(?:US|CA|C|AU|A|NZ|S|HK|MX|R)?\$|[€£₹¥₩₦₱₫₺₪₴]|Rs\.?|RM|Rp\.?|TL|zł|kr\.?|Kč|Ft|lei|Euros?|${CODE})`;
const SUFFIX = String.raw`[-+\u2212]|CR\.?|DR\.?|Cr\.?|Dr\.?|cr|dr|DB|D|C|S|H`;
const AMOUNT_RE = new RegExp(String.raw`^\(?([-+\u2212])?\s*${CUR}?\s*([-+\u2212])?\s*(${NUM})\s*${CUR}?\s*\)?\s*\(?(${SUFFIX})?\)?$`);

/** Parse "1 234,56", "-1,234.56", "(12.00)", "45.10 DR"... -> { cents, sign } with sign -1/0/+1 from the text only. */
export function parseAmount(text) {
  const t = text.replace(/[\u00a0\u202f]/g, ' ').trim();
  const m = AMOUNT_RE.exec(t);
  if (!m) return null;
  const [, s1, s2, num, suf = ''] = m;
  const cents = parseInt(num.replace(/\D/g, ''), 10); // regex guarantees exactly 2 decimals
  const minus = [s1, s2, suf].some(s => s === '-' || s === '\u2212') || /^(dr\.?|db|d|s)$/i.test(suf) || (t.startsWith('(') && t.endsWith(')'));
  const plus = [s1, s2, suf].some(s => s === '+') || /^(cr\.?|c|h)$/i.test(suf);
  return { cents, sign: minus ? -1 : plus ? 1 : 0 };
}

// ---------- dates ----------
const DATE_ISO = /^(\d{4})([-/.])(\d{1,2})\2(\d{1,2})(?!\d)/;
const DATE_NUM = /^(\d{1,2})[./-](\d{1,2})(?:[./-](\d{4}|\d{2})|\.(?!\d))?(?![\d.,])/; // also the German '03.04.'
const DATE_DMON = /^(\d{1,2})(?:st|nd|rd|th)?(?:\.?\s*|[-/]|\s+de\s+)([A-Za-zÀ-ÿ]{3,10})\.?(?:(?:\s+|\s+de\s+)(\d{4}|\d{2}$)|[-/](\d{4}|\d{2}))?(?![A-Za-zÀ-ÿ\d])/;
const DATE_MOND = /^([A-Za-zÀ-ÿ]{3,9})\.?(?:\s+(\d{1,2})(?:st|nd|rd|th)?|(\d{2}))(?:,?\s+(\d{4}))?(?![\d.,]\d|\d)/; // "Apr 3, 2026", "APR03"
const FULL_DATE = /\b(?:(\d{1,2})[./-](\d{1,2})[./-](\d{4})|(\d{4})[-/.](\d{2})[-/.]\d{2}|\d{1,2}(?:st|nd|rd|th|er)?\.? (?:de )?([a-zà-ÿ]{3,10})\.?,? (?:de )?(\d{4})|([a-zà-ÿ]{3,9})\.? \d{1,2}(?:st|nd|rd|th)?,? (\d{4}))\b/gi;

const SHORT = String.raw`(\d{1,2})\/(\d{1,2})\/(\d{2})(?![\d/])`;
const SHORT_PERIODS = [String.raw`\d{1,2}\/\d{1,2}\/\d{2}\s*(?:-|\u2013|to|through|thru)\s*`, String.raw`(?:closing|statement) date:?\s*`].map(r => new RegExp(r + SHORT, 'i'));

const year4 = y => (y == null ? null : y.length === 2 ? 2000 + +y : +y);

/** Date at the start of text. Numeric d/m order is resolved later: returns {a, b, y, numeric, len}. */
export function matchDate(text) {
  let m;
  if ((m = DATE_ISO.exec(text))) return { a: +m[4], b: +m[3], y: +m[1], numeric: false, len: m[0].length };
  if ((m = DATE_NUM.exec(text))) {
    const a = +m[1], b = +m[2];
    const ok = (a >= 1 && a <= 31 && b >= 1 && b <= 12) || (b >= 1 && b <= 31 && a >= 1 && a <= 12);
    return ok ? { a, b, y: year4(m[3]), numeric: true, len: m[0].length } : null;
  }
  if ((m = DATE_DMON.exec(text))) {
    const mon = MONTHS[norm(m[2])];
    if (mon && +m[1] >= 1 && +m[1] <= 31) return { a: +m[1], b: mon, y: year4(m[3] ?? m[4]), numeric: false, len: m[0].length };
  }
  if ((m = DATE_MOND.exec(text))) {
    const mon = MONTHS[norm(m[1])];
    const day = +(m[2] ?? m[3]);
    if (mon && day >= 1 && day <= 31) return { a: day, b: mon, y: year4(m[4]), numeric: false, len: m[0].length };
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
        // a full date right after a long reference number is the next column, not a piece of the number
        const d = last?.text.length > 5 && matchDate(c.text), nextDate = d && d.y != null && d.len === c.text.length;
        if (last && c.x - last.x2 < 1.5 && !nextDate) { last.text += (c.x - last.x2 > 0.4 ? ' ' : '') + c.text; last.x2 = c.x2; }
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
  date: ['date', 'datum', 'buchungstag', 'buchungsdatum', 'buchung', 'date operation', 'date de l operation', 'date ope', 'date oper', 'date comptable', 'fecha', 'fecha operacion', 'data', 'data operazione', 'data contabile', 'data mov', 'data movimento', 'posting date', 'post date', 'date posted', 'transaction date', 'trans date', 'boekdatum', 'txn date', 'tran date', 'transaction dt', 'entry date', 'booking date', 'date paid', 'processing date', 'effective date', 'fecha mov', 'fecha de operacion', 'data lancamento', 'data da transacao', 'data operacji', 'data transakcji', 'data ksiegowania', 'bokforingsdag', 'bokforingsdatum', 'transaktionsdatum', 'dato', 'bokforingsdato', 'tarih', 'islem tarihi', 'tanggal', 'tgl'],
  value: ['valeur', 'date valeur', 'date de valeur', 'value date', 'valuta', 'data valuta', 'data valor', 'valutadatum', 'fecha valor', 'wert', 'wertstellung', 'val', 'value dt', 'val date', 'f valor', 'data waluty', 'valutadag', 'valor tarihi'],
  debit: ['debit', 'debits', 'debit euros', 'withdrawal', 'withdrawals', 'withdrawals debits', 'withdrawals subtractions', 'subtractions', 'paid out', 'out', 'withdrawn', 'money out', 'payments', 'soll', 'betrag soll', 'belastung', 'zu ihren lasten', 'lasten', 'afschrijving', 'af', 'debito', 'debitos', 'argent sortant', 'sortant', 'sorties', 'depenses', 'retrait', 'retraits', 'addebiti', 'uscite', 'dare', 'movimenti dare', 'bedrag af', 'cargo', 'cargos', 'withdrawal amt', 'withdrawal amount', 'withdrawals debit', 'debit amount', 'debit amt', 'dr', 'money withdrawn', 'retiro', 'retiros', 'egresos', 'saidas', 'saida', 'obciazenia', 'uttag', 'ut av konto', 'borc'],
  credit: ['credit', 'credits', 'credit euros', 'deposit', 'deposits', 'deposits credits', 'deposits additions', 'additions', 'paid in', 'in', 'money in', 'haben', 'betrag haben', 'gutschrift', 'zu ihren gunsten', 'gunsten', 'bijschrijving', 'bij', 'credito', 'creditos', 'argent entrant', 'entrant', 'entrees', 'recettes', 'versement', 'versements', 'accrediti', 'entrate', 'avere', 'movimenti avere', 'bedrag bij', 'abono', 'abonos', 'deposit amt', 'deposit amount', 'deposits credit', 'credit amount', 'credit amt', 'cr', 'lodgements', 'lodgement', 'deposito', 'depositos', 'ingresos', 'entradas', 'entrada', 'uznania', 'insattning', 'insattningar', 'inn pa konto', 'alacak', 'kredit'],
  amount: ['amount', 'montant', 'betrag', 'bedrag', 'importo', 'importe', 'umsatz', 'transaction amount', 'amt', 'monto', 'valor', 'kwota', 'kwota operacji', 'belopp', 'belob', 'belop', 'tutar', 'islem tutari', 'mutasi', 'castka'],
  balance: ['balance', 'running balance', 'daily balance', 'ending daily balance', 'solde', 'saldo', 'kontostand', 'closing balance', 'closing bal', 'available balance', 'account balance', 'bal', 'saldo disponivel', 'saldo disponible', 'saldo po operacji', 'saldo contabile', 'bakiye', 'zustatek'],
  serial: ['s no', 'sr no', 'sl no'], // row counter, not part of the description
  side: ['dr cr', 'cr dr', 'd c', 'c d', 'debit credit', 'type'], // a column that only says DR or CR
};
const HEADER_NOISE = new RegExp(String.raw`\b(in )?(${CODE.toLowerCase()})\b|\br\$|[€$£₹:.'*/]`, 'g');
const cleanHeader = t => norm(t).replace(/\(.*?\)/g, '').replace(HEADER_NOISE, ' ').replace(/\s+/g, ' ').trim();
const colOf = t => { const c = cleanHeader(t); return Object.keys(COLS).find(k => COLS[k].includes(c)) || null; };

/** Tight column titles can arrive as one text ("Deposit Amt. Closing Balance"): cut it if every piece is a known title, longest first. */
function splitHeader(c) {
  if (colOf(c.text)) return [c];
  for (let i = c.text.length; (i = c.text.lastIndexOf(' ', i - 1)) > 0;) {
    const left = c.text.slice(0, i);
    if (!colOf(left)) continue;
    const x = c.x + (c.x2 - c.x) * i / c.text.length; // letters have about the same width
    const rest = splitHeader({ text: c.text.slice(i + 1), x, x2: c.x2 });
    if (rest.every(r => colOf(r.text))) return [{ text: left, x: c.x, x2: x }, ...rest];
  }
  return [c];
}

function headerCols(line) {
  const cells = line.cells.flatMap(splitHeader);
  const cols = cells.map(c => ({ kind: colOf(c.text), word: cleanHeader(c.text), x: c.x, x2: c.x2 })).filter(c => c.kind);
  const money = cols.filter(c => ['debit', 'credit', 'amount'].includes(c.kind)).length;
  // "Valor" is the amount in Brazil, but the value date in Spain, where another column holds the amounts
  if (money > 1) for (const c of cols) if (c.word === 'valor') c.kind = 'value';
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

const OPENING = ['opening balance', 'previous balance', 'beginning balance', 'starting balance', 'start balance', 'balance from statement', 'brought forward', 'solde precedent', 'ancien solde', 'solde initial', 'solde de debut', "solde d'ouverture", 'saldovortrag', 'anfangsbestand', 'anfangssaldo', 'alter kontostand', 'alter saldo', 'saldo alt', 'vorheriger kontostand', 'beginsaldo', 'oud saldo', 'vorig saldo', 'saldo iniziale', 'saldo precedente', 'saldo inicial', 'saldo anterior', 'opening bal', 'balance forward', 'balance b/f', 'saldo awal', 'saldo poczatkowe', 'ingaende saldo', 'inngaende saldo', 'devreden bakiye'];
const CLOSING = ['closing balance', 'ending balance', 'end balance', 'new balance', 'final balance', 'carried forward', 'nouveau solde', 'solde final', 'solde de fin', 'solde de cloture', 'schlusssaldo', 'schlussbestand', 'endbestand', 'endsaldo', 'neuer kontostand', 'neuer saldo', 'saldo neu', 'eindsaldo', 'nieuw saldo', 'saldo finale', 'saldo final', 'closing bal', 'balance c/f', 'saldo akhir', 'saldo koncowe', 'utgaende saldo', 'saldo atual', 'saldo actual'];
const balanceKind = n => (OPENING.some(k => n.includes(k)) ? 'open' : CLOSING.some(k => n.includes(k)) ? 'close' : null);
// Same wording for both ends of the statement: its place (before or after the rows) tells which one it is.
const EITHER_BALANCE = /\bsolde (crediteur|debiteur|au|en euros)\b|\bkontostand (am|vom|per)\b|\bsaldo (al|am|per|op)\b/;
// A dated line that only repeats the balance of the day (Brazil, Latin America).
const DAY_BALANCE = /^saldo (final )?(do|del) dia\b/;
const TOTAL = /^((sub|sous)[- ]?)?tot(al|als|aux|ale|ales|aal)\b|^(summe|gesamt)/;
// Headings of US-style sections, where amounts carry no sign of their own.
const SECTION_OUT = /\b(withdrawals?|subtractions|debits|checks paid|fees|purchases)\b/;
const SECTION_IN = /\b(deposits?|additions|credits)\b/;
const DAILY_BALANCES = /\bdaily (ending |ledger )?balances?\b/;

// ---------- credit cards ----------
// A card statement prints what you owe as a positive balance, purchases without a sign, payments with "-" or "CR".
// Its summary has lines such as "Minimum Payment Due  $40.00": the label must have its value beside it, so that advertising does not count.
const CARD_LABELS = ['minimum payment|minimum amount due|pago minimo|pagamento minimo|paiement minimum|mindestbetrag', 'payment due|total amount due|total dues|fecha limite de pago|vencimento|date d.echeance|kreditkartenabrechnung',
  'credit limit|credit line|credit access line|available credit|credit available|limite de credito|limite de credit|verfugungsrahmen|kreditlimit', 'cash advances?|adelantos? en efectivo|avances? de fonds'].map(w => new RegExp(`\\b(${w})`));
const cardLabels = lines => CARD_LABELS.map(w => lines.some(l => {
  const last = l.cells.at(-1).text;
  return l.cells.length > 1 && l.text.length < 80 && w.test(norm(l.text)) && (parseAmount(last) || matchDate(last) || /^\D{0,3}[\d.,]+$/.test(last));
}));
const CARD_PAID = /payment.*(thank you|received)|thank you.*payment|autopay|(su|seu) pago|pago recibido|pagamento recebido|paiement (recu|merci)/;
const CARD_OPENING = ['previous statement balance', 'previous account balance', 'last statement balance', 'previous statement dues'];
const CARD_CLOSING = ['total amount due', 'total dues', 'statement balance', 'new statement balance'];
/** +1 for a payment or refund ("-12.00", "12.00 CR"), -1 for a purchase. */
const cardSign = text => (/[-\u2212(](?!\s*(cr|dr))/i.test(text) || /[\s\d(](cr\.?|c|h)\)?$/i.test(text) ? 1 : -1);

// ---------- main ----------
/**
 * pages: [[{str, x, y, w}]]. options.dateOrder: 'auto' | 'DMY' | 'MDY'.
 * Returns { transactions, opening, closing, closings (one per account, if several), totals, check, warnings, dateOrder }.
 */
export function parseStatement(pages, options = {}) {
  const lines = buildLines(pages);
  const run = (inheritDates, extra) => parseOnce(pages, { ...options, ...extra }, inheritDates, extra?.lines || lines, lines);
  const ok = r => r.check.status.startsWith('verified');
  const row = t => t && [t.date, t.amount, t.balance, t.page].join();
  const labels = cardLabels(lines), cardLike = labels.filter(Boolean).length >= 2;
  let unproven = null;
  if (cardLike) for (const inherit of [false, true]) {
    const r = run(inherit, { card: true });
    // Read upside down, a bank account with signed amounts adds up too: only a payment received, or a minimum payment, tells them apart.
    const paid = r.transactions.some(t => t.amount > 0 && CARD_PAID.test(norm(t.description)));
    if (r.check.status === 'verified' && !(r.opening > 0 && r.closing > 0) && (paid || labels[0])) return { ...r, card: true };
    if (paid && labels[0] && r.opening < 0 && r.closing < 0) unproven ||= { ...r, card: true }; // a fee without a row: the signs are still a card's
  }
  let doubtful = null;
  // Many banks print the date once per day: read again with undated rows taking the date above. The balances decide.
  const best = (extra = {}) => {
    const strict = run(false, extra);
    if (strict.check.status === 'verified') return strict;
    const loose = run(true, extra);
    if (!ok(strict)) {
      if (ok(loose)) return loose;
      doubtful ||= [strict, loose].find(r => r.check.status === 'unverified' && r.check.runningChecked); // only a sign is unknown
      return null;
    }
    // Running balances alone cannot see a row missing after the last one: an undated amount left there needs the full reading.
    const at = extra.newestFirst ? 0 : -1;
    if (row(strict.transactions.at(at)) === row(loose.transactions.at(at))) return strict;
    if (ok(loose)) return loose;
    doubtful ||= { ...strict, check: { ...strict.check, status: 'unverified' } };
    return null;
  };
  const forward = best();
  if (forward) return forward;
  const strict = run(false), loose = run(true);
  // Some banks print the newest row first: read the rows backwards. Again, only kept when the balances agree.
  const dates = loose.transactions.map(t => t.date);
  if (dates[0] >= dates[dates.length - 1]) {
    const back = best({ newestFirst: true });
    if (back) return back;
  }
  const several = parseAccounts(lines, run, ok);
  if (several) return several;
  if (!lines.some(l => l.cells.some(c => parseAmount(c.text)))) {
    const whole = withCents(lines);
    for (const inherit of [false, true]) {
      const r = run(inherit, { lines: whole });
      if (ok(r) || (inherit && r.transactions.length)) return r;
    }
  }
  if (unproven) return unproven;
  const shown = doubtful || strict;
  if (cardLike) shown.warnings.push('card: this looks like a credit card statement. Check that purchases are negative and payments positive.');
  const left = loose.transactions.length - shown.transactions.length;
  if (left > 0) shown.warnings.push(`undated: ${left} amount(s) printed without a date were left out. Compare with the PDF.`);
  return shown;
}

const WHOLE = new RegExp(String.raw`^(\(?[-+\u2212]?\s*${CUR}?\s*[-+\u2212]?\s*)(\d{1,3}(?:[ .,'\u00a0\u202f]\d{3})+|\d+)(\s*${CUR}?\s*\)?\s*(?:${SUFFIX})?)$`);
/** Pesos, yen, rupiah... printed without cents: numbers under a money column become "1.500.00". Other numbers (references) stay. */
function withCents(lines) {
  let cols = null;
  return lines.map(line => {
    const h = !matchDate(line.cells[0].text) && headerCols(line);
    if (h) { cols = h; return line; }
    if (!cols) return line;
    return { ...line, cells: line.cells.map(c => {
      const col = nearestCol(cols, c), m = WHOLE.exec(c.text);
      const under = ['debit', 'credit', 'amount', 'balance'].includes(col.kind) && Math.max(col.x - c.x2, c.x - col.x2) <= 5;
      return m && under ? { ...c, text: `${m[1]}${m[2]}.00${m[3]}` } : c;
    }) };
  });
}

/** One PDF holding several accounts: cut after each closing balance, and accept only if every account reconciles on its own. */
function parseAccounts(lines, run, ok) {
  const parts = [[]];
  let open = false;
  for (const line of lines) {
    parts[parts.length - 1].push(line);
    const n = norm(line.text), kind = balanceKind(n) || (EITHER_BALANCE.test(n) && !matchDate(line.cells[0].text) ? 'either' : null);
    if (!kind || !line.cells.some(c => parseAmount(c.text))) continue;
    if (!open && kind !== 'close') open = true;
    else if (open && kind !== 'open') { open = false; parts.push([]); }
  }
  const read = parts.map(p => [false, true].map(inherit => run(inherit, { lines: p })).find((r, i) => ok(r) || i === 1))
    .filter(r => r.transactions.length || r.opening !== r.closing); // an account without rows is fine only if its balance did not move
  if (read.length < 2 || !read.every(r => ok(r) && r.opening != null && r.closing != null)) return null;
  const sum = f => read.reduce((t, r) => t + f(r), 0);
  return {
    transactions: read.flatMap((r, i) => r.transactions.map(t => ({ ...t, account: i + 1 }))),
    opening: sum(r => r.opening), closing: sum(r => r.closing), closings: read.map(r => r.closing), dateOrder: read[0].dateOrder,
    totals: { credits: sum(r => r.totals.credits), debits: sum(r => r.totals.debits), net: sum(r => r.totals.net), count: sum(r => r.totals.count) },
    check: { status: 'verified', diff: 0, runningChecked: sum(r => r.check.runningChecked), runningBad: 0 },
    warnings: [...new Set(read.flatMap(r => r.warnings)), `accounts: ${read.length} accounts found, each one reconciles. The balances shown here are added together, and Excel and CSV files have an Account column.`],
  };
}

/** lines: what to read. allLines: the whole statement, for the year and the day/month order. */
function parseOnce(pages, options, inheritDates, lines, allLines) {
  const warnings = [];
  const textItems = pages.reduce((n, p) => n + p.length, 0);
  if (textItems < 5 * Math.max(1, pages.length)) warnings.push('no-text: this PDF looks scanned (no text layer). OCR is not supported yet.');

  let cols = null, opening = null, closing = null, last = null;
  let firstEither = null, lastEither = null, curDate = null, section = 0, skipping = false;
  const rows = [];
  const fullDates = []; // dates printed with a year anywhere (period, balances): anchor the statement's year

  let period = null; // a line with two full dates is most likely the statement period: safer than an offer "valid until"
  for (const line of allLines) {
    const found = [...line.text.matchAll(FULL_DATE)].map(m => (m[3] ? { a: +m[1], b: +m[2], y: +m[3], numeric: true }
      : { y: +(m[4] ?? m[7] ?? m[9]), month: m[4] ? +m[5] : MONTHS[norm(m[6] ?? m[8])] })).filter(d => d.numeric || (d.month && d.y > 1970 && d.y < 2100));
    fullDates.push(...found);
    if (found.length > 1) period ??= found;
  }
  if (!fullDates.length) for (const line of allLines) { // "03/12/26 - 04/11/26", "Closing Date 04/11/26"
    const m = SHORT_PERIODS[0].exec(line.text) || SHORT_PERIODS[1].exec(line.text);
    if (m) { fullDates.push({ a: +m[1], b: +m[2], y: 2000 + +m[3], numeric: true }); break; }
  }
  for (let line of lines) {
    const n = norm(line.text);
    let d = matchDate(line.cells[0].text);
    if (!d && cols?.some(c => c.kind === 'date')) { // date column further right: read it first
      const i = line.cells.findIndex((c, i) => i && matchDate(c.text)?.len === c.text.length && nearestCol(cols, c).kind === 'date');
      if (i > 0) { line = { ...line, cells: [line.cells[i], ...line.cells.toSpliced(i, 1)] }; d = matchDate(line.cells[0].text); }
    }

    if (!d) {
      const h = headerCols(line);
      if (h) { cols = h; last = null; continue; }
    }

    const hasAmount = line.cells.some(c => parseAmount(c.text));
    if (!d && !hasAmount && DAILY_BALANCES.test(n)) { skipping = true; last = null; continue; }

    const signOf = (a, text) => (options.card ? cardSign(text) : a.sign);
    if (d && DAY_BALANCE.test(norm(line.text.slice(d.len)))) {
      const a = parseAmount(line.cells[line.cells.length - 1].text);
      if (a && rows.length) rows[rows.length - 1].balance ??= a.sign < 0 ? -a.cents : a.cents;
      last = null;
      continue;
    }

    const kind = (options.card && (CARD_OPENING.some(k => n.includes(k)) ? 'open' : CARD_CLOSING.some(k => n.includes(k)) ? 'close' : null)) || balanceKind(n) || (!d && EITHER_BALANCE.test(n) ? 'either' : null);
    if (kind) {
      const amts = line.cells.map(c => ({ c, a: parseAmount(c.text) })).filter(v => v.a);
      if (amts.length) {
        const { c, a } = amts[amts.length - 1];
        const col = cols && nearestCol(cols, c);
        const neg = a.sign < 0 || col?.kind === 'debit' || /debiteur|overdrawn|\bdr\b/.test(n);
        const v = options.card ? cardSign(c.text) * a.cents : neg ? -a.cents : a.cents;
        if (kind === 'open' && opening == null) opening = v;
        if (kind === 'close') closing = v;
        if (kind === 'either') { if (rows.length) lastEither = v; else firstEither = v; }
        if (kind !== 'open') curDate = null;
      }
      last = null;
      continue;
    }

    if (!d && !hasAmount && !(last && last.descX != null && line.cells[0].x >= last.descX - 5)) {
      const s = SECTION_OUT.test(n) ? -1 : SECTION_IN.test(n) ? 1 : 0;
      if (s && n.length <= 60) { section = s; skipping = false; last = null; continue; }
      const booked = /^buchungsdatum:?\s*(.+)$/i.exec(line.text);
      if (booked && matchDate(booked[1])) { curDate = matchDate(booked[1]); last = null; continue; }
    }
    if (skipping && (d || hasAmount)) { last = null; continue; }
    if (TOTAL.test(n) && !d) { curDate = null; last = null; continue; }

    // an undated row needs exactly one amount, right under a money column
    const moneyCells = !d && inheritDates && curDate && cols ? line.cells.filter(c => {
      const col = parseAmount(c.text) && nearestCol(cols, c);
      return col && ['debit', 'credit', 'amount'].includes(col.kind) && Math.max(col.x - c.x2, c.x - col.x2) <= 40;
    }) : [];
    const undated = moneyCells.length === 1;

    if (d || undated) {
      const row = { page: line.page, date: d || curDate, section, value: null, desc: [], cents: null, sign: 0, balance: null, descX: null };
      line.cells.forEach((cell, i) => {
        let text = cell.text;
        if (i === 0 && d) { text = text.slice(d.len).trim(); if (!text) return; }
        const col = cols && nearestCol(cols, cell);
        const amt = parseAmount(text);
        const asDate = matchDate(text);
        if ((col?.kind === 'value' || (col?.kind === 'date' && i > 0)) && asDate && asDate.len === text.length) { row.value = asDate; return; }
        if (col?.kind === 'serial' && /^\d{1,5}$/.test(text)) return;
        if (col?.kind === 'side' && /^(dr|cr|d|c)\.?$/i.test(text)) { row.side = /^d/i.test(text) ? -1 : 1; return; }
        if (amt && (!cols || ['debit', 'credit', 'amount', 'balance'].includes(col?.kind))) {
          if (!cols) { (row.amts ||= []).push({ ...amt, sign: signOf(amt, text) }); return; }
          if (col.kind === 'balance') { row.balance = signOf(amt, text) < 0 ? -amt.cents : amt.cents; return; }
          if (row.cents != null) { row.desc.push(text); return; }
          row.cents = amt.cents;
          row.sign = col.kind === 'debit' ? -1 : col.kind === 'credit' ? 1 : signOf(amt, text);
          return;
        }
        if (!cols && asDate && asDate.len === text.length && !row.amts && !row.desc.length && !row.value) { row.value = asDate; return; }
        if (row.descX == null) row.descX = i === 0 && d ? cell.x + 20 : cell.x;
        row.desc.push(text);
      });
      if (row.amts) { // no header: "amount [balance]"
        const a = row.amts;
        const amt = a.length >= 2 ? a[a.length - 2] : a[0];
        row.cents = amt.cents; row.sign = amt.sign;
        if (a.length >= 2) row.balance = a[a.length - 1].sign < 0 ? -a[a.length - 1].cents : a[a.length - 1].cents;
        delete row.amts;
      }
      if (row.side && !row.sign) row.sign = row.side;
      if (d) curDate = d;
      if (row.cents == null) { last = null; continue; }
      row.lastY = line.y;
      rows.push(row);
      last = row;
      continue;
    }

    // description continuation: no date, no amount, just below the previous row, aligned with its text
    if (last && !hasAmount && line.page === last.page && last.lastY - line.y < 18 && line.cells[0].x >= (last.descX ?? 0) - 5) {
      last.desc.push(line.text);
      last.lastY = line.y;
    } else last = null;
  }

  if (options.newestFirst) { rows.reverse(); [firstEither, lastEither] = [lastEither, firstEither]; }
  opening ??= firstEither;
  closing ??= lastEither;

  // ---- date order and years
  let order = options.dateOrder && options.dateOrder !== 'auto' ? options.dateOrder : null;
  if (!order) {
    const nums = [];
    for (const line of allLines) {
      const d = matchDate(line.cells[0].text);
      if (d?.numeric) nums.push(d);
      for (const m of line.text.matchAll(/\b(\d{1,2})[./-](\d{1,2})[./-]\d{2,4}\b/g)) nums.push({ a: +m[1], b: +m[2] });
    }
    if (nums.some(d => d.a > 12)) order = 'DMY';
    else if (nums.some(d => d.b > 12)) order = 'MDY';
    else {
      order = /\$/.test(allLines.map(l => l.text).join(' ')) ? 'MDY' : 'DMY';
      if (nums.length) warnings.push(`date-order-guess: day/month order could not be proven, assumed ${order}.`);
    }
  }
  const dm = d => (d.numeric && order === 'MDY' ? { day: d.b, month: d.a } : { day: d.a, month: d.b });
  // walk backwards from the latest printed date so Dec→Jan statements get the right years
  const monthOf = d => d.month ?? dm(d).month;
  const now = new Date();
  const anchor = (period || fullDates).reduce((best, d) => (d.y * 12 + monthOf(d) > best.y * 12 + best.month ? { y: d.y, month: monthOf(d) } : best),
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
  const marked = rows.some(r => r.sign !== 0 || r.section); // signs really printed, not worked out from the balances
  let prevBal = opening, guessed = false;
  for (const r of rows) {
    if (r.sign === 0 && prevBal != null && r.balance != null) {
      if (prevBal + r.cents === r.balance) r.sign = 1;
      else if (prevBal - r.cents === r.balance) r.sign = -1;
    }
    if (r.balance != null) prevBal = r.balance;
    else if (prevBal != null && r.sign !== 0) prevBal += r.sign * r.cents;
  }
  for (const r of rows) if (r.sign === 0) r.sign = r.section;
  const hasMinus = rows.some(r => r.sign < 0), hasPlus = rows.some(r => r.sign > 0);
  const unsigned = rows.filter(r => r.sign === 0);
  if (unsigned.length) {
    const fill = marked && hasPlus && !hasMinus ? -1 : 1;
    unsigned.forEach(r => (r.sign = fill));
    guessed = !marked;
    if (guessed) warnings.push(`sign-guess: ${unsigned.length} amount(s) had no debit/credit marker and were counted as credits.`);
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
    check = { status: runningBad ? 'mismatch' : guessed ? 'unverified' : 'verified-running', diff: null, runningChecked: running, runningBad };
  } else check = { status: 'unverified', diff: null, runningChecked: 0, runningBad: 0 };
  if (!transactions.length) warnings.push('no-transactions: no dated line with an amount was found.');

  return { transactions, opening, closing, totals: { credits, debits, net, count: transactions.length }, check, warnings, dateOrder: order };
}

// ---------- several statements ----------
/**
 * list: [{ name, result }]. A statement opens at the balance where the previous one closed: finds a missing or doubled month.
 * -> { linked: true when all follow each other, breaks: [{ name, opening }], copies: [[name, sameAs]] }
 */
export function linkStatements(list) {
  const seen = new Map(), copies = [], known = [];
  for (const { name, result: r } of list) {
    const t = r.transactions;
    if (!t.length) continue;
    const key = JSON.stringify([r.opening, r.closing, ...t.map(x => [x.date, x.amount, x.description])]);
    if (seen.has(key)) { copies.push([name, seen.get(key)]); continue; }
    seen.set(key, name);
    const opening = r.opening ?? (t[0].balance == null ? null : t[0].balance - t[0].amount), closing = r.closing ?? t.at(-1).balance;
    if (!r.closings && opening != null && closing != null) known.push({ name, opening, closing, from: t.reduce((a, x) => (x.date < a ? x.date : a), t[0].date) });
  }
  known.sort((a, b) => a.from.localeCompare(b.from));
  const free = [], breaks = []; // free: statements that nothing follows yet, so two accounts can be mixed
  for (const s of known) {
    const i = free.findLastIndex(p => p.closing === s.opening);
    if (i >= 0) free.splice(i, 1);
    else if (free.length) breaks.push({ name: s.name, opening: s.opening });
    free.push(s);
  }
  return { linked: known.length > 1 && known.length === seen.size && !breaks.length, breaks, copies };
}

// ---------- export ----------
const fmt = (cents, dec) => (cents == null ? '' : (cents < 0 ? '-' : '') + (Math.abs(cents) / 100).toFixed(2).replace('.', dec));

const quote = delimiter => v => {
  let s = String(v);
  if (/^[=+\-@\t\r]/.test(s) && !/^-?\d/.test(s)) s = "'" + s;
  return /["\n\r]/.test(s) || s.includes(delimiter) ? `"${s.replace(/"/g, '""')}"` : s;
};

/** CSV for Excel/Sheets/accounting import. Cells that start like a formula are neutralised (CSV injection). */
export function toCSV(result, { delimiter = ',', decimal = '.' } = {}) {
  const q = quote(delimiter);
  const accounts = result.transactions.some(t => t.account), files = result.transactions.some(t => t.file);
  const head = ['Date', 'Value date', 'Description', 'Amount', 'Debit', 'Credit', 'Balance', ...(accounts ? ['Account'] : []), ...(files ? ['Statement'] : [])];
  const body = result.transactions.map(t => [
    t.date, t.valueDate, t.description, fmt(t.amount, decimal),
    t.amount < 0 ? fmt(-t.amount, decimal) : '', t.amount > 0 ? fmt(t.amount, decimal) : '', fmt(t.balance, decimal), ...(accounts ? [t.account ?? ''] : []), ...(files ? [t.file] : []),
  ]);
  return '\uFEFF' + [head, ...body].map(r => r.map(q).join(delimiter)).join('\r\n') + '\r\n';
}

const QB_ROWS = 999; // QuickBooks Online takes 1,000 lines and 350 KB per file
/** Three-column CSV for QuickBooks Online -> [{ suffix, data }]: one file per account, cut when too long. */
export function toQuickBooks(result) {
  const q = quote(','), files = [];
  for (const account of new Set(result.transactions.map(t => t.account ?? 0))) {
    const rows = result.transactions.filter(t => (t.account ?? 0) === account);
    for (let i = 0; i < rows.length; i += QB_ROWS) {
      const body = rows.slice(i, i + QB_ROWS).map(t => {
        const [y, m, d] = t.date.split('-');
        return [result.dateOrder === 'MDY' ? `${m}/${d}/${y}` : `${d}/${m}/${y}`, t.description.slice(0, 150), t.amount ? fmt(t.amount, '.') : ''];
      });
      const part = rows.length > QB_ROWS ? `-part-${i / QB_ROWS + 1}` : '';
      files.push({ suffix: (account ? `-account-${account}` : '') + part, data: [['Date', 'Description', 'Amount'], ...body].map(r => r.map(q).join(',')).join('\r\n') + '\r\n' });
    }
  }
  return files;
}
