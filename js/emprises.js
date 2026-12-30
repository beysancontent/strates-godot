// emprises.js — La place que prend un bâtiment. Des règles seulement, aucun affichage.
//
// Une case (1 km) se coupe en quatre demi-cases. Un puits en prend une ; un champ, vingt-cinq. Tout ce qu'il couvre doit être
// libre, et le sol doit le porter : au sec, hors des routes et du canal.
// Un bâtiment garde sa case `c`, comme avant, et le coin où il est posé, `s` : 0 (rien d'écrit), 1 à l'est, 2 au sud, 3 les deux.
import { voieSur } from './routes.js';

export const avecEmprises = (monde) => monde.emprises != null && (monde.survie?.tour ?? 0) >= monde.emprises;

/** Largeur et profondeur, en demi-cases. Les bateaux et les éclaireurs n'en ont pas : ils bougent. */
export const EMPRISES = {
  puits: [1, 1],
  abri: [2, 2], pont: [2, 2],
  sechoir: [3, 3], reserve: [3, 3], tour: [3, 3], phare: [3, 3], digue: [3, 3], ponton: [3, 3], canal: [3, 3], palissade: [3, 3],
  hutte: [4, 4], grenier: [4, 4], rempart: [4, 4],
  champ: [5, 5], enclos: [5, 5], cercle: [5, 5], atelier: [5, 5], poterie: [5, 5], tissage: [5, 5], marche: [5, 5], porte: [5, 5], mat: [5, 5],
  scierie: [6, 6], colosse: [6, 6], arbre: [6, 6],
  sanctuaire: [7, 7], cairn: [7, 7],
  hameau: [8, 8], geant: [9, 9],
  maison: [9, 5],
};
const FEU = [4, 4];                                    // le feu du camp et les tentes autour
const AU_BORD = new Set(['ponton', 'digue', 'colosse', 'phare']); // ils peuvent mordre sur l'eau

/** Le rectangle couvert, en demi-cases : [gauche, haut, droite, bas], droite et bas exclus. */
export function rectangle(monde, [l, h], c, s = 0) {
  const x = 2 * (c % monde.N) + (s & 1) - ((l - 1) >> 1);
  const y = 2 * Math.floor(c / monde.N) + (s >> 1) - ((h - 1) >> 1);
  return [x, y, x + l, y + h];
}
/** Le milieu d'un bâtiment, en cases : [x, y]. */
export function milieu(monde, type, c, s = 0) {
  const E = EMPRISES[type];
  if (!E) return [(c % monde.N) + 0.5, Math.floor(c / monde.N) + 0.5];
  const [a, b, d, e] = rectangle(monde, E, c, s);
  return [(a + d) / 4, (b + e) / 4];
}
const rentrer = ([a, b, c, d], k) => {
  const x = Math.min(k, (c - a - 1) >> 1);
  const y = Math.min(k, (d - b - 1) >> 1);
  return [a + x, b + y, c - x, d - y];
};
const touchent = (p, q) => p[0] < q[2] && q[0] < p[2] && p[1] < q[3] && q[1] < p[3];
/** Les cases sous un rectangle ; -1 pour ce qui sort de la carte. */
function* sous(monde, [a, b, c, d]) {
  for (let y = b >> 1; y <= (d - 1) >> 1; y++) for (let x = a >> 1; x <= (c - 1) >> 1; x++) yield x < 0 || y < 0 || x >= monde.N || y >= monde.N ? -1 : y * monde.N + x;
}
/** Les cases sous le cœur d'un bâtiment : celles que l'on regarde pour le porter. */
export const coeur = (monde, type, c, s = 0) => (EMPRISES[type] ? [...sous(monde, rentrer(rectangle(monde, EMPRISES[type], c, s), 1))].filter((x) => x >= 0) : [c]);
/** Les cases que couvre ce bâtiment. */
export const cellules = (monde, b) => (EMPRISES[b.type] ? [...sous(monde, rectangle(monde, EMPRISES[b.type], b.c, b.s))].filter((c) => c >= 0) : [b.c]);
/** Ce bâtiment couvre-t-il le milieu de la case `c` ? */
export function couvre(monde, b, c) {
  if (!EMPRISES[b.type]) return b.c === c;
  const [x0, y0, x1, y1] = rectangle(monde, EMPRISES[b.type], b.c, b.s);
  const [x, y] = [2 * (c % monde.N) + 1, 2 * Math.floor(c / monde.N) + 1];
  return x >= x0 && x <= x1 && y >= y0 && y <= y1;
}

/**
 * Pourquoi ce bâtiment ne tient pas là, ou null.
 * `serre` : il se glisse entre les autres (un puits, un abri, le marché d'une ville, un pont). `dansLEau(c)`, `canal(c)`, `camp(t)` viennent de village.js.
 */
export function raisonEmprise(monde, t, type, c, s, { serre, petits, dansLEau, canal, camp }) {
  const E = EMPRISES[type];
  if (!E) return null;
  const R = rectangle(monde, E, c, s);
  // Le bord peut toucher une rive ou une route : on ne regarde que le cœur.
  if (type !== 'pont') {
    for (const x of sous(monde, rentrer(R, 1))) {
      if (x < 0) return 'Hors de la carte.';
      if (x === c) continue; // déjà regardée par le reste des règles
      if (!t.connu[x]) return 'Une partie serait en terre inconnue.';
      if (!AU_BORD.has(type) && dansLEau(x)) return 'Il lui faut plus de place : il aurait les pieds dans l’eau.';
      if (type !== 'puits' && voieSur(monde, x) === 2) return 'Il lui faut plus de place : la route passe là.';
      if (canal(x)) return 'Il lui faut plus de place : le canal passe là.';
    }
  }
  if (touchent(R, rectangle(monde, FEU, camp(t)))) return 'Laisse de la place autour du feu.';
  for (const o of monde.tribus) {
    if (o.disparue) continue;
    for (const b of o.village?.batiments ?? []) {
      const F = EMPRISES[b.type];
      if (!F || b.c < 0) continue;
      if (b.c === c) return 'La place est prise.'; // un seul bâtiment par case, même petit
      const Q = rectangle(monde, F, b.c, b.s);
      if (touchent(R, serre || petits.has(b.type) ? rentrer(Q, 1) : Q)) return 'La place est prise.';
    }
  }
  return null;
}
