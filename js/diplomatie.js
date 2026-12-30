// diplomatie.js — Au-delà des pactes : des caravanes, la paix que l'on fait entre deux voisines, et la grande assemblée.
// Sans affichage ni hasard. Les tribus voisines suivent les mêmes règles, sauf l'assemblée : il faut une Grande Maison.
//
// 1. Une caravane refait chaque saison l'échange que l'on a choisi, tant qu'on le veut. Elle ne prend que le surplus,
//    et rapporte un peu plus à chaque voyage.
// 2. Deux tribus se disputent et nous écoutent toutes les deux : un repas partagé les réconcilie, et leurs bandes rentrent.
// 3. Après la Grande Maison, on convie les tribus amies : celles qui viennent jurent de ne plus se menacer.
//
// État : par village `caravanes` ; `differend.paix` ; `monde.assemblee`.
// Actions (voir village.js) : v ouvrir une caravane (n : l'échange ; −1 : la fermer), y réconcilier a et b, z convier les tribus.

import { avecBrigands, avecConflits, differend, allies, enPaix, cheminBande, PORTEE_RAID } from './conflits.js';
import { MEFIANCE } from './confiance.js';
import { chemins, cheminPorteurs } from './routes.js';
import { GAIN as INV, sait } from './inventions.js';
import { OFFRES, offreEchange, moyenEchange, reserves, mouvoir, direLot, avecMetiers, ACCOSTAGE } from './village.js';
import { usureBiens } from './metiers.js';
import { SAISONS } from './monde.js';
import { noterFait } from './histoire.js';

/** Ces règles valent à partir de la saison `monde.diplomatie`. */
export const avecDiplomatie = (monde) => avecConflits(monde) && monde.diplomatie != null && monde.survie.tour >= monde.diplomatie;

export const COUT_CARAVANE = { bois: 6 };
export const HABITUDE = 0.05;        // ce que chaque voyage ajoute à l'échange…
export const HABITUDE_MAX = 6;       // … pendant six voyages
const CONFIANCE_CARAVANE = 10;
const CONFIANCE_PAIX = 15;
export const CONFIANCE_ASSEMBLEE = 45;
const QUERELLE = 25;                 // colère à partir de laquelle deux tribus ont besoin qu'on les réconcilie
const TREVE = 10;                    // saisons de calme entre deux tribus réconciliées
const RENOM_PAIX = 5;
const RENOM_ASSEMBLEE = 20;

const NOMBRES = ['', 'Une', 'Deux', 'Trois', 'Quatre', 'Cinq', 'Six', 'Sept', 'Huit'];
const borne = (x, a, b) => (x < a ? a : x > b ? b : x);
const minuscule = (s) => s.charAt(0).toLowerCase() + s.slice(1);
const la = (t) => `la ${minuscule(t.nom)}`;
const La = (t) => `La ${minuscule(t.nom)}`;
const caseCamp = (m, t) => t.position.y * m.N + t.position.x;
const ecart = (m, a, b) => Math.hypot((a % m.N) - (b % m.N), ((a / m.N) | 0) - ((b / m.N) | 0));
const conf = (t, o) => t.relations?.[o.id] ?? 0;
const lier = (t, o, d) => { t.relations[o.id] = borne(Math.round(conf(t, o) + d), -100, 100); };
const rencontree = (t, o) => t.contacts?.[o.id]?.rencontree != null;
const enGuerre = (monde, t, o) => [[t, o], [o, t]].some(([x, y]) => x.village?.raid && monde.tribus[x.village.raid.o] === y);

/** À l'ouverture d'une saison : tout existe, pour qu'annuler une action rende le village exactement comme avant. */
export function ouvrirDiplomatie(monde) {
  if (!avecDiplomatie(monde)) return;
  for (const t of monde.tribus) if (t.village) t.village.caravanes ??= [];
}

// ── Les caravanes ───────────────────────────────────────────────────────────
export const maxCaravanes = (monde, t) => 2 + (sait(t, 'ecriture') ? 1 : 0) + (t.village.batiments.some((b) => b.type === 'marche' && b.reste === 0) ? 1 : 0) + (monde.assemblee?.membres.includes(t.id) ? 1 : 0);
export const caravaneVers = (monde, t, o) => t.village?.caravanes?.find((c) => monde.tribus[c.o] === o) ?? null;
/** Ce que l'on garde toujours chez soi, de quoi bâtir et passer la saison : une caravane ne porte que le surplus. */
export const garde = (t, x) => (x === 'vivres' ? t.population * 0.8 : x === 'bois' ? 10 + 6 * t.village.age : x === 'pierre' ? 6 + 4 * t.village.age : usureBiens(t));
/** L'échange `n` avec `o`, tel que la caravane le fait à son voyage suivant. */
export function lotCaravane(monde, t, o, n, voyages = 0) {
  const e = offreEchange(monde, t, o, n);
  const plus = (1 + HABITUDE * Math.min(HABITUDE_MAX, voyages)) * (sait(t, 'roue') ? INV.roue : 1);
  return { donne: e.donne, recoit: Object.fromEntries(Object.entries(e.recoit).map(([x, q]) => [x, Math.round(q * plus)])) };
}
/**
 * Ce que la caravane porte vraiment cette saison : { lot } ou { non: ce qui la retient }.
 * Si l'un des deux manque de réserves, elle part moins chargée ; à moins du tiers, elle attend.
 * `rentre` : le bois et la pierre que la saison vient de donner.
 */
export function chargement(monde, t, c, rentre = {}) {
  const o = monde.tribus[c.o];
  if (!moyenEchange(monde, t, o)) return { non: `plus de chemin : il faut une route, ou un bateau à moins de ${ACCOSTAGE} km de leur camp` };
  const lot = lotCaravane(monde, t, o, c.n, c.voyages);
  let part = 1;
  let non = null;
  for (const [x, q] of Object.entries(lot.donne)) {
    const k = (reserves(t, x) + (rentre[x] ?? 0) - garde(t, x)) / q;
    if (k < part) { part = k; non = `on garde ${x === 'vivres' ? 'nos vivres' : x === 'bois' ? 'notre bois' : x === 'pierre' ? 'notre pierre' : 'nos objets'} pour nous`; }
  }
  for (const [x, q] of Object.entries(lot.recoit)) {
    const k = (reserves(o, x) - (o.joueur ? garde(o, x) : 0)) / (x === 'vivres' ? 2 * q : q);
    if (k < part) { part = k; non = 'ils n’ont rien en trop'; }
  }
  if (part >= 1) return { lot };
  const moins = { donne: Object.fromEntries(Object.entries(lot.donne).map(([x, q]) => [x, Math.ceil(q * part)])), recoit: Object.fromEntries(Object.entries(lot.recoit).map(([x, q]) => [x, Math.floor(q * part)])) };
  return part >= 1 / 3 && Object.values(moins.recoit).every((q) => q > 0) ? { lot: moins, non } : { non, attend: true };
}
/** Pourquoi on ne peut pas ouvrir une caravane vers `o`, ou null. Sans `n` : pour la voisine seulement ; −1 : la fermer. */
export function raisonCaravane(monde, t, o, n = null) {
  if (!avecDiplomatie(monde) || !o || o === t || o.disparue) return 'Personne chez qui aller.';
  const c = caravaneVers(monde, t, o);
  if (n === -1) return c ? null : 'Aucune caravane n’y va.';
  if (!rencontree(t, o)) return 'On ne les a jamais rencontrés.';
  if (!o.village) return 'Ils sont encore nomades.';
  if (t.village.age < 1) return 'Il faut d’abord devenir un hameau.';
  if (enGuerre(monde, t, o)) return 'Une bande est en marche : personne ne partira.';
  if (conf(o, t) < CONFIANCE_CARAVANE) return `Ils ne nous connaissent pas assez (${Math.max(0, conf(o, t))} sur ${CONFIANCE_CARAVANE}) : échangeons d’abord.`;
  if (!moyenEchange(monde, t, o)) return `Trop loin à pied : il faut une route, ou un bateau à moins de ${ACCOSTAGE} km de leur camp.`;
  if (!c && t.village.caravanes.length >= maxCaravanes(monde, t)) return `Pas plus de ${maxCaravanes(monde, t)} caravanes à la fois.`;
  if (!c && t.village.bois < COUT_CARAVANE.bois) return `Il manque ${COUT_CARAVANE.bois - t.village.bois} de bois pour les paniers.`;
  if (n == null) return null;
  if (!OFFRES[n]?.recoit || (OFFRES[n].bien && !avecMetiers(monde))) return 'On ne propose pas cela.';
  return c?.n === n ? 'Elle fait déjà cet échange.' : null;
}
/** Avant de compter les échanges de la saison : les caravanes font les leurs. Renvoie ce qu'il faut en dire ; `rentre` diminue de ce qu'elles emportent. */
export function partirCaravanes(monde, t, rentre) {
  const v = t.village;
  const evts = [];
  if (!v.caravanes) return evts;
  delete v.pasCaravanes;
  const tour = monde.survie.tour - 1; // la saison qui vient de finir
  v.caravanes = v.caravanes.filter((c) => {
    const o = monde.tribus[c.o];
    if (o.disparue || !o.village || enGuerre(monde, t, o) || conf(o, t) < 0) {
      evts.push({ genre: 'autres', danger: true, titre: 'La caravane rentre', texte: o.disparue || !o.village ? `${La(o)} n’est plus là.` : `Plus personne n’est le bienvenu chez ${la(o)}.` });
      return false;
    }
    if (v.echanges?.some((e) => e.o === c.o && e.tour === tour)) return true; // on y est déjà allé soi-même
    const { lot, non } = chargement(monde, t, c, rentre);
    if (!lot) {
      if (c.attend == null && c.voyages) evts.push({ genre: 'autres', titre: 'La caravane attend', texte: `Vers ${la(o)}, ${non}.` });
      c.attend = non;
      return true;
    }
    mouvoir(t, lot.donne, -1);
    for (const x of ['bois', 'pierre']) if (v[x] < 0) { rentre[x] += v[x]; v[x] = 0; }
    mouvoir(o, lot.donne, 1);
    mouvoir(o, lot.recoit, -1);
    mouvoir(t, lot.recoit, 1);
    (v.echanges ??= []).push({ tour, o: c.o, n: c.n, ...lot, moyen: moyenEchange(monde, t, o), caravane: true });
    c.voyages += 1;
    c.attend = null;
    c.dernier = { tour, recoit: lot.recoit };
    if (c.voyages === 1) evts.push({ genre: 'autres', titre: 'La caravane est revenue', texte: `De chez ${la(o)}, elle rapporte ${direLot(lot.recoit)}. Elle repartira chaque saison.` });
    if (c.voyages === HABITUDE_MAX) evts.push({ genre: 'autres', titre: 'Des habitués', texte: `Chez ${la(o)}, on connaît nos porteurs : la caravane rapporte ${Math.round(HABITUDE * HABITUDE_MAX * 100)} % de plus qu’au début.` });
    return true;
  });
  return evts;
}

/** Par où elle passe, pour la montrer sur la carte : { cases, eau }. En bateau, d'une rive à l'autre. */
export function cheminCaravane(monde, t, o) {
  const [a, b] = [caseCamp(monde, t), caseCamp(monde, o)];
  if (moyenEchange(monde, t, o) === 'bateau') {
    const eau = (c) => Boolean(monde.ocean[c] || monde.lacId[c] >= 0 || monde.riviere[c]);
    const rives = (c0) => {
      const l = [];
      for (let dy = -10; dy <= 10; dy++) for (let dx = -10; dx <= 10; dx++) {
        const [x, y] = [(c0 % monde.N) + dx, ((c0 / monde.N) | 0) + dy];
        if (x >= 0 && y >= 0 && x < monde.N && y < monde.N && eau(y * monde.N + x)) l.push([Math.hypot(dx, dy), y * monde.N + x]);
      }
      return l.sort((x, y) => x[0] - y[0] || x[1] - y[1]).map((x) => x[1]);
    };
    const arrivees = rives(b);
    for (const depart of rives(a).slice(0, 60).filter((_, i) => i % 12 === 0)) {
      const p = chemins(monde, depart, 220, (x, y, km) => (eau(y) ? km : Infinity));
      const fin = arrivees.find((c) => p.cout.has(c));
      if (fin === undefined || fin === depart) continue;
      const cases = [];
      for (let x = fin; x !== undefined; x = p.prec.get(x)) cases.push(x);
      return { cases: cases.reverse(), eau: true };
    }
  }
  return { cases: cheminPorteurs(monde, a, b) ?? cheminBande(monde, a, b), eau: false };
}

// ── Réconcilier deux voisines ───────────────────────────────────────────────
/** Les disputes entre d'autres tribus que `t` : [{ a, b, c, cause, colere, marche }], la plus grave d'abord. */
export function querelles(monde, t) {
  const l = [];
  if (!avecDiplomatie(monde)) return l;
  for (const d of monde.differends ?? []) {
    const [a, b] = [d.a, d.b].map((id) => monde.tribus.find((x) => x.id === id));
    if (a === t || b === t || !a?.village || !b?.village || a.disparue || b.disparue) continue;
    const marche = enGuerre(monde, a, b);
    // Depuis confiance.js, deux tribus qui se méfient l'une de l'autre sont en querelle, même sans lieu à se disputer.
    const mefiance = avecBrigands(monde) ? Math.max(0, ...[[a, b], [b, a]].map(([x, y]) => (conf(x, y) <= MEFIANCE ? QUERELLE - 2 * (conf(x, y) - MEFIANCE) : 0))) : 0;
    const colere = Math.max(d.colere[a.id], d.colere[b.id], d.faim[a.id] ?? 0, d.faim[b.id] ?? 0, mefiance);
    if (colere < QUERELLE && !marche) continue;
    l.push({ a, b, c: d.c, cause: d.c < 0 ? 'tort' : d.cause, colere, marche });
  }
  return l.sort((x, y) => y.marche - x.marche || y.colere - x.colere);
}
export const coutPaix = (t) => ({ vivres: 8 + Math.ceil(t.population * 0.1) });
/** Pourquoi on ne peut pas réconcilier `a` et `b`, ou null. */
export function raisonPaix(monde, t, a, b) {
  if (!avecDiplomatie(monde) || !a || !b || a === b || a === t || b === t) return 'Personne à réconcilier.';
  if (!querelles(monde, t).some((q) => (q.a === a && q.b === b) || (q.a === b && q.b === a))) return 'Ils ne se disputent pas.';
  for (const x of [a, b]) if (!rencontree(t, x)) return 'Il faut d’abord connaître les deux tribus.';
  const d = differend(monde, a, b);
  if (d.paix && monde.survie.tour - d.paix.tour < TREVE) return d.paix.tour === monde.survie.tour ? 'Quelqu’un s’en occupe déjà.' : 'On leur a déjà parlé : laissons passer du temps.';
  for (const x of [a, b]) {
    if (ecart(monde, caseCamp(monde, t), caseCamp(monde, x)) > PORTEE_RAID * 1.5) return `${La(x)} vit trop loin.`;
    if (conf(x, t) < CONFIANCE_PAIX) return `${La(x)} ne nous écoute pas encore (${Math.max(0, conf(x, t))} sur ${CONFIANCE_PAIX}).`;
  }
  const { vivres } = coutPaix(t);
  return t.vivres < vivres ? `Il manque ${Math.ceil(vivres - t.vivres)} de vivres pour le repas.` : null;
}

// ── La grande assemblée ─────────────────────────────────────────────────────
export const coutAssemblee = (t) => ({ bois: 20, vivres: Math.ceil(t.population * 0.4) });
/** Où l'on en est : { amies, faut, faite }. Une tribu amie nous fait confiance (45) et vit dans un village. */
export function assembleeEnVue(monde, t) {
  const autres = monde.tribus.filter((o) => o !== t && !o.disparue && o.village && rencontree(t, o));
  return { amies: autres.filter((o) => conf(o, t) >= CONFIANCE_ASSEMBLEE), autres, faut: 3, faite: Boolean(monde.assemblee) };
}
/** Pourquoi on ne peut pas convier les tribus, ou null. */
export function raisonAssemblee(monde, t) {
  if (!avecDiplomatie(monde)) return 'On ne sait pas encore réunir les tribus.';
  if (monde.assemblee) return 'Les tribus se sont déjà réunies.';
  if (t.village.assemblee?.tour === monde.survie.tour) return 'Les messagers sont déjà partis.';
  if (t.village.fini == null) return 'Il faut d’abord achever la Grande Maison.';
  const { amies, faut } = assembleeEnVue(monde, t);
  if (amies.length < faut) return `Il faut ${faut} tribus amies (confiance ${CONFIANCE_ASSEMBLEE}) : nous en avons ${amies.length}.`;
  if (t.village.raid) return 'On n’invite personne pendant que notre bande marche.';
  const prix = coutAssemblee(t);
  if (t.village.bois < prix.bois) return `Il manque ${prix.bois - t.village.bois} de bois.`;
  return t.vivres < prix.vivres ? `Il manque ${Math.ceil(prix.vivres - t.vivres)} de vivres.` : null;
}

// ── Les actions ─────────────────────────────────────────────────────────────
export function appliquerDiplomatie(monde, t, a) {
  const v = t.village;
  const tour = monde.survie.tour;
  if (a.k === 'v') {
    const o = monde.tribus[a.o];
    if (raisonCaravane(monde, t, o, a.n)) return false;
    const c = caravaneVers(monde, t, o);
    const prix = a.n >= 0 && !c ? COUT_CARAVANE.bois : 0;
    v.bois -= prix;
    (v.pasCaravanes ??= []).push({ prix, avant: v.caravanes });
    // Changer d'échange ne fait pas oublier le chemin.
    v.caravanes = [...v.caravanes.filter((x) => x !== c), ...(a.n >= 0 ? [{ o: a.o, n: a.n, tour: c?.tour ?? tour, voyages: c?.voyages ?? 0, attend: null, dernier: c?.dernier ?? null }] : [])];
    return true;
  }
  if (a.k === 'y') {
    const [x, y] = [monde.tribus[a.a], monde.tribus[a.b]];
    if (raisonPaix(monde, t, x, y)) return false;
    const d = differend(monde, x, y);
    const { vivres } = coutPaix(t);
    t.vivres -= vivres;
    d.paix = { tour, de: t.id, vivres, avant: d.paix ? { ...d.paix, avant: null } : null };
    return true;
  }
  if (a.k === 'z') {
    if (raisonAssemblee(monde, t)) return false;
    const prix = coutAssemblee(t);
    v.bois -= prix.bois;
    t.vivres -= prix.vivres;
    v.assemblee = { tour, prix };
    return true;
  }
  return false;
}
export function annulerDiplomatie(monde, t, a) {
  const v = t.village;
  if (a.k === 'v') {
    const p = v.pasCaravanes?.pop();
    if (!p) return;
    v.caravanes = p.avant;
    v.bois += p.prix;
    if (!v.pasCaravanes.length) delete v.pasCaravanes;
  } else if (a.k === 'y') {
    const d = differend(monde, monde.tribus[a.a], monde.tribus[a.b]);
    if (d?.paix?.tour !== monde.survie.tour || d.paix.de !== t.id) return;
    t.vivres += d.paix.vivres;
    if (d.paix.avant) d.paix = d.paix.avant; else delete d.paix;
  } else if (a.k === 'z' && v.assemblee?.tour === monde.survie.tour) {
    v.bois += v.assemblee.prix.bois;
    t.vivres += v.assemblee.prix.vivres;
    delete v.assemblee;
  }
}

// ── La fin de la saison ─────────────────────────────────────────────────────
/** Avant que les bandes n'arrivent : la paix se fait, l'assemblée se tient. */
export function apresDiplomatie(monde, bilans) {
  const tour = monde.survie.tour - 1;
  if (!(monde.diplomatie != null && monde.differends && tour >= monde.diplomatie)) return;
  for (const d of monde.differends) if (d.paix) d.paix.avant = null; // on ne défait plus une saison finie
  const B = new Map(bilans.map((b) => [b.tribu.id, b]));
  const parId = (id) => monde.tribus.find((x) => x.id === id);
  const joueur = monde.tribus.find((t) => t.joueur && !t.disparue && t.village) ?? null;
  const quand = `${SAISONS[tour % 4]}, an ${Math.floor(tour / 4) + 1}`;
  const dire = (t, titre, texte, plus = {}) => {
    B.get(t.id)?.village?.evts.push({ genre: 'autres', titre, texte, ...plus });
    t.journal?.push({ tour, quand, texte: `${titre} : ${texte}`, type: plus.grande ? 'trace' : plus.danger ? 'perte' : 'autres' });
  };
  const souvenir = (t, o, texte, valeur) => { t.souvenirs?.push({ tour, autre: o.id, texte, valeur }); };

  for (const d of monde.differends) {
    if (d.paix?.tour !== tour) continue;
    const [a, b, t] = [d.a, d.b, d.paix.de].map(parId);
    if (!a.village || !b.village) continue; // l'une a rejoint une autre tribu pendant la saison : il n'y a plus de paix à faire
    for (const x of [a, b]) { d.colere[x.id] = 0; delete d.faim[x.id]; lier(x, t, 8); lier(t, x, 4); souvenir(x, t, 'Ils nous ont aidés à faire la paix.', 8); }
    for (const [x, y] of [[a, b], [b, a]]) lier(x, y, avecBrigands(monde) ? Math.max(12, 5 - conf(x, y)) : 12); // on repart sans rancune
    d.repit = tour + 1 + TREVE;
    for (const [x, y] of [[a, b], [b, a]]) if (x.village.guet && monde.tribus[x.village.guet.o] === y) x.village.guet = null;
    if (t.joueur) t.village.renom = Math.max(0, (t.village.renom ?? 0) + RENOM_PAIX);
    noterFait(monde, { genre: 'paix', a: a.id, b: b.id, de: t.id });
    dire(t, 'La paix est faite', `Autour de notre feu, ${la(a)} et ${la(b)} se sont parlé. +${RENOM_PAIX} de renom.`, { genre: 'pacte' });
    for (const x of [a, b]) if (x.joueur) dire(x, 'Des voisins font la paix', `${La(t)} nous a réconciliés avec ${la(x === a ? b : a)}.`, { genre: 'pacte' });
    if (joueur && ![a, b, t].includes(joueur) && (rencontree(joueur, a) || rencontree(joueur, b))) dire(joueur, 'La paix chez les voisins', `${La(t)} a réconcilié ${la(a)} et ${la(b)}.`);
  }

  const A = monde.assemblee;
  if (A) {
    // Marcher contre une tribu de l'assemblée, c'est la quitter.
    for (const t of A.membres.map(parId)) {
      const o = t?.village?.raid ? monde.tribus[t.village.raid.o] : null;
      if (!o || !A.membres.includes(o.id)) continue;
      A.membres = A.membres.filter((id) => id !== t.id);
      for (const x of A.membres.map(parId)) if (x && !x.disparue) lier(x, t, -20);
      dire(t, 'La parole trahie', `Nous avions juré la paix à ${la(o)}. Toutes les tribus de l’assemblée se détournent de nous.`, { danger: true });
    }
    A.membres = A.membres.filter((id) => !parId(id)?.disparue);
    return;
  }
  const hote = monde.tribus.find((t) => !t.disparue && t.village?.assemblee?.tour === tour);
  if (!hote) return;
  const { amies } = assembleeEnVue(monde, hote);
  const tous = [hote, ...amies];
  monde.assemblee = { tour, membres: tous.map((t) => t.id) };
  // On ne vient pas les mains vides.
  let apport = 0;
  for (const o of amies) { const n = Math.min(15, Math.floor(o.vivres * 0.15)); o.vivres -= n; hote.vivres += n; apport += n; }
  for (const x of tous) {
    x.moral = borne(x.moral + 10, 0, 100);
    for (const y of tous) {
      if (x === y) continue;
      lier(x, y, 10);
      const d = differend(monde, x, y);
      if (d) { d.colere[x.id] = 0; delete d.faim[x.id]; }
    }
  }
  hote.village.renom = Math.max(0, (hote.village.renom ?? 0) + RENOM_ASSEMBLEE);
  noterFait(monde, { genre: 'assemblee', a: hote.id, membres: monde.assemblee.membres });
  dire(hote, 'La grande assemblée', `${NOMBRES[amies.length] ?? amies.length} tribus sont venues sous notre toit : ${amies.map(la).join(', ')}.${apport ? ` Elles ont apporté ${apport} de vivres.` : ''} On a juré de ne plus se menacer.`, { genre: 'assemblee', grande: true });
  for (const x of amies) dire(x, 'La grande assemblée', `${La(hote)} nous a reçus sous son toit. On a juré de ne plus se menacer.`);
}

// ── Ce que décident les voisines ────────────────────────────────────────────
/** Une fois par an, une voisine ouvre une caravane vers une amie, ou réconcilie deux tribus qui l'écoutent. */
export function negocier(monde, t, faire) {
  const rang = monde.tribus.indexOf(t);
  if (!avecDiplomatie(monde) || (monde.survie.tour + rang) % 4 !== 2) return;
  const v = t.village;
  if (v.caravanes.length < 1) {
    const n = v.bois >= v.pierre ? 0 : 1;
    const amies = monde.tribus.filter((o) => !o.joueur && o !== t && conf(t, o) >= CONFIANCE_CARAVANE && !raisonCaravane(monde, t, o, n));
    const o = amies.sort((x, y) => (allies(t, y) - allies(t, x)) || conf(t, y) - conf(t, x) || monde.tribus.indexOf(x) - monde.tribus.indexOf(y))[0];
    if (o && v.bois > 16) faire({ k: 'v', o: monde.tribus.indexOf(o), n });
  }
  if (t.vivres < t.population * 0.9) return;
  for (const q of querelles(monde, t)) {
    if (conf(t, q.a) < 30 || conf(t, q.b) < 30) continue;
    if (faire({ k: 'y', a: monde.tribus.indexOf(q.a), b: monde.tribus.indexOf(q.b) })) return;
  }
}
export { enPaix };
