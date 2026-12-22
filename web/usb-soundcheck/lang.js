// French texts, keyed by the full English sentence. {} stands for any value and keeps its order.
export const FR = {
  'Any player (safest)': 'Toutes les platines (le plus sûr)',
  'Checking… {} tracks': 'Vérification… {} morceaux',
  'Stopped after {} tracks: {}': 'Arrêté après {} morceaux : {}',
  'No audio files found there.': 'Aucun fichier audio trouvé ici.',
  '{} of {} tracks may not play': '{} morceaux sur {} risquent de ne pas passer',
  'All {} tracks look fine': 'Les {} morceaux semblent bons',
  ' · made-up example': ' · exemple inventé',
  'Fix {} tracks': 'Réparer {} morceaux', 'Fix {} track': 'Réparer {} morceau',
  'Download {} tracks': 'Télécharger {} morceaux', 'Download {} track': 'Télécharger {} morceau',
  'Free fixes used up': 'Réparations gratuites épuisées',
  '{} free fixes left': '{} réparations gratuites restantes', '{} free fix left': '{} réparation gratuite restante',
  'Not changed': 'Non modifié', Fixed: 'Réparé', 'Can be fixed': 'Réparable', 'Replace or convert': 'À remplacer ou convertir',
  'And {} more.': 'Et {} de plus.',
  'Written, but the check still fails': 'Écrit, mais le contrôle échoue encore',
  'Header corrected, audio unchanged': 'En-tête corrigé, son inchangé',
  'Converted to 24-bit': 'Converti en 24 bits',
  'The browser needs your permission to change the files.': 'Le navigateur a besoin de votre autorisation pour modifier les fichiers.',
  'Fixing {} of {}: {}': 'Réparation {} sur {} : {}',
  'Not enough free space: a temporary copy is needed.': "Pas assez d'espace libre : une copie temporaire est nécessaire.",
  'This browser can check a folder but cannot change files in it, so fixed tracks are downloaded. Chrome or Edge on a computer can fix them in place.': 'Ce navigateur peut vérifier un dossier, mais pas modifier ses fichiers : les morceaux réparés sont téléchargés. Chrome ou Edge sur ordinateur peut les réparer sur place.',
  'Checking…': 'Vérification…',
  'Thank you. Unlimited fixes are on in this browser.': 'Merci. Les réparations illimitées sont actives dans ce navigateur.',
  'Unlimited fixes are on in this browser.': 'Les réparations illimitées sont actives dans ce navigateur.',
  'Could not reach the license server. Check your connection and try again.': 'Serveur de licences injoignable. Vérifiez votre connexion et réessayez.',
  'The license server answered {}. Please try again later.': 'Le serveur de licences a répondu {}. Réessayez plus tard.',
  'Not on sale yet.': 'Pas encore en vente.',
  'This license key is not valid, or is for another product.': 'Cette clé de licence est invalide, ou concerne un autre produit.',
  'The file header is damaged or incomplete': "L'en-tête du fichier est abîmé ou incomplet",
  'Named .{} but it is really {}': "Nommé .{} mais c'est en fait du {}",
  'RF64 WAV, made for very large files': 'WAV RF64, prévu pour les très gros fichiers',
  '{} with a codec the players do not support': '{} avec un codec que les platines ne lisent pas',
  '{} is not supported': "{} n'est pas pris en charge",
  "{} is above this player's {} limit": '{} dépasse la limite de {} de cette platine',
  '{} is below 44.1 kHz': '{} est en dessous de 44,1 kHz',
  '{} channels, players need stereo': '{} canaux, les platines veulent de la stéréo',
  'The audio is cut short, probably an unfinished copy': 'Le son est coupé, sans doute une copie interrompue',
  '{}-bit float audio': 'Son en {} bits flottants',
  '{}-bit audio, players need 16 or 24': 'Son en {} bits, les platines veulent 16 ou 24',
  'WAV header variant (EXTENSIBLE) behind error E-8305': "Variante d'en-tête WAV (EXTENSIBLE) qui provoque l'erreur E-8305",
};
const rules = Object.entries(FR).map(([en, fr]) => [new RegExp('^' + en.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replaceAll('\\{\\}', '(.+?)') + '$', 's'), fr]);
/** A text without a French version stays in English. */
export const translator = lang => text => {
  if (lang === 'fr') for (const [re, fr] of rules) { const m = re.exec(text); if (m) { let i = 1; return fr.replace(/\{\}/g, () => m[i++]); } }
  return text;
};
