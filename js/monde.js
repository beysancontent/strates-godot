// monde.js — Génération procédurale du territoire de Strates.
// Ce module ne dépend pas de Three.js : il tourne dans le navigateur et dans Node,
// ce qui permet de tester et d'équilibrer le monde automatiquement.
//
// Étapes : relief → mer → climat (vents, pluie, température) → eau (lacs, rivières)
// → biomes → ressources et lieux → tribus.

import { creerAleatoire, creerBruit2D, fbm, crete, melanger } from './bruit.js';
import { creerTribu } from './tribu.js';

export const TAILLE = 256;           // cases par côté ; une case = 1 km
export const ALTITUDE_MAX = 3200;    // m, pour les plus hauts sommets
export const PROFONDEUR_MAX = 420;   // m, pour la mer
export const SAISONS = ['Printemps', 'Été', 'Automne', 'Hiver'];
const DECALAGE_SAISON = [-0.1, 1, 0.1, -1]; // part de l'amplitude saisonnière

export const SEUIL_RIVIERE = 26;     // pluie drainée à partir de laquelle l'eau forme une rivière
export const SEUIL_FLEUVE = 320;

export const BIOME = {
  MER: 0, LAC: 1, PLAGE: 2, MARAIS: 3, PLAINE: 4, PRAIRIE: 5, STEPPE: 6, DESERT: 7,
  GARRIGUE: 8, FORET: 9, TAIGA: 10, TOUNDRA: 11, ROCHE: 12, GLACIER: 13, SAVANE: 14, JUNGLE: 15,
};

export const BIOMES = [
  { nom: 'Mer', desc: 'Poisson et coquillages près des rivages.', couleur: 0x2e6f8e },
  { nom: 'Lac', desc: 'Eau douce et poisson. Peut geler en hiver.', couleur: 0x3f8fa6 },
  { nom: 'Côte sableuse', desc: 'Coquillages, sel, horizon dégagé. Exposée aux tempêtes.', couleur: 0xd8c695 },
  { nom: 'Marais', desc: 'Roseaux et oiseaux. Marche lente, risque de maladies.', couleur: 0x6b7b4c },
  { nom: 'Plaine fluviale', desc: 'Terre fertile et eau toute l’année. Inondable.', couleur: 0x86b04f },
  { nom: 'Prairie', desc: 'Herbe haute, troupeaux et gibier. Peu d’abris.', couleur: 0xa3bc5e },
  { nom: 'Steppe', desc: 'Grands troupeaux, vent, hivers rudes.', couleur: 0xc5b46b },
  { nom: 'Désert', desc: 'Peu d’eau, chaleur le jour, froid la nuit.', couleur: 0xdcbf86 },
  { nom: 'Garrigue', desc: 'Buissons, baies et petit gibier. Sèche en été.', couleur: 0x9c9a5c },
  { nom: 'Forêt de feuillus', desc: 'Gibier, bois, baies. On y voit mal.', couleur: 0x4d8638 },
  { nom: 'Forêt de conifères', desc: 'Bois, élans et loups. Longs hivers.', couleur: 0x3c6a46 },
  { nom: 'Toundra', desc: 'Rennes et lichens. Froid extrême.', couleur: 0x98a184 },
  { nom: 'Montagne rocheuse', desc: 'Pierre, grottes et points de vue. Pentes épuisantes.', couleur: 0x8b8681 },
  { nom: 'Neiges éternelles', desc: 'Glace toute l’année.', couleur: 0xeef2f4 },
  { nom: 'Savane', desc: 'Herbes hautes et arbres épars. Grands troupeaux, saison sèche.', couleur: 0xbcae5e },
  { nom: 'Forêt tropicale', desc: 'Fruits, gibier, bois. Chaude, humide, on s’y perd.', couleur: 0x2f6b2e },
];

export const RESSOURCES = {
  gibier: { nom: 'Gibier', desc: 'Chasse en forêt et en prairie', couleur: 0x9a5b34 },
  troupeau: { nom: 'Grand troupeau', desc: 'Suit les saisons', couleur: 0x5b3a29 },
  baies: { nom: 'Baies', desc: 'Cueillette d’été et d’automne', couleur: 0x9b2d5a },
  poisson: { nom: 'Poisson', desc: 'Pêche en rivière, en lac ou en mer', couleur: 0x2f7fb0 },
  coquillages: { nom: 'Coquillages', desc: 'Nourriture facile sur la côte', couleur: 0xe39a6f },
  silex: { nom: 'Silex', desc: 'Pour tailler les outils', couleur: 0x3b3f4a },
  argile: { nom: 'Argile', desc: 'Pour la poterie, plus tard', couleur: 0xb5653a },
  sel: { nom: 'Sel', desc: 'Pour conserver la viande', couleur: 0xf1efe8 },
  ocre: { nom: 'Ocre', desc: 'Pigment pour les rites et les peintures', couleur: 0xc0392b },
};

export const LIEUX = {
  gue: { nom: 'Gué', desc: 'Passage facile sur la rivière' },
  confluent: { nom: 'Confluent', desc: 'Deux rivières se rejoignent' },
  grotte: { nom: 'Grotte', desc: 'Abri naturel pour l’hiver' },
  source: { nom: 'Source', desc: 'Naissance d’une rivière' },
  sommet: { nom: 'Sommet', desc: 'Point de vue sur toute la région' },
};

// Régions du monde : chacune règle le relief, le climat, la faune et les totems.
// `mer` : 'cote' (une côte), 'interieur' (peu ou pas de mer), 'isthme' (mer des deux côtés),
// 'archipel' (des îles). Les intervalles [min, max] sont tirés au hasard pour chaque graine.
export const REGIONS = {
  tempere: {
    nom: 'Europe tempérée', desc: 'Forêts, prairies et hivers neigeux.', difficulte: 'normale',
    mer: 'cote', partMer: [0.22, 0.34], altMax: 3200,
    tNord: [-1, 5], ecart: [10, 16], amp: [7, 16], pluie: [1, 1], tribu: [1, 17],
  },
  steppe: {
    nom: 'Steppe d’Asie centrale', desc: 'Herbe à perte de vue, vent, étés brûlants et hivers glacés.', difficulte: 'normale',
    mer: 'interieur', partMer: [0.02, 0.07], altMax: 2800,
    tNord: [5, 7], ecart: [3, 6], amp: [13, 19], pluie: [0.5, 0.4], ruissellement: 0.07, tribu: [-2, 20],
    faune: { gibier: ['saïgas', 'cerfs', 'sangliers'], troupeau: ['chevaux sauvages', 'chameaux', 'saïgas', 'bisons'] },
    totems: {
      [BIOME.STEPPE]: [['Cheval', 'du Cheval'], ['Faucon', 'du Faucon'], ['Saïga', 'de la Saïga']],
      [BIOME.PRAIRIE]: [['Chameau', 'du Chameau'], ['Marmotte', 'de la Marmotte'], ['Grue', 'de la Grue']],
      autre: [['Aigle royal', 'de l’Aigle royal'], ['Loup', 'du Loup'], ['Léopard des neiges', 'du Léopard des neiges']],
    },
  },
  sahel: {
    nom: 'Sahel', desc: 'Désert au nord, savane au sud. Tout dépend de la saison des pluies.', difficulte: 'facile',
    mer: 'interieur', partMer: [0, 0], altMax: 1500,
    tNord: [28, 29.5], ecart: [-2.5, -1], amp: [3, 6], pluie: [0.18, 1.1], ruissellement: 0.03, tribu: [-5, 33],
    tropical: true,
    faune: { gibier: ['gazelles', 'antilopes', 'phacochères'], troupeau: ['buffles', 'zèbres', 'antilopes', 'gazelles'] },
    totems: {
      [BIOME.STEPPE]: [['Autruche', 'de l’Autruche'], ['Gazelle', 'de la Gazelle'], ['Fennec', 'du Fennec']],
      [BIOME.SAVANE]: [['Lion', 'du Lion'], ['Girafe', 'de la Girafe'], ['Éléphant', 'de l’Éléphant']],
      [BIOME.PLAINE]: [['Hippopotame', 'de l’Hippopotame'], ['Crocodile', 'du Crocodile'], ['Ibis', 'de l’Ibis']],
      [BIOME.JUNGLE]: [['Chimpanzé', 'du Chimpanzé'], ['Perroquet', 'du Perroquet']],
      autre: [['Vautour', 'du Vautour'], ['Hyène', 'de la Hyène'], ['Babouin', 'du Babouin']],
    },
  },
  ameriqueCentrale: {
    nom: 'Amérique centrale', desc: 'Une bande de terre entre deux océans : volcans, forêt tropicale.', difficulte: 'facile',
    mer: 'isthme', partMer: [0.36, 0.46], altMax: 3800,
    tNord: [24.5, 26.5], ecart: [0, 1.5], amp: [1.5, 3.5], pluie: [1.6, 1.6], tribu: [-2, 33],
    tropical: true, cactus: true,
    faune: { gibier: ['tapirs', 'pécaris', 'cerfs de Virginie'], troupeau: ['pécaris', 'cerfs de Virginie'] },
    totems: {
      [BIOME.JUNGLE]: [['Jaguar', 'du Jaguar'], ['Quetzal', 'du Quetzal'], ['Singe hurleur', 'du Singe hurleur']],
      [BIOME.PLAGE]: [['Tortue', 'de la Tortue'], ['Pélican', 'du Pélican'], ['Lamantin', 'du Lamantin']],
      [BIOME.PLAINE]: [['Caïman', 'du Caïman'], ['Tapir', 'du Tapir'], ['Héron', 'du Héron']],
      [BIOME.FORET]: [['Puma', 'du Puma'], ['Toucan', 'du Toucan'], ['Colibri', 'du Colibri']],
      [BIOME.SAVANE]: [['Coyote', 'du Coyote'], ['Iguane', 'de l’Iguane']],
      [BIOME.STEPPE]: [['Iguane', 'de l’Iguane'], ['Tatou', 'du Tatou'], ['Coyote', 'du Coyote']],
      autre: [['Aigle harpie', 'de l’Aigle harpie'], ['Serpent à plumes', 'du Serpent à plumes'], ['Colibri', 'du Colibri']],
    },
  },
  oceanie: {
    nom: 'Océanie', desc: 'Un archipel d’îles volcaniques, de lagons et de forêts.', difficulte: 'facile',
    mer: 'archipel', partMer: [0.56, 0.64], altMax: 2400,
    tNord: [25, 27], ecart: [-1, 1], amp: [1, 2.5], pluie: [1.2, 1.2], tribu: [-2, 33],
    tropical: true,
    faune: { gibier: ['casoars', 'kangourous', 'pécaris'], troupeau: ['kangourous'] },
    totems: {
      [BIOME.PLAGE]: [['Tortue', 'de la Tortue'], ['Requin', 'du Requin'], ['Frégate', 'de la Frégate']],
      [BIOME.JUNGLE]: [['Casoar', 'du Casoar'], ['Roussette', 'de la Roussette'], ['Oiseau de paradis', 'de l’Oiseau de paradis']],
      [BIOME.SAVANE]: [['Kangourou', 'du Kangourou'], ['Émeu', 'de l’Émeu'], ['Dingo', 'du Dingo']],
      [BIOME.PLAINE]: [['Crocodile', 'du Crocodile'], ['Martin-pêcheur', 'du Martin-pêcheur'], ['Tortue', 'de la Tortue']],
      autre: [['Pieuvre', 'de la Pieuvre'], ['Raie manta', 'de la Raie manta'], ['Dauphin', 'du Dauphin']],
    },
  },
  mediterranee: {
    nom: 'Méditerranée', desc: 'Côte ensoleillée, garrigues, étés secs et hivers doux.', difficulte: 'normale',
    mer: 'cote', partMer: [0.26, 0.36], altMax: 2900, versMer: Math.PI / 2,
    tNord: [11, 13.5], ecart: [3, 6], amp: [7, 12], pluie: [0.7, 0.7], tribu: [1, 22],
    faune: { gibier: ['cerfs', 'sangliers', 'chèvres sauvages'], troupeau: ['aurochs', 'chèvres sauvages', 'chevaux sauvages'] },
    totems: {
      [BIOME.GARRIGUE]: [['Sanglier', 'du Sanglier'], ['Chouette', 'de la Chouette'], ['Chèvre', 'de la Chèvre']],
      [BIOME.PLAGE]: [['Dauphin', 'du Dauphin'], ['Thon', 'du Thon'], ['Poulpe', 'du Poulpe']],
      [BIOME.STEPPE]: [['Cigale', 'de la Cigale'], ['Lézard', 'du Lézard'], ['Cheval', 'du Cheval']],
    },
  },
  grandNord: {
    nom: 'Grand Nord', desc: 'Taïga, toundra et longues nuits d’hiver au bord d’une mer froide.', difficulte: 'difficile',
    mer: 'cote', partMer: [0.2, 0.3], altMax: 2000, versMer: -Math.PI / 2,
    tNord: [-4.5, -2.5], ecart: [5, 8], amp: [10, 17], pluie: [0.8, 0.8], tribu: [-6, 10],
    faune: { gibier: ['élans', 'rennes', 'bœufs musqués'], troupeau: ['rennes', 'bœufs musqués', 'mammouths'] },
    totems: {
      [BIOME.TOUNDRA]: [['Renne', 'du Renne'], ['Renard polaire', 'du Renard polaire'], ['Mammouth', 'du Mammouth']],
      [BIOME.TAIGA]: [['Élan', 'de l’Élan'], ['Loup', 'du Loup'], ['Glouton', 'du Glouton']],
      [BIOME.PLAGE]: [['Morse', 'du Morse'], ['Phoque', 'du Phoque'], ['Ours blanc', 'de l’Ours blanc']],
      autre: [['Harfang', 'du Harfang'], ['Corbeau', 'du Corbeau'], ['Bœuf musqué', 'du Bœuf musqué']],
    },
  },
};

// Totems possibles selon le milieu d'origine de la tribu.
const TOTEMS = {
  [BIOME.PLAGE]: [['Héron', 'du Héron'], ['Phoque', 'du Phoque'], ['Goéland', 'du Goéland']],
  [BIOME.PLAINE]: [['Saumon', 'du Saumon'], ['Loutre', 'de la Loutre'], ['Castor', 'du Castor']],
  [BIOME.PRAIRIE]: [['Cheval', 'du Cheval'], ['Lièvre', 'du Lièvre'], ['Aurochs', 'de l’Aurochs']],
  [BIOME.STEPPE]: [['Cheval', 'du Cheval'], ['Faucon', 'du Faucon'], ['Bison', 'du Bison']],
  [BIOME.FORET]: [['Cerf', 'du Cerf'], ['Ours', 'de l’Ours'], ['Lynx', 'du Lynx']],
  [BIOME.TAIGA]: [['Élan', 'de l’Élan'], ['Loup', 'du Loup'], ['Hibou', 'du Hibou']],
  [BIOME.TOUNDRA]: [['Renne', 'du Renne'], ['Renard', 'du Renard']],
  [BIOME.GARRIGUE]: [['Sanglier', 'du Sanglier'], ['Chouette', 'de la Chouette']],
  [BIOME.SAVANE]: [['Lion', 'du Lion'], ['Girafe', 'de la Girafe'], ['Zèbre', 'du Zèbre']],
  [BIOME.JUNGLE]: [['Jaguar', 'du Jaguar'], ['Perroquet', 'du Perroquet'], ['Singe', 'du Singe']],
  autre: [['Aigle', 'de l’Aigle'], ['Corbeau', 'du Corbeau'], ['Bouquetin', 'du Bouquetin']],
};
const COULEURS_TRIBUS = [0xb4462b, 0x2f6b8a, 0x8a6a2a, 0x6d4f8a, 0x3f7a55];

const VOISINS = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];
const borne = (x, a, b) => (x < a ? a : x > b ? b : x);
const lisser = (a, b, x) => {
  const t = borne((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
const maintenant = () => (globalThis.performance ?? Date).now();

/** Température d'une case pendant une saison (0 printemps … 3 hiver). */
export function temperatureSaison(monde, c, saison) {
  return monde.temp[c] + DECALAGE_SAISON[saison] * monde.amp[c];
}

/** Direction cardinale d'un vecteur (y positif = vers le sud). */
export function direction8(x, y) {
  const k = Math.round(Math.atan2(-y, x) / (Math.PI / 4));
  return ['est', 'nord-est', 'nord', 'nord-ouest', 'ouest', 'sud-ouest', 'sud', 'sud-est'][(k + 8) % 8];
}
const depuis = (d) => (/^[eo]/.test(d) ? `de l’${d}` : `du ${d}`);
const versLa = (d) => (/^[eo]/.test(d) ? `à l’${d}` : `au ${d}`);

/** Tas binaire minimal (clé croissante, ordre d'insertion en cas d'égalité). */
function creerTas(capacite) {
  const cle = new Float64Array(capacite);
  const val = new Int32Array(capacite);
  const ord = new Float64Array(capacite);
  let n = 0;
  let compteur = 0;
  const avant = (a, b) => cle[a] < cle[b] || (cle[a] === cle[b] && ord[a] < ord[b]);
  const echanger = (a, b) => {
    let t = cle[a]; cle[a] = cle[b]; cle[b] = t;
    t = ord[a]; ord[a] = ord[b]; ord[b] = t;
    const v = val[a]; val[a] = val[b]; val[b] = v;
  };
  return {
    get taille() { return n; },
    pousser(c, v) {
      let k = n++;
      cle[k] = c; val[k] = v; ord[k] = compteur++;
      while (k > 0) {
        const p = (k - 1) >> 1;
        if (!avant(k, p)) break;
        echanger(k, p);
        k = p;
      }
    },
    extraire() {
      const v = val[0];
      n--;
      if (n > 0) {
        cle[0] = cle[n]; val[0] = val[n]; ord[0] = ord[n];
        let k = 0;
        for (;;) {
          const g = 2 * k + 1;
          const d = g + 1;
          let m = k;
          if (g < n && avant(g, m)) m = g;
          if (d < n && avant(d, m)) m = d;
          if (m === k) break;
          echanger(k, m);
          k = m;
        }
      }
      return v;
    },
  };
}

/** Distances (en cases, 8 voisins) depuis un ensemble de cases. -1 = non atteinte. */
function distances(N, estSource, limite = Infinity) {
  const NN = N * N;
  const dist = new Int32Array(NN).fill(-1);
  const file = new Int32Array(NN);
  let tete = 0;
  let queue = 0;
  for (let c = 0; c < NN; c++) if (estSource(c)) { dist[c] = 0; file[queue++] = c; }
  while (tete < queue) {
    const c = file[tete++];
    const d = dist[c];
    if (d >= limite) continue;
    const i = c % N;
    const j = (c / N) | 0;
    for (const [di, dj] of VOISINS) {
      const x = i + di;
      const y = j + dj;
      if (x < 0 || y < 0 || x >= N || y >= N) continue;
      const n = y * N + x;
      if (dist[n] !== -1) continue;
      dist[n] = d + 1;
      file[queue++] = n;
    }
  }
  return dist;
}

function choisirBiome(T, H, Tete, pente, alt) {
  const B = BIOME;
  if (Tete < 0.5) return B.GLACIER;
  if (pente > 0.42 || (alt > 2000 && T < 0)) return B.ROCHE;
  if (T < -3) return B.TOUNDRA;
  if (T < 5) return H >= 0.42 ? B.TAIGA : T < 0 ? B.TOUNDRA : B.STEPPE;
  if (T < 13) return H >= 0.5 ? B.FORET : H >= 0.32 ? B.PRAIRIE : H >= 0.15 ? B.STEPPE : B.DESERT;
  if (T >= 22) return H >= 0.6 ? B.JUNGLE : H >= 0.3 ? B.SAVANE : H >= 0.13 ? B.STEPPE : B.DESERT;
  return H >= 0.62 ? B.FORET : H >= 0.4 ? B.GARRIGUE : H >= 0.2 ? B.STEPPE : B.DESERT;
}

/**
 * Génère un monde complet à partir d'une graine.
 * `options.etape(nom)` est appelée (et attendue) avant chaque étape, pour afficher la progression.
 */
export async function genererMonde(graine, options = {}) {
  const etape = options.etape ?? (() => {});
  const regionId = REGIONS[options.region] ? options.region : 'tempere';
  const RG = REGIONS[regionId];
  const entre = ([a, b2], u) => a + (b2 - a) * u;
  const debut = maintenant();
  const N = TAILLE;
  const V = N + 1;
  const NN = N * N;
  const B = BIOME;
  const rng = creerAleatoire(`strates:${graine}`);
  const b = {
    continent: creerBruit2D(rng),
    chaine: creerBruit2D(rng),
    crete: creerBruit2D(rng),
    detail: creerBruit2D(rng),
    deform: creerBruit2D(rng),
    climat: creerBruit2D(rng),
    geologie: creerBruit2D(rng),
    variete: creerBruit2D(rng),
  };

  // ── 1. Relief ───────────────────────────────────────────────────────────
  await etape('relief');
  const tirageMer = rng();
  const angleMer = RG.versMer === undefined ? tirageMer * Math.PI * 2 : RG.versMer + (tirageMer - 0.5) * 1.1;
  const mer = { x: Math.cos(angleMer), y: Math.sin(angleMer) }; // pointe vers le côté de la mer
  const brut = new Float32Array(V * V);
  for (let j = 0; j < V; j++) {
    for (let i = 0; i < V; i++) {
      const u = i / N;
      const v = j / N;
      // Déformation du domaine : des côtes et des chaînes moins régulières.
      const x = u + fbm(b.deform, u * 3 + 11.3, v * 3 + 7.1, 3) * 0.1;
      const y = v + fbm(b.deform, u * 3 - 4.2, v * 3 + 19.7, 3) * 0.1;
      const versMer = (x - 0.5) * mer.x + (y - 0.5) * mer.y;
      let e;
      let interieur;
      if (RG.mer === 'isthme') {
        // Une bande de terre entre deux mers, avec une échine de volcans au milieu.
        const axe = Math.abs(versMer + fbm(b.chaine, x * 1.3 + 5, y * 1.3 - 2, 2) * 0.12);
        e = fbm(b.continent, x * 2.6, y * 2.6, 5) * 0.45 - axe * 1.7 + 0.2;
        interieur = lisser(0.32, 0.02, axe);
      } else if (RG.mer === 'archipel') {
        // Des îles éparses, plus rares vers les bords de la carte.
        const bord = Math.max(Math.abs(x - 0.5), Math.abs(y - 0.5));
        e = fbm(b.continent, x * 3.4, y * 3.4, 5) * 0.75 - lisser(0.3, 0.52, bord) * 0.35;
        interieur = 0.85;
      } else if (RG.mer === 'interieur') {
        e = fbm(b.continent, x * 2.3, y * 2.3, 5) * 0.5 - versMer * 0.35 + 0.08;
        interieur = 0.55;
      } else {
        e = fbm(b.continent, x * 2.3, y * 2.3, 5) * 0.5 - versMer * 1.2 + 0.08;
        interieur = lisser(-0.1, 0.35, -versMer); // les chaînes sont surtout à l'intérieur des terres
      }
      const ceinture = lisser(0.02, 0.32, fbm(b.chaine, x * 1.7 + 3.3, y * 1.7 - 8.1, 3));
      const r = crete(b.crete, x * 4.2 + 1.7, y * 4.2 - 2.9, 5);
      e += ceinture * (0.3 + 0.7 * interieur) * Math.pow(r, 1.7) * 1.15;
      e += fbm(b.detail, x * 10, y * 10, 4) * 0.05;
      brut[j * V + i] = e;
    }
  }

  // Niveau de la mer : une part fixe de la région est sous l'eau.
  const trie = Float32Array.from(brut).sort();
  const partMer = entre(RG.partMer, rng());
  const niveau = trie[Math.min(trie.length - 1, Math.floor(partMer * trie.length))];
  const eMax = trie[trie.length - 1];
  const eMin = trie[0];
  const altV = new Float32Array(V * V); // altitudes (m) aux sommets du maillage
  for (let k = 0; k < V * V; k++) {
    const e = brut[k];
    altV[k] = e >= niveau
      ? Math.pow((e - niveau) / (eMax - niveau), 1.3) * RG.altMax
      : -Math.pow((niveau - e) / (niveau - eMin), 0.75) * PROFONDEUR_MAX;
  }

  const alt = new Float32Array(NN);
  const calculerAltitudes = () => {
    for (let j = 0; j < N; j++) {
      for (let i = 0; i < N; i++) {
        const k = j * V + i;
        alt[j * N + i] = (altV[k] + altV[k + 1] + altV[k + V] + altV[k + V + 1]) / 4;
      }
    }
  };
  calculerAltitudes();

  // ── 2. Mer : les cuvettes sous le niveau de la mer reliées au large ──────
  const ocean = new Uint8Array(NN);
  {
    const vu = new Uint8Array(NN);
    const pile = new Int32Array(NN);
    for (let c0 = 0; c0 < NN; c0++) {
      if (alt[c0] >= 0 || vu[c0]) continue;
      const membres = [];
      let bord = false;
      let haut = 0;
      pile[haut++] = c0;
      vu[c0] = 1;
      while (haut) {
        const c = pile[--haut];
        membres.push(c);
        const i = c % N;
        const j = (c / N) | 0;
        if (i === 0 || j === 0 || i === N - 1 || j === N - 1) bord = true;
        for (let d = 0; d < 4; d++) {
          const x = i + VOISINS[d][0];
          const y = j + VOISINS[d][1];
          if (x < 0 || y < 0 || x >= N || y >= N) continue;
          const n = y * N + x;
          if (vu[n] || alt[n] >= 0) continue;
          vu[n] = 1;
          pile[haut++] = n;
        }
      }
      if (bord || membres.length >= 400) for (const c of membres) ocean[c] = 1;
    }
    // Les creux intérieurs sous le niveau de la mer sont relevés : ils deviendront des lacs.
    for (let j = 0; j < V; j++) {
      for (let i = 0; i < V; i++) {
        let toucheMer = false;
        for (let dj = -1; dj <= 0; dj++) {
          for (let di = -1; di <= 0; di++) {
            const x = i + di;
            const y = j + dj;
            if (x >= 0 && y >= 0 && x < N && y < N && ocean[y * N + x]) toucheMer = true;
          }
        }
        const k = j * V + i;
        if (!toucheMer && altV[k] < 2) altV[k] = 2;
      }
    }
    calculerAltitudes();
  }

  // ── 3. Cuvettes : quelques beaux lacs, les autres comblées par les sédiments ──
  await etape('eau');
  // Remplissage par priorité : chaque case reçoit le niveau où l'eau déborderait,
  // et la case vers laquelle elle s'écoule (-2 : l'eau quitte la région).
  const inonder = () => {
    const rempli = new Float32Array(NN);
    const bas = new Int32Array(NN).fill(-1);
    const ordre = new Int32Array(NN);
    let nOrdre = 0;
    const vu = new Uint8Array(NN);
    const tas = creerTas(NN);
    for (let c = 0; c < NN; c++) {
      const i = c % N;
      const j = (c / N) | 0;
      if (ocean[c]) {
        vu[c] = 1; rempli[c] = alt[c]; tas.pousser(alt[c], c);
      } else if (i === 0 || j === 0 || i === N - 1 || j === N - 1) {
        vu[c] = 1; rempli[c] = alt[c]; bas[c] = -2; tas.pousser(alt[c], c);
      }
    }
    while (tas.taille) {
      const c = tas.extraire();
      if (!ocean[c]) ordre[nOrdre++] = c;
      const i = c % N;
      const j = (c / N) | 0;
      for (const [di, dj] of VOISINS) {
        const x = i + di;
        const y = j + dj;
        if (x < 0 || y < 0 || x >= N || y >= N) continue;
        const n = y * N + x;
        if (vu[n]) continue;
        vu[n] = 1;
        rempli[n] = Math.max(alt[n], rempli[c]);
        bas[n] = c;
        tas.pousser(rempli[n], n);
      }
    }
    return { rempli, bas, ordre, nOrdre };
  };
  // Cuvettes : groupes de cases sous leur niveau de débordement, au même niveau.
  const cuvettes = (rempli, tailleMin, profMin) => {
    const liste = [];
    const vu = new Uint8Array(NN);
    const pile = new Int32Array(NN);
    for (let c0 = 0; c0 < NN; c0++) {
      if (ocean[c0] || vu[c0] || rempli[c0] - alt[c0] < 1) continue;
      const niv = rempli[c0];
      const membres = [];
      let profMax = 0;
      let haut = 0;
      pile[haut++] = c0;
      vu[c0] = 1;
      while (haut) {
        const c = pile[--haut];
        membres.push(c);
        profMax = Math.max(profMax, niv - alt[c]);
        const i = c % N;
        const j = (c / N) | 0;
        for (const [di, dj] of VOISINS) {
          const x = i + di;
          const y = j + dj;
          if (x < 0 || y < 0 || x >= N || y >= N) continue;
          const n = y * N + x;
          if (vu[n] || ocean[n] || rempli[n] - alt[n] < 1 || Math.abs(rempli[n] - niv) > 0.01) continue;
          vu[n] = 1;
          pile[haut++] = n;
        }
      }
      if (membres.length >= tailleMin && profMax >= profMin) liste.push({ niveau: niv, cases: membres, prof: profMax });
    }
    return liste;
  };

  let crue; // dernier remplissage, à jour avec le relief final
  {
    const premier = inonder();
    const toutes = cuvettes(premier.rempli, 1, 0);
    // On garde quelques lacs (les plus étendus), dans la limite de 3 % de la région.
    const gardees = new Uint8Array(NN);
    let budget = 0.03 * NN;
    let restants = 4 + Math.floor(rng() * 5);
    const belles = toutes.filter((k) => k.cases.length >= 12 && k.prof >= 12).sort((p, q) => q.cases.length - p.cases.length);
    for (const k of belles) {
      if (restants <= 0) break;
      if (k.cases.length > budget) continue;
      budget -= k.cases.length;
      restants--;
      for (const c of k.cases) gardees[c] = 1;
    }
    // Les autres cuvettes sont comblées (plaines de sédiments). Chaque sommet touché monte au plus
    // bas des niveaux voisins, pour ne jamais relever l'exutoire d'une cuvette voisine ; on répète
    // tant qu'il reste des cuvettes à combler.
    let passe = premier;
    for (let n = 0; n < 5; n++) {
      let change = false;
      for (let j = 0; j < V; j++) {
        for (let i = 0; i < V; i++) {
          let niv = Infinity;
          let touche = false;
          let cotier = false; // un sommet du rivage ne bouge pas : la mer doit rester sous le niveau 0
          for (let dj = -1; dj <= 0; dj++) {
            for (let di = -1; di <= 0; di++) {
              const x = i + di;
              const y = j + dj;
              if (x < 0 || y < 0 || x >= N || y >= N) continue;
              const c = y * N + x;
              if (ocean[c]) cotier = true;
              if (ocean[c] || gardees[c]) continue;
              if (passe.rempli[c] - alt[c] >= 0.5) touche = true;
              niv = Math.min(niv, passe.rempli[c]);
            }
          }
          const k = j * V + i;
          if (touche && !cotier && niv > altV[k] + 0.01) { altV[k] = niv; change = true; }
        }
      }
      if (!change) break;
      calculerAltitudes();
      passe = inonder();
    }
    crue = passe;
  }
  const { rempli, bas, ordre, nOrdre } = crue;
  const lacId = new Int32Array(NN).fill(-1);
  const lacs = cuvettes(rempli, 10, 8).map((k, id) => {
    for (const c of k.cases) lacId[c] = id;
    return { id, niveau: k.niveau, cases: k.cases, sale: false };
  });

  const pente = new Float32Array(NN);
  for (let j = 0; j < N; j++) {
    for (let i = 0; i < N; i++) {
      const k = j * V + i;
      const dx = (altV[k + 1] + altV[k + V + 1] - altV[k] - altV[k + V]) / 2;
      const dy = (altV[k + V] + altV[k + V + 1] - altV[k] - altV[k + 1]) / 2;
      pente[j * N + i] = Math.hypot(dx, dy) / 1000;
    }
  }
  const distMerBrute = distances(N, (c) => ocean[c] === 1);
  const distMer = new Int32Array(NN);
  for (let c = 0; c < NN; c++) distMer[c] = distMerBrute[c] < 0 ? 999 : distMerBrute[c];

  // ── 4. Climat : vent dominant, pluie, température ───────────────────────
  await etape('climat');
  const angleVent = angleMer + Math.PI + (rng() - 0.5) * 0.9; // le vent souffle de la mer vers les terres
  const vent = { x: Math.cos(angleVent), y: Math.sin(angleVent) };
  const precip = new Float32Array(NN);
  const PORTEE = 120;
  for (let j = 0; j < N; j++) {
    for (let i = 0; i < N; i++) {
      const c = j * N + i;
      if (ocean[c]) { precip[c] = 1; continue; }
      // On remonte le vent jusqu'à la mer en notant le relief franchi.
      let source = 0.45;
      let dist = PORTEE;
      let hmax = 0;
      for (let k = 1; k <= PORTEE; k++) {
        const x = Math.floor(i + 0.5 - vent.x * k);
        const y = Math.floor(j + 0.5 - vent.y * k);
        if (x < 0 || y < 0 || x >= N || y >= N) { source = 0.75; dist = k; break; }
        const q = y * N + x;
        if (ocean[q]) { source = 1; dist = k; break; }
        if (alt[q] > hmax) hmax = alt[q];
      }
      const barriere = Math.max(0, hmax - Math.max(alt[c], 0)); // ombre pluviométrique
      let m = source * Math.exp(-dist / 150) * Math.exp(-barriere / 1300);
      const xa = borne(Math.floor(i + 0.5 - vent.x * 3), 0, N - 1);
      const ya = borne(Math.floor(j + 0.5 - vent.y * 3), 0, N - 1);
      const montee = borne((alt[c] - Math.max(alt[ya * N + xa], 0)) / 450, 0, 1); // pluie orographique
      m *= 0.8 + 0.7 * montee;
      m += fbm(b.climat, i / 55, j / 55, 3) * 0.12;
      m *= entre(RG.pluie, j / N); // la région est plus ou moins arrosée, du nord au sud
      precip[c] = borne(m, 0.02, 1.2);
    }
  }

  const tNord = entre(RG.tNord, rng()); // °C moyen au nord, au niveau de la mer
  const ecart = entre(RG.ecart, rng()); // °C gagnés en descendant vers le sud
  const temp = new Float32Array(NN);
  const amp = new Float32Array(NN);
  for (let j = 0; j < N; j++) {
    for (let i = 0; i < N; i++) {
      const c = j * N + i;
      temp[c] = tNord + (j / N) * ecart + fbm(b.climat, i / 45 + 40, j / 45 - 13, 3) * 1.5
        - 6.5 * Math.max(0, alt[c]) / 1000;
      amp[c] = entre(RG.amp, borne(distMer[c] / 110, 0, 1)); // continentalité
    }
  }

  // ── 5. Rivières ──────────────────────────────────────────────────────────
  // Un lac sous un climat sec s'évapore plus qu'il ne déborde : il devient salé.
  for (const lac of lacs) {
    let pluie = 0;
    for (const c of lac.cases) pluie += precip[c];
    lac.sale = pluie / lac.cases.length < 0.22;
  }

  // Débit : chaque case reçoit la pluie et la transmet vers l'aval.
  const flux = new Float32Array(NN);
  for (let k = nOrdre - 1; k >= 0; k--) {
    const c = ordre[k];
    flux[c] += (RG.ruissellement ?? 0.15) + precip[c]; // sous un climat sec, le sol boit presque tout
    const d = bas[c];
    if (d >= 0 && !ocean[d]) flux[d] += flux[c];
  }
  const riviere = new Uint8Array(NN);
  for (let c = 0; c < NN; c++) {
    if (!ocean[c] && lacId[c] < 0 && flux[c] >= SEUIL_RIVIERE) riviere[c] = 1;
  }
  const distEauBrute = distances(N, (c) => riviere[c] === 1 || lacId[c] >= 0, 10);
  const distEau = new Uint8Array(NN);
  for (let c = 0; c < NN; c++) distEau[c] = distEauBrute[c] < 0 ? 99 : distEauBrute[c];
  const distFleuve = distances(N, (c) => riviere[c] === 1 && flux[c] >= SEUIL_FLEUVE * 0.5, 3);
  const distPort = distances(N, (c) => ocean[c] || lacId[c] >= 0 || (riviere[c] === 1 && flux[c] >= SEUIL_RIVIERE * 4), 6); // une eau où mettre un bateau

  // Humidité ressentie : pluie + présence d'eau douce.
  const humidite = new Float32Array(NN);
  for (let c = 0; c < NN; c++) {
    if (ocean[c]) { humidite[c] = 1; continue; }
    let h = precip[c] * 0.85;
    const d = distEau[c];
    if (d === 0) h += 0.3;
    else if (d <= 1) h += 0.22;
    else if (d <= 3) h += 0.1;
    if (distMer[c] <= 2) h += 0.06;
    humidite[c] = borne(h, 0, 1);
  }

  // ── 5. Biomes ────────────────────────────────────────────────────────────
  await etape('biomes');
  const biome = new Uint8Array(NN);
  const fertile = new Uint8Array(NN);
  for (let j = 0; j < N; j++) {
    for (let i = 0; i < N; i++) {
      const c = j * N + i;
      if (ocean[c]) { biome[c] = B.MER; continue; }
      if (lacId[c] >= 0) { biome[c] = B.LAC; continue; }
      const T = temp[c];
      const H = humidite[c];
      let bm = choisirBiome(T, H, T + amp[c], pente[c], alt[c]);
      if (bm !== B.GLACIER && bm !== B.ROCHE) {
        if (distMer[c] <= 1 && alt[c] < 30 && pente[c] < 0.1 && T > -1) {
          bm = B.PLAGE;
        } else if (pente[c] < 0.035 && alt[c] < 260 && H > 0.62 && T > 1
          && (distEau[c] <= 2 || distMer[c] <= 2) && fbm(b.variete, i / 18, j / 18, 2) > 0.05) {
          bm = B.MARAIS;
        } else if (distFleuve[c] >= 0 && distFleuve[c] <= 2 && pente[c] < 0.07 && T > 2) {
          bm = B.PLAINE; // y compris dans le désert : une oasis le long du fleuve
        }
      }
      biome[c] = bm;
      if (bm === B.PLAINE || (bm === B.PRAIRIE && distEau[c] <= 2 && pente[c] < 0.06)) fertile[c] = 1;
    }
  }

  // Tracé des rivières en lignes, de la source à l'embouchure (pour le rendu et les déplacements).
  const amont = new Uint8Array(NN);
  for (let c = 0; c < NN; c++) {
    if (riviere[c] && bas[c] >= 0 && riviere[bas[c]]) amont[bas[c]]++;
  }
  // Une rivière côtière ne coule jamais sous le niveau de la mer qu'elle rejoint.
  const niveauEau = (c) => (ocean[c] ? 0 : lacId[c] >= 0 ? lacs[lacId[c]].niveau : Math.max(0, rempli[c]));
  const point = (c) => ({ x: (c % N) + 0.5, y: ((c / N) | 0) + 0.5, niveau: niveauEau(c), flux: flux[c] });
  const sources = [];
  for (let c = 0; c < NN; c++) if (riviere[c] && amont[c] === 0) sources.push(c);
  sources.sort((p, q) => alt[q] - alt[p]); // les plus hautes d'abord : les cours principaux restent continus
  const rivieres = [];
  {
    const pris = new Uint8Array(NN);
    for (const s of sources) {
      const pts = [];
      const i0 = s % N;
      const j0 = (s / N) | 0;
      for (const [di, dj] of VOISINS) { // la rivière sort-elle d'un lac ?
        const x = i0 + di;
        const y = j0 + dj;
        if (x < 0 || y < 0 || x >= N || y >= N) continue;
        const n = y * N + x;
        if (lacId[n] >= 0 && bas[n] === s) { pts.push(point(n)); break; }
      }
      let c = s;
      for (;;) {
        pts.push(point(c));
        pris[c] = 1;
        const d = bas[c];
        if (d === -2) { // l'eau quitte la région
          const i = c % N;
          const j = (c / N) | 0;
          pts.push({ x: i === 0 ? 0 : i === N - 1 ? N : i + 0.5, y: j === 0 ? 0 : j === N - 1 ? N : j + 0.5, niveau: Math.max(0, rempli[c]), flux: flux[c] });
          break;
        }
        if (d < 0) break;
        if (ocean[d] || lacId[d] >= 0 || pris[d] || !riviere[d]) { pts.push(point(d)); break; }
        c = d;
      }
      if (pts.length >= 2) rivieres.push(pts);
    }
  }

  // ── 6. Ressources et lieux remarquables ─────────────────────────────────
  await etape('ressources');
  const rngR = creerAleatoire(`strates:${graine}:ressources`);
  const ressources = [];
  const lieux = [];
  const parCase = new Map();
  const ajouter = (c, o) => {
    const liste = parCase.get(c);
    if (liste) liste.push(o); else parCase.set(c, [o]);
  };
  const placer = (genre, liste, type, candidats, cible, ecart, extra, dejaTrie = false) => {
    if (!dejaTrie) melanger(rngR, candidats);
    const places = [];
    for (const c of candidats) {
      if (places.length >= cible) break;
      const x = c % N;
      const y = (c / N) | 0;
      if (places.some((p) => (p.x - x) ** 2 + (p.y - y) ** 2 < ecart * ecart)) continue;
      const o = { genre, type, x, y, c, ...(extra ? extra(c) : {}) };
      places.push(o);
      liste.push(o);
      ajouter(c, o);
    }
  };

  const cand = {
    gibier: [], troupeau: [], baies: [], poisson: [], coquillages: [], silex: [], argile: [], sel: [], ocre: [],
    gue: [], confluent: [], grotte: [], source: [], sommet: [],
  };
  for (let j = 0; j < N; j++) {
    for (let i = 0; i < N; i++) {
      const c = j * N + i;
      const bm = biome[c];
      const terre = !ocean[c] && lacId[c] < 0;
      if (terre && !riviere[c]) {
        if (bm === B.FORET || bm === B.TAIGA || bm === B.PRAIRIE || bm === B.PLAINE || bm === B.JUNGLE || bm === B.SAVANE) cand.gibier.push(c);
        if (bm === B.STEPPE || bm === B.PRAIRIE || bm === B.TOUNDRA || bm === B.SAVANE) cand.troupeau.push(c);
        if (bm === B.FORET || bm === B.GARRIGUE || bm === B.PLAINE || bm === B.TAIGA || bm === B.JUNGLE) cand.baies.push(c);
        if (bm === B.PLAGE) cand.coquillages.push(c);
        if (bm === B.PLAGE && humidite[c] < 0.55 && temp[c] > 8) cand.sel.push(c);
        const calcaire = fbm(b.geologie, i / 38, j / 38, 3);
        if (calcaire > 0.12 && pente[c] > 0.1 && pente[c] < 0.45 && alt[c] < 1700) cand.silex.push(c);
        if (distEau[c] === 1 && pente[c] < 0.05 && alt[c] < 600 && bm !== B.MARAIS) cand.argile.push(c);
        if (fbm(b.geologie, i / 30 + 50, j / 30 - 20, 3) > 0.22 && pente[c] > 0.08 && pente[c] < 0.5) cand.ocre.push(c);
        if (calcaire > 0 && pente[c] > 0.16 && pente[c] < 0.6 && alt[c] > 120 && alt[c] < 2100 && bm !== B.GLACIER) cand.grotte.push(c);
        if (alt[c] >= 1100) {
          let max = true;
          for (let dy = -3; dy <= 3 && max; dy++) {
            for (let dx = -3; dx <= 3; dx++) {
              const x = i + dx;
              const y = j + dy;
              if (x >= 0 && y >= 0 && x < N && y < N && alt[y * N + x] > alt[c]) { max = false; break; }
            }
          }
          if (max) cand.sommet.push(c);
        }
      }
      if (riviere[c]) {
        if (flux[c] >= SEUIL_FLEUVE * 0.5) {
          cand.poisson.push(c);
          if (pente[c] < 0.06) cand.gue.push(c);
        }
        let affluents = 0;
        for (const [di, dj] of VOISINS) {
          const x = i + di;
          const y = j + dj;
          if (x < 0 || y < 0 || x >= N || y >= N) continue;
          const n = y * N + x;
          if (bas[n] === c && riviere[n] && flux[n] >= SEUIL_RIVIERE * 2) affluents++;
        }
        if (affluents >= 2) cand.confluent.push(c);
        if (amont[c] === 0 && alt[c] >= 250) cand.source.push(c);
      }
      if (lacId[c] >= 0) {
        cand.poisson.push(c);
        if (lacs[lacId[c]].sale) cand.sel.push(c);
      }
      if (ocean[c]) {
        let cotier = false;
        for (const [di, dj] of VOISINS) {
          const x = i + di;
          const y = j + dj;
          if (x >= 0 && y >= 0 && x < N && y < N && !ocean[y * N + x]) { cotier = true; break; }
        }
        if (cotier) cand.poisson.push(c);
      }
    }
  }

  const R = (type, cible, ecart, extra) => placer('ressource', ressources, type, cand[type], cible, ecart, extra);
  const parmi = (liste) => liste[Math.floor(rngR() * liste.length)];
  if (RG.faune) {
    R('gibier', 40, 9, () => ({ variante: parmi(RG.faune.gibier) }));
    R('troupeau', 16, 14, () => ({ variante: parmi(RG.faune.troupeau) }));
  } else {
    R('gibier', 40, 9, (c) => ({ variante: biome[c] === B.TAIGA ? 'élans' : rngR() < 0.65 ? 'cerfs' : 'sangliers' }));
    R('troupeau', 16, 14, (c) => ({
      variante: temp[c] < 1 ? 'rennes' : biome[c] === B.STEPPE && temp[c] > 9
        ? (rngR() < 0.5 ? 'chevaux sauvages' : 'aurochs') : (rngR() < 0.5 ? 'aurochs' : 'bisons'),
    }));
  }
  R('baies', 30, 8);
  R('poisson', 30, 10);
  R('coquillages', 10, 12);
  R('silex', 12, 16);
  R('argile', 12, 14);
  R('sel', 6, 24);
  R('ocre', 6, 24);
  const L = (type, cible, ecart, extra, dejaTrie) => placer('lieu', lieux, type, cand[type], cible, ecart, extra, dejaTrie);
  L('gue', 14, 14);
  L('confluent', 12, 12);
  L('grotte', 16, 12);
  L('source', 10, 18);
  cand.sommet.sort((p, q) => alt[q] - alt[p]);
  L('sommet', 6, 30, (c) => ({ alt: Math.round(alt[c] / 10) * 10 }), true);

  // ── 7. Tribus : la tienne et ses voisines, toutes sur le même modèle ────
  await etape('tribus');
  const rngT = creerAleatoire(`strates:${graine}:tribus`);
  const toutes = [...ressources, ...lieux];
  const candidats = [];
  for (let j = 4; j < N - 4; j++) {
    for (let i = 4; i < N - 4; i++) {
      const c = j * N + i;
      const bm = biome[c];
      if (ocean[c] || lacId[c] >= 0 || riviere[c]) continue;
      if (bm === B.GLACIER || bm === B.ROCHE || bm === B.DESERT || bm === B.MARAIS) continue;
      if (pente[c] > 0.12 || alt[c] > 1100 || temp[c] < RG.tribu[0] || temp[c] > RG.tribu[1] || distEau[c] > 3) continue;
      let proches = 0;
      for (const r of toutes) if ((r.x - i) ** 2 + (r.y - j) ** 2 <= 64) proches++;
      const score = 1 + (distEau[c] <= 1 ? 0.6 : 0.2) + (fertile[c] ? 0.3 : 0) + 0.25 * Math.min(proches, 6) + rngT() * 0.3;
      if (distPort[c] >= 0) candidats.push({ c, x: i, y: j, bm, score }); // on commence toujours près d'une eau à bateau
    }
  }
  candidats.sort((p, q) => q.score - p.score);
  const choisis = [];
  const loinDe = (k, ecart) => choisis.every((t) => (t.x - k.x) ** 2 + (t.y - k.y) ** 2 >= ecart * ecart);
  const centraux = candidats.filter((k) => (k.x - N / 2) ** 2 + (k.y - N / 2) ** 2 < (0.3 * N) ** 2).slice(0, 25);
  if (centraux.length) choisis.push(centraux[Math.floor(rngT() * centraux.length)]);
  else if (candidats.length) choisis.push(candidats[0]);
  const milieux = new Set(choisis.map((k) => k.bm));
  for (const strict of [true, false]) {
    for (const k of candidats) {
      if (choisis.length >= 4) break;
      if (!loinDe(k, 48) || (strict && milieux.has(k.bm))) continue;
      choisis.push(k);
      milieux.add(k.bm);
    }
  }
  const totemsPris = new Set();
  const tribus = choisis.map((k, n) => {
    const autres = RG.totems?.autre ?? TOTEMS.autre;
    // Sous les tropiques, les totems d'Europe n'ont pas leur place : on reste dans ceux de la région.
    const options = (RG.totems?.[k.bm] ?? (RG.tropical ? autres : TOTEMS[k.bm]) ?? autres).filter(([t]) => !totemsPris.has(t));
    const [totem, complement] = options.length ? options[Math.floor(rngT() * options.length)] : autres[n % autres.length];
    totemsPris.add(totem);
    return creerTribu({
      id: `t${n}`,
      nom: `Tribu ${complement}`,
      totem,
      couleur: COULEURS_TRIBUS[n % COULEURS_TRIBUS.length],
      x: k.x,
      y: k.y,
      population: n === 0 ? 25 : 18 + Math.floor(rngT() * 17),
      joueur: n === 0,
    });
  });

  // ── Bilan ────────────────────────────────────────────────────────────────
  const compte = new Array(BIOMES.length).fill(0);
  let terres = 0;
  let sommetMax = 0;
  let casesRiviere = 0;
  for (let c = 0; c < NN; c++) {
    compte[biome[c]]++;
    if (!ocean[c]) terres++;
    if (alt[c] > sommetMax) sommetMax = alt[c];
    if (riviere[c]) casesRiviere++;
  }
  const fleuves = rivieres.filter((r) => {
    const fin = r[r.length - 1];
    const cf = Math.min(N - 1, Math.floor(fin.y)) * N + Math.min(N - 1, Math.floor(fin.x));
    return ocean[cf] && r[r.length - 2].flux >= SEUIL_FLEUVE; // l'embouchure n'a pas de débit propre
  }).length;
  const ventDe = direction8(-vent.x, -vent.y);
  const merVers = terres > 0.995 * NN ? 'aucune'
    : RG.mer === 'archipel' ? 'tout autour des îles'
    : RG.mer === 'isthme' ? `des deux côtés, ${versLa(direction8(mer.x, mer.y))} et ${versLa(direction8(-mer.x, -mer.y))}`
    : versLa(direction8(mer.x, mer.y));

  return {
    graine, N, V,
    altV, alt, pente, ocean, rempli, bas, flux, riviere, lacId, lacs, rivieres,
    distMer, distEau, precip, humidite, temp, amp, biome, fertile,
    ressources, lieux, parCase, tribus,
    vent: { ...vent, de: depuis(ventDe) },
    mer: { ...mer, vers: merVers },
    region: { id: regionId, nom: RG.nom, desc: RG.desc, difficulte: RG.difficulte, tropical: Boolean(RG.tropical), cactus: Boolean(RG.cactus) },
    climat: { tNord, tSud: tNord + ecart },
    stats: {
      terres: terres / NN,
      sommet: sommetMax,
      fleuves,
      lacs: lacs.length,
      casesRiviere,
      biomes: compte.map((n) => n / NN),
    },
    duree: Math.round(maintenant() - debut),
  };
}
