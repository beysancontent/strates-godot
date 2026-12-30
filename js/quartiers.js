// quartiers.js — Des bâtiments qui vont ensemble et se touchent presque : un port, des cultures, des artisans, un cœur de village.
// Rien à cocher : le quartier naît quand il est bien placé. Un bâtiment n'appartient qu'à un seul quartier.
// Sans Three.js. Les rangs gardés (`centre`, `membres`) sont ceux de `village.batiments`.

import { lien } from './routes.js';

const ATELIERS = ['atelier', 'poterie', 'tissage'];
/**
 * `centre` : le bâtiment autour duquel il naît ; `besoin` : ce qu'il faut à moins de `rayon` km ;
 * `grand` : combien de bâtiments, reliés au camp par une route, en font un grand quartier ; `gain` : [petit, grand].
 */
export const QUARTIERS = {
  port: { nom: 'Port', centre: ['ponton'], rayon: 4.5, grand: 6, gain: [0.2, 0.35], couleur: 0x4f9fd0,
    besoin: [{ types: ['sechoir', 'reserve', 'grenier'], n: 1, un: 'séchoir ou réserve', des: 'séchoirs ou réserves' }, { types: ['hutte'], n: 2, un: 'hutte', des: 'huttes' }],
    effet: (g) => `+${g * 100} % de pêche pour les bateaux à moins de 6 km` },
  champs: { nom: 'Cultures', centre: ['reserve', 'grenier'], rayon: 5, grand: 6, gain: [0.2, 0.35], couleur: 0xd8b13c,
    besoin: [{ types: ['champ', 'enclos'], n: 3, un: 'champ ou enclos', des: 'champs ou enclos' }],
    effet: (g) => `+${g * 100} % de vivres de ses champs et de ses enclos` },
  artisans: { nom: 'Artisans', centre: ATELIERS, rayon: 4, grand: 5, gain: [0.25, 0.4], couleur: 0xc9663a,
    besoin: [{ types: ATELIERS, n: 1, un: 'autre atelier', des: 'autres ateliers' }, { types: ['hutte'], n: 1, un: 'hutte', des: 'huttes' }],
    effet: (g) => `+${g * 100} % d’objets de ses ateliers` },
  coeur: { nom: 'Cœur du village', centre: ['cercle'], rayon: 4.5, grand: 8, max: 1, gain: [2, 3], couleur: 0xb98ad6,
    besoin: [{ types: ['hutte'], n: 4, un: 'hutte', des: 'huttes' }], aussi: ['marche'],
    effet: (g) => `+${g} de moral et +${g - 1} de renom par saison` },
};
const NOMS = ['des Galets', 'du Vieux Saule', 'des Hérons', 'de l’Aube', 'des Trois Pierres', 'du Vent', 'des Roseaux', 'du Loup', 'des Braises', 'de la Source', 'des Corbeaux', 'du Grand Arbre'];
const PORTEE_PORT = 6;

const ecart = (m, a, b) => Math.hypot((a % m.N) - (b % m.N), ((a / m.N) | 0) - ((b / m.N) | 0));
const gainDe = (q) => QUARTIERS[q.type].gain[q.grand ? 1 : 0];
export const nomQuartier = (q) => (q.type === 'coeur' ? QUARTIERS.coeur.nom : `${QUARTIERS[q.type].nom} ${q.nom}`);
export const direGain = (q) => QUARTIERS[q.type].effet(gainDe(q));
export const quartierDe = (v, i) => v?.quartiers?.find((q) => q.centre === i || q.membres.includes(i)) ?? null;

/** Ce qu'un quartier ajoute à ce bâtiment (champ, enclos ou atelier) : un facteur. */
export function primeQuartier(v, b) {
  if (!v?.quartiers?.length || !b) return 1;
  const q = quartierDe(v, v.batiments.indexOf(b));
  if (!q) return 1;
  const sien = q.type === 'champs' ? b.type === 'champ' || b.type === 'enclos' : q.type === 'artisans' && ATELIERS.includes(b.type);
  return sien ? 1 + gainDe(q) : 1;
}
/** Un bateau à cet endroit pêche mieux si un port est proche. */
export function primePort(monde, v, c) {
  let g = 0;
  for (const q of v.quartiers ?? []) if (q.type === 'port' && ecart(monde, v.batiments[q.centre].c, c) <= PORTEE_PORT) g = Math.max(g, gainDe(q));
  return 1 + g;
}
export const coeurDuVillage = (v) => { const q = v.quartiers?.find((x) => x.type === 'coeur'); return q ? gainDe(q) : 0; };

const admet = (Q, type) => Q.besoin.some((x) => x.types.includes(type)) || Boolean(Q.aussi?.includes(type));
/**
 * Ce qu'il manque pour qu'un quartier de ce type naisse autour de `centre`, et avec quels bâtiments.
 * `libre(i)` : ce bâtiment peut en faire partie.
 */
function essayer(monde, bats, type, centre, libre) {
  const Q = QUARTIERS[type];
  const c0 = bats[centre].c;
  const pris = [];
  const manque = [];
  for (const x of Q.besoin) {
    const l = bats.map((b, i) => i).filter((i) => i !== centre && !pris.includes(i) && x.types.includes(bats[i].type) && libre(i) && ecart(monde, bats[i].c, c0) <= Q.rayon)
      .sort((i, j) => ecart(monde, bats[i].c, c0) - ecart(monde, bats[j].c, c0) || i - j).slice(0, x.n);
    pris.push(...l);
    if (l.length < x.n) manque.push({ n: x.n - l.length, x });
  }
  return { type, centre, membres: pris, manque, reste: manque.reduce((s, m) => s + m.n, 0) };
}
/** Un quartier prête volontiers ce qu'il a en plus de son besoin (sauf s'il est déjà grand). */
function prete(v, q, i) {
  if (q.centre === i || q.grand) return false;
  const x = QUARTIERS[q.type].besoin.find((y) => y.types.includes(v.batiments[i].type));
  return !x || q.membres.filter((k) => x.types.includes(v.batiments[k].type)).length > x.n;
}

/** À la fin de la saison : les quartiers grandissent, d'autres naissent. Renvoie ce qui vient d'arriver. */
export function formerQuartiers(monde, t, enService) {
  const v = t.village;
  const l = (v.quartiers ??= []);
  const nouvelles = [];
  const pret = (i) => { const b = v.batiments[i]; return b.reste === 0 && b.type !== 'parti' && enService(b); };
  // Un quartier abandonné (la tribu est partie vivre ailleurs) se défait.
  for (let k = l.length - 1; k >= 0; k--) if (!pret(l[k].centre)) l.splice(k, 1);
  // Ce que l'on a démonté n'en fait plus partie ; s'il manque quelque chose, le quartier se défait aussi.
  for (let k = l.length - 1; k >= 0; k--) {
    const q = l[k];
    const reste = q.membres.filter((i) => v.batiments[i].type !== 'parti');
    if (reste.length === q.membres.length) continue;
    q.membres = reste;
    if (QUARTIERS[q.type].besoin.some((x) => reste.filter((i) => x.types.includes(v.batiments[i].type)).length < x.n)) l.splice(k, 1);
  }
  const camp = t.position.y * monde.N + t.position.x;
  // Les nouveaux bâtiments rejoignent le quartier le plus proche qui les admet.
  v.batiments.forEach((b, i) => {
    if (!pret(i) || quartierDe(v, i)) return;
    let mieux = null;
    let dMin = Infinity;
    for (const q of l) {
      const d = ecart(monde, v.batiments[q.centre].c, b.c);
      if (admet(QUARTIERS[q.type], b.type) && d <= QUARTIERS[q.type].rayon && d < dMin) { dMin = d; mieux = q; }
    }
    mieux?.membres.push(i);
  });
  for (const type of Object.keys(QUARTIERS)) {
    const Q = QUARTIERS[type];
    v.batiments.forEach((b, i) => {
      if (!Q.centre.includes(b.type) || !pret(i) || (Q.max && l.filter((q) => q.type === type).length >= Q.max)) return;
      const libre = (k) => { if (!pret(k)) return false; const q = quartierDe(v, k); return !q || prete(v, q, k); };
      if (!libre(i)) return;
      const e = essayer(monde, v.batiments, type, i, libre);
      if (e.reste) return;
      for (const q of l) q.membres = q.membres.filter((k) => k !== i && !e.membres.includes(k));
      const pris = new Set(l.map((q) => q.nom));
      let n = b.c % NOMS.length;
      while (pris.has(NOMS[n]) && pris.size < NOMS.length) n = (n + 1) % NOMS.length;
      const q = { type, centre: i, membres: e.membres, nom: NOMS[n], tour: monde.survie.tour, grand: false };
      l.push(q);
      nouvelles.push({ q, grand: false });
    });
  }
  for (const q of l) {
    if (q.grand || q.membres.length + 1 < QUARTIERS[q.type].grand) continue;
    if (![q.centre, ...q.membres].some((i) => lien(monde, camp, v.batiments[i].c) === 2)) continue;
    q.grand = true;
    nouvelles.push({ q, grand: true });
  }
  return nouvelles;
}

const direManque = (m) => m.map(({ n, x }) => `${n} ${n > 1 ? x.des : x.un}`).join(' et ');
/** Ce que ce bâtiment, posé là, ferait pour un quartier : { note, texte } ; note 1 : il en crée un ou le rejoint. Ou null. */
export function ambition(monde, t, type, c) {
  const v = t.village;
  if (!Object.values(QUARTIERS).some((Q) => Q.centre.includes(type) || admet(Q, type))) return null;
  for (const q of v.quartiers ?? []) {
    const Q = QUARTIERS[q.type];
    if (admet(Q, type) && ecart(monde, v.batiments[q.centre].c, c) <= Q.rayon) return { note: 1, quartier: q.type, texte: `Rejoint : ${nomQuartier(q)}.` };
  }
  const bats = [...v.batiments, { type, c, reste: 1 }];
  const neuf = bats.length - 1;
  let mieux = null;
  for (const [nom, Q] of Object.entries(QUARTIERS)) {
    if (Q.max && v.quartiers?.filter((q) => q.type === nom).length >= Q.max) continue;
    bats.forEach((b, i) => {
      if (!Q.centre.includes(b.type)) return;
      const libre = (k) => { const q = k === neuf ? null : quartierDe(v, k); return !q || prete(v, q, k); };
      if (!libre(i)) return;
      const e = essayer(monde, bats, nom, i, libre);
      if (i !== neuf && !e.membres.includes(neuf)) return;
      // Un centre tout seul ne promet encore rien.
      if (e.reste && !e.membres.length) return;
      if (!mieux || e.reste < mieux.reste) mieux = e;
    });
  }
  if (!mieux) return null;
  const Q = QUARTIERS[mieux.type];
  return mieux.reste ? { note: 1 / (1 + mieux.reste), quartier: mieux.type, texte: `${Q.nom} : il manquera ${direManque(mieux.manque)} à moins de ${Math.floor(Q.rayon)} km.` }
    : { note: 1, quartier: mieux.type, texte: `Un quartier naît ici : ${Q.nom}, ${Q.effet(Q.gain[0])}.` };
}
/**
 * Le quartier le plus près de naître pour chaque type que la tribu n'a pas : ce qu'il lui manque.
 * `etapes` : [{ types, n, a, un, des }], le centre d'abord ; `a` : ce que l'on a déjà sur `n`.
 */
export function quartiersEnVue(monde, t) {
  const v = t.village;
  const l = [];
  for (const [type, Q] of Object.entries(QUARTIERS)) {
    if (v.quartiers?.some((q) => q.type === type)) continue;
    let mieux = null;
    v.batiments.forEach((b, i) => {
      if (!Q.centre.includes(b.type) || b.type === 'parti') return;
      const libre = (k) => { const q = quartierDe(v, k); return !q || prete(v, q, k); };
      if (!libre(i)) return;
      const e = essayer(monde, v.batiments, type, i, libre);
      if (!mieux || e.reste < mieux.reste) mieux = e;
    });
    const etapes = [{ types: Q.centre, n: 1, a: mieux ? 1 : 0 }, ...Q.besoin.map((x) => ({ types: x.types, n: x.n, a: mieux ? x.n - (mieux.manque.find((m) => m.x === x)?.n ?? 0) : 0, un: x.un, des: x.des }))];
    const long = mieux && [mieux.centre, ...mieux.membres].some((i) => v.batiments[i].reste > 1);
    l.push({ type, etapes, c: mieux ? v.batiments[mieux.centre].c : -1, reste: mieux?.reste ?? 99, texte: mieux ? (mieux.reste ? `il manque ${direManque(mieux.manque)} à moins de ${Math.floor(Q.rayon)} km` : long ? 'il naîtra quand tout sera bâti' : 'il naîtra à la fin de la saison') : null });
  }
  return l;
}
