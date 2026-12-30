// guerriers.js — Des chasseurs et des guerriers que l'on forme, et le prix de la guerre. Sans affichage ni hasard.
//
// 1. Former. Un groupe de chasseurs ou de guerriers coûte un peu de bois et de pierre. Les chasseurs rapportent plus de gibier et
//    partent d'eux-mêmes sur la trace des bêtes. Les guerriers gardent le camp sans qu'on le leur demande, et manquent à la récolte.
// 2. Leur force, de 0 à 10, suit nos décisions : s'exercer, vaincre et bien manger les endurcit ; la faim, la défaite, un moral bas
//    et l'oubli les affaiblissent. De meilleures armes s'y ajoutent.
// 3. Le prix de la guerre. Un combat fait des morts et des blessés, des deux côtés. On les annonce d'avance. Une palissade et des
//    gens aguerris en épargnent ; se mettre à l'abri n'en coûte aucun, mais on laisse prendre les vivres.
//
// État, par village : `corps` ({ chasse, guerre }), `blesses` ([{ n, jusqu }]), `abri` (la saison où l'on s'abrite).
// Actions (voir village.js) : fo former (n = 1) ou renvoyer (n = -1) un groupe, ex s'exercer, ar mieux s'armer, ab se mettre à l'abri.
// `q` : 0 pour les chasseurs, 1 pour les guerriers.

import { avecGuerre, defense, issue, menacesSur } from './conflits.js';
import { brigandsVus } from './brigands.js';
import { GAIN as INV, sait } from './inventions.js';
import { VIES, tactiqueDe } from './tactiques.js';
import { poserMonument } from './culture.js';

export { avecGuerre };
export const CORPS = [
  { id: 'chasse', nom: 'Chasseurs', un: 'chasseurs', prix: { bois: 4, pierre: 1 }, max: [1, 2, 2, 3, 3, 3], bras: 0 },
  { id: 'guerre', nom: 'Guerriers', un: 'guerriers', prix: { bois: 5, pierre: 4 }, max: [0, 1, 2, 3, 4, 4], bras: 0.05 },
];
export const FORCE_MAX = 10;
const NOVICES = 2;                   // la force d'un corps qui débute
/** De meilleures armes : ce qu'il en coûte par groupe, et l'âge où on les connaît. */
export const ARMES = [
  { nom: 'De bonnes lances', age: 1, bois: 3, pierre: 4 },
  { nom: 'Arcs et boucliers', age: 3, bois: 6, pierre: 7 },
];
const BRAS_EXERCICE = 0.04;          // par groupe qui s'exerce
const PAR_POINT = 0.08;              // ce qu'un point de force ajoute à chacun
const PAR_ARME = 0.15;
const OUBLI = 4;                     // saisons sans s'exercer ni se battre avant de perdre la main
const DUREE_BLESSURE = 2;            // saisons
const PEUPLE_MIN = 14;               // la guerre ne vide pas un village

const borne = (x, a, b) => (x < a ? a : x > b ? b : x);
const peuple = (t) => t.village?.peuple ?? t.population;
export const corpsDe = (t, q) => t?.village?.corps?.[CORPS[q].id] ?? null;
/** Un mot pour leur force. */
export const motForce = (pts) => (pts >= 9 ? 'redoutés' : pts >= 6 ? 'aguerris' : pts >= 3 ? 'exercés' : 'novices');
/** Combien ils valent chacun, comparés à un habitant qui monte la garde. */
export const valeur = (c, t = null) => (1 + PAR_POINT * c.pts) * (1 + PAR_ARME * c.arme) * (sait(t, 'arc') ? INV.arcForce : 1) * (sait(t, 'metal') ? INV.metalForce : 1);
/** Ce que pèse un corps dans un combat. `partis` : groupes qui sont ailleurs. */
export function gensCorps(t, q, partis = 0) {
  const c = corpsDe(t, q);
  return c ? Math.round(Math.max(0, c.n - partis) * 0.1 * peuple(t) * valeur(c, t)) : 0;
}
/** Les guerriers partis avec une bande ne gardent plus le camp. */
export const guerriersAuCamp = (t) => gensCorps(t, 1, t.village?.raid?.n ?? 0);
/** Ce que les guerriers ajoutent à une bande de `n` : à nombre égal, ils valent mieux. */
export function renfortGuerriers(t, n) {
  const c = corpsDe(t, 1);
  return c ? Math.round(Math.min(c.n, n) * 0.1 * peuple(t) * (valeur(c, t) - 1)) : 0;
}
/** Le gibier en plus grâce aux chasseurs : un multiplicateur. */
export function gainChasse(t) {
  const c = corpsDe(t, 0);
  return c?.n ? 1 + c.n * (0.02 + 0.008 * c.pts) : 1;
}
export const nbBlesses = (t) => (t.village?.blesses ?? []).reduce((n, b) => n + b.n, 0);
/** La part des bras qui manque : guerriers, exercices et blessés. */
export function brasDesCorps(t) {
  const v = t.village;
  if (!v?.corps) return 0;
  let p = nbBlesses(t) / Math.max(1, peuple(t));
  CORPS.forEach((K, q) => { const c = corpsDe(t, q); p += c.n * (K.bras + (c.exerce ? BRAS_EXERCICE : 0)); });
  return p;
}

/** À l'ouverture d'une saison : tout existe déjà, annuler une action rend alors le village exactement comme avant. */
export function ouvrirGuerre(monde) {
  if (!avecGuerre(monde)) return;
  for (const t of monde.tribus) {
    const v = t.village;
    if (!v || v.corps) continue;
    v.corps = Object.fromEntries(CORPS.map((K) => [K.id, { n: 0, pts: NOVICES, arme: 0, faits: [], actif: monde.survie.tour, formes: [], partis: 0, exerce: false, armee: null }]));
    v.blesses = [];
    v.abri = null;
  }
}

// ── Les ordres ──────────────────────────────────────────────────────────────
/** Un groupe de plus coûte aussi les armes des autres. */
export function prixGroupe(t, q) {
  const p = { ...CORPS[q].prix };
  for (let i = 0; i < corpsDe(t, q).arme; i++) { p.bois += ARMES[i].bois; p.pierre += ARMES[i].pierre; }
  return p;
}
export function prixArmes(t, q) {
  const c = corpsDe(t, q);
  const A = ARMES[c.arme];
  return A ? { bois: A.bois * c.n, pierre: A.pierre * c.n } : null;
}
const manque = (v, p) => (v.bois < p.bois ? `Il manque ${p.bois - v.bois} de bois.` : v.pierre < p.pierre ? `Il manque ${p.pierre - v.pierre} de pierre.` : null);
export const maxGroupes = (t, q) => CORPS[q].max[Math.min(5, t.village.age)];
/** Pourquoi on ne peut pas donner cet ordre, ou null. */
export function raisonCorps(monde, t, a) {
  if (!avecGuerre(monde) || !t.village?.corps) return 'Pas encore.';
  const v = t.village;
  if (a.k === 'ab') return v.abri === monde.survie.tour ? 'C’est déjà fait.' : menacesSur(monde, t).some((m) => m.etape === 'marche') || brigandsVus(monde, t) ? null : 'Aucune bande n’arrive.';
  const K = CORPS[a.q];
  const c = K && corpsDe(t, a.q);
  if (!c) return 'Personne à former.';
  if (a.k === 'fo') {
    if (a.n < 0) return c.n ? null : 'Personne à renvoyer.';
    if (c.n >= maxGroupes(t, a.q)) return maxGroupes(t, a.q) ? `Pas plus de ${maxGroupes(t, a.q)} groupe${maxGroupes(t, a.q) > 1 ? 's' : ''} à cet âge.` : 'Il faut d’abord devenir un hameau.';
    return manque(v, prixGroupe(t, a.q));
  }
  if (!c.n) return 'Il faut d’abord former un groupe.';
  if (a.k === 'ex') return c.exerce ? 'Ils s’exercent déjà.' : c.pts >= FORCE_MAX ? 'Ils savent tout faire.' : null;
  if (a.k === 'ar') {
    if (c.armee) return 'De nouvelles armes par saison, pas plus.';
    const A = ARMES[c.arme];
    if (!A) return 'Ils ont les meilleures armes que l’on connaisse.';
    if (v.age < A.age) return A.age === 1 ? 'Il faut d’abord devenir un hameau.' : 'Il faut d’abord devenir un bourg.';
    return manque(v, prixArmes(t, a.q));
  }
  return 'Ordre inconnu.';
}
export function appliquerCorps(monde, t, a) {
  if (raisonCorps(monde, t, a)) return false;
  const v = t.village;
  if (a.k === 'ab') { v.abri = monde.survie.tour; return true; }
  const c = corpsDe(t, a.q);
  if (a.k === 'fo') {
    if (a.n < 0) { c.n--; c.partis++; return true; }
    const p = prixGroupe(t, a.q);
    v.bois -= p.bois;
    v.pierre -= p.pierre;
    c.n++;
    c.formes.push(p);
  } else if (a.k === 'ex') c.exerce = true;
  else {
    const p = prixArmes(t, a.q);
    v.bois -= p.bois;
    v.pierre -= p.pierre;
    c.arme++;
    c.armee = p;
  }
  return true;
}
export function annulerCorps(monde, t, a) {
  const v = t.village;
  if (a.k === 'ab') { v.abri = null; return; }
  const c = corpsDe(t, a.q);
  if (a.k === 'fo' && a.n < 0) { c.n++; c.partis--; return; }
  if (a.k === 'ex') { c.exerce = false; return; }
  const p = a.k === 'fo' ? c.formes.pop() : c.armee;
  if (!p) return;
  v.bois += p.bois;
  v.pierre += p.pierre;
  if (a.k === 'fo') c.n--;
  else { c.arme--; c.armee = null; }
}

// ── Le prix d'un combat ─────────────────────────────────────────────────────
export const seMetALAbri = (monde, t, tour = monde.survie.tour) => t.village?.abri != null && t.village.abri === tour;
/**
 * Ce que coûte un combat entre `gens` assaillants et `force` défenseurs : { eux, nous, blessesEux, blessesNous }.
 * À deux contre un, ceux qui défendent n'ont pas de mort.
 * `eux` : la tribu `a` qui attaque ; `nous` : la tribu `o` qui défend. `fin` : 'repousses', 'vivres', 'degats' ou 'abri'.
 */
export function prixDuCombat(monde, a, o, gens, force, fin, protege = false) {
  if (fin === 'abri') return { eux: 0, nous: 0, blessesEux: 0, blessesNous: 0 };
  const r = Math.max(0.2, force / gens);
  const [pourNous, pourEux] = VIES[tactiqueDe(o)];
  const garde = (t) => { const c = corpsDe(t, 1); return c?.n ? 1 - 0.04 * c.pts - 0.08 * c.arme : 1; };
  const eux = gens * (fin === 'repousses' ? 0.22 * Math.min(1.6, r) : 0.12 * r) * garde(a) * pourEux;
  const nous = gens * (fin === 'repousses' ? 0.17 * borne(2 - r, 0, 1) : fin === 'vivres' ? 0.2 : 0.32) * garde(o) * (protege ? 0.6 : 1) * pourNous;
  const compte = (t, x) => borne(Math.round(x), 0, Math.max(0, Math.min(Math.floor(t.population * 0.12), t.population - PEUPLE_MIN)));
  return { eux: compte(a, eux), nous: compte(o, nous), blessesEux: Math.ceil(eux * 1.2), blessesNous: Math.ceil(nous * 1.2) };
}
/** Les morts et les blessés d'une tribu. Nos morts ont leurs tombes, près du camp. */
export function porterLeDeuil(monde, t, morts, blesses, tour) {
  t.population -= morts;
  const dernier = t.bilans?.at(-1);
  if (dernier && morts) dernier.population = t.population;
  if (blesses > 0) t.village.blesses.push({ n: Math.min(blesses, Math.floor(t.population * 0.2)), jusqu: tour + DUREE_BLESSURE });
  if (!morts) return;
  t.moral = borne(t.moral - Math.min(8, 2 * morts), 0, 100);
  if (!t.joueur || !monde.culture) return;
  const { x, y } = t.position;
  let m = monde.culture.monuments.find((z) => z.type === 'guerre' && z.tribu === t.id && Math.hypot(z.x - x, z.y - y) <= 8);
  if (!m) { poserMonument(monde, t, 'guerre', y * monde.N + x, 4); m = monde.culture.monuments.at(-1); }
  m.morts = (m.morts ?? 0) + morts;
}
/** Une décision ou un combat qui les rend plus forts ou plus faibles. On garde les six derniers. */
export function endurcir(t, q, d, texte, tour) {
  const c = corpsDe(t, q);
  if (!c?.n || !d) return;
  const avant = c.pts;
  c.pts = borne(c.pts + d, 0, FORCE_MAX);
  if (c.pts === avant && d > 0) return;
  c.faits.unshift({ d, texte, tour });
  c.faits.length = Math.min(6, c.faits.length);
}

/** À la fin d'une saison : ce que nos décisions ont fait d'eux. */
export function apresGuerre(monde, bilans) {
  if (!avecGuerre(monde)) return;
  const tour = monde.survie.tour - 1;
  for (const t of monde.tribus) {
    const v = t.village;
    if (t.disparue || !v?.corps) continue;
    const bilan = bilans.find((b) => b.tribu === t);
    CORPS.forEach((K, q) => {
      const c = corpsDe(t, q);
      if (!c.n) { c.pts = NOVICES; c.arme = 0; c.faits = []; } else {
        const nouveaux = Math.min(c.n, c.formes.length);
        if (nouveaux && c.n > nouveaux && c.pts > NOVICES) {
          const pts = Math.round((c.pts * (c.n - nouveaux) + NOVICES * nouveaux) / c.n);
          endurcir(t, q, pts - c.pts, 'Des novices les rejoignent', tour);
        }
        if (nouveaux || (K.id === 'chasse' && (bilan?.bandes ?? []).filter((b) => b.a === 'chasse').length >= c.n)) c.actif = tour;
        if (c.exerce) { endurcir(t, q, 2, 'Une saison d’exercice', tour); c.actif = tour; }
        if ((bilan?.manque ?? 0) > 0.05) endurcir(t, q, -2, 'La faim', tour);
        else if (t.moral < 40) endurcir(t, q, -1, 'Le cœur n’y est plus', tour);
        else if (t.moral >= 85 && c.pts < 6 && tour % 2 === 0) endurcir(t, q, 1, 'Une tribu fière d’eux', tour);
        if (tour - c.actif >= OUBLI && c.pts > NOVICES) endurcir(t, q, -1, 'Ils perdent la main', tour);
      }
      c.formes = [];
      c.partis = 0;
      c.exerce = false;
      c.armee = null;
    });
    v.blesses = v.blesses.filter((b) => b.jusqu > tour);
    v.abri = null;
    delete v.tactique;
  }
}
/** Pour l'affichage : ce qui arrivera si la bande `m` arrive ainsi, et ce qu'il en coûtera. */
export function direCombat(monde, t, m, bandes) {
  const abri = seMetALAbri(monde, t);
  const f = defense(monde, t, m.but, bandes, true);
  const fin = abri ? 'abri' : issue(m.gens, f.total);
  return { fin, ...prixDuCombat(monde, m.de, t, m.gens, f.total, fin, f.protege) };
}
