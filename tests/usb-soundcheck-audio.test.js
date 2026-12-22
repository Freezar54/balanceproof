import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { openAsBlob, mkdtempSync, writeFileSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { inspect, judge, headerPatch, to24 } from '../web/usb-soundcheck/audio.js';

const dir = mkdtempSync(join(tmpdir(), 'usb-'));
const ff = (name, ...args) => { const p = join(dir, name); execFileSync('ffmpeg', ['-v', 'error', '-y', '-f', 'lavfi', '-i', 'sine=440:d=1:r=44100', ...args, p]); return p; };
const look = async p => inspect(await openAsBlob(p));
const probe = p => JSON.parse(execFileSync('ffprobe', ['-v', 'error', '-show_streams', '-of', 'json', p])).streams[0];
const pcm = p => execFileSync('ffmpeg', ['-v', 'error', '-i', p, '-f', 's24le', '-'], { maxBuffer: 1e8 });
const texts = (i, n, p) => judge(i, n, p).map(x => x.text).join(' | ');

test('24-bit WAV: extensible header found, two-byte patch keeps audio and size', async () => {
  const p = ff('ext.wav', '-ac', '2', '-c:a', 'pcm_s24le'), i = await look(p);
  assert.equal(i.extensible, true);
  assert.deepEqual(judge(i, 'ext.wav', 'cdj-3000').map(x => x.fix), ['header']);
  const buf = readFileSync(p), { at, bytes } = headerPatch(i), out = Buffer.from(buf);
  out.set(bytes, at);
  const q = join(dir, 'fixed.wav'); writeFileSync(q, out);
  assert.equal(buf.filter((b, k) => b !== out[k]).length, 2);
  assert.deepEqual(judge(await look(q), 'fixed.wav', 'all'), []);
  assert.ok(pcm(p).equals(pcm(q)));
});

test('32-bit float WAV becomes a valid 24-bit WAV with the same audio and tags', async () => {
  const p = ff('f32.wav', '-ac', '2', '-c:a', 'pcm_f32le', '-metadata', 'title=Hello'), i = await look(p);
  assert.deepEqual(judge(i, 'f32.wav', 'all').map(x => x.fix), ['convert']);
  const parts = []; for await (const x of to24(await openAsBlob(p), i, 4096 * 8)) parts.push(x);
  const q = join(dir, 'f24.wav'); writeFileSync(q, Buffer.from(await new Blob(parts).arrayBuffer()));
  const s = probe(q);
  assert.equal(s.codec_name, 'pcm_s24le'); assert.equal(s.channels, 2); assert.equal(s.sample_rate, '44100');
  assert.deepEqual(judge(await look(q), 'f24.wav', 'all'), []);
  assert.match(execFileSync('ffprobe', ['-v', 'error', '-show_format', q]).toString(), /title=Hello/);
  const a = pcm(p), b = pcm(q); assert.equal(a.length, b.length);
  let worst = 0; for (let k = 0; k < a.length; k += 3) worst = Math.max(worst, Math.abs(a.readIntLE(k, 3) - b.readIntLE(k, 3)));
  assert.ok(worst <= 1, 'worst difference ' + worst);
});

test('float peaks above full scale are held, not wrapped', async () => {
  const p = ff('hot.wav', '-af', 'volume=20', '-ac', '1', '-c:a', 'pcm_f32le'), i = await look(p);
  const parts = []; for await (const x of to24(await openAsBlob(p), i)) parts.push(x);
  const b = Buffer.from(await new Blob(parts).arrayBuffer());
  const src = readFileSync(p), d = i.chunks.find(c => c.id === 'data');
  for (let k = 0; k < d.size / 4; k++) { const f = src.readFloatLE(d.at + k * 4), s = b.readIntLE(44 + k * 3, 3); if (Math.abs(f) > 0.001) assert.equal(Math.sign(f), Math.sign(s)); }
});

test('32-bit integer WAV is converted', async () => {
  const p = ff('s32.wav', '-ac', '2', '-c:a', 'pcm_s32le'), i = await look(p);
  assert.deepEqual(judge(i, 's32.wav', 'all').map(x => x.fix), ['convert']);
});

test('plain 16-bit WAV, AIFF, MP3 and AAC pass everywhere', async () => {
  for (const [n, ...a] of [['a.wav', '-c:a', 'pcm_s16le'], ['a.aiff', '-ac', '2'], ['a.mp3', '-b:a', '320k'], ['a.m4a', '-c:a', 'aac'], ['a.aac', '-c:a', 'aac']]) {
    const i = await look(ff(n, ...a)); assert.equal(i.rate, 44100, n); assert.deepEqual(judge(i, n, 'all'), [], n);
  }
});

test('FLAC and ALAC depend on the player', async () => {
  const f = await look(ff('b.flac', '-ar', '96000', '-sample_fmt', 's32')), a = await look(ff('b.m4a', '-ar', '96000', '-c:a', 'alac'));
  assert.equal(f.rate, 96000); assert.equal(f.bits, 24); assert.equal(a.codec, 'alac'); assert.equal(a.rate, 96000);
  for (const [i, n] of [[f, 'b.flac'], [a, 'b.m4a']]) assert.deepEqual(judge(i, n, 'cdj-3000'), [], n);
  assert.match(texts(f, 'b.flac', 'older'), /FLAC is not supported/);
  assert.match(texts(f, 'b.flac', 'xdj-xz'), /96 kHz is above/);
  assert.match(texts(a, 'b.m4a', 'xdj-xz'), /ALAC is not supported/);
});

test('96 kHz WAV, wrong extension, cut and junk files are reported', async () => {
  const hi = ff('hi.wav', '-ar', '96000', '-c:a', 'pcm_s16le');
  assert.match(texts(await look(hi), 'hi.wav', 'older'), /96 kHz/);
  const mp3 = await look(ff('c.mp3'));
  assert.match(texts(mp3, 'c.wav', 'all'), /really MP3/);
  const cut = join(dir, 'cut.wav'); writeFileSync(cut, readFileSync(hi).subarray(0, 50000));
  assert.match(texts(await look(cut), 'cut.wav', 'cdj-3000'), /cut short/);
  for (const n of [0, 5, 44, 5000]) { const j = join(dir, 'j.wav'); writeFileSync(j, Buffer.alloc(n)); assert.equal(judge(await look(j), 'j.wav', 'all').length, 1); }
});
