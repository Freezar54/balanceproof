// Builds the home page in every language from tools/home.html and tools/home-texts.mjs. Run: npm run build
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { LANGS, FORMATS, GUIDES } from './home-texts.mjs';

const BASE = 'https://freezar54.github.io/balanceproof/';
const ISSUE = '<a href="https://github.com/Freezar54/balanceproof/issues/new" target="_blank" rel="noopener">';
const SAMPLES = [['US', 'us-running-balance.pdf'], ['IN', 'india.pdf'], ['BR', 'brazil.pdf'], ['Scan', 'us-scan.pdf']];
const template = readFileSync(new URL('home.html', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const all = Object.values(LANGS);

/** { 'es/index.html': html, ... } */
export function pages() {
  return Object.fromEntries(all.map(T => {
    const root = T.path ? '../' : '', url = BASE + T.path;
    const country = new Intl.DisplayNames([T.lang], { type: 'region' });
    const fill = s => s.replaceAll('{root}', root).replaceAll('{issue}', ISSUE).replaceAll('{/issue}', '</a>')
      .replace('{pdfjs}', `<a href="${root}vendor/PDFJS-LICENSE.txt">pdf.js</a> (Apache-2.0), <a href="${root}vendor/ocr/LICENSE.txt">tesseract.js</a> (Apache-2.0)`);
    const guide = T.path ? T.lang.slice(0, 2) : 'en';
    const values = {
      ...T, root, url, keep: fill(T.keep),
      alternates: [...all.map(o => `<link rel="alternate" hreflang="${o.lang}" href="${BASE + o.path}">`), `<link rel="alternate" hreflang="x-default" href="${BASE}">`].join('\n'),
      langLinks: all.map(o => `<a href="${root}${o.path || (root ? '' : './')}" lang="${o.lang}" hreflang="${o.lang}"${o === T ? ' aria-current="page"' : ''}>${o.name}</a>`).join(''),
      // guides in the page's language first
      guideLinks: [...GUIDES].sort((a, b) => (b[2] === guide) - (a[2] === guide)).map(([p, name, l]) => `<a href="${root}${p}" lang="${l}">${name}</a>`).join(''),
      samples: SAMPLES.map(([c, f]) => `<button class="ghost small" data-sample="${f}">${c.length > 2 ? c : country.of(c)}</button>`).join('\n        '),
      formats: FORMATS.map(([c, cols, date, amount]) => `<li><b>${country.of(c)}</b><span translate="no">${cols}</span><span class="line" translate="no"><span>${date}</span><span>${amount}</span></span></li>`).join('\n      '),
      qa: T.qa.map(([q, a]) => `<details><summary>${q}</summary><p>${fill(a)}</p></details>`).join('\n      '),
      jsonld: JSON.stringify({ '@context': 'https://schema.org', '@type': 'WebApplication', name: 'BalanceProof', url, inLanguage: T.lang, applicationCategory: 'FinanceApplication', operatingSystem: 'Any (web browser)', description: T.desc,
        offers: [['0', 'Free'], ['9', 'Pro monthly'], ['79', 'Pro yearly']].map(([price, name]) => ({ '@type': 'Offer', price, priceCurrency: 'EUR', name })) }),
    };
    return [T.path + 'index.html', template.replace(/\{\{(\w+)\}\}/g, (_, k) => { if (values[k] == null) throw new Error(`${T.lang}: ${k} is missing`); return values[k]; })];
  }));
}

if (process.argv[1]?.endsWith('build-pages.mjs')) for (const [file, html] of Object.entries(pages())) {
  const to = new URL('../web/' + file, import.meta.url);
  mkdirSync(new URL('.', to), { recursive: true });
  writeFileSync(to, html);
}
