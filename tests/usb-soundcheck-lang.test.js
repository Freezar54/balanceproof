import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { FR, translator } from '../web/usb-soundcheck/lang.js';
import { judge } from '../web/usb-soundcheck/audio.js';

const tr = translator('fr');
test('every reason given for a refused track has a French version', () => {
  const src = readFileSync(new URL('../web/usb-soundcheck/audio.js', import.meta.url), 'utf8');
  const texts = [...src.matchAll(/text: (['`])(.+?)\1, fix/g)].map(m => m[2].replace(/\$\{(?:[^{}]|\{[^}]*\})+\}/g, 'X'));
  assert.ok(texts.length >= 11, `only ${texts.length}`);
  for (const t of texts) assert.notEqual(tr(t), t, t);
  for (const [en, fr] of Object.entries(FR)) assert.equal(fr.split('{}').length, en.split('{}').length, en);
});
test('values survive, English page is untouched', () => {
  const [p] = judge({ type: 'WAV', codec: 'pcm', rate: 96000, bits: 24, channels: 2 }, 'a.wav', 'all');
  assert.equal(tr(p.text), '96 kHz dépasse la limite de 48 kHz de cette platine');
  assert.equal(tr('Fixing 2 of 5: My Track (Fix 1 of 2).wav'), 'Réparation 2 sur 5 : My Track (Fix 1 of 2).wav');
  assert.equal(translator('en')(p.text), p.text);
});
