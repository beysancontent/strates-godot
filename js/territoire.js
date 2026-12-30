// territoire.js — Les terres de chaque tribu, et là où elles se touchent. Aucun affichage : simulable seul.
//
// Une tribu tient les terres qui entourent son camp, et chaque chose bâtie en tient un peu plus : une tour ou un hameau vont
// loin, une route étire les terres le long d'elle. Une rivière, une pente ou l'eau freinent : la frontière s'y pose d'elle-même.
// Entre deux tribus, la case est à celle dont l'influence y est la plus forte. Rien n'est tiré au sort.
//
// Les terres se comptent à l'ouverture de la saison et ne bougent plus jusqu'à la suivante : `monde.pays`
//   { tour, a: Int16Array (rang de la tribu, −1 : personne), km2: { rang: cases }, contacts: { rang: { rang: km } } }.
// Un bâtiment posé chez une autre tribu garde `chez` : elle ne l'oublie pas, même si la frontière recule.
// Ces règles valent pour toutes les parties, anciennes comprises : pas de champ de sauvegarde.

import { PORTEE_POSTE } from './repaire.js';

export const avecTerritoire = (monde) => monde.pays != null;
/** Jusqu'où l'on tient, en km de marche facile, autour du camp puis de chaque chose bâtie. */
export const PORTEE_CAMP = 11;
export const PORTEE_AGE = 2.5;
export const PORTEES = { tour: 8, hameau: 9, rempart: 6, porte: 8, maison: 6, pont: 5, ponton: 5, phare: 7, sanctuaire: 6, colosse: 7, arbre: 6, geant: 6, cairn: 7, mat: 7 };
const PORTEE_BATI = 4;
const PORTEE_ROUTE = 3;
export const CONTACT = 3;            // km de frontière commune à partir desquels deux terres se touchent pour de bon
export const LONGUE = 14;            // … et à partir desquels cela pèse deux fois plus
const PRES = 3;                      // km : travailler ou bâtir aussi près de la frontière agace déjà un peu
const PASSAGE = { riviere: 3, eau: 0.9, pente: 9 };
const TROU = 60;                     // km² : un vide plus petit, au milieu de nos terres, est à nous
const SANS_TERRE = new Set(['bateau', 'eclaireur', 'parti']);
const SAISONS = ['printemps', 'été', 'automne', 'hiver'];

const caseCamp = (m, t) => t.position.y * m.N + t.position.x;
const rencontree = (t, o) => t.contacts?.[o.id]?.rencontree != null;
export const porteeDe = (type) => (SANS_TERRE.has(type) ? 0 : PORTEES[type] ?? PORTEE_BATI);

/** Ce qui tient des terres : [{ c, r, k }]. */
function sources(monde, plus) {
  const l = [];
  monde.tribus.forEach((t, k) => {
    if (t.disparue) return;
    const v = t.village;
    l.push({ c: caseCamp(monde, t), r: PORTEE_CAMP + PORTEE_AGE * (v?.age ?? 0), k });
    for (const b of v?.batiments ?? []) if (b.reste === 0 && b.abime == null && porteeDe(b.type)) l.push({ c: b.c, r: porteeDe(b.type), k });
    for (const c of v?.bordees ?? []) l.push({ c, r: PORTEE_ROUTE, k });
  });
  // Le repaire que l'on a pris est à nous (repaire.js).
  if (monde.poste) { const k = monde.tribus.findIndex((t) => t.joueur && !t.disparue); if (k >= 0) l.push({ c: monde.poste.c, r: PORTEE_POSTE, k }); }
  if (plus) l.push(plus);
  return l;
}

/** Les terres de tous, à cet instant. `plus` : une source de plus, pour voir ce qu'elle changerait. */
export function compterTerres(monde, plus = null) {
  const { N } = monde;
  const a = new Int16Array(N * N).fill(-1);
  // Un tas : la plus forte influence d'abord ; à égalité, la première arrivée.
  const tas = [];
  let rang = 0;
  const avant = (p, q) => p[0] > q[0] || (p[0] === q[0] && p[1] < q[1]);
  const mettre = (f, c, k, r) => {
    const x = [f, rang++, c, k, r];
    let i = tas.push(x) - 1;
    while (i) { const j = (i - 1) >> 1; if (!avant(x, tas[j])) break; tas[i] = tas[j]; i = j; }
    tas[i] = x;
  };
  const oter = () => {
    const tete = tas[0];
    const x = tas.pop();
    if (tas.length) {
      let i = 0;
      for (;;) {
        let j = 2 * i + 1;
        if (j >= tas.length) break;
        if (j + 1 < tas.length && avant(tas[j + 1], tas[j])) j++;
        if (!avant(tas[j], x)) break;
        tas[i] = tas[j];
        i = j;
      }
      tas[i] = x;
    }
    return tete;
  };
  for (const s of sources(monde, plus)) mettre(1, s.c, s.k, s.r);
  // La meilleure influence proposée à chaque case : inutile d'y revenir avec moins.
  const vue = new Float32Array(N * N);
  while (tas.length) {
    const [f, , c, k, r] = oter();
    if (a[c] >= 0) continue;
    a[c] = k;
    const x = c % N;
    const y = (c / N) | 0;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      if ((!dx && !dy) || x + dx < 0 || y + dy < 0 || x + dx >= N || y + dy >= N) continue;
      const d = c + dy * N + dx;
      if (a[d] >= 0) continue;
      const eau = monde.ocean[d] || monde.lacId[d] >= 0;
      const cout = (dx && dy ? 1.4142 : 1) * (1 + (eau ? PASSAGE.eau : Math.min(2, Math.max(0, monde.pente[d] - 0.08) * PASSAGE.pente))) + (monde.riviere[d] && !monde.riviere[c] ? PASSAGE.riviere : 0);
      const g = f - cout / r;
      if (g > 0 && g > vue[d]) { vue[d] = g; mettre(g, d, k, r); }
    }
  }
  boucher(a, N);
  const km2 = {};
  const contacts = {};
  for (let c = 0; c < N * N; c++) {
    const k = a[c];
    if (k < 0) continue;
    km2[k] = (km2[k] ?? 0) + 1;
    for (const d of [c % N < N - 1 ? c + 1 : -1, c + N < N * N ? c + N : -1]) {
      const o = d < 0 ? -1 : a[d];
      if (o < 0 || o === k) continue;
      (contacts[k] ??= {})[o] = (contacts[k][o] ?? 0) + 1;
      (contacts[o] ??= {})[k] = (contacts[o][k] ?? 0) + 1;
    }
  }
  return { tour: monde.survie.tour, a, km2, contacts };
}

/** Un petit coin que personne ne tient, tout entouré par une seule tribu, est à elle. */
function boucher(a, N) {
  const vues = new Uint8Array(N * N);
  for (let c = 0; c < N * N; c++) {
    if (a[c] >= 0 || vues[c]) continue;
    const coin = [c];
    vues[c] = 1;
    let autour = -1; // −2 : le bord de la carte, ou plusieurs tribus
    for (let i = 0; i < coin.length; i++) {
      const q = coin[i];
      const x = q % N;
      for (const d of [x ? q - 1 : -1, x < N - 1 ? q + 1 : -1, q - N, q + N < N * N ? q + N : -1]) {
        if (d < 0) { autour = -2; continue; }
        if (a[d] >= 0) { autour = autour === -1 || autour === a[d] ? a[d] : -2; continue; }
        if (!vues[d]) { vues[d] = 1; coin.push(d); }
      }
    }
    if (autour >= 0 && coin.length <= TROU) for (const q of coin) a[q] = autour;
  }
}

/** À l'ouverture d'une saison : on se souvient de ceux qui ont bâti chez les autres, puis on refait les frontières. */
export function ouvrirTerritoire(monde) {
  const { pays } = monde;
  if (pays) monde.tribus.forEach((t, k) => {
    for (const b of t.village?.batiments ?? []) {
      if (b.tour !== monde.survie.tour - 1 || b.chez != null || SANS_TERRE.has(b.type)) continue;
      const o = pays.a[b.c];
      if (o >= 0 && o !== k) b.chez = o;
    }
  });
  monde.pays = compterTerres(monde);
}

/** Le rang de la tribu à qui est cette case, ou −1. */
export const maitre = (monde, c) => (c >= 0 ? monde.pays?.a[c] ?? -1 : -1);
export const chezElle = (monde, t, c) => maitre(monde, c) >= 0 && monde.tribus[maitre(monde, c)] === t;
/** Cette case est-elle tout contre les terres de `t`, sans être à elle ? */
export function contre(monde, t, c) {
  const { N } = monde;
  if (c < 0 || !monde.pays || chezElle(monde, t, c)) return false;
  for (let dy = -PRES; dy <= PRES; dy++) for (let dx = -PRES; dx <= PRES; dx++) {
    const [x, y] = [(c % N) + dx, ((c / N) | 0) + dy];
    if (dx * dx + dy * dy <= PRES * PRES && x >= 0 && y >= 0 && x < N && y < N && chezElle(monde, t, y * N + x)) return true;
  }
  return false;
}
/** Combien de km de frontière ces deux tribus partagent. */
export const frontiere = (monde, t, o) => monde.pays?.contacts[monde.tribus.indexOf(t)]?.[monde.tribus.indexOf(o)] ?? 0;
export const seTouchent = (monde, t, o) => frontiere(monde, t, o) >= CONTACT;
export const etendue = (monde, t) => monde.pays?.km2[monde.tribus.indexOf(t)] ?? 0;

/** Les cases de `t` qui touchent `o`. */
export function casesFrontiere(monde, t, o) {
  const { N, pays } = monde;
  const [k, j] = [monde.tribus.indexOf(t), monde.tribus.indexOf(o)];
  const l = [];
  if (!pays) return l;
  for (let c = 0; c < N * N; c++) {
    if (pays.a[c] !== k) continue;
    if ((c % N && pays.a[c - 1] === j) || (c % N < N - 1 && pays.a[c + 1] === j) || pays.a[c - N] === j || pays.a[c + N] === j) l.push(c);
  }
  return l;
}
/** Le milieu de cette frontière, pour y mener le regard, ou −1. */
export function milieuFrontiere(monde, t, o) {
  const l = casesFrontiere(monde, t, o);
  if (!l.length) return -1;
  const { N } = monde;
  const x = l.reduce((s, c) => s + (c % N), 0) / l.length;
  const y = l.reduce((s, c) => s + ((c / N) | 0), 0) / l.length;
  const d = (c) => (c % N - x) ** 2 + (((c / N) | 0) - y) ** 2;
  return l.reduce((m, c) => (d(c) < d(m) ? c : m));
}

/** Ce que donnerait ce bâtiment ici : { pays, km2 gagnés, touche: [tribus que l'on se mettrait à toucher] }. */
export function siBati(monde, t, type, c) {
  const k = monde.tribus.indexOf(t);
  const r = porteeDe(type);
  if (!monde.pays || !r) return null;
  const pays = compterTerres(monde, { c, r, k });
  const touche = monde.tribus.filter((o, j) => (pays.contacts[k]?.[j] ?? 0) >= CONTACT && !seTouchent(monde, t, o));
  return { pays, km2: (pays.km2[k] ?? 0) - compterTerresDe(monde, k), touche };
}
/** Nos terres si la saison s'arrêtait là, bâtiments déjà achevés compris. */
const compterTerresDe = (monde, k) => compterTerres(monde).km2[k] ?? 0;

/**
 * Le tour des terres de la tribu de rang `k` : des boucles de points [x, y] en cases, adoucies. `vu(c)` : ce que l'on connaît.
 * Chaque point porte aussi la tribu d'en face (−1 : personne).
 */
export function contours(monde, pays, k) {
  const { N } = monde;
  const { a } = pays;
  const est = (x, y) => x >= 0 && y >= 0 && x < N && y < N && a[y * N + x] === k;
  const qui = (x, y) => (x >= 0 && y >= 0 && x < N && y < N ? a[y * N + x] : -1);
  // Les bords des cases, la terre toujours à droite : de coin en coin, ils se suivent.
  const suite = new Map();
  const bord = (x0, y0, x1, y1, autre, c) => { const cle = y0 * (N + 1) + x0; if (!suite.has(cle)) suite.set(cle, []); suite.get(cle).push({ x0, y0, x1, y1, autre, c }); };
  for (let c = 0; c < N * N; c++) {
    if (a[c] !== k) continue;
    const x = c % N;
    const y = (c / N) | 0;
    if (!est(x, y - 1)) bord(x, y, x + 1, y, qui(x, y - 1), c);
    if (!est(x + 1, y)) bord(x + 1, y, x + 1, y + 1, qui(x + 1, y), c);
    if (!est(x, y + 1)) bord(x + 1, y + 1, x, y + 1, qui(x, y + 1), c);
    if (!est(x - 1, y)) bord(x, y + 1, x, y, qui(x - 1, y), c);
  }
  const boucles = [];
  for (const depart of suite.values()) while (depart.length) {
    const l = [];
    let e = depart.pop();
    const [xd, yd] = [e.x0, e.y0];
    for (;;) {
      l.push({ x: (e.x0 + e.x1) / 2, y: (e.y0 + e.y1) / 2, autre: e.autre, c: e.c });
      if (e.x1 === xd && e.y1 === yd) break;
      const ici = suite.get(e.y1 * (N + 1) + e.x1);
      // Deux coins qui se touchent : on tourne du côté de la terre que l'on suit.
      const i = Math.max(0, ici.findIndex((q) => q.c === e.c));
      e = ici.splice(i, 1)[0];
    }
    if (l.length < 12) continue; // un trou ou une miette : la carte reste claire
    let p = l;
    for (let tour = 0; tour < 5; tour++) p = p.map((q, i) => { const [u, v] = [p[(i + p.length - 1) % p.length], p[(i + 1) % p.length]]; return { ...q, x: (u.x + 2 * q.x + v.x) / 4, y: (u.y + 2 * q.y + v.y) / 4 }; });
    boucles.push(p);
  }
  return boucles;
}

/** La saison finie : on dit au joueur, une seule fois par tribu, que ses terres en touchent d'autres. */
export function apresTerritoire(monde, bilans) {
  if (!avecTerritoire(monde)) return;
  const tour = monde.survie.tour - 1;
  const t = monde.tribus.find((x) => x.joueur);
  const v = t?.village;
  if (!v || t.disparue) return;
  const evts = bilans.find((b) => b.tribu === t)?.village?.evts;
  const dit = (v.voisinage ??= {});
  for (const o of monde.tribus) {
    if (o === t || o.disparue || dit[o.id] != null || !rencontree(t, o) || !seTouchent(monde, t, o)) continue;
    dit[o.id] = tour;
    const titre = 'Nos terres se touchent';
    const texte = `Entre nous et la ${o.nom.charAt(0).toLowerCase()}${o.nom.slice(1)}, il n’y a plus de terre libre. ${v.pactes?.[o.id] ? 'Nous sommes alliées : la frontière est calme.' : 'Récolter ou bâtir de l’autre côté la fâcherait.'}`;
    evts?.push({ genre: 'terres', titre, texte, c: milieuFrontiere(monde, t, o) });
    t.journal?.push({ tour, quand: `${SAISONS[tour % 4]}, an ${Math.floor(tour / 4) + 1}`, texte: `${titre} : ${texte}`, type: 'autres' });
  }
}
