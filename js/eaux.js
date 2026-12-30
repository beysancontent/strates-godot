// eaux.js — Les cours d'eau au fil des saisons : ruisseaux, rivières et fleuves ; hautes, basses, à sec, gelées ou en crue.
// Sans affichage ni hasard : le niveau d'une case à une saison est fixé par la carte et le climat du pays.
// On peut donc toujours l'annoncer une saison à l'avance.
//
// `survie.eaux` : quatre tableaux (un par saison), un état par case. Préparé une fois, au départ de la partie.

import { SEUIL_RIVIERE, SEUIL_FLEUVE, temperatureSaison } from './monde.js';

export const EAU = { TERRE: 0, SEC: 1, BASSE: 2, HAUTE: 3, CRUE: 4, GELEE: 5 };
const { TERRE, SEC, BASSE, HAUTE, CRUE, GELEE } = EAU;
export const SEUIL_MOYENNE = SEUIL_RIVIERE * 4;   // débit à partir duquel un bateau passe

/** 'ruisseau', 'riviere' ou 'fleuve', d'après le débit ; null hors d'un cours d'eau. */
export const coursDe = (monde, c) => (!monde.riviere[c] ? null : monde.flux[c] >= SEUIL_FLEUVE ? 'fleuve' : monde.flux[c] >= SEUIL_MOYENNE ? 'riviere' : 'ruisseau');
export const NOM_COURS = { ruisseau: 'Ruisseau', riviere: 'Rivière', fleuve: 'Fleuve' };

// Ce qui coule au printemps, en été, en automne, en hiver (1 : l'ordinaire).
const REGIMES = {
  neige: [1.4, 0.7, 0.9, 0.9],         // la fonte au printemps
  steppe: [1.4, 0.55, 0.8, 0.9],
  mediterranee: [1.2, 0.35, 0.8, 1.3], // l'été est sec
  pluies: [0.7, 1.35, 1.1, 0.4],       // une saison des pluies, puis plus rien
};
const regimeDe = (monde) => REGIMES[monde.region?.tropical ? 'pluies' : monde.region?.id] ?? REGIMES.neige;
const SOURCE = 4;   // km : au départ, l'eau du camp ne tarit jamais

function etatCours(monde, c, s, regime) {
  const quoi = coursDe(monde, c);
  const froid = temperatureSaison(monde, c, s);
  if (froid < (quoi === 'fleuve' ? -9 : -6)) return GELEE;
  if (quoi === 'fleuve') return regime[s] >= 1.3 ? CRUE : HAUTE; // il vient de loin : jamais à sec
  const w = regime[s] * (0.35 + monde.precip[c]);
  if (quoi === 'riviere') return w < 0.22 ? SEC : w < 0.52 ? BASSE : HAUTE;
  return w < 0.43 ? SEC : w < 0.62 ? BASSE : HAUTE;
}

/** Le niveau de l'eau, case par case, pour chacune des quatre saisons. `camps` : là où les tribus commencent, une source tient toute l'année. */
export function preparerEaux(monde, camps = []) {
  const { N } = monde;
  const NN = N * N;
  const regime = regimeDe(monde);
  return [0, 1, 2, 3].map((s) => {
    const l = new Uint8Array(NN);
    const lacs = monde.lacs.map((lac) => (lac.cases.reduce((n, c) => n + temperatureSaison(monde, c, s), 0) / lac.cases.length < -7 ? GELEE : HAUTE));
    for (let c = 0; c < NN; c++) {
      if (monde.ocean[c]) l[c] = HAUTE;
      else if (monde.lacId[c] >= 0) l[c] = lacs[monde.lacId[c]];
      else if (monde.riviere[c]) {
        l[c] = etatCours(monde, c, s, regime);
        if (l[c] === SEC && camps.some((k) => Math.hypot((k % N) - (c % N), ((k / N) | 0) - ((c / N) | 0)) <= SOURCE)) l[c] = BASSE;
      }
    }
    return l;
  });
}
export const etatEau = (monde, c, saison) => monde.survie?.eaux?.[saison]?.[c] ?? TERRE;
const saisonDe = (monde) => (monde.survie?.tour ?? 0) % 4;

/** Un cours d'eau ou un lac doux qui ne tarit en aucune saison. */
export const eauQuiReste = (monde, c) => (monde.lacId[c] >= 0 ? !monde.lacs[monde.lacId[c]].sale : Boolean(monde.riviere[c]) && [0, 1, 2, 3].every((s) => etatEau(monde, c, s) !== SEC));

// ── Les bateaux ─────────────────────────────────────────────────────────────
/** Un bateau peut-il vivre sur cette eau (mer, lac, rivière ou fleuve) ? Les ruisseaux sont trop étroits. */
export const porteBateau = (monde, c) => Boolean(monde.ocean[c] || monde.lacId[c] >= 0 || (monde.riviere[c] && monde.flux[c] >= SEUIL_MOYENNE));
/** L'effort par km pour un bateau : 1 en eau libre, 3 quand l'eau est basse (on le traîne sur le sable), 0 si l'on ne passe pas. */
export function peineBateau(monde, c, saison = saisonDe(monde)) {
  if (!porteBateau(monde, c)) return 0;
  const e = etatEau(monde, c, saison);
  return e === GELEE || e === SEC ? 0 : e === BASSE ? 3 : 1;
}
/** Ce que l'eau laisse pêcher à un bateau : tout, la moitié, presque rien. */
export const peche = { [TERRE]: 0, [SEC]: 0, [BASSE]: 0.45, [HAUTE]: 1, [CRUE]: 0.85, [GELEE]: 0.4 };
/** Dans le Grand Nord, on sait percer la glace : l'hiver, on y pêche mieux que sur la mer. */
export const SOUS_GLACE = 1.4;
export const percent = (monde) => monde.region?.id === 'grandNord';
export const pecheEau = (monde, c, saison) => { const e = etatEau(monde, c, saison); return e === GELEE && percent(monde) ? SOUS_GLACE : peche[e] ?? 1; };

// ── Le poisson et les saisons ───────────────────────────────────────────────
const SAISONS_EAU = {
  mer: [1.2, 1.1, 1.2, 0.55],      // l'hiver, les tempêtes gardent les bateaux au port
  douce: [1.1, 1, 1.4, 0.7],       // l'automne, les poissons remontent les rivières
  tropiques: [1, 1.05, 1.1, 0.9],
};
export const saisonPoisson = (monde, c, saison) => SAISONS_EAU[monde.region?.tropical ? 'tropiques' : monde.ocean[c] ? 'mer' : 'douce'][saison];
/** La richesse d'un cours d'eau, pour une bande qui pêche à la main. */
export const poissonCours = (monde, c) => ({ ruisseau: 0.05, riviere: 0.22, fleuve: 0.4 + Math.min(0.4, monde.flux[c] / 3000) })[coursDe(monde, c)] ?? 0;

const RAYON_FILETS = 3;            // km autour du bateau
const PRISE = 0.12;                // part du poisson qu'un bateau enlève là où il pêche
function* autourDe(monde, c, r) {
  const { N } = monde;
  const x0 = c % N;
  const y0 = (c / N) | 0;
  for (let y = Math.max(0, y0 - r); y <= Math.min(N - 1, y0 + r); y++) {
    for (let x = Math.max(0, x0 - r); x <= Math.min(N - 1, x0 + r); x++) {
      const v = y * N + x;
      if (Math.hypot(x - x0, y - y0) <= r && (monde.ocean[v] || monde.lacId[v] >= 0 || monde.riviere[v])) yield v;
    }
  }
}
/** Ce qu'il reste de poisson autour d'ici, de 0 à 1. */
export function poissonRestant(monde, c) {
  const ab = monde.survie?.abondance.peche;
  if (!ab) return 1;
  let s = 0;
  let n = 0;
  for (const v of autourDe(monde, c, RAYON_FILETS)) { s += ab[v]; n += 1; }
  return n ? s / n : 1;
}
export const direPoisson = (x) => (x > 0.85 ? 'beaucoup de poisson' : x > 0.65 ? 'du poisson' : x > 0.42 ? 'poisson plus rare' : 'eau presque vidée');
/** Un bateau a pêché ici : il y aura moins de poisson, le temps que l'eau se repeuple (`REGEN.peche`, survie.js). */
export function vider(monde, c, part = 1) {
  const ab = monde.survie.abondance.peche;
  for (const v of autourDe(monde, c, RAYON_FILETS)) ab[v] *= 1 - PRISE * part;
}

// ── Dire ce que fait l'eau ──────────────────────────────────────────────────
export const DIRE_EAU = { [SEC]: 'à sec', [BASSE]: 'eaux basses', [HAUTE]: 'belles eaux', [CRUE]: 'en crue', [GELEE]: 'gelé' };
const QUAND = ['au printemps', 'cet été', 'cet automne', 'cet hiver'];
/** « Rivière, eaux basses » : le cours d'eau de cette case, et son niveau. */
export function direCours(monde, c, saison) {
  const e = etatEau(monde, c, saison);
  const quoi = coursDe(monde, c);
  return `${NOM_COURS[quoi]}, ${e === GELEE && quoi === 'riviere' ? 'gelée' : DIRE_EAU[e]}`;
}
/** Ce qui change la saison prochaine sur cette eau, en une phrase courte, ou null. */
export function annonceEau(monde, c, saison) {
  const suite = (saison + 1) % 4;
  const e = etatEau(monde, c, suite);
  if (e === etatEau(monde, c, saison)) return null;
  const quoi = coursDe(monde, c);
  const nom = quoi === 'riviere' ? 'La rivière' : quoi === 'fleuve' ? 'Le fleuve' : quoi ? 'Le ruisseau' : 'Le lac';
  const fem = quoi === 'riviere' ? 'e' : '';
  const dit = { [SEC]: 'sera à sec', [BASSE]: `sera ${fem ? 'basse' : 'bas'}`, [CRUE]: 'sera en crue', [GELEE]: `sera gelé${fem}` }[e] ?? (etatEau(monde, c, saison) === GELEE ? 'dégèlera' : etatEau(monde, c, saison) === CRUE ? 'redescendra' : 'remontera');
  return `${nom} ${dit} ${QUAND[suite]}${e === GELEE && percent(monde) && porteBateau(monde, c) ? ' : on y pêchera par un trou' : ''}.`;
}
/**
 * Les bateaux à prévenir : sur une eau qui porte aujourd'hui, et qui les bloquera la saison prochaine.
 * Renvoie [{ b, c, texte }].
 */
export function bateauxAuSec(monde, t, saison) {
  const suite = (saison + 1) % 4;
  return (t.village?.batiments ?? []).filter((b) => b.type === 'bateau' && !b.reste && !monde.ocean[b.c] && pecheEau(monde, b.c, suite) < 0.5 && pecheEau(monde, b.c, saison) >= 0.5)
    .map((b) => ({ b, c: b.c, texte: annonceEau(monde, b.c, saison) }));
}
