# BalanceProof

**Bank statement PDF to Excel, CSV or OFX, with proof that no row was missed.**

Use it now, free and without an account: **https://freezar54.github.io/balanceproof/**

![A bank statement converted to a table, with opening balance plus transactions equal to the closing balance](web/og.png)

## What it does

- Reads a bank statement (PDF, scan or photo) and turns it into rows.
- Adds the rows to the opening balance and compares the result with the closing balance printed on the statement. Green: it matches. Red: the exact difference is shown.
- Exports to Excel, CSV, OFX, or CSV laid out for QuickBooks Online.
- Reads local formats: `1,234.56`, `1.234,56`, `1 234,56`, `1,23,456.78`, day first or month first, column names in 11 languages.
- Works in the browser. The statement is not uploaded.

## Limits

- Tested with made-up statements in many layouts. Your bank may use another one: check the badge, and [open an issue](https://github.com/Freezar54/balanceproof/issues/new) with the bank name only. Issues are public: never post a statement.
- Scans and photos can be misread. They get the green badge only when both the opening and the closing balance match.
- Latin alphabet only for now.

Free: unlimited checks and 3 downloads per day. Pro removes the limit: €9 per month or €79 per year.

## Guides

[Statement to Excel](https://freezar54.github.io/balanceproof/bank-statement-to-excel/) ·
[PDF to OFX](https://freezar54.github.io/balanceproof/bank-statement-pdf-to-ofx/) ·
[PDF to QuickBooks Online](https://freezar54.github.io/balanceproof/bank-statement-pdf-to-quickbooks/) ·
[PDF to Xero](https://freezar54.github.io/balanceproof/bank-statement-pdf-to-xero/) ·
[Credit card statements](https://freezar54.github.io/balanceproof/credit-card-statement-to-excel/) ·
[Scans and photos](https://freezar54.github.io/balanceproof/scanned-bank-statement-to-excel/) ·
[UK statements](https://freezar54.github.io/balanceproof/uk-bank-statement-to-csv/) ·
[Indian statements](https://freezar54.github.io/balanceproof/indian-bank-statement-pdf-to-excel/)

## For developers

Plain JavaScript, no build step for the app. Bundled libraries: pdf.js and tesseract.js (both Apache-2.0).

```
npm install
npm test             # unit tests, plus 8,000 random made-up statements
npm run build        # home page in five languages, from tools/home.html
npm run announce     # tells search engines about the pages (IndexNow), after publishing
```

To run it locally on Windows, double-click `start.bat` (needs Python) and open http://127.0.0.1:8765/.

Notes shared between AI assistants (in French): `cerveau/`, with instructions in `AGENTS.md`.
