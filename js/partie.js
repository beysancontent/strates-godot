// partie.js — La boucle d'une saison, la même pour le jeu et pour les simulations.
// Ordre : réponses au conseil → survie (marche, récolte, repas) → culture (coutumes, clans) → voisins → village → diplomatie → confiance → catastrophes → brigands, puis leur repaire → conflits → unions et tributs → dangers → guerriers → buts → inventions → saison suivante.

import { demarrerSurvie, resoudreSaison, preparerSaison } from './survie.js';
import { demarrerCulture, preparerCulture, avantSaison, apresSaison } from './culture.js';
import { avecVillage, demarrerVillage, avecVoisins, avantVillage, apresVillage, filtrerQuestions, ouvrirSaison, nommerPays } from './village.js';
import { apresConflits } from './conflits.js';
import { apresUnion } from './union.js';
import { apresConfiance } from './confiance.js';
import { apresCatastrophes } from './catastrophes.js';
import { apresBrigands } from './brigands.js';
import { apresRepaire } from './repaire.js';
import { apresDangers } from './dangers.js';
import { apresGuerre } from './guerriers.js';
import { apresButs } from './buts.js';
import { apresInventions } from './inventions.js';
import { apresTerritoire } from './territoire.js';
import { apresDiplomatie } from './diplomatie.js';
import { deciderVoisines } from './voisins.js';
import { noterSaison } from './histoire.js';
import { demarrerRelations, preparerRelations, avantRelations, apresRelations } from './relations.js';

/** Met en route la survie et la culture d'un monde fraîchement généré. */
export function demarrerPartie(monde) {
  nommerPays(monde);
  demarrerSurvie(monde);
  demarrerCulture(monde);
  demarrerRelations(monde);
  preparerCulture(monde, 0);
  preparerRelations(monde, 0);
  demarrerVillage(monde);
  if (avecVillage(monde)) filtrerQuestions(monde);
  noterSaison(monde);
  return monde;
}

/**
 * Joue une saison pour toutes les tribus.
 * `ordres` : id de tribu → { destination, repartition, reponse } ; les tribus sans ordre suivent leurs anciens.
 */
export function jouerSaison(monde, ordres = {}) {
  const s = monde.survie.tour % 4;
  const reponses = {};
  for (const [id, o] of Object.entries(ordres)) if (o?.reponse != null) reponses[id] = o.reponse;
  avantSaison(monde, s, reponses, ordres);
  avantRelations(monde);
  const village = avecVillage(monde);
  if (village) avantVillage(monde, s, ordres);
  // Les voisines décident après le joueur : à égalité, la place est à lui.
  const tous = avecVoisins(monde) ? { ...deciderVoisines(monde, s), ...ordres } : ordres;
  const bilans = resoudreSaison(monde, monde.survie, s, tous);
  apresSaison(monde, s, bilans);
  apresRelations(monde, s, bilans);
  if (village) apresVillage(monde, s, bilans);
  apresDiplomatie(monde, bilans);
  apresConfiance(monde, bilans);
  apresCatastrophes(monde, bilans);
  apresBrigands(monde, bilans);
  apresRepaire(monde, bilans);
  apresConflits(monde, s, bilans);
  apresUnion(monde, bilans);
  apresDangers(monde, bilans);
  apresGuerre(monde, bilans);
  apresButs(monde, bilans);
  apresInventions(monde, bilans);
  ouvrirSaison(monde);
  apresTerritoire(monde, bilans);
  preparerSaison(monde, monde.survie, (s + 1) % 4);
  preparerCulture(monde, (s + 1) % 4);
  preparerRelations(monde, (s + 1) % 4);
  if (avecVillage(monde)) filtrerQuestions(monde);
  noterSaison(monde);
  return bilans;
}
