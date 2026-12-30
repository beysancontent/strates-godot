// almanach.js — Ce qu'il faut savoir de la saison : son temps, les signes de la suivante, le bois du feu, les champs, et l'année entière.
// Sans affichage ni règle nouvelle : les deux versions du jeu montrent la même chose.

import { SAISONS, temperatureSaison } from './monde.js';
import { anneeDesChamps, avecSaisons, boisDuFoyer, semeTard } from './saisons.js';
import { AGE_VILLE, avecVille, boisDuFeu } from './ville.js';
import { effetsVillage } from './village.js';

const QUAND = ['Au printemps', 'Cet été', 'Cet automne', 'Cet hiver'];
const ETATS = ['Semis', 'Tiges vertes', 'Épis mûrs', 'Terre au repos'];
/** Le bois que l'on brûlera cette saison-là, au village comme en ville. */
export const boisDeLaSaison = (monde, t, saison) => (avecVille(monde) && t.village.age >= AGE_VILLE ? boisDuFeu(monde, t, saison) : boisDuFoyer(monde, t, saison));
/** Le prochain feu qui compte : cette saison, ou l'hiver que l'on prépare dès l'automne. → { faut, a, quand } ou null. */
export function feuAVenir(monde, t) {
  const s = monde.survie.tour % 4;
  const ici = boisDeLaSaison(monde, t, s);
  const quand = s === 2 ? 3 : s;
  const faut = s === 2 ? ici + boisDeLaSaison(monde, t, 3) : ici;
  return faut ? { faut, a: Math.floor(t.village.bois), quand: quand === s ? 'cette saison' : 'avant la fin de l’hiver' } : null;
}
/** Le signe de la saison qui vient, ou null si rien ne se devine. */
export function signeDuTemps(monde) {
  const e = avecSaisons(monde) ? monde.survie.suivant?.climat.evenement : null;
  if (!e) return null;
  const s = (monde.survie.tour + 1) % 4;
  const chaud = e.signeChaud && !monde.tribus.some((t) => t.joueur && temperatureSaison(monde, t.position.y * monde.N + t.position.x, 3) < 1);
  return { saison: s, titre: e.titre, texte: chaud ? e.signeChaud : e.signe };
}
/** Comment vont les champs, et ce que l'année leur a fait. */
export function etatDesChamps(monde, t) {
  const champs = t.village.batiments.filter((b) => b.type === 'champ' && b.reste === 0);
  if (!champs.length) return null;
  const s = monde.survie.tour % 4;
  const tard = champs.filter((b) => semeTard(monde, b)).length;
  if (monde.region?.tropical) return { etat: 'En culture', annee: anneeDesChamps(monde, s), tard: 0 };
  return { etat: ETATS[s], annee: s === 3 ? 1 : anneeDesChamps(monde, 2) / (s === 2 ? monde.survie.climat.facteur : 1), tard };
}
export const direAnnee = (x) => (x > 1.12 ? 'La moisson s’annonce belle' : x > 0.92 ? 'Une année ordinaire' : x > 0.7 ? 'La moisson sera maigre' : 'La moisson sera mauvaise');

/** Tout ce que montre la feuille de la saison. */
export function almanach(monde, t) {
  const tour = monde.survie.tour;
  const s = tour % 4;
  const c = t.position.y * monde.N + t.position.x;
  const e = monde.survie.climat.evenement;
  const signe = signeDuTemps(monde);
  return {
    saison: s, nom: SAISONS[s], an: Math.floor(tour / 4) + 1, degres: Math.round(temperatureSaison(monde, c, s)),
    temps: e ? { titre: e.titre ?? 'Le temps qu’il fait', texte: e.texte } : null,
    signe: signe && { ...signe, quand: QUAND[signe.saison] },
    feu: t.village ? feuAVenir(monde, t) : null,
    champs: t.village ? etatDesChamps(monde, t) : null,
    annee: [0, 1, 2, 3].map((k) => (s + k) % 4).map((q) => ({
      saison: q, nom: SAISONS[q], degres: Math.round(temperatureSaison(monde, c, q)),
      vivres: t.village ? Math.round(effetsVillage(monde, t, q).apport) : 0, bois: t.village ? boisDeLaSaison(monde, t, q) : 0,
    })),
  };
}
