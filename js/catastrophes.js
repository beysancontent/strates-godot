// catastrophes.js — La rivière qui monte, le feu qui approche, le volcan qui gronde : on les voit venir. Sans affichage.
//
// 1. Les signes. À la fin d'une saison, le hasard de la partie en annonce une ; elle frappe deux saisons plus tard. La carte montre
//    tout de suite la zone menacée : l'eau autour d'une rive (à la fonte des neiges ou aux grandes pluies), le feu entre un bois sec
//    et nous (l'été, ou à la saison sèche), la cendre autour du camp (là où il y a des volcans).
// 2. Se préparer. Des gardes postés là travaillent : levée de terre, coupe-feu, toits que l'on balaie. Ce qui est à moins de 2,5 km
//    d'eux est à l'abri. S'ils y sont dès la première saison, leur ouvrage reste, et ils sont libres pour la seconde.
//    Le feu, lui, ne passe pas un coupe-feu : bien placée, une seule bande l'arrête. Une digue (bâtiment) tient l'eau pour toujours.
// 3. Elle frappe. Ce qui n'est pas à l'abri s'abîme et se répare ; si le camp est touché, on y perd aussi des vivres, et il y a des
//    blessés. Mais l'eau et la cendre nourrissent la terre : les champs qu'elles couvrent donnent plus pendant deux ans.
//
// Aucun ordre nouveau : on répond avec ses bandes et ses bâtiments. Un seul danger à la fois.
// État : `monde.fleau` ({ genre, c, but, tour, frappe, cases, quand, travaux, eau }), `monde.fleauApres` (pas avant cette saison),
// `monde.fleauDernier` (la dernière venue), `monde.volcan` (sa case, une fois éveillé) et `monde.fleauPasse` ({ tour, libres, touchees } : ce qui vient de se jouer).

import { avecCatastrophes, avecGuerre, menacesSur } from './conflits.js';
import { porterLeDeuil } from './guerriers.js';
import { creerAleatoire } from './bruit.js';
import { BIOME, SAISONS } from './monde.js';
import { caseBandeValide, eauCase, RAYON_ZONE, reveler } from './survie.js';
import { boisAutour, FERTILITE } from './village.js';

export { avecCatastrophes };
const PREMIERE = 3;                  // la première s'annonce au plus tôt à la fin de cette saison …
const CALME = 9;                     // saisons de calme après chacune, et jusqu'à quatre de plus
export const PREAVIS = 2;            // saisons entre les premiers signes et le jour où elle frappe
export const PORTEE_OUVRAGE = 2.5;   // km : ce qu'une bande met à l'abri
export const PORTEE_DIGUE = 3;       // km : ce qu'une digue protège de l'eau
const AMIE = 40;                     // confiance d'une voisine qui vient aider après coup

const VOLCANS = new Set(['ameriqueCentrale', 'oceanie', 'mediterranee']);
/** Ce qui s'abîme : l'eau et le feu prennent le bois, la cendre pèse sur les toits. La pierre tient. */
const FRAGILES = {
  eau: new Set(['hutte', 'sechoir', 'reserve', 'grenier', 'atelier', 'poterie', 'tissage', 'enclos', 'palissade', 'marche', 'abri', 'scierie']),
  feu: new Set(['hutte', 'sechoir', 'reserve', 'grenier', 'atelier', 'poterie', 'tissage', 'enclos', 'palissade', 'marche', 'abri', 'scierie', 'tour', 'champ']),
  cendre: new Set(['hutte', 'sechoir', 'reserve', 'grenier', 'atelier', 'poterie', 'tissage', 'marche', 'scierie']),
};
/** Ce que coûte au feu un kilomètre de ce pays. Rien d'écrit : il ne passe pas. */
const BRULE = {
  [BIOME.FORET]: 1, [BIOME.TAIGA]: 1, [BIOME.JUNGLE]: 1.1, [BIOME.GARRIGUE]: 0.95, [BIOME.SAVANE]: 1.05, [BIOME.STEPPE]: 1.1,
  [BIOME.PRAIRIE]: 1.15, [BIOME.PLAINE]: 1.4, [BIOME.TOUNDRA]: 1.5, [BIOME.MARAIS]: 2.2,
};

const caseCamp = (m, t) => t.position.y * m.N + t.position.x;
const ecart = (m, a, b) => Math.hypot((a % m.N) - (b % m.N), ((a / m.N) | 0) - ((b / m.N) | 0));
const peuple = (t) => t.village?.peuple ?? t.population;
const borne = (x, a, b) => (x < a ? a : x > b ? b : x);
const debout = (b) => b.reste === 0 && b.abime == null && b.c >= 0;
const age = (t) => Math.min(5, t.village.age);

/** La catastrophe que `t` voit venir en ce moment, ou null. */
export const fleauVu = (monde, t) => (t?.joueur && t.village && !t.disparue && avecCatastrophes(monde) ? monde.fleau ?? null : null);
/** 1 : les premiers signes, 2 : elle frappe à la fin de cette saison. */
export const etapeFleau = (f, tour) => (tour >= f.frappe ? 2 : 1);

/** Les cases d'un carré autour de `c`, à `r` km au plus. */
function* disque(m, c, r) {
  const [x0, y0] = [c % m.N, (c / m.N) | 0];
  const e = Math.ceil(r);
  for (let dy = -e; dy <= e; dy++) for (let dx = -e; dx <= e; dx++) {
    const [x, y] = [x0 + dx, y0 + dy];
    if (x >= 1 && y >= 1 && x < m.N - 1 && y < m.N - 1 && Math.hypot(dx, dy) <= r) yield y * m.N + x;
  }
}
/**
 * De proche en proche depuis `sources` ([[case, coût]]) : Map(case → { k: coût, de: la source }), sans dépasser `max`.
 * `pas(a, b, km)` : ce que coûte d'aller de `a` à `b`, ou Infinity.
 */
function gagner(m, sources, max, dedans, pas) {
  const vus = new Map();
  const file = [];
  const noter = (c, k, de) => { if (k <= max && k < (vus.get(c)?.k ?? Infinity)) { vus.set(c, { k, de }); file.push([k, c]); } };
  for (const [c, k] of sources) noter(c, k, c);
  while (file.length) {
    let i = 0;
    for (let j = 1; j < file.length; j++) if (file[j][0] < file[i][0] || (file[j][0] === file[i][0] && file[j][1] < file[i][1])) i = j;
    const [k, c] = file.splice(i, 1)[0];
    const { k: vrai, de } = vus.get(c);
    if (k > vrai) continue;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const b = c + dy * m.N + dx;
      if (b !== c && dedans(b)) noter(b, k + pas(c, b, Math.hypot(dx, dy)), de);
    }
  }
  return vus;
}

// ── D'où elle vient, et jusqu'où elle peut aller ────────────────────────────
/** Ce que l'on perdrait dans ces cases : le camp compte pour trois. */
function enjeu(monde, t, genre, dedans) {
  return (dedans(caseCamp(monde, t)) ? 3 : 0) + t.village.batiments.filter((b) => debout(b) && FRAGILES[genre].has(b.type) && dedans(b.c)).length;
}
const EAUX = { riviere: 'La rivière', lac: 'Le lac', mer: 'La mer' };
function monteeDesEaux(monde, t, rng) {
  const c0 = caseCamp(monde, t);
  const haut = 1.35 + 0.22 * age(t) + 0.5 * rng();
  const pays = new Set(disque(monde, c0, 11));
  const rives = [...pays].filter((c) => eauCase(monde, c)).map((c) => [c, monde.riviere[c] ? 0.5 / (1 + monde.flux[c] / 4) : 0]); // un ruisseau déborde moins loin qu'un fleuve
  // L'eau gagne le plat, et ne monte presque pas.
  const vus = gagner(monde, rives, haut, (c) => pays.has(c), (a, b, km) => (eauCase(monde, b) ? Infinity : km * 0.9 + Math.max(0, monde.alt[b] - monde.alt[a]) / 14));
  const lieux = [c0, ...t.village.batiments.filter((b) => debout(b) && FRAGILES.eau.has(b.type)).map((b) => b.c)].filter((c) => vus.has(c) && !eauCase(monde, c));
  const rayon = 3.6 + 0.45 * age(t);
  let but = -1;
  let mieux = 0;
  for (const c of new Set(lieux)) {
    const n = enjeu(monde, t, 'eau', (x) => vus.has(x) && ecart(monde, x, c) <= rayon);
    if (n > mieux) { mieux = n; but = c; }
  }
  if (but < 0) return null;
  const cases = [...vus.keys()].filter((c) => ecart(monde, c, but) <= rayon).sort((a, b) => a - b);
  const c = vus.get(but).de;
  return { c, but, cases, quand: cases.map((x) => vus.get(x).k / haut), eau: monde.riviere[c] ? 'riviere' : monde.lacId[c] >= 0 ? 'lac' : 'mer' };
}
function departDeFeu(monde, t, rng) {
  const c0 = caseCamp(monde, t);
  const [tirage, choix] = [rng(), rng()];
  const visables = [c0, c0, ...t.village.batiments.filter((b) => debout(b) && FRAGILES.feu.has(b.type) && ecart(monde, b.c, c0) <= 6).map((b) => b.c)];
  const but = visables[Math.floor(tirage * visables.length)];
  const pays = new Set(disque(monde, but, 11));
  const cout = (c) => (monde.riviere[c] ? (monde.flux[c] < 6 ? 3.2 : Infinity) : eauCase(monde, c) ? Infinity : (BRULE[monde.biome[c]] ?? Infinity) * (1 + 1.5 * monde.coupe[c]));
  const pas = (a, b, km) => (km * ((a === but ? 1 : cout(a)) + (b === but ? 1 : cout(b)))) / 2;
  const vers = gagner(monde, [[but, 0]], 15, (c) => pays.has(c), pas);
  // Il part d'un bois sec, à quelques kilomètres : le plus épais, et le mieux relié à nous.
  const bois = [...vers.keys()].filter((c) => { const d = ecart(monde, c, but); return d >= 6 && d <= 8.6 && !eauCase(monde, c) && !t.village.batiments.some((b) => ecart(monde, b.c, c) < 2.5); })
    .map((c) => ({ c, s: 3 * Math.min(1, boisAutour(monde, c)) - vers.get(c).k / ecart(monde, c, but) })).sort((a, b) => b.s - a.s || a.c - b.c).slice(0, 12);
  if (!bois.length) return null;
  const { c } = bois[Math.floor(choix * bois.length)];
  const depuis = gagner(monde, [[c, 0]], 18, (x) => pays.has(x), pas);
  const droit = vers.get(c).k;
  const cases = [...depuis.keys()].filter((x) => vers.has(x) && depuis.get(x).k + vers.get(x).k <= droit * 1.1 + 0.9 + 0.15 * age(t)).sort((a, b) => a - b);
  return { c, but, cases, quand: cases.map((x) => Math.min(1, depuis.get(x).k / (droit + 0.6))) };
}
/** Le plus fier des sommets qui dominent le pays, ou -1. */
export function volcanDe(monde, c0) {
  let mieux = -1;
  let sMax = 0;
  for (const c of disque(monde, c0, 34)) {
    const h = monde.alt[c] - monde.alt[c0];
    if (h < 180 || eauCase(monde, c) || ecart(monde, c, c0) < 9) continue;
    const s = h - 12 * ecart(monde, c, c0);
    if (s <= sMax || [...disque(monde, c, 2.9)].some((x) => monde.alt[x] > monde.alt[c])) continue;
    sMax = s;
    mieux = c;
  }
  return mieux;
}
function reveilDuVolcan(monde, t) {
  const but = caseCamp(monde, t);
  const c = monde.volcan != null && ecart(monde, monde.volcan, but) <= 40 ? monde.volcan : volcanDe(monde, but); // celui qui s'est déjà éveillé, s'il est proche
  if (c < 0) return null;
  const rayon = 3.4 + 0.45 * age(t);
  const cases = [...disque(monde, but, rayon)];
  const d = ecart(monde, c, but);
  return { c, but, cases, quand: cases.map((x) => borne((ecart(monde, x, c) - d + rayon) / (2 * rayon), 0, 1)) }; // la cendre vient de là-bas
}
/** Celle qui convient à la saison où elle frapperait. */
function preparer(monde, t, frappe, rng) {
  const s = frappe % 4;
  const tropiques = Boolean(monde.region?.tropical);
  const [volcan, a, b] = [rng(), rng(), rng()];
  const suite = () => { let k = 0; return () => [a, b][k++ % 2]; };
  const essais = [];
  if (VOLCANS.has(monde.region?.id) && volcan < 0.14 && monde.fleauDernier !== 'cendre') essais.push(['cendre', () => reveilDuVolcan(monde, t)]);
  if (s === (tropiques ? 1 : 0)) essais.push(['eau', () => monteeDesEaux(monde, t, suite())]);
  if (s === (tropiques ? 3 : 1)) essais.push(['feu', () => departDeFeu(monde, t, suite())]);
  for (const [genre, faire] of essais) {
    const f = faire();
    if (f && enjeu(monde, t, genre, (c) => f.cases.includes(c)) >= 2) return { genre, ...f };
  }
  return null;
}

// ── Ce qui arriverait ───────────────────────────────────────────────────────
/** Ce qui tient : [{ c, r }], les bandes au travail, leurs ouvrages, et les digues. */
export function ouvrages(monde, t, bandes = [], bientot = true) {
  const f = monde.fleau;
  return [
    ...bandes.filter((b) => b.a === 'garde' && b.c >= 0).map((b) => ({ c: b.c, r: PORTEE_OUVRAGE, bande: true })),
    ...f.travaux.map((c) => ({ c, r: PORTEE_OUVRAGE })),
    ...(f.genre === 'eau' ? t.village.batiments.filter((b) => b.type === 'digue' && b.reste <= (bientot ? 1 : 0) && b.abime == null).map((b) => ({ c: b.c, r: PORTEE_DIGUE, digue: true })) : []),
  ];
}
/**
 * Ce qui arriverait si elle frappait avec ces bandes et ces ouvrages :
 * { touchees: Set des cases atteintes, perdus: [bâtiments], menaces: [bâtiments de la zone], camp: menacé ?, atteint: le camp est touché ?,
 *   vivres, blesses, morts, champs: [ceux que la terre remerciera] }.
 */
export function direFleau(monde, t, bandes = [], bientot = true) {
  const f = monde.fleau;
  const tient = ouvrages(monde, t, bandes, bientot);
  const zone = new Set(f.cases);
  const libre = (c) => zone.has(c) && !tient.some((o) => ecart(monde, o.c, c) <= o.r);
  let touchees;
  if (f.genre === 'feu') {
    // Il va de proche en proche : un coupe-feu en travers de sa route sauve tout ce qui est derrière.
    touchees = new Set(libre(f.c) ? [f.c] : []);
    for (const c of touchees) for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (libre(c + dy * monde.N + dx)) touchees.add(c + dy * monde.N + dx);
  } else touchees = new Set(f.cases.filter(libre));
  const quand = new Map(f.cases.map((c, i) => [c, f.quand[i]]));
  const menaces = t.village.batiments.filter((b) => debout(b) && FRAGILES[f.genre].has(b.type) && zone.has(b.c));
  const c0 = caseCamp(monde, t);
  const atteint = touchees.has(c0);
  // Les plus exposés d'abord ; les autres tiennent bon, à moitié.
  const max = Math.min(3 + age(t), Math.max(1, Math.ceil(menaces.length * 0.6)));
  const perdus = menaces.filter((b) => touchees.has(b.c)).sort((a, b) => quand.get(a.c) - quand.get(b.c) || a.c - b.c).slice(0, max);
  return {
    touchees, perdus, menaces, camp: zone.has(c0), atteint,
    vivres: atteint ? Math.round(Math.min(t.vivres * 0.22, peuple(t) * 0.6)) : 0,
    blesses: atteint && avecGuerre(monde) ? 1 + (age(t) >> 1) : 0,
    morts: atteint && avecGuerre(monde) && f.genre !== 'eau' && peuple(t) >= 35 ? 1 : 0,
    champs: f.genre === 'feu' ? [] : t.village.batiments.filter((b) => debout(b) && b.type === 'champ' && touchees.has(b.c)),
  };
}
const poids = (d) => d.perdus.length + (d.atteint ? 3 : 0) + d.touchees.size * 1e-4;
/** Où une bande de plus servirait le mieux : une case, ou -1 si rien ne change. */
export function meilleurPoste(monde, t, bandes, lieu = caseCamp(monde, t)) {
  const f = monde.fleau;
  let mieux = -1;
  let min = poids(direFleau(monde, t, bandes)) - 0.5;
  if (min <= 0) return -1;
  const zone = new Set(f.cases);
  for (const c of disque(monde, lieu, RAYON_ZONE)) {
    if (!caseBandeValide(monde, lieu, c, t) || !(zone.has(c) || f.cases.some((x) => ecart(monde, x, c) <= 1.5))) continue;
    const p = poids(direFleau(monde, t, [...bandes, { a: 'garde', c }])) + ecart(monde, c, lieu) * 1e-3;
    if (p < min) { min = p; mieux = c; }
  }
  return mieux;
}

// ── La fin d'une saison ─────────────────────────────────────────────────────
const NOMS = { hutte: ['hutte', 'huttes'], sechoir: ['séchoir', 'séchoirs'], reserve: ['réserve', 'réserves'], grenier: ['grenier', 'greniers'], atelier: ['atelier', 'ateliers'], poterie: ['poterie', 'poteries'], tissage: ['tissage', 'tissages'], enclos: ['enclos', 'enclos'], palissade: ['palissade', 'palissades'], marche: ['marché', 'marchés'], abri: ['abri à bois', 'abris à bois'], scierie: ['scierie', 'scieries'], tour: ['tour de guet', 'tours de guet'], champ: ['champ', 'champs'] };
/** « 2 huttes et 1 séchoir ». */
export function direBatis(l) {
  const n = new Map();
  for (const b of l) n.set(b.type, (n.get(b.type) ?? 0) + 1);
  return [...n].map(([type, k]) => `${k} ${NOMS[type][k > 1 ? 1 : 0]}`).join(', ').replace(/, ([^,]*)$/, ' et $1');
}
export const sujetFleau = (f) => (f.genre === 'eau' ? EAUX[f.eau] : f.genre === 'feu' ? 'Le feu' : 'Le volcan');

/** À la fin d'une saison, après le village : elle frappe, les ouvrages restent, ou les premiers signes apparaissent. */
export function apresCatastrophes(monde, bilans) {
  if (!avecCatastrophes(monde)) return;
  const tour = monde.survie.tour - 1;
  const t = monde.tribus.find((x) => x.joueur);
  if (!t?.village || t.disparue) { monde.fleau = null; return; }
  const rng = monde.fleauRng ??= creerAleatoire(`strates:${monde.graine}:catastrophes`);
  const bilan = bilans.find((b) => b.tribu === t);
  const f = monde.fleau;
  if (f && tour < f.frappe) {
    // Une saison de travail : la levée, le coupe-feu ou les étais restent là.
    const zone = new Set(f.cases);
    for (const b of bilan?.bandes ?? []) if (b.a === 'garde' && b.c >= 0 && !f.travaux.includes(b.c) && [...disque(monde, b.c, PORTEE_OUVRAGE)].some((c) => zone.has(c))) f.travaux.push(b.c);
    monde.fleauPasse = { tour, libres: f.travaux.filter((c) => !f.veilleurs.includes(c)) };
    return;
  }
  if (f) {
    const touchees = frapper(monde, t, f, tour, bilan);
    monde.fleauPasse = { tour, touchees: [...touchees], libres: gardes(bilan).filter((c) => !f.veilleurs.includes(c)) };
    monde.fleau = null;
    monde.fleauDernier = f.genre;
    monde.fleauApres = tour + CALME + Math.floor(rng() * 5);
    return;
  }
  monde.fleauApres ??= monde.catastrophes + PREMIERE + Math.floor(rng() * 3);
  if (tour < monde.fleauApres || menacesSur(monde, t).length) return;
  const vient = preparer(monde, t, tour + PREAVIS, rng);
  if (!vient) return;
  monde.fleau = { ...vient, tour, frappe: tour + PREAVIS, travaux: [], veilleurs: gardes(bilan) }; // ceux qui gardaient déjà le camp y resteront
  // Une fumée ou un panache se voit de loin, même au-dessus d'un pays que l'on ne connaît pas.
  if (vient.genre === 'cendre') monde.volcan = vient.c;
  if (vient.genre !== 'eau') reveler(monde, t, vient.c % monde.N, (vient.c / monde.N) | 0, 3);
}
/** Cette bande a fini son ouvrage, ou la catastrophe est passée : elle peut retourner à la récolte. */
export const ouvrageFini = (monde, b) => b.a === 'garde' && monde.fleauPasse?.tour === monde.survie.tour - 1 && monde.fleauPasse.libres.includes(b.c);
const gardes = (bilan) => (bilan?.bandes ?? []).filter((b) => b.a === 'garde' && b.c >= 0).map((b) => b.c);
/** Elle frappe. Renvoie les cases atteintes. */
function frapper(monde, t, f, tour, bilan) {
  const d = direFleau(monde, t, bilan?.bandes ?? [], false);
  const dire = (titre, texte, plus = {}) => {
    bilan?.village?.evts.push({ genre: 'autres', titre, texte, ...plus });
    t.journal?.push({ tour, quand: `${SAISONS[tour % 4]}, an ${Math.floor(tour / 4) + 1}`, texte: `${titre} : ${texte}`, type: plus.danger ? 'perte' : 'autres' });
  };
  const moral = (n) => { t.moral = borne(t.moral + n, 0, 100); };
  for (const b of d.perdus) { b.abime = tour; if (b.actif) { b.actif = false; b.reprend = true; } }
  for (const b of d.champs) b.limon = tour;
  if (f.genre === 'feu') for (const c of d.touchees) if (BRULE[monde.biome[c]]) monde.coupe[c] = Math.max(monde.coupe[c], 0.85);
  if (d.vivres) { t.vivres -= d.vivres; bilan?.village?.gains.push({ c: caseCamp(monde, t), n: -d.vivres, a: 'perte' }); }
  if (d.blesses || d.morts) porterLeDeuil(monde, t, d.morts, d.blesses, tour);
  const terre = d.champs.length ? ` ${f.genre === 'eau' ? 'Le limon' : 'La cendre'} nourrit ${d.champs.length > 1 ? `${d.champs.length} champs` : 'un champ'} : +${Math.round((FERTILITE - 1) * 100)} % de moisson pendant deux ans.` : '';
  const EU = { eau: ['a débordé', 'L’eau a trouvé nos levées de terre'], feu: ['est passé', 'Il s’est arrêté à nos coupe-feu'], cendre: ['a craché sa cendre', 'Nos toits ont tenu'] }[f.genre];
  const sujet = sujetFleau(f);
  if (!d.perdus.length && !d.atteint) {
    if (!d.menaces.length && !d.camp) { dire(`${sujet} ${EU[0]}`, `Il n’y avait rien à nous de ce côté.${terre}`); return d.touchees; }
    moral(5);
    t.village.renom = (t.village.renom ?? 0) + 4;
    dire(`${sujet} ${EU[0]} : tout est sauf !`, `${EU[1]}. On parle de nous dans tout le pays : +4 de renom.${terre}`, { genre: 'defense' });
    return d.touchees;
  }
  moral(-2 - Math.min(3, d.perdus.length) - (d.atteint ? 2 : 0));
  const saufs = d.menaces.length - d.perdus.length;
  const pertes = [
    d.perdus.length ? `À réparer : ${direBatis(d.perdus)}.` : '',
    d.vivres ? (d.vivres > 1 ? `${d.vivres} vivres sont perdus.` : 'Un vivre est perdu.') : '',
    d.morts || d.blesses ? `${d.morts ? `${d.morts} mort${d.morts > 1 ? 's' : ''}, ` : ''}${d.blesses} blessé${d.blesses > 1 ? 's' : ''}.` : '',
    saufs > 0 && d.perdus.length ? `${saufs > 1 ? `${saufs} autres bâtiments ont tenu` : 'Un autre bâtiment a tenu'}.` : '',
  ].filter(Boolean).join(' ');
  dire(`${sujet} ${EU[0]}`, `${pertes}${terre}`, { danger: true, reparer: d.perdus.length > 0 });
  // Une voisine qui nous fait confiance ne nous laisse pas dans la peine.
  const amie = monde.tribus.filter((o) => o !== t && !o.disparue && o.village && t.contacts?.[o.id]?.rencontree != null && (o.relations[t.id] ?? 0) >= AMIE && o.vivres > peuple(o) * 1.2 && ecart(monde, caseCamp(monde, o), caseCamp(monde, t)) <= 45)
    .sort((a, b) => b.relations[t.id] - a.relations[t.id] || (a.id < b.id ? -1 : 1))[0];
  if (!amie) return d.touchees;
  const vivres = Math.floor(Math.min(10 + 4 * age(t), amie.vivres * 0.15));
  const bois = 4 + 2 * age(t);
  amie.vivres -= vivres;
  t.vivres += vivres;
  t.village.bois += bois;
  dire('Des amis viennent aider', `La ${amie.nom.charAt(0).toLowerCase()}${amie.nom.slice(1)} apporte ${vivres} vivres et ${bois} de bois.`, { genre: 'defense' });
  return d.touchees;
}
