// bruit.js : générateurs pseudo-aléatoires et bruits procéduraux.
// Module ES sans dépendance, utilisable dans le navigateur et dans Node.

// ---------------------------------------------------------------------------
// Hachage de graine (cyrb53 replié sur 32 bits)
// ---------------------------------------------------------------------------

// Transforme un nombre ou une chaîne en entier non signé de 32 bits.
export function hacherGraine(graine) {
  const texte = String(graine);
  let h1 = 0xdeadbeef;
  let h2 = 0x41c6ce57;
  for (let i = 0; i < texte.length; i++) {
    const c = texte.charCodeAt(i);
    h1 = Math.imul(h1 ^ c, 2654435761);
    h2 = Math.imul(h2 ^ c, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (h1 ^ h2) >>> 0;
}

// ---------------------------------------------------------------------------
// Générateur pseudo-aléatoire (sfc32)
// ---------------------------------------------------------------------------

// Renvoie une fonction rng() qui donne des flottants dans [0, 1).
export function creerAleatoire(graine) {
  // Quatre états dérivés de la graine par des hachages distincts.
  const base = String(graine);
  let a = hacherGraine(base + "#a");
  let b = hacherGraine(base + "#b");
  let c = hacherGraine(base + "#c");
  let d = hacherGraine(base + "#d");

  function suivant() {
    a >>>= 0; b >>>= 0; c >>>= 0; d >>>= 0;
    let t = (a + b) | 0;
    a = b ^ (b >>> 9);
    b = (c + (c << 3)) | 0;
    c = (c << 21) | (c >>> 11);
    d = (d + 1) | 0;
    t = (t + d) | 0;
    c = (c + t) | 0;
    return (t >>> 0) / 4294967296;
  }

  // On écarte les premières valeurs pour bien mélanger l'état.
  for (let i = 0; i < 15; i++) suivant();
  return suivant;
}

// ---------------------------------------------------------------------------
// Bruit simplex 2D
// ---------------------------------------------------------------------------

// Gradients (12 directions, composantes x et y à plat).
const GRAD_X = new Float64Array([1, -1, 1, -1, 1, -1, 1, -1, 0, 0, 0, 0]);
const GRAD_Y = new Float64Array([1, 1, -1, -1, 0, 0, 0, 0, 1, -1, 1, -1]);

const F2 = 0.5 * (Math.sqrt(3) - 1);
const G2 = (3 - Math.sqrt(3)) / 6;

// Renvoie bruit(x, y) dans [-1, 1], déterministe pour une séquence de rng donnée.
export function creerBruit2D(rng) {
  // Table de permutation de 256 entrées mélangée (Fisher-Yates).
  const base = new Uint8Array(256);
  for (let i = 0; i < 256; i++) base[i] = i;
  for (let i = 255; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = base[i];
    base[i] = base[j];
    base[j] = tmp;
  }
  // Table doublée pour éviter les masques lors des indexations.
  const perm = new Uint8Array(512);
  const permMod = new Uint8Array(512); // perm % 12 précalculé
  for (let i = 0; i < 512; i++) {
    perm[i] = base[i & 255];
    permMod[i] = perm[i] % 12;
  }

  return function bruit(x, y) {
    // Passage de la grille simplex à la grille carrée.
    const s = (x + y) * F2;
    const i = Math.floor(x + s);
    const j = Math.floor(y + s);
    const t = (i + j) * G2;
    const x0 = x - (i - t);
    const y0 = y - (j - t);

    // Choix du triangle (simplex) contenant le point.
    const i1 = x0 > y0 ? 1 : 0;
    const j1 = x0 > y0 ? 0 : 1;

    const x1 = x0 - i1 + G2;
    const y1 = y0 - j1 + G2;
    const x2 = x0 - 1 + 2 * G2;
    const y2 = y0 - 1 + 2 * G2;

    const ii = i & 255;
    const jj = j & 255;

    let n0 = 0;
    let n1 = 0;
    let n2 = 0;

    let t0 = 0.5 - x0 * x0 - y0 * y0;
    if (t0 > 0) {
      const g = permMod[ii + perm[jj]];
      t0 *= t0;
      n0 = t0 * t0 * (GRAD_X[g] * x0 + GRAD_Y[g] * y0);
    }
    let t1 = 0.5 - x1 * x1 - y1 * y1;
    if (t1 > 0) {
      const g = permMod[ii + i1 + perm[jj + j1]];
      t1 *= t1;
      n1 = t1 * t1 * (GRAD_X[g] * x1 + GRAD_Y[g] * y1);
    }
    let t2 = 0.5 - x2 * x2 - y2 * y2;
    if (t2 > 0) {
      const g = permMod[ii + 1 + perm[jj + 1]];
      t2 *= t2;
      n2 = t2 * t2 * (GRAD_X[g] * x2 + GRAD_Y[g] * y2);
    }

    // Facteur 70 : ramène approximativement le résultat dans [-1, 1].
    const v = 70 * (n0 + n1 + n2);
    return v > 1 ? 1 : v < -1 ? -1 : v;
  };
}

// ---------------------------------------------------------------------------
// Bruits fractals
// ---------------------------------------------------------------------------

// Somme d'octaves, normalisée par la somme des amplitudes.
export function fbm(bruit, x, y, octaves = 5, lacunarite = 2, gain = 0.5) {
  let somme = 0;
  let amplitude = 1;
  let frequence = 1;
  let total = 0;
  for (let o = 0; o < octaves; o++) {
    somme += amplitude * bruit(x * frequence, y * frequence);
    total += amplitude;
    amplitude *= gain;
    frequence *= lacunarite;
  }
  return total > 0 ? somme / total : 0;
}

// Multifractale à crêtes (style Musgrave) : valeurs dans [0, 1],
// les hautes valeurs dessinent des lignes de crête continues.
export function crete(bruit, x, y, octaves = 5, lacunarite = 2, gain = 0.5) {
  let somme = 0;
  let amplitude = 1;
  let frequence = 1;
  let total = 0;
  let poids = 1;
  for (let o = 0; o < octaves; o++) {
    let n = 1 - Math.abs(bruit(x * frequence, y * frequence));
    n *= n;
    n *= poids;
    somme += n * amplitude;
    total += amplitude;
    // Le poids de l'octave suivante dépend de la valeur de celle-ci.
    poids = n > 1 ? 1 : n < 0 ? 0 : n;
    amplitude *= gain;
    frequence *= lacunarite;
  }
  const r = total > 0 ? somme / total : 0;
  return r < 0 ? 0 : r > 1 ? 1 : r;
}

// ---------------------------------------------------------------------------
// Petits utilitaires
// ---------------------------------------------------------------------------

// Entier aléatoire dans [min, max], bornes incluses.
export function entier(rng, min, max) {
  return min + Math.floor(rng() * (max - min + 1));
}

// Élément aléatoire d'un tableau.
export function choisir(rng, tableau) {
  return tableau[Math.floor(rng() * tableau.length)];
}

// Mélange en place (Fisher-Yates) et renvoie le même tableau.
export function melanger(rng, tableau) {
  for (let i = tableau.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = tableau[i];
    tableau[i] = tableau[j];
    tableau[j] = tmp;
  }
  return tableau;
}

// Loi normale centrée réduite (Box-Muller).
export function gaussien(rng) {
  let u = 0;
  while (u === 0) u = rng(); // évite log(0)
  const v = rng();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}
