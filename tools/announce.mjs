// Tells Bing, Yandex and the other IndexNow engines that the pages of the sitemap changed. Google does not take part.
// The key is public by design: it only proves that whoever sends the list can also write on the site. Run after publishing: npm run announce
import { readFileSync } from 'node:fs';

const BASE = 'https://freezar54.github.io/balanceproof/', key = '36c3827739611ae00a07b672f156956a';
const urlList = [...readFileSync(new URL('../web/sitemap.xml', import.meta.url), 'utf8').matchAll(/<loc>(.+?)<\/loc>/g)].map(m => m[1]);
const r = await fetch('https://api.indexnow.org/indexnow', {
  method: 'POST', headers: { 'content-type': 'application/json; charset=utf-8' },
  body: JSON.stringify({ host: new URL(BASE).host, key, keyLocation: BASE + key + '.txt', urlList }),
});
console.log(r.status, r.statusText, urlList.length + ' pages');
if (!r.ok) process.exitCode = 1;
