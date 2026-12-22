// OFX 1.02 writer (the bank download format read by accounting software). One file per account: Xero and Sage expect that.
import { CODE } from './parser.js';

const CODES = new RegExp(`\\b(${CODE})\\b`, 'g');
const SYMBOLS = { '€': 'EUR', '£': 'GBP', '₹': 'INR', Rs: 'INR', '¥': 'JPY', '₩': 'KRW', '₦': 'NGN', '₱': 'PHP', '₫': 'VND', '₺': 'TRY', TL: 'TRY', '₪': 'ILS', '₴': 'UAH', R$: 'BRL', RM: 'MYR', Rp: 'IDR', 'zł': 'PLN', 'Kč': 'CZK', Ft: 'HUF', $: 'USD' };
const SYMBOL_RE = /[€£₹¥₩₦₱₫₺₪₴]|\bR\$|\$|\b(?:Rs|RM|Rp)(?=\.? ?\d)|(?<=\d ?)(?:TL|zł|Kč|Ft)(?![a-z])/g;
const DOLLARS = ['USD', 'CAD', 'AUD', 'NZD', 'SGD', 'HKD', 'MXN', 'ARS', 'CLP', 'COP', 'UYU'];

/** The currency printed most often on the statement. "$" is shared by many countries, so a code decides which one it is. */
export function currencyOf(pages, dateOrder) {
  const text = pages.flat().map(i => i.str).join(' ');
  const top = found => {
    const n = {};
    for (const c of found) n[c] = (n[c] || 0) + 1;
    return Object.keys(n).sort((a, b) => n[b] - n[a])[0];
  };
  const codes = text.match(CODES) || [], symbol = top((text.match(SYMBOL_RE) || []).map(s => SYMBOLS[s]));
  if (symbol === 'USD') return top(codes.filter(c => DOLLARS.includes(c))) || symbol;
  return symbol || top(codes) || (dateOrder === 'MDY' ? 'USD' : 'EUR');
}

const PLAIN = { '€': 'EUR', 'œ': 'oe', 'Œ': 'OE', '’': "'", '‘': "'", '“': '"', '”': '"', '–': '-', '—': '-', '…': '...' };
const latin = s => [...String(s)].map(c => PLAIN[c] ?? (c <= 'ÿ' ? c : c.normalize('NFD')[0] <= 'ÿ' ? c.normalize('NFD')[0] : '?')).join('').replace(/[\x00-\x1f\x7f-\x9f]/g, ' ');
const esc = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const day = iso => iso.replaceAll('-', '');
const money = c => (c / 100).toFixed(2);
const hash = s => { let h = 0x811c9dc5; for (const c of s) h = Math.imul(h ^ c.codePointAt(0), 0x01000193) >>> 0; return h.toString(16).padStart(8, '0'); };

/** result -> [{ suffix, data }], bytes in Latin-1 as the header says. `name` identifies the account to the importing software. */
export function toOFX(result, { name, currency }) {
  // OFX has its own message set for credit cards; importers use it to offer the right kind of account
  const [msgs, trnrs, stmt, acct] = result.card ? ['CREDITCARDMSGSRSV1', 'CCSTMTTRNRS', 'CCSTMTRS', 'CCACCTFROM'] : ['BANKMSGSRSV1', 'STMTTRNRS', 'STMTRS', 'BANKACCTFROM'];
  const accounts = [...new Set(result.transactions.map(t => t.account ?? 0))];
  return accounts.map(account => {
    const rows = result.transactions.filter(t => (t.account ?? 0) === account);
    const dates = rows.map(t => t.date).sort(), from = day(dates[0]), to = day(dates[dates.length - 1]);
    // a merged file has no closing balance of its own: none is written rather than a guessed one
    const closing = account ? result.closings?.[account - 1] : result.closing ?? (result.check ? rows[rows.length - 1].balance : null);
    const suffix = account ? `-account-${account}` : '';
    const id = (latin(name).normalize('NFD').replace(/[^A-Za-z0-9]+/g, '').toUpperCase().slice(-18) || 'STATEMENT') + (account ? `A${account}` : '');
    const seen = {};
    const lines = rows.map(t => {
      // same transaction, same id: importing an overlapping statement does not create duplicates
      const key = `${day(t.date)}${t.amount}-${hash(t.description)}`;
      seen[key] = (seen[key] || 0) + 1;
      const text = latin(t.description).trim() || '-';
      return `<STMTTRN>\r\n<TRNTYPE>${t.amount < 0 ? 'DEBIT' : 'CREDIT'}\r\n<DTPOSTED>${day(t.date)}\r\n<TRNAMT>${money(t.amount)}\r\n<FITID>${key}-${seen[key]}\r\n<NAME>${esc(text.slice(0, 32).trim())}\r\n`
        + (text.length > 32 ? `<MEMO>${esc(text.slice(0, 255))}\r\n` : '') + '</STMTTRN>\r\n';
    });
    const status = '<STATUS>\r\n<CODE>0\r\n<SEVERITY>INFO\r\n</STATUS>\r\n';
    const ofx = 'OFXHEADER:100\r\nDATA:OFXSGML\r\nVERSION:102\r\nSECURITY:NONE\r\nENCODING:USASCII\r\nCHARSET:1252\r\nCOMPRESSION:NONE\r\nOLDFILEUID:NONE\r\nNEWFILEUID:NONE\r\n\r\n'
      + `<OFX>\r\n<SIGNONMSGSRSV1>\r\n<SONRS>\r\n${status}<DTSERVER>${to}\r\n<LANGUAGE>ENG\r\n</SONRS>\r\n</SIGNONMSGSRSV1>\r\n`
      + `<${msgs}>\r\n<${trnrs}>\r\n<TRNUID>0\r\n${status}<${stmt}>\r\n<CURDEF>${currency}\r\n`
      + `<${acct}>\r\n${result.card ? '' : '<BANKID>000000000\r\n'}<ACCTID>${id}\r\n${result.card ? '' : '<ACCTTYPE>CHECKING\r\n'}</${acct}>\r\n`
      + `<BANKTRANLIST>\r\n<DTSTART>${from}\r\n<DTEND>${to}\r\n${lines.join('')}</BANKTRANLIST>\r\n`
      + (closing == null ? '' : `<LEDGERBAL>\r\n<BALAMT>${money(closing)}\r\n<DTASOF>${to}\r\n</LEDGERBAL>\r\n`)
      + `</${stmt}>\r\n</${trnrs}>\r\n</${msgs}>\r\n</OFX>\r\n`;
    return { suffix, data: Uint8Array.from(ofx, c => c.charCodeAt(0)) };
  });
}
