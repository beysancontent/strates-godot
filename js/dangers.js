// dangers.js — Les dangers du début : des bêtes qui rôdent près du camp, une tribu qui nous envie. Sans affichage.
//
// 1. Les bêtes. L'odeur de nos réserves attire les loups, les lions, les ours. On les voit une saison à l'avance ; à la fin de
//    cette saison, elles viennent au camp. Des gardes ou une palissade les tiennent dehors ; des chasseurs peuvent aller les traquer.
// 2. La tribu rivale. Une voisine qui ne nous connaît guère lorgne nos réserves : ses guetteurs viennent, puis sa bande, selon
//    les règles de conflits.js. Un présent l'en détourne, et des amis ne nous envient jamais.
//
//    Depuis `monde.brigands`, une tribu n'attaque plus par envie : voir confiance.js, et brigands.js pour le hasard.
//
// Tout s'annonce, un seul danger à la fois, et l'on n'y perd que des vivres et du moral. Aucun ordre nouveau : on répond avec ses bandes.
// État : `monde.betes` ({ c, n, tour } : celles que l'on voit), `monde.betesApres` et `monde.envieApres` (pas avant cette saison),
// et `envie` dans une dispute (voir conflits.js). Le hasard vient d'un générateur à part, tiré de la graine du monde.

import { avecBrigands, avecDangers, avecGuerre, defense, issue, menacesSur, envier, peutEnvier } from './conflits.js';
import { corpsDe, endurcir, gensCorps, porterLeDeuil } from './guerriers.js';
import { recompenser } from './tactiques.js';
import { creerAleatoire } from './bruit.js';
import { caseBandeValide, eauCase } from './survie.js';

export { avecDangers };
const PREMIERES_BETES = 1;           // à la fin de la 2e saison, on les voit : elles viennent à la fin de la 3e
const PREMIERE_ENVIE = 3;            // les premiers guetteurs rôdent la deuxième année
const CALME_BETES = 6;               // saisons entre deux passages, et jusqu'à deux de plus
const CALME_ENVIE = 10;
const AGE_SANS_BETES = 3;            // elles évitent les bourgs
export const PORTEE_TRAQUE = 2.5;    // km : une bande de chasse à cette distance les traque
/** Ce qui rôde, selon la région. */
export const BETES = {
  tempere: { nom: 'loups', des: 'des loups', couleur: 0x6f7178 },
  steppe: { nom: 'loups', des: 'des loups', couleur: 0x8d8371 },
  sahel: { nom: 'lions', des: 'des lions', couleur: 0xc79a55 },
  ameriqueCentrale: { nom: 'jaguars', des: 'des jaguars', couleur: 0xc98b3a },
  oceanie: { nom: 'crocodiles', des: 'des crocodiles', couleur: 0x5d6b3c },
  mediterranee: { nom: 'loups', des: 'des loups', couleur: 0x7a6d5c },
  grandNord: { nom: 'ours', des: 'des ours', couleur: 0x6a4a34 },
};
export const betesDe = (monde) => BETES[monde.region?.id ?? monde.region] ?? BETES.tempere;

const caseCamp = (m, t) => t.position.y * m.N + t.position.x;
const ecart = (m, a, b) => Math.hypot((a % m.N) - (b % m.N), ((a / m.N) | 0) - ((b / m.N) | 0));
const peuple = (t) => t.village?.peuple ?? t.population;
const borne = (x, a, b) => (x < a ? a : x > b ? b : x);

/** Les bêtes que `t` voit rôder en ce moment, ou null. */
export const betesVues = (monde, t) => (t?.joueur && t.village && avecDangers(monde) ? monde.betes ?? null : null);
/** Les bandes de chasse qui les suivent à la trace. */
const traqueurs = (monde, b, bandes) => bandes.filter((x) => x.a === 'chasse' && x.c >= 0 && ecart(monde, x.c, b.c) <= PORTEE_TRAQUE).length;
/**
 * Ce qui arriverait si la saison finissait avec ces bandes : { n, force, parts, chasseurs, fin }.
 * `fin` : 'traque' (chassées, avec un butin), 'repousses', 'vivres' ou 'degats'. Des chasseurs trop peu nombreux aident à moitié.
 */
export function direBetes(monde, t, bandes, bientot = true) {
  const b = monde.betes;
  const d = defense(monde, t, caseCamp(monde, t), bandes, bientot);
  const chasseurs = Math.round(traqueurs(monde, b, bandes) * peuple(t) * 0.1) + gensCorps(t, 0); // ceux que l'on a formés y vont d'eux-mêmes
  const aide = Math.floor(chasseurs / 2);
  const force = d.total + aide;
  return { n: b.n, force, parts: aide ? [...d.parts, { nom: 'chasseurs', n: aide }] : d.parts, chasseurs, fin: chasseurs >= b.n ? 'traque' : issue(b.n, force) };
}

/** À la fin d'une saison, après les conflits : les bêtes viennent, d'autres approchent, et une voisine se met à nous envier. */
export function apresDangers(monde, bilans) {
  if (!avecDangers(monde)) return;
  const tour = monde.survie.tour - 1;
  const t = monde.tribus.find((x) => x.joueur);
  if (!t?.village || t.disparue) { monde.betes = null; return; }
  const rng = monde.dangersRng ??= creerAleatoire(`strates:${monde.graine}:dangers`);
  const bilan = bilans.find((b) => b.tribu === t);
  const E = betesDe(monde);
  const dire = (titre, texte, plus = {}) => {
    bilan?.village?.evts.push({ genre: 'autres', titre, texte, ...plus });
    t.journal?.push({ tour, quand: `${['printemps', 'été', 'automne', 'hiver'][tour % 4]}, an ${Math.floor(tour / 4) + 1}`, texte: `${titre} : ${texte}`, type: plus.danger ? 'perte' : 'autres' });
  };
  const moral = (n) => { t.moral = borne(t.moral + n, 0, 100); };

  // 1. Celles que l'on voyait viennent au camp.
  if (monde.betes) {
    const r = direBetes(monde, t, bilan?.bandes ?? [], false);
    if (avecGuerre(monde)) {
      const blesse = r.fin === 'degats' || (r.fin !== 'traque' && r.chasseurs > 0);
      if (blesse) porterLeDeuil(monde, t, 0, 1, tour);
      endurcir(t, 0, r.fin === 'traque' ? 2 : r.fin === 'repousses' ? 0 : -1, r.fin === 'traque' ? `La traque des ${E.nom}` : `Les ${E.nom} leur ont échappé`, tour);
      if (corpsDe(t, 0)) corpsDe(t, 0).actif = tour;
    }
    const Les = `Les ${E.nom}`;
    if (r.fin === 'traque') {
      const butin = r.n * 2;
      t.vivres += butin;
      moral(4);
      t.village.renom = (t.village.renom ?? 0) + 3;
      dire('Belle traque !', `${Les} n’approcheront plus. Les chasseurs rapportent ${butin} vivres, et l’on parle de nous : +3 de renom.`, { genre: 'defense' });
    } else if (r.fin === 'repousses') {
      moral(2);
      dire('Tenus à distance', `${Les} ont tourné autour du camp, puis sont repartis. Ils étaient ${r.n}, nous tenions ${r.force}.${recompenser(t, Math.round(r.n), tour)}`, { genre: 'defense' });
    } else {
      const pris = Math.round(Math.min(t.vivres * (r.fin === 'degats' ? 0.35 : 0.18), r.n * (r.fin === 'degats' ? 2.2 : 1.2)));
      t.vivres -= pris;
      moral(r.fin === 'degats' ? -5 : -3);
      if (pris) bilan?.village?.gains.push({ c: caseCamp(monde, t), n: -pris, a: 'perte' });
      dire(`${Les} au camp`, `Ils sont venus la nuit${pris ? ` et ont pris ${pris} vivres` : ''}. Ils étaient ${r.n}, nous tenions ${r.force}. Des gardes ou une palissade les tiendraient dehors.`, { danger: true });
    }
    monde.betes = null;
    monde.betesApres = tour + CALME_BETES + Math.floor(rng() * 3);
  } else if (t.village.age < AGE_SANS_BETES && tour >= Math.max(monde.dangers + PREMIERES_BETES, monde.betesApres ?? 0) && !menacesSur(monde, t).length && !monde.bande && !monde.fleau) {
    // 2. D'autres approchent : à quelques kilomètres, à découvert, loin des bâtiments.
    const c0 = caseCamp(monde, t);
    for (let k = 0; k < 30 && !monde.betes; k++) {
      const a = rng() * Math.PI * 2;
      const r = 5.2 + rng() * 1.6;
      const c = Math.round(t.position.y + Math.sin(a) * r) * monde.N + Math.round(t.position.x + Math.cos(a) * r);
      const auSec = [-1, 0, 1].every((dy) => [-1, 0, 1].every((dx) => !eauCase(monde, c + dy * monde.N + dx)));
      if (!caseBandeValide(monde, c0, c, t) || (k < 20 && !auSec) || t.village.batiments.some((b) => ecart(monde, b.c, c) < 1.5)) continue;
      monde.betes = { c, n: 4 + t.village.age * (t.village.age > 1 ? 1.5 : 1), tour };
    }
  }

  // 3. Une voisine nous envie : celle qui nous connaît le moins bien, la plus proche à égalité.
  // Depuis confiance.js, l'envie ne suffit plus : elle use la confiance, et c'est la confiance qui décide.
  if (!avecBrigands(monde) && (t.village.age < 4 || avecGuerre(monde)) && tour >= Math.max(monde.dangers + PREMIERE_ENVIE, monde.envieApres ?? 0)) {
    const c0 = caseCamp(monde, t);
    const o = monde.tribus.filter((x) => x !== t && peutEnvier(monde, x, t))
      .sort((x, y) => (x.relations[t.id] ?? 0) - (y.relations[t.id] ?? 0) || ecart(monde, caseCamp(monde, x), c0) - ecart(monde, caseCamp(monde, y), c0))[0];
    if (o) {
      envier(monde, o, t);
      monde.envieApres = tour + CALME_ENVIE - (avecGuerre(monde) ? 2 : 0);
    }
  }
}
