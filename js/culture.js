// culture.js — Jalon 3 : coutumes, traditions, lois, clans, conseil et tabous.
//
// Ce que la tribu refait devient une coutume ; une coutume qui dure devient une tradition ;
// le conseil des clans peut en faire une loi. Comme les pistes, les coutumes s'effacent quand on les oublie.
// Chaque saison, le conseil pose au plus une question : le joueur y répond, ou laisse faire ses anciens.
// Toutes les tribus vivent selon ces règles ; pour les autres, ce sont leurs anciens qui répondent.
//
// La culture agit sur la survie par deux objets posés sur chaque tribu (lus par survie.js) :
//   tribu.mods   : effets durables (savoir-faire, marche, conservation, clans qui boudent…) ;
//   tribu.saison : effets de la saison en cours (rationner, fumer la viande, envoyer des éclaireurs…).
// Comme survie.js, ce module ne dépend pas de Three.js : il tourne aussi dans Node.

import { creerAleatoire } from './bruit.js';
import { SAISONS, direction8 } from './monde.js';
import { RAYON_ZONE, SEUIL_PISTE, conseilDesAnciens, explorerDepuis, nouvellesRegles, recolteBandes, perteMarche, repartitionDe, reveler, reserveZone } from './survie.js';
import { effetsRelations, TYPES_RELATIONS } from './relations.js';

export const SEUIL_COUTUME = 25;     // solidité à partir de laquelle une habitude devient une coutume
export const SEUIL_TRADITION = 60;   // … et une coutume, une tradition (après deux ans au moins)
const AGE_TRADITION = 8;             // saisons qu'une coutume doit durer avant de devenir tradition
const PERTE_COUTUME = 18;            // une coutume ne se perd que sous ce seuil (pas de va-et-vient)
const PERTE_TRADITION = 50;
export const NOMS_NIVEAUX = ['Habitude', 'Coutume', 'Tradition', 'Loi'];

// Effets selon le niveau : 0 rien, 1 coutume, 2 tradition, 3 loi.
const SAVOIR = [1, 1.08, 1.14, 1.2];       // rendement d'une activité
const MARCHE = [1, 0.8, 0.65, 0.55];       // part de la saison perdue en marche
const PISTE = [0.4, 0.5, 0.58, 0.65];      // marche allégée sur une piste
const FOYER = [0, 1, 1, 2];                // moral dans un camp habituel
const FETE = [0, 1, 2, 3];                 // moral en plus des +3 de la fête
const VISION_PLUS = [0, 2, 3, 4];          // km vus en plus autour du camp
const GATE = [1, 0.85, 0.7, 0.6];          // vivres qui se gâtent
const VEILLEE = [0, 1, 1, 2];              // moral en plus des +2 de la veillée
const MEMOIRE = [1, 0.8, 0.6, 0.5];        // vitesse d'oubli des coutumes
const JEUNE_MORAL = [4, 3, 1, 0];          // moral perdu en rationnant
const JEUNE_FAMINE = [1, 0.85, 0.7, 0.6];  // morts de faim
const TOTEM = [0, 1, 1, 1];                // moral donné par l'interdit du totem
const LIEU = [1, 1, 2, 2];                 // moral près des pierres levées ou des tombes
const ROMPRE = [0, 0, 3, 6];               // moral perdu quand on néglige une tradition (une loi)
const MINIMUM_LOI = 0.3;                   // part minimale des bras qu'impose une loi de savoir-faire

const borne = (x, a, b) => (x < a ? a : x > b ? b : x);
const pct = (x) => `${Math.round(x * 100)} %`;
const versLa = (d) => (/^[eo]/.test(d) ? `vers l’${d}` : `vers le ${d}`);
const depuisLa = (d) => (/^[eo]/.test(d) ? `de l’${d}` : `du ${d}`);

/**
 * Tout ce qu'une tribu peut faire naître. `{du}`, `{le}` et `{au}` deviennent le totem de la tribu
 * (« du Saumon », « le Saumon », « au Saumon »).
 */
export const CULTURE = {
  chasseurs: {
    nom: 'Les traqueurs', genre: 'savoir', mot: 'chasseuse', activite: 'chasse', gain: 12, oubli: 0.22,
    geste: 'La chasse occupe le plus de bras.',
    naissance: 'Saison après saison, les chasseurs sont partis ensemble à l’aube. Ce soir, autour du feu, on leur donne un nom : les traqueurs.',
    effet: (n) => `La chasse rapporte ${pct(SAVOIR[n] - 1)} de plus.`,
    loi: 'Au moins 30 % des bras iront toujours à la chasse',
    rompu: 'Les traqueurs n’ont presque pas chassé : ils grognent.',
  },
  pecheurs: {
    nom: 'Les gens de la rivière', genre: 'savoir', mot: 'pêcheuse', activite: 'peche', gain: 12, oubli: 0.22,
    geste: 'La pêche occupe le plus de bras.',
    naissance: 'Les nasses, les harpons, les gestes appris au bord de l’eau : la tribu est devenue gens de la rivière.',
    effet: (n) => `La pêche rapporte ${pct(SAVOIR[n] - 1)} de plus.`,
    loi: 'Au moins 30 % des bras iront toujours à la pêche',
    rompu: 'Les gens de la rivière ont à peine pêché : ils s’en plaignent.',
  },
  cueilleurs: {
    nom: 'Les mains vertes', genre: 'savoir', mot: 'cueilleuse', activite: 'cueillette', gain: 12, oubli: 0.22,
    geste: 'La cueillette occupe le plus de bras.',
    naissance: 'Les cueilleurs connaissent chaque buisson, chaque racine, chaque saison. Leur savoir passe maintenant aux enfants.',
    effet: (n) => `La cueillette rapporte ${pct(SAVOIR[n] - 1)} de plus.`,
    loi: 'Au moins 30 % des bras iront toujours à la cueillette',
    rompu: 'Les mains vertes n’ont presque rien cueilli : elles s’en plaignent.',
  },
  marcheurs: {
    nom: 'Les marcheurs', genre: 'vie', mot: 'voyageuse', gain: 10, oubli: 0.15,
    geste: 'Lever le camp pour une vraie marche.',
    naissance: 'À force de lever le camp, la tribu a appris à marcher léger : on porte moins, on va plus loin.',
    effet: (n) => `La marche fait perdre ${pct(1 - MARCHE[n])} de temps en moins.`,
  },
  foyer: {
    nom: 'Le foyer', genre: 'vie', mot: 'casanière', gain: 10, oubli: 0.15,
    geste: 'Rester dans un camp habituel.',
    naissance: 'Ce camp, on y revient comme on rentre chez soi. Les anciens l’appellent désormais le foyer.',
    effet: (n) => `Dans un camp habituel, le moral gagne ${FOYER[n]} par saison.`,
  },
  chemins: {
    nom: 'Les chemins des ancêtres', genre: 'vie', mot: 'fidèle aux anciens chemins', gain: 8, oubli: 0.15,
    geste: 'Marcher sur les pistes déjà creusées.',
    naissance: 'Les pieds de la tribu retrouvent les pistes des anciens passages. On dit que les ancêtres y marchent encore.',
    effet: (n) => `Sur les pistes, la marche est allégée de ${pct(PISTE[n])}, au lieu de 40 %.`,
  },
  fete: {
    nom: (t) => (t.tropical ? 'La fête des pluies' : 'La fête du printemps'), genre: 'rite', mot: 'festive', saison: 0, gain: 16, oubli: 0.2,
    geste: 'Fêter le retour de la belle saison.',
    naissance: 'Pour la deuxième fois, la tribu a fêté le retour de la belle saison. C’est devenu une coutume, attendue de tous.',
    effet: (n) => `La fête redonne ${3 + FETE[n]} de moral.`,
    loi: 'La fête aura lieu chaque année, si les vivres le permettent',
    rompu: 'Pas de fête cette année : la tribu le prend mal.',
  },
  eclaireurs: {
    nom: 'Les éclaireurs', genre: 'rite', mot: 'curieuse', saison: 1, gain: 16, oubli: 0.2,
    geste: 'Envoyer des éclaireurs en été.',
    naissance: 'Chaque été, des jeunes partent loin et reviennent avec des récits. La tribu a désormais ses éclaireurs.',
    effet: (n) => `Depuis le camp, la tribu voit ${VISION_PLUS[n]} km plus loin.`,
    loi: 'Des éclaireurs partiront chaque été',
  },
  fumoir: {
    nom: 'Le fumoir', genre: 'savoir', mot: 'prévoyante', saison: 2, gain: 16, oubli: 0.2,
    geste: 'Fumer la viande à l’automne.',
    naissance: 'La viande fumée a tenu jusqu’au printemps. Le fumoir est devenu un savoir de la tribu.',
    effet: (n) => `Toute l’année, les vivres se gâtent ${pct(1 - GATE[n])} moins.`,
    loi: 'On fumera la viande chaque automne',
  },
  veillees: {
    nom: 'Les veillées', genre: 'rite', mot: 'conteuse', saison: 3, gain: 16, oubli: 0.2,
    geste: 'Veiller et raconter {en_hiver}.',
    naissance: 'Pendant les longues nuits, on raconte. Les histoires de la tribu ne se perdent plus.',
    effet: (n) => `La veillée redonne ${2 + VEILLEE[n]} de moral, et les coutumes s’oublient moins vite.`,
    loi: 'On veillera {chaque_hiver}',
    rompu: 'Pas de veillées {cet_hiver} : les anciens s’en offusquent.',
  },
  jeune: {
    nom: 'Le jeûne partagé', genre: 'rite', mot: 'solidaire', gain: 14, oubli: 0.015,
    geste: 'Rationner quand les vivres manquent.',
    naissance: 'Quand la nourriture manque, chacun prend moins pour que tous vivent. C’est devenu la règle du partage.',
    effet: (n) => `Rationner ne coûte que ${JEUNE_MORAL[n]} de moral, et la faim tue ${pct(1 - JEUNE_FAMINE[n])} de moins.`,
    loi: 'On rationnera dès que les anciens prévoient la disette',
  },
  totem: {
    nom: 'L’interdit {du}', genre: 'tabou', mot: 'pieuse', gain: 26, oubli: 0.015,
    geste: 'Épargner l’animal de la tribu.',
    naissance: 'On ne touche plus {au}. Son esprit protège la tribu, et la tribu le protège.',
    effet: (n) => `L’esprit {du} veille : moral +${TOTEM[n]} par saison, mais la chasse rapporte 3 % de moins.`,
    loi: 'Nul ne chassera plus {le}',
  },
  tombes: {
    nom: 'Les tombes des ancêtres', genre: 'lieu', mot: 'fidèle à ses morts', gain: 16, oubli: 0.015,
    geste: 'Enterrer ses morts, revenir près de leurs tombes.',
    naissance: 'Les morts reposent sous les tertres. En passant, on s’arrête pour les saluer.',
    effet: (n) => `Près des tombes de la tribu, le moral gagne ${LIEU[n]} par saison.`,
  },
  pierres: {
    nom: 'Les pierres levées', genre: 'lieu', mot: 'bâtisseuse', gain: 16, oubli: 0.015,
    geste: 'Lever des pierres, revenir près d’elles.',
    naissance: 'Les pierres levées marquent les lieux où l’on parle aux esprits. La tribu y revient.',
    effet: (n) => `Près des pierres levées, le moral gagne ${LIEU[n]} par saison.`,
  },
};
export const IDS = Object.keys(CULTURE);
const SAVOIRS = ['chasseurs', 'pecheurs', 'cueilleurs'];
const RITE_DE_SAISON = ['fete', 'eclaireurs', 'fumoir', 'veillees'];

// Les rites se font avec des bras : une à trois bandes quittent la récolte pour la saison.
const FETE_BANDES = [0, 0, 3, 5];          // moral en plus, selon le nombre de bandes
const FETE_PART = 0.15;                    // rations par personne et par bande
const FUMOIR_BANDES = [1, 0.55, 0.35, 0.2]; // part des vivres qui se gâte encore
const VEILLEE_BANDES = [0, 0, 2, 3];
export const PORTEE_ECLAIREURS = 45;       // km : au-delà, on ne revient pas avant la saison suivante
/** Plus les éclaireurs vont loin, plus ils risquent de ne pas revenir. */
export const risqueEclaireurs = (km) => borne((km - 20) / 100, 0, 0.25);

// Ce que chaque clan répondrait à une question (indice de la réponse), selon son penchant.
const VOIX = {
  rationner: { chasse: 1, cueillette: 0, peche: 1, voyage: 1, foyer: 0, tradition: 0 },
  tombes: { chasse: 1, cueillette: 0, peche: 0, voyage: 1, foyer: 0, tradition: 0 },
  pierres: { chasse: 1, cueillette: 1, peche: 1, voyage: 1, foyer: 0, tradition: 0 },
  totem: { chasse: 1, cueillette: 0, peche: 0, voyage: 0, foyer: 1, tradition: 0 },
  emissaires: { chasse: 1, cueillette: 0, peche: 0, voyage: 0, foyer: 1, tradition: 1 },
  rencontre: { chasse: 2, cueillette: 0, peche: 0, voyage: 0, foyer: 1, tradition: 1 },
  aide: { chasse: 1, cueillette: 1, peche: 1, voyage: 0, foyer: 0, tradition: 0 },
  chasse: { chasse: 0, cueillette: 1, peche: 1, voyage: 0, foyer: 1, tradition: 1 },
  rassemblement: { chasse: 0, cueillette: 1, peche: 1, voyage: 0, foyer: 1, tradition: 0 },
  union: { chasse: 1, cueillette: 0, peche: 1, voyage: 0, foyer: 0, tradition: 1 },
  vengeance: { chasse: 0, cueillette: 1, peche: 1, voyage: 1, foyer: 1, tradition: 0 },
};
const VOIX_POUR = 4;
const VOIX_CONTRE = -7;
/** Qui, parmi les clans, penche pour quelle réponse : [{ clan, k }], ou une liste vide si la question ne les divise pas. */
export const avisClans = (t, q) => (q && VOIX[q.type] ? t.clans.map((clan) => ({ clan, k: VOIX[q.type][clan.penchant] })) : []);

// ── Clans ─────────────────────────────────────────────────────────────────
const NOMS_CLANS = [
  'du Silex', 'de l’Ocre', 'du Vent', 'de la Braise', 'de la Lune', 'des Roseaux', 'du Sel',
  'de la Corne', 'des Pins', 'de l’Argile', 'du Tonnerre', 'de la Pluie', 'du Bouleau', 'de l’Aube',
];
const PENCHANTS = ['chasse', 'cueillette', 'peche', 'voyage', 'foyer', 'tradition'];
export const DESC_PENCHANT = {
  chasse: 'aime la chasse', cueillette: 'aime la cueillette', peche: 'aime la pêche',
  voyage: 'aime voyager', foyer: 'aime rester au camp', tradition: 'garde les traditions',
};
// Ce que chaque clan pense d'une loi : +0,35 s'il l'aime, négatif s'il la redoute.
const ALIGNEMENT = {
  chasseurs: { chasse: 0.35, cueillette: -0.15, peche: -0.15 },
  pecheurs: { peche: 0.35, chasse: -0.15, cueillette: -0.15 },
  cueilleurs: { cueillette: 0.35, chasse: -0.15, peche: -0.15 },
  marcheurs: { voyage: 0.35, foyer: -0.3 },
  foyer: { foyer: 0.35, voyage: -0.3 },
  chemins: { voyage: 0.2 },
  eclaireurs: { voyage: 0.25, foyer: -0.1 },
  fete: { foyer: 0.1 },
  veillees: { foyer: 0.15 },
};

function melanger(rng, tableau) {
  for (let k = tableau.length - 1; k > 0; k--) {
    const j = Math.floor(rng() * (k + 1));
    [tableau[k], tableau[j]] = [tableau[j], tableau[k]];
  }
  return tableau;
}

/** Les clans d'une tribu : leurs penchants suivent ce que le pays natal offre (`part` : chasse, cueillette, pêche). */
function creerClans(rng, t, part) {
  const n = t.population < 22 ? 2 : 3;
  const noms = melanger(rng, NOMS_CLANS.slice()).slice(0, n);
  const poidsPenchant = { chasse: 3 * part.chasse, cueillette: 3 * part.cueillette, peche: 3 * part.peche, voyage: 0.7, foyer: 0.7, tradition: 0.7 };
  const penchants = [];
  for (let k = 0; k < n; k++) {
    const libres = PENCHANTS.filter((p) => !penchants.includes(p));
    const total = libres.reduce((s, p) => s + poidsPenchant[p], 0);
    let r = rng() * total;
    let choix = libres[libres.length - 1];
    for (const p of libres) { r -= poidsPenchant[p]; if (r <= 0) { choix = p; break; } }
    penchants.push(choix);
  }
  const poids = noms.map(() => 0.6 + rng());
  const total = poids.reduce((a, b) => a + b, 0);
  return noms.map((nom, k) => ({ nom, penchant: penchants[k], poids: poids[k] / total, humeur: 60 }));
}

/** Le tempérament de la tribu : la chance que ses anciens disent oui à chaque rite. */
function creerTemperament(rng, clans) {
  const base = () => 0.3 + rng() * 0.5;
  const tp = { fete: base(), eclaireurs: base(), fumoir: base(), veillees: base(), totem: base(), pierres: base(), tombes: 0.55 + rng() * 0.4, loi: 0.5 + rng() * 0.4 };
  for (const k of clans) {
    if (k.penchant === 'tradition') { tp.fete += 0.15; tp.veillees += 0.2; tp.pierres += 0.15; tp.totem += 0.15; tp.loi += 0.15; }
    if (k.penchant === 'voyage') tp.eclaireurs += 0.25;
    if (k.penchant === 'foyer') { tp.veillees += 0.1; tp.fete += 0.1; }
    if (k.penchant === 'chasse') tp.fumoir += 0.2;
  }
  for (const k of Object.keys(tp)) tp[k] = borne(tp[k], 0.1, 0.95);
  return tp;
}
export const nomClan = (k) => `Clan ${k.nom}`;

// ── Lecture de la culture d'une tribu ─────────────────────────────────────
export const niveau = (t, id) => t.niveaux?.[id] ?? 0;
export const estLoi = (t, id) => (t.lois ?? []).some((l) => l.id === id);

function complement(t) {
  const m = /^Tribu (.+)$/.exec(t.nom ?? '');
  return m ? m[1] : `du ${t.totem}`;
}
/** Le totem de la tribu sous ses trois formes : « du Saumon », « le Saumon », « au Saumon ». */
function formes(t) {
  const du = complement(t);
  const reste = (n) => du.slice(n);
  if (du.startsWith('du ')) return { du, le: `le ${reste(3)}`, au: `au ${reste(3)}` };
  if (du.startsWith('de la ')) return { du, le: `la ${reste(6)}`, au: `à la ${reste(6)}` };
  if (du.startsWith('de l’')) return { du, le: `l’${reste(5)}`, au: `à l’${reste(5)}` };
  if (du.startsWith('des ')) return { du, le: `les ${reste(4)}`, au: `aux ${reste(4)}` };
  return { du, le: du, au: `à ${du}` };
}
/** Sous les tropiques, l'« hiver » du calendrier est la saison sèche. */
const HIVER = {
  '{hiver}': ['l’hiver', 'la saison sèche'], '{d_hiver}': ['d’hiver', 'de la saison sèche'],
  '{en_hiver}': ['en hiver', 'à la saison sèche'], '{chaque_hiver}': ['chaque hiver', 'chaque saison sèche'],
  '{cet_hiver}': ['cet hiver', 'cette saison sèche'],
};
export function texte(t, s) {
  if (!s) return s ?? '';
  const f = formes(t);
  let r = s.replaceAll('{du}', f.du).replaceAll('{le}', f.le).replaceAll('{au}', f.au);
  for (const [cle, [froid, tropical]] of Object.entries(HIVER)) r = r.replaceAll(cle, t.tropical ? tropical : froid);
  return r;
}
export function nomCoutume(t, id) {
  const n = CULTURE[id].nom;
  return texte(t, typeof n === 'function' ? n(t) : n);
}
export const effetCoutume = (t, id, n = Math.max(1, niveau(t, id))) => texte(t, CULTURE[id].effet(n));

/** Ce que la tribu a de culture, du plus fort au plus faible (habitudes naissantes comprises). */
export function listeCulture(t) {
  return IDS.filter((id) => niveau(t, id) > 0 || (t.coutumes?.[id] ?? 0) >= 6)
    .map((id) => ({
      id, nom: nomCoutume(t, id), niveau: niveau(t, id), solidite: Math.round(t.coutumes?.[id] ?? 0),
      genre: CULTURE[id].genre, geste: texte(t, CULTURE[id].geste), effet: effetCoutume(t, id),
      loi: CULTURE[id].loi ? texte(t, CULTURE[id].loi) : null, depuis: t.memoire?.nes?.[id] ?? null,
    }))
    .sort((a, b) => b.niveau - a.niveau || b.solidite - a.solidite);
}

/** Le caractère d'une tribu en un ou deux mots (« chasseuse et pieuse »), ou null. */
export function caractere(t) {
  const fortes = IDS.filter((id) => niveau(t, id) >= 1)
    .sort((a, b) => niveau(t, b) - niveau(t, a) || (t.coutumes[b] ?? 0) - (t.coutumes[a] ?? 0));
  if (!fortes.length) return null;
  // Un seul trait de savoir-faire (le plus fort), puis le trait le plus fort parmi les autres.
  const metier = fortes.find((id) => SAVOIRS.includes(id));
  const autre = fortes.find((id) => !SAVOIRS.includes(id));
  const mots = [metier, autre].filter(Boolean).map((id) => CULTURE[id].mot);
  return mots.length === 2 ? `${mots[0]} et ${mots[1]}` : mots[0];
}

/** Soutien des clans à une loi (0 à 1), pondéré par leur taille. */
export function soutienLoi(t, id) {
  let total = 0;
  let pour = 0;
  for (const k of t.clans ?? []) {
    let a = 0.3 + k.humeur / 200 + (ALIGNEMENT[id]?.[k.penchant] ?? 0);
    if (k.penchant === 'tradition') a += 0.25;
    pour += k.poids * borne(a, 0, 1);
    total += k.poids;
  }
  return total ? pour / total : 0.5;
}

// ── Mise en place ─────────────────────────────────────────────────────────
/** Prépare la culture d'un monde fraîchement généré (après demarrerSurvie). */
export function demarrerCulture(monde) {
  monde.culture = {
    rng: creerAleatoire(`strates:${monde.graine}:culture`),
    monuments: [],   // traces bâties : pierres levées, tombes, lieux néfastes, pierres des lois
  };
  const rng = monde.culture.rng;
  for (const t of monde.tribus) {
    // Ce que le pays natal offre : la tribu y a déjà ses habitudes, et ses clans leurs penchants.
    const z = reserveZone(monde, monde.survie, t.position.y * monde.N + t.position.x, 0);
    const somme = z.chasse + z.cueillette + z.peche || 1;
    const part = { chasse: z.chasse / somme, cueillette: z.cueillette / somme, peche: z.peche / somme };
    t.coutumes ??= {};
    const natale = SAVOIRS.reduce((m, id) => (part[CULTURE[id].activite] > part[CULTURE[m].activite] ? id : m), SAVOIRS[0]);
    t.coutumes[natale] = Math.max(t.coutumes[natale] ?? 0, 8);
    t.niveaux = {};
    t.lois = [];
    t.lieux = [];
    t.clans = creerClans(rng, t, part);
    t.temperament = creerTemperament(rng, t.clans);
    t.memoire = { nes: {}, traditions: {}, questions: {}, lieuxProposes: [], morts: 0 };
    t.immobile = 0;
    t.tropical = Boolean(monde.region?.tropical);
    t.question = null;
    t.auto = [];
    t.saison = null;
    calculerMods(monde, t);
  }
  return monde.culture;
}

/** Les effets durables de la culture, lus par survie.js. */
function calculerMods(monde, t) {
  const n = (id) => niveau(t, id);
  let minimum = null;
  for (const id of SAVOIRS) {
    if (n(id) === 3) (minimum ??= {})[CULTURE[id].activite] = MINIMUM_LOI;
  }
  let effort = 1;
  for (const k of t.clans) if (k.humeur < 25) effort -= k.poids * 0.35; // un clan qui boude travaille moins
  const attraits = [];
  for (const l of t.lieux) {
    if (l.type === 'nefaste') attraits.push({ x: l.x, y: l.y, r: 3, f: 0.55 });
    else if (l.type === 'pierres' || l.type === 'tombe') attraits.push({ x: l.x, y: l.y, r: 4, f: 1.04 });
  }
  t.mods = {
    savoir: {
      chasse: SAVOIR[n('chasseurs')] * (n('totem') ? 0.97 : 1),
      cueillette: SAVOIR[n('cueilleurs')],
      peche: SAVOIR[n('pecheurs')],
    },
    marche: MARCHE[n('marcheurs')],
    piste: PISTE[n('chemins')],
    gate: GATE[n('fumoir')],
    vision: VISION_PLUS[n('eclaireurs')],
    famine: JEUNE_FAMINE[n('jeune')],
    effort: Math.max(0.5, effort),
    minimum,
    attraits,
  };
}

const caseCamp = (monde, t) => t.position.y * monde.N + t.position.x;
const distance2 = (a, x, y) => (a.x - x) ** 2 + (a.y - y) ** 2;
const lieuxProches = (t, type, x, y, r) => t.lieux.filter((l) => l.type === type && distance2(l, x, y) <= r * r);

// ── Le conseil : une question par saison ──────────────────────────────────
const NOMS_LIEUX = { grotte: 'une grotte', source: 'une source', sommet: 'un sommet', confluent: 'un confluent', gue: 'un gué' };
const PRES_DE = { grotte: 'de la grotte', source: 'de la source', sommet: 'du sommet', confluent: 'du confluent', gue: 'du gué' };

/** La direction où l'inconnu est le plus vaste, pour les éclaireurs (ou null si tout est connu). */
export function directionInconnue(monde, t) {
  const { N } = monde;
  let meilleur = null;
  for (let k = 0; k < 8; k++) {
    const a = (k / 8) * Math.PI * 2;
    const cx = Math.round(t.position.x + Math.cos(a) * 20);
    const cy = Math.round(t.position.y + Math.sin(a) * 20);
    let n = 0;
    for (let dy = -10; dy <= 10; dy++) {
      for (let dx = -10; dx <= 10; dx++) {
        if (dx * dx + dy * dy > 100) continue;
        const x = cx + dx;
        const y = cy + dy;
        if (x < 0 || y < 0 || x >= N || y >= N) continue;
        const c = y * N + x;
        if (!t.connu[c] && !monde.ocean[c]) n++;
      }
    }
    if (!meilleur || n > meilleur.n) meilleur = { cx, cy, n, dir: direction8(Math.cos(a), Math.sin(a)) };
  }
  return meilleur && meilleur.n >= 40 ? meilleur : null;
}

function questionRationner(t, manque, besoin) {
  const n = niveau(t, 'jeune');
  return {
    type: 'rationner', titre: 'Les réserves ne suffiront pas',
    texte: `Les anciens ont compté : même en suivant leur conseil, il manquera environ ${Math.round(manque)} rations cette saison. On peut rationner, ou lever le camp vers un lieu plus riche.`,
    reponses: [
      { texte: 'Rationner', detail: `Chacun mange les trois quarts de sa part. Pas de naissances.${JEUNE_MORAL[n] ? ` Moral −${JEUNE_MORAL[n]}.` : ''}` },
      { texte: 'Manger à sa faim', detail: 'Au risque de la famine.' },
    ],
    conseil: manque >= besoin * 0.06 ? 0 : 1,
  };
}

function questionLoi(monde, t, id) {
  const soutien = soutienLoi(t, id);
  const loi = CULTURE[id].loi ? `${texte(t, CULTURE[id].loi)}. ` : '';
  return {
    type: 'loi', titre: 'Le conseil des clans', coutume: id, soutien,
    texte: `Les anciens proposent de faire de « ${nomCoutume(t, id)} » une loi. ${loi}Une loi ne s’oublie plus et ses effets sont au plus fort. Les clans y sont favorables à ${pct(soutien)}.`,
    reponses: [
      { texte: 'Soumettre au vote', detail: soutien >= 0.5 ? 'Le vote devrait passer. Une pierre sera levée au camp.' : 'Le vote risque d’échouer : moral −2.' },
      { texte: 'Pas encore', detail: 'Les anciens en reparleront plus tard.' },
    ],
    conseil: soutien >= 0.6 && penche(monde, t, 'loi') ? 0 : 1,
  };
}

/** Les anciens penchent pour le oui selon le tempérament de la tribu (tirage reproductible). */
const penche = (monde, t, type) => monde.culture.rng() < (t.temperament?.[type] ?? 0.5);

function questionTombes(monde, t, morts) {
  return {
    type: 'tombes', titre: 'Le deuil',
    texte: `${morts} des nôtres sont morts la saison passée. Les anciens veulent les enterrer près du camp, sous des tertres, avec des offrandes.`,
    reponses: [
      { texte: 'Les enterrer ici', detail: 'Des tombes resteront près de ce camp. Y revenir réconfortera la tribu.' },
      { texte: 'Repartir sans attendre', detail: 'Moral −3.' },
    ],
    conseil: penche(monde, t, 'tombes') ? 0 : 1,
  };
}

function questionClan(t, k, indice) {
  const cout = Math.max(1, Math.round(t.population * 0.15));
  return {
    type: 'clan', titre: `Le clan ${k.nom} gronde`, clan: indice, cout,
    texte: `Le clan ${k.nom} ${DESC_PENCHANT[k.penchant]} et trouve qu’on l’oublie.${k.rancune ? ` Il n’a pas digéré votre choix : « ${k.rancune.titre} ».` : ''} S’il se met à bouder, ses bras travailleront moins.`,
    reponses: [
      { texte: 'Lui offrir la première part', detail: `−${cout} rations. Le clan s’apaise.` },
      { texte: 'Lui demander patience', detail: 'Le clan se fâche un peu plus ; les autres apprécient.' },
    ],
    conseil: t.vivres >= cout + t.population * 0.2 ? 0 : 1,
  };
}

function questionPierres(monde, t, lieu) {
  return {
    type: 'pierres', titre: 'Un lieu qui parle', lieu: { c: lieu.c, x: lieu.x, y: lieu.y, type: lieu.type },
    texte: `Près du camp, ${NOMS_LIEUX[lieu.type] ?? 'un lieu étrange'} impressionne la tribu. Les anciens voudraient y lever des pierres pour honorer les esprits.`,
    reponses: [
      { texte: 'Lever des pierres', detail: 'Quelques bras y passent la saison (−6 % de récolte). Le lieu deviendra sacré pour la tribu.' },
      { texte: 'Pas cette saison', detail: 'Le lieu restera ce qu’il est.' },
    ],
    conseil: penche(monde, t, 'pierres') ? 0 : 1,
  };
}

function questionTotem(monde, t) {
  const gain = Math.max(2, Math.round(t.population * 0.3));
  const n = niveau(t, 'totem');
  return {
    type: 'totem', titre: 'L’animal de la tribu', gain,
    texte: texte(t, `Les chasseurs ont croisé {le}, l’animal de la tribu. Le chasser nourrirait tout le monde ; l’épargner honorerait son esprit.`),
    reponses: [
      { texte: 'L’épargner', detail: 'Moral +3. Le chasser pourrait devenir interdit.' },
      { texte: 'Le chasser', detail: `+${gain} rations, mais moral −${n ? 8 : 4}${n ? ' : on brise un interdit' : ''}.` },
    ],
    conseil: n || (t.vivres >= t.population * 0.3 && penche(monde, t, 'totem')) ? 0 : 1,
  };
}

function questionFete(monde, t, cout) {
  const n = niveau(t, 'fete');
  return {
    type: 'fete', titre: t.tropical ? 'Le retour des pluies' : 'Le retour du printemps', cout,
    texte: t.tropical
      ? 'Les pluies reviennent et la terre reverdit. On fête la saison nouvelle ?'
      : 'Les premières pousses sortent de terre. On fête le retour du printemps ?',
    reponses: [
      { texte: 'Faire la fête', detail: `−${cout} rations, moral +${3 + FETE[n]}.` },
      { texte: 'Garder les vivres', detail: n >= 2 ? `La tradition serait négligée : moral −${ROMPRE[2]}.` : 'Rien ne change.' },
    ],
    conseil: n >= 2 || (t.vivres >= cout + t.population * 0.4 && penche(monde, t, 'fete')) ? 0 : 1,
  };
}

function questionEclaireurs(monde, t, cible) {
  const n = niveau(t, 'eclaireurs');
  return {
    type: 'eclaireurs', titre: 'Au-delà des collines', cible,
    texte: `Des jeunes veulent partir ${versLa(cible.dir)}, voir ce qu’il y a au-delà de ce que l’on connaît.`,
    reponses: [
      { texte: 'Les laisser partir', detail: 'Ils manqueront à la récolte (−7 %), mais rapporteront la carte d’une région.' },
      { texte: 'Tout le monde à la récolte', detail: n >= 2 ? `La tradition serait négligée : moral −${ROMPRE[2]}.` : 'Rien ne change.' },
    ],
    conseil: t.vivres >= t.population * 0.4 && (n >= 2 || penche(monde, t, 'eclaireurs')) ? 0 : 1,
  };
}

function questionFumoir(monde, t) {
  const n = niveau(t, 'fumoir');
  return {
    type: 'fumoir', titre: texte(t, 'Les réserves {d_hiver}'),
    texte: t.tropical
      ? 'Avant la saison sèche, le gibier est gras. Fumer et sécher la viande prend du temps, mais elle se garde bien mieux.'
      : 'Le gibier d’automne est gras. Fumer et sécher la viande prend du temps, mais elle se garde bien mieux.',
    reponses: [
      { texte: 'Fumer et sécher', detail: '−5 % de récolte ; cette saison, presque rien ne se gâte.' },
      { texte: 'Manger frais', detail: n >= 2 ? `La tradition serait négligée : moral −${ROMPRE[2]}.` : 'Rien ne change.' },
    ],
    conseil: n >= 2 || ((t.repartition?.chasse ?? 0) >= 0.3 && penche(monde, t, 'fumoir')) ? 0 : 1,
  };
}

function questionVeillees(monde, t) {
  const n = niveau(t, 'veillees');
  return {
    type: 'veillees', titre: t.tropical ? 'Les soirées de la saison sèche' : 'La longue nuit',
    texte: t.tropical
      ? 'Les soirées s’étirent. Les anciens proposent de veiller autour du feu pour raconter les histoires de la tribu.'
      : 'Les nuits d’hiver sont longues. Les anciens proposent de veiller au coin du feu pour raconter les histoires de la tribu.',
    reponses: [
      { texte: 'Veiller et raconter', detail: `Moral +${2 + VEILLEE[n]}, mais il faut du bois et des forces : −3 % de récolte.` },
      { texte: 'Dormir tôt', detail: n >= 2 ? `La tradition serait négligée : moral −${ROMPRE[2]}.` : 'Rien ne change.' },
    ],
    conseil: n >= 2 || penche(monde, t, 'veillees') ? 0 : 1,
  };
}

/** La question de la saison, et ce que les lois font d'office. */
function choisirQuestion(monde, t, saison) {
  const tour = monde.survie.tour;
  const memo = t.memoire;
  const depuis = (type) => tour - (memo.questions[type] ?? -99);
  const auto = [];
  const { N } = monde;
  const ici = caseCamp(monde, t);
  const x = ici % N;
  const y = (ici / N) | 0;

  // 1. La disette qui vient : on rationne, ou l'on part.
  // Le conseil des anciens est gardé : la résolution et l'interface s'en servent aussi.
  const ex = explorerDepuis(monde, monde.survie, t, saison);
  const conseil = conseilDesAnciens(monde, monde.survie, t, saison, ex);
  t.prevu = { tour, ex, conseil };
  const neuf = nouvellesRegles(monde);
  t.riteSaison = neuf ? riteDeSaison(monde, t, saison) : null;
  const manque = conseil.besoin - (t.vivres + conseil.recolte);
  if (manque > conseil.besoin * 0.05) {
    if (estLoi(t, 'jeune')) auto.push({ type: 'rationner', texte: 'Par la loi, la tribu rationne : la disette est annoncée.' });
    else return { question: questionRationner(t, manque, conseil.besoin), auto: autoDeSaison(monde, t, saison, auto) };
  }

  autoDeSaison(monde, t, saison, auto);
  // On ne danse pas le ventre vide : les anciens gardent tous les bras si les réserves restent maigres.
  const marge = t.vivres + conseil.recolte * 0.92 - conseil.besoin;
  if (t.riteSaison?.conseille && marge < t.population * (t.riteSaison.type === 'fumoir' ? 0.15 : 0.35)) t.riteSaison.conseille = false;
  if (t.riteSaison?.conseille) conseillerRite(monde, t, saison, t.riteSaison);
  let q = null;
  // 2. Une tradition mûre : le conseil propose d'en faire une loi.
  const mures = IDS.filter((id) => niveau(t, id) === 2 && tour - (memo.traditions[id] ?? tour) >= 8)
    .sort((a, b) => (t.coutumes[b] ?? 0) - (t.coutumes[a] ?? 0));
  if (mures.length && depuis('loi') >= 24 && (t.coutumes[mures[0]] ?? 0) >= 80) q = questionLoi(monde, t, mures[0]);
  // 3. Le deuil.
  else if (memo.morts >= 2 && depuis('tombes') >= 3 && !lieuxProches(t, 'tombe', x, y, 3).length) q = questionTombes(monde, t, memo.morts);
  else {
    // 4. Un clan qui gronde.
    let pire = -1;
    t.clans.forEach((k, n) => { if (k.humeur < 40 && (pire < 0 || k.humeur < t.clans[pire].humeur)) pire = n; });
    const contestee = neuf && pire >= 0 && depuis('contestation') >= 12 ? loiContestee(t, t.clans[pire], tour) : null;
    if (contestee) q = questionContestation(t, t.clans[pire], pire, contestee);
    else if (pire >= 0 && depuis('clan') >= 4) q = questionClan(t, t.clans[pire], pire);
    else {
      // 5. Un lieu remarquable tout près, pas encore honoré.
      const lieu = monde.lieux.find((l) => NOMS_LIEUX[l.type] && distance2(l, x, y) <= 9 && !memo.lieuxProposes.includes(l.c));
      if (lieu) q = questionPierres(monde, t, lieu);
      // 6. L'animal de la tribu, de temps en temps, pour les tribus qui chassent.
      else if (!estLoi(t, 'totem') && (t.repartition?.chasse ?? 0) >= 0.3 && depuis('totem') >= 8 && monde.culture.rng() < 0.15) q = questionTotem(monde, t);
      // 7. La question de la saison, si aucune loi n'y répond déjà.
      else q = neuf ? null : questionDeSaison(monde, t, saison);
    }
  }
  return { question: q, auto };
}

/** Le rite que la saison propose : on y envoie des bandes, depuis la carte (null : rien à fêter, ou la loi s'en charge). */
function riteDeSaison(monde, t, saison) {
  const q = questionDeSaison(monde, t, saison);
  if (!q) return null;
  return { type: q.type, titre: q.titre, texte: q.texte, cible: q.cible ?? null, conseille: q.conseil === 0, attendu: niveau(t, q.type) >= 2 };
}
/** Les anciens y enverraient la bande qui rapporte le moins. */
function conseillerRite(monde, t, saison, rite) {
  const { conseil, ex } = t.prevu;
  const lieu = conseil.destination ?? caseCamp(monde, t);
  const perte = conseil.destination != null ? perteMarche(ex.cout[conseil.destination], t) : 0;
  const { parBande } = recolteBandes(monde, monde.survie, t, lieu, saison, conseil.bandes, perte);
  const n = (a) => conseil.bandes.filter((b) => b.a === a).length;
  const libre = (b) => n(b.a) - 1 >= Math.round((t.mods?.minimum?.[b.a] ?? 0) * 10);
  let i = -1;
  conseil.bandes.forEach((b, k) => { if (libre(b) && (i < 0 || parBande[k] < parBande[i])) i = k; });
  if (i < 0) return;
  const c = rite.type === 'eclaireurs' ? borne(rite.cible.cy, 0, monde.N - 1) * monde.N + borne(rite.cible.cx, 0, monde.N - 1) : lieu;
  conseil.bandes = conseil.bandes.map((b, k) => (k === i ? { a: 'rite', c } : b));
  conseil.repartition = repartitionDe(conseil.bandes);
  conseil.recolte = recolteBandes(monde, monde.survie, t, lieu, saison, conseil.bandes, perte).total;
}

/** Ce que font les bandes retirées de la récolte : le rite de la saison, au camp `c0`, et les éclaireurs, au loin. */
export function ritesDe(monde, t, bandes, c0, saison) {
  const { N } = monde;
  const r = { type: null, n: 0, cibles: [], cout: 0 };
  let auCamp = 0;
  for (const b of bandes ?? []) {
    if (b.a !== 'rite') continue;
    const km = Math.hypot((b.c % N) - (c0 % N), ((b.c / N) | 0) - ((c0 / N) | 0));
    if (km <= RAYON_ZONE + 0.01) auCamp += 1;
    else if (saison !== 3) r.cibles.push({ c: b.c, km });
  }
  const type = RITE_DE_SAISON[saison];
  if (auCamp && type !== 'eclaireurs' && t.riteSaison?.type === type) {
    r.type = type;
    r.n = Math.min(3, auCamp);
    if (type === 'fete') r.cout = Math.round(t.population * FETE_PART) * r.n;
  }
  return r;
}
/** Ce que vaut un rite pour un nombre de bandes, en mots. */
export function effetRite(t, type, n) {
  const v = niveau(t, type);
  if (type === 'fete') return `moral +${3 + FETE[v] + FETE_BANDES[n]}, −${Math.round(t.population * FETE_PART) * n} rations`;
  if (type === 'fumoir') return `il se gâte ${pct(1 - FUMOIR_BANDES[n])} de vivres en moins`;
  if (type === 'veillees') return `moral +${2 + VEILLEE[v] + VEILLEE_BANDES[n]}`;
  return '';
}

/** Une loi d'au moins deux ans que ce clan ne supporte pas (il n'en garde aucune si elle le sert). */
function loiContestee(t, k, tour) {
  if (k.penchant === 'tradition') return null;
  const age = (l) => tour - l.tour >= 8 && (ALIGNEMENT[l.id]?.[k.penchant] ?? 0) <= 0;
  const liste = t.lois.filter(age).sort((a, b) => (ALIGNEMENT[a.id]?.[k.penchant] ?? 0) - (ALIGNEMENT[b.id]?.[k.penchant] ?? 0));
  return liste[0]?.id ?? null;
}
function questionContestation(t, k, indice, id) {
  return {
    type: 'contestation', titre: 'Une loi contestée', clan: indice, coutume: id,
    texte: `Le clan ${k.nom} ${DESC_PENCHANT[k.penchant]} et ne veut plus de la loi « ${nomCoutume(t, id)} ». Il menace de ne plus la suivre.`,
    reponses: [
      { texte: 'Tenir la loi', detail: 'Moral −2, et le clan gardera longtemps sa colère.' },
      { texte: 'Abolir la loi', detail: 'Le clan s’apaise. La loi redevient une simple tradition ; sa pierre reste, et les gardiens des traditions s’offusquent.' },
    ],
    conseil: soutienLoi(t, id) >= 0.5 ? 0 : 1,
  };
}

/** Les rites de saison que les lois rendent automatiques. */
function autoDeSaison(monde, t, saison, auto) {
  const cout = Math.round(t.population * 0.3);
  if (saison === 0 && estLoi(t, 'fete') && t.vivres >= cout) auto.push({ type: 'fete', cout, texte: `Par la loi, la tribu fait la fête (−${cout} rations).` });
  if (saison === 1 && estLoi(t, 'eclaireurs')) {
    const cible = directionInconnue(monde, t);
    if (cible) auto.push({ type: 'eclaireurs', cible, texte: `Par la loi, des éclaireurs partent ${versLa(cible.dir)}.` });
  }
  if (saison === 2 && estLoi(t, 'fumoir')) auto.push({ type: 'fumoir', texte: texte(t, 'Par la loi, on fume la viande pour {hiver}.') });
  if (saison === 3 && estLoi(t, 'veillees')) auto.push({ type: 'veillees', texte: 'Par la loi, on veille et l’on raconte.' });
  return auto;
}

function questionDeSaison(monde, t, saison) {
  if (saison === 0 && !estLoi(t, 'fete')) {
    const cout = Math.round(t.population * 0.3);
    return t.vivres >= Math.max(cout, t.population * 0.25) ? questionFete(monde, t, cout) : null;
  }
  if (saison === 1 && !estLoi(t, 'eclaireurs')) {
    const cible = directionInconnue(monde, t);
    return cible ? questionEclaireurs(monde, t, cible) : null;
  }
  if (saison === 2 && !estLoi(t, 'fumoir')) return questionFumoir(monde, t);
  if (saison === 3 && !estLoi(t, 'veillees')) return questionVeillees(monde, t);
  return null;
}

/** Au début de chaque saison : effets durables, question du conseil, rites imposés par les lois. */
export function preparerCulture(monde, saison) {
  for (const t of monde.tribus) {
    t.saison = null;
    if (t.disparue) { t.question = null; t.auto = []; continue; }
    calculerMods(monde, t);
    const { question, auto } = choisirQuestion(monde, t, saison);
    t.question = question;
    t.auto = auto;
  }
}

// ── Avant la saison : les réponses du conseil ─────────────────────────────
/**
 * Ce que la réponse change pour la saison (sans rien modifier) : utile aux prévisions de l'interface.
 * Renvoie { effort, consommation, gate, cout } ; `k` est l'indice de la réponse (null : pas de question).
 */
export function effetsReponse(t, k = t.question?.conseil, rites = null) {
  const e = { effort: 1, consommation: 1, gate: 1, cout: 0 };
  const faire = (type, a) => {
    if (type === 'rationner') e.consommation = 0.75;
    else if (type === 'fete') e.cout += a.cout ?? 0;
    else if (type === 'eclaireurs') e.effort *= 0.93;
    else if (type === 'fumoir') { e.gate *= 0.35; e.effort *= 0.95; }
    else if (type === 'veillees') e.effort *= 0.97;
    else if (type === 'pierres') e.effort *= 0.94;
    else if (type === 'clan') e.cout += a.cout ?? 0;
    else if (type === 'totem') e.cout -= a.gain ?? 0;
  };
  for (const a of t.auto ?? []) faire(a.type, a);
  const q = t.question;
  if (q && TYPES_RELATIONS.has(q.type)) effetsRelations(q, k, e);
  else if (q) {
    const oui = k === 0;
    if (q.type === 'totem') { if (k === 1) faire('totem', q); } else if (oui) faire(q.type, q);
  }
  if (rites?.type === 'fete') e.cout += rites.cout;
  if (rites?.type === 'fumoir') e.gate *= FUMOIR_BANDES[rites.n];
  return e;
}

/** Applique les réponses (id de tribu → indice de réponse) et les rites des lois, juste avant la saison. */
export function avantSaison(monde, saison, reponses = {}, ordres = {}) {
  const tour = monde.survie.tour;
  const neuf = nouvellesRegles(monde);
  for (const t of monde.tribus) {
    if (t.disparue) continue;
    const q = t.question;
    let k = q ? reponses[t.id] ?? q.conseil : null;
    if (q && !(k >= 0 && k < q.reponses.length)) k = q.conseil;
    // Les bandes parties à un rite (celles de l'ordre, ou celles que les anciens y envoient).
    const o = ordres[t.id] ?? t.prevu?.conseil;
    const rites = neuf ? ritesDe(monde, t, o?.bandes, o?.destination ?? caseCamp(monde, t), saison) : null;
    const e = effetsReponse(t, k, rites);
    const sa = {
      effort: e.effort, consommation: e.consommation, gate: e.gate,
      gestes: new Set(), refus: [], moral: [], evenements: [], question: q, reponse: k, auto: t.auto,
    };
    t.saison = sa;
    if (q) t.memoire.questions[q.type] = tour;
    for (const a of t.auto) appliquer(monde, t, a.type, a, true, sa);
    if (q) appliquer(monde, t, q.type, q, k === 0, sa, k);
    if (neuf) {
      celebrer(monde, t, rites, saison, sa, ordres[t.id]?.actions);
      // Les clans qui penchaient pour une autre réponse s'en souviendront.
      const avis = q?.discrete ? [] : avisClans(t, q);
      for (const { clan, k: voix } of avis) {
        clan.humeur = borne(clan.humeur + (voix === k ? VOIX_POUR : VOIX_CONTRE), 0, 100);
        if (voix !== k) clan.rancune = { titre: q.titre, tour };
      }
    }
  }
}

/** Les rites de la saison, faits par des bandes qui ne récoltent pas. */
function celebrer(monde, t, rites, saison, sa, actions = []) {
  const { type, n, cibles } = rites;
  if (type === 'fete') {
    const cout = Math.min(t.vivres, rites.cout);
    t.vivres -= cout;
    sa.gestes.add('fete');
    sa.moral.push({ texte: t.tropical ? 'La fête des pluies' : 'La fête du printemps', valeur: 3 + FETE[niveau(t, 'fete')] + FETE_BANDES[n] });
    sa.evenements.push({ genre: 'rite', texte: `La tribu a fait ${n > 1 ? 'une grande fête' : 'la fête'} (−${Math.round(cout)} rations).` });
  } else if (type === 'fumoir') {
    sa.gestes.add('fumoir');
    sa.evenements.push({ genre: 'rite', texte: texte(t, 'La viande a été fumée et séchée pour {hiver}.') });
  } else if (type === 'veillees') {
    sa.gestes.add('veillees');
    sa.moral.push({ texte: 'Les veillées', valeur: 2 + VEILLEE[niveau(t, 'veillees')] + VEILLEE_BANDES[n] });
    sa.evenements.push({ genre: 'rite', texte: 'On a veillé et raconté autour du feu.' });
  }
  for (const { c, km } of cibles) explorer(monde, t, c, km, sa);
  // Un éclaireur envoyé sur la carte compte comme une bande partie explorer.
  const envoye = (actions ?? []).some((a) => a.k === 'm' && (t.village?.batiments[a.i]?.type ?? 'eclaireur') === 'eclaireur');
  const an = Math.floor(monde.survie.tour / 4);
  if (envoye && t.memoire.anEclaireurs !== an) { sa.gestes.add('eclaireurs'); t.memoire.anEclaireurs = an; }
  // Une tradition attendue que l'on néglige fâche la tribu.
  const attendu = t.riteSaison;
  const fait = attendu?.type === 'eclaireurs' ? cibles.length > 0 || envoye : attendu?.type === type;
  if (attendu && !fait) sa.refus.push(attendu.type);
}

/** Une bande d'éclaireurs va jusqu'à la case `c` (45 km au plus) et rapporte la carte du chemin. */
function explorer(monde, t, c, km, sa) {
  const { N } = monde;
  const f = Math.min(1, PORTEE_ECLAIREURS / km);
  const tx = t.position.x + ((c % N) - t.position.x) * f;
  const ty = t.position.y + (((c / N) | 0) - t.position.y) * f;
  const dir = direction8(tx - t.position.x, ty - t.position.y);
  const avant = new Set(monde.lieux.filter((l) => t.connu[l.c]).map((l) => l.c));
  const pas = Math.max(4, Math.ceil(Math.min(km, PORTEE_ECLAIREURS) / 4));
  for (let s = 1; s <= pas; s++) {
    reveler(monde, t, Math.round(t.position.x + ((tx - t.position.x) * s) / pas), Math.round(t.position.y + ((ty - t.position.y) * s) / pas), 3);
  }
  reveler(monde, t, Math.round(tx), Math.round(ty), 9 + VISION_PLUS[niveau(t, 'eclaireurs')]);
  const vus = monde.lieux.filter((l) => t.connu[l.c] && !avant.has(l.c));
  // La coutume se nourrit d'un départ par an, pas de chaque départ.
  const an = Math.floor(monde.survie.tour / 4);
  if (t.memoire.anEclaireurs !== an) { sa.gestes.add('eclaireurs'); t.memoire.anEclaireurs = an; }
  sa.decouverte = { dir, lieux: [...(sa.decouverte?.lieux ?? []), ...vus.map((l) => l.type)] };
  const liste = vus.length ? ` : ils ont vu ${vus.map((l) => NOMS_LIEUX[l.type] ?? l.type).join(', ')}` : '';
  sa.evenements.push({ genre: 'decouverte', texte: `Les éclaireurs sont revenus ${depuisLa(dir)}${liste}.` });
  if (monde.culture.rng() < risqueEclaireurs(km) && t.population > 8) {
    t.population -= 1;
    sa.moral.push({ texte: 'Un éclaireur perdu', valeur: -3 });
    sa.evenements.push({ genre: 'rompue', texte: 'L’un des éclaireurs n’est jamais revenu.' });
  }
}

function appliquer(monde, t, type, q, oui, sa, k = 0) {
  const n = (id) => niveau(t, id);
  switch (type) {
    case 'rationner':
      if (oui) {
        sa.gestes.add('jeune');
        if (JEUNE_MORAL[n('jeune')]) sa.moral.push({ texte: 'Le rationnement', valeur: -JEUNE_MORAL[n('jeune')] });
      }
      break;
    case 'loi': {
      if (!oui) break;
      const id = q.coutume;
      t.memoire.questions.loi = monde.survie.tour;
      if (q.soutien >= 0.5) adopterLoi(monde, t, id, sa);
      else {
        sa.moral.push({ texte: 'Le vote perdu au conseil', valeur: -2 });
        sa.evenements.push({ genre: 'refus', texte: `Le conseil a rejeté la loi « ${nomCoutume(t, id)} ».` });
      }
      break;
    }
    case 'contestation': {
      const clan = t.clans[q.clan];
      const loi = t.lois.find((l) => l.id === q.coutume);
      if (!clan || !loi) break;
      if (oui) {
        clan.humeur = borne(clan.humeur - 10, 0, 100);
        clan.rancune = { titre: q.titre, tour: monde.survie.tour };
        sa.moral.push({ texte: 'Une loi maintenue contre un clan', valeur: -2 });
        sa.evenements.push({ genre: 'refus', texte: `La loi « ${nomCoutume(t, loi.id)} » tient bon, malgré le clan ${clan.nom}.` });
      } else {
        t.lois = t.lois.filter((l) => l !== loi);
        t.niveaux[loi.id] = 2;
        t.coutumes[loi.id] = 70;
        t.memoire.traditions[loi.id] = monde.survie.tour;
        clan.humeur = borne(clan.humeur + 22, 0, 100);
        for (const autre of t.clans) if (autre !== clan && autre.penchant === 'tradition') autre.humeur = borne(autre.humeur - 10, 0, 100);
        sa.evenements.push({ genre: 'rompue', grande: true, texte: `La loi « ${nomCoutume(t, loi.id)} » est abolie. Sa pierre reste debout, mais elle n’oblige plus personne.` });
      }
      break;
    }
    case 'tombes':
      if (oui) {
        const c = poserMonument(monde, t, 'tombe', caseCamp(monde, t), 3);
        sa.gestes.add('tombes');
        sa.evenements.push({ genre: 'lieu', texte: 'Les morts reposent maintenant sous des tertres, près du camp.', c });
      } else sa.moral.push({ texte: 'Les morts laissés sans tombe', valeur: -3 });
      break;
    case 'clan': {
      const clan = t.clans[q.clan];
      if (!clan) break;
      if (oui) {
        const cout = Math.min(t.vivres, q.cout);
        t.vivres -= cout;
        clan.humeur = borne(clan.humeur + 25, 0, 100);
        sa.evenements.push({ genre: 'clan', texte: `Le clan ${clan.nom} a reçu la première part (−${Math.round(cout)} rations). Il s’apaise.` });
      } else {
        clan.humeur = borne(clan.humeur - 6, 0, 100);
        for (const autre of t.clans) if (autre !== clan) autre.humeur = borne(autre.humeur + 2, 0, 100);
      }
      break;
    }
    case 'pierres':
      t.memoire.lieuxProposes.push(q.lieu.c);
      if (oui) {
        const c = poserMonument(monde, t, 'pierres', q.lieu.c, 1);
        sa.gestes.add('pierres');
        sa.evenements.push({ genre: 'lieu', texte: `Des pierres sont levées près ${PRES_DE[q.lieu.type] ?? 'du lieu'} : il est sacré pour la tribu.`, c });
      }
      break;
    case 'totem':
      if (k === 0) {
        sa.gestes.add('totem');
        sa.moral.push({ texte: texte(t, 'L’animal de la tribu épargné'), valeur: 3 });
      } else {
        const gain = q.gain ?? 0;
        t.vivres += gain;
        const avant = niveau(t, 'totem');
        t.coutumes.totem = Math.max(0, (t.coutumes.totem ?? 0) - 40);
        sa.moral.push({ texte: avant ? 'Un interdit brisé' : 'L’animal de la tribu chassé', valeur: avant ? -8 : -4 });
        sa.evenements.push({ genre: 'rompue', texte: texte(t, `Les chasseurs ont tué {le} (+${gain} rations).`) });
      }
      break;
    case 'fete':
      if (oui) {
        const cout = Math.min(t.vivres, q.cout ?? 0);
        t.vivres -= cout;
        sa.gestes.add('fete');
        sa.moral.push({ texte: t.tropical ? 'La fête des pluies' : 'La fête du printemps', valeur: 3 + FETE[n('fete')] });
        sa.evenements.push({ genre: 'rite', texte: `La tribu a fait la fête (−${Math.round(cout)} rations).` });
      } else sa.refus.push('fete');
      break;
    case 'eclaireurs':
      if (oui) {
        const cible = q.cible;
        const avant = new Set(monde.lieux.filter((l) => t.connu[l.c]).map((l) => l.c));
        // Un couloir jusqu'à la région explorée, pour pouvoir y mener le camp ensuite.
        const pas = 6;
        for (let s = 1; s <= pas; s++) {
          const px = Math.round(t.position.x + ((cible.cx - t.position.x) * s) / pas);
          const py = Math.round(t.position.y + ((cible.cy - t.position.y) * s) / pas);
          reveler(monde, t, px, py, 3);
        }
        reveler(monde, t, cible.cx, cible.cy, 10 + VISION_PLUS[n('eclaireurs')]);
        const vus = monde.lieux.filter((l) => t.connu[l.c] && !avant.has(l.c));
        sa.gestes.add('eclaireurs');
        sa.decouverte = { dir: cible.dir, lieux: vus.map((l) => l.type) };
        const liste = vus.length ? ` : ils ont vu ${vus.map((l) => NOMS_LIEUX[l.type] ?? l.type).join(', ')}` : '';
        sa.evenements.push({ genre: 'decouverte', texte: `Les éclaireurs sont revenus ${depuisLa(cible.dir)}${liste}.` });
      } else sa.refus.push('eclaireurs');
      break;
    case 'fumoir':
      if (oui) {
        sa.gestes.add('fumoir');
        sa.evenements.push({ genre: 'rite', texte: texte(t, 'La viande a été fumée et séchée pour {hiver}.') });
      } else sa.refus.push('fumoir');
      break;
    case 'veillees':
      if (oui) {
        sa.gestes.add('veillees');
        sa.moral.push({ texte: 'Les veillées', valeur: 2 + VEILLEE[n('veillees')] });
      } else sa.refus.push('veillees');
      break;
    default:
      break;
  }
}

/** Le conseil a voté : la coutume devient loi, et une pierre est levée près du camp. */
function adopterLoi(monde, t, id, sa) {
  const c = poserMonument(monde, t, 'loi', caseCamp(monde, t), 3, id);
  t.lois.push({ id, tour: monde.survie.tour, c });
  t.niveaux[id] = 3;
  t.coutumes[id] = 100;
  for (const k of t.clans) {
    const a = ALIGNEMENT[id]?.[k.penchant] ?? 0;
    k.humeur = borne(k.humeur + (a > 0 || k.penchant === 'tradition' ? 8 : a < 0 ? -8 : 0), 0, 100);
  }
  sa.evenements.push({
    genre: 'loi', id, ceremonie: true, grande: true, c,
    texte: `Le conseil a voté : « ${nomCoutume(t, id)} » devient une loi.`,
    histoire: `Les clans se sont réunis autour du feu et ont levé la main. Une pierre peinte à l’ocre est dressée près du camp, pour que nul n’oublie. ${CULTURE[id].loi ? `${texte(t, CULTURE[id].loi)}.` : ''}`,
    effet: effetCoutume(t, id, 3),
  });
}

// ── Monuments : les traces bâties restent sur la carte ────────────────────
const ANNEAUX = (() => {
  const r = [];
  for (let d = 1; d <= 4; d++) {
    const anneau = [];
    for (let dy = -d; dy <= d; dy++) for (let dx = -d; dx <= d; dx++) if (Math.max(Math.abs(dx), Math.abs(dy)) === d) anneau.push([dx, dy]);
    // Toujours le même ordre : d'abord le sud-est, puis en tournant.
    anneau.sort((a, b) => Math.atan2(a[1] - 0.3, a[0] - 0.2) - Math.atan2(b[1] - 0.3, b[0] - 0.2));
    r.push(anneau);
  }
  return r;
})();

/**
 * Une case de terre ferme près de `c`, à la distance voulue si possible, loin des autres monuments.
 * Un monument déborde sur les cases voisines (cercle de pierres, tertres) : on cherche d'abord
 * une case dont tout le voisinage est sec, puis, à défaut, une case sèche.
 */
function placePres(monde, c, prefere) {
  const { N } = monde;
  const x0 = c % N;
  const y0 = (c / N) | 0;
  const pris = monde.culture.monuments;
  const sec = (v) => !monde.ocean[v] && monde.lacId[v] < 0 && !monde.riviere[v];
  const libre = (x, y, large) => {
    if (x < 2 || y < 2 || x >= N - 2 || y >= N - 2) return false;
    const v = y * N + x;
    if (!sec(v) || monde.pente[v] > 0.35) return false;
    if (large && !ANNEAUX[0].every(([dx, dy]) => sec(v + dy * N + dx))) return false;
    return pris.every((m) => (m.x - x) ** 2 + (m.y - y) ** 2 > 4);
  };
  const ordre = [prefere, ...[1, 2, 3, 4].filter((d) => d !== prefere)];
  for (const large of [true, false]) {
    for (const d of ordre) {
      for (const [dx, dy] of ANNEAUX[d - 1]) if (libre(x0 + dx, y0 + dy, large)) return (y0 + dy) * N + x0 + dx;
    }
  }
  return c;
}

export function poserMonument(monde, t, type, pres, distance, coutume = null) {
  const c = placePres(monde, pres, distance);
  const { N } = monde;
  const m = { c, x: c % N, y: (c / N) | 0, type, tribu: t.id, nomTribu: t.nom, tour: monde.survie.tour, coutume };
  monde.culture.monuments.push(m);
  t.lieux.push({ c, x: m.x, y: m.y, type, tour: m.tour });
  return c;
}

// ── Après la saison : gestes, coutumes, clans, moral ──────────────────────
/** Fait vivre la culture après la résolution de la saison. Ajoute `bilan.culture` à chaque bilan. */
export function apresSaison(monde, saison, bilans) {
  const { N } = monde;
  const survie = monde.survie;
  for (const b of bilans) {
    const t = b.tribu;
    const sa = t.saison ?? { gestes: new Set(), refus: [], moral: [], evenements: [] };
    const culture = { evenements: [...sa.evenements], moral: [], question: sa.question, reponse: sa.reponse, auto: sa.auto ?? [], decouverte: sa.decouverte ?? null };
    b.culture = culture;
    t.saison = null;
    if (b.disparue) continue;
    const c = caseCamp(monde, t);
    const x = c % N;
    const y = (c / N) | 0;
    const parti = b.chemin.length > 1;
    const rep = b.repartition;
    const n0 = (id) => niveau(t, id); // niveaux du début de saison

    // 1. Les gestes de la saison.
    const gestes = sa.gestes;
    const dominante = SAVOIRS.map((id) => CULTURE[id].activite).reduce((m, a) => (rep[a] > rep[m] ? a : m), 'chasse');
    for (const id of SAVOIRS) {
      const a = CULTURE[id].activite;
      if (a === dominante && rep[a] >= 0.4) gestes.add(id);
    }
    if (parti && b.effort >= 20) gestes.add('marcheurs');
    if (!parti && (survie.campements.get(c) ?? 0) >= 4) gestes.add('foyer');
    if (parti) {
      let surPiste = 0;
      for (let k = 1; k < b.chemin.length; k++) {
        const a = b.chemin[k - 1];
        const z = b.chemin[k];
        if ((survie.usure.get(a < z ? a * 65536 + z : z * 65536 + a) ?? 0) >= SEUIL_PISTE) surPiste++;
      }
      if (surPiste >= 3) gestes.add('chemins');
    }
    const visites = new Set();
    if (lieuxProches(t, 'pierres', x, y, 4).length) visites.add('pierres');
    if (lieuxProches(t, 'tombe', x, y, 3).length) visites.add('tombes');

    // 2. Les traditions négligées fâchent la tribu.
    const rompues = [];
    for (const id of SAVOIRS) if (n0(id) === 2 && rep[CULTURE[id].activite] < 0.3) rompues.push(id);
    for (const id of sa.refus) if (n0(id) >= 2) rompues.push(id);
    for (const id of rompues) {
      culture.moral.push({ texte: `« ${nomCoutume(t, id)} » négligée`, valeur: -ROMPRE[n0(id)] });
      culture.evenements.push({ genre: 'rompue', id, texte: texte(t, CULTURE[id].rompu ?? `La tradition « ${nomCoutume(t, id)} » a été négligée.`) });
    }

    // 3. Le moral que donne la culture, selon le lieu du camp.
    culture.moral.push(...sa.moral);
    if (n0('foyer') && (survie.campements.get(c) ?? 0) >= 3) culture.moral.push({ texte: 'Le foyer retrouvé', valeur: FOYER[n0('foyer')] });
    if (visites.has('pierres')) culture.moral.push({ texte: 'Les pierres levées tout près', valeur: LIEU[n0('pierres')] });
    if (visites.has('tombes')) culture.moral.push({ texte: 'Les tombes des ancêtres tout près', valeur: LIEU[n0('tombes')] });
    if (lieuxProches(t, 'nefaste', x, y, 2).length) culture.moral.push({ texte: 'Un lieu qui porte malheur', valeur: -3 });
    if (n0('totem')) culture.moral.push({ texte: texte(t, 'L’esprit {du}'), valeur: TOTEM[n0('totem')] });

    // 4. La famine marque les lieux.
    if (b.manque >= 0.25 && !lieuxProches(t, 'nefaste', x, y, 3).length) {
      const m = poserMonument(monde, t, 'nefaste', c, 2);
      culture.evenements.push({ genre: 'rompue', texte: 'Ce lieu de famine porte malheur : la tribu n’y reviendra pas de bon cœur.', c: m });
    }

    // 5. Les coutumes se renforcent quand on les pratique, et s'effacent quand on les oublie.
    const memoire = MEMOIRE[n0('veillees')];
    for (const id of IDS) {
      if (estLoi(t, id)) { t.coutumes[id] = 100; continue; }
      const def = CULTURE[id];
      let s = t.coutumes[id] ?? 0;
      if (gestes.has(id)) s = Math.min(100, s + def.gain);
      else if (visites.has(id)) s = Math.min(100, s + 6);
      else if (def.saison == null || def.saison === saison) s *= 1 - def.oubli * memoire;
      if (s < 0.5) delete t.coutumes[id]; else t.coutumes[id] = s;
    }
    let ceremonie = false;
    for (const id of IDS) {
      const avant = n0(id);
      const apres = nouveauNiveau(t, id, b.tour);
      if (apres === avant) continue;
      t.niveaux[id] = apres;
      if (!apres) delete t.niveaux[id];
      const nom = nomCoutume(t, id);
      if (apres === 1 && avant === 0) {
        // La toute première coutume de la tribu a droit à la grande cérémonie au camp.
        const premiere = !Object.keys(t.memoire.nes).length;
        t.memoire.nes[id] = b.tour;
        ceremonie = true;
        culture.evenements.push({ genre: 'naissance', id, ceremonie: true, grande: premiere, texte: `Une coutume est née : « ${nom} ».`, histoire: texte(t, CULTURE[id].naissance), effet: effetCoutume(t, id, 1) });
      } else if (apres === 2 && avant === 1) {
        t.memoire.traditions[id] = b.tour;
        ceremonie = true;
        culture.evenements.push({ genre: 'tradition', id, ceremonie: true, grande: true, texte: `« ${nom} » est devenue une tradition.`, histoire: 'Les enfants l’ont toujours connue : on ne s’en passerait plus. La négliger fâcherait la tribu.', effet: effetCoutume(t, id, 2) });
      } else if (apres === 1 && avant === 2) {
        culture.evenements.push({ genre: 'perte', id, texte: `« ${nom} » n’est plus qu’une coutume : on la pratique moins.` });
      } else if (apres === 0) {
        culture.evenements.push({ genre: 'perte', id, texte: `La coutume « ${nom} » s’est perdue.` });
      }
    }
    if (culture.evenements.some((e) => e.genre === 'loi')) ceremonie = true;

    // 6. Les clans.
    if (nouvellesRegles(monde)) {
      // Depuis combien de saisons vit-on au même endroit (à 7 km près) ?
      const s = t.sejour;
      t.sejour = s && Math.hypot((s.c % N) - x, ((s.c / N) | 0) - y) <= RAYON_ZONE ? { c: s.c, n: s.n + 1 } : { c, n: 1 };
    }
    t.immobile = parti ? 0 : t.immobile + 1;
    const ritePratique = RITE_DE_SAISON.some((id) => gestes.has(id));
    for (const k of t.clans) {
      let s = 0;
      switch (k.penchant) {
        case 'chasse': case 'cueillette': case 'peche': s = rep[k.penchant] >= 0.4 ? 1 : rep[k.penchant] < 0.15 ? -1 : 0; break;
        case 'voyage': s = parti ? 1 : t.immobile >= 3 ? -1 : 0; break;
        case 'foyer': s = parti ? -1 : t.immobile >= 2 ? 1 : 0; break;
        case 'tradition': s = rompues.length ? -1 : ceremonie || ritePratique ? 1 : 0; break;
        default: break;
      }
      const avant = k.humeur;
      k.humeur = borne(k.humeur + (s > 0 ? 6 : s < 0 ? -5 : 0) + (b.moral - 60) / 12 - (b.manque > 0.05 ? 5 : 0) - (k.humeur - 55) * 0.1, 0, 100);
      if (avant >= 25 && k.humeur < 25) culture.evenements.push({ genre: 'clan', texte: `Le clan ${k.nom} boude : ses bras travaillent moins.` });
      else if (avant < 25 && k.humeur >= 25) culture.evenements.push({ genre: 'clan', texte: `Le clan ${k.nom} a retrouvé le sourire.` });
    }

    // 7. Le moral, et la mémoire de la saison.
    const dCulture = Math.round(culture.moral.reduce((s, m) => s + m.valeur, 0));
    if (dCulture) {
      t.moral = borne(t.moral + dCulture, 0, 100);
      b.dMoral += dCulture;
      b.moral = t.moral;
      const dernier = t.bilans[t.bilans.length - 1];
      if (dernier && dernier.tour === b.tour) dernier.moral = t.moral;
    }
    t.memoire.morts = b.morts;
    journaliser(t, b, culture);
    calculerMods(monde, t);
  }
}

function nouveauNiveau(t, id, tour) {
  if (estLoi(t, id)) return 3;
  const s = t.coutumes[id] ?? 0;
  const avant = niveau(t, id);
  const age = avant >= 1 ? tour - (t.memoire.nes[id] ?? tour) : 0;
  if ((s >= SEUIL_TRADITION && age >= AGE_TRADITION) || (avant >= 2 && s >= PERTE_TRADITION)) return 2;
  if (s >= SEUIL_COUTUME || (avant >= 1 && s >= PERTE_COUTUME)) return 1;
  return 0;
}

function journaliser(t, b, culture) {
  const quand = `${SAISONS[b.saison]}, an ${Math.floor(b.tour / 4) + 1}`;
  const noter = (texteJournal, type) => t.journal.push({ tour: b.tour, quand, texte: texteJournal, type });
  for (const a of culture.auto) if (a.type === 'rationner') noter('La tribu a rationné, comme le veut la loi.', 'culture');
  if (culture.question?.type === 'rationner' && culture.reponse === 0) noter('La tribu a rationné ses vivres.', 'culture');
  for (const e of culture.evenements) {
    const type = e.genre === 'rompue' || e.genre === 'perte' || e.genre === 'refus' ? 'danger'
      : e.genre === 'decouverte' ? 'decouverte' : e.genre === 'lieu' ? 'trace' : 'culture';
    noter(e.texte, type);
  }
}
