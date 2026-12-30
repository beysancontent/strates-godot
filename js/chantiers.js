// chantiers.js — Les grands chantiers : poser la première pierre tôt, puis bâtir au fil des saisons. Aucun affichage : simulable seul.
//
// Une grande œuvre coûte beaucoup : l'attendre était long. On peut donc l'ouvrir avec une part de son prix (d'un tiers à un
// cinquième), puis elle prend à la fin de chaque saison ce qu'il lui faut sur le bois et la pierre que l'on a gardés.
// Elle ne va jamais plus vite que si l'on avait tout payé d'un coup : elle commence seulement plus tôt.
//
// C'est un ordre du dirigeant, facultatif : sans lui, tout se passe exactement comme avant. Actions (dans village.js) :
//   { k: 'k', type, c } : poser la première pierre ;
//   { k: 'k', i, v } : sur le chantier n° i, v = 0 arrêter, 1 reprendre, 2 renvoyer les amis, 3 les appeler, 4 abandonner.
// Un tel chantier porte `du` : ce qu'il attend encore (`bois`, `pierre`), son prix entier (`de`), et ses réglages.
import { BATIMENTS, coutBatiment, raisonBatir, ouvrirBatiment, moyenEchange } from './village.js';

export const GRANDES_OEUVRES = ['pont', 'maison', 'hameau', 'canal', 'rempart', 'sanctuaire', 'colosse', 'arbre', 'geant', 'cairn', 'porte', 'mat'];
export const EQUIPE = { bois: 3, pierre: 3, vivres: 8 }; // ce qu'une équipe amie coupe et taille chez nous, et ce qu'elle mange, par saison
export const CONFIANCE_CHANTIER = 40;
export const EQUIPES_MAX = 3;
const MATIERES = ['bois', 'pierre'];

const parts = (type) => BATIMENTS[type].duree + 1;
/** Ce qu'il faut pour commencer. Les vivres du voyage, eux, se paient tout de suite. */
export function premierePart(monde, type) {
  const prix = coutBatiment(monde, type);
  return { ...prix, ...Object.fromEntries(MATIERES.map((x) => [x, prix[x] - Math.floor((prix[x] * (parts(type) - 1)) / parts(type))])) };
}
export const grandChantier = (t) => t.village?.batiments.find((b) => b.du) ?? null;
/** Pourquoi on ne peut pas poser la première pierre, ou null. Sans `c`, on ne regarde pas l'endroit. */
export function raisonPremiere(monde, t, type, c, s = 0) {
  if (!GRANDES_OEUVRES.includes(type)) return 'On bâtit cela d’un coup.';
  if (grandChantier(t)) return 'Un seul grand chantier à la fois.';
  return raisonBatir(monde, t, type, c, premierePart(monde, type), s);
}
/** Les tribus prêtes à venir travailler avec nous, les plus confiantes d'abord. */
export const amisDuChantier = (monde, t) => monde.tribus
  .filter((o) => o !== t && !o.disparue && o.village && t.contacts[o.id]?.rencontree != null && (o.relations[t.id] ?? 0) >= CONFIANCE_CHANTIER && moyenEchange(monde, t, o))
  .sort((a, b) => b.relations[t.id] - a.relations[t.id] || a.id - b.id).slice(0, EQUIPES_MAX);

/**
 * Ce qui se passera sur ce chantier à la fin de la saison, si rien ne change d'ici là. Ne modifie rien.
 * → { amis: [{ o, bois, pierre }], bois, pierre (pris chez nous), manque: { bois, pierre }, repas, avance }
 */
export function apport(monde, t, b) {
  const { du } = b;
  // L'étape qui vient : ce qui pourra rester dû une fois qu'elle est faite.
  const reste = Object.fromEntries(MATIERES.map((x) => [x, Math.max(0, du[x] - Math.floor((du.de[x] * (b.reste - 1)) / parts(b.type)))]));
  const r = { amis: [], bois: 0, pierre: 0, manque: reste, repas: 0, avance: false };
  if (du.arret) return r;
  let vivres = t.vivres;
  for (const o of du.amis ? amisDuChantier(monde, t) : []) {
    const don = Object.fromEntries(MATIERES.map((x) => [x, Math.min(EQUIPE[x], reste[x])]));
    if (!don.bois && !don.pierre) break; // tout est déjà là : ils restent chez eux
    if (vivres < EQUIPE.vivres) break;
    for (const x of MATIERES) reste[x] -= don[x];
    vivres -= EQUIPE.vivres;
    r.repas += EQUIPE.vivres;
    r.amis.push({ o, ...don });
  }
  for (const x of MATIERES) {
    r[x] = Math.min(reste[x], Math.max(0, Math.floor(t.village[x])));
    reste[x] -= r[x];
  }
  r.avance = MATIERES.every((x) => reste[x] === 0);
  return r;
}

const NOMS = { pont: 'Le pont', hameau: 'Le hameau', maison: 'La Grande Maison', canal: 'Le grand canal', rempart: 'Le rempart', sanctuaire: 'Le sanctuaire', colosse: 'Le colosse', arbre: 'L’arbre de la paix', geant: 'Le cercle géant', cairn: 'Le grand cairn', porte: 'La porte des gardiens', mat: 'Le mât des victoires' };
export const direManque = (m) => MATIERES.filter((x) => m[x] > 0).map((x) => `${m[x]} de ${x}`).join(' et ');
export const nomOeuvre = (b) => NOMS[b.type];
const direTribus = (l) => l.map((o) => o.nom.replace(/^Tribu/, 'la tribu')).join(', ').replace(/, ([^,]*)$/, ' et $1');
/** La fin de la saison sur un grand chantier. Rend vrai si l'œuvre a monté d'une étape. */
export function avancerChantier(monde, t, b, gains, evts) {
  const { du } = b;
  if (du.arret) return false;
  const r = apport(monde, t, b);
  for (const { o, ...don } of r.amis) {
    for (const x of MATIERES) {
      du[x] -= don[x];
      if (don[x]) gains.push({ c: b.c, n: don[x], a: x });
    }
    o.relations[t.id] = Math.min(100, (o.relations[t.id] ?? 0) + 1);
  }
  t.vivres -= r.repas;
  for (const x of MATIERES) { t.village[x] -= r[x]; du[x] -= r[x]; }
  if (r.amis.length && !du.venus) {
    du.venus = 1;
    evts.push({ titre: 'Des amis au chantier', texte: `${direTribus(r.amis.map((x) => x.o)).replace(/^l/, 'L')} ${r.amis.length > 1 ? 'viennent' : 'vient'} travailler avec nous.` });
  }
  if (!r.avance) {
    if (!du.attend) evts.push({ titre: 'Le chantier attend', texte: `Il lui manque ${direManque(r.manque)}.` });
    du.attend = 1;
    return false;
  }
  du.attend = 0;
  if (b.reste > 1) evts.push({ titre: `${NOMS[b.type]} monte`, texte: b.reste > 2 ? `Encore ${b.reste - 1} étapes.` : 'Encore une étape.' });
  return true;
}

export function appliquerChantier(monde, t, a) {
  if (a.type) {
    if (raisonPremiere(monde, t, a.type, a.c, a.s)) return false;
    const de = coutBatiment(monde, a.type);
    const part = premierePart(monde, a.type);
    const du = { de: { bois: de.bois, pierre: de.pierre }, bois: de.bois - part.bois, pierre: de.pierre - part.pierre, arret: 0, amis: 0, venus: 0, attend: 0 };
    ouvrirBatiment(monde, t, a.type, a.c, part, a.s).du = du;
    return true;
  }
  const b = t.village.batiments[a.i];
  if (!b?.du) return false;
  if (a.v === 0 || a.v === 1) {
    if (b.du.arret === 1 - a.v) return false;
    b.du.arret = 1 - a.v;
  } else if (a.v === 2 || a.v === 3) {
    if (b.du.amis === a.v - 2) return false;
    b.du.amis = a.v - 2;
  } else if (a.v === 4) {
    if (b.tour === monde.survie.tour) return false; // le jour même, on annule
    const gain = gainAbandon(b);
    for (const x of MATIERES) t.village[x] += gain[x];
    // Sa place dans la liste reste prise : les numéros des autres ne changent pas.
    b.laisse = { tour: monde.survie.tour, type: b.type, c: b.c, reste: b.reste, gain, du: b.du };
    delete b.du;
    b.type = 'parti';
    b.c = -1;
    b.reste = 0;
  } else return false;
  return true;
}
/** En partant, on reprend la moitié de ce qui a été apporté. */
export const gainAbandon = (b) => Object.fromEntries(MATIERES.map((x) => [x, Math.floor((b.du.de[x] - b.du[x]) / 2)]));
export function annulerChantier(monde, t, a) {
  const v = t.village;
  if (a.type) {
    const i = v.batiments.findLastIndex((b) => b.du && b.type === a.type && b.c === a.c && b.tour === monde.survie.tour);
    if (i < 0) return;
    v.batiments.splice(i, 1);
    const part = premierePart(monde, a.type);
    for (const x of MATIERES) v[x] += part[x];
    if (part.vivres) t.vivres += part.vivres;
    return;
  }
  const b = v.batiments[a.i];
  if (a.v === 4) {
    if (b?.laisse?.tour !== monde.survie.tour) return;
    const { type, c, reste, gain, du } = b.laisse;
    for (const x of MATIERES) v[x] -= gain[x];
    delete b.laisse;
    Object.assign(b, { type, c, reste, du });
  } else if (b?.du) {
    if (a.v < 2) b.du.arret = a.v;
    else b.du.amis = 3 - a.v;
  }
}
