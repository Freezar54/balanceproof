import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { FR, translator, looseKey } from '../web/lang.js';

const read = f => readFileSync(new URL('../web/' + f, import.meta.url), 'utf8');

test('every text in app.js and license.js has a French version with the same values', () => {
  const app = read('app.js'), keys = [...app.matchAll(/\bt\((?:docs\.length > 1 \? )?(['"])(.+?)\1/g)].map(m => m[2]);
  keys.push(...[...app.matchAll(/^  'no-\w+': '(.+)',$/gm)].map(m => m[1]), ...[...read('license.js').matchAll(/new Error\([`'](.+?)[`']\)/g)].map(m => m[1].replace(/\$\{.+?\}/g, '{}')));
  assert.ok(keys.length > 40, `only ${keys.length} texts found`);
  for (const k of keys) assert.ok(FR[k], `missing: ${k}`);
  for (const [en, fr] of Object.entries(FR)) assert.equal(fr.split('{}').length, en.split('{}').length, en);
});
test('values are filled in, English is untouched, parser warnings are found', () => {
  assert.equal(translator('fr')('{} statements', 3), '3 relevés');
  assert.equal(translator('en')('{} statements', 3), '3 statements');
  assert.match(translator('fr')(...looseKey('2 amount(s) printed without a date were left out. Compare with the PDF.')), /^2 montant/);
});
