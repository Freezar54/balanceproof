// Builds synthetic bank statements (fake data, no real customer) in tests/fixtures/*.pdf.
// Each layout mimics a common real-world style: French Débit/Crédit, US running balance, German signed amounts.
import { PDFDocument, StandardFonts } from 'pdf-lib';
import { writeFile, mkdir } from 'node:fs/promises';

const DIR = new URL('./fixtures/', import.meta.url);

async function make(name, pagesSpec) {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  for (const lines of pagesSpec) {
    const page = doc.addPage([595, 842]);
    for (const { y, cells } of lines) {
      for (const [text, x, align = 'left'] of cells) {
        const w = font.widthOfTextAtSize(text, 9);
        page.drawText(text, { x: align === 'right' ? x - w : x, y, size: 9, font });
      }
    }
  }
  await writeFile(new URL(name, DIR), await doc.save());
}

/** rows: [[...cells]] placed from y downward, 14pt apart; continuation lines are arrays too. */
const stack = (y0, rows) => rows.map((cells, i) => ({ y: y0 - i * 14, cells }));

export async function makeAll() {
  await mkdir(DIR, { recursive: true });

  // --- French: Date | Libellé | Valeur | Débit | Crédit, two pages, wrapped description, totals line
  const frHead = [['Date', 50], ['Libellé', 110], ['Valeur', 330], ['Débit', 450, 'right'], ['Crédit', 530, 'right']];
  await make('fr-debit-credit.pdf', [
    [
      { y: 800, cells: [['BANQUE EXEMPLE - Relevé de compte courant', 50]] },
      { y: 785, cells: [['Période du 01/01/2026 au 31/01/2026', 50]] },
      ...stack(740, [
        frHead,
        [['Solde précédent au 31/12/2025', 110], ['2 500,00', 530, 'right']],
        [['02/01', 50], ['PRLV SEPA EDF', 110], ['02/01', 330], ['89,90', 450, 'right']],
        [['05/01', 50], ['CB CARREFOUR 03/01', 110], ['05/01', 330], ['64,32', 450, 'right']],
        [['08/01', 50], ['VIR SEPA RECU / DE: CLIENT ALPHA', 110], ['08/01', 330], ['1 250,00', 530, 'right']],
        [['REF: FACTURE 2026-001', 110]],
        [['15/01', 50], ['LOYER JANVIER', 110], ['15/01', 330], ['750,00', 450, 'right']],
      ]),
      { y: 40, cells: [['Page 1/2', 280]] },
    ],
    [
      ...stack(780, [
        frHead,
        [['20/01', 50], ['CB AMAZON MARKETPLACE', 110], ['21/01', 330], ['1 015,49', 450, 'right']],
        [['28/01', 50], ['REMBOURSEMENT SECU', 110], ['28/01', 330], ['23,10', 530, 'right']],
        [['Total des opérations', 110], ['1 919,71', 450, 'right'], ['1 273,10', 530, 'right']],
        [['Nouveau solde au 31/01/2026', 110], ['1 853,39', 530, 'right']],
      ]),
      { y: 40, cells: [['Page 2/2', 280]] },
    ],
  ]);

  // --- US: month/day dates crossing New Year, Withdrawals | Deposits | Balance
  const us = closing => [[
    { y: 800, cells: [['EXAMPLE BANK - Checking Account Statement', 50]] },
    { y: 785, cells: [['Statement Period: 12/15/2025 - 01/14/2026', 50]] },
    ...stack(740, [
      [['Date', 50], ['Description', 100], ['Withdrawals', 400, 'right'], ['Deposits', 470, 'right'], ['Balance', 550, 'right']],
      [['Beginning Balance', 100], ['$3,210.45', 550, 'right']],
      [['12/16', 50], ['PAYROLL ACME CORP', 100], ['2,450.00', 470, 'right'], ['5,660.45', 550, 'right']],
      [['12/22', 50], ['CHECK #1043', 100], ['1,200.00', 400, 'right'], ['4,460.45', 550, 'right']],
      [['12/31', 50], ['AMAZON.COM*AB12', 100], ['56.78', 400, 'right'], ['4,403.67', 550, 'right']],
      [['01/03', 50], ['ZELLE FROM J SMITH', 100], ['100.00', 470, 'right'], ['4,503.67', 550, 'right']],
      [['01/09', 50], ['ATM WITHDRAWAL', 100], ['200.00', 400, 'right'], ['4,303.67', 550, 'right']],
      [['Ending Balance', 100], [closing, 550, 'right']],
    ]),
  ]];
  await make('us-running-balance.pdf', us('$4,303.67'));
  await make('us-mismatch.pdf', us('$4,303.76'));

  // --- India: Withdrawal Amt. | Deposit Amt. | Closing Balance, lakh grouping, two-digit years, running balance
  await make('india.pdf', [[
    { y: 800, cells: [['EXAMPLE BANK LTD - Statement of account (INR)', 40]] },
    { y: 785, cells: [['From: 01/04/2026  To: 30/04/2026', 40]] },
    ...stack(740, [
      [['Date', 40], ['Narration', 95], ['Chq./Ref.No.', 235], ['Value Dt', 315], ['Withdrawal Amt.', 430, 'right'], ['Deposit Amt.', 495, 'right'], ['Closing Balance', 565, 'right']],
      [['01/04/26', 40], ['UPI-GROCERY STORE', 95], ['609112345678', 235], ['01/04/26', 315], ['1,250.00', 430, 'right'], ['1,48,750.00', 565, 'right']],
      [['07/04/26', 40], ['NEFT CR-ACME LTD', 95], ['N105260012345', 235], ['07/04/26', 315], ['2,00,000.00', 495, 'right'], ['3,48,750.00', 565, 'right']],
      [['INVOICE 114', 95]],
      [['15/04/26', 40], ['OFFICE RENT', 95], ['609198765432', 235], ['15/04/26', 315], ['45,000.00', 430, 'right'], ['3,03,750.00', 565, 'right']],
      [['22/04/26', 40], ['ELECTRICITY BILL', 95], ['609255512345', 235], ['22/04/26', 315], ['3,420.50', 430, 'right'], ['3,00,329.50', 565, 'right']],
      [['30/04/26', 40], ['INTEREST PAID', 95], ['30/04/26', 315], ['812.00', 495, 'right'], ['3,01,141.50', 565, 'right']],
    ]),
  ]]);

  // --- Brazil: one "Valor" column with D or C, balance of the day on its own line
  await make('brazil.pdf', [[
    { y: 800, cells: [['BANCO EXEMPLO - Extrato de conta corrente', 40]] },
    { y: 785, cells: [['Período: 01/04/2026 a 30/04/2026', 40]] },
    ...stack(740, [
      [['Data', 40], ['Histórico', 110], ['Documento', 300], ['Valor R$', 460, 'right'], ['Saldo R$', 555, 'right']],
      [['SALDO ANTERIOR', 110], ['4.200,00 C', 555, 'right']],
      [['02/04/2026', 40], ['PIX RECEBIDO CLIENTE ALFA', 110], ['104512', 300], ['2.500,00 C', 460, 'right']],
      [['02/04/2026', 40], ['PAGAMENTO DE BOLETO', 110], ['104513', 300], ['380,90 D', 460, 'right']],
      [['02/04/2026', 40], ['SALDO DO DIA', 110], ['6.319,10 C', 555, 'right']],
      [['10/04/2026', 40], ['ALUGUEL', 110], ['104871', 300], ['1.850,00 D', 460, 'right'], ['4.469,10 C', 555, 'right']],
      [['28/04/2026', 40], ['TARIFA PACOTE', 110], ['105220', 300], ['39,90 D', 460, 'right'], ['4.429,20 C', 555, 'right']],
      [['SALDO FINAL', 110], ['4.429,20 C', 555, 'right']],
    ]),
  ]]);

  // --- German: Buchungstag | Wert | Verwendungszweck | Betrag, signed amounts with full dates
  await make('de-signed.pdf', [[
    { y: 800, cells: [['Beispielbank - Kontoauszug 1/2026', 50]] },
    ...stack(750, [
      [['Buchungstag', 50], ['Wert', 115], ['Verwendungszweck', 170], ['Betrag (EUR)', 540, 'right']],
      [['Alter Kontostand vom 31.12.2025', 170], ['+1.000,00', 540, 'right']],
      [['02.01.2026', 50], ['02.01.2026', 115], ['Lastschrift Stadtwerke München', 170], ['-45,60', 540, 'right']],
      [['05.01.2026', 50], ['05.01.2026', 115], ['Gehalt Januar Muster GmbH', 170], ['+2.850,00', 540, 'right']],
      [['07.01.2026', 50], ['06.01.2026', 115], ['Kartenzahlung REWE', 170], ['-123,45', 540, 'right']],
      [['30.01.2026', 50], ['30.01.2026', 115], ['Dauerauftrag Miete', 170], ['-1.100,00', 540, 'right']],
      [['Neuer Kontostand vom 30.01.2026', 170], ['+2.580,95', 540, 'right']],
    ]),
  ]]);

  // --- No header: ISO dates, unsigned amount + running balance (signs must come from the balance)
  await make('noheader-iso.pdf', [[
    { y: 800, cells: [['Account activity', 50]] },
    ...stack(770, [
      [['Previous balance', 50], ['1,000.00', 500, 'right']],
      [['2026-03-02 Coffee shop', 50], ['3.50', 420, 'right'], ['996.50', 500, 'right']],
      [['2026-03-03 Refund', 50], ['10.00', 420, 'right'], ['1,006.50', 500, 'right']],
      [['2026-03-05 Groceries', 50], ['45.20', 420, 'right'], ['961.30', 500, 'right']],
    ]),
  ]]);

  // --- Scanned-like: a page with no text layer
  const scan = await PDFDocument.create();
  scan.addPage([595, 842]).drawRectangle({ x: 50, y: 50, width: 100, height: 100 });
  await writeFile(new URL('scanned.pdf', DIR), await scan.save());
}

if (import.meta.url === `file:///${process.argv[1].replace(/\\/g, '/')}`) await makeAll();
