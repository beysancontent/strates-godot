// saisons.js — Le temps qu'il fait, saison après saison, et ce qu'il change. Sans affichage.
//
// 1. Le temps de la saison dépend du froid et de la pluie du pays : gel tardif, sécheresse, orages, grandes neiges, redoux…
//    Une grande neige donne souvent une crue à la fonte.
// 2. Celui de la saison suivante est déjà tiré : la nature le laisse deviner (`signe`), et l'on peut s'y préparer. Un signe ne ment pas.
// 3. Un champ se sème au printemps, pousse l'été et se moissonne à l'automne : la moisson garde la trace de toute l'année (`survie.pousse`).
// 4. L'hiver, il faut du bois pour les foyers, d'autant plus qu'il gèle fort. En ville, ce sont les maisons qui brûlent (ville.js).
// 5. La nature se repeuple surtout au printemps et l'été ; l'hiver, presque pas.
//
// État : `survie.climat`, `survie.suivant` ({ tour, climat }), `survie.pousse`. `monde.saisons` : première saison jouée avec ces règles.

import { temperatureSaison } from './monde.js';

export const avecSaisons = (monde) => monde.saisons != null && (monde.survie?.tour ?? 0) >= monde.saisons;

const doux = (T) => T > 0;
const gele = (T) => T <= 0;
/** `si(T, sec)` : où ce temps arrive ; `fois(sec, avant)` : ce qui le rend plus fréquent. `champ` : l'effet sur la moisson de l'année. */
const TEMPS = [
  { id: 'crue', saison: 0, chance: 0.1, fois: (sec, avant) => (avant === 'grandeNeige' ? 5 : 1), titre: 'Les eaux débordent', texte: 'La crue de printemps : les rivières débordent, la pêche est difficile. Le limon fera du bien aux champs.', signe: 'La neige est épaisse sur les hauteurs : la fonte sera forte.', signeChaud: 'Le ciel gonfle au loin : il pleuvra beaucoup.', effets: { peche: 0.55, cueillette: 1.1, champ: 1.05 } },
  { id: 'gelTardif', saison: 0, chance: 0.13, si: (T) => T < 11, titre: 'Un gel tardif', texte: 'Il a gelé après les semailles : la moisson sera plus maigre.', signe: 'Les bourgeons sortent trop tôt : gare au gel de printemps.', effets: { cueillette: 0.75, champ: 0.8 } },
  { id: 'beauPrintemps', saison: 0, chance: 0.12, titre: 'Un printemps doux', texte: 'Pluie et soleil tour à tour : tout lève bien.', signe: 'Les oiseaux reviennent tôt : le printemps sera doux.', effets: { cueillette: 1.15, champ: 1.15 } },
  { id: 'secheresse', saison: 1, chance: 0.1, fois: (sec) => (sec ? 2.5 : 1), titre: 'La sécheresse', texte: 'La sécheresse : les baies sèchent sur pied, les champs jaunissent et les rivières baissent.', signe: 'Les sources sont basses : l’été sera sec.', effets: { cueillette: 0.55, peche: 0.7, champ: 0.65 } },
  { id: 'orages', saison: 1, chance: 0.13, si: (T) => T > 8, titre: 'Un été d’orages', texte: 'Orages et grêle : une part des épis est couchée. Les sous-bois, eux, profitent de la pluie.', signe: 'L’air est lourd et les hirondelles volent bas : des orages viendront.', effets: { cueillette: 1.1, champ: 0.88 } },
  { id: 'belEte', saison: 1, chance: 0.14, si: (T) => T > 8, titre: 'Un bel été', texte: 'Du soleil, et de l’eau quand il en faut : les épis sont lourds.', signe: 'La lune est claire et le vent régulier : l’été sera beau.', effets: { champ: 1.2, cueillette: 1.1 } },
  { id: 'passage', saison: 2, chance: 0.1, titre: 'Le grand passage', texte: 'Le grand passage des troupeaux : la chasse est excellente.', signe: 'Des traces partout vers les plaines : les troupeaux passeront ici.', effets: { chasse: 1.4 } },
  { id: 'automnePluvieux', saison: 2, chance: 0.13, si: doux, titre: 'Un automne pluvieux', texte: 'Il pleut sur la moisson : on en perd une part, mais les champignons abondent.', signe: 'Les fourmis montent leurs nids : l’automne sera mouillé.', effets: { champ: 0.85, cueillette: 1.2, chasse: 0.9 } },
  { id: 'eteTardif', saison: 2, chance: 0.12, si: doux, titre: 'Un automne doré', texte: 'L’été s’attarde : la moisson rentre sèche, et l’on cueille longtemps.', signe: 'Les feuilles tardent à jaunir : l’automne sera doux.', effets: { champ: 1.1, cueillette: 1.2 } },
  { id: 'hiverRude', saison: 3, chance: 0.13, si: (T) => T < 7, titre: 'Un hiver rude', texte: 'Un hiver rude : le gibier se cache, le froid creuse les ventres et les foyers brûlent plus.', signe: 'Les oies partent tôt et les bêtes ont le poil épais : l’hiver sera rude.', effets: { chasse: 0.6, cueillette: 0.3, besoin: 1.12, feu: 1.7 } },
  { id: 'grandeNeige', saison: 3, chance: 0.14, si: gele, titre: 'Une grande neige', texte: 'La neige est tombée haut : on chasse mal et l’on brûle plus de bois. Au printemps, la fonte sera forte.', signe: 'Les écureuils cachent plus de graines que d’habitude : il neigera beaucoup.', effets: { chasse: 0.75, cueillette: 0.5, feu: 1.3 } },
  { id: 'hiverDoux', saison: 3, chance: 0.15, si: (T) => T < 7, titre: 'Un hiver doux', texte: 'Un hiver doux : peu de gel, le gibier reste près du camp et l’on brûle moins de bois.', signe: 'Les oies restent sur l’eau : l’hiver sera doux.', effets: { chasse: 1.15, besoin: 0.96, feu: 0.5 } },
  { id: 'faste', saison: -1, chance: 0.05, titre: 'Une saison faste', texte: 'Une saison faste : tout abonde.', signe: 'Les anciens sourient : la saison prochaine sera bonne.', effets: { chasse: 1.25, cueillette: 1.25, peche: 1.2, champ: 1.15 } },
];
// Sous les tropiques, « l'été » est la saison des pluies, et « l'hiver » la saison sèche.
const TROPIQUES = [
  { id: 'secheresse', saison: 3, chance: 0.22, titre: 'La sécheresse', texte: 'La saison sèche est terrible : les puits baissent, les champs jaunissent.', signe: 'Les mares se vident déjà : la saison sèche sera dure.', effets: { cueillette: 0.55, peche: 0.7, champ: 0.65 } },
  { id: 'pluiesMaigres', saison: 1, chance: 0.14, titre: 'Des pluies maigres', texte: 'Les nuages passent sans crever : les champs donneront moins.', signe: 'Le vent tourne mal : les pluies seront maigres.', effets: { cueillette: 0.8, champ: 0.7 } },
  { id: 'crue', saison: 1, chance: 0.14, titre: 'De grandes pluies', texte: 'Il pleut sans fin : les rivières débordent, la pêche est difficile, mais la terre boit.', signe: 'Les grenouilles chantent tôt : les pluies seront grandes.', effets: { peche: 0.6, cueillette: 1.15, champ: 1.15 } },
  ...TEMPS.filter((e) => ['passage', 'faste'].includes(e.id)),
];
const SECS = ['sahel', 'steppe', 'mediterranee'];

const campDuPays = (monde) => { const t = monde.tribus.find((x) => x.joueur) ?? monde.tribus[0]; return t.position.y * monde.N + t.position.x; };
/** Le temps d'une saison. `avant` : celui de la saison d'avant. */
function tirer(monde, rng, saison, avant) {
  const facteur = 0.9 + rng() * 0.2;
  const T = temperatureSaison(monde, campDuPays(monde), saison);
  const sec = SECS.includes(monde.region?.id);
  for (const e of monde.region?.tropical ? TROPIQUES : TEMPS) {
    if ((e.saison !== -1 && e.saison !== saison) || (e.si && !e.si(T, sec))) continue;
    if (rng() < e.chance * (e.fois?.(sec, avant?.evenement?.id) ?? 1)) return { facteur, evenement: e, saison };
  }
  return { facteur, evenement: null, saison };
}

/** La saison qui commence : son temps, deviné depuis une saison, et celui d'après. */
export function ouvrirSaison(monde, survie, saison) {
  // Ce que l'année a déjà fait aux champs : on repart de zéro aux semailles.
  survie.pousse = saison === 0 || saison === 3 ? 1 : (survie.pousse ?? 1) * (survie.climat?.evenement?.effets?.champ ?? 1);
  survie.climat = survie.suivant?.tour === survie.tour ? survie.suivant.climat : tirer(monde, survie.rng, saison, survie.climat);
  survie.suivant = { tour: survie.tour + 1, climat: tirer(monde, survie.rng, (saison + 1) % 4, survie.climat) };
  return survie.climat;
}

/** Ce que le temps de l'année fait à la moisson de cette saison-là. */
export function anneeDesChamps(monde, saison) {
  const S = monde.survie;
  const ici = S.climat.saison ?? S.tour % 4;
  const e = S.climat.evenement?.effets?.champ ?? 1;
  const f = saison === ici ? S.climat.facteur : 1;
  if (monde.region?.tropical) return saison === ici ? f * e : 1;
  return saison >= ici && ici !== 3 ? f * e * (S.pousse ?? 1) : 1;
}
/** Un champ fini à la fin de l'été a manqué les semailles : la première moisson est maigre. */
export const SEMIS_TARDIF = 0.4;
export const semeTard = (monde, b) => b?.tard != null && monde.survie.tour - b.tard < 2;

// ── La nature qui revient ───────────────────────────────────────────────────
const RETOUR = { chasse: [1.7, 1.2, 0.8, 0.3], cueillette: [1.3, 1.5, 0.9, 0.3], peche: [1.4, 1.1, 1, 0.5] };
export const retourNature = (monde, a, saison) => (avecSaisons(monde) && !monde.region?.tropical ? RETOUR[a][saison] : 1);

// ── Le feu ──────────────────────────────────────────────────────────────────
const PAR_FOYER = 20; // personnes autour d'un même foyer
export const forceDuFeu = (monde, saison) => (avecSaisons(monde) && saison === monde.survie.climat.saison ? monde.survie.climat.evenement?.effets?.feu ?? 1 : 1);
/** Le bois que brûlent les foyers d'un camp ou d'un village, d'après le froid de cette saison. */
export function boisDuFoyer(monde, t, saison) {
  if (!avecSaisons(monde) || !t.village || monde.region?.tropical) return 0;
  const T = temperatureSaison(monde, t.position.y * monde.N + t.position.x, saison);
  const froid = T >= 5 ? 0 : T >= 0 ? (saison === 3 ? 0.6 : 0) : T >= -8 ? 1 : 1.4; // hors de l’hiver, on ne brûle du bois que s’il gèle
  const habitues = monde.region?.id === 'grandNord' ? 0.7 : 1; // des tentes de peau bien closes
  return Math.ceil((t.population / PAR_FOYER) * froid * habitues * forceDuFeu(monde, saison));
}
export const SANS_FEU = -6;
/** À la fin de la saison, les foyers prennent leur bois. Sans feu, le moral tombe, et les grands froids emportent quelqu'un. */
export function brulerLeBois(monde, t, saison, evts) {
  const v = t.village;
  const faut = boisDuFoyer(monde, t, saison);
  v.brule = Math.min(v.bois, faut);
  v.bois -= v.brule;
  v.froid = v.brule < faut;
  if (!v.froid) return;
  t.moral = Math.max(0, t.moral + SANS_FEU);
  const mort = t.joueur && temperatureSaison(monde, t.position.y * monde.N + t.position.x, saison) < -3 && v.brule < faut / 2 && t.population > 15;
  if (mort) t.population -= 1;
  evts.push({ titre: 'Le froid entre dans les huttes', texte: `Il fallait ${faut} de bois pour les foyers.${mort ? ' Un ancien n’a pas vu le printemps.' : ''} ${SANS_FEU} de moral.`.replace('-', '−'), danger: true });
}

// ── Ce que montre le ciel ───────────────────────────────────────────────────
// Pour chaque temps : la part de la saison sous la pluie ou la neige, et leur force.
const CIELS = {
  secheresse: [0], belEte: [0.06], beauPrintemps: [0.32, 0.4], eteTardif: [0.08], hiverDoux: [0.18, 0.4], pluiesMaigres: [0.12, 0.4],
  gelTardif: [0.25, 0.4], orages: [0.6, 1], automnePluvieux: [0.8, 0.8], crue: [0.85, 1], hiverRude: [0.8, 0.9], grandeNeige: [0.95, 1],
};
/** { sorte: 'pluie' | 'neige' | 'cendre', part, force, sec }. `T` : la température au camp. */
export function cielDeLaSaison(monde, saison, T) {
  const e = monde.survie?.climat?.evenement?.id ?? null;
  const r = monde.region ?? {};
  const sec = SECS.includes(r.id);
  const ordinaire = r.tropical && !sec ? [0.3, 0.5, 0.3, 0.05] : sec ? [0.15, 0.08, 0.15, 0.2] : [0.3, 0.12, 0.4, 0.3];
  const [part, force = 0.55] = CIELS[e] ?? [e === 'faste' ? Math.min(ordinaire[saison], 0.15) : ordinaire[saison]];
  const temps = { sorte: T < 0 || e === 'grandeNeige' ? 'neige' : 'pluie', part, force, sec: e === 'secheresse' };
  // Une catastrophe s'annonce aussi dans le ciel : de longues pluies, un été sans un nuage, une cendre fine.
  const f = monde.fleau;
  if (!f) return temps;
  const proche = monde.survie.tour >= f.frappe;
  if (f.genre === 'eau') return { ...temps, part: proche ? 0.92 : 0.6, force: proche ? 1 : 0.75, sec: false };
  if (f.genre === 'feu') return { ...temps, part: 0, sec: true };
  return proche ? { sorte: 'cendre', part: 0.7, force: 0.6, sec: false } : temps;
}
