// gens.js — Les gens de la tribu : des prénoms pour les anciens, les chefs de clan et les meneurs de bande,
// et ce qu'ils disent quand on les regarde sur la carte.
// Les prénoms viennent de leur propre tirage : ils ne changent rien à la simulation.

import { creerAleatoire } from './bruit.js';
import { PRENOMS, REPLIQUES } from './noms.js';
import { BANDES } from './survie.js';

/** Donne des prénoms aux gens de chaque tribu qui n'en a pas encore. */
export function nommerGens(monde) {
  const rng = creerAleatoire(`strates:${monde.graine}:gens:${monde.tribus.length}`);
  const pris = new Set(monde.tribus.flatMap((t) => (t.gens ? [...t.gens.anciens, ...t.gens.bandes, ...t.gens.chefs].map((p) => p.nom) : [])));
  const tirer = (genre = null) => {
    for (let essai = 0; essai < 500; essai++) {
      const p = PRENOMS[Math.floor(rng() * PRENOMS.length)];
      if ((genre && p.genre !== genre) || pris.has(p.nom)) continue;
      pris.add(p.nom);
      return p;
    }
    return PRENOMS[Math.floor(rng() * PRENOMS.length)];
  };
  for (const t of monde.tribus) {
    if (t.gens) continue;
    t.gens = {
      anciens: [tirer('f'), tirer('m')],
      bandes: Array.from({ length: BANDES }, () => tirer()),
      chefs: (t.clans ?? []).map(() => tirer()),
    };
  }
}

const accord = (p, f, m) => (p.genre === 'f' ? f : m);
const ROLE_ACTIVITE = { chasse: 'chasseur', cueillette: 'cueilleur', peche: 'pecheur' };
const METIER = {
  rite: ['l’une des nôtres', 'l’un des nôtres'], bois: ['la bûcheronne', 'le bûcheron'], pierre: ['la tailleuse de pierre', 'le tailleur de pierre'], chasse: ['la chasseuse', 'le chasseur'], cueillette: ['la cueilleuse', 'le cueilleur'], peche: ['la pêcheuse', 'le pêcheur'], garde: ['la gardienne', 'le gardien'],
};
export const roleActivite = (a) => ROLE_ACTIVITE[a] ?? 'chasseur';

/** Le meneur d'une bande : « Kardo, le chasseur ». */
export function meneurBande(t, i, a) {
  const p = t.gens?.bandes?.[i] ?? { nom: 'Quelqu’un', genre: 'm' };
  return { nom: p.nom, titre: `${p.nom}, ${accord(p, ...METIER[a])}` };
}

/** Ce que dit une bande : la phrase dépend de ce qu'elle trouve, et change à chaque saison. */
export function repliqueBande(a, riche, i, tour) {
  const liste = REPLIQUES[a]?.[riche ? 'riche' : 'maigre'] ?? [];
  return liste.length ? liste[(i * 7 + tour * 3) % liste.length] : '';
}
export function repliqueCamp(i, tour) {
  const l = REPLIQUES.camp;
  return l[(i * 5 + tour) % l.length];
}

/**
 * Qui pose la question du conseil, et sous quels traits il apparaît au camp.
 * Les anciens parlent des rites ; les chasseurs de l'animal de la tribu et du fumoir ; un chef de clan de son clan.
 */
export function porteurQuestion(t, q, tour = 0) {
  if (!q || !t.gens) return null;
  const ancien = t.gens.anciens[tour % 2];
  const premiere = (a) => Math.max(0, (t.prevu?.conseil?.bandes ?? []).findIndex((b) => b.a === a));
  switch (q.type) {
    case 'clan':
    case 'contestation': {
      const p = t.gens.chefs[q.clan] ?? ancien;
      const k = t.clans[q.clan];
      const role = { chasse: 'chasseur', peche: 'pecheur', cueillette: 'cueilleur' }[k?.penchant] ?? 'ancien';
      return { nom: p.nom, titre: `${p.nom}, ${accord(p, 'cheffe', 'chef')} du clan ${k?.nom ?? ''}`.trim(), role };
    }
    case 'totem':
    case 'fumoir': {
      const i = premiere('chasse');
      const p = t.gens.bandes[i];
      return { nom: p.nom, titre: `${p.nom}, qui mène les chasseurs`, role: 'chasseur' };
    }
    case 'eclaireurs': {
      const p = t.gens.bandes[BANDES - 1];
      return { nom: p.nom, titre: `${p.nom}, ${accord(p, 'l’une', 'l’un')} des jeunes`, role: 'eclaireur' };
    }
    case 'emissaires':
    case 'rencontre': {
      const p = t.gens.bandes[BANDES - 2];
      return { nom: p.nom, titre: `${p.nom}, ${accord(p, 'l’une', 'l’un')} des jeunes`, role: 'eclaireur' };
    }
    case 'chasse':
    case 'vengeance': {
      const p = t.gens.bandes[premiere('chasse')];
      return { nom: p.nom, titre: `${p.nom}, qui mène les chasseurs`, role: 'chasseur' };
    }
    case 'scission': {
      const p = t.gens.chefs[q.clan] ?? ancien;
      const k = t.clans[q.clan];
      return { nom: p.nom, titre: `${p.nom}, ${accord(p, 'cheffe', 'chef')} du clan ${k?.nom ?? ''}`.trim(), role: 'eclaireur' };
    }
    case 'aide': {
      const p = t.gens.bandes[premiere('cueillette')];
      return { nom: p.nom, titre: `${p.nom}, qui garde les réserves`, role: 'cueilleur' };
    }
    case 'loi':
      return { nom: ancien.nom, titre: `${ancien.nom}, au nom du conseil des clans`, role: 'ancien' };
    default:
      return { nom: ancien.nom, titre: `${ancien.nom}, ${accord(ancien, 'l’ancienne', 'l’ancien')}`, role: 'ancien' };
  }
}
