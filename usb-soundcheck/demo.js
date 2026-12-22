// Tiny made-up tracks, so people can see a result before picking their own stick.
const wav = (fmtTag, bits, rate, sub) => {
  const f = sub ? 40 : 16, v = new DataView(new ArrayBuffer(28 + f + 48)), put = (o, s) => [...s].forEach((c, k) => v.setUint8(o + k, c.charCodeAt(0)));
  put(0, 'RIFF'); v.setUint32(4, v.byteLength - 8, true); put(8, 'WAVEfmt '); v.setUint32(16, f, true);
  v.setUint16(20, fmtTag, true); v.setUint16(22, 2, true); v.setUint32(24, rate, true); v.setUint32(28, rate * 2 * bits / 8, true); v.setUint16(32, 2 * bits / 8, true); v.setUint16(34, bits, true);
  if (sub) { v.setUint16(36, 22, true); v.setUint16(38, bits, true); v.setUint32(40, 3, true); [sub, 0, 0, 0, 0, 0, 16, 0, 128, 0, 0, 170, 0, 56, 155, 113].forEach((b, k) => v.setUint8(44 + k, b)); }
  put(20 + f, 'data'); v.setUint32(24 + f, 48, true);
  return new Blob([v.buffer]);
};
const flac = () => { const v = new DataView(new ArrayBuffer(64)); [102, 76, 97, 67, 0x80, 0, 0, 34].forEach((b, k) => v.setUint8(k, b)); v.setUint32(18, 44100 << 12 | 1 << 9 | 15 << 4); return new Blob([v.buffer]); };
const mp3 = () => { const b = new Uint8Array(400); b.set([0xff, 0xfb, 0xe0, 0]); return new Blob([b]); };
export const demo = () => [
  ['Warmup/Low Tide.mp3', mp3()], ['Warmup/Paper Moon.wav', wav(1, 16, 44100)], ['Peak/Glass Engine (bandcamp).wav', wav(0xfffe, 24, 44100, 1)],
  ['Peak/Glass Engine - my edit.wav', wav(3, 32, 48000)], ['Peak/Northbound.flac', flac()], ['Closing/Static Bloom (master).wav', wav(1, 24, 96000)], ['Closing/Last Train.mp3', mp3()],
].map(([path, blob]) => ({ path, name: path.split('/').pop(), getFile: async () => blob, demo: true }));
