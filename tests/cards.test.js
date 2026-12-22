// Credit card statements in the style of several countries, with made-up data.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseStatement } from '../web/parser.js';

const page = (xs, text) => text.trim().split('\n').flatMap((line, i) => line.split('|').flatMap((cell, c) => {
  const str = cell.trim(), w = str.length * 4.5, x = parseInt(xs[c]);
  return str ? [{ str, w, x: xs[c].endsWith('>') ? x - w : x, y: 780 - i * 14 }] : [];
}));
/** Purchases must be negative, the payment positive, balances negative (money owed), dates in 2026, and everything proven. */
const card = (name, xs, text) => test(name, () => {
  const r = parseStatement([page(xs, text)]);
  assert.deepEqual(r.transactions.map(t => t.amount).sort((a, b) => a - b), [-20000, -12050, 50000]);
  assert.deepEqual([r.check.status, r.opening, r.closing], ['verified', -50000, -32050]);
  assert.ok(r.transactions.every(t => t.date.startsWith('2026-0')) && !r.warnings.length, r.warnings.join());
});

card('US card, summary, minus payments', ['30<', '80<', '130<', '540>'], `
Payment Due Date: 05/08/26 | | | 
Minimum Payment Due | | | $40.00
| | Opening/Closing Date 03/12/26 - 04/11/26 |
ACCOUNT SUMMARY
Previous Balance | | | $500.00
Payment, Credits | | | -$500.00
Purchases | | | +$320.50
Cash Advances | | | $0.00
Fees Charged | | | $0.00
Interest Charged | | | $0.00
New Balance | | | $320.50
Credit Access Line | | | $5,000
Date of | | |
Transaction | | Merchant Name or Transaction Description | $ Amount
PAYMENTS AND OTHER CREDITS
03/20 | | Payment Thank You - Web | -500.00
PURCHASE
03/15 | | GROCERY STORE CITY CA | 120.50
04/02 | | AIRLINE TICKET | 200.00
2026 Totals Year-to-Date
Total fees charged in 2026 | | | $0.00
Total interest charged in 2026 | | | $0.00`);

card('US card, trans and post date, unsigned total', ['30<', '80<', '130<', '540>'], `
Payment Due Date | | | 05/08/2026
Total Credit Line | | | $5,000.00
Total Minimum Payment Due | | | $40.00
| | March 12 - April 11, 2026 |
Previous Balance | | | $500.00
Payments and Other Credits | | | -$500.00
Purchases and Adjustments | | | $320.50
Fees Charged | | | $0.00
Interest Charged | | | $0.00
New Balance Total | | | $320.50
Transaction Date | Posting Date | Description | Amount
Payments and Other Credits
03/20 | 03/21 | PAYMENT - THANK YOU | -500.00
TOTAL PAYMENTS AND OTHER CREDITS FOR THIS PERIOD | | | -$500.00
Purchases and Adjustments
03/15 | 03/16 | GROCERY STORE | 120.50
04/02 | 04/03 | AIRLINE TICKET | 200.00
TOTAL PURCHASES AND ADJUSTMENTS FOR THIS PERIOD | | | $320.50`);

card('UK card, CR after credits', ['30<', '100<', '170<', '540>'], `
Credit limit | | | £5,000.00
Minimum payment due by 6 May 2026 | | | £25.00
Statement date 11 April 2026
Previous balance | | | £500.00
Payments received | | | £500.00 CR
New balance | | | £320.50
Transaction date | Posting date | Description | Amount (£)
15 Mar | 16 Mar | GROCERY STORE | 120.50
20 Mar | 20 Mar | PAYMENT RECEIVED - THANK YOU | 500.00 CR
02 Apr | 03 Apr | AIRLINE TICKET | 200.00`);

card('India card, Cr suffix, statement balance', ['30<', '130<', '540>'], `
Payment Due Date | | 01/05/2026
Minimum Amount Due | | 40.00
Credit Limit | | 50,000.00
Statement Date 11/04/2026
Date | Transaction Description | Amount (in Rs.)
15/03/2026 | GROCERY STORE MUMBAI | 120.50
20/03/2026 | PAYMENT RECEIVED NETBANKING | 500.00 Cr
02/04/2026 | AIRLINE | 200.00
Opening Balance | | 500.00
Total Amount Due | | 320.50`);

card('Canada card', ['30<', '90<', '150<', '540>'], `
MINIMUM PAYMENT | | | $10.00
PAYMENT DUE DATE | | | MAY 02, 2026
CREDIT LIMIT | | | $5,000.00
STATEMENT FROM MAR 12 TO APR 11, 2026
PREVIOUS STATEMENT BALANCE | | | $500.00
TRANSACTION DATE | POSTING DATE | ACTIVITY DESCRIPTION | AMOUNT ($)
MAR 15 | MAR 16 | GROCERY STORE TORONTO ON | $120.50
MAR 20 | MAR 20 | PAYMENT - THANK YOU | -$500.00
APR 02 | APR 03 | AIRLINE | $200.00
NEW BALANCE | | | $320.50`);

card('Germany card', ['30<', '90<', '150<', '540>'], `
Kreditkartenabrechnung vom 11.04.2026
Belegdatum | Buchungsdatum | Verwendungszweck | Betrag in EUR
| | Saldovortrag | 500,00-
15.03.26 | 16.03.26 | SUPERMARKT | 120,50-
20.03.26 | 20.03.26 | Einzahlung | 500,00+
02.04.26 | 03.04.26 | FLUG | 200,00-
| | Neuer Saldo | 320,50-`);

const bank = `
Your credit card minimum payment is due. Credit limit and cash advance offers inside. |
Statement period 01/04/2026 - 30/04/2026 |
Date | Description | Amount
| Opening balance | 1,000.00
15/04/2026 | SALARY | 500.00
16/04/2026 | CREDIT CARD PAYMENT | -200.00
| Closing balance | 1,300.00`;
test('A bank account that advertises a credit card is not turned upside down', () => {
  const r = parseStatement([page(['30<', '130<', '540>'], bank)]);
  assert.deepEqual([r.card, r.check.status, r.opening, ...r.transactions.map(t => t.amount)], [undefined, 'verified', 100000, 50000, -20000]);
});
test('A period printed with two-digit years gives the year', () => {
  const r = parseStatement([page(['30<', '130<', '540>'], `
Statement period 12/12/24 - 01/11/25 |
Date | Description | Amount
12/20 | SALARY | 500.00
01/05 | RENT | -200.00`)]);
  assert.deepEqual(r.transactions.map(t => t.date), ['2024-12-20', '2025-01-05']);
});
for (const pay of ['-500.00', '500.00 CR']) test(`A fee without a row keeps the signs of a card and shows the exact gap (${pay})`, () => {
  const r = parseStatement([page(['30<', '130<', '540>'], `
Minimum Payment Due | | $40.00
Payment Due Date | | 05/08/2026
Previous Balance | | $500.00
Interest Charged | | $12.00
New Balance | | $332.50
Date | Description | Amount
03/20/2026 | Payment Thank You - Web | ${pay}
03/15/2026 | GROCERY STORE | 120.50
04/02/2026 | AIRLINE TICKET | 200.00`)]);
  assert.deepEqual([r.card, r.check.status, Math.abs(r.check.diff), ...r.transactions.map(t => t.amount)], [true, 'mismatch', 1200, 50000, -12050, -20000]);
});
