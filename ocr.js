// Reads scanned statements (pictures inside a PDF) with tesseract.js. Everything runs in the browser: the reader is loaded from this site, the PDF goes nowhere.
const DPI = 300, LONG_SIDE = 842; // pages are brought to A4 height, in points: the parser's distances expect a normal page size
const K = DPI / 72;

/** One tesseract page -> [{str, x, y, w}] in points, like a text PDF. Words closer than a wide space belong to the same cell. */
export function toItems(blocks, height) {
  const items = [];
  for (const line of (blocks || []).flatMap(b => b.paragraphs).flatMap(p => p.lines)) {
    const y = height - line.baseline.y0 / K, gap = (line.bbox.y1 - line.bbox.y0) / K * 0.6;
    let cell = null;
    for (const word of line.words) {
      const x = word.bbox.x0 / K, x2 = word.bbox.x1 / K;
      if (cell && x - (cell.x + cell.w) < gap) { cell.str += ' ' + word.text; cell.w = x2 - cell.x; }
      else items.push(cell = { str: word.text, x, y, w: x2 - x });
    }
  }
  return fixDates(items);
}

/** A thin slash is often missed ("1231" for "12/31"): put it back when the other dates of the column have one. */
function fixDates(items) {
  const dates = items.map(i => ({ x: i.x, m: /^\d\d([/.-])\d\d(?:\1(\d{4}|\d\d)|\1)?(?!\d)/.exec(i.str) })).filter(d => d.m);
  for (const item of items) {
    const near = dates.find(d => Math.abs(d.x - item.x) < 4);
    if (!near) continue;
    const sep = near.m[1], year = near.m[2]?.length || 0;
    const m = new RegExp(`^(\\d\\d)[/.-]?(\\d\\d)${year ? `[/.-]?(\\d{${year}})` : ''}(?=\\s|$)`).exec(item.str);
    if (m && +m[1] && +m[2] && Math.min(m[1], m[2]) <= 12 && Math.max(m[1], m[2]) <= 31) item.str = m.slice(1).join(sep) + item.str.slice(m[0].length);
  }
  return items;
}

/** data: Uint8Array of the PDF. onPage(number, count) is called before each page. Returns the same thing as extractPages. */
export async function readScan(pdfjsLib, data, password, onPage) {
  const { createWorker } = (await import('./vendor/ocr/tesseract.esm.min.js')).default;
  const at = path => new URL('./vendor/' + path, import.meta.url).href;
  const worker = await createWorker('eng', 1, {
    workerPath: at('ocr/worker.min.js'), corePath: at('ocr/tesseract-core-simd-lstm.wasm.js'), langPath: at('ocr'), workerBlobURL: false, cacheMethod: 'none',
  });
  const task = pdfjsLib.getDocument({ data, password, isEvalSupported: false, wasmUrl: at('wasm/') });
  try {
    await worker.setParameters({ tessedit_pageseg_mode: '4', user_defined_dpi: String(DPI) });
    const doc = await task.promise, pages = [], canvas = document.createElement('canvas');
    for (let i = 1; i <= doc.numPages; i++) {
      onPage(i, doc.numPages);
      const page = await doc.getPage(i), size = page.getViewport({ scale: 1 });
      const viewport = page.getViewport({ scale: LONG_SIDE / Math.max(size.width, size.height) * K });
      canvas.width = Math.round(viewport.width); canvas.height = Math.round(viewport.height);
      await page.render({ canvas, viewport, background: '#fff', intent: 'print' }).promise; // 'print' keeps going when the tab is in the background
      const { data: read } = await worker.recognize(canvas, { rotateAuto: true }, { blocks: true });
      pages.push(toItems(read.blocks, canvas.height / K));
    }
    return pages;
  } finally {
    await Promise.all([worker.terminate(), task.destroy()]);
  }
}
