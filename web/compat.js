// Features pdf.js needs that its "legacy" build does not bring to older browsers. Loaded first by the page and by its worker.
Promise.withResolvers ??= function () {
  let resolve, reject;
  const promise = new this((a, b) => { resolve = a; reject = b; });
  return { promise, resolve, reject };
};
ReadableStream.prototype[Symbol.asyncIterator] ??= async function* () {
  const reader = this.getReader();
  try {
    for (let r; !(r = await reader.read()).done;) yield r.value;
  } finally {
    reader.releaseLock();
  }
};
