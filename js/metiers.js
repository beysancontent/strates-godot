// metiers.js — Les métiers : la poterie, le tissage et la taille des outils.
// Un atelier occupe un dixième des bras et vaut ce que vaut son emplacement. La tribu use un peu de ce qu'il
// fabrique à chaque saison (et y gagne) ; le reste se garde ou s'échange avec les voisines.
// Sans Three.js et sans dépendance à village.js, qui s'en sert, tout comme survie.js.

import { GAIN as INV, sait } from './inventions.js';
import { primeQuartier } from './quartiers.js';
import { primeRoute } from './routes.js';
import { BIOME } from './monde.js';

/** Ce que l'on fabrique. `valeur` : en rations, pour les échanges. */
export const BIENS = {
  pots: { nom: 'Pots', un: 'pot', valeur: 3, effet: 'Moins de vivres gâtés, et davantage en réserve' },
  etoffes: { nom: 'Étoffes', un: 'étoffe', valeur: 3.5, effet: 'L’hiver coûte moins de vivres, le moral et le renom montent' },
  outils: { nom: 'Outils', un: 'outil', valeur: 3.5, effet: 'Tous les bras travaillent mieux' },
};
export const NOMS_BIENS = Object.keys(BIENS);
/** Les ateliers, par type de bâtiment. `prend` : ce qu'il faut leur fournir chaque saison. */
export const METIERS = {
  poterie: { bien: 'pots', nom: 'la poterie', gens: 'potiers', prend: { bois: 1 }, conseil: 'Elle aime l’argile, la rive et le bois.' },
  tissage: { bien: 'etoffes', nom: 'le tissage', gens: 'tisserands', prend: {}, conseil: 'Il aime les enclos et les champs.' },
  atelier: { bien: 'outils', nom: 'la taille des outils', gens: 'tailleurs', prend: { pierre: 1 }, conseil: 'Il aime le silex, la roche et les galets.' },
};
/** Dans le Grand Nord, pas de laine ni de lin : le même atelier prépare les peaux et fait des fourrures. */
export const auxFourrures = (monde) => monde.region?.id === 'grandNord';
const NOMS_NORD = [
  [BIENS.etoffes, { nom: 'Fourrures', un: 'fourrure' }],
  [METIERS.tissage, { nom: 'la pelleterie', gens: 'pelletiers', conseil: 'Elle aime la taïga, le gibier et les rennes.' }],
];
const NOMS_AILLEURS = NOMS_NORD.map(([o, l]) => [o, Object.fromEntries(Object.keys(l).map((k) => [k, o[k]]))]);
/** Donne aux métiers les mots du pays, au départ de la partie. */
export const nommerMetiers = (monde) => { for (const [o, l] of auxFourrures(monde) ? NOMS_NORD : NOMS_AILLEURS) Object.assign(o, l); };
/** Ce que chaque pays fait de mieux. */
const TALENTS = {
  tempere: { atelier: 1.3 },
  steppe: { tissage: 1.4 },
  sahel: { poterie: 1.35 },
  ameriqueCentrale: { poterie: 1.2, tissage: 1.2 },
  oceanie: { tissage: 1.3 },
  mediterranee: { poterie: 1.3 },
  grandNord: { atelier: 1.15, tissage: 1.35 },
};
export const talentDuPays = (monde, type) => TALENTS[monde.region?.id ?? 'tempere']?.[type] ?? 1;

import { brasAuLoin } from './survie.js';
import { rempli } from './emplois.js';
/** De 0 à 1 : l'atelier a-t-il tous ses artisans ? */
const tenu = (t, b) => rempli(t, b, brasAuLoin(t));
const BRAS = 0.1;                 // part des bras qu'occupe un atelier
const PAR_SAISON = 5.5;           // objets par saison, sur un bon emplacement
const PERSONNES_PAR_OBJET = 30;   // un objet de chaque sorte s'use par saison pour tant de personnes
const BOISE = { [BIOME.FORET]: 1, [BIOME.TAIGA]: 1, [BIOME.JUNGLE]: 1, [BIOME.GARRIGUE]: 0.5, [BIOME.PLAINE]: 0.4, [BIOME.MARAIS]: 0.4, [BIOME.SAVANE]: 0.4, [BIOME.PRAIRIE]: 0.2 };

const ecart = (m, a, b) => Math.hypot((a % m.N) - (b % m.N), ((a / m.N) | 0) - ((b / m.N) | 0));
const borne = (x, a, b) => (x < a ? a : x > b ? b : x);
function* alentour(m, c, r) {
  for (let dy = -r; dy <= r; dy++) {
    for (let dx = -r; dx <= r; dx++) {
      const x = (c % m.N) + dx;
      const y = ((c / m.N) | 0) + dy;
      if (x >= 0 && y >= 0 && x < m.N && y < m.N && Math.hypot(dx, dy) <= r) yield y * m.N + x;
    }
  }
}
const gisement = (m, type, c, r) => m.ressources.some((x) => x.type === type && ecart(m, x.c, c) <= r);

/** Ce que vaut un emplacement pour un métier, de 0,1 à 1,5, et ce qui le rend bon. */
export function emplacement(monde, t, type, c) {
  const atouts = [];
  let q = 0.15;
  const plus = (n, texte) => { if (n > 0.04) { q += n; if (texte && n >= 0.15) atouts.push(texte); } };
  if (type === 'poterie') {
    plus(gisement(monde, 'argile', c, 4) ? 0.65 : 0, 'argile');
    let rive = 0;
    let bois = 0;
    let n = 0;
    for (const x of alentour(monde, c, 3)) {
      n += 1;
      if (monde.riviere[x] || monde.lacId[x] >= 0) rive = Math.max(rive, ecart(monde, x, c) <= 2 ? 0.4 : 0.2);
      else if (!monde.ocean[x]) bois += BOISE[monde.biome[x]] ?? 0;
    }
    plus(rive, 'rive argileuse');
    plus(0.35 * Math.min(1, (bois / n) * 1.8), 'bois pour le four');
  } else if (type === 'tissage' && auxFourrures(monde)) {
    let bois = 0;
    let n = 0;
    for (const x of alentour(monde, c, 4)) { n += 1; if (monde.biome[x] === BIOME.TAIGA || monde.biome[x] === BIOME.FORET) bois += 1; }
    plus(0.45 * Math.min(1, (bois / n) * 1.6), 'bêtes de la taïga');
    plus(gisement(monde, 'gibier', c, 6) || gisement(monde, 'troupeau', c, 6) ? 0.35 : 0, 'gibier');
    plus(Math.min(2, t.village.batiments.filter((b) => b.type === 'enclos' && ecart(monde, b.c, c) <= 6).length) * 0.25, 'peaux des rennes');
  } else if (type === 'tissage') {
    const pres = (x) => t.village.batiments.filter((b) => b.type === x && ecart(monde, b.c, c) <= 4.5);
    const enclos = pres('enclos');
    const champs = pres('champ');
    plus(Math.min(2, enclos.length) * 0.5 + enclos.filter((b) => b.niveau).length * 0.1, 'laine des enclos');
    plus(Math.min(2, champs.length) * (monde.region?.tropical ? 0.45 : 0.25), monde.region?.tropical ? 'coton des champs' : 'lin des champs');
    plus(gisement(monde, 'troupeau', c, 6) ? 0.2 : 0, 'troupeaux');
  } else {
    plus(gisement(monde, 'silex', c, 4) ? 0.6 : 0, 'silex');
    let s = 0;
    let n = 0;
    for (const x of alentour(monde, c, 2)) {
      n += 1;
      if (monde.biome[x] === BIOME.ROCHE) s += 1;
      else if (monde.riviere[x]) s += 0.55;
      else if (!monde.ocean[x] && monde.lacId[x] < 0 && monde.pente[x] > 0.15) s += 0.45;
    }
    plus(0.75 * Math.min(1, (s / n) * 1.6), 'pierre');
  }
  return { q: borne(q, 0.1, 1.5), atouts };
}
export const direEmplacement = (q) => (q < 0.4 ? 'Mauvais endroit' : q < 0.75 ? 'Endroit passable' : q < 1.1 ? 'Bon endroit' : 'Très bon endroit');

const VASES = 1.25;                  // les vases peints venus de loin donnent des idées (voir cites.js)
/** Le savoir des artisans grandit avec les saisons : jusqu'à moitié plus au bout de dix. */
export const maitrise = (b) => 1 + Math.min(0.5, 0.05 * (b.metier ?? 0));
export const SAISONS_MAITRE = 10;
/** Objets par saison (avec des décimales) de cet atelier, ou d'un atelier neuf posé là. */
export const fabrication = (monde, t, type, c, b = {}) => (type === 'poterie' && sait(t, 'four') ? INV.four : 1) * (b.type ? tenu(t, b) : 1) * PAR_SAISON * emplacement(monde, t, type, c).q * talentDuPays(monde, type) * maitrise(b)
  * primeQuartier(t.village, b) * primeRoute(monde, t.position.y * monde.N + t.position.x, c) * (t.village?.denrees?.includes('vases') ? VASES : 1);

export const enReserve = (v, bien) => v?.biens?.[bien] ?? 0;
/** Ce que la tribu use de chaque sorte d'objet en une saison. */
export const usureBiens = (t) => Math.max(1, Math.ceil(t.population / PERSONNES_PAR_OBJET));
/** Part de la tribu équipée, de 0 à 1 ; rien si l'on garde ces objets pour les échanger. */
export const equipe = (t, bien) => (!t.village?.metiers || t.village.garde?.[bien] ? 0 : Math.min(1, enReserve(t.village, bien) / usureBiens(t)));
export const auTravail = (v) => v.batiments.filter((b) => b.actif && b.reste === 0 && METIERS[b.type]);
export const brasDesMetiers = (v) => (v.metiers ? BRAS * auTravail(v).length : 0);

/** Ce que les objets changent : pertes et réserves (pots), froid et moral (étoffes), travail (outils). */
export const GAIN_POTS = 0.4;
export const GAIN_FROID = 0.6;
export const GAIN_OUTILS = 0.2;
