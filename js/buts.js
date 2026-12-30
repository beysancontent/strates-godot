// buts.js — Les grands buts : ce que la tribu veut devenir. Aucun affichage : simulable seul.
//
// Dès le hameau, six lieux autour du camp portent chacun un grand but. Le dirigeant en choisit un, ou aucun, et change d'avis
// quand il veut : rien n'est imposé, rien n'est perdu (une étape faite le reste). Chaque but a trois étapes, puis son monument,
// que personne d'autre ne sait bâtir : on le pose où l'on veut, et il monte comme les grands chantiers (chantiers.js).
// Le monument achevé, le but est atteint : la tribu garde son bienfait pour toujours, et peut en choisir un autre.
//
// Action (dans village.js) : { k: 'bu', n } : prendre le but n° n de la liste, ou y renoncer (n = -1).
// État du village : `but` { n, c (son lieu), tour } ; `butEtapes` { id: [saison où chaque étape fut faite, ou 0] } ;
//   `butsFaits` [{ n, tour, depuis, c }] ; `tenus` : combien de dangers on a repoussés.
// Ces règles valent à partir de la saison `monde.buts`.
import { corpsDe } from './guerriers.js';
import { noterFait } from './histoire.js';
import { avecVillage, casesPossibles, distance, raisonLieu, unAge } from './village.js';

export const avecButs = (monde) => avecVillage(monde) && monde.buts != null && monde.survie.tour >= monde.buts;
export const AGE_BUT = 1;
export const CONFIANCE_PAIX = 40;
/** Ce que donne une étape, puis le but entier. */
export const GAIN_ETAPE = { renom: 5, moral: 3 };
export const GAIN_BUT = { renom: 15, moral: 15 };
/** Les bienfaits des monuments. */
export const COLOSSE = 1.2;                  // la pêche des bateaux
export const ARBRE = { confiance: 2, moral: 2 };
export const GEANT = { moral: 4, renom: 3 };
export const CAIRN = 12;                     // km de plus par saison, à pied et sur l'eau
export const PORTE = 8;                      // défense, partout
export const MAT = 1.25;                     // les gens de nos bandes, chez les autres

const rencontree = (t, o) => t.contacts?.[o.id]?.rencontree != null;
const vivantes = (monde, t) => monde.tribus.filter((o) => o !== t && !o.disparue);
const compte = (t, type, bon = () => true) => t.village.batiments.filter((b) => b.type === type && b.reste === 0 && bon(b)).length;
const caseCamp = (monde, t) => t.position.y * monde.N + t.position.x;
/** La dernière saison où l'on s'est battu entre tribus, nous ou chez nous (−1 : jamais). */
export const derniereGuerre = (monde, t) => (monde.histoire?.faits ?? []).reduce((n, f) => (f.genre === 'raid' && (f.a === t.id || f.b === t.id) ? Math.max(n, f.tour) : n), -1);
/** Combien de fois nos bandes sont rentrées victorieuses. */
export const victoires = (monde, t) => (monde.histoire?.faits ?? []).filter((f) => f.genre === 'raid' && f.a === t.id && f.pris).length;
export const lieuxVus = (monde, t) => monde.lieux.reduce((n, l) => n + (t.connu[l.c] ? 1 : 0), 0);

// Chaque étape : ce qu'il faut (`sur`), où l'on en est (`v`), et comment faire (`aide`). `geste` : ce que l'interface sait lancer.
export const BUTS = [
  {
    id: 'port', nom: 'Devenir un grand port', court: 'Un grand port', monument: 'colosse',
    dit: 'Des voiles à perte de vue, et des marchands de partout.',
    etapes: [
      { texte: 'Bateaux à l’eau', sur: 4, v: (m, t) => compte(t, 'bateau'), aide: 'Pose des bateaux sur la mer, un lac ou une rivière.', geste: 'bateau' },
      { texte: 'Échanges avec les voisines', sur: 10, v: (m, t) => t.village.commerce ?? 0, aide: 'Touche le camp d’une tribu connue pour échanger.', geste: 'echange' },
      { texte: 'Un quartier du port', sur: 1, v: (m, t) => (t.village.quartiers ?? []).filter((q) => q.type === 'port').length, aide: 'Un ponton, deux huttes et une réserve, tout près les uns des autres.', geste: 'ponton' },
    ],
    fin: 'Les barques viennent de tous les rivages. On ne dit plus « là-bas » : on dit « au port ».',
  },
  {
    id: 'paix', nom: 'Vivre en paix avec tous', court: 'La paix avec tous', monument: 'arbre',
    dit: 'Des voisines qui viennent sans armes, et des feux que l’on partage.',
    etapes: [
      { texte: 'Tribus rencontrées', sur: 3, v: (m, t) => vivantes(m, t).filter((o) => rencontree(t, o)).length, aide: 'Un éclaireur ou un bateau près de leur camp, et l’on se parle.', geste: 'eclaireur' },
      { texte: `Tribus qui ont confiance (${CONFIANCE_PAIX})`, sur: 3, v: (m, t) => vivantes(m, t).filter((o) => rencontree(t, o) && (o.relations[t.id] ?? 0) >= CONFIANCE_PAIX).length, aide: 'Des présents, des échanges, un lieu que l’on cède.', geste: 'echange' },
      { texte: 'Saisons sans guerre', sur: 8, v: (m, t, tour) => Math.max(0, tour - Math.max(derniereGuerre(m, t), (butDe(t)?.tour ?? tour) - 1)), aide: 'Aucune bande contre nous, ni de nous contre elles.' },
    ],
    fin: 'Les enfants des autres tribus jouent sous ses branches. Personne ne se souvient de la dernière bande en marche.',
  },
  {
    id: 'cercle', nom: 'Élever le plus grand cercle de pierres', court: 'Le plus grand cercle', monument: 'geant',
    dit: 'Des pierres si hautes que l’on se demandera qui les a levées.',
    etapes: [
      { texte: 'Un cercle de pierres', sur: 1, v: (m, t) => compte(t, 'cercle'), aide: 'Il se pose dès le hameau, avec 12 de pierre.', geste: 'cercle' },
      { texte: 'L’agrandir deux fois', sur: 2, v: (m, t) => t.village.batiments.reduce((n, b) => (b.type === 'cercle' && b.reste === 0 ? Math.max(n, b.niveau ?? 0) : n), 0), aide: 'Touche le cercle achevé, puis agrandis-le.', geste: 'grandcercle' },
      { texte: 'Une grande fête au cercle', sur: 1, v: (m, t) => (compte(t, 'cercle') && t.village.fete && t.village.fete.tour >= (butDe(t)?.tour ?? Infinity) ? 1 : 0), aide: 'La carte « Grande fête », en bas de l’écran.', geste: 'fete' },
    ],
    fin: 'Au matin le plus long, le soleil passe entre les deux plus hautes pierres. On vient le voir de très loin.',
  },
  {
    id: 'horizon', nom: 'Aller au bout du pays', court: 'Le bout du pays', monument: 'cairn',
    dit: 'Des sommets, des sources et des rivages que personne n’a vus.',
    etapes: [
      { texte: 'Lieux remarquables découverts', sur: 10, v: (m, t) => lieuxVus(m, t), aide: 'Sommets, grottes, sources, gués : envoie des éclaireurs.', geste: 'eclaireur' },
      { texte: 'Kilomètres sur l’eau', sur: 400, v: (m, t) => Math.round(t.village.milles ?? 0), aide: 'Fais glisser tes bateaux, ou laisse-les explorer.', geste: 'bateau' },
      { texte: 'Tribus rencontrées', sur: 3, v: (m, t) => vivantes(m, t).filter((o) => rencontree(t, o)).length, aide: 'Un éclaireur ou un bateau près de leur camp, et l’on se parle.', geste: 'eclaireur' },
    ],
    fin: 'Chaque voyageur y pose une pierre avant de partir, et une autre en rentrant.',
  },
  {
    id: 'garde', nom: 'Être les gardiens du pays', court: 'Les gardiens du pays', monument: 'porte',
    dit: 'Des guerriers que l’on respecte, et des nuits tranquilles.',
    etapes: [
      { texte: 'Force des guerriers', sur: 4, v: (m, t) => (corpsDe(t, 1)?.n ? corpsDe(t, 1).pts : 0), aide: 'Touche le camp : forme des guerriers, puis fais-les s’exercer.', geste: 'guerriers' },
      { texte: 'Dangers repoussés', sur: 6, v: (m, t) => t.village.tenus ?? 0, aide: 'Bêtes, pillards, brigands, eau ou feu : des gardes au bon endroit.' },
      { texte: 'Une palissade et une tour de guet', sur: 2, v: (m, t) => Math.min(1, compte(t, 'palissade')) + Math.min(1, compte(t, 'tour')), aide: 'Toutes deux se posent dès le hameau.', geste: 'palissade' },
    ],
    fin: 'Les voyageurs dorment sans feu de garde, ici. Il leur suffit d’avoir vu la porte.',
  },
  {
    id: 'guerre', nom: 'Devenir un peuple redouté', court: 'Un peuple redouté', monument: 'mat',
    dit: 'Des bandes qui rentrent en chantant, et un nom que l’on dit tout bas.',
    etapes: [
      { texte: 'Force des guerriers', sur: 5, v: (m, t) => (corpsDe(t, 1)?.n ? corpsDe(t, 1).pts : 0), aide: 'Touche le camp : forme des guerriers, puis fais-les s’exercer.', geste: 'guerriers' },
      { texte: 'De bonnes lances', sur: 1, v: (m, t) => (corpsDe(t, 1)?.n ? Math.min(1, corpsDe(t, 1).arme) : 0), aide: 'Touche le camp : « Armer » les guerriers.', geste: 'guerriers' },
      { texte: 'Victoires chez les autres', sur: 3, v: (m, t) => victoires(m, t), aide: 'Touche le camp d’une tribu qui n’est pas notre alliée. La confiance en souffrira.', geste: 'raid' },
    ],
    fin: 'On évite nos sentiers, on parle bas à nos feux. Les mères des autres tribus disent notre nom pour faire rentrer les enfants.',
  },
];
export const MONUMENTS = BUTS.map((b) => b.monument);

/** Le but que l'on poursuit : { n, c, tour }, ou null. */
export const butDe = (t) => (t?.village?.but && t.village.but.n >= 0 ? t.village.but : null);
export const butAtteint = (t, id) => Boolean(t?.village?.butsFaits?.some((f) => BUTS[f.n].id === id));
/** Le monument de ce type est debout et en bon état. */
export const debout = (t, type) => Boolean(t?.village?.batiments.some((b) => b.type === type && b.reste === 0 && b.abime == null));
export const chantierDuBut = (t, n = butDe(t)?.n) => (n == null || n < 0 ? null : t.village.batiments.find((b) => b.type === BUTS[n].monument && b.reste > 0) ?? null);

/** Où l'on en est : [{ texte, aide, geste, v, sur, fait, quand }]. Une étape faite le reste, même si l'on perd ensuite ce qu'elle demandait. */
export function etapesBut(monde, t, n, tour = monde.survie.tour) {
  const B = BUTS[n];
  const faites = t.village.butEtapes?.[B.id];
  return B.etapes.map((e, i) => {
    const quand = faites?.[i] ? faites[i] - 1 : null; // gardée avec un de plus : 0 veut dire « pas encore »
    const v = quand != null ? e.sur : Math.min(e.sur, e.v(monde, t, tour));
    return { ...e, v, quand, fait: v >= e.sur };
  });
}
export const etapesFaites = (monde, t, n) => etapesBut(monde, t, n).every((e) => e.fait);

// ── Leurs lieux ─────────────────────────────────────────────────────────────
const toucheEau = (monde, c) => [-1, 0, 1].some((dy) => [-1, 0, 1].some((dx) => { const x = c + dy * monde.N + dx; return monde.ocean[x] || monde.lacId[x] >= 0; }));
const LIEUX = {
  /** Au bord de l'eau, près de nos pontons. */
  port: (m, t, c, d) => (toucheEau(m, c) ? 4 : 0) - d * 0.1 + (t.village.batiments.some((b) => (b.type === 'ponton' || b.type === 'bateau') && distance(m, b.c, c) <= 3) ? 2 : 0),
  /** Du côté de la voisine la plus proche. */
  paix: (m, t, c) => { const o = vivantes(m, t).sort((a, b) => Number(rencontree(t, b)) - Number(rencontree(t, a)) || distance(m, caseCamp(m, a), caseCamp(m, t)) - distance(m, caseCamp(m, b), caseCamp(m, t)))[0]; return o ? -distance(m, caseCamp(m, o), c) * 0.5 : 0; },
  /** Sur une terre plate et ouverte, ni trop près ni trop loin. */
  cercle: (m, t, c, d) => -m.pente[c] * 25 - Math.abs(d - 5) * 0.8,
  /** Au plus haut. */
  horizon: (m, t, c, d) => m.alt[c] / 40 + d * 0.15,
  /** À l'écart, là où l'on arrive. */
  garde: (m, t, c, d) => d * 0.4 - m.pente[c] * 5,
  /** Sur une hauteur, où on le voit de loin. */
  guerre: (m, t, c, d) => m.alt[c] / 60 - Math.abs(d - 5) * 0.4,
};
/** Le meilleur endroit pour le monument n° n, loin de `pris` ; −1 s'il n'y en a pas. */
function placer(monde, t, n, pris = []) {
  const { id, monument } = BUTS[n];
  const c0 = caseCamp(monde, t);
  let mieux = -1;
  let max = -Infinity;
  for (const c of casesPossibles(monde, t, monument)) {
    const d = distance(monde, c, c0);
    if (d < 3) continue;
    // Près du camp, où l'on doit le voir ; plus loin seulement si tout est pris.
    const x = LIEUX[id](monde, t, c, d) - pris.reduce((s, p) => s + 6 * Math.max(0, 5 - distance(monde, p, c)), 0) - (d > 8.5 ? 1000 + d * 3 : 0);
    if (x > max) { max = x; mieux = c; }
  }
  return mieux;
}
/** Les buts que l'on peut prendre, avec leur lieu : [{ n, c }]. */
export function butsPossibles(monde, t) {
  if (!avecButs(monde) || !t.village || t.village.age < AGE_BUT) return [];
  const pris = [];
  const l = [];
  for (const [n, B] of BUTS.entries()) {
    if (butAtteint(t, B.id) || (B.id === 'paix' && vivantes(monde, t).length < 3)) continue;
    const c = butDe(t)?.n === n ? lieuDuBut(monde, t) : placer(monde, t, n, pris);
    if (c < 0) continue;
    pris.push(c);
    l.push({ n, c });
  }
  return l;
}
/** Le lieu du but que l'on suit : son monument s'il est commencé, sinon l'endroit promis, ou un autre si la place est prise. */
export function lieuDuBut(monde, t) {
  const but = butDe(t);
  if (!but) return -1;
  const type = BUTS[but.n].monument;
  const b = t.village.batiments.find((x) => x.type === type);
  if (b) return b.c;
  return raisonLieu(monde, t, type, but.c) ? placer(monde, t, but.n) : but.c;
}

// ── L'ordre du dirigeant ────────────────────────────────────────────────────
/** Pourquoi on ne peut pas prendre ce but (ou y renoncer, n = −1), ou null. */
export function raisonBut(monde, t, n) {
  if (!avecButs(monde) || !t.village) return 'Pas encore.';
  if (t.village.age < AGE_BUT) return `Il faut d’abord devenir ${unAge(AGE_BUT)}.`;
  const but = butDe(t);
  if (but && chantierDuBut(t)) return 'Son monument est en chantier.';
  if (n === -1) return but ? null : 'Nous n’avons pas de but.';
  const B = BUTS[n];
  if (!B) return 'On ne connaît pas ce but.';
  if (but?.n === n) return 'C’est déjà notre but.';
  if (butAtteint(t, B.id)) return 'Ce but est atteint.';
  if (!butsPossibles(monde, t).some((x) => x.n === n)) return 'Aucun lieu ne s’y prête par ici.';
  return null;
}
/** Pourquoi on ne sait pas bâtir ce monument, ou null (l'âge et le prix se regardent ailleurs). */
export function raisonMonument(monde, t, type) {
  if (!avecButs(monde)) return 'On ne sait pas encore bâtir cela.';
  const n = MONUMENTS.indexOf(type);
  if (butDe(t)?.n !== n) return 'Ce n’est pas notre but.';
  const reste = etapesBut(monde, t, n).filter((e) => !e.fait).length;
  return reste ? `Il reste ${reste > 1 ? `${reste} étapes` : 'une étape'} avant lui.` : null;
}
export function appliquerBut(monde, t, a) {
  if (raisonBut(monde, t, a.n)) return false;
  const c = a.n < 0 ? -1 : butsPossibles(monde, t).find((x) => x.n === a.n).c;
  t.village.but = { n: a.n, c, tour: monde.survie.tour, avant: t.village.but ?? null };
  return true;
}
export function annulerBut(monde, t) {
  const { but } = t.village;
  if (!but || but.avant === undefined) return;
  if (but.avant) t.village.but = but.avant;
  else delete t.village.but;
}

// ── La fin de la saison ─────────────────────────────────────────────────────
const SAISONS = ['printemps', 'été', 'automne', 'hiver'];
const auTemps = (tour) => `${['au printemps', 'à l’été', 'à l’automne', 'à l’hiver'][tour % 4]} de l’an ${Math.floor(tour / 4) + 1}`;
const borne = (x, a, b) => (x < a ? a : x > b ? b : x);
/** Le récit d'un but atteint, en deux ou trois phrases. */
export function recitBut(monde, t, f) {
  const v = t.village;
  const B = BUTS[f.n];
  const faits = {
    port: () => `${v.commerce ?? 0} échanges, ${compte(t, 'bateau')} bateaux`,
    paix: () => `${vivantes(monde, t).filter((o) => (o.relations[t.id] ?? 0) >= CONFIANCE_PAIX).length} tribus nous font confiance`,
    cercle: () => `${t.population} habitants, et plus de monde encore les jours de fête`,
    horizon: () => `${Math.round(v.milles ?? 0)} km sur l’eau, ${lieuxVus(monde, t)} lieux découverts`,
    garde: () => `${v.tenus ?? 0} dangers repoussés`,
    guerre: () => `${victoires(monde, t)} victoires chez les autres`,
  }[B.id]();
  const ans = Math.max(1, Math.round((f.tour - f.depuis) / 4));
  return `${B.fin} Nous l’avions voulu ${auTemps(f.depuis)}. ${ans > 1 ? `${ans} ans` : 'Un an'} plus tard, c’est fait : ${faits}.`;
}
/** Ce qui compte comme un danger repoussé, dans les nouvelles de la saison. */
const TENU = /^(Repoussés !|Le repaire est à nous !|Brigands délogés !|Brigands repoussés|Belle traque !|Tenus à distance)$|tout est sauf !$/;
export function apresButs(monde, bilans) {
  const tour = monde.survie.tour - 1; // la saison qui finit
  if (monde.buts == null || tour < monde.buts) return;
  const t = monde.tribus.find((x) => x.joueur);
  const v = t?.village;
  if (!v || t.disparue) return;
  const evts = bilans.find((b) => b.tribu === t)?.village?.evts ?? [];
  const dire = (titre, texte, plus = {}) => {
    evts.push({ genre: 'but', titre, texte, ...plus });
    t.journal?.push({ tour, quand: `${SAISONS[tour % 4]}, an ${Math.floor(tour / 4) + 1}`, texte: `${titre} : ${texte}`, type: 'autres' });
  };
  const gagner = (g) => { v.renom = Math.max(0, (v.renom ?? 0) + g.renom); t.moral = borne(t.moral + g.moral, 0, 100); };
  const tenus = evts.filter((e) => TENU.test(e.titre)).length;
  if (tenus) v.tenus = (v.tenus ?? 0) + tenus;

  if (v.but) {
    delete v.but.avant;
    if (v.but.n < 0) delete v.but;
  }
  const but = butDe(t);
  if (!but) {
    // Une fois, quand le hameau est né : on dit qu'il y a de quoi rêver.
    if (v.butDit == null && v.age >= AGE_BUT) {
      v.butDit = tour;
      const l = butsPossibles(monde, t);
      if (l.length) dire('Que voulons-nous devenir ?', `Autour du feu, chacun a son idée. ${l.length} lieux portent un grand but : touche-les pour voir.`, { c: l[0].c, choix: true });
    }
    return;
  }
  const B = BUTS[but.n];
  const etapes = etapesBut(monde, t, but.n, monde.survie.tour);
  const faites = ((v.butEtapes ??= {})[B.id] ??= etapes.map(() => 0));
  for (const [i, e] of etapes.entries()) {
    if (faites[i] || !e.fait) continue;
    faites[i] = tour + 1;
    gagner(GAIN_ETAPE);
    const n = faites.filter(Boolean).length;
    dire(n < faites.length ? `Notre but : ${n} étape${n > 1 ? 's' : ''} sur ${faites.length}` : 'Le monument peut se dresser', `${e.texte}${e.sur > 1 ? ` : ${e.sur}` : ''}, c’est fait. +${GAIN_ETAPE.renom} de renom.${n < faites.length ? '' : ' Pose sa première pierre là où la carte le montre.'}`, { c: but.c });
  }
  const debutDe = but.tour;
  const m = v.batiments.find((b) => b.type === B.monument && b.reste === 0);
  if (!m) return;
  const f = { n: but.n, tour, depuis: debutDe, c: m.c };
  (v.butsFaits ??= []).push(f);
  delete v.but;
  gagner(GAIN_BUT);
  noterFait(monde, { genre: 'but', a: t.id, n: f.n });
  dire(B.court, recitBut(monde, t, f), { grande: true, n: f.n, c: m.c });
}
