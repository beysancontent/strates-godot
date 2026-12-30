// confiance.js — Ce que chaque tribu pense des autres, et pourquoi. La guerre ne vient que de là. Sans affichage.
//
// 1. Chaque tribu garde sa confiance envers chaque autre : `relations`, de −100 à 100. À chaque saison, ce que l'on fait la change :
//    commerce, pactes et présents la font monter ; lieux disputés, faim que l'on ignore, réserves que l'on étale, ennemis communs
//    et longs silences la font baisser. `tendances` en donne la liste, avec des mots : rien n'est caché au joueur.
// 2. Sous MEFIANCE, une tribu envoie des guetteurs, puis une bande (voir conflits.js). Au-dessus, jamais.
// 3. Chaque tribu a un caractère, tiré de la graine du monde : paisible, prudente ou fière. C'est vers lui que glisse sa confiance
//    quand on ne se parle plus.
//
// Le hasard des attaques, lui, est chez les brigands (brigands.js).
// État : `parles` et `recus` par tribu ({ id : dernière saison où l'on s'est parlé, où l'on a reçu un présent }), et `mefie` dans un contact (on l'a dit au joueur).

import { frontiere, LONGUE, seTouchent } from './territoire.js';
import { avecBrigands, CEDER, alliees, allies, CAUSES, differend, menacesSur, ouvrir, PORTEE_RAID } from './conflits.js';
import { creerAleatoire } from './bruit.js';
import { ARBRE, debout } from './buts.js';
import { SAISONS } from './monde.js';
import { GESTES } from './village.js';

/** À cette confiance ou plus bas, une tribu envoie ses guetteurs, puis une bande ; dès qu'elle remonte au-dessus, elle y renonce. */
export const MEFIANCE = -15;
const SILENCE = 4;                   // saisons sans se parler avant que le caractère reprenne le dessus
const MEMOIRE = 8;                   // saisons pendant lesquelles un présent fait oublier la jalousie
const GRAND_PAYS = 2;                // âge à partir duquel nos terres inquiètent celles d'à côté
const PORTEE = 60;                   // km : au-delà, on s'ignore
const FROIDEUR = -40;                // la jalousie et le voisinage n'usent pas la confiance au-delà : il faut de vrais torts
const RIVAUX = 14;                   // km : deux camps qui se touchent (voir relations.js)
const RANCUNE = -30;                 // en dessous, on en veut aussi à ses alliées
export const CARACTERES = {
  paisible: { nom: 'paisible', fond: 12, perd: -1, dit: 'Elle fait confiance volontiers.' },
  prudente: { nom: 'prudente', fond: 0, perd: -1, dit: 'Elle attend de voir.' },
  fiere: { nom: 'fière', fond: -28, perd: -3, dit: 'Sans nouvelles de nous, elle se méfie.' },
};

const borne = (x, a, b) => (x < a ? a : x > b ? b : x);
const minuscule = (s) => s.charAt(0).toLowerCase() + s.slice(1);
const conf = (t, o) => t.relations?.[o.id] ?? 0;
const lier = (t, o, d) => { t.relations[o.id] = borne(Math.round(conf(t, o) + d), -100, 100); };
const rencontree = (t, o) => t.contacts?.[o.id]?.rencontree != null;
const ecart = (a, b) => Math.hypot(a.position.x - b.position.x, a.position.y - b.position.y);

/** Le caractère d'une tribu : toujours le même dans un même monde. Trois voisines qui se suivent en ont trois différents. */
export function caractere(monde, t) {
  const rng = creerAleatoire(`strates:${monde.graine}:caracteres`);
  const l = Object.keys(CARACTERES);
  for (let i = l.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [l[i], l[j]] = [l[j], l[i]]; }
  return CARACTERES[l[monde.tribus.indexOf(t) % l.length]];
}
/** Se sont-elles parlé, ou échangé quelque chose, depuis peu ? L'ordre de cette saison compte. */
export function enLien(monde, t, o) {
  const tour = monde.survie.tour;
  const vers = (x, y) => {
    const k = monde.tribus.indexOf(y);
    return x.village?.echanges?.some((e) => e.o === k && e.tour === tour) || x.village?.gestes?.some((g) => g.o === k && g.tour === tour) || x.village?.caravanes?.some((c) => c.o === k && c.voyages);
  };
  return allies(t, o) || tour - (t.parles?.[o.id] ?? -99) <= SILENCE || vers(t, o) || vers(o, t);
}
/**
 * Ce qui change la confiance de `t` envers `o` à la fin de cette saison : [{ cle, n, texte, deja }], le plus grave d'abord.
 * Les textes parlent de `o` à la première personne (« nous »). `deja` : compté par une autre règle, donné ici pour le dire.
 */
export function tendances(monde, t, o) {
  const l = [];
  const plus = (cle, n, texte, deja = false) => { if (n) l.push({ cle, n, texte, deja }); };
  const c = conf(t, o);
  const d = differend(monde, t, o);
  const tour = monde.survie.tour;
  const k = monde.tribus.indexOf(t);
  const lien = enLien(monde, t, o);
  const colere = d?.colere[t.id] ?? 0;
  if (colere >= 20) { const C = CAUSES[d.cause] ?? CAUSES.tort; plus(d.cause ?? 'tort', -Math.round(colere / 14), d.de === t.id ? C.eux : C.nous); }
  const donne = o.village.echanges?.some((e) => e.o === k && e.tour === tour && e.donne?.vivres);
  if (t.vivres < t.population * 0.2 && o.vivres >= Math.max(40, o.population * 0.5) && !donne) plus('faim', -6, CAUSES.faim.nous);
  const K = caractere(monde, t);
  const avance = o.village.age - t.village.age;
  if (avance > 0 && c < 40 && c > FROIDEUR && (!lien || K.fond < 0) && tour - (t.recus?.[o.id] ?? -99) > MEMOIRE) plus('jalousie', -1 - Math.min(2, avance), CAUSES.jalousie.nous);
  const rancune = alliees(monde, o).find((x) => x !== t && conf(t, x) <= RANCUNE);
  if (t.village?.tribut?.a === o.id && c > FROIDEUR) plus('tribut', -2, 'ils nous paient un tribut');
  if (rancune) plus('ennemie', -2, `nous sommes alliés à la ${minuscule(rancune.nom)}, qu’ils n’aiment pas`);
  if (o.village.age >= GRAND_PAYS && c > FROIDEUR && !allies(t, o) && seTouchent(monde, t, o)) plus('terres', frontiere(monde, t, o) >= LONGUE ? -2 : -1, CAUSES.terres.nous);
  if (ecart(t, o) <= RIVAUX && (t.contacts?.[o.id]?.parente ?? 0) < 1) plus('proches', -2, 'nos deux camps se touchent', true);
  if (!lien && c > K.fond) plus('silence', K.perd, K.fond < 0 ? 'ils sont fiers, et n’ont pas de nouvelles de nous' : 'ils n’ont plus de nouvelles de nous');
  else if (c < Math.min(0, K.fond) || (lien && c < 0)) plus('temps', 1, lien ? 'on se parle de nouveau' : 'le temps passe');
  if (allies(t, o)) plus('pacte', 1, 'notre pacte tient', true);
  if (debout(o, 'arbre') && c < 100) plus('arbre', ARBRE.confiance, 'notre arbre de la paix', true);
  const commerce = (x, y) => { const i = monde.tribus.indexOf(y); return x.village?.caravanes?.some((z) => z.o === i && z.voyages) || x.village?.echanges?.some((e) => e.o === i && e.tour === tour && Object.keys(e.recoit).length); };
  if (commerce(o, t)) plus('commerce', Math.max(1, Math.round(5 - c / 20)), 'nous échangeons avec eux', true);
  else if (commerce(t, o)) plus('commerce', 3, 'leurs marchands viennent chez nous', true);
  if (o.village.echanges?.some((e) => e.o === k && e.tour === tour && !Object.keys(e.recoit).length)) plus('present', 14, 'notre présent', true);
  if (o.village.cedes?.some((z) => z.o === t.id && z.tour === tour && z.repris == null)) plus('cede', CEDER, 'le lieu que nous leur laissons', true);
  const geste = o.village.gestes?.find((g) => g.o === k && g.tour === tour);
  if (geste) plus('geste', GESTES[geste.n].eux, ['nos cartes partagées', 'notre repas partagé', 'leur éclaireur renvoyé'][geste.n], true);
  return l.sort((x, y) => x.n - y.n);
}
/** La confiance de `t` envers `o` à la fin de cette saison, si rien d'autre n'arrive. */
export const prevue = (monde, t, o) => borne(conf(t, o) + (t.village && o.village ? tendances(monde, t, o).reduce((s, x) => s + x.n, 0) : 0), -100, 100);
/** Pourquoi `t` en veut à `o` : ce qui l'irrite ces temps-ci, puis ce qu'elle n'a pas oublié. Des phrases courtes. */
export function griefs(monde, t, o) {
  const l = tendances(monde, t, o).filter((x) => x.n < 0 && x.cle !== 'proches').map((x) => x.texte);
  const tort = (t.souvenirs ?? []).filter((s) => s.autre === o.id && s.valeur <= -8).at(-1);
  if (tort) l.push(`ils n’ont pas oublié : « ${tort.texte.replace(/\.$/, '')} »`);
  return l.length ? l : [CAUSES.tort.nous];
}
/** La cause la plus lourde, telle que la nomme CAUSES. */
export const griefPrincipal = (monde, t, o) => { const x = tendances(monde, t, o).find((y) => y.n < 0); return x && CAUSES[x.cle] ? x.cle : 'tort'; };

/** On s'est parlé cette saison, ou l'on a échangé : le silence est rompu. */
export function noterLien(monde, t, o, present = false, tour = monde.survie.tour - 1) {
  if (!avecBrigands(monde)) return;
  (t.parles ??= {})[o.id] = tour;
  (o.parles ??= {})[t.id] = tour;
  if (present) (o.recus ??= {})[t.id] = tour;
}

/** À la fin d'une saison, avant les conflits : la confiance bouge, et l'on prévient le joueur quand une voisine se met à se méfier. */
export function apresConfiance(monde, bilans) {
  if (!avecBrigands(monde) || !monde.differends) return;
  const tour = monde.survie.tour - 1;
  const villages = monde.tribus.filter((t) => !t.disparue && t.village);
  const joueur = villages.find((t) => t.joueur) ?? null;
  const dire = (titre, texte, plus) => {
    bilans.find((b) => b.tribu === joueur)?.village?.evts.push({ genre: 'autres', titre, texte, ...plus });
    joueur.journal?.push({ tour, quand: `${SAISONS[tour % 4]}, an ${Math.floor(tour / 4) + 1}`, texte: `${titre} : ${texte}`, type: plus.danger ? 'perte' : 'autres' });
  };
  const faits = [];
  for (const t of villages) {
    for (const o of villages) {
      if (t === o || !rencontree(t, o) || ecart(t, o) > PORTEE) continue;
      faits.push({ t, o, l: tendances(monde, t, o) });
    }
  }
  // Tout se calcule d'abord, puis tout s'applique : l'ordre des tribus n'y change rien.
  for (const { t, o, l } of faits) lier(t, o, l.reduce((s, x) => s + (x.deja ? 0 : x.n), 0));
  for (const { t, o, l } of faits) {
    if (conf(t, o) <= MEFIANCE) ouvrir(monde, t, o); // de quoi les réconcilier, et de quoi se souvenir de leurs combats
    if (o !== joueur || ecart(t, o) > PORTEE_RAID) continue;
    const k = t.contacts[o.id];
    const c = t.position.y * monde.N + t.position.x;
    if (conf(t, o) <= MEFIANCE && k.mefie == null) {
      k.mefie = tour;
      const pire = l.find((x) => x.n < 0)?.texte;
      if (!menacesSur(monde, joueur).some((m) => m.de === t)) dire('Une voisine se méfie', `La ${minuscule(t.nom)} ne nous fait plus confiance${pire ? ` : ${pire}` : ''}. Un présent ou un échange la calmerait.`, { danger: true, c, genre: 'mefiance' });
    } else if (conf(t, o) >= 0 && k.mefie != null) {
      delete k.mefie;
      dire('La confiance revient', `La ${minuscule(t.nom)} ne nous veut plus de mal.`, { c, genre: 'mefiance' });
    }
  }
}
