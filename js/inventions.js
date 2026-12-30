// inventions.js — Ce que la tribu apprend en faisant, et ce que les voisines s'apprennent entre elles. Sans affichage ni hasard.
//
// 1. On apprend en faisant : chaque saison, ce que l'on pratique fait avancer l'invention qui en vient. Sans pratique, rien n'avance.
// 2. Le dirigeant peut en désigner une : elle avance deux fois plus vite. Sans choix, tout avance à son pas.
// 3. Une voisine amie qui la connaît peut nous l'apprendre contre des vivres ; enseigner la nôtre gagne sa confiance.
// 4. Toutes les tribus suivent les mêmes règles, et chaque voisine a dès le départ un savoir bien à elle, tiré de la graine du monde.
//
// Actions (dans village.js) : { k: 'iv', v } chercher d'abord l'invention n° v (−1 : aucune) ;
//   { k: 'ap', o, v } l'apprendre chez la tribu n° o ; { k: 'en', o, v } la lui enseigner. Une leçon de chaque sorte par saison.
// État, par village : `inventions` { pts: { id: n }, sues: { id: saison }, veut, km, milles, apprend, enseigne }.
// Ces règles valent à partir de la saison `monde.inventions`.
import { creerAleatoire } from './bruit.js';
import { noterLien } from './confiance.js';
import { corpsDe } from './guerriers.js';
import { SAISONS } from './monde.js';
import { lien } from './routes.js';
import { avecVillage, distance, moyenEchange, plein } from './village.js';

export const avecInventions = (monde) => avecVillage(monde) && monde.inventions != null && monde.survie.tour >= monde.inventions;
/** Cette tribu connaît-elle cette invention ? Les autres fichiers de règles ne se servent que de cela. */
export const sait = (t, id) => t?.village?.inventions?.sues[id] != null;

/** Ce que chacune change (les règles qui s'en servent sont dans les fichiers du village, de la survie, des métiers…). */
export const GAIN = {
  panier: 1.2, filet: 1.15, arc: 1.2, arcForce: 1.1, voile: 12, secheresse: 0.4, irrigation: 1.1, four: 1.3, pots: 0.1,
  charrue: 1.25, roue: 1.3, roueKm: 20, outils: 1.5, metal: 1.15, metalForce: 1.15, ecriture: 1.15,
};
const PAS = 8;                       // points par saison quand on ne fait que cela
export const PRIORITE = 2;
const EXEMPLE = 1.3;                 // une tribu amie la connaît : on la regarde faire
export const LECON = 60;             // points gagnés chez une voisine
export const CONFIANCE_LECON = 30;
const PORTEE = 60;                   // km
export const MERCI = 15;             // la confiance d'une tribu à qui l'on enseigne
const RENOM = 3;

const borne = (x, a, b) => (x < a ? a : x > b ? b : x);
const minuscule = (s) => s.charAt(0).toLowerCase() + s.slice(1);
const conf = (t, o) => t.relations?.[o.id] ?? 0;
const rencontree = (t, o) => t.contacts?.[o.id]?.rencontree != null;
const caseCamp = (m, t) => t.position.y * m.N + t.position.x;
const debouts = (t, type) => t.village.batiments.filter((b) => b.type === type && b.reste === 0 && b.abime == null);
const tenus = (t, type) => debouts(t, type).reduce((n, b) => n + plein(t, b), 0);
const caravanes = (t) => (t.village.caravanes ?? []).length;
/** Une eau douce à moins de 3 km : de quoi mener une rigole. */
export function presDeLeau(monde, c) {
  const { N } = monde;
  for (let dy = -3; dy <= 3; dy++) {
    for (let dx = -3; dx <= 3; dx++) {
      const x = c + dy * N + dx;
      if (dx * dx + dy * dy <= 9 && (monde.riviere[x] || (monde.lacId[x] >= 0 && !monde.lacs[monde.lacId[x]].sale))) return true;
    }
  }
  return false;
}

/**
 * Les inventions. `age` : à partir de quand on peut y penser ; `sur` : ce qu'il faut apprendre ;
 * `elan(monde, t, s)` : ce que l'on pratique, de 0 à 1. `s` : { part (la récolte, de 0 à 1 par activité), pierre (les bandes à la pierre) }.
 */
export const INVENTIONS = [
  { id: 'panier', nom: 'Le panier', age: 0, sur: 60, en: 'en cueillant', faire: 'Envoie des bandes à la cueillette.', effet: '+20 % de cueillette', voir: 'des paniers près des réserves', elan: (m, t, s) => s.part.cueillette * 2 },
  { id: 'filet', nom: 'Le filet', age: 0, sur: 70, en: 'en pêchant', faire: 'Mets des bateaux à l’eau.', effet: '+15 % de pêche pour les bateaux', voir: 'un filet au flanc des bateaux', elan: (m, t, s) => tenus(t, 'bateau') / 4 + s.part.peche },
  { id: 'arc', nom: 'L’arc', age: 0, sur: 70, en: 'en chassant', faire: 'Envoie des bandes à la chasse, ou forme des chasseurs.', effet: '+20 % de gibier, et des combattants plus forts', voir: 'une cible de paille près des séchoirs', elan: (m, t, s) => s.part.chasse * 2 + (corpsDe(t, 0)?.n ?? 0) * 0.2 },
  { id: 'voile', nom: 'La grande voile', age: 1, sur: 90, en: 'en naviguant', faire: 'Fais voyager tes bateaux, ou laisse-les explorer.', effet: 'Les bateaux vont 12 km plus loin', voir: 'une voile de plus à l’avant', elan: (m, t) => (t.village.inventions.km ?? 0) / 60 + tenus(t, 'bateau') / 12 },
  { id: 'irrigation', nom: 'L’irrigation', age: 1, sur: 90, en: 'en cultivant près de l’eau', faire: 'Pose des champs à moins de 3 km d’une rivière ou d’un lac.', effet: 'Près de l’eau douce, +10 % de moisson, et bien moins de mauvaises années', voir: 'des rigoles entre les rangs', elan: (m, t) => debouts(t, 'champ').filter((b) => presDeLeau(m, b.c)).reduce((n, b) => n + plein(t, b), 0) / 3 },
  { id: 'four', nom: 'Le four', age: 1, sur: 90, en: 'en faisant des pots', faire: 'Fais tourner une poterie.', effet: '+30 % de pots, et ils gardent mieux les vivres', voir: 'un four rougeoyant à la poterie', elan: (m, t) => tenus(t, 'poterie') * 0.7 },
  { id: 'charrue', nom: 'La charrue', age: 2, sur: 110, en: 'en cultivant, avec des bêtes', faire: 'Il faut des champs, et un enclos pour les bêtes.', effet: '+25 % de moisson, tant que l’on a un enclos', voir: 'un bœuf et sa charrue dans les champs', elan: (m, t) => (debouts(t, 'enclos').length ? tenus(t, 'champ') / 4 : 0) },
  { id: 'roue', nom: 'La roue', age: 2, sur: 120, en: 'en portant par les routes', faire: 'Trace des routes, ouvre une caravane.', effet: 'Les caravanes portent 30 % de plus, et l’on échange à pied 20 km plus loin', voir: 'des chariots près des greniers', elan: (m, t) => caravanes(t) * 0.3 + t.village.batiments.filter((b) => b.reste === 0 && b.type !== 'bateau' && b.type !== 'eclaireur' && b.type !== 'parti' && lien(m, caseCamp(m, t), b.c) === 2).length / 8 },
  { id: 'metal', nom: 'Le métal', age: 3, sur: 130, en: 'en travaillant la pierre', faire: 'Fais tourner des ateliers, envoie des bandes à la pierre.', effet: 'Les outils aident moitié plus, +15 % de bois et de pierre, armes plus fortes', voir: 'une forge aux ateliers', elan: (m, t, s) => tenus(t, 'atelier') * 0.5 + s.pierre * 0.15 },
  { id: 'ecriture', nom: 'L’écriture', age: 3, sur: 130, en: 'en commerçant', faire: 'Échange avec les voisines, ouvre des caravanes, bâtis un marché.', effet: '+15 % à chaque échange, et une caravane de plus', voir: 'une pierre gravée au cercle et au marché', elan: (m, t) => caravanes(t) * 0.3 + (t.village.echanges ?? []).filter((e) => e.tour >= m.survie.tour - 1 && Object.keys(e.recoit).length).length * 0.2 + debouts(t, 'marche').length * 0.25 },
];
const RIEN = { part: { chasse: 0, cueillette: 0, peche: 0 }, pierre: 0 };
/** Ce que font les bandes, tel que `elan` le lit. */
export function pratique(repartition, bandes = []) {
  return { part: { ...RIEN.part, ...repartition }, pierre: bandes.filter((b) => b.a === 'pierre').length };
}

const TALENTS = ['four', 'roue', 'voile', 'charrue', 'irrigation', 'metal'];
/** Le savoir ancien de cette tribu : toujours le même dans un même monde. Six voisines qui se suivent en ont six différents. */
function talent(monde, t) {
  const rng = creerAleatoire(`strates:${monde.graine}:inventions`);
  const l = [...TALENTS];
  for (let i = l.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [l[i], l[j]] = [l[j], l[i]]; }
  return l[monde.tribus.indexOf(t) % l.length];
}
/** À l'ouverture d'une saison : tout existe déjà, annuler une action rend alors le village exactement comme avant. */
export function ouvrirInventions(monde) {
  if (!avecInventions(monde)) return;
  for (const t of monde.tribus) {
    if (!t.village || t.village.inventions) continue;
    const inv = { pts: {}, sues: {}, veut: -1, km: 0, milles: t.village.milles ?? 0, apprend: null, enseigne: null };
    // Un clan qui s'en va emporte ce que savait sa tribu.
    if (monde.survie.tour > monde.inventions) for (const o of monde.tribus) if (o !== t && o.village?.inventions && (t.contacts?.[o.id]?.parente ?? 0) >= 3) Object.assign(inv.sues, o.village.inventions.sues);
    // Les autres voisines ont chacune un savoir ancien.
    if (!t.joueur && !Object.keys(inv.sues).length) inv.sues[talent(monde, t)] = monde.survie.tour;
    // Une partie déjà avancée quand ces règles arrivent : un bourg n'a pas à réinventer le panier.
    for (const I of INVENTIONS) if (I.age <= Math.min(2, t.village.age - 2)) inv.sues[I.id] ??= monde.survie.tour;
    t.village.inventions = inv;
  }
}
/** Une tribu amie qui la connaît déjà, ou undefined. */
export const exemple = (monde, t, id) => monde.tribus.find((o) => o !== t && !o.disparue && o.village && rencontree(t, o) && conf(o, t) >= CONFIANCE_LECON && sait(o, id));
/** Où en est l'invention n° v : { sue, pts, sur, pas (points par saison), saisons (ou null), pret (l'âge suffit), ami }. */
export function avance(monde, t, v, s = RIEN) {
  const I = INVENTIONS[v];
  const inv = t.village.inventions;
  const sue = sait(t, I.id);
  const pts = sue ? I.sur : Math.min(I.sur, inv.pts[I.id] ?? 0);
  const pret = t.village.age >= I.age;
  const ami = exemple(monde, t, I.id) ?? null;
  const pas = sue || !pret ? 0 : PAS * borne(I.elan(monde, t, s), 0, 1) * (inv.veut === v ? PRIORITE : 1) * (ami ? EXEMPLE : 1);
  return { sue, pts, sur: I.sur, pas, saisons: pas > 0.4 ? Math.max(1, Math.ceil((I.sur - pts) / pas)) : null, pret, ami };
}

// ── Les ordres ──────────────────────────────────────────────────────────────
/** Ce que l'on apporte à celle qui nous enseigne. */
export const prixLecon = (t) => ({ vivres: Math.max(8, Math.round(t.population * 0.25)) });
/** Pourquoi on ne peut pas donner cet ordre, ou null. */
export function raisonInvention(monde, t, a) {
  if (!avecInventions(monde) || !t.village?.inventions) return 'Pas encore.';
  const inv = t.village.inventions;
  const I = INVENTIONS[a.v];
  if (a.k === 'iv') {
    if (a.v === -1) return inv.veut < 0 ? 'On ne cherche rien de précis.' : null;
    if (!I) return 'On ne connaît pas cela.';
    if (sait(t, I.id)) return 'On sait déjà le faire.';
    return inv.veut === a.v ? 'On la cherche déjà.' : null;
  }
  const o = monde.tribus[a.o];
  if (!I || !o || o === t || o.disparue || !o.village?.inventions) return 'Personne avec qui en parler.';
  if (!rencontree(t, o)) return 'On ne les a jamais rencontrés.';
  if (monde.tribus[t.village.raid?.o] === o || monde.tribus[o.village.raid?.o] === t) return 'Une bande est en marche entre nous.';
  if (distance(monde, caseCamp(monde, t), caseCamp(monde, o)) > PORTEE && !moyenEchange(monde, t, o)) return 'Leur camp est trop loin.';
  if (a.k === 'ap') {
    if (inv.apprend) return 'Une leçon par saison.';
    if (sait(t, I.id)) return 'On sait déjà le faire.';
    if (!sait(o, I.id)) return 'Ils ne la connaissent pas.';
    if (t.village.age < I.age) return 'Nous sommes encore trop peu pour nous en servir.';
    if (conf(o, t) < CONFIANCE_LECON) return `Il faut leur confiance (${Math.max(0, Math.round(conf(o, t)))} sur ${CONFIANCE_LECON}).`;
    const p = prixLecon(t).vivres;
    return t.vivres < p ? `Il manque ${Math.ceil(p - t.vivres)} de vivres.` : null;
  }
  if (inv.enseigne) return 'Une leçon par saison.';
  if (!sait(t, I.id)) return 'On ne sait pas encore le faire.';
  return sait(o, I.id) ? 'Ils la connaissent déjà.' : null;
}
export function appliquerInvention(monde, t, a) {
  if (raisonInvention(monde, t, a)) return false;
  const inv = t.village.inventions;
  if (a.k === 'iv') { a.avant = inv.veut; inv.veut = a.v; return true; }
  if (a.k === 'ap') {
    const prix = prixLecon(t);
    t.vivres -= prix.vivres;
    inv.apprend = { o: a.o, v: a.v, prix };
  } else inv.enseigne = { o: a.o, v: a.v };
  return true;
}
export function annulerInvention(monde, t, a) {
  const inv = t.village.inventions;
  if (a.k === 'iv') inv.veut = a.avant;
  else if (a.k === 'ap') { t.vivres += inv.apprend.prix.vivres; inv.apprend = null; } else inv.enseigne = null;
}
/** Deux tribus n'en font plus qu'une : ce que savait l'une, l'autre le sait. */
export function heriter(t, o) {
  const a = t.village?.inventions;
  const b = o.village?.inventions;
  if (!a || !b) return;
  for (const [id, tour] of Object.entries(b.sues)) a.sues[id] ??= tour;
  for (const [id, n] of Object.entries(b.pts)) a.pts[id] = Math.max(a.pts[id] ?? 0, n);
}

// ── La fin de la saison ─────────────────────────────────────────────────────
export function apresInventions(monde, bilans) {
  const tour = monde.survie.tour - 1; // la saison qui vient de finir
  if (monde.inventions == null || tour < monde.inventions) return;
  const B = new Map(bilans.map((b) => [b.tribu.id, b]));
  const quand = `${SAISONS[tour % 4]}, an ${Math.floor(tour / 4) + 1}`;
  const dire = (t, titre, texte, plus = {}) => {
    B.get(t.id)?.village?.evts.push({ genre: 'invention', titre, texte, ...plus });
    t.journal?.push({ tour, quand, texte: `${titre} : ${texte}`, type: 'trace' });
  };
  const vivantes = monde.tribus.filter((t) => !t.disparue && t.village?.inventions);
  const trouver = (t, v, titre) => {
    const I = INVENTIONS[v];
    const inv = t.village.inventions;
    if (inv.sues[I.id] != null) return;
    inv.sues[I.id] = tour;
    delete inv.pts[I.id];
    if (inv.veut === v) inv.veut = -1;
    if (titre) dire(t, titre, `${I.effet}. Regarde : ${I.voir}.`, { v });
  };
  // Tout se calcule d'abord, puis tout s'applique : l'ordre des tribus n'y change rien.
  const pas = vivantes.map((t) => {
    const v = t.village;
    const inv = v.inventions;
    inv.km = Math.max(0, (v.milles ?? 0) - inv.milles);
    inv.milles = v.milles ?? 0;
    const b = B.get(t.id);
    const s = pratique(b?.repartition, b?.bandes);
    return INVENTIONS.map((_, i) => avance(monde, t, i, s).pas);
  });
  const lecons = vivantes.map((t) => { const { apprend, enseigne } = t.village.inventions; Object.assign(t.village.inventions, { apprend: null, enseigne: null }); return { apprend, enseigne }; });
  vivantes.forEach((t, k) => {
    const inv = t.village.inventions;
    INVENTIONS.forEach((I, i) => { if (pas[k][i] > 0) inv.pts[I.id] = Math.round(((inv.pts[I.id] ?? 0) + pas[k][i]) * 10) / 10; });
    const { apprend, enseigne } = lecons[k];
    if (apprend) {
      const o = monde.tribus[apprend.o];
      const I = INVENTIONS[apprend.v];
      if (o.disparue || !o.village) t.vivres += apprend.prix.vivres; // elle n'est plus là : la leçon n'a pas eu lieu
      else {
        o.vivres += apprend.prix.vivres;
        inv.pts[I.id] = (inv.pts[I.id] ?? 0) + LECON;
        noterLien(monde, t, o, false, tour);
        if (inv.pts[I.id] < I.sur) dire(t, `Une leçon : ${minuscule(I.nom)}`, `Chez la ${minuscule(o.nom)}, on a beaucoup appris : ${Math.floor(inv.pts[I.id])} sur ${I.sur}.`);
      }
    }
    if (enseigne) {
      const o = monde.tribus[enseigne.o];
      const I = INVENTIONS[enseigne.v];
      if (!o.disparue && o.village?.inventions) {
        trouver(o, enseigne.v);
        o.relations[t.id] = borne(Math.round(conf(o, t) + MERCI), -100, 100);
        o.souvenirs?.push({ tour, autre: t.id, texte: `Ils nous ont appris ${minuscule(I.nom)}.`, valeur: MERCI });
        t.village.renom = (t.village.renom ?? 0) + RENOM;
        noterLien(monde, t, o, true, tour);
        dire(t, 'Une leçon donnée', `La ${minuscule(o.nom)} connaît maintenant ${minuscule(I.nom)}, et nous en remercie.`);
      }
    }
    INVENTIONS.forEach((I, i) => { if ((inv.pts[I.id] ?? 0) >= I.sur) trouver(t, i, `C’est trouvé : ${minuscule(I.nom)} !`); });
  });
}
