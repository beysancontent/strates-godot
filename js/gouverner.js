// gouverner.js — À partir du village, les bandes se forment d'elles-mêmes, d'après ce que le dirigeant fait passer en premier.
// Sans affichage : l'interface et les parties simulées s'en servent toutes les deux. Rien ici ne change la partie :
// les bandes choisies entrent dans l'ordre de la saison comme si on les avait posées une à une.

import { BANDES, besoinTribu, normaliser, placerBandes, recolteBandes, repartitionConseillee, reserveZone } from './survie.js';
import { MAX_CHANTIER, effetsVillage, meilleurChantier } from './village.js';
import { grandChantier } from './chantiers.js';
import { feuAVenir } from './almanach.js';
import { bandesVoulues, prioriteDe } from './emplois.js';

/**
 * Les dix bandes de la saison. `postes` : celles qui ont déjà leur place (gardes face à un danger, rites), que l'on garde.
 * On envoie au bois et à la pierre ce que veut la priorité, moins ce qu'il faut pour ne pas avoir faim.
 */
export function bandesLibres(monde, t, c0, saison, { postes = [], garde = c0, danger = false } = {}) {
  const S = monde.survie;
  const voulu = bandesVoulues(t, { danger });
  const gardes = Array.from({ length: Math.max(0, voulu.garde - postes.filter((b) => b.a === 'garde').length) }, () => ({ a: 'garde', c: garde }));
  // Un grand chantier attend ses pierres et ses poutres : on va chercher ce qui lui manque.
  // Les greniers sont pleins : personne ne chasse pour rien, ces bras vont au bois et à la pierre.
  const besoin = besoinTribu(monde, t, c0, saison);
  const aise = t.village.presse ? 0 : Math.max(0, Math.min(3, Math.floor(t.vivres / besoin) - 1));
  for (let k = 0; k < aise && voulu.bois + voulu.pierre < MAX_CHANTIER; k++) if (t.village.bois / 2 + 5 * voulu.bois <= t.village.pierre + 5 * voulu.pierre) voulu.bois += 1; else voulu.pierre += 1;
  const du = grandChantier(t)?.du;
  if (du && !t.village.presse) {
    const n = Math.max(3, voulu.bois + voulu.pierre);
    let bois = (du.bois ?? 0) - t.village.bois;
    let pierre = (du.pierre ?? 0) - t.village.pierre;
    voulu.bois = 0;
    voulu.pierre = 0;
    for (let k = 0; k < n; k++) if (bois / 6 >= pierre / 4) { voulu.bois += 1; bois -= 6; } else { voulu.pierre += 1; pierre -= 4; }
  }
  // Avant le froid, et tant qu'il dure, on rentre du bois pour les foyers.
  const feu = t.village.presse ? null : feuAVenir(monde, t);
  if (feu) for (let k = 0; k < 2 && t.village.bois + 4 * voulu.bois < feu.faut; k++) voulu.bois += 1;
  const apport = effetsVillage(monde, t, saison).apport;
  const garder = besoin * (saison === 2 ? 0.8 : prioriteDe(t).id === 'batir' || du ? 0.15 : 0.35); // à l'automne, on pense à l'hiver
  const rep = normaliser(repartitionConseillee(reserveZone(monde, S, c0, saison)), t.mods?.minimum);
  for (;;) {
    const chantier = [];
    for (const a of ['bois', 'pierre']) for (let k = 0; k < voulu[a]; k++) chantier.push({ a, c: meilleurChantier(monde, t, a, c0, chantier.map((x) => x.c)) });
    const autres = [...chantier, ...postes, ...gardes];
    const bandes = [...placerBandes(monde, S, t, c0, saison, rep, 0, Math.max(1, BANDES - autres.length)), ...autres].slice(0, BANDES);
    const n = voulu.bois + voulu.pierre;
    if (n === 0 || (n === 1 && t.village.bois < 10 && t.vivres > 0)) return bandes;
    if (t.vivres + apport + recolteBandes(monde, S, t, c0, saison, bandes).total - besoin > garder) return bandes;
    if (voulu.pierre > voulu.bois) voulu.pierre -= 1; else voulu.bois -= 1;
  }
}
