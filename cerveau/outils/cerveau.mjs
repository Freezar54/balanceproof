// Entretien du cerveau, sans dépendance.
//   node cerveau/outils/cerveau.mjs              met à jour l'index puis vérifie les notes
//   node cerveau/outils/cerveau.mjs pack [note…] affiche EN-COURS, l'index et les notes choisies, à coller dans une IA
import { readdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { join, basename, dirname, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..'), REPO = join(ROOT, '..');
const MAX = { 'EN-COURS': 2000, default: 4000 }; // caractères : une note courte coûte peu de tokens
const FOLDERS = { '.': 'Général', projets: 'Projets', savoir: 'Savoir', decisions: 'Décisions', journal: 'Journal (5 derniers jours)' };

const notes = readdirSync(ROOT, { recursive: true }).map(f => f.split(sep).join('/'))
  .filter(f => f.endsWith('.md') && !f.startsWith('modeles/') && !f.split('/').some(p => p.startsWith('.'))).sort()
  .map(file => {
    const text = readFileSync(join(ROOT, file), 'utf8').replace(/\r\n/g, '\n');
    const front = /^---\n([\s\S]*?)\n---\n/.exec(text)?.[1] ?? '';
    const meta = Object.fromEntries([...front.matchAll(/^(\w+):\s*(.+)$/gm)].map(m => [m[1], m[2].trim()]));
    return { file, name: basename(file, '.md'), folder: dirname(file), text, meta };
  });
const find = name => notes.find(n => n.name === name);

const START = /<!-- index:debut.*?-->/, END = '<!-- index:fin -->';
function updateIndex() {
  const home = find('ACCUEIL'), start = home && START.exec(home.text), end = home ? home.text.indexOf(END) : -1;
  if (!start || end < start.index) throw new Error('ACCUEIL.md : repères index:debut / index:fin introuvables');
  const folders = [...new Set([...Object.keys(FOLDERS), ...notes.map(n => n.folder)])];
  const body = folders.map(folder => {
    let list = notes.filter(n => n.folder === folder && n !== home);
    if (folder === 'journal') list = list.reverse().slice(0, 5);
    return list.length ? `## ${FOLDERS[folder] ?? folder}\n${list.map(n => `- [[${n.name}]] : ${n.meta.resume ?? '(sans résumé)'}`).join('\n')}\n` : '';
  }).filter(Boolean).join('\n');
  const text = home.text.slice(0, start.index + start[0].length) + '\n' + body + home.text.slice(end);
  if (text !== home.text) writeFileSync(join(ROOT, home.file), (home.text = text));
}

function check() {
  const problems = [], linked = new Set();
  for (const n of notes) {
    const say = m => problems.push(`${n.file} : ${m}`);
    for (const k of ['type', 'resume', 'maj']) if (!n.meta[k]) say(`champ « ${k} » manquant`);
    if (n.meta.maj && !/^\d{4}-\d\d-\d\d$/.test(n.meta.maj)) say('« maj » doit être au format AAAA-MM-JJ');
    if (find(n.name) !== n) say('nom déjà pris par une autre note, les liens seraient ambigus');
    const max = MAX[n.name] ?? MAX.default;
    if (n.name !== 'ACCUEIL' && n.text.length > max) say(`${n.text.length} caractères (max ${max}), à raccourcir ou découper`);
    const prose = n.text.replace(/`[^`\n]*`/g, '');
    for (const [, target] of prose.matchAll(/\[\[([^\]|#]+)[^\]]*\]\]/g)) {
      if (!find(target)) say(`lien cassé [[${target}]]`);
      else if (n.name !== 'ACCUEIL' && target !== n.name) linked.add(target);
    }
    // Un chemin de code cité mais disparu trahit une note périmée. Le journal parle du passé : non vérifié.
    if (n.folder !== 'journal') for (const [, path] of n.text.matchAll(/`((?:web|tests|cerveau)\/[\w./-]+)`/g))
      if (!existsSync(join(REPO, path))) say(`fichier introuvable ${path}`);
  }
  for (const n of notes) if (!['.', 'journal'].includes(n.folder) && !linked.has(n.name)) problems.push(`${n.file} : aucune note ne pointe vers elle`);
  return problems;
}

const [cmd, ...names] = process.argv.slice(2);
if (cmd && cmd !== 'pack') {
  console.error(`Commande inconnue : ${cmd}. Utilisation : cerveau.mjs [pack note…]`);
  process.exitCode = 1;
} else if (cmd === 'pack') {
  const missing = names.filter(n => !find(n));
  if (missing.length) { console.error(`Note introuvable : ${missing.join(', ')}`); process.exitCode = 1; }
  else console.log([...new Set(['EN-COURS', 'ACCUEIL', ...names])].map(n => `<!-- ${find(n).file} -->\n${find(n).text.replace(/^---\n[\s\S]*?\n---\n/, '').trim()}`).join('\n\n'));
} else {
  updateIndex();
  const problems = check();
  console.log(problems.length ? problems.join('\n') : `Cerveau en ordre : ${notes.length} notes.`);
  if (problems.length) process.exitCode = 1;
}
