// ville.js — Le cinquième âge : la Ville.
// Les huttes bien servies deviennent d'elles-mêmes des maisons, puis des maisons à étage ; mal servies, elles se vident.
// On fonde des hameaux au loin, que l'on relie par une route ou par l'eau, et l'on élève de grands ouvrages.
// Sans Three.js, sans hasard. Ces règles valent à partir de la saison `monde.ville`.
//
// Rien à cocher : un puits, un abri à bois, un marché ou une rue servent tout ce qui est assez près d'eux.
//   { k: 'u', i } : démonter le bâtiment n° i (on récupère la moitié de ce qu'il a coûté).

import { forceDuFeu } from './saisons.js';
import { avecRoutes, lien, voieSur, chemins, cheminPorteurs } from './routes.js';
import { eauQuiReste } from './eaux.js';
import { BATIMENTS, distance, estUnite, enService, logement, coutBatiment, RAYON_BATIR } from './village.js';

export const avecVille = (monde) => avecRoutes(monde) && monde.ville != null && monde.survie.tour >= monde.ville;
/** Les mêmes règles, vues de la fin de la saison : `survie.tour` est déjà celui de la suivante. */
export const villeAchevee = (monde) => monde.ville != null && monde.survie.tour - 1 >= monde.ville;

export const AGE_VILLE = 4;
/** Ce qu'il faut à une maison. `rayon` : jusqu'où sert ce qui l'apporte. */
export const BESOINS = {
  eau: { nom: 'Eau', rayon: 5, type: 'puits', manque: 'l’eau manque', conseil: 'un puits à moins de 5 km' },
  feu: { nom: 'Feu', rayon: 5, type: 'abri', manque: 'le feu manque', conseil: 'un abri à bois à moins de 5 km' },
  marche: { nom: 'Marché', rayon: 8, type: 'marche', manque: 'le marché est trop loin', conseil: 'un marché à moins de 8 km' },
  rue: { nom: 'Rue', rayon: 1.6, type: null, manque: 'aucune rue n’y mène', conseil: 'une route pavée qui passe devant' },
  denrees: { nom: 'Denrées', rayon: 0, type: null, manque: 'les denrées de loin manquent', conseil: 'deux denrées venues de loin par nos navires' },
};
/** Les étages d'un logis : ce que chacun demande, et les places qu'il ajoute à la hutte. */
export const ETAGES = [
  { nom: 'Hutte', besoins: [], places: 0 },
  { nom: 'Maison', besoins: ['eau', 'feu'], places: 6 },
  { nom: 'Maison à étage', besoins: ['eau', 'feu', 'marche', 'rue'], places: 13 },
  { nom: 'Belle demeure', besoins: ['eau', 'feu', 'marche', 'rue', 'denrees'], places: 21 },
];
/** L'étage le plus haut que l'on sait bâtir : la belle demeure est l'affaire d'une cité. */
export const etageMax = (t) => (t.village.cite && t.village.age > AGE_VILLE ? 3 : 2);
export const OUVRAGES = ['canal', 'rempart', 'sanctuaire'];
export const HAMEAU = { pres: 12, loin: 32, entre: 12, voisines: 10, rayon: 6, places: 10, max: 3 };
const LEVEES = 3;              // logis qui montent d'un étage, ou en perdent un, par saison, au plus
export const RESERVES = 0.5;          // vivres par personne au-dessous desquels plus personne ne s'installe
const DEMANDE = 8;             // places vides à partir desquelles plus personne ne bâtit
const DENREES_DEMEURE = 2;      // denrées reçues à la fois, pour qu'une maison devienne une belle demeure
const PATIENCE = 2;            // saisons mal servies avant qu'un étage se vide
const BOIS_FEU = 0.34;         // bois brûlé par maison et par saison ; le double l'hiver, la moitié sous les tropiques
export const DEFENSE_REMPART = 15;
export const GAIN_CANAL = 0.3;
export const CHARRUE = 1.6;
const RAYON_CANAL = 3;
const COURS_MIN = 4;           // km : plus près de l'eau, un canal ne sert à rien
const COURS_MAX = 12;
export const SANCTUAIRE = { moral: 4, renom: 3, pelerins: 3 };

const caseCamp = (m, t) => t.position.y * m.N + t.position.x;
const sert = (b) => b.reste === 0 && b.abime == null;
export const etage = (b) => b.etage ?? 0;
export const placesEtage = (b) => (b.etage ? ETAGES[b.etage].places : 0);

// ── L'eau, le feu, le marché, la rue ────────────────────────────────────────
/** D'où vient ce dont une maison a besoin : { eau, feu, marche } → cases. */
export function sources(monde, t) {
  const s = { eau: [], feu: [], marche: [], cours: [] };
  for (const b of t.village.batiments) {
    if (!sert(b)) continue;
    if (b.type === 'puits') s.eau.push(b.c);
    else if (b.type === 'abri') s.feu.push(b.c);
    else if (b.type === 'marche') s.marche.push(b.c);
    else if (b.type === 'canal') s.cours.push(...b.cours);
  }
  return s;
}
const pres = (monde, l, c, r) => l.some((x) => distance(monde, x, c) <= r);
function rueDevant(monde, c) {
  const x0 = c % monde.N;
  const y0 = (c / monde.N) | 0;
  for (let y = Math.max(0, y0 - 1); y <= Math.min(monde.N - 1, y0 + 1); y++) for (let x = Math.max(0, x0 - 1); x <= Math.min(monde.N - 1, x0 + 1); x++) if (voieSur(monde, y * monde.N + x) === 2) return true;
  return false;
}
/** Ce qui sert cette case : { eau, feu, marche, rue }. */
export const servi = (monde, t, c, s = sources(monde, t)) => ({
  eau: pres(monde, s.eau, c, BESOINS.eau.rayon) || pres(monde, s.cours, c, RAYON_CANAL),
  feu: pres(monde, s.feu, c, BESOINS.feu.rayon) && !t.village.froid,
  marche: pres(monde, s.marche, c, BESOINS.marche.rayon),
  rue: rueDevant(monde, c),
  denrees: (t.village.denrees?.length ?? 0) >= DENREES_DEMEURE,
});
/** Les logis habités de la tribu. */
export const logis = (monde, t) => t.village.batiments.filter((b) => b.type === 'hutte' && sert(b) && enService(monde, t, b));
/** Ce qui manque à ce logis pour garder son étage (`suivant` : pour en gagner un). */
export const manques = (S, n) => (ETAGES[n]?.besoins ?? []).filter((x) => !S[x]);
export const besoinDe = (type) => Object.keys(BESOINS).find((k) => BESOINS[k].type === type) ?? null;
/** Combien de logis ce bâtiment servirait : une fonction (case) → { tous, neufs }. Les chantiers en cours comptent déjà. */
export function serveur(monde, t, type) {
  const x = besoinDe(type);
  if (!x) return null;
  const { rayon } = BESOINS[x];
  const ici = t.village.batiments.filter((b) => b.type === type && b.abime == null).map((b) => b.c);
  const cours = x === 'eau' ? sources(monde, t).cours : [];
  const l = logis(monde, t).map((b) => [b.c, pres(monde, ici, b.c, rayon) || pres(monde, cours, b.c, RAYON_CANAL)]);
  return (c) => { const a = l.filter(([h]) => distance(monde, h, c) <= rayon); return { tous: a.length, neufs: a.filter(([, deja]) => !deja).length }; };
}
export const serviraEn = (monde, t, type, c) => serveur(monde, t, type)?.(c) ?? null;
/** Le bois que les maisons brûleront cette saison. */
export function boisDuFeu(monde, t, saison) {
  const s = sources(monde, t);
  const n = logis(monde, t).filter((b) => b.etage && pres(monde, s.feu, b.c, BESOINS.feu.rayon)).length;
  return Math.ceil(n * BOIS_FEU * (monde.region?.tropical ? 0.5 : saison === 3 ? 2 : 1) * forceDuFeu(monde, saison));
}

// ── Les hameaux ─────────────────────────────────────────────────────────────
const bassins = new WeakMap(); // les eaux d'un seul tenant : la carte ne change pas, on ne les cherche qu'une fois
/** Le numéro de l'eau d'un seul tenant où se trouve cette case, ou -1 à terre. */
export function bassin(monde, c) {
  let l = bassins.get(monde);
  if (!l) {
    const { N } = monde;
    l = new Int32Array(N * N).fill(-1);
    const eau = (x) => monde.ocean[x] || monde.lacId[x] >= 0 || monde.riviere[x];
    let n = 0;
    for (let c0 = 0; c0 < N * N; c0++) {
      if (l[c0] >= 0 || !eau(c0)) continue;
      const pile = [c0];
      l[c0] = n;
      while (pile.length) {
        const a = pile.pop();
        const x0 = a % N;
        const y0 = (a / N) | 0;
        for (let y = Math.max(0, y0 - 1); y <= Math.min(N - 1, y0 + 1); y++) for (let x = Math.max(0, x0 - 1); x <= Math.min(N - 1, x0 + 1); x++) {
          const b = y * N + x;
          if (l[b] < 0 && eau(b)) { l[b] = n; pile.push(b); }
        }
      }
      n++;
    }
    bassins.set(monde, l);
  }
  return l[c];
}
function eauxDe(monde, c) {
  const r = new Set();
  const x0 = c % monde.N;
  const y0 = (c / monde.N) | 0;
  for (let y = Math.max(0, y0 - 1); y <= Math.min(monde.N - 1, y0 + 1); y++) for (let x = Math.max(0, x0 - 1); x <= Math.min(monde.N - 1, x0 + 1); x++) { const b = bassin(monde, y * monde.N + x); if (b >= 0) r.add(b); }
  return r;
}
export const hameaux = (t) => t.village.batiments.filter((b) => b.type === 'hameau' && b.reste === 0);
/** Comment un hameau tient au camp : 'route' (pavée d'un bout à l'autre), 'eau' (un ponton de chaque côté) ou null. */
export function lienHameau(monde, t, h, lieu = caseCamp(monde, t)) {
  if (lien(monde, lieu, h.c) === 2) return 'route';
  const pontons = t.village.batiments.filter((b) => b.type === 'ponton' && sert(b));
  const la = pontons.filter((b) => distance(monde, b.c, h.c) <= HAMEAU.rayon + 1.5);
  const ici = pontons.filter((b) => distance(monde, b.c, lieu) <= RAYON_BATIR + 1.5);
  return la.some((a) => { const e = eauxDe(monde, a.c); return ici.some((b) => [...eauxDe(monde, b.c)].some((x) => e.has(x))); }) ? 'eau' : null;
}
/** Le hameau dont dépend cette case, ou null si elle est au camp. */
export function hameauDe(monde, t, c, lieu = caseCamp(monde, t)) {
  if (distance(monde, c, lieu) <= RAYON_BATIR + 1.5) return null;
  return hameaux(t).find((h) => distance(monde, h.c, c) <= HAMEAU.rayon + 1.5) ?? null;
}
/** Par où passent les charrettes ou les barques d'un hameau relié : { cases, eau }, ou null. Pour l'affichage. */
export function cheminHameau(monde, t, h) {
  const l = lienHameau(monde, t, h);
  const lieu = caseCamp(monde, t);
  if (l === 'route') { const cases = cheminPorteurs(monde, lieu, h.c); return cases && { cases, eau: false }; }
  if (!l) return null;
  const pontons = t.village.batiments.filter((b) => b.type === 'ponton' && sert(b));
  const rives = (c, r) => pontons.filter((b) => distance(monde, b.c, c) <= r).flatMap((b) => {
    const q = [];
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const x = b.c + dy * monde.N + dx; if (bassin(monde, x) >= 0) q.push(x); }
    return q;
  });
  const la = rives(h.c, HAMEAU.rayon + 1.5);
  for (const depart of rives(lieu, RAYON_BATIR + 1.5)) {
    const p = chemins(monde, depart, 90, (x, y, km) => (bassin(monde, y) >= 0 ? km : Infinity), la);
    const fin = la.find((c) => p.cout.has(c) && c !== depart);
    if (fin === undefined) continue;
    const cases = [];
    for (let x = fin; x !== undefined; x = p.prec.get(x)) cases.push(x);
    return { cases: cases.reverse(), eau: true };
  }
  return null;
}
/** Un hameau que rien ne relie garde pour lui la moitié de ce qu'il produit : { h, k } pour chaque hameau. */
export function partsHameaux(monde, t, lieu) {
  const l = hameaux(t);
  return l.length ? new Map(l.map((h) => [h, lienHameau(monde, t, h, lieu) ? 1 : 0.5])) : null;
}
/** Pourquoi on ne peut pas fonder de hameau ici (les autres règles d'un bâtiment valent aussi). */
export function raisonHameau(monde, t, c) {
  const d = distance(monde, caseCamp(monde, t), c);
  if (d < HAMEAU.pres) return `Trop près : un hameau vit à plus de ${HAMEAU.pres} km du camp.`;
  if (d > HAMEAU.loin) return `Trop loin : pas plus de ${HAMEAU.loin} km du camp.`;
  if (t.village.batiments.some((b) => b.type === 'hameau' && distance(monde, b.c, c) < HAMEAU.entre)) return 'Un autre hameau est tout près.';
  if (monde.distEau[c] > 3) return 'Pas d’eau douce à moins de 3 km.';
  const o = monde.tribus.find((x) => x !== t && !x.disparue && distance(monde, caseCamp(monde, x), c) < HAMEAU.voisines);
  return o ? `Trop près de la ${o.nom.charAt(0).toLowerCase()}${o.nom.slice(1)}.` : null;
}

// ── Les grands ouvrages ─────────────────────────────────────────────────────
/** Le cours d'un canal, de la rivière ou du lac le plus proche jusqu'à cette case (elle comprise), ou null. */
export function coursCanal(monde, t, c) {
  const { N } = monde;
  const douce = (x) => eauQuiReste(monde, x); // un ruisseau qui tarit ne remplit pas un canal
  const pris = new Set(t.village.batiments.filter((b) => b.type !== 'parti' && b.c >= 0).map((b) => b.c));
  const cout = new Map([[c, 0]]);
  const prec = new Map();
  const file = [c];
  const faits = new Set();
  while (file.length) {
    let k = 0;
    for (let i = 1; i < file.length; i++) if (cout.get(file[i]) < cout.get(file[k]) - 1e-9 || (Math.abs(cout.get(file[i]) - cout.get(file[k])) <= 1e-9 && file[i] < file[k])) k = i;
    const a = file.splice(k, 1)[0];
    if (faits.has(a)) continue;
    faits.add(a);
    if (douce(a)) { const r = []; for (let x = a; x !== undefined; x = prec.get(x)) r.push(x); return r; }
    const x0 = a % N;
    const y0 = (a / N) | 0;
    for (let y = Math.max(0, y0 - 1); y <= Math.min(N - 1, y0 + 1); y++) for (let x = Math.max(0, x0 - 1); x <= Math.min(N - 1, x0 + 1); x++) {
      const v = y * N + x;
      if (v === a || faits.has(v) || monde.ocean[v] || distance(monde, v, c) > COURS_MAX) continue;
      const n = cout.get(a) + (x !== x0 && y !== y0 ? 1.414 : 1) * (1 + Math.min(3, monde.pente[v] * 6) + (pris.has(v) ? 6 : 0));
      if (n >= (cout.get(v) ?? Infinity) - 1e-9) continue;
      cout.set(v, n);
      prec.set(v, a);
      file.push(v);
    }
  }
  return null;
}
export function raisonOuvrage(monde, t, type, c) {
  if (type === 'canal') {
    if (monde.distEau[c] < COURS_MIN) return `Trop près de l’eau : mène le canal à plus de ${COURS_MIN} km.`;
    if (monde.distEau[c] > COURS_MAX) return 'Trop loin de toute eau douce.';
  }
  if (type === 'rempart' && distance(monde, caseCamp(monde, t), c) < 4.5) return 'Trop près du feu : le rempart doit entourer les maisons.';
  return null;
}
const rempart = (t, bientot = false) => t.village?.batiments.find((b) => b.type === 'rempart' && b.reste <= (bientot ? 1 : 0) && b.abime == null) ?? null;
/** Cette case est-elle à l'abri du rempart ? */
export function dansLesMurs(monde, t, c, bientot = false) {
  const r = rempart(t, bientot);
  return Boolean(r) && distance(monde, r.centre, c) <= distance(monde, r.centre, r.c) + 0.8;
}
/** Ce qu'un canal arroserait, ce qu'un rempart abriterait. */
export const arroses = (monde, t, cours) => t.village.batiments.filter((b) => b.type === 'champ' && pres(monde, cours, b.c, RAYON_CANAL)).length;
export function abrites(monde, t, porte, c0 = caseCamp(monde, t)) {
  const r = distance(monde, c0, porte) + 0.8;
  return t.village.batiments.filter((b) => b.c >= 0 && b.c !== porte && !estUnite(b) && b.type !== 'parti' && distance(monde, c0, b.c) <= r).length;
}
/** Les champs et les enclos d'une ville donnent plus, grâce à la charrue, et plus encore au bord du canal. */
export const primeVille = (monde, t, b) => (t.village.age < AGE_VILLE || (b.type !== 'champ' && b.type !== 'enclos') ? 1 : CHARRUE)
  * (b.type === 'champ' && t.village.batiments.some((k) => k.type === 'canal' && sert(k) && pres(monde, k.cours, b.c, RAYON_CANAL)) ? 1 + GAIN_CANAL : 1);
export const canalSur = (monde, t, c) => t.village.batiments.some((k) => k.type === 'canal' && k.cours.some((x) => distance(monde, x, c) < 1));

// ── Démonter ────────────────────────────────────────────────────────────────
/** Ce que l'on récupère : la moitié du prix, ou rien d'une ruine. */
export function gainDemonter(monde, b) {
  if (b.abime != null) return { bois: 0, pierre: 0 };
  const prix = coutBatiment(monde, b.type);
  return { bois: Math.floor(prix.bois / 2), pierre: Math.floor(prix.pierre / 2) };
}
export function raisonDemonter(monde, t, b) {
  if (!avecVille(monde)) return 'On ne sait pas encore démonter.';
  if (!b || estUnite(b) || b.type === 'parti' || !BATIMENTS[b.type]) return 'Il n’y a rien à démonter.';
  if (b.type === 'maison') return 'On ne démonte pas la Grande Maison.';
  if (BATIMENTS[b.type].but) return 'On ne démonte pas un monument.';
  if (b.type === 'hameau') return 'Des familles vivent ici.';
  if (t.village.lignes?.some((l) => l.fermee == null && t.village.batiments[l.p] === b)) return 'Des lignes en partent : ferme-les d’abord.';
  if (b.reste) return 'Le chantier n’est pas fini.';
  if (b.agrandi === monde.survie.tour || b.repare?.tour === monde.survie.tour) return 'On vient d’y travailler.';
  return null;
}
export function appliquerVille(monde, t, a) {
  const v = t.village;
  const b = v.batiments[a.i];
  if (raisonDemonter(monde, t, b)) return false;
  const gain = gainDemonter(monde, b);
  v.bois += gain.bois;
  v.pierre += gain.pierre;
  // Sa place dans la liste reste prise : les numéros des autres ne changent pas.
  b.demonte = { tour: monde.survie.tour, c: b.c, type: b.type, gain, ...(b.abime != null ? { abime: b.abime } : {}) };
  delete b.abime;
  b.type = 'parti';
  b.c = -1;
  return true;
}
export function annulerVille(monde, t, a) {
  const v = t.village;
  const b = v.batiments[a.i];
  if (b?.demonte?.tour !== monde.survie.tour) return;
  v.bois -= b.demonte.gain.bois;
  v.pierre -= b.demonte.gain.pierre;
  b.type = b.demonte.type;
  b.c = b.demonte.c;
  if (b.demonte.abime != null) b.abime = b.demonte.abime;
  delete b.demonte;
}

// ── La vie de la ville ──────────────────────────────────────────────────────
export const maisons = (t, n = 1) => t.village.batiments.filter((b) => b.type === 'hutte' && b.reste === 0 && etage(b) >= n).length;
export const ouvrages = (t) => t.village.batiments.filter((b) => OUVRAGES.includes(b.type) && b.reste === 0).length;
export function objectifsVille(t, but) {
  return [but('Voir s’élever des maisons', maisons(t), 10, 'maisons'), but('Relier un hameau', hameaux(t).filter((h) => h.lien).length, 1, 'hameau'),
    but('Achever un grand ouvrage', ouvrages(t), 1, 'ouvrage'), but('Être nombreux', t.population, 170, 'gens')];
}
const pluriel = (n, un, des) => (n > 1 ? des : un);
/** À la fin de la saison : le feu brûle son bois, des logis montent, d'autres se vident. `bilan.manque` : la faim. */
export function vivreEnVille(monde, t, saison, bilan, evts) {
  const v = t.village;
  for (const h of hameaux(t)) {
    const l = lienHameau(monde, t, h);
    if (l && !h.lien) evts.push({ titre: 'Un hameau relié', texte: l === 'route' ? 'La route va d’un feu à l’autre : tout ce qu’il produit arrive chez nous.' : 'D’un ponton à l’autre, les barques vont et viennent : tout ce qu’il produit arrive chez nous.', c: h.c });
    else if (!l && h.lien) evts.push({ titre: 'Un hameau coupé de nous', texte: 'Plus rien ne le relie au camp : la moitié de ce qu’il produit se perd.', c: h.c });
    h.lien = l;
  }
  if (v.age < AGE_VILLE) return;
  const faut = boisDuFeu(monde, t, saison);
  const froid = faut > v.bois;
  if (!froid) v.bois -= faut;
  else if (!v.froid) evts.push({ titre: 'Les foyers s’éteignent', texte: `Il fallait ${faut} de bois pour chauffer les maisons. Envoie des bras au bois.` });
  v.froid = froid;
  v.brule = froid ? 0 : faut;

  const s = sources(monde, t);
  const l = logis(monde, t);
  const S = new Map(l.map((b) => [b, servi(monde, t, b.c, s)]));
  // Mal servi, un logis attend une saison, puis se vide d'un étage.
  const vides = [];
  const plaintes = new Map();
  for (const b of l) {
    if (!b.etage) continue;
    const m = manques(S.get(b), b.etage);
    if (!m.length) { delete b.prive; continue; }
    b.prive = (b.prive ?? 0) + 1;
    if (b.prive < PATIENCE || vides.length >= LEVEES) { for (const x of m) plaintes.set(x, [...(plaintes.get(x) ?? []), b]); continue; }
    b.etage -= 1;
    delete b.prive;
    t.population = Math.max(5, t.population - 3);
    vides.push([b, m[0]]);
  }
  if (vides.length) evts.push({ titre: pluriel(vides.length, 'Une maison se vide', `${vides.length} maisons se vident`), texte: `${majuscule(BESOINS[vides[0][1]].manque)} : ${vides.length * 3} personnes sont parties.`, c: vides[0][0].c });
  for (const [x, bs] of plaintes) if (x !== 'feu' || !froid) evts.push({ titre: pluriel(bs.length, 'Une maison se plaint', `${bs.length} maisons se plaignent`), texte: `${majuscule(BESOINS[x].manque)}. Il faut ${BESOINS[x].conseil}, sinon des familles partiront.`, c: bs[0].c });
  // Bien servis et bien remplis, d'autres montent : on ne bâtit pas quand il reste des places vides ou que l'on a faim.
  const camp = caseCamp(monde, t);
  const prets = l.filter((b) => etage(b) < etageMax(t) && !vides.some(([x]) => x === b) && !manques(S.get(b), etage(b) + 1).length)
    .sort((a, b) => etage(a) - etage(b) || distance(monde, a.c, camp) - distance(monde, b.c, camp) || a.c - b.c);
  const montes = [];
  for (const b of prets) {
    if (montes.length >= LEVEES || bilan.manque > 0 || t.vivres < t.population * RESERVES || logement(t) - t.population > DEMANDE) break;
    b.etage = etage(b) + 1;
    b.leve = monde.survie.tour;
    t.population += 2;
    montes.push(b);
  }
  if (montes.length) {
    const haut = montes.filter((b) => b.etage > 1).length;
    evts.push({ genre: 'ville', titre: haut === montes.length ? pluriel(haut, 'Une maison prend un étage', `${haut} maisons prennent un étage`) : pluriel(montes.length, 'Une hutte devient une maison', `${montes.length} huttes deviennent des maisons`),
      texte: `${pluriel(montes.length, 'Elle a', 'Elles ont')} tout ce qu’il faut à portée : ${montes.length * 2} personnes s’y installent.`, c: montes[0].c });
  }
  if (v.batiments.some((b) => b.type === 'sanctuaire' && sert(b)) && saison === 1) {
    const n = Math.max(0, Math.min(SANCTUAIRE.pelerins, logement(t) - t.population));
    t.population += n;
    if (n) evts.push({ titre: 'Des pèlerins', texte: `Venus voir le sanctuaire, ${n} ${pluriel(n, 'est resté', 'sont restés')} parmi nous.` });
  }
}
const majuscule = (s) => s.charAt(0).toUpperCase() + s.slice(1);
