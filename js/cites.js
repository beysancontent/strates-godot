// cites.js — Le sixième âge : les Cités.
// Un grand port, des navires sur des lignes que l'on trace soi-même de ville en ville, et des voisines qui grandissent grâce à elles.
// Sans Three.js, sans hasard. Ces règles valent à partir de la saison `monde.cites`.
//
// 1. Chaque voisine est connue pour une denrée de son pays (sel, miel, obsidienne…). Reçue chaque saison, elle change la vie chez nous.
// 2. Une ligne part d'un grand port, fait une à trois escales et revient. Plus elle est courte, plus ses navires passent souvent.
// 3. Chaque passage enrichit l'escale : elle bâtit un port, devient une ville, puis une cité.
//
// État : par village `cite` { rang, essor, denree }, `lignes` [{ p, s, navires, voyages, manger }], `libres` (navires à quai), `denrees` (reçues la dernière saison) ; `monde.cabotage`.
// Un grand port est un ponton agrandi (niveau 1).
// Actions : n { s: [tribus] } ouvrir une ligne ; i { l } la fermer (ses navires restent au port) ; o { l } y ajouter un navire ;
//   j { l } lui demander d'abord des vivres, ou revenir à la façon d'avant.

import { avecVille, bassin } from './ville.js';
import { allies } from './conflits.js';
import { garde } from './diplomatie.js';
import { METIERS, enReserve, usureBiens } from './metiers.js';
import { reveler } from './survie.js';
import { VALEUR, avecMetiers, casesPossibles, distance, enService, mouvoir, reserves, direLot } from './village.js';

export const avecCites = (monde) => avecVille(monde) && monde.cites != null && monde.survie.tour >= monde.cites;
/** Les mêmes règles, vues de la fin de la saison : `survie.tour` est déjà celui de la suivante. */
export const citesAchevees = (monde) => monde.cites != null && monde.survie.tour - 1 >= monde.cites;

export const AGE_CITE = 5;
/** Ce que l'on vient chercher chez chacune. `lieu` : la ressource du pays d'où elle vient ; `region` : une rareté du pays, pour la plus lointaine. */
export const DENREES = {
  sel: { nom: 'Sel', lieu: 'sel', couleur: 0xf1efe8, effet: 'Un quart de vivres gâtés en moins.' },
  miel: { nom: 'Miel', lieu: 'baies', couleur: 0xf0b63c, effet: '+2 de moral par saison.' },
  fourrures: { nom: 'Fourrures', lieu: 'gibier', couleur: 0xa8744a, effet: '+2 de renom par saison.' },
  cuir: { nom: 'Cuir', lieu: 'troupeau', couleur: 0x8a4f30, effet: 'Nos navires vont un quart plus vite.' },
  poisson: { nom: 'Poisson fumé', lieu: 'poisson', couleur: 0x5fb0dc, effet: 'Des vivres en plus à chaque saison.' },
  nacre: { nom: 'Nacre', lieu: 'coquillages', couleur: 0xf4cbd6, effet: '+15 % à chaque échange.' },
  obsidienne: { nom: 'Obsidienne', lieu: 'silex', couleur: 0x6d7392, effet: '+20 % de bois et de pierre.' },
  vases: { nom: 'Vases peints', lieu: 'argile', couleur: 0xd9774a, effet: 'Un quart d’objets en plus dans nos ateliers.' },
  teintures: { nom: 'Teintures', lieu: 'ocre', couleur: 0xc0392b, effet: 'Les familles viennent plus volontiers.' },
  ambre: { nom: 'Ambre', region: 'tempere', couleur: 0xf2952e, effet: '+1 de moral et +1 de renom par saison.' },
  chevaux: { nom: 'Chevaux', region: 'steppe', couleur: 0xb58a5a, effet: '+1 de moral et +1 de renom par saison.' },
  or: { nom: 'Or', region: 'sahel', couleur: 0xf6cf3f, effet: '+1 de moral et +1 de renom par saison.' },
  cacao: { nom: 'Cacao', region: 'ameriqueCentrale', couleur: 0x7a4a2e, effet: '+1 de moral et +1 de renom par saison.' },
  perles: { nom: 'Perles', region: 'oceanie', couleur: 0xe9e4f2, effet: '+1 de moral et +1 de renom par saison.' },
  huile: { nom: 'Huile d’olive', region: 'mediterranee', couleur: 0xb9b43a, effet: '+1 de moral et +1 de renom par saison.' },
  ivoire: { nom: 'Ivoire', region: 'grandNord', couleur: 0xf0e6cf, effet: '+1 de moral et +1 de renom par saison.' },
};
const POISSON = 0.06;                // vivres par personne et par saison
export const NACRE = 1.15;
export const OBSIDIENNE = 1.2;
export const SCIE = 1.5;             // la scie et le treuil : ce qu'une bande d'une cité rapporte de bois et de pierre
export const TEINTURES = 0.8;        // le renom qu'il faut pour qu'une famille vienne
/** Cette denrée est-elle arrivée la dernière saison ? */
export const denree = (t, x) => Boolean(t.village?.denrees?.includes(x));

/** Ce que devient une escale à mesure que les navires y passent. */
export const RANGS = [
  { nom: 'Village', essor: 0 },
  { nom: 'Port', essor: 1 },
  { nom: 'Ville', essor: 30 },
  { nom: 'Cité', essor: 84 },
];
export const COUT_NAVIRE = { bois: 30, vivres: 20 };
export const NAVIRES_MAX = 3;        // par ligne
export const ESCALES_MAX = 3;
const LIGNES_PAR_PORT = 2;
const VITESSE = 420;                 // km par navire et par saison
const SAISON_NAVIRE = [1, 1.2, 1, 0.6];
const PLEIN = 4;                     // passages par saison qui suffisent à tout emporter
const PASSAGES_MAX = 4;              // par navire : charger et décharger prend du temps
export const KM_MAX = 640;           // au-delà, une boucle ne se finit pas dans la saison
const PORTEE_MER = 340;              // km entre deux escales, au plus
const QUAI = 8;                      // km du camp à son rivage
const VENTE = [14, 18, 30, 48];      // valeur de ce que l'escale nous vend par saison, selon son rang
export const GARDE = { bois: 90, pierre: 90 }; // les navires n'emportent que ce qui dépasse le plus gros des chantiers
export const GARDE_FAIM = { bois: 30, pierre: 30 }; // une ligne à qui l'on demande des vivres vend plus loin dans les réserves
const MARGE = 0.6;                   // ce que l'on paie, pour un de ce que l'on reçoit

const borne = (x, a, b) => (x < a ? a : x > b ? b : x);
const minuscule = (s) => s.charAt(0).toLowerCase() + s.slice(1);
const caseCamp = (m, t) => t.position.y * m.N + t.position.x;
const conf = (t, o) => t.relations?.[o.id] ?? 0;
const sert = (b) => b.reste === 0 && b.abime == null;
const enGuerre = (monde, t, o) => [[t, o], [o, t]].some(([x, y]) => x.village?.raid && monde.tribus[x.village.raid.o] === y);
/** « Cité du Cerf » : le nom d'une voisine devenue grande. */
export const nomCite = (t) => (t.village?.cite?.rang >= 2 ? `${RANGS[t.village.cite.rang].nom} ${t.nom.replace(/^Tribu /, '')}` : t.nom);

/** À l'ouverture d'une saison : tout existe, pour qu'annuler une action rende le village exactement comme avant. */
export function ouvrirCites(monde) {
  if (!avecCites(monde)) return;
  monde.cabotage ??= [];
  for (const t of monde.tribus) {
    const v = t.village;
    if (!v || v.cite) continue;
    Object.assign(v, { cite: { rang: 0, essor: 0, denree: null }, lignes: [], libres: 0, denrees: [], reliees: [] });
  }
  const j = monde.tribus.find((t) => t.joueur && !t.disparue);
  if (j?.village?.age >= AGE_CITE - 1) nommerDenrees(monde, j);
  // Une eau à notre portée mène-t-elle chez quelqu'un ? Sinon, on ne demande pas de port : les caravanes suffiront.
  if (j?.village?.age >= AGE_CITE) {
    const pres = [[caseCamp(monde, j), 9], ...j.village.batiments.filter((b) => (b.type === 'ponton' || b.type === 'hameau') && b.reste === 0).map((b) => [b.c, 2])];
    j.village.cite.mer = pres.some(([c, r]) => ouvertureDe(monde, j, c, r));
  }
}
/** Chaque voisine a sa denrée : une rareté pour la plus lointaine que l'eau relie à nous, puis ce que donne le pays de chacune. */
function nommerDenrees(monde, j) {
  const ici = caseCamp(monde, j);
  const sans = monde.tribus.filter((t) => t !== j && !t.disparue && t.village?.cite && !t.village.cite.denree)
    .map((t) => ({ t, d: distance(monde, caseCamp(monde, t), ici) })).sort((a, b) => a.d - b.d || (a.t.id < b.t.id ? -1 : 1));
  if (!sans.length) return;
  const pris = new Set(monde.tribus.map((t) => t.village?.cite?.denree).filter(Boolean));
  const rare = Object.keys(DENREES).find((x) => DENREES[x].region === monde.region?.id);
  const eaux = eauxPres(monde, ici);
  if (rare && !pris.has(rare)) {
    const loin = sans.findLast((x) => [...eauxPres(monde, caseCamp(monde, x.t))].some((b) => eaux.has(b))) ?? sans.at(-1);
    loin.t.village.cite.denree = rare;
    pris.add(rare);
  }
  for (const { t } of sans) {
    if (t.village.cite.denree) continue;
    const c = caseCamp(monde, t);
    const pays = new Map(); // ressource → km
    for (const r of monde.ressources) { const d = distance(monde, r.c, c); if (d < (pays.get(r.type) ?? Infinity)) pays.set(r.type, d); }
    const choix = Object.keys(DENREES).filter((x) => DENREES[x].lieu).sort((a, b) => (pays.get(DENREES[a].lieu) ?? 999) - (pays.get(DENREES[b].lieu) ?? 999));
    const x = choix.find((q) => !pris.has(q)) ?? choix[0];
    t.village.cite.denree = x;
    pris.add(x);
  }
}

// ── Les chemins de l'eau ────────────────────────────────────────────────────
/** Les cases d'eau autour d'un point, de la plus proche à la plus lointaine. */
function rives(monde, c0, r) {
  const { N } = monde;
  const l = [];
  const e = Math.ceil(r);
  for (let dy = -e; dy <= e; dy++) for (let dx = -e; dx <= e; dx++) {
    const [x, y] = [(c0 % N) + dx, ((c0 / N) | 0) + dy];
    const d = Math.hypot(dx, dy);
    if (x < 0 || y < 0 || x >= N || y >= N || d > r) continue;
    const c = y * N + x;
    if (bassin(monde, c) >= 0) l.push([d, c]);
  }
  return l.sort((a, b) => a[0] - b[0] || a[1] - b[1]).map((x) => x[1]);
}
const eauxPres = (monde, c, r = QUAI) => new Set(rives(monde, c, r).map((x) => bassin(monde, x)));
const cartes = new WeakMap(); // la mer ne change pas : chaque recherche ne se fait qu'une fois
/** Toutes les routes de l'eau depuis cette case : { cout, prec }, deux tableaux. Au large plutôt que le long des côtes. */
function mer(monde, depart) {
  let m = cartes.get(monde);
  if (!m) cartes.set(monde, m = new Map());
  if (m.has(depart)) return m.get(depart);
  const { N } = monde;
  const cout = new Float64Array(N * N).fill(Infinity);
  const prec = new Int32Array(N * N).fill(-1);
  const eau = (c) => bassin(monde, c) >= 0;
  const cote = (c) => { const x = c % N; const y = (c / N) | 0; return (x > 0 && !eau(c - 1)) || (x < N - 1 && !eau(c + 1)) || (y > 0 && !eau(c - N)) || (y < N - 1 && !eau(c + N)); };
  // Des seaux d'un demi-kilomètre : on prend toujours le plus proche, et l'ordre ne dépend que de la carte.
  const seaux = [[depart]];
  cout[depart] = 0;
  for (let k = 0; k < seaux.length; k++) {
    for (let i = 0; i < (seaux[k]?.length ?? 0); i++) {
      const c = seaux[k][i];
      if (Math.floor(cout[c] * 2) !== k) continue; // on y est arrivé plus vite depuis
      const x0 = c % N;
      const y0 = (c / N) | 0;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const [x, y] = [x0 + dx, y0 + dy];
        if ((!dx && !dy) || x < 0 || y < 0 || x >= N || y >= N) continue;
        const v = y * N + x;
        if (!eau(v)) continue;
        const n = cout[c] + (dx && dy ? Math.SQRT2 : 1) * (cote(v) ? 1.35 : 1);
        if (n > PORTEE_MER || n >= cout[v] - 1e-9) continue;
        cout[v] = n;
        prec[v] = c;
        (seaux[Math.floor(n * 2)] ??= []).push(v);
      }
    }
  }
  if (m.size > 24) m.delete(m.keys().next().value);
  m.set(depart, { cout, prec });
  return m.get(depart);
}
/** Le quai d'une tribu sur cette eau : devant son grand port, sinon le rivage le plus proche de son camp ; ou -1. */
export function quaiDe(monde, t, eau) {
  for (const b of t.village?.batiments ?? []) if (estPort(b)) { const c = rives(monde, b.c, 1.5).find((x) => bassin(monde, x) === eau); if (c !== undefined) return c; }
  return rives(monde, caseCamp(monde, t), QUAI).find((x) => bassin(monde, x) === eau) ?? -1;
}
/** Les cases d'un quai à l'autre, ou null. Le même chemin dans les deux sens : on ne le cherche que depuis l'un des deux. */
function traversee(monde, a, b, port) {
  const depart = a === port || b === port ? port : Math.min(a, b);
  const p = mer(monde, depart);
  const but = depart === a ? b : a;
  if (p.cout[but] === Infinity) return null;
  const cases = [];
  for (let x = but; x >= 0; x = p.prec[x]) cases.push(x);
  let km = 0;
  for (let i = 1; i < cases.length; i++) km += distance(monde, cases[i - 1], cases[i]);
  return { cases: depart === a ? cases.reverse() : cases, km };
}
/** Le tour d'une ligne : { etapes: [{ cases, km }], km, quais }, ou null si l'eau n'y mène pas. `b` : le grand port d'où elle part. */
export function boucle(monde, t, b, escales) {
  let mieux = null;
  for (const eau of new Set(rives(monde, b.c, 1.5).map((x) => bassin(monde, x)))) {
    const quais = [rives(monde, b.c, 1.5).find((x) => bassin(monde, x) === eau), ...escales.map((k) => quaiDe(monde, monde.tribus[k], eau))];
    if (quais.some((q) => q < 0)) continue;
    const etapes = [];
    for (let i = 0; i < quais.length; i++) { const e = traversee(monde, quais[i], quais[(i + 1) % quais.length], quais[0]); if (!e) break; etapes.push(e); }
    if (etapes.length < quais.length) continue;
    const km = Math.max(12, etapes.reduce((n, e) => n + e.km, 0));
    if (!mieux || km < mieux.km) mieux = { etapes, km, quais };
  }
  return mieux;
}

// ── Les lignes ──────────────────────────────────────────────────────────────
/** Un grand port est un ponton que l'on a agrandi ; il ouvre la saison d'après. */
export const estPort = (b) => b?.type === 'ponton' && (b.niveau ?? 0) > 0;
export const PORTS_MAX = 3;
export const grandsPorts = (t) => (t.village?.batiments ?? []).filter((b) => estPort(b) && sert(b));
const ouverts = (monde, t) => grandsPorts(t).filter((b) => b.agrandi !== monde.survie.tour);
export const lignesOuvertes = (t) => (t.village?.lignes ?? []).filter((l) => l.fermee == null);
export const maxLignes = (t) => grandsPorts(t).length * LIGNES_PAR_PORT;
/** Le port d'où partirait cette ligne : celui qui a de la place et fait le tour le plus court. */
function portPour(monde, t, escales) {
  let mieux = null;
  t.village.batiments.forEach((b, p) => {
    if (!estPort(b) || !sert(b) || b.agrandi === monde.survie.tour || lignesOuvertes(t).filter((l) => l.p === p).length >= LIGNES_PAR_PORT) return;
    const tour = boucle(monde, t, b, escales);
    if (tour && (!mieux || tour.km < mieux.tour.km)) mieux = { p, tour };
  });
  return mieux;
}
export const portDe = (t, l) => t.village.batiments[l.p];
export const tourDe = (monde, t, l) => (estPort(portDe(t, l)) ? boucle(monde, t, portDe(t, l), l.s) : null);
/** Les escales d'une ligne que l'eau ne rejoint plus : une tribu encore nomade a pu emporter son camp loin du rivage. */
export const escalesPerdues = (monde, t, l) => (estPort(portDe(t, l)) ? l.s.map((k) => monde.tribus[k]).filter((o) => !boucle(monde, t, portDe(t, l), [monde.tribus.indexOf(o)])) : []);
/** Combien de fois par saison les navires d'une ligne passent à chaque escale. */
export function passages(monde, t, km, navires, saison) {
  const vent = monde.region?.tropical ? 1 : SAISON_NAVIRE[saison];
  const feu = t.village.batiments.some((b) => b.type === 'phare' && sert(b)) ? 1.15 : 1;
  return navires * Math.min(PASSAGES_MAX, (VITESSE * vent * feu * (denree(t, 'cuir') ? 1.25 : 1)) / km);
}
/** Pourquoi un navire ne peut pas s'arrêter chez `o`, ou null. */
export function raisonEscale(monde, t, o) {
  if (!o || o === t || o.disparue || !o.village) return 'Personne n’y tient marché.';
  if (t.contacts?.[o.id]?.rencontree == null) return 'On ne les a jamais rencontrés.';
  if (enGuerre(monde, t, o)) return 'Une bande est en marche : aucun navire n’ira.';
  if (conf(o, t) < 0) return 'Ils se méfient de nous : offrons d’abord un présent.';
  return null;
}
/** Pourquoi on ne peut pas ouvrir cette ligne, ou null. Sans escales : pour le principe seulement. */
export function raisonLigne(monde, t, escales = null) {
  if (!avecCites(monde)) return 'On ne sait pas encore tracer de ligne.';
  if (t.village.age < AGE_CITE) return 'Il faut d’abord devenir une cité.';
  if (!ouverts(monde, t).length) return t.village.batiments.some(estPort) ? 'Le grand port ouvrira à la prochaine saison.' : 'Il faut d’abord un grand port : agrandis un ponton.';
  if (lignesOuvertes(t).length >= maxLignes(t)) return `Pas plus de ${maxLignes(t)} lignes : il faudrait un autre grand port.`;
  const r = raisonNavire(t);
  if (r) return r;
  if (!escales) return null;
  if (!escales.length) return 'Choisis une première escale.';
  if (escales.length > ESCALES_MAX || new Set(escales).size < escales.length) return `Pas plus de ${ESCALES_MAX} escales différentes.`;
  for (const k of escales) { const x = raisonEscale(monde, t, monde.tribus[k]); if (x) return x; }
  const p = portPour(monde, t, escales);
  if (!p) return 'Aucun chemin sur l’eau ne va jusque-là.';
  return p.tour.km > KM_MAX ? `Trop long : ${Math.round(p.tour.km)} km, et ${KM_MAX} au plus.` : null;
}
/** Un navire qui attend au port part aussitôt ; sinon il faut le bâtir. */
export function raisonNavire(t) {
  if (t.village.libres > 0) return null;
  for (const [x, q] of Object.entries(COUT_NAVIRE)) if (reserves(t, x) < q) return `Il manque ${Math.ceil(q - reserves(t, x))} ${x === 'bois' ? 'de bois' : 'vivres'} pour un navire.`;
  return null;
}
export function raisonAjout(monde, t, l) {
  if (!l || l.fermee != null) return 'Cette ligne est fermée.';
  if (l.navires >= NAVIRES_MAX) return `Pas plus de ${NAVIRES_MAX} navires par ligne.`;
  return raisonNavire(t);
}
/** Ce que donnerait une ligne avant de l'ouvrir : { p, tour }, ou null. */
export const projet = (monde, t, escales) => (escales.length ? portPour(monde, t, escales) : null);
/** Les voisines que l'on peut atteindre depuis ce port ou, à défaut, depuis n'importe lequel : [{ o, k, km }]. */
export function joignables(monde, t, ports = grandsPorts(t)) {
  const l = [];
  monde.tribus.forEach((o, k) => {
    if (o === t || o.disparue || !o.village || t.contacts?.[o.id]?.rencontree == null) return;
    const km = Math.min(...ports.map((b) => { const x = boucle(monde, t, b, [k]); return x ? x.km / 2 : Infinity; }));
    if (km < Infinity) l.push({ o, k, km });
  });
  return l.sort((a, b) => a.km - b.km);
}
/** Combien de voisines l'eau que l'on trouve ici permet d'atteindre. */
export function ouvertureDe(monde, t, c, r = 1.5) {
  const eaux = eauxPres(monde, c, r);
  return monde.tribus.filter((o) => o !== t && !o.disparue && o.village && t.contacts?.[o.id]?.rencontree != null && [...eauxPres(monde, caseCamp(monde, o))].some((b) => eaux.has(b))).length;
}

/** Pourquoi ce ponton ne peut pas devenir un grand port, ou null (le prix et l'âge se vérifient comme pour tout agrandissement). */
export function raisonPort(monde, t, b) {
  if (t.village.batiments.filter(estPort).length >= PORTS_MAX) return `Pas plus de ${PORTS_MAX} grands ports.`;
  return ouvertureDe(monde, t, b.c) ? null : 'Cette eau ne mène chez personne que nous connaissions : essaie un ponton sur une autre rive.';
}

function prendreNavire(t) {
  const v = t.village;
  if (v.libres > 0) { v.libres -= 1; return true; }
  mouvoir(t, COUT_NAVIRE, -1);
  return false;
}
function rendreNavire(t, libre) {
  if (libre) t.village.libres += 1;
  else mouvoir(t, COUT_NAVIRE, 1);
}
export function appliquerCite(monde, t, a) {
  const v = t.village;
  const tour = monde.survie.tour;
  if (a.k === 'n') {
    if (!Array.isArray(a.s) || raisonLigne(monde, t, a.s)) return false;
    const { p } = portPour(monde, t, a.s);
    v.lignes.push({ p, s: [...a.s], navires: 1, voyages: 0, tour, libre: prendreNavire(t) });
    return true;
  }
  const l = v.lignes?.[a.l];
  if (a.k === 'i') {
    if (!l || l.fermee != null || l.tour === tour || l.ajouts?.some((x) => x.tour === tour)) return false;
    l.fermee = tour;
    v.libres += l.navires;
    return true;
  }
  if (a.k === 'o') {
    if (!avecCites(monde) || raisonAjout(monde, t, l)) return false;
    (l.ajouts ??= []).push({ tour, libre: prendreNavire(t) });
    l.navires += 1;
    return true;
  }
  if (a.k === 'j') { // d'abord des vivres, ou comme avant
    if (!l || l.fermee != null) return false;
    if (l.manger) delete l.manger; else l.manger = true;
    return true;
  }
  return false;
}
export function annulerCite(monde, t, a) {
  const v = t.village;
  const tour = monde.survie.tour;
  if (a.k === 'n') {
    const i = v.lignes.findLastIndex((l) => l.tour === tour && l.s.join() === a.s.join());
    if (i < 0) return;
    const [l] = v.lignes.splice(i, 1);
    rendreNavire(t, l.libre);
    return;
  }
  const l = v.lignes?.[a.l];
  if (!l) return;
  if (a.k === 'i' && l.fermee === tour) {
    delete l.fermee;
    v.libres -= l.navires;
  } else if (a.k === 'o' && l.ajouts?.at(-1)?.tour === tour) {
    rendreNavire(t, l.ajouts.pop().libre);
    if (!l.ajouts.length) delete l.ajouts;
    l.navires -= 1;
  } else if (a.k === 'j') {
    if (l.manger) delete l.manger; else l.manger = true;
  }
}

// ── Ce que rapporte une escale ──────────────────────────────────────────────
/** Ce que l'on peut donner en paiement, au-dessus de ce que l'on garde pour soi : { x, valeur }. */
function surplus(t, saufs, rentre = {}, gardes = GARDE) {
  let mieux = null;
  for (const x of ['bois', 'pierre', 'vivres', ...Object.values(METIERS).map((m) => m.bien)]) {
    if (saufs.has(x)) continue;
    const valeur = (reserves(t, x) + (rentre[x] ?? 0) - (gardes[x] ?? garde(t, x))) * VALEUR[x];
    if (valeur > (mieux?.valeur ?? 0)) mieux = { x, valeur };
  }
  return mieux;
}
/** L'échange d'une saison avec l'escale `o` : { recoit, donne }, vide si l'on n'a rien en trop. `n` : les passages ; `manger` : on veut d'abord des vivres. */
export function commerce(monde, t, o, n, km, rentre = {}, manger = false) {
  const metier = avecMetiers(monde) ? METIERS[o.village.metier]?.bien : null;
  // Ses objets, tant qu'ils nous servent ; sinon des vivres.
  const recu = metier && !manger && enReserve(t.village, metier) + (rentre[metier] ?? 0) < usureBiens(t) * 4 ? metier : 'vivres';
  const valeur = VENTE[o.village.cite?.rang ?? 0] * borne(n / PLEIN, 0.25, 1) * (1 + Math.min(0.5, km / 300)) * (denree(t, 'nacre') ? NACRE : 1);
  const s = surplus(t, new Set([recu]), rentre, manger ? GARDE_FAIM : GARDE);
  const part = s ? Math.min(1, s.valeur / (valeur * MARGE)) : 0;
  const q = Math.round((valeur * part) / VALEUR[recu]);
  if (part < 0.3 || q < 1) return { recoit: {}, donne: {} };
  return { recoit: { [recu]: q }, donne: { [s.x]: Math.max(1, Math.round((valeur * part * MARGE) / VALEUR[s.x])) } };
}

/**
 * Ce que nos lignes échangeront cette saison, sans rien changer : { recoit, donne, place }. `rentre` : ce que les bandes rapportent d'ici là ;
 * `manger(l)` : ce que l'on demanderait à chaque ligne ; `place` : les vivres qu'elles rapporteraient de plus si l'on avait de quoi payer.
 */
export function recettes(monde, t, saison, rentre = {}, manger = (l) => l.manger) {
  const r = { ...rentre };
  const e = { recoit: {}, donne: {}, place: 0 };
  for (const l of t.village?.lignes ?? []) {
    if (l.fermee != null) continue;
    const tour = tourDe(monde, t, l);
    if (!tour || !sert(portDe(t, l)) || !enService(monde, t, portDe(t, l))) continue;
    const n = passages(monde, t, tour.km, l.navires, saison);
    l.s.forEach((k, i) => {
      const o = monde.tribus[k];
      if (raisonEscale(monde, t, o)) return;
      const x = commerce(monde, t, o, n, tour.etapes[i].km, r, manger(l));
      if (manger(l)) e.place += commerce(monde, t, o, n, tour.etapes[i].km, { bois: 1e6 }, true).recoit.vivres - (x.recoit.vivres ?? 0);
      for (const [b, q] of Object.entries(x.donne)) { r[b] = (r[b] ?? 0) - q; e.donne[b] = (e.donne[b] ?? 0) + q; }
      for (const [b, q] of Object.entries(x.recoit)) { if (b !== 'vivres') r[b] = (r[b] ?? 0) + q; e.recoit[b] = (e.recoit[b] ?? 0) + q; }
    });
  }
  return e;
}

// ── La fin de la saison ─────────────────────────────────────────────────────
/** Les navires du joueur font leur saison, les escales grandissent. `rentre` : bois et pierre de la saison, diminués de ce qu'ils emportent. */
export function naviguerLignes(monde, t, saison, rentre, evts) {
  const v = t.village;
  if (!v.cite) return;
  const tour = monde.survie.tour - 1; // la saison qui vient de finir
  const avant = v.denrees;
  const recues = new Map(); // denrée → tribu
  const visites = new Map(); // tribu → passages
  // Une caravane sur une route pavée apporte elle aussi la denrée du pays.
  for (const e of v.echanges ?? []) if (e.tour === tour && e.caravane && e.moyen === 'route') visites.set(e.o, 1);
  v.lignes = v.lignes.filter((l) => l.fermee == null);
  for (const l of v.lignes) {
    const tour2 = tourDe(monde, t, l);
    l.dernier = { tour, recoit: {}, donne: {}, sauts: [] };
    if (!tour2 || !sert(portDe(t, l)) || !enService(monde, t, portDe(t, l))) {
      const loin = tour2 ? [] : escalesPerdues(monde, t, l);
      if (loin.length && !l.attend) evts.push({ genre: 'cite', danger: true, titre: 'Une ligne arrêtée', texte: `La ${minuscule(loin[0].nom)} a ${loin[0].disparue ? 'disparu' : 'levé le camp, loin de l’eau'} : nos navires restent au port. Ferme cette ligne, et ils en serviront une autre.` });
      l.attend = 'le port ne sert plus';
      continue;
    }
    delete l.attend;
    const n = passages(monde, t, tour2.km, l.navires, saison);
    if (!l.voyages) for (const e of tour2.etapes) e.cases.forEach((c, i) => { if (i % 3 === 0) reveler(monde, t, c % monde.N, (c / monde.N) | 0, 3); });
    l.voyages += 1;
    l.s.forEach((k, i) => {
      const o = monde.tribus[k];
      const non = raisonEscale(monde, t, o);
      if (non) { l.dernier.sauts.push(k); if (l.sauts?.[k] == null) evts.push({ genre: 'cite', danger: true, titre: 'Une escale fermée', texte: `Nos navires passent au large de la ${minuscule(o.nom)}. ${non}` }); (l.sauts ??= {})[k] = tour; return; }
      if (l.sauts) delete l.sauts[k];
      visites.set(k, (visites.get(k) ?? 0) + n);
      const { recoit, donne } = commerce(monde, t, o, n, tour2.etapes[i].km, rentre, l.manger);
      mouvoir(t, donne, -1);
      for (const x of ['bois', 'pierre']) if (v[x] < 0) { rentre[x] += v[x]; v[x] = 0; }
      mouvoir(o, donne, 1);
      mouvoir(t, recoit, 1);
      for (const [x, q] of Object.entries(recoit)) l.dernier.recoit[x] = (l.dernier.recoit[x] ?? 0) + q;
      for (const [x, q] of Object.entries(donne)) l.dernier.donne[x] = (l.dernier.donne[x] ?? 0) + q;
    });
    if (l.voyages === 1 && Object.keys(l.dernier.recoit).length) evts.push({ genre: 'cite', titre: 'Le premier navire est rentré', texte: `Il rapporte ${direLot(l.dernier.recoit)}.`, c: portDe(t, l).c });
  }
  v.reliees = [];
  for (const [k, n] of visites) {
    const o = monde.tribus[k];
    if (!o.village?.cite) continue;
    v.reliees.push(k);
    if (o.village.cite.denree && n >= 0.5) recues.set(o.village.cite.denree, o);
    t.relations[o.id] = borne(conf(t, o) + 1, -100, 100);
    o.relations[t.id] = borne(conf(o, t) + 1, -100, 100);
    enrichir(monde, o, 2 + Math.min(8, 2 * n), evts, t);
  }
  // Ce qui n'arrive plus dure encore une saison.
  for (const x of recues.keys()) (v.arrivages ??= {})[x] = tour;
  v.denrees = Object.keys(v.arrivages ?? {}).filter((x) => v.arrivages[x] >= tour - 1).sort();
  for (const [x, o] of recues) if (!v.vues?.includes(x)) { (v.vues ??= []).push(x); evts.push({ genre: 'cite', titre: `${DENREES[x].nom} !`, texte: `Venu${/s$/.test(DENREES[x].nom) ? 's' : ''} de chez la ${minuscule(o.nom)}. ${DENREES[x].effet}` }); }
  const perdues = avant.filter((x) => !v.denrees.includes(x));
  if (perdues.length) evts.push({ genre: 'cite', danger: true, titre: 'Des denrées manquent', texte: `Plus rien n’arrive : ${perdues.map((x) => DENREES[x].nom.toLowerCase()).join(', ')}.` });
  caboter(monde, t, evts);
}
/** Les ports des voisines commercent entre eux : on voit leurs voiles, et ils grandissent un peu. */
function caboter(monde, t, evts) {
  const ports = monde.tribus.filter((o) => o !== t && !o.disparue && o.village?.cite?.rang >= 1 && o.village.batiments.some(estPort));
  const l = [];
  for (const a of ports) {
    let mieux = null;
    for (const o of ports) {
      if (o === a || conf(a, o) < 0 || conf(o, a) < 0 || enGuerre(monde, a, o)) continue;
      const x = boucle(monde, a, a.village.batiments.find(estPort), [monde.tribus.indexOf(o)]);
      if (x && (!mieux || x.km < mieux.km)) mieux = { o, km: x.km };
    }
    if (!mieux) continue;
    const paire = [monde.tribus.indexOf(a), monde.tribus.indexOf(mieux.o)].sort((x, y) => x - y);
    if (!l.some((x) => x.join() === paire.join())) l.push(paire);
  }
  monde.cabotage = l;
  for (const k of new Set(l.flat())) enrichir(monde, monde.tribus[k], allies(t, monde.tribus[k]) ? 2 : 1, evts, t);
}
function enrichir(monde, o, essor, evts, joueur) {
  const c = o.village.cite;
  c.essor += essor;
  elever(monde, o);
  const suivant = RANGS[c.rang + 1];
  if (!suivant || c.essor < suivant.essor) return;
  c.rang += 1;
  if (c.rang === 3) joueur.village.nees = (joueur.village.nees ?? 0) + 1;
  const ici = caseCamp(monde, o);
  if (c.rang === 1) batirQuai(monde, o, joueur);
  if (c.rang >= 2) {
    o.village.age = Math.max(o.village.age, c.rang + 2);
    o.population += c.rang === 2 ? 12 : 18;
  }
  const la = `La ${minuscule(o.nom)}`;
  evts.push([null,
    { genre: 'cite', titre: 'Un port en face', texte: `${la} bâtit un quai pour nos navires.`, c: ici },
    { genre: 'cite', titre: `La ${minuscule(nomCite(o))}`, texte: 'Nos navires l’ont fait grandir : ses huttes deviennent des maisons.', c: ici },
    { genre: 'cite', titre: `La ${minuscule(nomCite(o))}`, texte: 'Une grande cité est née sur nos lignes. Ses marchandises valent bien plus.', c: ici }][c.rang]);
}
/** Autour du feu, les huttes d'une ville deviennent des maisons ; celles d'une cité prennent un étage. Deux par saison. */
function elever(monde, o) {
  const { rang } = o.village.cite;
  if (rang < 2) return;
  const ici = caseCamp(monde, o);
  const huttes = o.village.batiments.filter((b) => b.type === 'hutte' && b.reste === 0).sort((a, b) => distance(monde, a.c, ici) - distance(monde, b.c, ici) || a.c - b.c);
  const voulu = (i) => (i < huttes.length * 0.6 ? rang - 1 : rang - 2);
  huttes.filter((b, i) => (b.etage ?? 0) < voulu(i)).slice(0, 2).forEach((b) => { b.etage = (b.etage ?? 0) + 1; b.leve = monde.survie.tour; });
}
function batirQuai(monde, o, joueur) {
  const eaux = eauxPres(monde, caseCamp(monde, joueur), 14);
  const eau = [...eauxPres(monde, caseCamp(monde, o))].find((b) => eaux.has(b));
  const quai = eau === undefined ? -1 : quaiDe(monde, o, eau);
  if (quai < 0 || o.village.batiments.some(estPort)) return;
  const touche = (c) => rives(monde, c, 1.5).some((x) => bassin(monde, x) === eau);
  const proche = (l) => l.sort((a, b) => distance(monde, a.c, quai) - distance(monde, b.c, quai) || a.c - b.c)[0];
  // Un ponton qui donne sur la bonne eau, sinon un nouveau.
  const b = proche(o.village.batiments.filter((x) => x.type === 'ponton' && sert(x) && touche(x.c)));
  if (b) { b.niveau = 1; return; }
  const c = proche(casesPossibles(monde, o, 'ponton').filter(touche).map((x) => ({ c: x })))?.c;
  if (c !== undefined) o.village.batiments.push({ type: 'ponton', c, reste: 0, niveau: 1, tour: monde.survie.tour - 1 });
}
/** Ce que le commerce ajoute à une saison du village : { apport, gate, moral }. */
export function effetsCite(t) {
  const c = t.village?.cite;
  if (!c) return null;
  return {
    apport: (t.joueur ? 0 : c.rang * 0.07 * t.population) + (denree(t, 'poisson') ? POISSON * t.population : 0),
    gate: denree(t, 'sel') ? 0.75 : 1,
    moral: (denree(t, 'miel') ? 2 : 0) + raretes(t),
  };
}
const raretes = (t) => (t.village.denrees ?? []).filter((x) => DENREES[x].region).length;
/** Le renom que valent les denrées, chaque saison. */
export const renomCite = (t) => (t.village?.denrees ? (denree(t, 'fourrures') ? 2 : 0) + raretes(t) : 0);

export function objectifsCite(t, but) {
  const v = t.village;
  return [...(v.cite.mer ? [but('Ouvrir un grand port', grandsPorts(t).length, 1)] : []), but('Recevoir des denrées', (v.denrees ?? []).length, 3),
    but('Voir de belles demeures', v.batiments.filter((b) => b.type === 'hutte' && b.reste === 0 && (b.etage ?? 0) > 2).length, 8),
    but('Faire naître une cité', v.nees ?? 0, 1), but('Être nombreux', t.population, 330, 'gens')];
}
