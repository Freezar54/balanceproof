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

/** Removes shadows: each pixel is compared with the paper around it. Without this, a shadow on a photo hides the whole page. */
export function flatten(canvas, small) {
  const { width, height } = canvas, g = canvas.getContext('2d', { willReadFrequently: true }), STEP = 32;
  small.width = Math.ceil(width / STEP); small.height = Math.ceil(height / STEP);
  const image = g.getImageData(0, 0, width, height), px = image.data;
  const cols = small.width, sum = new Float64Array(cols * small.height), count = new Uint32Array(sum.length), grey = new Uint8Array(width * height);
  for (let i = 0; i < grey.length; i++) grey[i] = (px[i * 4] * 3 + px[i * 4 + 1] * 6 + px[i * 4 + 2]) / 10;
  // paper = average of the lighter half of each square, so that letters do not count
  let mean = new Float64Array(sum.length);
  for (const last of [false, true]) {
    sum.fill(0); count.fill(0);
    for (let y = 0, i = 0; y < height; y++) for (let x = 0, row = (y / STEP | 0) * cols; x < width; x++, i++) {
      const c = row + (x / STEP | 0);
      if (grey[i] >= mean[c]) { sum[c] += grey[i]; count[c]++; }
    }
    if (!last) mean = sum.map((v, c) => v / count[c]);
  }
  const s = small.getContext('2d'), paper = s.createImageData(small.width, small.height);
  sum.forEach((v, c) => { paper.data.fill(v / (count[c] || 1), c * 4, c * 4 + 3); paper.data[c * 4 + 3] = 255; });
  s.putImageData(paper, 0, 0);
  g.drawImage(small, 0, 0, small.width * STEP, small.height * STEP); // stretched back smoothly
  const back = g.getImageData(0, 0, width, height).data;
  for (let i = 0; i < grey.length; i++) px[i * 4] = px[i * 4 + 1] = px[i * 4 + 2] = Math.min(255, grey[i] * 255 / Math.max(back[i * 4], 1));
  g.putImageData(image, 0, 0);
}

async function withReader(use) {
  const { createWorker } = (await import('./vendor/ocr/tesseract.esm.min.js')).default;
  const worker = await createWorker('eng', 1, {
    workerPath: at('ocr/worker.min.js'), corePath: at('ocr/tesseract-core-simd-lstm.wasm.js'), langPath: at('ocr'), workerBlobURL: false, cacheMethod: 'none',
  });
  try {
    await worker.setParameters({ tessedit_pageseg_mode: '4', user_defined_dpi: String(DPI) });
    return await use(async canvas => {
      flatten(canvas, document.createElement('canvas'));
      const { data } = await worker.recognize(canvas, { rotateAuto: true }, { blocks: true });
      return toItems(data.blocks, canvas.height / K);
    });
  } finally {
    await worker.terminate();
  }
}
const at = path => new URL('./vendor/' + path, import.meta.url).href;
const sized = (canvas, width, height) => {
  const scale = LONG_SIDE / Math.max(width, height) * K;
  canvas.width = Math.round(width * scale); canvas.height = Math.round(height * scale);
  return scale;
};

/** data: Uint8Array of the PDF. onPage(number, count) is called before each page. Returns the same thing as extractPages. */
export const readScan = (pdfjsLib, data, password, onPage) => withReader(async read => {
  const task = pdfjsLib.getDocument({ data, password, isEvalSupported: false, wasmUrl: at('wasm/') });
  try {
    const doc = await task.promise, pages = [], canvas = document.createElement('canvas');
    for (let i = 1; i <= doc.numPages; i++) {
      onPage(i, doc.numPages);
      const page = await doc.getPage(i), size = page.getViewport({ scale: 1 });
      const viewport = page.getViewport({ scale: sized(canvas, size.width, size.height) });
      await page.render({ canvas, viewport, background: '#fff', intent: 'print' }).promise; // 'print' keeps going when the tab is in the background
      pages.push(await read(canvas));
    }
    return pages;
  } finally {
    await task.destroy();
  }
});

/** A picture (JPG, PNG, WebP): one page. */
export async function readPicture(file, onPage) {
  const picture = await createImageBitmap(file); // refused here if the file is not a picture
  onPage(1, 1);
  return withReader(async read => {
    const canvas = document.createElement('canvas');
    sized(canvas, picture.width, picture.height);
    canvas.getContext('2d').drawImage(picture, 0, 0, canvas.width, canvas.height);
    return [await read(canvas)];
  });
}
