// tableau.js — Ce que montre le panneau « Tribu » : nos forces, nos voisines, et ce qui attend un ordre.
// Rien ici ne change la partie : comme registre.js, on lit, on trie, et l'on compte.

import { alliees, allies, avecConflits, menacesSur, PORTEE_RAID } from './conflits.js';
import { MEFIANCE, tendances } from './confiance.js';
import { CORPS, avecGuerre, corpsDe, gensCorps, maxGroupes, nbBlesses } from './guerriers.js';
import { avecVoisins, logement, seRepose } from './village.js';
import { apport, grandChantier } from './chantiers.js';
import { etatDe } from './registre.js';
import { raisonSoumettre, raisonUnion, soumiseA } from './union.js';
import { EAU, etatEau, pecheEau, percent } from './eaux.js';
import { personneABord } from './village.js';

const caseDe = (monde, o) => o.position.y * monde.N + o.position.x;
const ecart = (monde, a, b) => Math.hypot((a % monde.N) - (b % monde.N), ((a / monde.N) | 0) - ((b / monde.N) | 0));
const rencontree = (t, o) => t.contacts?.[o.id]?.rencontree != null;

/** Un éclaireur ou un bateau : 'soin', 'seul' (il explore de lui-même), 'route' (il a voyagé cette saison), 'attend' ou 'peche'. Un bateau peut aussi rester à 'quai' (personne à bord), pris par la 'glace', ou sur le 'sable'. */
export function etatUnite(monde, b, t) {
  if (seRepose(monde, b)) return 'soin';
  if (b.type === 'bateau') {
    const e = etatEau(monde, b.c, monde.survie.tour % 4);
    if (personneABord(t, b)) return 'quai';
    if (e === EAU.GELEE) return percent(monde) ? 'trou' : 'glace';
    if (pecheEau(monde, b.c, monde.survie.tour % 4) < 0.5) return 'sable';
  }
  if (b.libre) return 'seul';
  if (b.parti === monde.survie.tour) return 'route';
  return b.type === 'bateau' ? 'peche' : 'attend';
}
/**
 * Nos forces : { corps: [{ i, id, n, max, pts, arme, gens, vaut }], eclaireurs, bateaux : [{ b, i, etat, km }], attendent, blesses, raid, renforts }.
 * Ceux qui attendent un ordre viennent d'abord.
 */
export function forces(monde, t) {
  const v = t.village;
  const c0 = caseDe(monde, t);
  const rang = { attend: 0, quai: 0, sable: 0, soin: 1, glace: 1, route: 2, seul: 3, peche: 4, trou: 4 };
  const unites = (type) => v.batiments.map((b, i) => ({ b, i })).filter(({ b }) => b.type === type && !b.reste)
    .map((x) => ({ ...x, etat: etatUnite(monde, x.b, t), km: Math.round(ecart(monde, x.b.c, c0)) })).sort((x, y) => rang[x.etat] - rang[y.etat] || y.km - x.km);
  const eclaireurs = unites('eclaireur');
  const bateaux = unites('bateau');
  const corps = avecConflits(monde) && avecGuerre(monde) ? CORPS.map((K, i) => { const c = corpsDe(t, i); return { i, id: K.id, n: c.n, max: maxGroupes(t, i), pts: c.pts, arme: c.arme, vaut: gensCorps(t, i) }; }).filter((x) => x.max || x.n) : [];
  return {
    corps, eclaireurs, bateaux, attendent: eclaireurs.filter((x) => x.etat === 'attend').length, blesses: corps.length ? nbBlesses(t) : 0,
    raid: v.raid && monde.tribus[v.raid.o] ? { n: v.raid.n, chez: monde.tribus[v.raid.o] } : null,
    renforts: (v.renforts ?? []).map((x) => monde.tribus.find((o) => o.id === x.o)).filter(Boolean),
  };
}

/**
 * Nos voisines, celle qui nous menace d'abord, puis la plus méfiante des proches, puis les autres de la plus près à la plus loin :
 * [{ o, note, cap, dans, pres, km, alliee, menace, raisons: [{ n, texte }] }]. `dans` : saisons avant qu'elle se méfie assez pour attaquer, 0 si c'est fait, ou null.
 */
export function voisines(monde, t) {
  if (!avecVoisins(monde)) return [];
  const c0 = caseDe(monde, t);
  const menaces = avecConflits(monde) ? menacesSur(monde, t) : [];
  return monde.tribus.filter((o) => o !== t && !o.disparue && o.village && rencontree(t, o)).map((o) => {
    const note = Math.round(o.relations[t.id] ?? 0);
    const raisons = tendances(monde, o, t);
    const cap = raisons.reduce((s, x) => s + x.n, 0);
    const km = Math.round(ecart(monde, caseDe(monde, o), c0));
    const dans = note <= MEFIANCE ? 0 : cap < 0 ? Math.ceil((note - MEFIANCE) / -cap) : null;
    return { o, note, cap, km, pres: km <= PORTEE_RAID, dans, alliee: allies(t, o), menace: menaces.find((m) => m.de === o) ?? null, raisons: [...raisons].sort((a, b) => Math.abs(b.n) - Math.abs(a.n)) };
  }).map((x) => ({ ...x, rang: x.menace ? 0 : x.alliee ? 3 : x.pres && x.dans != null && x.dans <= 3 ? 1 : 4 })).sort((x, y) => x.rang - y.rang || x.km - y.km);
}
/** Celles que l'on n'a pas encore rencontrées. */
export const inconnues = (monde, t) => (avecVoisins(monde) ? monde.tribus.filter((o) => o !== t && !o.disparue && !rencontree(t, o)).length : 0);
/** Nos alliées menacées, qui attendent des gardes que l'on n'a pas encore envoyés. */
export const appels = (monde, t) => (avecConflits(monde) ? alliees(monde, t).filter((o) => menacesSur(monde, o).length && !t.village.renforts?.some((x) => x.o === o.id)) : []);

/**
 * Ce que l'on pourrait faire et que personne ne fera à notre place : [{ cle, genre, n, b, o, v }].
 * `cle` nomme la chose d'une saison à l'autre : c'est elle que l'on laisse de côté. Les dangers, eux, sont comptés ailleurs.
 */
export function occasions(monde, t) {
  const v = t.village;
  if (!v || t.disparue) return [];
  const l = [];
  const attendent = v.batiments.filter((b) => b.type === 'eclaireur' && !b.reste && etatUnite(monde, b, t) === 'attend');
  if (attendent.length) l.push({ cle: 'eclaireurs', genre: 'eclaireurs', n: attendent.length, b: attendent[0] });
  const chantier = grandChantier(t);
  if (chantier && (chantier.du.arret || !apport(monde, t, chantier).avance)) l.push({ cle: 'chantier', genre: 'chantier', b: chantier });
  const dehors = t.population - logement(t);
  if (dehors > 0) l.push({ cle: 'toits', genre: 'toits', n: dehors });
  const vides = v.batiments.filter((b) => etatDe(monde, t, b) === 'bras');
  if (vides.length) l.push({ cle: 'bras', genre: 'bras', n: vides.length, b: vides[0] });
  for (const o of avecConflits(monde) ? monde.tribus : []) {
    if (o === t || o.disparue || !o.village || !rencontree(t, o)) continue;
    if (raisonUnion(monde, t, o) === null) l.push({ cle: `union:${o.id}`, genre: 'union', o });
    else if (soumiseA(o, t) ? raisonSoumettre(monde, t, o, 2) === null : raisonSoumettre(monde, t, o, 1) === null) l.push({ cle: `soumettre:${o.id}:${soumiseA(o, t) ? 2 : 1}`, genre: soumiseA(o, t) ? 'prendre' : 'tribut', o });
  }
  return l;
}
/** Une chose laissée de côté ne revient qu'un an plus tard. `laissees` : clé → saison où on l'a laissée. */
export const LAISSER = 4;
export const revient = (laissees, cle, tour) => !(tour - (laissees.get(cle) ?? -Infinity) < LAISSER && tour >= laissees.get(cle));
