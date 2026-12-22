// Reads audio headers and decides whether a player accepts the file. Works on any Blob; never reads a whole track to check it.

// Limits from the players' manuals, as compiled in https://github.com/joeselway/Pioneer-DJ-File-Formats. pcm/flac/alac: highest sample rate, 0 = not supported.
export const PLAYERS = {
  all: { name: 'Any player (safest)', pcm: 48000, flac: 0, alac: 0 },
  'cdj-3000': { name: 'CDJ-3000', pcm: 96000, flac: 96000, alac: 96000 },
  'cdj-2000nxs2': { name: 'CDJ-2000NXS2 / CDJ-TOUR1', pcm: 96000, flac: 96000, alac: 96000 },
  'opus-quad': { name: 'OPUS-QUAD', pcm: 96000, flac: 96000, alac: 96000 },
  'xdj-1000mk2': { name: 'XDJ-1000MK2', pcm: 48000, flac: 48000, alac: 48000 },
  'xdj-xz': { name: 'XDJ-XZ / XDJ-RX3', pcm: 48000, flac: 48000, alac: 0 },
  older: { name: 'CDJ-2000, 2000NXS, 900, 900NXS, XDJ-1000, 700, RX, RX2, RR', pcm: 48000, flac: 0, alac: 0 },
};
export const EXT = /\.(wav|wave|aif|aiff|aifc|flac|mp3|m4a|aac|ogg|opus|wma)$/i;

const view = async (blob, from, len) => new DataView(await blob.slice(from, from + len).arrayBuffer());
const tag = (v, o) => o + 4 <= v.byteLength ? String.fromCharCode(v.getUint8(o), v.getUint8(o + 1), v.getUint8(o + 2), v.getUint8(o + 3)) : '';
const PCM_GUID_TAIL = '000000001000800000aa00389b71';
const hex = (v, o, n) => Array.from({ length: n }, (_, i) => v.getUint8(o + i).toString(16).padStart(2, '0')).join('');

/** Walks IFF/RIFF chunks: [{ id, at (payload offset), size }]. */
async function chunks(blob, little) {
  const out = [];
  for (let p = 12; p + 8 <= blob.size && out.length < 200;) {
    const h = await view(blob, p, 8), size = h.getUint32(4, little);
    out.push({ id: tag(h, 0), at: p + 8, size });
    p += 8 + size + (size & 1);
  }
  return out;
}

async function wav(blob) {
  const list = await chunks(blob, true), f = list.find(c => c.id === 'fmt '), d = list.find(c => c.id === 'data');
  if (!f || !d || f.size < 16) return { type: 'WAV', broken: true };
  const v = await view(blob, f.at, Math.min(f.size, 40));
  const i = { type: 'WAV', tag: v.getUint16(0, true), channels: v.getUint16(2, true), rate: v.getUint32(4, true), bits: v.getUint16(14, true), fmtAt: f.at, chunks: list };
  i.cut = d.at + d.size > blob.size;
  if (i.tag === 0xfffe) {
    if (v.byteLength < 40 || hex(v, 26, 14) !== PCM_GUID_TAIL) return { ...i, codec: 'other' };
    i.extensible = true; i.validBits = v.getUint16(18, true); i.sub = v.getUint16(24, true);
  }
  const real = i.extensible ? i.sub : i.tag;
  i.codec = real === 1 ? 'pcm' : real === 3 ? 'float' : 'other';
  return i;
}

async function aiff(blob, aifc) {
  const list = await chunks(blob, false), c = list.find(x => x.id === 'COMM');
  if (!c || !list.some(x => x.id === 'SSND')) return { type: 'AIFF', broken: true };
  const v = await view(blob, c.at, Math.min(c.size, 22)), exp = (v.getUint16(8) & 0x7fff) - 16383;
  const comp = aifc ? tag(v, 18) : 'NONE';
  return { type: 'AIFF', channels: v.getUint16(0), bits: v.getUint16(6), rate: Math.round(v.getUint32(10) * 2 ** (exp - 31)), codec: /^(NONE|sowt)$/.test(comp) ? 'pcm' : /^fl(32|64)$/i.test(comp) ? 'float' : 'other' };
}

async function flac(blob, at) {
  const v = await view(blob, at + 8, 18);
  if (v.byteLength < 18) return { type: 'FLAC', broken: true };
  const w = v.getUint32(10);
  return { type: 'FLAC', codec: 'flac', rate: w >>> 12, channels: ((w >>> 9) & 7) + 1, bits: ((w >>> 4) & 31) + 1 };
}

async function mp4(blob) {
  const path = ['moov', 'trak', 'mdia', 'minf', 'stbl', 'stsd'];
  // Follows the first audio track; cover-art or video tracks are skipped.
  async function walk(from, to, depth) {
    for (let p = from; p + 8 <= to;) {
      const h = await view(blob, p, 16);
      let size = h.getUint32(0), head = 8;
      if (size === 1 && h.byteLength >= 16) { size = Number(h.getBigUint64(8)); head = 16; }
      if (size === 0) size = to - p;
      if (size < head) return null;
      if (tag(h, 4) === path[depth]) {
        if (depth === 5) {
          const v = await view(blob, p + head, 48), id = tag(v, 12);
          if (id !== 'alac' && id !== 'mp4a') return null;
          const i = { type: 'M4A', codec: id === 'alac' ? 'alac' : 'aac', channels: v.getUint16(32), bits: 16, rate: v.getUint32(40) >>> 16 };
          if (id === 'alac') { // the 16.16 field cannot hold 88.2 or 96 kHz; the ALAC cookie can
            const c = await view(blob, p + head + 8 + 36, 36);
            if (tag(c, 4) === 'alac') { i.bits = c.getUint8(17); i.rate = c.getUint32(32); }
          }
          return i;
        }
        const r = await walk(p + head, Math.min(p + size, to), depth + 1);
        if (r) return r;
      }
      p += size;
    }
    return null;
  }
  return (await walk(0, blob.size, 0)) || { type: 'M4A', broken: true };
}

const MP3_RATES = { 3: [44100, 48000, 32000], 2: [22050, 24000, 16000], 0: [11025, 12000, 8000] };
async function mpeg(blob, at) {
  const v = await view(blob, at, 65536);
  for (let o = 0; o + 4 <= v.byteLength; o++) {
    if (v.getUint8(o) !== 0xff || (v.getUint8(o + 1) & 0xe0) !== 0xe0) continue;
    const b1 = v.getUint8(o + 1), b2 = v.getUint8(o + 2), ver = (b1 >> 3) & 3, layer = (b1 >> 1) & 3, r = (b2 >> 2) & 3;
    if (layer === 0 && (b1 & 0xf0) === 0xf0) return { type: 'AAC', codec: 'aac', rate: [96000, 88200, 64000, 48000, 44100, 32000, 24000, 22050, 16000, 12000, 11025, 8000][(b2 >> 2) & 15] };
    if (ver === 1 || layer === 0 || r === 3 || b2 >> 4 === 15 || b2 >> 4 === 0) continue;
    return { type: 'MP3', codec: layer === 1 ? 'mp3' : 'other', rate: MP3_RATES[ver][r] };
  }
  return { type: 'MP3', broken: true };
}

/** What the file really is, whatever its extension says. */
export async function inspect(blob) {
  let h = await view(blob, 0, 12), at = 0;
  if (h.byteLength < 12) return { type: '?', broken: true };
  if (tag(h, 0).startsWith('ID3')) {
    at = 10 + ((h.getUint8(6) & 127) << 21 | (h.getUint8(7) & 127) << 14 | (h.getUint8(8) & 127) << 7 | h.getUint8(9) & 127);
    h = await view(blob, at, 12);
  }
  const a = tag(h, 0), b = tag(h, 8);
  if (a === 'RIFF' && b === 'WAVE') return at ? { type: 'WAV', broken: true } : wav(blob);
  if (a === 'RF64' || a === 'BW64') return { type: 'WAV', codec: 'other', rf64: true };
  if (a === 'FORM' && (b === 'AIFF' || b === 'AIFC')) return at ? { type: 'AIFF', broken: true } : aiff(blob, b === 'AIFC');
  if (a === 'fLaC') return flac(blob, at);
  if (tag(h, 4) === 'ftyp') return mp4(blob);
  if (a === 'OggS') return { type: 'OGG', codec: 'other' };
  if (a === '0&²u') return { type: 'WMA', codec: 'other' };
  return mpeg(blob, at);
}

const FAMILY = { wav: 'WAV', wave: 'WAV', aif: 'AIFF', aiff: 'AIFF', aifc: 'AIFF', flac: 'FLAC', mp3: 'MP3', m4a: 'M4A', aac: 'AAC' };
const khz = r => r / 1000 + ' kHz';

/** Problems for one file on one player: [{ text, fix }]. fix: 'header', 'convert' or null. An empty list means it should play. */
export function judge(i, name, player) {
  const p = PLAYERS[player], ext = name.split('.').pop().toLowerCase(), out = [];
  if (i.broken) return [{ text: 'The file header is damaged or incomplete', fix: null }];
  if (FAMILY[ext] && FAMILY[ext] !== i.type && !(ext === 'aac' && i.codec === 'aac')) out.push({ text: `Named .${ext} but it is really ${i.type}`, fix: null });
  if (i.rf64) return [...out, { text: 'RF64 WAV, made for very large files', fix: null }];
  if (i.codec === 'other') return [...out, { text: `${i.type} with a codec the players do not support`, fix: null }];
  const max = { pcm: p.pcm, float: p.pcm, flac: p.flac, alac: p.alac }[i.codec] ?? 48000;
  if (!max) return [...out, { text: `${i.codec.toUpperCase()} is not supported`, fix: null }];
  if (i.rate > max) out.push({ text: `${khz(i.rate)} is above this player's ${khz(max)} limit`, fix: null });
  else if (i.codec !== 'mp3' && i.codec !== 'aac' && i.rate < 44100) out.push({ text: `${khz(i.rate)} is below 44.1 kHz`, fix: null });
  if (i.channels > 2) out.push({ text: `${i.channels} channels, players need stereo`, fix: null });
  if (i.cut) out.push({ text: 'The audio is cut short, probably an unfinished copy', fix: null });
  const wavOk = i.type === 'WAV' && !i.cut;
  if (i.codec === 'float') out.push({ text: `${i.bits}-bit float audio`, fix: wavOk && i.bits === 32 ? 'convert' : null });
  else if (i.bits && i.bits !== 16 && i.bits !== 24) out.push({ text: `${i.bits}-bit audio, players need 16 or 24`, fix: wavOk && i.codec === 'pcm' && i.bits === 32 ? 'convert' : null });
  else if (i.extensible) out.push({ text: 'WAV header variant (EXTENSIBLE) behind error E-8305', fix: 'header' });
  return out;
}

/** The two bytes that turn an EXTENSIBLE PCM header into a plain one. The audio and the file size stay the same. */
export const headerPatch = i => ({ at: i.fmtAt, bytes: new Uint8Array([1, 0]) });

/** Yields the parts of a 24-bit WAV made from a 32-bit one. Tags and other chunks are kept. */
export async function* to24(blob, i, step = 3 << 20) {
  const d = i.chunks.find(c => c.id === 'data'), frame = 4 * i.channels, size = Math.floor(d.size / frame) * frame / 4 * 3;
  const keep = i.chunks.filter(c => c.id !== 'fmt ' && c.id !== 'data' && c.id !== 'fact' && c.at + c.size <= blob.size);
  const pad = n => n + (n & 1);
  const h = new DataView(new ArrayBuffer(44)), put = (o, s) => [...s].forEach((c, k) => h.setUint8(o + k, c.charCodeAt(0)));
  put(0, 'RIFF'); h.setUint32(4, 36 + pad(size) + keep.reduce((n, c) => n + 8 + pad(c.size), 0), true); put(8, 'WAVEfmt ');
  h.setUint32(16, 16, true); h.setUint16(20, 1, true); h.setUint16(22, i.channels, true); h.setUint32(24, i.rate, true);
  h.setUint32(28, i.rate * i.channels * 3, true); h.setUint16(32, i.channels * 3, true); h.setUint16(34, 24, true);
  put(36, 'data'); h.setUint32(40, size, true);
  yield h.buffer;
  const end = d.at + size / 3 * 4;
  for (let p = d.at; p < end; p += step) {
    const v = await view(blob, p, Math.min(step, end - p)), n = v.byteLength / 4, out = new Uint8Array(n * 3);
    for (let k = 0; k < n; k++) {
      // Rounds, and holds peaks above 0 dBFS at full scale instead of wrapping around.
      const s = Math.max(-8388608, Math.min(8388607, i.codec === 'float' ? Math.round(v.getFloat32(k * 4, true) * 8388608) || 0 : Math.round(v.getInt32(k * 4, true) / 256)));
      out[k * 3] = s; out[k * 3 + 1] = s >> 8; out[k * 3 + 2] = s >> 16;
    }
    yield out.buffer;
  }
  if (size & 1) yield new Uint8Array(1).buffer;
  for (const c of keep) {
    yield blob.slice(c.at - 8, c.at + c.size);
    if (c.size & 1) yield new Uint8Array(1).buffer;
  }
}
