// routes.js — Les passages : ils s'usent en sentiers puis en pistes, et l'on en pave des routes.
// Sans Three.js ni autre module : survie.js, village.js et metiers.js s'en servent tous les trois.
//
// `survie.routes` : { aretes: Map(passage → saison où on l'a pavé), tour, pistes, caches }.
// Tout ce qui compte pour une saison est figé à son ouverture (`ouvrirRoutes`) : une prévision et la vraie saison
// voient le même réseau, et une route pavée cette saison sert à partir de la suivante.

/** Les passages s'usent et les routes se pavent à partir de la saison `monde.routes`. */
export const avecRoutes = (monde) => monde.routes != null && (monde.survie?.tour ?? 0) >= monde.routes;

export const USURE_SENTIER = 0.5;
const USURE_PISTE = 4;               // comme SEUIL_PISTE dans survie.js
const PRES = 1.6;                    // km : on est « au bord » d'une route
export const GAIN_ROUTE = 0.15;      // ce qu'une route ajoute aux champs, aux enclos, aux ateliers, au bois et à la pierre
const PIERRE_KM = 1;                 // pierre par km, moitié moins là où une piste existe déjà
export const LONGUEUR_ROUTE = 60;    // effort au-delà duquel on ne cherche plus de tracé

export const cle = (a, b) => (a < b ? a * 65536 + b : b * 65536 + a);
const ecart = (m, a, b) => Math.hypot((a % m.N) - (b % m.N), ((a / m.N) | 0) - ((b / m.N) | 0));
const mouille = (m, c) => m.ocean[c] || m.lacId[c] >= 0 || (m.riviere[c] && !m.survie.gues.has(c));
const GLACIER_PENTE = 0.55;          // au-delà, on ne trace pas

/** Au début de chaque saison : le réseau tel qu'il servira jusqu'à la suivante. */
export function ouvrirRoutes(monde) {
  if (!avecRoutes(monde)) return;
  const s = monde.survie;
  const R = (s.routes ??= { aretes: new Map(), tour: 0, pistes: new Set(), cases: new Map(), liens: new Map() });
  R.tour = s.tour;
  R.liens = new Map();
  R.pistes = new Set();
  R.cases = new Map(); // case → 1 : sur une piste, 2 : sur une route
  for (const [k, u] of s.usure) if (u >= USURE_PISTE) R.pistes.add(k);
  for (const k of R.pistes) for (const c of [Math.floor(k / 65536), k % 65536]) R.cases.set(c, 1);
  for (const [k, tour] of R.aretes) if (tour < R.tour) for (const c of [Math.floor(k / 65536), k % 65536]) R.cases.set(c, 2);
}
/** Le passage est-il pavé (cette saison comprise) ? */
export const pavee = (monde, a, b) => Boolean(monde.survie.routes?.aretes.has(cle(a, b)));
/** 2 : une route passe par cette case ; 1 : une piste ; 0 : rien. */
export const voieSur = (monde, c) => (avecRoutes(monde) ? monde.survie.routes?.cases.get(c) ?? 0 : 0);

function* voisines(m, c) {
  const x0 = c % m.N;
  const y0 = (c / m.N) | 0;
  for (let dy = -1; dy <= 1; dy++) {
    for (let dx = -1; dx <= 1; dx++) {
      const x = x0 + dx;
      const y = y0 + dy;
      if ((dx || dy) && x >= 0 && y >= 0 && x < m.N && y < m.N) yield [y * m.N + x, dx && dy ? Math.SQRT2 : 1];
    }
  }
}
/**
 * Les chemins les moins pénibles depuis une case. `pas(a, b, km)` : l'effort du passage, ou Infinity.
 * `buts` : les seules cases qui comptent. Dès qu'elles sont toutes atteintes, on s'arrête : leurs chemins ne changeraient plus.
 */
export function chemins(monde, c0, limite, pas, buts = null) {
  const N = monde.N;
  const reste = buts ? new Set(buts) : null;
  const cout = new Map([[c0, 0]]);
  const prec = new Map();
  const tas = [[0, c0]];
  const monter = (x) => {
    let i = tas.push(x) - 1;
    while (i > 0) { const p = (i - 1) >> 1; if (tas[p][0] <= tas[i][0]) break; [tas[p], tas[i]] = [tas[i], tas[p]]; i = p; }
  };
  const prendre = () => {
    const haut = tas[0];
    const bas = tas.pop();
    if (tas.length) {
      tas[0] = bas;
      for (let i = 0; ;) {
        let m = i;
        for (const f of [2 * i + 1, 2 * i + 2]) if (f < tas.length && tas[f][0] < tas[m][0]) m = f;
        if (m === i) break;
        [tas[m], tas[i]] = [tas[i], tas[m]];
        i = m;
      }
    }
    return haut;
  };
  while (tas.length) {
    const [d, c] = prendre();
    if (d > cout.get(c) + 1e-9) continue;
    if (reste?.delete(c) && !reste.size) break;
    // Les huit voisines, dans le même ordre que `voisines` (écrit en clair : c'est ici que le jeu passe le plus de temps).
    const x0 = c % N;
    const y0 = (c / N) | 0;
    for (let dy = -1; dy <= 1; dy++) {
      const y = y0 + dy;
      if (y < 0 || y >= N) continue;
      for (let dx = -1; dx <= 1; dx++) {
        const x = x0 + dx;
        if ((!dx && !dy) || x < 0 || x >= N) continue;
        const v = y * N + x;
        const n = d + pas(c, v, dx && dy ? Math.SQRT2 : 1);
        if (n > limite || n >= (cout.get(v) ?? Infinity) - 1e-9) continue;
        cout.set(v, n);
        prec.set(v, c);
        monter([n, v]);
      }
    }
  }
  return { cout, prec, depart: c0 };
}
/** La suite des cases, du départ jusqu'à `c`. */
export function suivre(p, c) {
  const r = [];
  for (let x = c; x !== undefined; x = p.prec.get(x)) r.push(x);
  return r.reverse();
}

// ── Ce qui est relié au camp ────────────────────────────────────────────────
/** Les cases au bord d'une voie qui part de `c0` : 2 si la route y va de bout en bout, 1 si une piste prend le relais. */
function liens(monde, c0) {
  const R = monde.survie.routes;
  let l = R.liens.get(c0);
  if (l) return l;
  l = new Map();
  for (const [niveau, bon] of [[1, (k) => R.pistes.has(k) || R.aretes.get(k) < R.tour], [2, (k) => R.aretes.get(k) < R.tour]]) {
    const vues = new Set();
    let front = [];
    for (const [c] of R.cases) if (ecart(monde, c, c0) <= PRES) { vues.add(c); front.push(c); }
    while (front.length) {
      const suite = [];
      for (const c of front) for (const [v] of voisines(monde, c)) if (!vues.has(v) && bon(cle(c, v))) { vues.add(v); suite.push(v); }
      front = suite;
    }
    for (const c of vues) if (R.cases.get(c) >= niveau) { l.set(c, niveau); for (const [v] of voisines(monde, c)) l.set(v, Math.max(niveau, l.get(v) ?? 0)); }
  }
  R.liens.set(c0, l);
  return l;
}
/** 2 : relié au camp `c0` par une route ; 1 : par une piste ; 0 : non. */
export const lien = (monde, c0, c) => (avecRoutes(monde) && monde.survie.routes ? liens(monde, c0).get(c) ?? 0 : 0);
/** Les travaux de la saison comptés, ces deux endroits seront-ils reliés par une route ? */
export function serontRelies(monde, a, b) {
  const R = monde.survie.routes;
  if (!R?.aretes.size) return false;
  const vues = new Set();
  let front = [];
  for (const k of R.aretes.keys()) for (const c of [Math.floor(k / 65536), k % 65536]) if (!vues.has(c) && ecart(monde, c, a) <= PRES) { vues.add(c); front.push(c); }
  while (front.length) {
    const suite = [];
    for (const c of front) {
      if (ecart(monde, c, b) <= PRES) return true;
      for (const [v] of voisines(monde, c)) if (!vues.has(v) && R.aretes.has(cle(c, v))) { vues.add(v); suite.push(v); }
    }
    front = suite;
  }
  return false;
}
/** Ce que la marche coûte à une bande : `perte`, réduite de moitié par une piste et effacée par une route. */
export const perteDeMarche = (monde, c0, c, perte) => (perte > 0 && avecRoutes(monde) ? perte * [1, 0.5, 0][lien(monde, c0, c)] : perte);
export const primeRoute = (monde, c0, c) => (lien(monde, c0, c) === 2 ? 1 + GAIN_ROUTE : 1);

// ── Les passages s'usent ────────────────────────────────────────────────────
/** L'effort d'une marche ordinaire : on suit volontiers les pistes et les routes, on évite pentes et rivières. */
function marcher(monde, a, b, km) {
  if (monde.ocean[b] || monde.lacId[b] >= 0) return Infinity;
  if (pavee(monde, a, b)) return km * 0.35;
  const u = monde.survie.usure.get(cle(a, b)) ?? 0;
  return km * (1 + Math.min(2, monde.pente[b] * 4)) * (1 - 0.4 * Math.min(1, u / USURE_PISTE)) + (mouille(monde, b) ? 4 : 0);
}
/** Des gens passent du camp à chacun de ces endroits (`[case, poids]`) : le sol en garde la trace. */
export function user(monde, c0, buts, limite = 16) {
  if (!buts.length) return;
  const s = monde.survie;
  const p = chemins(monde, c0, limite, (a, b, km) => marcher(monde, a, b, km), buts.map(([c]) => c));
  for (const [c, poids] of buts) {
    if (!p.cout.has(c)) continue;
    const r = suivre(p, c);
    for (let k = 1; k < r.length; k++) {
      if (mouille(monde, r[k - 1]) || mouille(monde, r[k]) || pavee(monde, r[k - 1], r[k])) continue;
      const x = cle(r[k - 1], r[k]);
      s.usure.set(x, Math.min(20, (s.usure.get(x) ?? 0) + poids));
      s.usureCase[r[k]] += poids;
    }
  }
}

/** Par où les gens vont à pied du camp à ces endroits : une suite de cases pour chacun (pour les montrer sur la carte). */
export function trajets(monde, c0, buts, limite = 20) {
  const p = chemins(monde, c0, limite, (a, b, km) => (mouille(monde, b) ? Infinity : marcher(monde, a, b, km)), buts);
  return buts.filter((c) => p.cout.has(c) && c !== c0).map((c) => suivre(p, c));
}

/** D'un camp à l'autre, comme y vont les porteurs (ils passent les gués) ; null si c'est trop loin. */
export function cheminPorteurs(monde, a, b) {
  const p = chemins(monde, a, 90, (x, y, km) => marcher(monde, x, y, km), [b]);
  return p.cout.has(b) ? suivre(p, b) : null;
}

// ── Paver une route ─────────────────────────────────────────────────────────
/** Tous les tracés possibles depuis le camp `c0`, en terre connue. `occupee(c)` : un bâtiment est posé là. */
export function traces(monde, connu, c0, occupee = () => false) {
  const s = monde.survie;
  return chemins(monde, c0, LONGUEUR_ROUTE, (a, b, km) => {
    if (!connu[b] || mouille(monde, b) || monde.pente[b] > GLACIER_PENTE || occupee(b)) return Infinity;
    if (pavee(monde, a, b)) return km * 0.02;
    const u = s.usure.get(cle(a, b)) ?? 0;
    return km * (1 + Math.min(1.5, monde.pente[b] * 3)) * (u >= USURE_PISTE ? 0.5 : u >= USURE_SENTIER ? 0.8 : 1);
  });
}
/** Le tracé jusqu'à `c` (ou jusqu'à son bord, si un bâtiment l'occupe) : { cases, aretes, km, prix }, ou null. */
export function tracer(monde, p, c) {
  let but = p.cout.has(c) ? c : -1;
  if (but < 0) {
    let dMin = Infinity;
    for (const [v] of voisines(monde, c)) if ((p.cout.get(v) ?? Infinity) < dMin) { dMin = p.cout.get(v); but = v; }
  }
  if (but < 0) return null;
  const cases = suivre(p, but);
  const aretes = [];
  let km = 0;
  let prix = 0;
  for (let k = 1; k < cases.length; k++) {
    if (pavee(monde, cases[k - 1], cases[k])) continue;
    const x = cle(cases[k - 1], cases[k]);
    const l = ecart(monde, cases[k - 1], cases[k]);
    aretes.push(x);
    km += l;
    prix += l * PIERRE_KM * ((monde.survie.usure.get(x) ?? 0) >= USURE_PISTE ? 0.5 : 1);
  }
  return { cases, aretes, km, prix: Math.ceil(prix - 1e-6) };
}
/** Sur un tracé trop cher, la dernière case que l'on peut atteindre avec tant de pierre ; -1 si aucune. */
export function jusquOu(monde, trace, pierre) {
  let prix = 0;
  let fin = -1;
  for (let k = 1; k < trace.cases.length; k++) {
    const [a, b] = [trace.cases[k - 1], trace.cases[k]];
    if (!pavee(monde, a, b)) prix += ecart(monde, a, b) * PIERRE_KM * ((monde.survie.usure.get(cle(a, b)) ?? 0) >= USURE_PISTE ? 0.5 : 1);
    if (prix > pierre) break;
    if (prix > 0) fin = b;
  }
  return fin;
}
export function poserRoute(monde, aretes) { for (const x of aretes) monde.survie.routes.aretes.set(x, monde.survie.tour); }
export function oterRoute(monde, aretes) { for (const x of aretes) monde.survie.routes.aretes.delete(x); }
