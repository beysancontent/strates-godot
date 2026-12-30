// tactiques.js — Comment on reçoit ceux qui viennent : tenir, tendre une embuscade, ou sortir à leur rencontre. Sans affichage ni hasard.
//
// Un ordre facultatif, qui vaut pour la saison. Sans lui, on tient, comme toujours.
// 1. Tenir : chacun à son poste ; les palissades, les tours et le rempart comptent en entier.
// 2. L'embuscade : elle vaut ce que valent les bois autour du lieu visé, et les chasseurs que l'on a formés. Les murs n'y servent qu'à moitié.
//    Réussie, ceux qui fuient laissent leurs vivres. Peu des nôtres tombent.
// 3. La sortie : les guerriers y donnent toute leur force, les habitants presque rien, les murs rien du tout.
//    Réussie, on parle de nous et les guerriers s'endurcissent. On y perd plus de monde.
//
// État, par village : `tactique` (1 ou 2 ; absent : on tient), oublié à la fin de la saison. Action : { k: 'ta', v }.
import { avecGuerre, menacesSur } from './conflits.js';
import { brigandsVus } from './brigands.js';
import { betesVues } from './dangers.js';
import { corpsDe, endurcir, seMetALAbri } from './guerriers.js';
import { boisAutour } from './village.js';

export const TACTIQUES = [
  { nom: 'Tenir', effet: 'Les murs comptent en entier.' },
  { nom: 'Embuscade', effet: 'Mieux avec des bois et des chasseurs.' },
  { nom: 'Sortir', effet: 'Mieux avec des guerriers. Plus de morts.' },
];
const RUSE = { base: 0.7, bois: 0.66, chasseurs: 0.12, murs: 0.5 };
const SORTIE = { habitants: 0.5, guerriers: 1.7, autres: 1.15 };
const GENS = ['habitants', 'gardes', 'guerriers', 'alliées', 'brigands amis'];
/** Ce que chaque façon de se battre coûte en vies : la nôtre, la leur. */
export const VIES = [[1, 1], [0.7, 1.2], [1.35, 1.4]];
const GLOIRE = { renom: 3, moral: 2, force: 1 };

export const tactiqueDe = (t) => t?.village?.tactique ?? 0;

/** Ce que valent les bois autour de ce lieu pour s'y cacher, de 0 à 1. */
export function couvert(monde, c) {
  const { N } = monde;
  let mieux = 0;
  for (let dy = -4; dy <= 4; dy += 2) for (let dx = -4; dx <= 4; dx += 2) {
    const [x, y] = [(c % N) + dx, ((c / N) | 0) + dy];
    if (x > 2 && y > 2 && x < N - 3 && y < N - 3) mieux = Math.max(mieux, boisAutour(monde, y * N + x));
  }
  return Math.min(1, mieux);
}
/** Les forces de la défense, une fois chacun placé. */
export function placer(monde, t, but, parts) {
  const v = tactiqueDe(t);
  if (!v) return parts;
  const ruse = RUSE.base + RUSE.bois * couvert(monde, but) + RUSE.chasseurs * (corpsDe(t, 0)?.n ?? 0);
  const part = ({ nom }) => (v === 1 ? (GENS.includes(nom) ? ruse : RUSE.murs) : GENS.includes(nom) ? SORTIE[nom] ?? SORTIE.autres : 0);
  return parts.map((p) => ({ nom: p.nom, n: Math.round(p.n * part(p)) })).filter((p) => p.n > 0);
}

export function raisonTactique(monde, t, a) {
  if (!avecGuerre(monde) || !t.village?.corps) return 'Pas encore.';
  if (!TACTIQUES[a.v]) return 'Ordre inconnu.';
  if (tactiqueDe(t) === a.v) return 'C’est déjà ce que l’on fait.';
  if (seMetALAbri(monde, t)) return 'Tout le monde est à l’abri.';
  return menacesSur(monde, t).some((m) => m.etape === 'marche') || brigandsVus(monde, t) || betesVues(monde, t) ? null : 'Personne ne nous menace.';
}
const poser = (v, x) => { if (x) v.tactique = x; else delete v.tactique; };
export function appliquerTactique(monde, t, a) {
  if (raisonTactique(monde, t, a)) return false;
  a.avant = tactiqueDe(t);
  poser(t.village, a.v);
  return true;
}
export const annulerTactique = (t, a) => poser(t.village, a.avant);
/** Le temps d'un calcul : ce que donnerait cette tactique. */
export function avecTactique(t, x, f) {
  const avant = tactiqueDe(t);
  poser(t.village, x);
  try { return f(); } finally { poser(t.village, avant); }
}

/** On les a repoussés : ce que rapporte la façon dont on s'y est pris. Rend la phrase à dire. */
export function recompenser(t, gens, tour) {
  const v = tactiqueDe(t);
  if (v === 1) {
    t.vivres += gens;
    return ` Pris dans l’embuscade, ils laissent ${gens} vivres.`;
  }
  if (v === 2) {
    t.village.renom = (t.village.renom ?? 0) + GLOIRE.renom;
    t.moral = Math.min(100, t.moral + GLOIRE.moral);
    endurcir(t, 1, GLOIRE.force, 'Une sortie victorieuse', tour);
    return ` On est allé à leur rencontre : +${GLOIRE.renom} de renom.`;
  }
  return '';
}
