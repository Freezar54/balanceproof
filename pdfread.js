// Extract positioned text from a PDF with pdf.js. Shared by the browser app and the Node tests.
/** data: Uint8Array of the PDF. A protected PDF throws PasswordException without the right password. Returns [[{str, x, y, w}]] per page. */
export async function extractPages(pdfjsLib, data, password) {
  const task = pdfjsLib.getDocument({ data, password, isEvalSupported: false });
  const doc = await task.promise;
  const pages = [];
  for (let i = 1; i <= doc.numPages; i++) {
    const page = await doc.getPage(i);
    const tc = await page.getTextContent();
    pages.push(tc.items.filter(it => 'str' in it).map(it => ({ str: it.str, x: it.transform[4], y: it.transform[5], w: it.width })));
  }
  await task.destroy();
  return pages;
}
