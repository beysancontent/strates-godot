// emplois.js — Qui travaille où. Sans affichage ni hasard.
//
// Au campement et au hameau, le chef place ses bandes ; seuls les bateaux demandent un équipage, à partir du troisième.
// À partir du village, les gens se mettent seuls au travail : chaque bâtiment offre des places, prises dans l'ordre de
// ce que la tribu a de plus pressé (`v.priorite`). Les autres forment les bandes : chasse, cueillette, pêche, bois, pierre.
//
// survie.js compte ici les bras qui restent aux bandes ; village.js, ce que donne un bâtiment plus ou moins rempli.

import { METIERS } from './metiers.js';

export const ACTIFS = 0.6;               // part de la tribu en âge de travailler (PART_ACTIFS dans survie.js)
export const EQUIPAGE = 2;               // pêcheurs par bateau
export const EN_FAMILLE = 2;             // avant le village, les premiers bateaux ne prennent pas de bras
const GENS_PAR_BATEAU = 14;              // au-delà du premier, il faut tant de personnes par bateau armé
export const AGE_LIBRE = 2;              // le village
export const PLACES = { champ: 2, enclos: 1, bateau: EQUIPAGE, scierie: 1, poterie: 3, tissage: 3, atelier: 3 };
const METIER = { champ: 1.6, enclos: 1.5, bateau: 1.5 }; // des gens dont c'est le métier font mieux que ceux qui y passent
const PART_EMPLOIS = 0.6;               // il reste toujours du monde pour courir les bois
const SEUL = { champ: 0.25, enclos: 0.35 }; // ce que la terre et les bêtes donnent sans personne
const FAIM = 0.35;                       // vivres par personne en dessous desquels on mange avant tout le reste

/** Ce qui passe en premier, choisi par le dirigeant. L'ordre de la liste est celui des sauvegardes : on n'ajoute qu'à la fin. */
export const PRIORITES = [
  { id: 'nourrir', nom: 'Se nourrir', texte: 'Les champs, les bêtes et les bateaux d’abord.', ordre: ['champ', 'enclos', 'bateau', 'metier', 'scierie'] },
  { id: 'batir', nom: 'Bâtir', texte: 'La scierie d’abord, et plus de bandes au bois et à la pierre.', ordre: ['scierie', 'champ', 'enclos', 'bateau', 'metier'] },
  { id: 'commercer', nom: 'Commercer', texte: 'Les ateliers et les bateaux d’abord.', ordre: ['metier', 'bateau', 'champ', 'enclos', 'scierie'] },
  { id: 'defendre', nom: 'Se défendre', texte: 'Des gardes au camp, et de quoi manger.', ordre: ['champ', 'enclos', 'bateau', 'scierie', 'metier'] },
  { id: 'soi', nom: 'Je m’en occupe', texte: 'Tu places toi-même les bandes, comme au hameau.', ordre: ['champ', 'enclos', 'bateau', 'metier', 'scierie'] },
];
export const estLibre = (t) => (t.village?.age ?? 0) >= AGE_LIBRE;
export const prioriteDe = (t) => PRIORITES[t.village?.priorite ?? 0] ?? PRIORITES[0];
const genre = (type) => (METIERS[type] ? 'metier' : type);

const enEau = (b) => b.type === 'bateau' && b.reste === 0 && !b.ferme;
/** Combien de bateaux la tribu peut armer. Le premier part toujours. */
export const bateauxPossibles = (t) => 1 + Math.floor(t.population / GENS_PAR_BATEAU);
function bateauxArmes(t) {
  return t.village.batiments.filter(enEau).slice(0, bateauxPossibles(t));
}
/** Un bâtiment qui offre des places de travail, ouvert ou non. */
export const emploie = (t, b) => Boolean(PLACES[b.type]) && b.reste === 0 && b.abime == null && (!METIERS[b.type] || Boolean(t.village.metiers));
/** Est-il fermé ? Les ateliers gardent leur propre marque (`actif`). */
export const estFerme = (b) => (METIERS[b.type] ? !b.actif : Boolean(b.ferme));

/**
 * À partir du village : { postes: Map(bâtiment → gens), pourvus, places, actifs, dispo }.
 * `v.figes` : ce qui a été décidé au début de la résolution, pour que toute la saison compte pareil.
 */
export function emplois(t, ailleurs = 0) {
  const v = t.village;
  if (v.figes) return v.figes;
  const actifs = Math.max(1, Math.round(t.population * ACTIFS));
  const dispo = Math.max(0, Math.floor(actifs * Math.max(0, 1 - ailleurs) * PART_EMPLOIS));
  const l = v.batiments.filter((b) => emploie(t, b) && !estFerme(b));
  const ordre = v.presse ? PRIORITES[0].ordre : prioriteDe(t).ordre; // la faim passe avant tout
  const rang = new Map(l.map((b, i) => [b, ordre.indexOf(genre(b.type)) * 1000 + i]));
  const postes = new Map();
  let reste = dispo;
  let places = 0;
  for (const b of [...l].sort((x, y) => rang.get(x) - rang.get(y))) {
    const n = Math.min(PLACES[b.type], reste);
    postes.set(b, n);
    places += PLACES[b.type];
    reste -= n;
  }
  return { postes, pourvus: dispo - reste, places, actifs, dispo };
}
/** Au début d'une saison : a-t-on trop peu de vivres pour penser à autre chose ? */
export function ouvrirEmplois(t) {
  const v = t.village;
  if (!v) return;
  delete v.figes;
  v.presse = t.vivres < t.population * FAIM;
}
export const figerEmplois = (t, ailleurs) => { if (estLibre(t)) t.village.figes = emplois(t, ailleurs); };

/** Ce qu'un bâtiment donne (0 : rien, 1 : comme au hameau, un peu plus quand toutes les places sont prises) avec les gens qui y travaillent. Avant le village, tout tourne en famille. */
export function rempli(t, b, ailleurs = 0) {
  if (!PLACES[b.type] || b.reste) return 1;
  if (estLibre(t) && estFerme(b)) return 0;
  if (!estLibre(t)) return b.type === 'bateau' && !bateauxArmes(t).includes(b) ? 0 : 1;
  const n = emplois(t, ailleurs).postes.get(b) ?? 0;
  const seul = SEUL[b.type] ?? 0;
  return seul + ((METIER[b.type] ?? 1) - seul) * (n / PLACES[b.type]);
}
/** La part que donnerait un bâtiment de plus, avec les gens qu'il reste pour le tenir. */
export function promet(t, type, ailleurs = 0) {
  if (!estLibre(t) || !PLACES[type]) return 1;
  const b = { type, reste: 0, actif: true };
  return rempli({ ...t, village: { ...t.village, figes: undefined, batiments: [...t.village.batiments, b] } }, b, ailleurs);
}
export const gensAu = (t, b, ailleurs = 0) => (estLibre(t) ? emplois(t, ailleurs).postes.get(b) ?? 0 : null);
export const sansEquipage = (t, b, ailleurs = 0) => b.type === 'bateau' && b.reste === 0 && rempli(t, b, ailleurs) === 0;

/** La part des bras que prennent les bâtiments. */
export function brasDesBatiments(t, ailleurs = 0) {
  if (estLibre(t)) { const e = emplois(t, ailleurs); return e.pourvus / e.actifs; }
  const n = bateauxArmes(t).length;
  return n > EN_FAMILLE ? (EQUIPAGE * (n - EN_FAMILLE)) / Math.max(1, t.population * ACTIFS) : 0;
}

/** Ce qui manque de bras : [{ b, n, places }], le plus vide d'abord. */
export function manquesDeBras(t, ailleurs = 0) {
  if (!estLibre(t)) return [];
  return [...emplois(t, ailleurs).postes].map(([b, n]) => ({ b, n, places: PLACES[b.type] })).filter((x) => x.n < x.places).sort((x, y) => x.n / x.places - y.n / y.places);
}

/** Les bandes que la tribu envoie d'elle-même au bois, à la pierre et à la garde, d'après la priorité : { bois, pierre, garde }. */
export function bandesVoulues(t, { danger = false } = {}) {
  const v = t.village;
  const p = prioriteDe(t).id;
  const aise = t.vivres > t.population;
  const r = { bois: 1, pierre: 0, garde: danger ? 1 : 0 };
  if (v.presse) return r;
  const n = { nourrir: aise ? 3 : 2, batir: aise ? 5 : 4, commercer: 3, defendre: 2 }[p] ?? 2;
  // On va chercher d'abord ce qui manque le plus : le bois sert deux fois plus que la pierre.
  let bois = v.bois / 2;
  let pierre = v.pierre;
  r.bois = 0;
  for (let k = 0; k < n; k++) if (bois <= pierre) { r.bois += 1; bois += 5; } else { r.pierre += 1; pierre += 5; }
  if (p === 'defendre') r.garde = danger ? 3 : 2;
  return r;
}
