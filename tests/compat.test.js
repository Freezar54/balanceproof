import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = f => readFileSync(new URL('../' + f, import.meta.url), 'utf8');

test('The site ships the pdf.js build made for older browsers, with compat.js loaded first', () => {
  for (const f of ['pdf.min.mjs', 'pdf.worker.min.mjs']) assert.ok(read('web/vendor/' + f) === read('node_modules/pdfjs-dist/legacy/build/' + f), f);
  for (const f of ['web/app.js', 'web/pdf-worker.js']) assert.match(read(f), /^import '\.\/compat\.js';/);
});
test('compat.js fills the two gaps', async () => {
  const saved = [Object.getOwnPropertyDescriptor(Promise, 'withResolvers'), Object.getOwnPropertyDescriptor(ReadableStream.prototype, Symbol.asyncIterator)];
  delete Promise.withResolvers;
  delete ReadableStream.prototype[Symbol.asyncIterator];
  try {
    await import('../web/compat.js');
    const { promise, resolve } = Promise.withResolvers();
    resolve(7);
    assert.equal(await promise, 7);
    const got = [];
    for await (const v of new ReadableStream({ start(c) { c.enqueue(1); c.enqueue(2); c.close(); } })) got.push(v);
    assert.deepEqual(got, [1, 2]);
  } finally {
    Object.defineProperty(Promise, 'withResolvers', saved[0]);
    Object.defineProperty(ReadableStream.prototype, Symbol.asyncIterator, saved[1]);
  }
});
