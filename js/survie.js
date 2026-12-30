// survie.js — Jalon 2 : se nourrir, se déplacer, camper. Les pistes se creusent.
// Comme monde.js, ce module ne dépend pas de Three.js : il tourne aussi dans Node,
// ce qui permet de simuler des dizaines d'années pour équilibrer les règles.
//
// Unité de nourriture : la ration = ce que mange une personne pendant une saison.
// Toutes les tribus, celle du joueur comprise, suivent exactement les mêmes règles.
//
// La culture (culture.js) agit ici par deux objets posés sur chaque tribu :
//   tribu.mods   : effets durables des coutumes, traditions et lois (savoir-faire, marche, conservation…) ;
//   tribu.saison : effets de la saison en cours, nés des réponses au conseil (rationner, fumer la viande…).
// Sans eux, les règles du jalon 2 s'appliquent telles quelles.

import { creerAleatoire } from './bruit.js';
import { GAIN as INV, sait } from './inventions.js';
import { brasDesMetiers, equipe, GAIN_FROID, GAIN_OUTILS } from './metiers.js';
import { perteDeMarche } from './routes.js';
import { AIDE_ALLIEE, avecConflits, brasEnArmes, estCede } from './conflits.js';
import { brasDesCorps, gainChasse } from './guerriers.js';
import { EAU, SOUS_GLACE, percent, etatEau, peche as PECHE_EAU, poissonCours, preparerEaux, saisonPoisson } from './eaux.js';
import { brasDesBatiments, estLibre } from './emplois.js';
import { avecSaisons, ouvrirSaison, retourNature } from './saisons.js';
import { BIOME, SEUIL_RIVIERE, SEUIL_FLEUVE, SAISONS, temperatureSaison, direction8 } from './monde.js';

export const RAYON_ZONE = 7;        // km : on chasse et on cueille autour du camp
export const MARCHE_MAX = 70;       // effort de marche possible en une saison (≈ km sur terrain plat)
export const SEUIL_SENTIER = 0.5;   // usure à partir de laquelle un passage se voit (un seul passage reste visible quelques années)
export const SEUIL_PISTE = 4;       // usure à partir de laquelle la marche y devient plus facile
export const SEUIL_CHEMIN = 9;      // … et à partir de laquelle on borde la piste de pierres : un vrai chemin
export const ACTIVITES = ['chasse', 'cueillette', 'peche'];
export const NOMS_ACTIVITES = { chasse: 'Chasse', cueillette: 'Cueillette', peche: 'Pêche' };

const PART_ACTIFS = 0.6;            // part de la tribu qui part chasser, cueillir ou pêcher
const TAUX = 3.2;                     // rations rapportées par actif et par saison, sur une terre intacte
const PRELEVEMENT = 0.7;            // vider une zone la réduit de 70 %
const REGEN = { chasse: 0.14, cueillette: 0.45, peche: 0.3 };
export const PORTAGE = 2.5;                  // rations transportables par personne
const VISION = 9;                   // km vus autour du camp
const VISION_DEPART = 18;           // le pays natal est connu
const USURE_DECLIN = 0.96;          // les passages abandonnés s'effacent lentement
const MORAL_CALME = 60;             // l'humeur d'une tribu à qui rien de particulier n'arrive
export const BANDES = 10;           // les bras de la tribu partent en dix bandes, chacune vers son lieu de travail
const RAYON_BANDE = 3;              // km parcourus par une bande autour de son lieu de travail
const ECHELLE_BANDE = 1.3;            // réglage : ce qu'une bande trouve autour d'elle

// Réglage mesuré sur 30 ans : rester sur place coûte sans tuer d'office.
const LASSITUDE_PAS = 0.03;
const LASSITUDE_MIN = 0.8;
/** Une bande qui récolte de la nourriture (les autres sont à un rite, au bois, à la pierre ou montent la garde). */
export const estRecolte = (b) => ACTIVITES.includes(b.a);
const batisseurs = (monde) => monde.batir != null && (monde.survie?.tour ?? 0) >= monde.batir;
const MAX_CHANTIER = 6;
const MAX_GARDES = 4;
export const MAX_RITES = 3;        // bandes que l'on peut retirer de la récolte pour un rite ou une exploration
/**
 * Une partie commencée avant les rites posés sur la carte se rejoue avec ses anciennes règles
 * jusqu'à la saison `monde.bascule`, puis continue avec les nouvelles.
 */
export const nouvellesRegles = (monde) => (monde.survie?.tour ?? 0) >= (monde.bascule ?? 0);

const borne = (x, a, b) => (x < a ? a : x > b ? b : x);
const arrondi = (x) => Math.round(x);

// ── Ce que chaque milieu offre, par saison (printemps, été, automne, hiver) ──
const CHASSE = {
  [BIOME.FORET]: 0.45, [BIOME.TAIGA]: 0.48, [BIOME.PRAIRIE]: 0.55, [BIOME.STEPPE]: 0.47, [BIOME.SAVANE]: 0.62,
  [BIOME.JUNGLE]: 0.4, [BIOME.PLAINE]: 0.45, [BIOME.TOUNDRA]: 0.44, [BIOME.GARRIGUE]: 0.32, [BIOME.MARAIS]: 0.3,
  [BIOME.DESERT]: 0.05, [BIOME.PLAGE]: 0.1, [BIOME.ROCHE]: 0.1,
};
const CUEILLETTE = {
  [BIOME.FORET]: [0.35, 0.7, 0.9, 0.04], [BIOME.TAIGA]: [0.08, 0.35, 0.5, 0], [BIOME.PRAIRIE]: [0.28, 0.45, 0.45, 0.02],
  [BIOME.STEPPE]: [0.18, 0.28, 0.25, 0.02], [BIOME.PLAINE]: [0.45, 0.7, 0.8, 0.08], [BIOME.GARRIGUE]: [0.3, 0.55, 0.55, 0.12],
  [BIOME.MARAIS]: [0.35, 0.45, 0.35, 0.06], [BIOME.TOUNDRA]: [0.04, 0.28, 0.25, 0], [BIOME.ROCHE]: [0.02, 0.08, 0.06, 0],
  [BIOME.DESERT]: [0.03, 0.03, 0.03, 0.03], [BIOME.PLAGE]: [0.05, 0.08, 0.08, 0.03],
  // Sous les tropiques, l'« hiver » est la saison sèche.
  [BIOME.SAVANE]: [0.35, 0.55, 0.45, 0.15], [BIOME.JUNGLE]: [0.7, 0.8, 0.75, 0.55],
};
const SAISON_CHASSE = [0.95, 1, 1.3, 0.85]; // à l'automne, le gibier est gras
const SAISON_TROUPEAU = [0.8, 1.2, 1.1, 0.65]; // les grands troupeaux suivent les saisons

/** Prépare l'état de survie d'un monde : abondances, usure du sol, camps passés. */
export function initialiserSurvie(monde) {
  const { N } = monde;
  const NN = N * N;
  const pot = {};
  for (const a of ACTIVITES) pot[a] = Array.from({ length: 4 }, () => new Float32Array(NN));
  const ajouterTache = (tab, x0, y0, rayon, valeur, filtre) => {
    for (let dy = -rayon; dy <= rayon; dy++) {
      for (let dx = -rayon; dx <= rayon; dx++) {
        const x = x0 + dx;
        const y = y0 + dy;
        const d = Math.hypot(dx, dy);
        if (d > rayon || x < 0 || y < 0 || x >= N || y >= N) continue;
        const c = y * N + x;
        if (filtre && !filtre(c)) continue;
        tab[c] += valeur * (1 - d / (rayon + 1));
      }
    }
  };
  const terre = (c) => !monde.ocean[c] && monde.lacId[c] < 0;
  const eau = (c) => monde.ocean[c] || monde.lacId[c] >= 0 || monde.riviere[c];

  const eaux = preparerEaux(monde, monde.tribus.map((t) => t.position.y * N + t.position.x));
  for (let s = 0; s < 4; s++) {
    const ch = pot.chasse[s];
    const cu = pot.cueillette[s];
    const pe = pot.peche[s];
    for (let c = 0; c < NN; c++) {
      const bm = monde.biome[c];
      const T = monde.temp[c];
      const tropical = T >= 20;
      const Ts = temperatureSaison(monde, c, s);
      if (terre(c)) {
        ch[c] = (CHASSE[bm] ?? 0) * (tropical ? 1 : SAISON_CHASSE[s]) * (Ts < -2 ? 0.8 : 1);
        cu[c] = (CUEILLETTE[bm]?.[s] ?? 0) * (Ts < -2 ? 0 : 1);
      }
      if (monde.riviere[c]) pe[c] = poissonCours(monde, c);
      else if (monde.lacId[c] >= 0) pe[c] = monde.lacs[monde.lacId[c]].sale ? 0.08 : 0.45;
      else if (monde.ocean[c] && monde.distMer[c] === 0) {
        // Pas encore de bateaux : seule la bande côtière compte.
        const i = c % N;
        const j = (c / N) | 0;
        let rivage = false;
        for (let dy = -1; dy <= 1 && !rivage; dy++) {
          for (let dx = -1; dx <= 1; dx++) {
            const x = i + dx;
            const y = j + dy;
            if (x >= 0 && y >= 0 && x < N && y < N && !monde.ocean[y * N + x]) { rivage = true; break; }
          }
        }
        if (rivage) pe[c] = 0.5;
      }
      if (pe[c]) pe[c] *= saisonPoisson(monde, c, s) * (eaux[s][c] === EAU.GELEE && percent(monde) ? SOUS_GLACE : PECHE_EAU[eaux[s][c]]); // à sec : rien ; sous la glace : un peu, et bien plus dans le Grand Nord
    }
    for (const r of monde.ressources) {
      const Ts = temperatureSaison(monde, r.c, s);
      if (r.type === 'gibier') ajouterTache(ch, r.x, r.y, 3, 0.8, terre);
      else if (r.type === 'troupeau') ajouterTache(ch, r.x, r.y, 4, 1.35 * SAISON_TROUPEAU[s], terre);
      else if (r.type === 'baies' && Ts > -1) ajouterTache(cu, r.x, r.y, 3, [0.3, 0.9, 1, 0.05][s], terre);
      else if (r.type === 'poisson') ajouterTache(pe, r.x, r.y, 2, 1.2 * saisonPoisson(monde, r.c, s) * PECHE_EAU[eaux[s][r.c] || EAU.HAUTE], (c) => eau(c) && eaux[s][c] !== EAU.SEC);
      else if (r.type === 'coquillages') ajouterTache(pe, r.x, r.y, 2, 0.9);
    }
  }

  // Cases de la zone autour d'un camp, avec un poids qui baisse avec la distance.
  const zone = [];
  for (let dy = -RAYON_ZONE; dy <= RAYON_ZONE; dy++) {
    for (let dx = -RAYON_ZONE; dx <= RAYON_ZONE; dx++) {
      const d = Math.hypot(dx, dy);
      if (d <= RAYON_ZONE) zone.push({ dx, dy, poids: d <= 3 ? 1 : 1 - 0.5 * (d - 3) / (RAYON_ZONE - 3) });
    }
  }

  // Cases autour du lieu de travail d'une bande : tout près on prend tout, au bout du rayon un peu.
  const territoire = [];
  for (let dy = -RAYON_BANDE; dy <= RAYON_BANDE; dy++) {
    for (let dx = -RAYON_BANDE; dx <= RAYON_BANDE; dx++) {
      const d = Math.hypot(dx, dy);
      if (d <= RAYON_BANDE) territoire.push({ dx, dy, poids: d <= 1.5 ? 1 : 1 - 0.65 * (d - 1.5) / (RAYON_BANDE - 1.5) });
    }
  }

  const gues = new Set(monde.lieux.filter((l) => l.type === 'gue').map((l) => l.c));
  return {
    pot,
    eaux,
    abondance: { chasse: new Float32Array(NN).fill(1), cueillette: new Float32Array(NN).fill(1), peche: new Float32Array(NN).fill(1) },
    usure: new Map(),       // passage entre deux cases voisines → usure
    usureCase: new Float32Array(NN),
    campements: new Map(),  // case → nombre de saisons passées là
    zone,
    territoire,
    gues,
    rng: creerAleatoire(`strates:${monde.graine}:survie`),
    tour: 0,
    climat: { facteur: 1, evenement: null },
  };
}

/** Prépare une tribu pour le jalon 2 : vivres, moral, carte connue. */
export function equiperTribu(monde, tribu) {
  tribu.vivres = Math.round(tribu.population * 1.2);
  tribu.moral = 70;
  tribu.disparue = false;
  tribu.repartition = { chasse: 0.4, cueillette: 0.4, peche: 0.2 };
  tribu.connu = new Uint8Array(monde.N * monde.N);
  reveler(monde, tribu, tribu.position.x, tribu.position.y, VISION_DEPART);
  tribu.bilans = [];
  return tribu;
}

/** La tribu découvre les cases autour d'un point. Renvoie les lieux et ressources nouvellement vus. */
export function reveler(monde, tribu, x0, y0, rayon) {
  const { N } = monde;
  const r2 = rayon * rayon;
  let nouvelles = 0;
  for (let dy = -rayon; dy <= rayon; dy++) {
    for (let dx = -rayon; dx <= rayon; dx++) {
      if (dx * dx + dy * dy > r2) continue;
      const x = x0 + dx;
      const y = y0 + dy;
      if (x < 0 || y < 0 || x >= N || y >= N) continue;
      const c = y * N + x;
      if (!tribu.connu[c]) { tribu.connu[c] = 1; nouvelles++; }
    }
  }
  return nouvelles;
}

const visionDepuis = (monde, c, tribu) => VISION + Math.round(borne((monde.alt[c] - 150) / 140, 0, 14)) + (tribu?.mods?.vision ?? 0);

// ── Déplacements ────────────────────────────────────────────────────────────
/** Effort pour entrer dans une case (∞ si impossible), hors rivière. */
function coutCase(monde, survie, c, saison) {
  if (monde.ocean[c] || monde.lacId[c] >= 0) return Infinity;
  const bm = monde.biome[c];
  if (bm === BIOME.GLACIER) return Infinity;
  let k = 1;
  if (bm === BIOME.FORET || bm === BIOME.TAIGA) k = 1.5;
  else if (bm === BIOME.JUNGLE) k = 2;
  else if (bm === BIOME.MARAIS) k = 2.4;
  else if (bm === BIOME.ROCHE) k = 2.2;
  else if (bm === BIOME.DESERT) k = 1.3;
  k *= 1 + monde.pente[c] * 6;
  if (temperatureSaison(monde, c, saison) < -2) k *= 1.5; // la neige ralentit
  return k;
}

/** Effort pour traverser une rivière dans une case. */
function coutRiviere(monde, survie, c, saison) {
  if (!monde.riviere[c] || survie.gues.has(c)) return 0;
  const e = etatEau(monde, c, saison);
  if (e === EAU.SEC) return 0; // on marche dans le lit
  if (e === EAU.GELEE) return 0.5;
  const f = monde.flux[c];
  return (f >= SEUIL_FLEUVE ? 10 : f >= SEUIL_RIVIERE * 4 ? 4 : 1.5) * (e === EAU.BASSE ? 0.4 : e === EAU.CRUE ? 1.3 : 1);
}

const cleArete = (a, b) => (a < b ? a * 65536 + b : b * 65536 + a);

/** Une piste usée facilite la marche (davantage pour une tribu qui suit les chemins des ancêtres). */
function facteurPiste(survie, a, b, tribu) {
  const u = survie.usure.get(cleArete(a, b)) ?? 0;
  return 1 - (tribu?.mods?.piste ?? 0.4) * Math.min(1, u / SEUIL_PISTE);
}

/**
 * Chemins les moins pénibles depuis le camp d'une tribu, à travers les cases qu'elle connaît.
 * Renvoie { cout, prec } : effort pour atteindre chaque case (∞ sinon) et case précédente.
 */
export function explorerDepuis(monde, survie, tribu, saison, limite = MARCHE_MAX) {
  const { N } = monde;
  const NN = N * N;
  const cout = new Float32Array(NN).fill(Infinity);
  const prec = new Int32Array(NN).fill(-1);
  const depart = tribu.position.y * N + tribu.position.x;
  cout[depart] = 0;
  // Tas binaire minimal sur (coût, case).
  const tasC = new Float32Array(NN * 2);
  const tasV = new Int32Array(NN * 2);
  let n = 0;
  const pousser = (k, v) => {
    let i = n++;
    tasC[i] = k; tasV[i] = v;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (tasC[p] <= tasC[i]) break;
      [tasC[p], tasC[i]] = [tasC[i], tasC[p]];
      [tasV[p], tasV[i]] = [tasV[i], tasV[p]];
      i = p;
    }
  };
  const extraire = () => {
    const v = tasV[0];
    n--;
    tasC[0] = tasC[n]; tasV[0] = tasV[n];
    let i = 0;
    for (;;) {
      const g = 2 * i + 1;
      const d = g + 1;
      let m = i;
      if (g < n && tasC[g] < tasC[m]) m = g;
      if (d < n && tasC[d] < tasC[m]) m = d;
      if (m === i) break;
      [tasC[m], tasC[i]] = [tasC[i], tasC[m]];
      [tasV[m], tasV[i]] = [tasV[i], tasV[m]];
      i = m;
    }
    return v;
  };
  pousser(0, depart);
  const fini = new Uint8Array(NN);
  while (n) {
    const c = extraire();
    if (fini[c]) continue;
    fini[c] = 1;
    const i = c % N;
    const j = (c / N) | 0;
    for (let dj = -1; dj <= 1; dj++) {
      for (let di = -1; di <= 1; di++) {
        if (!di && !dj) continue;
        const x = i + di;
        const y = j + dj;
        if (x < 0 || y < 0 || x >= N || y >= N) continue;
        const v = y * N + x;
        if (fini[v] || !tribu.connu[v]) continue;
        const base = coutCase(monde, survie, v, saison);
        if (base === Infinity) continue;
        const pas = (di && dj ? Math.SQRT2 : 1) * base * facteurPiste(survie, c, v, tribu) + coutRiviere(monde, survie, v, saison);
        const total = cout[c] + pas;
        if (total > limite || total >= cout[v]) continue;
        cout[v] = total;
        prec[v] = c;
        pousser(total, v);
      }
    }
  }
  return { cout, prec };
}

/** Liste des cases d'un chemin, du camp à la destination. */
export function chemin(exploration, arrivee) {
  const pts = [];
  for (let c = arrivee; c >= 0; c = exploration.prec[c]) pts.push(c);
  return pts.reverse();
}

/** Raison pour laquelle on ne peut pas camper sur une case, ou null. */
export function raisonInterdite(monde, c) {
  if (monde.ocean[c]) return 'C’est la mer.';
  if (monde.lacId[c] >= 0) return 'C’est un lac.';
  if (monde.riviere[c]) return 'On ne campe pas dans le lit d’une rivière.';
  if (monde.biome[c] === BIOME.GLACIER) return 'La glace ne laisse rien vivre.';
  if (monde.pente[c] > 0.3) return 'La pente est trop raide pour dresser les tentes.';
  if (monde.distEau[c] > 3) return 'Pas d’eau douce à moins de 3 km.';
  return null;
}

/** Part de la saison perdue en marche, pour un effort donné (moins pour une tribu de marcheurs). */
export const perteMarche = (effort, tribu) => borne(effort / MARCHE_MAX, 0, 1) * 0.5 * (tribu?.mods?.marche ?? 1);

// ── Nourriture ──────────────────────────────────────────────────────────────
/** Réserve de nourriture disponible autour d'une case, par activité, pour une saison. */
export function reserveZone(monde, survie, c0, saison, climat = survie.climat) {
  const { N } = monde;
  const x0 = c0 % N;
  const y0 = (c0 / N) | 0;
  const z = { chasse: 0, cueillette: 0, peche: 0 };
  for (const { dx, dy, poids } of survie.zone) {
    const x = x0 + dx;
    const y = y0 + dy;
    if (x < 0 || y < 0 || x >= N || y >= N) continue;
    const c = y * N + x;
    z.chasse += survie.pot.chasse[saison][c] * survie.abondance.chasse[c] * poids;
    z.cueillette += survie.pot.cueillette[saison][c] * survie.abondance.cueillette[c] * poids;
    z.peche += survie.pot.peche[saison][c] * survie.abondance.peche[c] * poids;
  }
  const e = climat.evenement;
  for (const a of ACTIVITES) z[a] *= climat.facteur * (e?.effets?.[a] ?? 1);
  return z;
}

/** Bras disponibles, compte tenu du moral, de la marche, des clans qui boudent et des tâches de la saison. */
/**
 * Ce qui reste de bras au pays : chaque éclaireur parti en emmène un dixième (règle en vigueur quand `village.engage` est vrai),
 * chaque atelier au travail en occupe un autre ; de bons outils font travailler mieux ceux qui restent.
 */
export function brasAuPays(tribu) {
  const v = tribu.village;
  if (!v) return 1;
  if (!v.engage) return Math.max(0.3, 1 - brasDesBatiments(tribu));
  const partis = partEclaireurs(tribu);
  if (!v.metiers) return Math.max(0.3, 1 - partis - brasDesBatiments(tribu, partis));
  // Les bandes parties en armes manquent au pays ; les alliées, elles, prêtent des bras.
  const armes = v.conflits ? brasEnArmes(v) : 0;
  const aide = v.conflits ? 1 + AIDE_ALLIEE * Object.keys(v.pactes ?? {}).length : 1;
  const loin = partis + armes + brasDesCorps(tribu);
  return Math.max(0.3, 1 - loin - (estLibre(tribu) ? 0 : brasDesMetiers(v)) - brasDesBatiments(tribu, loin)) * (1 + GAIN_OUTILS * (sait(tribu, 'metal') ? INV.outils : 1) * equipe(tribu, 'outils')) * aide;
}
/** Un éclaireur emmène un dixième des bras d'un petit camp ; à partir du village, il part à deux. */
const partEclaireurs = (t) => t.village.batiments.filter((b) => b.type === 'eclaireur').length * (estLibre(t) ? Math.min(0.1, 2 / Math.max(1, t.population * PART_ACTIFS)) : 0.1);
/** La part des bras qui n'est pas au pays : éclaireurs, bandes en armes, chasseurs et guerriers. */
export function brasAuLoin(tribu) {
  const v = tribu.village;
  if (!v?.engage) return 0;
  return partEclaireurs(tribu) + (v.metiers && v.conflits ? brasEnArmes(v) : 0) + (v.metiers ? brasDesCorps(tribu) : 0);
}
const effortTribu = (tribu, perte) => brasAuPays(tribu) * tribu.population * PART_ACTIFS * (1 - perte) * (0.75 + tribu.moral / 400)
  * (tribu.mods?.effort ?? 1) * (tribu.saison?.effort ?? 1);
/** Savoir-faire d'une tribu dans une activité (1 : rien de particulier). */
const savoir = (tribu, a) => (tribu.mods?.savoir?.[a] ?? 1) * (a === 'chasse' ? gainChasse(tribu) * (sait(tribu, 'arc') ? INV.arc : 1) : a === 'cueillette' && sait(tribu, 'panier') ? INV.panier : 1);

/** Récolte d'une activité : rendement décroissant quand la zone s'épuise. */
const recolter = (reserve, effort) => (reserve > 1e-6 ? reserve * (1 - Math.exp(-(effort * TAUX) / reserve)) : 0);

/**
 * Prévision d'une saison pour une tribu, sur une case donnée : les bandes données,
 * ou, à défaut, celles que les anciens placeraient pour cette répartition.
 */
export function prevoir(monde, survie, tribu, c, saison, repartition, perte = 0, bandes = null) {
  const liste = bandes ?? placerBandes(monde, survie, tribu, c, saison, repartition, perte);
  const r = recolteBandes(monde, survie, tribu, c, saison, liste, perte);
  return { parActivite: r.parActivite, parBande: r.parBande, total: r.total, bandes: liste, besoin: besoinTribu(monde, tribu, c, saison) };
}

// ── Les bandes : chaque dixième des bras part travailler à un endroit précis ──
export const eauCase = (monde, c) => monde.ocean[c] || monde.lacId[c] >= 0 || monde.riviere[c];
const distanceCases = (N, a, b) => Math.hypot((a % N) - (b % N), ((a / N) | 0) - ((b / N) | 0));
/** Une bande se pose sur la terre ferme, dans la zone du camp (les pêcheurs, sur la rive). */
export function caseBandeValide(monde, c0, c, tribu = null) {
  if (c == null || c < 0 || c >= monde.N * monde.N || eauCase(monde, c) || (tribu && estCede(monde, tribu, c))) return false;
  return distanceCases(monde.N, c0, c) <= RAYON_ZONE + 0.01;
}
/** Une bande qui va loin du camp perd du temps à marcher ; moins sur une piste, et presque rien sur une route. */
const marcheVers = (monde, c0, c) => 1 - perteDeMarche(monde, c0, c, 0.05 * Math.max(0, distanceCases(monde.N, c0, c) - 2));
const facteursClimat = (climat) => Object.fromEntries(ACTIVITES.map((a) => [a, climat.facteur * (climat.evenement?.effets?.[a] ?? 1)]));
/**
 * Un camp tenu trop longtemps : après trois saisons, le gibier s'éloigne et les abords se vident.
 * Part de la récolte qui reste (1 : rien de perdu) ; elle remonte dès que l'on s'installe à plus de 7 km.
 */
export function lassitudeCamp(monde, tribu, c0) {
  const s = tribu.sejour;
  if (!s || distanceCases(monde.N, c0, s.c) > RAYON_ZONE) return 1;
  return Math.max(LASSITUDE_MIN, 1 - LASSITUDE_PAS * Math.max(0, s.n - 3));
}
/** La rivière, elle, se renouvelle : la pêche souffre deux fois moins. */
const lassitude = (f, a) => (a === 'peche' ? (1 + f) / 2 : f);

/** Répartition (en parts) d'une liste de bandes ; celles qui sont à un rite ne comptent dans aucune activité. */
export function repartitionDe(bandes) {
  const r = { chasse: 0, cueillette: 0, peche: 0 };
  for (const b of bandes) if (estRecolte(b)) r[b.a] += 1 / bandes.length;
  for (const a of ACTIVITES) r[a] = Math.round(r[a] * 10) / 10;
  return r;
}
/** Nombre de bandes par activité, pour une répartition (arrondie à la bande près ; 10 bandes, moins celles des rites). */
export function comptes(repartition, bras = BANDES) {
  const parts = ACTIVITES.map((a) => ({ a, v: Math.max(0, repartition?.[a] ?? 0) }));
  const total = parts.reduce((s, p) => s + p.v, 0) || 1;
  const n = {};
  let reste = bras;
  for (const p of parts) { p.v = (p.v / total) * bras; n[p.a] = Math.floor(p.v + 1e-9); reste -= n[p.a]; }
  parts.sort((p, q) => (q.v - Math.floor(q.v + 1e-9)) - (p.v - Math.floor(p.v + 1e-9)));
  for (let k = 0; k < reste; k++) n[parts[k % parts.length].a] += 1;
  return n;
}

/** Ce qu'une bande trouve autour de son lieu de travail, compte tenu de ce que d'autres y ont déjà pris. */
function reserveBande(monde, survie, a, c, saison, facteur, pris) {
  const { N } = monde;
  const NN = N * N;
  const x0 = c % N;
  const y0 = (c / N) | 0;
  const pot = survie.pot[a][saison];
  const ab = survie.abondance[a];
  const base = ACTIVITES.indexOf(a) * NN;
  let z = 0;
  for (const { dx, dy, poids } of survie.territoire) {
    const x = x0 + dx;
    const y = y0 + dy;
    if (x < 0 || y < 0 || x >= N || y >= N) continue;
    const v = y * N + x;
    const p = pot[v];
    if (!p) continue;
    z += p * ab[v] * poids * (pris.get(base + v) ?? 1);
  }
  return z * facteur * ECHELLE_BANDE;
}
/** Une bande a pris une part `frac` autour d'elle : on le note dans `pris`. */
function noterPrise(monde, survie, a, c, frac, pris) {
  if (frac <= 0) return;
  const { N } = monde;
  const base = ACTIVITES.indexOf(a) * N * N;
  const x0 = c % N;
  const y0 = (c / N) | 0;
  for (const { dx, dy, poids } of survie.territoire) {
    const x = x0 + dx;
    const y = y0 + dy;
    if (x < 0 || y < 0 || x >= N || y >= N) continue;
    const k = base + y * N + x;
    pris.set(k, (pris.get(k) ?? 1) * (1 - frac * poids));
  }
}

/**
 * Récolte des bandes, l'une après l'autre : deux bandes au même endroit se partagent ce qu'il offre.
 * Sans `appliquer`, rien ne change dans le monde (prévision) ; sinon la nature s'appauvrit là où l'on a travaillé.
 */
export function recolteBandes(monde, survie, tribu, c0, saison, bandes, perte = 0, appliquer = false) {
  const { N } = monde;
  const E = effortTribu(tribu, perte) / BANDES;
  const f = facteursClimat(survie.climat);
  const las = lassitudeCamp(monde, tribu, c0);
  const pris = new Map();
  const parBande = [];
  const parActivite = { chasse: 0, cueillette: 0, peche: 0 };
  let total = 0;
  for (const b of bandes) {
    if (!estRecolte(b)) { parBande.push(0); continue; }
    const z = reserveBande(monde, survie, b.a, b.c, saison, f[b.a], pris);
    const e = E * savoir(tribu, b.a) * marcheVers(monde, c0, b.c);
    const r = recolter(z, e) * lassitude(las, b.a);
    parBande.push(r);
    parActivite[b.a] += r;
    total += r;
    noterPrise(monde, survie, b.a, b.c, z > 1e-6 ? (r / z) * PRELEVEMENT : 0, pris);
  }
  if (appliquer) {
    const NN = N * N;
    for (const [k, m] of pris) survie.abondance[ACTIVITES[Math.floor(k / NN)]][k % NN] *= m;
  }
  return { parBande, parActivite, total };
}

/** Les cases de la zone où une bande peut se poser, de la plus proche à la plus lointaine. */
function casesDeLaZone(monde, survie, c0, tribu) {
  const { N } = monde;
  const x0 = c0 % N;
  const y0 = (c0 / N) | 0;
  const liste = [];
  for (const { dx, dy } of survie.zone) {
    const x = x0 + dx;
    const y = y0 + dy;
    if (x < 0 || y < 0 || x >= N || y >= N) continue;
    const c = y * N + x;
    if (!eauCase(monde, c) && !estCede(monde, tribu, c)) liste.push(c); // on ne récolte plus sur un lieu cédé
  }
  return liste;
}

/** La meilleure place pour une nouvelle bande d'une activité, compte tenu des bandes déjà posées. */
function meilleurePlace(monde, survie, tribu, c0, saison, a, candidats, E, f, pris) {
  const { N } = monde;
  let meilleur = c0;
  let valeur = -1;
  const e0 = E * savoir(tribu, a);
  for (const c of candidats) {
    const z = reserveBande(monde, survie, a, c, saison, f[a], pris);
    const v = recolter(z, e0 * marcheVers(monde, c0, c));
    if (v > valeur + 1e-9) { valeur = v; meilleur = c; }
  }
  return meilleur;
}

/**
 * Les anciens placent les bandes : chacune là où elle rapportera le plus, sans marcher sur les autres.
 * `garder` : bandes déjà posées (par le joueur) qui restent où elles sont ; on complète jusqu'à la répartition voulue.
 */
export function placerBandes(monde, survie, tribu, c0, saison, repartition, perte = 0, bras = BANDES) {
  const n = comptes(repartition, bras);
  const candidats = casesDeLaZone(monde, survie, c0, tribu);
  const E = effortTribu(tribu, perte) / BANDES;
  const f = facteursClimat(survie.climat);
  const pris = new Map();
  const bandes = [];
  for (const a of ACTIVITES) {
    for (let k = 0; k < n[a]; k++) {
      const c = meilleurePlace(monde, survie, tribu, c0, saison, a, candidats, E, f, pris);
      const z = reserveBande(monde, survie, a, c, saison, f[a], pris);
      const r = recolter(z, E * savoir(tribu, a) * marcheVers(monde, c0, c));
      noterPrise(monde, survie, a, c, z > 1e-6 ? (r / z) * PRELEVEMENT : 0, pris);
      bandes.push({ a, c });
    }
  }
  return bandes;
}

/**
 * Change la répartition de bandes déjà posées : on garde le plus possible de bandes en place,
 * on reprend d'abord celles qui rapportent le moins, et les anciens placent celles qui changent d'activité.
 * `fixe` : indice d'une bande à ne pas déplacer (celle que le joueur vient de poser).
 */
export function ajusterBandes(monde, survie, tribu, c0, saison, bandes, repartition, perte = 0, fixe = -1) {
  const cible = comptes(repartition, bandes.filter(estRecolte).length);
  const liste = bandes.map((b) => ({ ...b }));
  const actuel = { chasse: 0, cueillette: 0, peche: 0 };
  for (const b of liste) if (estRecolte(b)) actuel[b.a] += 1;
  const { parBande } = recolteBandes(monde, survie, tribu, c0, saison, liste, perte);
  const libres = [];
  for (const a of ACTIVITES) {
    let surplus = actuel[a] - cible[a];
    if (surplus <= 0) continue;
    const miens = liste.map((b, i) => i).filter((i) => liste[i].a === a && i !== fixe).sort((i, j) => parBande[i] - parBande[j] || i - j);
    for (const i of miens) { if (surplus <= 0) break; libres.push(i); surplus--; }
  }
  if (!libres.length) return liste;
  // Les bandes qui restent comptent déjà : on place les autres autour d'elles.
  const candidats = casesDeLaZone(monde, survie, c0, tribu);
  const E = effortTribu(tribu, perte) / BANDES;
  const f = facteursClimat(survie.climat);
  const pris = new Map();
  for (let i = 0; i < liste.length; i++) {
    if (libres.includes(i) || !estRecolte(liste[i])) continue;
    const b = liste[i];
    const z = reserveBande(monde, survie, b.a, b.c, saison, f[b.a], pris);
    const r = recolter(z, E * savoir(tribu, b.a) * marcheVers(monde, c0, b.c));
    noterPrise(monde, survie, b.a, b.c, z > 1e-6 ? (r / z) * PRELEVEMENT : 0, pris);
  }
  libres.sort((i, j) => i - j);
  for (const a of ACTIVITES) {
    let manque = cible[a] - liste.filter((b, i) => b.a === a && !libres.includes(i)).length - liste.filter((b, i) => libres.includes(i) && b.nouvelle === a).length;
    while (manque > 0) {
      const i = libres.find((k) => !liste[k].nouvelle);
      if (i === undefined) break;
      const c = meilleurePlace(monde, survie, tribu, c0, saison, a, candidats, E, f, pris);
      const z = reserveBande(monde, survie, a, c, saison, f[a], pris);
      const r = recolter(z, E * savoir(tribu, a) * marcheVers(monde, c0, c));
      noterPrise(monde, survie, a, c, z > 1e-6 ? (r / z) * PRELEVEMENT : 0, pris);
      liste[i] = { a, c, nouvelle: a };
      manque--;
    }
  }
  return liste.map(({ a, c }) => ({ a, c }));
}

/**
 * Les bandes d'un ordre, rendues valables autour du camp réel : une bande hors de la zone ou dans l'eau
 * est replacée par les anciens, et les lois imposent leur part minimale de bras.
 */
export function validerBandes(monde, survie, tribu, c0, saison, bandes, perte = 0) {
  let liste = Array.isArray(bandes) && bandes.length === BANDES && bandes.every((b) => ACTIVITES.includes(b?.a) || (b?.a === 'rite' && nouvellesRegles(monde)) || ((b?.a === 'bois' || b?.a === 'pierre') && batisseurs(monde)) || (b?.a === 'garde' && avecConflits(monde)))
    ? bandes.map((b) => ({ a: b.a, c: b.c }))
    : null;
  if (!liste) return placerBandes(monde, survie, tribu, c0, saison, tribu.repartition ?? { chasse: 0.4, cueillette: 0.4, peche: 0.2 }, perte);
  // Les bandes d'un rite se tiennent au camp ; celles des éclaireurs, là où on les envoie. Pas plus de trois en tout.
  let rites = 0;
  let chantier = 0;
  let gardes = 0;
  const autres = liste.filter((b) => !estRecolte(b) && b.a !== 'garde').length;
  liste = liste.map((b) => {
    // Une bande au moins reste à la récolte.
    if (b.a === 'garde') return ++gardes > MAX_GARDES || autres + gardes >= BANDES ? { a: 'cueillette', c: -1 } : { a: 'garde', c: caseBandeValide(monde, c0, b.c) ? b.c : c0 };
    if (b.a === 'bois' || b.a === 'pierre') return ++chantier > MAX_CHANTIER || !caseBandeValide(monde, c0, b.c, tribu) ? { a: 'cueillette', c: -1 } : b;
    if (b.a !== 'rite') return b;
    if (++rites > MAX_RITES) return { a: 'cueillette', c: -1 };
    const loin = b.c >= 0 && b.c < monde.N * monde.N && distanceCases(monde.N, c0, b.c) > RAYON_ZONE + 0.01;
    return { a: 'rite', c: loin ? b.c : c0 };
  });
  const mauvaises = liste.map((b, i) => i).filter((i) => estRecolte(liste[i]) && !caseBandeValide(monde, c0, liste[i].c, tribu));
  if (mauvaises.length) {
    // On les reprend toutes d'un coup : les anciens les replacent avec la même activité.
    const gardees = liste.filter((b, i) => estRecolte(b) && !mauvaises.includes(i));
    const candidats = casesDeLaZone(monde, survie, c0, tribu);
    const E = effortTribu(tribu, perte) / BANDES;
    const f = facteursClimat(survie.climat);
    const pris = new Map();
    for (const b of gardees) {
      const z = reserveBande(monde, survie, b.a, b.c, saison, f[b.a], pris);
      const r = recolter(z, E * savoir(tribu, b.a) * marcheVers(monde, c0, b.c));
      noterPrise(monde, survie, b.a, b.c, z > 1e-6 ? (r / z) * PRELEVEMENT : 0, pris);
    }
    for (const i of mauvaises) {
      const a = liste[i].a;
      const c = meilleurePlace(monde, survie, tribu, c0, saison, a, candidats, E, f, pris);
      const z = reserveBande(monde, survie, a, c, saison, f[a], pris);
      const r = recolter(z, E * savoir(tribu, a) * marcheVers(monde, c0, c));
      noterPrise(monde, survie, a, c, z > 1e-6 ? (r / z) * PRELEVEMENT : 0, pris);
      liste[i] = { a, c };
    }
  }
  const rep = repartitionDe(liste);
  const voulue = normaliser(rep, tribu.mods?.minimum);
  const bras = liste.filter(estRecolte).length;
  const n0 = comptes(rep, bras);
  const n1 = comptes(voulue, bras);
  if (ACTIVITES.some((a) => n0[a] !== n1[a])) liste = ajusterBandes(monde, survie, tribu, c0, saison, liste, voulue, perte);
  return liste;
}

/** Bandes ↔ nombres, pour la sauvegarde : activité × 100 000 + case (activité 3 : un rite). */
const CODES = [...ACTIVITES, 'rite', 'bois', 'pierre', 'garde']; // toujours ajouter à la fin
export const coderBandes = (bandes) => bandes.map((b) => CODES.indexOf(b.a) * 100000 + b.c);
export const decoderBandes = (codes) => (Array.isArray(codes) && codes.length === BANDES
  ? codes.map((n) => ({ a: CODES[Math.floor(n / 100000)] ?? 'chasse', c: n % 100000 }))
  : null);

/** Ce que mange la tribu pendant la saison (plus quand il gèle, moins quand on rationne). */
export function besoinTribu(monde, tribu, c, saison) {
  const froid = temperatureSaison(monde, c, saison) < 0 ? 0.25 * (1 - GAIN_FROID * equipe(tribu, 'etoffes')) : 0; // des manteaux, et l'on mange moins
  const rude = survieEvenement(monde)?.effets?.besoin ?? 1;
  return tribu.population * (1 + froid) * rude * (tribu.saison?.consommation ?? 1);
}
const survieEvenement = (monde) => monde.survie?.climat?.evenement;

/** Répartition des bras proportionnelle à ce que la zone peut donner (arrondie à 10 %). */
export function repartitionConseillee(reserve) {
  const total = ACTIVITES.reduce((s, a) => s + reserve[a], 0) || 1;
  const r = {};
  let reste = 10;
  const parts = ACTIVITES.map((a) => ({ a, v: (reserve[a] / total) * 10 }));
  for (const p of parts) { r[p.a] = Math.floor(p.v); reste -= r[p.a]; }
  parts.sort((p, q) => (q.v - Math.floor(q.v)) - (p.v - Math.floor(p.v)));
  for (let k = 0; k < reste; k++) r[parts[k % parts.length].a] += 1;
  for (const a of ACTIVITES) r[a] /= 10;
  return r;
}

// ── Le conseil des anciens : la décision des tribus (et le conseil donné au joueur) ──
/**
 * Choisit où camper et comment répartir les bras pour la saison à venir.
 * Toutes les tribus utilisent cette fonction ; le joueur la reçoit comme conseil.
 */
export function conseilDesAnciens(monde, survie, tribu, saison, exploration = explorerDepuis(monde, survie, tribu, saison)) {
  const { N } = monde;
  const ici = tribu.position.y * N + tribu.position.x;
  const E = effortTribu(tribu, 0);
  const valeur = (c, perte) => {
    const z = reserveZone(monde, survie, c, saison);
    const las = lassitudeCamp(monde, tribu, c);
    if (las < 1) for (const a of ACTIVITES) z[a] *= lassitude(las, a);
    const tot = z.chasse + z.cueillette + z.peche;
    // Le savoir-faire compte en proportion de ce que la zone offre dans chaque activité.
    const s = tot > 1e-6 ? ACTIVITES.reduce((n, a) => n + z[a] * savoir(tribu, a), 0) / tot : 1;
    const recolte = recolter(tot, E * (1 - perte) * s);
    const habitude = Math.min(3, survie.campements.get(c) ?? 0) * 0.02;
    return { recolte, score: recolte * (1 + habitude) * attrait(monde, tribu, c), z };
  };
  const actuel = valeur(ici, 0);
  let meilleur = { c: ici, effort: 0, ...actuel };
  for (let c = 0; c < exploration.cout.length; c++) {
    const effort = exploration.cout[c];
    if (effort === Infinity || c === ici) continue;
    const x = c % N;
    const y = (c / N) | 0;
    if ((x + y * 3) % 3) continue; // un échantillon suffit
    if (raisonInterdite(monde, c)) continue;
    const v = valeur(c, perteMarche(effort, tribu));
    if (v.score > meilleur.score) meilleur = { c, effort, ...v };
  }
  // On ne lève le camp que si l'on y gagne vraiment.
  const partir = meilleur.c !== ici && meilleur.score > actuel.score * 1.12 + 1;
  const choix = partir ? meilleur : { c: ici, effort: 0, ...actuel };
  const besoin = besoinTribu(monde, tribu, choix.c, saison);
  const repartition = repartitionConseillee(choix.z);
  const perte = partir ? perteMarche(choix.effort, tribu) : 0;
  // Au lieu choisi, les anciens envoient chaque bande là où elle rapportera le plus.
  const bandes = validerBandes(monde, survie, tribu, choix.c, saison, placerBandes(monde, survie, tribu, choix.c, saison, repartition, perte), perte);
  const recolte = recolteBandes(monde, survie, tribu, choix.c, saison, bandes, perte).total;
  return {
    destination: partir ? choix.c : null,
    effort: choix.effort,
    repartition: repartitionDe(bandes),
    bandes,
    recolte,
    recolteIci: actuel.recolte,
    besoin,
  };
}

/** Ce que la culture de la tribu dit d'un lieu : un lieu néfaste repousse, des pierres levées attirent. */
function attrait(monde, tribu, c) {
  const liste = tribu.mods?.attraits;
  if (!liste?.length) return 1;
  const { N } = monde;
  const x = c % N;
  const y = (c / N) | 0;
  let f = 1;
  for (const a of liste) if ((a.x - x) ** 2 + (a.y - y) ** 2 <= a.r * a.r) f *= a.f;
  return f;
}

// ── Climat de la saison ─────────────────────────────────────────────────────
const EVENEMENTS = [
  { id: 'hiverRude', saison: 3, chance: 0.12, froid: true, texte: 'Un hiver rude : le gibier se cache et le froid creuse les ventres.', effets: { chasse: 0.6, cueillette: 0.3, besoin: 1.12 } },
  { id: 'secheresse', saison: 1, chance: 0.1, sec: true, texte: 'La sécheresse : les baies sèchent sur pied et les rivières baissent.', effets: { cueillette: 0.55, peche: 0.7 } },
  { id: 'crue', saison: 0, chance: 0.1, texte: 'La crue de printemps : les rivières débordent, la pêche est difficile.', effets: { peche: 0.55, cueillette: 1.1 } },
  { id: 'faste', saison: -1, chance: 0.06, texte: 'Une saison faste : tout abonde.', effets: { chasse: 1.25, cueillette: 1.25, peche: 1.2 } },
  { id: 'passage', saison: 2, chance: 0.08, texte: 'Le grand passage des troupeaux : la chasse est excellente.', effets: { chasse: 1.4 } },
];

function tirerClimat(monde, survie, saison) {
  const rng = survie.rng;
  const facteur = 0.88 + rng() * 0.24;
  let evenement = null;
  const sec = monde.region?.id === 'sahel' || monde.region?.id === 'steppe' || monde.region?.id === 'mediterranee';
  const froid = !monde.region?.tropical;
  for (const e of EVENEMENTS) {
    // Sous les tropiques, la sécheresse frappe pendant la saison sèche (l'« hiver »).
    const saisonEvt = e.id === 'secheresse' && monde.region?.tropical ? 3 : e.saison;
    if (saisonEvt !== -1 && saisonEvt !== saison) continue;
    if (e.froid && !froid) continue;
    const chance = e.chance * (e.sec && (sec || monde.region?.tropical) ? 2.5 : 1);
    if (rng() < chance) { evenement = e; break; }
  }
  return { facteur, evenement };
}

/** Climat de la saison qui commence (tiré une fois par saison, pour toutes les tribus). */
export function preparerSaison(monde, survie, saison) {
  if (avecSaisons(monde)) return ouvrirSaison(monde, survie, saison);
  survie.climat = tirerClimat(monde, survie, saison);
  return survie.climat;
}

// ── Résolution d'une saison ─────────────────────────────────────────────────
/**
 * Résout une saison pour toutes les tribus en même temps.
 * `ordres` : id de tribu → { destination: case | null, repartition }. Les tribus sans ordre suivent le conseil des anciens.
 * Renvoie le bilan de chaque tribu : { tribu, chemin, effort, recolte, besoin, naissances, morts, ... }.
 */
export function resoudreSaison(monde, survie, saison, ordres = {}) {
  const { N } = monde;
  const rng = survie.rng;
  const vivantes = monde.tribus.filter((t) => !t.disparue);
  const bilans = [];

  // 1. Décisions (simultanées : chacune décide sur l'état du début de saison).
  const decisions = vivantes.map((t) => {
    // Le conseil préparé en début de saison (par culture.js) sert tel quel : on décide sur l'état du début de saison.
    const prevu = t.prevu?.tour === survie.tour ? t.prevu : null;
    const ex = prevu?.ex ?? explorerDepuis(monde, survie, t, saison);
    let ordre = ordres[t.id];
    if (!ordre) {
      const conseil = prevu?.conseil ?? conseilDesAnciens(monde, survie, t, saison, ex);
      ordre = { destination: conseil.destination, repartition: conseil.repartition, bandes: conseil.bandes };
    }
    let dest = ordre.destination;
    if (dest != null && (ex.cout[dest] === Infinity || raisonInterdite(monde, dest))) dest = null;
    // Les bandes se décident aussi sur l'état du début de saison (sans ordre, les anciens les placent).
    const lieu = dest ?? t.position.y * N + t.position.x;
    const bandes = ordre.bandes ?? placerBandes(monde, survie, t, lieu, saison, ordre.repartition, dest != null ? perteMarche(ex.cout[dest], t) : 0);
    return { t, ordre, dest, ex, bandes };
  });

  // 2. Déplacements : le sol s'use le long du chemin, la tribu découvre le pays.
  for (const d of decisions) {
    const { t } = d;
    d.chemin = d.dest != null ? chemin(d.ex, d.dest) : [t.position.y * N + t.position.x];
    d.effort = d.dest != null ? d.ex.cout[d.dest] : 0;
    d.nouvellesPistes = 0;
    d.nouveauxChemins = 0;
    const lieuxAvant = new Set(monde.lieux.filter((l) => t.connu[l.c]).map((l) => l.c));
    for (let k = 1; k < d.chemin.length; k++) {
      const a = d.chemin[k - 1];
      const b = d.chemin[k];
      const cle = cleArete(a, b);
      const avant = survie.usure.get(cle) ?? 0;
      const apres = avant + t.population / 25;
      survie.usure.set(cle, apres);
      survie.usureCase[b] += t.population / 25;
      if (avant < SEUIL_PISTE && apres >= SEUIL_PISTE) d.nouvellesPistes++;
      if (avant < SEUIL_CHEMIN && apres >= SEUIL_CHEMIN) d.nouveauxChemins++;
      if (k % 3 === 0) reveler(monde, t, b % N, (b / N) | 0, 6);
    }
    const fin = d.chemin[d.chemin.length - 1];
    t.position = { x: fin % N, y: (fin / N) | 0 };
    reveler(monde, t, t.position.x, t.position.y, visionDepuis(monde, fin, t));
    d.decouvertes = monde.lieux.filter((l) => t.connu[l.c] && !lieuxAvant.has(l.c));
    const n = (survie.campements.get(fin) ?? 0) + 1;
    survie.campements.set(fin, n);
    survie.usureCase[fin] += 0.5;
    d.campHabituel = n === 3;
  }

  // 3. Récolte, dans un ordre tiré au sort : deux tribus voisines se partagent les mêmes ressources.
  const ordreTirage = decisions.map((d, k) => ({ d, k: rng() })).sort((p, q) => p.k - q.k).map((x) => x.d);
  for (const d of ordreTirage) {
    const { t } = d;
    const c = t.position.y * N + t.position.x;
    const perte = perteMarche(d.effort, t);
    // Chaque bande prend autour de son lieu de travail, et la nature s'y appauvrit.
    d.bandes = validerBandes(monde, survie, t, c, saison, d.bandes, perte);
    const r = recolteBandes(monde, survie, t, c, saison, d.bandes, perte, true);
    d.recolte = r.parActivite;
    d.parBande = r.parBande;
    d.repartition = repartitionDe(d.bandes);
  }

  // 4. Repas, réserves, naissances et décès.
  for (const d of decisions) {
    const { t } = d;
    const c = t.position.y * N + t.position.x;
    const recolte = d.recolte.chasse + d.recolte.cueillette + d.recolte.peche + (t.saison?.apport ?? 0); // champs, enclos et bateaux compris
    const besoin = besoinTribu(monde, t, c, saison);
    const vivresAvant = t.vivres;
    const dispo = t.vivres + recolte;
    let manque = 0;
    if (dispo >= besoin) t.vivres = dispo - besoin;
    else { manque = (besoin - dispo) / besoin; t.vivres = 0; }
    const gel = temperatureSaison(monde, c, saison) < 0;
    // Ce qui se gâte : l'automne, on fume et on sèche la viande ; dans le froid, elle se garde.
    const gate = t.vivres * (gel ? 0.08 : saison === 2 ? 0.12 : 0.3) * (t.mods?.gate ?? 1) * (t.saison?.gate ?? 1);
    t.vivres -= gate;
    const capacite = t.population * PORTAGE + (t.saison?.capacite ?? 0);
    const abandonne = Math.max(0, t.vivres - capacite);
    t.vivres = Math.min(t.vivres, capacite);

    const pop = t.population;
    let morts = 0;
    let naissances = 0;
    const rationne = (t.saison?.consommation ?? 1) < 1;
    if (manque > 0) morts += tirage(rng, pop * manque * 0.3 * (t.mods?.famine ?? 1));
    morts += tirage(rng, pop * 0.006);
    // On n'élève des enfants que si l'on mange à sa faim et que les réserves rassurent.
    const securite = borne(t.vivres / (pop * 0.6), 0, 1);
    if (manque === 0 && !rationne && (saison === 0 || saison === 1)) naissances = tirage(rng, pop * 0.032 * securite * (t.moral / 70));
    // Au village, on naît en toute saison tant qu'il reste de la place sous un toit.
    if (t.saison?.places != null) naissances = manque === 0 ? Math.min(tirage(rng, pop * 0.035 * securite * (t.moral / 70)), Math.max(0, t.saison.places - pop)) : 0;
    t.population = Math.max(0, pop - morts + naissances);

    // Le moral, raison par raison (le bilan les montre au joueur).
    const raisonsMoral = [];
    if (manque > 0) raisonsMoral.push({ texte: 'La faim', valeur: -(5 + 30 * manque) });
    else if (t.vivres >= pop * 0.5) raisonsMoral.push({ texte: 'Des réserves qui rassurent', valeur: 3 });
    if (d.effort > 50) raisonsMoral.push({ texte: 'Une longue marche', valeur: -3 });
    if ((survie.campements.get(c) ?? 0) >= 3) raisonsMoral.push({ texte: 'Un lieu familier', valeur: 2 });
    if (naissances > 0) raisonsMoral.push({ texte: 'Des naissances', valeur: 1 });
    // Joies et peines s'émoussent : l'humeur revient peu à peu vers le calme.
    const retour = -(t.moral - MORAL_CALME) * (nouvellesRegles(monde) ? 0.4 : 0.3);
    if (Math.abs(retour) >= 0.5) raisonsMoral.push({ texte: retour < 0 ? 'L’élan retombe' : 'La peine s’apaise', valeur: retour });
    const dMoral = Math.round(raisonsMoral.reduce((n, r) => n + r.valeur, 0));
    t.moral = borne(Math.round(t.moral + dMoral), 0, 100);

    const bilan = {
      tour: survie.tour, saison, tribu: t, chemin: d.chemin, effort: d.effort, repartition: d.repartition,
      bandes: d.bandes, parBande: d.parBande, recolte: d.recolte, recolteTotale: recolte, apport: t.saison?.apport ?? 0, besoin, vivresAvant, vivres: t.vivres, gate, abandonne,
      manque, morts, naissances, moral: t.moral, dMoral, raisonsMoral, decouvertes: d.decouvertes, rationne,
      nouvellesPistes: d.nouvellesPistes, nouveauxChemins: d.nouveauxChemins, campHabituel: d.campHabituel, evenement: survie.climat.evenement,
    };
    if (t.population < 5) {
      t.disparue = true;
      bilan.disparue = true;
    }
    t.bilans.push(resumeBilan(bilan));
    if (t.bilans.length > 40) t.bilans.shift();
    journaliser(monde, t, bilan);
    bilans.push(bilan);
  }

  // 5. Fin de saison : la nature se reconstitue, les passages oubliés s'effacent.
  for (const a of ACTIVITES) {
    const ab = survie.abondance[a];
    const g = REGEN[a] * retourNature(monde, a, saison);
    for (let k = 0; k < ab.length; k++) if (ab[k] < 1) ab[k] += (1 - ab[k]) * g;
  }
  for (const [cle, u] of survie.usure) {
    // Un chemin bordé de pierres ne s'efface plus : il reste au moins un chemin, même délaissé.
    const v = u >= SEUIL_CHEMIN ? Math.max(SEUIL_CHEMIN, u * USURE_DECLIN) : u * USURE_DECLIN;
    if (v < 0.15) survie.usure.delete(cle); else survie.usure.set(cle, v);
  }
  for (let k = 0; k < survie.usureCase.length; k++) survie.usureCase[k] *= USURE_DECLIN;
  survie.tour += 1;
  return bilans;
}

/** Répartition ramenée à 100 %, avec les parts minimales qu'imposent les lois. */
export function normaliser(rep, minimum = null) {
  const total = ACTIVITES.reduce((s, a) => s + Math.max(0, rep?.[a] ?? 0), 0);
  let r = total ? Object.fromEntries(ACTIVITES.map((a) => [a, Math.max(0, rep[a] ?? 0) / total])) : { chasse: 1 / 3, cueillette: 1 / 3, peche: 1 / 3 };
  if (minimum) {
    const imposees = ACTIVITES.filter((a) => (minimum[a] ?? 0) > r[a]);
    if (imposees.length) {
      const fixe = imposees.reduce((s, a) => s + minimum[a], 0);
      const libres = ACTIVITES.filter((a) => !imposees.includes(a));
      const reste = libres.reduce((s, a) => s + r[a], 0);
      const nouveau = {};
      for (const a of imposees) nouveau[a] = minimum[a];
      for (const a of libres) nouveau[a] = reste > 0 ? (r[a] / reste) * (1 - fixe) : (1 - fixe) / libres.length;
      r = nouveau;
    }
  }
  return r;
}

const tirage = (rng, x) => {
  const n = Math.floor(x);
  return n + (rng() < x - n ? 1 : 0);
};

const resumeBilan = (b) => ({
  tour: b.tour, recolte: arrondi(b.recolteTotale), besoin: arrondi(b.besoin), vivres: arrondi(b.vivres),
  population: b.tribu.population, moral: b.moral, morts: b.morts, naissances: b.naissances,
});

/** Les faits marquants de la saison, dans le journal de la tribu. */
function journaliser(monde, t, b) {
  const quand = `${SAISONS[b.saison]}, an ${Math.floor(b.tour / 4) + 1}`;
  const noter = (texte, type = 'fait') => t.journal.push({ tour: b.tour, quand, texte, type });
  if (b.chemin.length > 1) {
    const [a, z] = [b.chemin[0], b.chemin[b.chemin.length - 1]];
    const N = monde.N;
    const km = Math.round(Math.hypot((z % N) - (a % N), ((z / N) | 0) - ((a / N) | 0)));
    noter(`Le camp est levé et part ${versLa(direction8((z % N) - (a % N), ((z / N) | 0) - ((a / N) | 0)))}, à ${km} km.`);
  }
  for (const l of b.decouvertes) noter(`Découverte : ${nomLieu(l)}.`, 'decouverte');
  if (b.nouvellesPistes) noter('À force de passages, un sentier est devenu une vraie piste.', 'trace');
  if (b.nouveauxChemins) noter('La piste la plus parcourue est maintenant bordée de pierres : un vrai chemin, qui restera.', 'trace');
  if (b.campHabituel) noter('Ce lieu de camp devient habituel : on y revient comme chez soi.', 'trace');
  if (b.manque > 0.05) noter(`Famine : il a manqué ${Math.round(b.manque * 100)} % de la nourriture.${b.morts ? ` ${b.morts} mort${b.morts > 1 ? 's' : ''}.` : ''}`, 'danger');
  if (b.naissances >= 2) noter(`${b.naissances} enfants sont nés.`);
  if (b.disparue) noter('La tribu, trop affaiblie, se disperse.', 'danger');
}

const versLa = (d) => (/^[eo]/.test(d) ? `vers l’${d}` : `vers le ${d}`);
const NOMS_LIEUX = { gue: 'un gué', confluent: 'un confluent', grotte: 'une grotte', source: 'une source', sommet: 'un sommet' };
const nomLieu = (l) => (l.type === 'sommet' ? `un sommet de ${l.alt} m` : NOMS_LIEUX[l.type] ?? l.type);

/** Raccourci pour lancer la survie sur un monde fraîchement généré. */
export function demarrerSurvie(monde) {
  monde.survie = initialiserSurvie(monde);
  for (const t of monde.tribus) equiperTribu(monde, t);
  preparerSaison(monde, monde.survie, 0);
  return monde.survie;
}
