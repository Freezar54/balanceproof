// Statement layouts in the style of large banks, rebuilt from general knowledge with made-up data. Not copies of real statements.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseStatement } from '../web/parser.js';

/** Each line: cells separated by "|", one per column of `xs`. "x<" = left edge, "x>" = right edge. */
const page = (xs, text) => text.trim().split('\n').flatMap((line, i) => line.split('|').flatMap((cell, c) => {
  const str = cell.trim(), w = str.length * 4.5, x = parseInt(xs[c]);
  return str ? [{ str, w, x: xs[c].endsWith('>') ? x - w : x, y: 780 - i * 14 }] : [];
}));
const bank = (name, xs, text, amounts, { status = 'verified', first, last } = {}) => test(name, () => {
  const r = parseStatement([page(xs, text)]);
  assert.deepEqual(r.transactions.map(t => t.amount), amounts.map(a => Math.round(a * 100)));
  assert.equal(r.check.status, status);
  if (first) assert.equal(r.transactions[0].date, first);
  if (last) assert.equal(r.transactions.at(-1).date, last);
});
const APRIL = { first: '2026-04-03', last: '2026-04-17' };

bank('US, daily ending balance, dates without zeros', ['30<', '80<', '130<', '400>', '480>', '560>'], `
|| Statement period April 1, 2026 - April 30, 2026
 | Check | | Deposits/ | Withdrawals/ | Ending daily
Date | Number | Description | Additions | Subtractions | balance
4/3 | | Payroll Acme Corp | 2,450.00 | | 5,660.45
4/9 | 1043 | Check | | 1,200.00 |
4/9 | | Purchase authorized on 04/08 Grocery S384 | | 56.78 | 4,403.67
4/17 | | Zelle From J Smith | 100.00 | | 4,503.67
Ending balance on 4/30 | | | | | 4,503.67
Totals | | | $2,550.00 | $1,256.78 |`, [2450, -1200, -56.78, 100], { ...APRIL, status: 'verified-running' });

bank('US, sections with totals and a summary', ['30<', '100<', '540>'], `
Your checking account | for April 1, 2026 to April 30, 2026 |
Beginning balance on April 1, 2026 | | $3,210.45
Deposits and other additions | | 2,550.00
Withdrawals and other subtractions | | -1,256.78
Ending balance on April 30, 2026 | | $4,503.67
Deposits and other additions
Date | Description | Amount
04/03/26 | ACME CORP DES:PAYROLL ID:12345 | 2,450.00
04/09/26 | Zelle payment from J SMITH | 100.00
Total deposits and other additions | | $2,550.00
Withdrawals and other subtractions
Date | Description | Amount
04/10/26 | CHECKCARD 0408 GROCERY | -56.78
04/17/26 | RENT PAYMENT | -1,200.00
Total withdrawals and other subtractions | | -$1,256.78`, [2450, 100, -56.78, -1200], APRIL);

bank('US, unsigned sections, checks paid with the date in the middle', ['30<', '100<', '400<', '540>'], `
CHECKING SUMMARY | | April 01, 2026 through April 30, 2026
Beginning Balance | | | $3,210.45
Deposits and Additions | | | 2,550.00
Checks Paid | | | -1,200.00
ATM & Debit Card Withdrawals | | | -56.78
Ending Balance | | | $4,503.67
DEPOSITS AND ADDITIONS
DATE | DESCRIPTION | | AMOUNT
04/03 | Acme Corp Payroll PPD ID: 123 | | $2,450.00
04/09 | Zelle Payment From J Smith | | 100.00
Total Deposits and Additions | | | $2,550.00
CHECKS PAID
CHECK NO. | DESCRIPTION | DATE PAID | AMOUNT
1043 ^ | | 04/10 | $1,200.00
Total Checks Paid | | | $1,200.00
ATM & DEBIT CARD WITHDRAWALS
DATE | DESCRIPTION | | AMOUNT
04/17 | Card Purchase 04/16 Grocery | | $56.78
Total ATM & Debit Card Withdrawals | | | $56.78`, [2450, 100, -1200, -56.78], APRIL);

bank('US online bank, spaced signs and month names', ['30<', '90<', '300<', '460>', '560>'], `
| Apr 1 - Apr 30, 2026
DATE | DESCRIPTION | CATEGORY | AMOUNT | BALANCE
Apr 1 | Opening Balance | | | $3,210.45
Apr 3 | Direct Deposit Acme | Credit | + $2,450.00 | $5,660.45
Apr 9 | Check 1043 | Debit | - $1,200.00 | $4,460.45
Apr 17 | Grocery | Debit | - $56.78 | $4,403.67
Apr 30 | Closing Balance | | | $4,403.67`, [2450, -1200, -56.78], APRIL);

bank('UK, payment type column, date once', ['30<', '90<', '120<', '400>', '480>', '560>'], `
| 1 April to 30 April 2026
Date | Payment type and details | | Paid out | Paid in | Balance
31 Mar 26 | | BALANCE BROUGHT FORWARD | | | 3,210.45
03 Apr 26 | CR | ACME LTD SALARY | | 2,450.00 | 5,660.45
09 Apr 26 | ))) | COFFEE SHOP LONDON | 6.78 | |
 | DD | COUNCIL TAX | 50.00 | |
 | SO | RENT | 1,200.00 | | 4,403.67
17 Apr 26 | BP | J SMITH | | 100.00 | 4,503.67
30 Apr 26 | | BALANCE CARRIED FORWARD | | | 4,503.67`, [2450, -6.78, -50, -1200, 100], APRIL);

bank('UK, pound sign in the headers', ['30<', '90<', '300<', '400>', '480>', '560>'], `
| 01 April 2026 to 30 April 2026
Date | Description | Type | Money In (£) | Money Out (£) | Balance (£)
03 Apr 26 | ACME LTD | BGC | 2,450.00 | | 5,660.45
09 Apr 26 | RENT | SO | | 1,200.00 | 4,460.45
17 Apr 26 | GROCERY | DEB | | 56.78 | 4,403.67`, [2450, -1200, -56.78], { ...APRIL, status: 'verified-running' });

bank('UK building society, £Out £In', ['30<', '90<', '400>', '480>', '560>'], `
| Statement date 30 April 2026
Date | Description | £ Out | £ In | £ Balance
01 Apr | Balance from statement 12 dated 31/03/2026 | | | 3,210.45
03 Apr | Bank credit ACME | | 2,450.00 | 5,660.45
09 Apr | Direct debit RENT | 1,200.00 | |
 | Contactless GROCERY | 56.78 | | 4,403.67
17 Apr | Transfer from J SMITH | | 100.00 | 4,503.67`, [2450, -1200, -56.78, 100], { ...APRIL, status: 'verified-running' });

bank('UK, ordinal dates', ['30<', '90<', '400>', '480>', '560>'], `
| Your account summary for 1st Apr 2026 to 30th Apr 2026
Date | Description | Money in | Money out | £ Balance
 | Balance brought forward from previous statement | | | 3,210.45
3rd Apr | FASTER PAYMENTS RECEIPT ACME | 2,450.00 | | 5,660.45
9th Apr | STANDING ORDER RENT | | 1,200.00 | 4,460.45
17th Apr | CARD PAYMENT GROCERY | | 56.78 | 4,403.67
30th Apr | Balance carried forward to next statement | | | 4,403.67`, [2450, -1200, -56.78], APRIL);

bank('UK, Start balance and End balance', ['30<', '90<', '400>', '480>', '560>'], `
| 01 - 30 April 2026
Date | Description | Money out | Money in | Balance
1 Apr | Start balance | | | 3,210.45
3 Apr | Direct credit from Acme | | 2,450.00 | 5,660.45
9 Apr | Standing order to Rent | 1,200.00 | | 4,460.45
17 Apr | Card payment to Grocery | 56.78 | | 4,403.67
30 Apr | End balance | | | 4,403.67`, [2450, -1200, -56.78], APRIL);

bank('UK app bank, currency in brackets, newest first', ['30<', '110<', '460>', '560>'], `
| 01/04/2026 - 30/04/2026
Date | Description | (GBP) Amount | (GBP) Balance
17/04/2026 | GROCERY LONDON GBR | -56.78 | 4,403.67
09/04/2026 | RENT | -1,200.00 | 4,460.45
03/04/2026 | ACME LTD (Faster Payments) | 2,450.00 | 5,660.45`, [2450, -1200, -56.78], { ...APRIL, status: 'verified-running' });

bank('App bank, IN and OUT columns', ['30<', '110<', '200<', '400>', '480>', '560>'], `
DATE | TYPE | TRANSACTION | IN | OUT | ACCOUNT BALANCE
01/04/2026 | OPENING BALANCE | | | | £3,210.45
03/04/2026 | FASTER PAYMENT | ACME LTD | £2,450.00 | | £5,660.45
09/04/2026 | DIRECT DEBIT | RENT | | £1,200.00 | £4,460.45
17/04/2026 | CONTACTLESS | GROCERY | | £56.78 | £4,403.67
30/04/2026 | CLOSING BALANCE | | | | £4,403.67`, [2450, -1200, -56.78], APRIL);

bank('App bank, "Apr 3, 2026" dates and a product summary', ['30<', '120<', '400>', '480>', '560>'], `
EUR Statement | Generated on the May 2, 2026
Product | Opening balance | Money out | Money in | Closing balance
Account (Current Account) | €3,210.45 | €1,256.78 | €2,450.00 | €4,403.67
Account transactions from April 1, 2026 to April 30, 2026
Date | Description | Money out | Money in | Balance
Apr 3, 2026 | Transfer from ACME | | €2,450.00 | €5,660.45
Apr 9, 2026 | Rent | €1,200.00 | | €4,460.45
Apr 17, 2026 | Grocery | €56.78 | | €4,403.67`, [2450, -1200, -56.78], { ...APRIL, status: 'verified-running' });

bank('Canada, dollar signs in the headers, date once', ['30<', '90<', '400>', '480>', '560>'], `
| From April 1, 2026 to April 30, 2026
Date | Description | Withdrawals ($) | Deposits ($) | Balance ($)
 | Opening Balance | | | 3,210.45
03 Apr | Payroll Deposit ACME | | 2,450.00 | 5,660.45
09 Apr | Online Banking transfer - 1234 | 1,200.00 | |
 | Contactless Interac purchase - 5678 | 56.78 | | 4,403.67
17 Apr | e-Transfer - Autodeposit J SMITH | | 100.00 | 4,503.67
 | Closing Balance | | | $4,503.67`, [2450, -1200, -56.78, 100], APRIL);

bank('Canada, glued dates in the fourth column', ['30<', '330>', '410>', '430<', '560>'], `
Statement From - To | | | MAR 31/26 - APR 30/26
Description | Withdrawals | Deposits | Date | Balance
STARTING BALANCE | | | MAR31 | 3,210.45
ACME PAYROLL | | 2,450.00 | APR03 | 5,660.45
RENT PMT | 1,200.00 | | APR09 | 4,460.45
GROCERY | 56.78 | | APR17 | 4,403.67`, [2450, -1200, -56.78], { ...APRIL, status: 'verified-running' });

bank('Australia, CR after the balance', ['30<', '90<', '400>', '480>', '560>'], `
| Statement period 1 Apr 2026 - 30 Apr 2026
Date | Transaction | Debit | Credit | Balance
01 Apr | 2026 OPENING BALANCE | | | $3,210.45 CR
03 Apr | Direct Credit ACME SALARY | | 2,450.00 | $5,660.45 CR
09 Apr | Transfer to RENT | 1,200.00 | | $4,460.45 CR
17 Apr | GROCERY SYDNEY AU | 56.78 | | $4,403.67 CR
30 Apr | 2026 CLOSING BALANCE | | | $4,403.67 CR`, [2450, -1200, -56.78], APRIL);

bank('Australia, the word "blank" in empty cells', ['30<', '90<', '400>', '480>', '560>'], `
Date | Transaction Details | Withdrawals ($) | Deposits ($) | Balance ($)
2026 | | | |
01 APR | OPENING BALANCE | blank | blank | 3,210.45
03 APR | TRANSFER FROM ACME | blank | 2,450.00 | 5,660.45
09 APR | PAYMENT TO RENT | 1,200.00 | blank | 4,460.45
17 APR | VISA DEBIT PURCHASE GROCERY | 56.78 | blank | 4,403.67
 | TOTALS AT END OF PAGE | $1,256.78 | $2,450.00 | $4,403.67`, [2450, -1200, -56.78], { ...APRIL, status: 'verified-running' });

bank('Euro app bank, plus signs and a booking date', ['30<', '330<', '540>'], `
Description | Booking Date | Amount
Acme GmbH | 03.04.2026 | +2.450,00€
Rent | 09.04.2026 | -1.200,00€
Grocery | 17.04.2026 | -56,78€
Your previous balance | | +3.210,45€
Outgoing transactions | | -1.256,78€
Incoming transactions | | +2.450,00€
Your new balance | | +4.403,67€`, [2450, -1200, -56.78], APRIL);

bank('Year written in words, December and January, with a later offer date', ['30<', '90<', '460>', '560>'], `
| Statement period: December 10, 2024 to January 9, 2025
| Transfer your balance before December 31, 2025 and save
Date | Description | Amount | Balance
Dec 12 | Salary | 2,450.00 | 5,660.45
Jan 3 | Rent | -1,200.00 | 4,460.45`, [2450, -1200], { status: 'verified-running', first: '2024-12-12', last: '2025-01-03' });

const RUN = { ...APRIL, status: 'verified-running' };
const CENTS = [2450, -1200, -56.78];

bank('France, value date, dots, balances with a date', ['30<', '80<', '400<', '480>', '560>'], `
| RELEVE DE COMPTE du 01/04/2026 au 30/04/2026
Date | Nature des opérations | Valeur | Débit | Crédit
 | SOLDE CREDITEUR AU 31/03/2026 | | | 3.210,45
03.04 | VIR SEPA RECU ACME | 03.04 | | 2.450,00
09.04 | PRLV SEPA LOYER | 09.04 | 1.200,00 |
17.04 | FACTURE CARTE DU 160426 EPICERIE | 17.04 | 56,78 |
 | TOTAL DES OPERATIONS | | 1.256,78 | 2.450,00
 | SOLDE CREDITEUR AU 30/04/2026 | | | 4.403,67`, CENTS, APRIL);

bank('France, columns "Débit euros / Crédit euros", spaces in the thousands', ['30<', '90<', '150<', '480>', '560>'], `
| | Relevé n° 4 du 30 avril 2026
Date | Date valeur | Opération | Débit EUROS | Crédit EUROS
 | | Ancien solde au 31.03.26 | | 3 210,45
03/04/2026 | 03/04/2026 | VIR ACME | | 2 450,00
09/04/2026 | 09/04/2026 | LOYER | 1 200,00 |
17/04/2026 | 16/04/2026 | CARTE EPICERIE | 56,78 |
 | | Nouveau solde au 30.04.26 | | 4 403,67`, CENTS, APRIL);

bank('France, asterisk and francs-free footer', ['30<', '90<', '400>', '480>', '560>'], `
| Votre relevé de compte Avril 2026
Date | Libellé | Débit (¤) | Crédit (¤) | Solde (¤)
 | Solde précédent au 31/03/26 | | | + 3 210,45
03/04 | VIREMENT ACME | | + 2 450,00 |
09/04 | LOYER | - 1 200,00 | |
17/04 | EPICERIE | - 56,78 | |
 | Solde au 30/04/26 | | | + 4 403,67`, CENTS, APRIL);

bank('Germany, booking and value date, minus after the amount', ['30<', '80<', '130<', '560>'], `
| | Kontoauszug 4/2026 | EUR
Buchung | Wert | Verwendungszweck | Betrag
 | | Kontostand am 31.03.2026 | 3.210,45 +
03.04. | 03.04. | GEHALT ACME | 2.450,00 +
09.04. | 09.04. | MIETE | 1.200,00 -
17.04. | 17.04. | KARTENZAHLUNG LEBENSMITTEL | 56,78 -
 | | Kontostand am 30.04.2026 | 4.403,67 +`, CENTS, APRIL);

bank('Germany, S and H, old and new balance', ['30<', '80<', '130<', '560>'], `
Bu-Tag | Wert | Vorgang | Betrag
 | | alter Kontostand vom 31.03.2026 | 3.210,45 H
03.04. | 03.04. | Gehalt ACME | 2.450,00 H
09.04. | 09.04. | Dauerauftrag Miete | 1.200,00 S
17.04. | 17.04. | Basislastschrift Lebensmittel | 56,78 S
 | | neuer Kontostand vom 30.04.2026 | 4.403,67 H`, CENTS, APRIL);

bank('Germany, direct bank, two dated columns and no balance per row', ['30<', '110<', '560>'], `
Alter Saldo | | 3.210,45 Euro
Buchung | Buchung / Verwendungszweck | Betrag (EUR)
Valuta | |
03.04.2026 | Gutschrift ACME | 2.450,00
03.04.2026 | GEHALT APRIL |
09.04.2026 | Dauerauftrag Vermieter | -1.200,00
09.04.2026 | MIETE |
17.04.2026 | Lastschrift Markt | -56,78
17.04.2026 | EINKAUF |
Neuer Saldo | | 4.403,67 Euro`, CENTS, APRIL);

bank('Spain, two dates and a running balance', ['30<', '90<', '150<', '480>', '560>'], `
| | Extracto del 01/04/2026 al 30/04/2026
F. Oper. | F. Valor | Concepto | Importe | Saldo
 | | SALDO ANTERIOR | | 3.210,45
03/04 | 03/04 | TRANSFERENCIA DE ACME | 2.450,00 | 5.660,45
09/04 | 09/04 | ALQUILER | -1.200,00 | 4.460,45
17/04 | 17/04 | COMPRA SUPERMERCADO | -56,78 | 4.403,67
 | | SALDO A SU FAVOR | | 4.403,67`, CENTS, { ...APRIL, status: 'verified-running' });

bank('Italy, movimenti dare e avere', ['30<', '90<', '150<', '420>', '500>'], `
| | ESTRATTO CONTO AL 30/04/2026
Data | Valuta | Descrizione | Movimenti Dare | Movimenti Avere
 | | SALDO INIZIALE AL 31/03/2026 | | 3.210,45
03/04/26 | 03/04/26 | BONIFICO ACME | | 2.450,00
09/04/26 | 09/04/26 | AFFITTO | 1.200,00 |
17/04/26 | 16/04/26 | PAGAMENTO POS | 56,78 |
 | | SALDO FINALE AL 30/04/2026 | | 4.403,67`, CENTS, APRIL);

bank('Netherlands, Af and Bij', ['30<', '90<', '480>', '560>'], `
| Rekeningafschrift 01-04-2026 t/m 30-04-2026
Datum | Omschrijving | Bedrag af | Bedrag bij
 | Vorig saldo | | 3.210,45
03-04 | SEPA Overboeking ACME | | 2.450,00
09-04 | SEPA Incasso HUUR | 1.200,00 |
17-04 | Betaalpas WINKEL | 56,78 |
 | Nieuw saldo | | 4.403,67`, CENTS, APRIL);

bank('Belgium and Netherlands, app export with one amount', ['30<', '110<', '480>', '560>'], `
Date | Description | Amount | Balance
2026-04-03 | ACME | € 2.450,00 | € 5.660,45
2026-04-09 | Rent | € -1.200,00 | € 4.460,45
2026-04-17 | Shop | € -56,78 | € 4.403,67`, CENTS, RUN);

bank('Switzerland, apostrophes and closing balance line', ['30<', '90<', '400>', '480>', '500<', '620>'], `
| Kontoauszug 01.04.2026 - 30.04.2026
Datum | Text | Belastung | Gutschrift | Valuta | Saldo
01.04.2026 | Kontostand | | | | 3'210.45
03.04.2026 | Gutschrift ACME | | 2'450.00 | 03.04.2026 | 5'660.45
09.04.2026 | Dauerauftrag Miete | 1'200.00 | | 09.04.2026 | 4'460.45
17.04.2026 | Einkauf Laden | 56.78 | | 17.04.2026 | 4'403.67`, CENTS, RUN);

bank('Portugal, movement and value date', ['30<', '90<', '150<', '400>', '480>', '560>'], `
| | EXTRATO DE 2026/04/01 A 2026/04/30
Data Mov. | Data Valor | Descrição | Débito | Crédito | Saldo
 | | SALDO INICIAL | | | 3.210,45
2026/04/03 | 2026/04/03 | TRF DE ACME | | 2.450,00 | 5.660,45
2026/04/09 | 2026/04/09 | RENDA | 1.200,00 | | 4.460,45
2026/04/17 | 2026/04/17 | COMPRA 1234 LOJA | 56,78 | | 4.403,67
 | | SALDO FINAL | | | 4.403,67`, CENTS, APRIL);

bank('Brazil, app bank, day total in the heading', ['30<', '120<', '480>'], `
| | Período 01 de abril de 2026 a 30 de abril de 2026
Saldo inicial | | 3.210,45
Data | Descrição | Valor
03 ABR 2026 | Transferência recebida ACME | +2.450,00
09 ABR 2026 | Aluguel | -1.200,00
17 ABR 2026 | Compra no débito Mercado | -56,78
Saldo final do período | | 4.403,67`, CENTS, APRIL);

bank('Mexico, two dates, no year on the rows', ['30<', '80<', '130<', '400>', '480>', '560>'], `
| | Periodo DEL 01/04/2026 AL 30/04/2026
OPER | LIQ | DESCRIPCION | CARGOS | ABONOS | SALDO
 | | SALDO ANTERIOR | | | 3,210.45
03/ABR | 03/ABR | SPEI RECIBIDO ACME | | 2,450.00 | 5,660.45
09/ABR | 09/ABR | RENTA | 1,200.00 | | 4,460.45
17/ABR | 16/ABR | TIENDA | 56.78 | | 4,403.67`, CENTS, RUN);

bank('Colombia and Argentina, day first, negative amounts', ['30<', '90<', '400>', '480>'], `
| DESDE: 2026/04/01 HASTA: 2026/04/30
FECHA | DESCRIPCIÓN | VALOR | SALDO
3/04 | PAGO DE NOMINA ACME | 2,450.00 | 5,660.45
9/04 | ARRIENDO | -1,200.00 | 4,460.45
17/04 | COMPRA EN TIENDA | -56.78 | 4,403.67`, CENTS, RUN);

bank('India, particulars, cheque number, Cr after the balance', ['30<', '90<', '150<', '290<', '480>', '560>', '640>'], `
| | Statement for the period 01-04-2026 to 30-04-2026
Txn Date | Value Date | Description | Ref No./Cheque No. | Debit | Credit | Balance
1 Apr 2026 | 1 Apr 2026 | OPENING BALANCE | | | | 3,210.45
3 Apr 2026 | 3 Apr 2026 | BY TRANSFER-NEFT*ACME | TRANSFER FROM 4897691162095 | | 2,450.00 | 5,660.45
9 Apr 2026 | 9 Apr 2026 | TO TRANSFER-UPI/DR/6099/RENT | TRANSFER TO 4897690162095 | 1,200.00 | | 4,460.45
17 Apr 2026 | 17 Apr 2026 | by debit card SHOP | | 56.78 | | 4,403.67`, CENTS, RUN);

bank('India, S No. first, amount with (Dr) and (Cr)', ['30<', '60<', '120<', '210<', '460>', '560>'], `
S No. | Value Date | Transaction Date | Transaction Remarks | Amount (INR) | Balance (INR)
1 | 03/04/2026 | 03/04/2026 | NEFT ACME | 2,450.00(Cr) | 5,660.45(Cr)
2 | 09/04/2026 | 09/04/2026 | UPI RENT | 1,200.00(Dr) | 4,460.45(Cr)
3 | 17/04/2026 | 17/04/2026 | POS SHOP | 56.78(Dr) | 4,403.67(Cr)`, CENTS, RUN);

bank('South Africa, Cr after credits, nothing after debits', ['30<', '80<', '460>', '560>'], `
| Statement Period : 1 April 2026 to 30 April 2026
Date | Description | Amount | Balance
 | Opening Balance | | 3,210.45 Cr
03 Apr | FNB App Payment From Acme | 2,450.00Cr | 5,660.45 Cr
09 Apr | Magtape Debit Rent | 1,200.00 | 4,460.45 Cr
17 Apr | POS Purchase Shop | 56.78 | 4,403.67 Cr
 | Closing Balance | | 4,403.67 Cr`, CENTS, APRIL);

bank('Singapore, balance brought forward, no commas lost', ['30<', '80<', '130<', '400>', '480>', '560>'], `
| | 01 APR 2026 TO 30 APR 2026
Date | Value | Description | Withdrawal | Deposit | Balance
 | | BALANCE B/F | | | 3,210.45
03 APR | 03 APR | FAST PAYMENT ACME | | 2,450.00 | 5,660.45
09 APR | 09 APR | GIRO RENT | 1,200.00 | | 4,460.45
17 APR | 16 APR | DEBIT PURCHASE SHOP | 56.78 | | 4,403.67
 | | BALANCE C/F | | | 4,403.67`, CENTS, APRIL);

test('A row counter stays out of the description', () => {
  const r = parseStatement([page(['30<', '60<', '150<', '460>', '560>'], `
S No. | Transaction Date | Remarks | Amount | Balance
1 | 03/04/2026 | NEFT ACME | 2,450.00(Cr) | 5,660.45(Cr)
2 | 19/04/2026 | UPI RENT | 1,200.00(Dr) | 4,460.45(Cr)`)]);
  assert.deepEqual(r.transactions.map(t => [t.date, t.description, t.amount]), [['2026-04-03', 'NEFT ACME', 245000], ['2026-04-19', 'UPI RENT', -120000]]);
});
