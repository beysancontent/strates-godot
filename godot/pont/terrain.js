// terrain.js — Le pays, prêt à dessiner : relief, eaux, couleurs des quatre saisons et plantes, en tableaux que Godot prend tels quels.
// Les mêmes altitudes que js/rendu.js, avec des rives et des teintes à elle. Le milieu de la carte est en (0, 0) ; une case mesure 1.
import { BIOME, SEUIL_FLEUVE, temperatureSaison } from './monde.js';
import { EAU, etatEau } from './eaux.js';
import { creerAleatoire } from './bruit.js';

export const ECH = 7 / 1000;
export const PAS = 32; // cases d'un carreau de carte, de chaque côté
export const FIN = 3; // le sol est trois fois plus fin que les cases : c'est ce qui arrondit les rives
export const PAS_PLANTES = 16; // les plantes, par carreaux plus petits : seules celles que l'on regarde sont détaillées
const borne = (x, a, b) => Math.min(b, Math.max(a, x));
const lisse = (a, b, x) => { const u = borne((x - a) / (b - a), 0, 1); return u * u * (3 - 2 * u); };
const hacher = (a, b) => { let h = Math.imul(a, 374761393) + Math.imul(b, 668265263); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };

// ── Des couleurs mélangées comme le fait three.js : en lumière linéaire ──
const versLin = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const versEcran = (c) => (c <= 0.0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - 0.055);
const C = (n) => [versLin((n >> 16) / 255), versLin(((n >> 8) & 255) / 255), versLin((n & 255) / 255)];
const meler = (o, p, t) => { for (let k = 0; k < 3; k++) o[k] += (p[k] - o[k]) * t; return o; };
const P = { neige: C(0xf0f3f5), roche: C(0x77716a), fondProche: C(0xb3a27a), fondLarge: C(0x2a4650), herbeNeuve: C(0x7d9448), paille: C(0xb7a266), roux: C(0x9a7442), hiver: C(0x8c836f), sousBois: C(0x4b4a2e) };
const BASE = [0x2e5a6e, 0x3f7480, 0xcdbb90, 0x5c6840, 0x6c8042, 0x7d8a4c, 0xa99a62, 0xcdb286, 0x8c8855, 0x536538, 0x475a3e, 0x858a6c, 0x7f7a74, 0xe9eef0, 0xa4965a, 0x3f5a2e].map(C);
const TEINTES_EAU = { eau: C(0x2f5c5a), fleuve: C(0x33605a), sec: C(0x9a8763), glace: C(0xcfe0e6), sale: C(0x4d8f90) };
const LARGEUR_EAU = { [EAU.SEC]: 0.8, [EAU.BASSE]: 0.62, [EAU.CRUE]: 1.3 };
const HERBACEES = new Set([BIOME.PRAIRIE, BIOME.STEPPE, BIOME.PLAINE, BIOME.MARAIS, BIOME.TOUNDRA, BIOME.GARRIGUE, BIOME.SAVANE]);
const F = { conifere: C(0x4a6440), printemps: C(0x6d8144), ete: C(0x4c6034), automne: [0xb0752a, 0x9a4b2a, 0xc09a3a, 0x8d5c2c, 0x7a7634].map(C), nu: C(0x857565), roseaux: [0x7f9450, 0x908f52, 0xab9658, 0xa19272].map(C), rocher: C(0x857f78), tropical: [0x3a5530, 0x455f34, 0x344d31, 0x4f663a].map(C), palmier: C(0x5d7c36), acacia: C(0x65743a), sec: C(0xa08c54), buisson: C(0x67703c) };
const TAILLES = { conifere: 1.4, feuillu: 1.2, palmier: 1.25, acacia: 1.35, rocher: 1.1 };
export const VEGETAUX = ['conifere', 'feuillu', 'buisson', 'roseaux', 'rocher', 'palmier', 'acacia'];

function chaikin(points) {
  let pts = points;
  for (let p = 0; p < 2; p++) {
    const res = [pts[0]];
    for (let k = 0; k < pts.length - 1; k++) for (const t of [0.25, 0.75]) res.push(Object.fromEntries(['x', 'y', 'niveau', 'flux'].map((q) => [q, pts[k][q] + (pts[k + 1][q] - pts[k][q]) * t])));
    pts = [...res, pts.at(-1)];
  }
  return pts;
}
const largeur = (flux) => borne(0.14 + 0.88 * Math.sqrt(flux / SEUIL_FLEUVE), 0.34, 2.7); // comme largeurRiviere, dans js/rendu.js

export function creerTerrain(monde) {
  const { N, V } = monde;
  const demi = N / 2;
  const estEau = (c) => Boolean(monde.ocean[c] || monde.lacId[c] >= 0 || monde.riviere[c]);

  // Les hauteurs des coins de cases.
  const gros = new Float32Array(V * V);
  for (let j = 0; j < V; j++) for (let i = 0; i < V; i++) {
    let mer = false;
    for (let dj = -1; dj <= 0; dj++) for (let di = -1; di <= 0; di++) { const x = i + di; const y = j + dj; if (x >= 0 && y >= 0 && x < N && y < N && monde.ocean[y * N + x]) mer = true; }
    gros[j * V + i] = mer ? monde.altV[j * V + i] * ECH : Math.max(monde.altV[j * V + i] * ECH, 0.07);
  }
  const traces = monde.rivieres.map(chaikin);

  // ── Les rives : en chaque point fin, à quelle distance est le bord de l'eau (positif : dans l'eau), et à quelle hauteur est cette eau ──
  const W = N * FIN + 1;
  const bord = new Float32Array(W * W).fill(-9);
  const niveau = new Float32Array(W * W);
  const lacIci = new Int16Array(W * W).fill(-1);
  const coursIci = new Int32Array(W * W).fill(-1); // le point de rivière le plus proche, dans `points`
  // Les mers et les lacs : leurs cases, adoucies.
  const flou = (ou) => {
    const poids = Array.from({ length: W }, (_, i) => { const x = i / FIN; const l = []; let t = 0; for (let k = Math.floor(x) - 2; k <= Math.floor(x) + 2; k++) { const q = Math.exp(-((x - k - 0.5) ** 2) / 0.405); t += q; if (k >= 0 && k < N) l.push([k, q]); } return l.map(([k, q]) => [k, q / t]); });
    const ligne = new Float32Array(W * N);
    for (let y = 0; y < N; y++) for (let i = 0; i < W; i++) for (const [k, q] of poids[i]) if (ou(y * N + k)) ligne[y * W + i] += q;
    const t = new Float32Array(W * W);
    for (let j = 0; j < W; j++) for (const [k, q] of poids[j]) for (let i = 0; i < W; i++) t[j * W + i] += ligne[k * W + i] * q;
    return t;
  };
  const niveauLac = (c) => monde.lacs[monde.lacId[c]].niveau * ECH + 0.01;
  const large = flou((c) => monde.ocean[c]);
  for (let k = 0; k < W * W; k++) if (large[k] > 0.001) bord[k] = (large[k] - 0.4) / 0.88;
  if (monde.lacs.length) {
    const lacs = flou((c) => monde.lacId[c] >= 0);
    for (let j = 0; j < W; j++) for (let i = 0; i < W; i++) {
      const s = (lacs[j * W + i] - 0.4) / 0.88;
      if (lacs[j * W + i] < 0.001 || s <= bord[j * W + i]) continue;
      let [mieux, d2, sn, sp] = [-1, 9, 0, 0]; // deux lacs qui se touchent passent de l'un à l'autre en pente douce
      for (let y = Math.max(0, Math.floor(j / FIN) - 2); y <= Math.min(N - 1, Math.floor(j / FIN) + 2); y++) for (let x = Math.max(0, Math.floor(i / FIN) - 2); x <= Math.min(N - 1, Math.floor(i / FIN) + 2); x++) {
        const d = (x + 0.5 - i / FIN) ** 2 + (y + 0.5 - j / FIN) ** 2;
        if (monde.lacId[y * N + x] < 0) continue;
        const q = Math.exp(-d * 1.2);
        sp += q;
        sn += q * niveauLac(y * N + x);
        if (d < d2) [mieux, d2] = [y * N + x, d];
      }
      if (mieux >= 0) { bord[j * W + i] = s; niveau[j * W + i] = sn / sp; lacIci[j * W + i] = monde.lacId[mieux]; }
    }
  }
  const corps = bord.slice(); // les mers et les lacs seuls : une rivière qui y arrive s'y perd
  const points = [];
  // Là où deux eaux se rejoignent, leur hauteur passe de l'une à l'autre sans marche.
  const [somme, poids] = [new Float32Array(W * W), new Float32Array(W * W)];
  for (let k = 0; k < W * W; k++) if (bord[k] > -1.3) { poids[k] = Math.exp(7 * bord[k]); somme[k] = poids[k] * niveau[k]; }
  const naissance = (k) => Math.min(1, 0.12 + k / 8); // une source naît d'un filet
  for (const pts of traces) for (let k = 1; k < pts.length; k++) {
    const [a, b] = [pts[k - 1], pts[k]];
    points.push({ c: borne(Math.floor(b.y), 0, N - 1) * N + borne(Math.floor(b.x), 0, N - 1), flux: b.flux, demiLit: (largeur(b.flux) / 2) * naissance(k) });
    const [ra, rb] = [(largeur(a.flux) / 2) * naissance(k - 1), (largeur(b.flux) / 2) * naissance(k)];
    const [dx, dy] = [b.x - a.x, b.y - a.y];
    const l2 = dx * dx + dy * dy || 1e-9;
    const m = Math.max(ra, rb) + 1.3;
    for (let j = Math.max(0, Math.ceil((Math.min(a.y, b.y) - m) * FIN)); j <= Math.min(W - 1, Math.floor((Math.max(a.y, b.y) + m) * FIN)); j++) for (let i = Math.max(0, Math.ceil((Math.min(a.x, b.x) - m) * FIN)); i <= Math.min(W - 1, Math.floor((Math.max(a.x, b.x) + m) * FIN)); i++) {
      const u = borne(((i / FIN - a.x) * dx + (j / FIN - a.y) * dy) / l2, 0, 1);
      const s = ra + (rb - ra) * u - Math.hypot(i / FIN - a.x - dx * u, j / FIN - a.y - dy * u);
      const dedans = lisse(-0.15, 0.35, corps[j * W + i]);
      if (dedans === 1) { bord[j * W + i] = Math.max(s, bord[j * W + i]); continue; }
      const q = Math.exp(7 * s) * (1 - dedans);
      poids[j * W + i] += q;
      somme[j * W + i] += q * Math.max((a.niveau + (b.niveau - a.niveau) * u) * ECH, 0.06);
      if (s > bord[j * W + i]) { bord[j * W + i] = s; coursIci[j * W + i] = points.length - 1; }
    }
  }
  for (let k = 0; k < W * W; k++) if (poids[k]) niveau[k] = somme[k] / poids[k];
  /** Étale des valeurs le long des eaux seulement, deux fois, sur `R` points de chaque côté. */
  const poidsEau = new Map(); // par R : le même pour toutes les saisons
  function etaler(e, R) {
    const m = new Float32Array(W * W);
    const r = new Float32Array(W * W);
    for (let l = 0; l < W * W; l += W) { let x = 0; for (let i = -R; i < W; i++) { if (i + R < W) x += e[l + i + R]; if (i > R) x -= e[l + i - R - 1]; if (i >= 0) m[l + i] = x; } }
    // En colonnes, on avance ligne par ligne : bien plus rapide que de sauter d'une ligne à l'autre.
    const somme = new Float64Array(W);
    for (let j = -R; j < W; j++) {
      if (j + R < W) for (let i = 0, a = (j + R) * W; i < W; i++) somme[i] += m[a + i];
      if (j > R) for (let i = 0, a = (j - R - 1) * W; i < W; i++) somme[i] -= m[a + i];
      if (j >= 0) for (let i = 0, a = j * W; i < W; i++) r[a + i] = somme[i];
    }
    return r;
  }
  function adoucir(t, R) {
    if (!poidsEau.has(R)) poidsEau.set(R, etaler(etaler(Float32Array.from(bord, (x) => (x > -1.3 ? 1 : 0)), R), R));
    const n = poidsEau.get(R);
    const v0 = new Float32Array(W * W);
    for (let q = 0; q < W * W; q++) if (bord[q] > -1.3) v0[q] = t[q];
    const v = etaler(etaler(v0, R), R);
    for (let q = 0; q < W * W; q++) if (bord[q] > -1.3) t[q] = v[q] / n[q];
  }
  // Une rivière descend en pente, pas en escalier. La mer et les lacs, eux, restent plats.
  const pentu = niveau.slice();
  adoucir(pentu, 4);
  for (let q = 0; q < W * W; q++) if (bord[q] > -1.3) niveau[q] += (pentu[q] - niveau[q]) * (1 - lisse(-0.9, 0.2, corps[q]));
  // Le sol fin : la même pente que les cases, et près de l'eau une berge douce, un peu irrégulière.
  const h = new Float32Array(W * W);
  const vague = (x, y) => { const [i, j] = [Math.floor(x), Math.floor(y)]; const [a, b] = [lisse(0, 1, x - i), lisse(0, 1, y - j)]; return (hacher(i, j) * (1 - a) + hacher(i + 1, j) * a) * (1 - b) + (hacher(i, j + 1) * (1 - a) + hacher(i + 1, j + 1) * a) * b; };
  for (let j = 0; j < W; j++) for (let i = 0; i < W; i++) {
    const [x, y] = [Math.min(N - 1, Math.floor(i / FIN)), Math.min(N - 1, Math.floor(j / FIN))];
    const [u, v] = [i / FIN - x, j / FIN - y];
    let z = (gros[y * V + x] * (1 - u) + gros[y * V + x + 1] * u) * (1 - v) + (gros[(y + 1) * V + x] * (1 - u) + gros[(y + 1) * V + x + 1] * u) * v;
    const k = j * W + i;
    if (bord[k] > -1.3) {
      const s = bord[k] = bord[k] + (vague(i / 4.1, j / 4.1) - 0.5) * 0.3;
      const eau = niveau[k];
      if (s >= 0) z = Math.max(Math.min(z, eau - 0.02 - Math.min(0.2, 0.22 * s)), eau - 0.03 - 0.6 * s - 3 * lisse(0.4, 1.4, s));
      else z = Math.max(eau + 0.012 - 0.10 * s, z) * lisse(0.05, 1, -s) + (eau + 0.012 - 0.10 * s) * (1 - lisse(0.05, 1, -s));
    }
    h[k] = z;
  }
  // Les cases où l'eau se voit : un fleuve est plus large que celle qui le porte.
  const eauVue = new Uint8Array(N * N);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) if (bord[Math.round((y + 0.5) * FIN) * W + Math.round((x + 0.5) * FIN)] > -0.12) eauVue[y * N + x] = 255;
  const hauteur = (x, y) => {
    const i = borne(Math.floor(x * FIN), 0, W - 2);
    const j = borne(Math.floor(y * FIN), 0, W - 2);
    const [u, v] = [borne(x * FIN - i, 0, 1), borne(y * FIN - j, 0, 1)];
    return (h[j * W + i] * (1 - u) + h[j * W + i + 1] * u) * (1 - v) + (h[(j + 1) * W + i] * (1 - u) + h[(j + 1) * W + i + 1] * u) * v;
  };
  const surface = (c) => { const [x, y] = [c % N, (c / N) | 0]; return monde.ocean[c] ? 0 : monde.lacId[c] >= 0 ? monde.lacs[monde.lacId[c]].niveau * ECH + 0.01 : monde.riviere[c] ? Math.max(hauteur(x + 0.5, y + 0.5), niveau[Math.round((y + 0.5) * FIN) * W + Math.round((x + 0.5) * FIN)] + 0.01) : hauteur(x + 0.5, y + 0.5); };

  // ── Le sol, par carreaux : trois fois plus fin près de l'eau ──
  const pres = new Uint8Array(N * N);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) for (let k = 0; k < 16 && !pres[y * N + x]; k++) { const s = bord[(y * FIN + (k >> 2)) * W + x * FIN + (k & 3)]; if (s > -1.2 && s < 0.9) pres[y * N + x] = 1; }
  const ecart = new Float32Array(V * V * 2); // de légers décalages, loin de l'eau, pour que la grille ne se voie pas
  for (let j = 1; j < N; j++) for (let i = 1; i < N; i++) if (!(pres[(j - 1) * N + i - 1] || pres[(j - 1) * N + i] || pres[j * N + i - 1] || pres[j * N + i])) {
    ecart[(j * V + i) * 2] = (hacher(i * 2, j) - 0.5) * 0.32;
    ecart[(j * V + i) * 2 + 1] = (hacher(i * 2 + 1, j) - 0.5) * 0.32;
  }
  /** Un carreau : les positions (3 nombres par sommet), puis les normales (3). Godot tourne à l'envers de three.js. */
  function carreau(k) {
    const n = N / PAS;
    const [x0, y0] = [(k % n) * PAS, Math.floor(k / n) * PAS];
    let s = 0;
    for (let j = y0; j < y0 + PAS; j++) for (let i = x0; i < x0 + PAS; i++) s += pres[j * N + i] ? 6 * FIN * FIN : 6;
    const t = new Float32Array(s * 6);
    let o = 0;
    const face = (p, q, r) => {
      const [ux, uy, uz] = [r[0] - p[0], r[1] - p[1], r[2] - p[2]];
      const [vx, vy, vz] = [q[0] - p[0], q[1] - p[1], q[2] - p[2]];
      const [nx, ny, nz] = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx];
      const l = Math.hypot(nx, ny, nz) || 1;
      for (const e of [p, q, r]) { t.set(e, o * 3); t[(s + o) * 3] = nx / l; t[(s + o) * 3 + 1] = ny / l; t[(s + o) * 3 + 2] = nz / l; o++; }
    };
    const carre = (a, b, c, d) => { if (Math.abs(a[1] - d[1]) < Math.abs(b[1] - c[1])) { face(a, b, d); face(a, d, c); } else { face(a, b, c); face(b, d, c); } };
    const coin = (i, j) => { const e = (j * V + i) * 2; return [i - demi + ecart[e], h[j * FIN * W + i * FIN], j - demi + ecart[e + 1]]; };
    const petit = (i, j) => [i / FIN - demi, h[j * W + i], j / FIN - demi];
    for (let j = y0; j < y0 + PAS; j++) for (let i = x0; i < x0 + PAS; i++) {
      if (!pres[j * N + i]) { carre(coin(i, j), coin(i + 1, j), coin(i, j + 1), coin(i + 1, j + 1)); continue; }
      for (let b = j * FIN; b < (j + 1) * FIN; b++) for (let a = i * FIN; a < (i + 1) * FIN; a++) carre(petit(a, b), petit(a + 1, b), petit(a, b + 1), petit(a + 1, b + 1));
    }
    return t.buffer;
  }
  /** La distance au bord de l'eau, pour les nuanceurs : de −1,5 à 1,5 case en 256 pas. */
  const rives = () => Uint8Array.from(bord, (s) => Math.round(borne(s / 3 + 0.5, 0, 1) * 255)).buffer;

  // ── Les couleurs : quatre images N × N l'une sous l'autre, une par saison ──
  function couleurCase(c, s) {
    const bm = monde.biome[c];
    if (bm === BIOME.MER) return meler([...P.fondProche], P.fondLarge, borne(-monde.alt[c] / 260, 0, 1));
    const o = [...BASE[bm]];
    const herbe = HERBACEES.has(bm);
    const foret = bm === BIOME.FORET || bm === BIOME.TAIGA;
    if (monde.temp[c] >= 20) { if (herbe && s) meler(o, s === 1 ? P.herbeNeuve : P.paille, [0, 0.22, 0.15, 0.4][s]); } else {
      if (s === 0 && (herbe || foret)) meler(o, P.herbeNeuve, foret ? 0.12 : 0.25);
      if (s === 1 && (bm === BIOME.STEPPE || bm === BIOME.PRAIRIE || bm === BIOME.GARRIGUE)) meler(o, P.paille, 0.25);
      if (s === 2 && (herbe || bm === BIOME.FORET)) meler(o, P.roux, foret ? 0.35 : 0.3);
      if (s === 3) meler(o, P.hiver, 0.4);
    }
    const [x, y] = [c % N, (c / N) | 0];
    const ny = 1 / Math.hypot(1, gros[y * V + x + 1] - gros[y * V + x], gros[(y + 1) * V + x] - gros[y * V + x]);
    const ombrage = Math.min(1, arbres(c) / 3); // sous les arbres : des feuilles mortes et de l'ombre
    if (ombrage) meler(o, P.sousBois, 0.6 * ombrage);
    if (ny < 0.82) meler(o, P.roche, lisse(0.82, 0.55, ny));
    return meler(o, P.neige, (bm === BIOME.GLACIER ? 1 : lisse(0.8, -1.6, temperatureSaison(monde, c, s))) * (1 - lisse(0.5, 0.3, ny)));
  }
  function couleurs() {
    const t = new Uint8Array(N * N * 4 * 3);
    let o = 0;
    for (let s = 0; s < 4; s++) for (let c = 0; c < N * N; c++) for (const x of couleurCase(c, s)) t[o++] = Math.round(borne(versEcran(x), 0, 1) * 255);
    return t.buffer;
  }

  // ── Les eaux de la saison `s` : une seule nappe, qui suit les pentes. Elle gèle, baisse et déborde.
  // La mer est à part : un grand plan à la hauteur zéro.
  const TOILE = 64; // cases d'un morceau de nappe, de chaque côté
  /** Le morceau `k` : d'abord le nombre de sommets, puis leurs places (3 nombres), leurs couleurs (3), et les triangles. */
  const baisses = new Map(); // par saison : de combien l'eau descend (ou monte) en chaque point, sans marche d'une rivière à l'autre
  function baisseDe(s, deCours) {
    if (baisses.has(s)) return baisses.get(s);
    const v = new Float32Array(W * W);
    for (let q = 0; q < W * W; q++) if (coursIci[q] >= 0) v[q] = deCours(coursIci[q]).baisse * (1 - lisse(-0.9, 0.2, corps[q]));
    adoucir(v, 5);
    baisses.clear();
    baisses.set(s, v);
    return v;
  }
  function eaux(s, k) {
    const n = N / TOILE;
    const [x0, y0] = [(k % n) * TOILE, Math.floor(k / n) * TOILE];
    const etats = new Map();
    const deLac = (id) => {
      if (!etats.has(`l${id}`)) {
        const lac = monde.lacs[id];
        const froid = lac.cases.reduce((x, c) => x + temperatureSaison(monde, c, s), 0) / lac.cases.length;
        etats.set(`l${id}`, { baisse: 0, o: meler([...(lac.sale ? TEINTES_EAU.sale : TEINTES_EAU.eau)], TEINTES_EAU.glace, lisse(-4, -8, froid)).map(versEcran) });
      }
      return etats.get(`l${id}`);
    };
    const deCours = (i) => {
      if (!etats.has(i)) {
        const p = points[i];
        const etat = etatEau(monde, p.c, s);
        const o = etat === EAU.SEC ? [...TEINTES_EAU.sec] : meler([...(p.flux >= SEUIL_FLEUVE ? TEINTES_EAU.fleuve : TEINTES_EAU.eau)], TEINTES_EAU.glace, etat === EAU.GELEE ? 0.85 : 0);
        // Les berges sont en pente : une eau plus basse est aussi plus étroite. À sec, elle passe sous son lit.
        etats.set(i, { baisse: etat === EAU.SEC ? 0.5 : 0.22 * p.demiLit * (1 - (LARGEUR_EAU[etat] ?? 1)), o: o.map(versEcran) });
      }
      return etats.get(i);
    };
    const mer = { baisse: 0, o: TEINTES_EAU.fleuve.map(versEcran) };
    const baisse = baisseDe(s, deCours);
    const [places, col, tri] = [[], [], []];
    const deja = new Map();
    const sommet = (i, j) => {
      const q = j * W + i;
      if (!deja.has(q)) {
        const calme = lacIci[q] >= 0 ? deLac(lacIci[q]) : mer;
        const cours = coursIci[q] >= 0 ? deCours(coursIci[q]) : calme;
        // Une rivière prend peu à peu la couleur du lac où elle arrive.
        const f = lisse(-0.9, 0.2, corps[q]);
        deja.set(q, places.length / 3);
        places.push(i / FIN - demi, niveau[q] - baisse[q], j / FIN - demi);
        col.push(...cours.o.map((x, n) => x + (calme.o[n] - x) * f));
      }
      return deja.get(q);
    };
    const carre = (i, j, d) => { const [a, b, c, e] = [sommet(i, j), sommet(i + d, j), sommet(i, j + d), sommet(i + d, j + d)]; tri.push(a, b, e, a, e, c); };
    for (let y = y0; y < y0 + TOILE; y++) for (let x = x0; x < x0 + TOILE; x++) {
      const [i, j] = [x * FIN, y * FIN];
      const coins = [j * W + i, j * W + i + FIN, (j + FIN) * W + i, (j + FIN) * W + i + FIN];
      if (!pres[y * N + x] && coins.every((q) => coursIci[q] < 0)) { if (bord[coins[0]] > 0 && niveau[coins[0]] > 0.004) carre(i, j, FIN); continue; }
      for (let b = j; b < j + FIN; b++) for (let a = i; a < i + FIN; a++) {
        const l = [b * W + a, b * W + a + 1, (b + 1) * W + a, (b + 1) * W + a + 1];
        if (l.some((q) => bord[q] > -0.35) && l.every((q) => bord[q] > -1.25) && l.some((q) => niveau[q] > 0.004)) carre(a, b, 1);
      }
    }
    return Float32Array.from([places.length / 3, ...places, ...col, ...tri]).buffer;
  }

  // ── Les plantes ──
  function teindre(type, c, s, teinte, chaud) {
    const froid = lisse(-0.5, -4, temperatureSaison(monde, c, s));
    let o;
    if (type === 'conifere') o = meler([...F.conifere], P.neige, 0.12 * froid);
    else if (type === 'feuillu') o = meler(chaud ? [...F.tropical[Math.floor(teinte * 4)]] : s === 0 ? meler([...F.printemps], F.ete, teinte * 0.5) : s === 1 ? [...F.ete] : s === 2 ? [...F.automne[Math.floor(teinte * 5)]] : [...F.nu], P.neige, 0.15 * froid);
    else if (type === 'buisson') { o = [...F.buisson]; if (s === 2) meler(o, P.roux, 0.35); if (s === 3) meler(o, chaud ? F.sec : P.hiver, 0.4); meler(o, P.neige, 0.6 * froid); } else if (type === 'roseaux') o = meler([...F.roseaux[s]], P.neige, 0.5 * froid);
    else if (type === 'rocher') o = meler([...F.rocher], P.neige, 0.5 * froid);
    else if (type === 'palmier') o = [...F.palmier];
    else o = meler([...F.acacia], F.sec, s === 3 ? 0.45 : s === 2 ? 0.15 : 0);
    return o.map((x) => borne(versEcran(x * (0.9 + teinte * 0.2)), 0, 1));
  }
  const rng = creerAleatoire(`strates:${monde.graine}:godot`);
  /** De 0 à 1, sans à-coups : là où les arbres se serrent. */
  const bosquet = (x, y) => {
    const [u, v] = [x / 4.5, y / 4.5];
    const [i, j] = [Math.floor(u), Math.floor(v)];
    const [a, b] = [lisse(0, 1, u - i), lisse(0, 1, v - j)];
    const g = (p, q) => hacher(p * 131 + 7, q * 977 + 3);
    return (g(i, j) * (1 - a) + g(i + 1, j) * a) * (1 - b) + (g(i, j + 1) * (1 - a) + g(i + 1, j + 1) * a) * b;
  };
  const groupes = new Map(); // « carreau:type » → les plantes, dans un ordre mêlé : n'en montrer que la moitié en laisse partout
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const c = y * N + x;
    if (estEau(c) || eauVue[c]) continue;
    const chaud = monde.temp[c] >= 20;
    // Des bosquets et des clairières, plutôt que des arbres semés partout pareil.
    const b = lisse(0.52, 0.74, bosquet(x, y));
    const rive = monde.distEau[c] <= 1;
    const d = {
      [BIOME.FORET]: { [monde.temp[c] < 7 && rng() < 0.35 ? 'conifere' : 'feuillu']: 1.75, buisson: 0.35 }, [BIOME.TAIGA]: { conifere: 1.9, buisson: 0.2 }, [BIOME.PLAINE]: { feuillu: (rive ? 0.45 : 0.12) + 1.1 * b, buisson: 0.22 + 0.7 * b, palmier: chaud ? 0.25 : 0 },
      [BIOME.PRAIRIE]: { feuillu: 0.08 + 1.2 * b, buisson: 0.16 + 0.8 * b, rocher: 0.02 }, [BIOME.STEPPE]: { [chaud ? 'acacia' : 'feuillu']: 0.03 + 0.35 * b, buisson: 0.22 + 0.7 * b, rocher: 0.03 }, [BIOME.SAVANE]: { acacia: 0.1 + 0.4 * b, buisson: 0.22 + 0.6 * b },
      [BIOME.JUNGLE]: { feuillu: 1.7, palmier: 0.35, buisson: 0.4 }, [BIOME.GARRIGUE]: { feuillu: 0.2 + 0.7 * b, buisson: 0.8 + 0.5 * b, rocher: 0.04 }, [BIOME.MARAIS]: { roseaux: 1.7, feuillu: 0.15, buisson: 0.3 },
      [BIOME.TOUNDRA]: { buisson: 0.14 + 0.5 * b, rocher: 0.08, conifere: 0.25 * b }, [BIOME.DESERT]: { rocher: 0.07, buisson: 0.05 + 0.25 * b }, [BIOME.ROCHE]: { rocher: 0.3, conifere: 0.08 + 0.4 * b }, [BIOME.PLAGE]: { rocher: 0.02, palmier: chaud ? 0.45 : 0 },
    }[monde.biome[c]] ?? {};
    if (rive && !chaud && HERBACEES.has(monde.biome[c])) d.roseaux = Math.max(d.roseaux ?? 0, 0.45);
    for (const [type, n] of Object.entries(d)) for (let k = Math.floor(n) + (rng() < n % 1 ? 1 : 0); k > 0; k--) {
      const [ax, ay] = [x + 0.12 + rng() * 0.76, y + 0.12 + rng() * 0.76];
      const teinte = rng();
      const cle = `${Math.floor(y / PAS_PLANTES) * (N / PAS_PLANTES) + Math.floor(x / PAS_PLANTES)}:${type}`;
      if (!groupes.has(cle)) groupes.set(cle, []);
      groupes.get(cle).push({ c, x: ax - demi, z: ay - demi, y: hauteur(ax, ay) - 0.03, s: (0.75 + rng() * 0.6) * (TAILLES[type] ?? 1), a: rng() * 6.283, ordre: rng(), nu: type === 'feuillu' && !chaud, couleurs: [0, 1, 2, 3].map((s) => teindre(type, c, s, teinte, chaud)) });
    }
  }
  for (const l of groupes.values()) l.sort((p, q) => p.ordre - q.ordre);
  const hauts = new Map(); // les arbres de chaque case
  for (const [cle, l] of groupes) if (!/buisson|rocher|roseaux/.test(cle)) for (const p of l) hauts.set(p.c, (hauts.get(p.c) ?? 0) + 1);
  const arbres = (c) => hauts.get(c) ?? 0;
  const semis = [...groupes].map(([cle, l]) => { const [k, type] = cle.split(':'); return { k: Number(k), type, n: l.length, plantes: l }; });
  /** Un semis, prêt pour un MultiMesh : 12 nombres de place, puis la couleur de la saison `a` et celle de la saison `b`, chacune suivie de 0 si l'arbre est nu. */
  function plantes(i, a, b, vue) {
    const l = semis[i].plantes.filter((p) => vue(p.c));
    const t = new Float32Array(l.length * 20);
    l.forEach((p, k) => {
      const [co, si] = [Math.cos(p.a) * p.s, Math.sin(p.a) * p.s];
      t.set([co, 0, si, p.x, 0, p.s, 0, p.y, -si, 0, co, p.z, ...p.couleurs[a], p.nu && a === 3 ? 0 : 1, ...p.couleurs[b], p.nu && b === 3 ? 0 : 1], k * 20);
    });
    return t.buffer;
  }
  /** Ce qui distingue un semis d'un autre moment : ses saisons et ses plantes visibles. */
  function signature(i, a, b, vue) {
    let s = 7;
    semis[i].plantes.forEach((p, k) => { if (vue(p.c)) s = (Math.imul(s, 31) + k + 1) | 0; });
    return `${a}${b}:${s}`;
  }
  return { eauVue, rives, arbres, signature, hauteur, surface, estEau, h, carreau, couleurs, eaux, semis: semis.map(({ k, type, n }) => ({ k, type, n })), plantes };
}
