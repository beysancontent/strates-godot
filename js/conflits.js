// conflits.js — Les conflits et les alliances : des lieux que l'on se dispute, des bandes que l'on voit venir, des pactes.
// Sans affichage ni hasard : tout se calcule d'après la carte et ce que chacun y fait. Les tribus voisines suivent les mêmes règles.
//
// 1. Une dispute naît quand une tribu pêche, chasse, coupe ou bâtit dans le pays d'une autre. La colère monte saison après saison.
// 2. Une tribu en colère envoie d'abord des guetteurs, puis une bande. La bande part une saison et n'arrive qu'à la fin de
//    la suivante : il reste toujours une saison entière pour répondre.
// 3. À l'arrivée, on compare les gens : autant de défenseurs que d'assaillants, et la bande repart les mains vides.
// 4. On ne perd que des vivres, du moral et, au pire, un bâtiment à réparer.
//
// État : `monde.differends` (une dispute par paire de tribus) et, par village : `guet`, `raid`, `cedes`, `pactes`, `renforts`.
// Depuis brigands.js et confiance.js, une seule chose décide d'attaquer : la confiance. Colère, faim et jalousie ne font que l'user.
// Actions (voir village.js) : c céder ou reprendre un lieu, d réparer, s sceller un pacte, q le rompre,
// x envoyer une bande prendre des vivres (0 : la rappeler), w envoyer des gardes à une alliée (0 : les rappeler).

import { aideBrigands } from './repaire.js';
import { AGE_LIBRE } from './emplois.js';
import { chezElle, contre } from './territoire.js';
import { avecRoutes, chemins } from './routes.js';
import { MAT, PORTE, debout } from './buts.js';
import { SAISONS } from './monde.js';
import { noterFait } from './histoire.js';
import { dansLesMurs, DEFENSE_REMPART } from './ville.js';
import { griefPrincipal, MEFIANCE, prevue } from './confiance.js';
import { placer, recompenser, tactiqueDe } from './tactiques.js';
import { endurcir, guerriersAuCamp, porterLeDeuil, prixDuCombat, renfortGuerriers, seMetALAbri } from './guerriers.js';

/** Ces règles valent à partir de la saison `monde.conflits`. */
export const avecConflits = (monde) => avecRoutes(monde) && monde.conflits != null && monde.survie.tour >= monde.conflits;
/** Les dangers du début (dangers.js) valent à partir de la saison `monde.dangers`. */
export const avecDangers = (monde) => avecConflits(monde) && monde.dangers != null && monde.survie.tour >= monde.dangers;
/** Chasseurs, guerriers, morts et blessés (guerriers.js) valent à partir de la saison `monde.guerre`. */
export const avecGuerre = (monde) => avecDangers(monde) && monde.guerre != null && monde.survie.tour >= monde.guerre;
/** La guerre ne vient plus que de la confiance (confiance.js), et des brigands frappent au hasard (brigands.js), à partir de `monde.brigands`. */
export const avecBrigands = (monde) => avecGuerre(monde) && monde.brigands != null && monde.survie.tour >= monde.brigands;
/** La rivière qui monte, le feu, le volcan (catastrophes.js) valent à partir de la saison `monde.catastrophes`. */
export const avecCatastrophes = (monde) => avecDangers(monde) && monde.catastrophes != null && monde.survie.tour >= monde.catastrophes;

export const RAYON_DISPUTE = 3.5;    // km : la zone que l'on se dispute, et celle que l'on cède
export const PORTEE_RAID = 45;       // km : au-delà, on ne se bat pas
export const MAX_GARDES = 4;         // bandes de gardes
export const MAX_RAID = 3;           // bandes envoyées chez les autres
export const MAX_PACTES = 2;
export const CONFIANCE_PACTE = 40;
export const AIDE_ALLIEE = 0.05;     // ce que les bras d'une alliée ajoutent aux nôtres, et les nôtres aux siens
const PRES_DU_BUT = 4;               // km : les gardes et les défenses plus lointains ne comptent que pour moitié
const FORCE_PALISSADE = 5;
const FORCE_TOUR = 3;
const VEILLEURS = 0.06;              // part de la tribu qui défend le camp même sans ordre
const GRACE = 6;                     // saisons sans menace au début de ces règles
const GRACE_DANGERS = 4;             // … un peu moins avec les dangers du début
const ENVIE = 64;                    // l'envie d'une rivale : la confiance l'efface, un présent aussi
const DUREE_ENVIE = 6;               // saisons : après, elle regarde ailleurs
const HABITUDE = 8;                  // saisons au bout desquelles on s'est fait à un bâtiment trop proche
const REPIT = 8;                     // saisons de calme entre les deux tribus après une attaque
const REPIT_VICTIME = 5;             // … et pour la tribu visée, quel que soit l'assaillant
const SEUIL_GUET = 42;               // colère, déduction faite de la confiance, où l'on envoie des guetteurs
const SEUIL_RETOUR = 26;             // … et sous laquelle une bande fait demi-tour
export const SEUIL_DISPUTE = 15;     // colère à partir de laquelle la zone se voit sur la carte
const FRAGILES = new Set(['champ', 'enclos', 'sechoir', 'reserve', 'grenier', 'atelier', 'poterie', 'tissage', 'marche']);
export const CAUSES = {
  peche: { nom: 'Eaux disputées', nous: 'nos bateaux pêchent dans leurs eaux', eux: 'leurs bateaux pêchent dans nos eaux', lieu: 'ce lieu de pêche' },
  chasse: { nom: 'Terrain de chasse disputé', nous: 'nos bandes chassent et cueillent chez eux', eux: 'leurs bandes chassent et cueillent chez nous', lieu: 'ce terrain de chasse' },
  bois: { nom: 'Bois disputé', nous: 'nos bandes coupent et creusent chez eux', eux: 'leurs bandes coupent et creusent chez nous', lieu: 'ce bois' },
  bati: { nom: 'Terres disputées', nous: 'nous bâtissons trop près d’eux', eux: 'ils bâtissent trop près de nous', lieu: 'ces terres' },
  faim: { nom: 'Des voisins affamés', nous: 'ils ont faim et nos réserves sont pleines', eux: 'ils ont faim et nos réserves sont pleines', lieu: '' },
  envie: { nom: 'Une tribu rivale', nous: 'ils nous connaissent mal, et nos réserves leur font envie', eux: 'ils nous connaissent mal, et nos réserves leur font envie', lieu: '' },
  jalousie: { nom: 'Une voisine jalouse', nous: 'nous grandissons plus vite qu’eux, sans rien partager', eux: 'ils grandissent plus vite que nous, sans rien partager', lieu: '' },
  terres: { nom: 'Des terres qui se touchent', nous: 'nos terres s’étendent jusqu’aux leurs', eux: 'leurs terres s’étendent jusqu’aux nôtres', lieu: '' },
  tort: { nom: 'Une vieille rancune', nous: 'ils n’ont pas oublié nos torts', eux: 'nous n’avons pas oublié leurs torts', lieu: '' },
};

const borne = (x, a, b) => (x < a ? a : x > b ? b : x);
const minuscule = (s) => s.charAt(0).toLowerCase() + s.slice(1);
const la = (t) => `la ${minuscule(t.nom)}`;
const La = (t) => `La ${minuscule(t.nom)}`;
const caseCamp = (m, t) => t.position.y * m.N + t.position.x;
const ecart = (m, a, b) => Math.hypot((a % m.N) - (b % m.N), ((a / m.N) | 0) - ((b / m.N) | 0));
const mouille = (m, c) => m.ocean[c] || m.lacId[c] >= 0 || m.riviere[c];
const fini = (b) => b.reste === 0;
const unite = (b) => b.type === 'bateau' || b.type === 'eclaireur' || b.type === 'parti';
const conf = (t, o) => t.relations?.[o.id] ?? 0;
const lier = (t, o, d) => { t.relations[o.id] = borne(Math.round(conf(t, o) + d), -100, 100); };
const rencontree = (t, o) => t.contacts?.[o.id]?.rencontree != null;
const deBandes = (n) => (n === 1 ? 'une bande' : n === 2 ? 'deux bandes' : `${n} bandes`);

/** À l'ouverture d'une saison : les villages savent que ces règles valent. */
export function ouvrirConflits(monde) {
  if (!avecConflits(monde)) return;
  monde.differends ??= [];
  for (const t of monde.tribus) {
    if (!t.village) continue;
    const v = t.village;
    v.conflits = true;
    v.peuple = t.population; // on se compte à l'ouverture : ce que l'on annonce au joueur tient jusqu'à la fin de la saison
    // Tout existe dès l'ouverture : annuler une action rend alors le village exactement comme avant.
    v.pactes ??= {};
    v.cedes ??= [];
    v.renforts ??= [];
    v.ruptures ??= [];
    v.raid ??= null;
    v.rappel ??= null;
  }
}

// ── Les disputes ────────────────────────────────────────────────────────────
/** La dispute entre deux tribus, ou null. */
export const differend = (monde, t, o) => monde.differends?.find((d) => (d.a === t.id && d.b === o.id) || (d.a === o.id && d.b === t.id)) ?? null;
/** `o` paie un tribut à `t` : elles ne se battent pas (voir union.js). */
const soumise = (t, o) => o.village?.tribut?.a === t.id || t.village?.tribut?.a === o.id;
export const allies = (t, o) => Boolean(t?.village?.pactes?.[o?.id]);
/** Toutes deux ont juré la paix à la grande assemblée (voir diplomatie.js). */
export const enPaix = (monde, t, o) => Boolean(monde.assemblee?.membres.includes(t.id) && monde.assemblee.membres.includes(o.id));
export const alliees = (monde, t) => monde.tribus.filter((o) => o !== t && !o.disparue && allies(t, o));
/** Ce lieu a-t-il été cédé à une autre tribu ? On n'y récolte plus rien. */
export const estCede = (monde, t, c) => Boolean(t.village?.cedes?.some((z) => z.repris == null && ecart(monde, z.c, c) <= RAYON_DISPUTE));

/** Ce que `t` fait dans le pays de `o` : [{ c, cause, poids }]. `bandes` : celles de la saison. */
export function empietements(monde, t, o, bandes = [], tour = monde.survie.tour) {
  const l = [];
  const ko = monde.tribus.indexOf(o);
  const voir = (c, cause, poids, bati = false) => {
    if (c < 0 || estCede(monde, t, c)) return;
    // Pas chez elle, mais tout contre la frontière : cela agace deux fois moins.
    if (!chezElle(monde, o, c) && !bati) { if (!contre(monde, o, c)) return; poids /= 2; }
    l.push({ c, cause, poids });
  };
  for (const b of bandes) if (b.a !== 'rite' && b.a !== 'garde') voir(b.c, b.a === 'bois' || b.a === 'pierre' ? 'bois' : b.a === 'peche' ? 'peche' : 'chasse', 4);
  for (const b of t.village.batiments) {
    if (!fini(b) || b.type === 'parti' || b.type === 'eclaireur') continue;
    if (b.type !== 'bateau') { if (tour - b.tour <= HABITUDE) voir(b.c, 'bati', 3, b.chez === ko); continue; }
    if (b.parti === tour) continue; // un bateau qui passe ne pêche pas
    if (chezElle(monde, o, b.c) || contre(monde, o, b.c)) voir(b.c, 'peche', 6);
    else if (!estCede(monde, t, b.c) && o.village.batiments.some((x) => x.type === 'bateau' && fini(x) && x.parti !== tour && ecart(monde, x.c, b.c) <= 3)) l.push({ c: b.c, cause: 'peche', poids: 4 });
  }
  return l;
}
export function ouvrir(monde, t, o) {
  let d = differend(monde, t, o);
  if (!d) monde.differends.push(d = { a: t.id, b: o.id, colere: { [t.id]: 0, [o.id]: 0 }, faim: {}, c: -1, cause: null, de: null, vu: -1, repit: 0 });
  return d;
}
/** L'envie de `t` dans cette dispute (voir dangers.js). */
const envie = (d, t) => (d?.envie?.de === t.id ? d.envie.n : 0);
/** Ce qui reste de la colère de `t` envers `o` une fois la confiance déduite. */
export function rage(monde, t, o) {
  if (avecBrigands(monde)) return SEUIL_GUET + 2 * (MEFIANCE - conf(t, o)); // la confiance seule décide
  const d = differend(monde, t, o);
  return Math.max(d?.colere[t.id] ?? 0, d?.faim[t.id] ?? 0, envie(d, t)) - 0.5 * borne(conf(t, o), -40, 100);
}
/** Ce qui la pousse : la faim, un lieu disputé, ou une vieille rancune. */
export function motif(monde, t, o) {
  if (avecBrigands(monde)) return griefPrincipal(monde, t, o);
  const d = differend(monde, t, o);
  return !d ? 'tort' : envie(d, t) > Math.max(d.colere[t.id], d.faim[t.id] ?? 0) ? 'envie' : (d.faim[t.id] ?? 0) > d.colere[t.id] ? 'faim' : d.cause ?? 'tort';
}
/** Un présent, un échange ou un repas : la colère de `o` envers `t` retombe. */
export function apaiser(monde, t, o, n) {
  const d = differend(monde, t, o);
  if (!d) return;
  d.colere[o.id] = Math.max(0, d.colere[o.id] - n);
  if (d.faim[o.id]) d.faim[o.id] = Math.max(0, d.faim[o.id] - 2 * n);
  if (envie(d, o)) d.envie.n = Math.max(0, d.envie.n - 2 * n);
}
/** Un présent de `vivres` : le deuxième en deux ans fait moitié moins d'effet. */
const effetPresent = (d, t, vivres, tour) => (6 + vivres) * (tour - (d.don?.[t.id] ?? -99) < 8 ? 0.5 : 1);
export function recevoirPresent(monde, t, o, vivres) {
  const d = differend(monde, t, o);
  if (!d) return;
  const tour = monde.survie.tour - 1;
  apaiser(monde, t, o, effetPresent(d, t, vivres, tour));
  (d.don ??= {})[t.id] = tour;
}
/** Ce que les gestes de `o` cette saison (présent, lieu cédé) retireront à la rage de `t` : ses guetteurs en tiennent compte. */
function gestesRecus(monde, t, o) {
  const tour = monde.survie.tour;
  const d = differend(monde, t, o);
  if (!d) return 0;
  const k = monde.tribus.indexOf(t);
  const don = o.village?.echanges?.find((e) => e.o === k && e.tour === tour && !Object.keys(e.recoit).length);
  const cede = o.village?.cedes?.some((z) => z.o === t.id && z.tour === tour && z.repris == null);
  return (don ? effetPresent(d, o, don.donne.vivres, tour) * (['faim', 'envie'].includes(motif(monde, t, o)) ? 2 : 1) + 7 : 0) + (cede ? 43 : 0);
}
/** Les zones que `t` se dispute avec d'autres, pour la carte : [{ c, r, autre, cause, denous, colere, leur, notre }]. */
export function zonesDisputees(monde, t) {
  const l = [];
  for (const d of monde.differends ?? []) {
    if (d.a !== t.id && d.b !== t.id) continue;
    const autre = monde.tribus.find((o) => o.id === (d.a === t.id ? d.b : d.a));
    const colere = Math.max(d.colere[d.a], d.colere[d.b]);
    if (!autre || autre.disparue || d.c < 0 || colere < SEUIL_DISPUTE || estCede(monde, t, d.c)) continue;
    l.push({ c: d.c, r: RAYON_DISPUTE, autre, cause: d.cause, denous: d.de === t.id, colere, leur: d.colere[autre.id], notre: d.colere[t.id], humeur: humeur(monde, autre, t) });
  }
  return l.sort((x, y) => y.colere - x.colere);
}
/** Où en est la colère, en un mot. */
export const motColere = (n) => (n >= 60 ? 'furieux' : n >= 40 ? 'en colère' : n >= 20 ? 'agacés' : 'calmes');
/** L'humeur des gens de `o` envers `t`, confiance comprise : « furieux », et leurs guetteurs vont venir. Des amis ne sont qu'agacés. */
export function humeur(monde, o, t) {
  const r = rage(monde, o, t);
  return r >= SEUIL_GUET ? 'furieux' : r >= SEUIL_RETOUR ? 'en colère' : (differend(monde, o, t)?.colere[o.id] ?? 0) >= 20 ? 'agacés' : 'calmes';
}

/** Pourquoi on ne peut pas céder le lieu disputé avec `o` (v = 1) ou reprendre ce qu'on lui a cédé (v = 0), ou null. */
export function raisonCeder(monde, t, o, v = 1) {
  if (!avecConflits(monde) || !o || o === t || o.disparue) return 'Personne à qui céder.';
  if (!v) return t.village.cedes?.some((z) => z.o === o.id && z.repris == null && z.tour < monde.survie.tour) ? null : 'On ne lui a rien cédé.';
  const d = differend(monde, t, o);
  if (!d || d.c < 0 || Math.max(d.colere[t.id], d.colere[o.id]) < SEUIL_DISPUTE) return 'Il n’y a pas de lieu disputé.';
  if (d.cause === 'bati') return 'On ne déplace pas ce qui est bâti.';
  if (estCede(monde, t, d.c)) return 'Ce lieu est déjà cédé.';
  return null;
}

// ── Les menaces ─────────────────────────────────────────────────────────────
/** Ceux qui rôdent ou marchent vers `t`, et que l'on voit : [{ de, etape: 'guet' | 'marche', c, but, n, gens }]. */
export function menacesSur(monde, t) {
  const k = monde.tribus.indexOf(t);
  const tour = monde.survie.tour;
  const l = [];
  for (const o of monde.tribus) {
    const v = o.village;
    if (o === t || o.disparue || !v) continue;
    // On ne les voit qu'à partir de la saison qui suit leur départ.
    if (v.raid?.o === k && v.raid.tour < tour) l.push({ de: o, etape: 'marche', c: v.raid.c, but: v.raid.but, n: v.raid.n, gens: gensRaid(monde, o, v.raid.n), route: v.raid.route });
    else if (v.guet?.o === k && v.guet.tour < tour) l.push({ de: o, etape: 'guet', c: v.guet.c, but: v.guet.but, n: v.guet.n, gens: gensRaid(monde, o, v.guet.n) });
  }
  return l;
}
const peuple = (t) => t.village?.peuple ?? t.population;
/** Combien ils sont : un dixième de la tribu par bande, et quelques gens de ses alliées. */
export const gensRaid = (monde, t, n) => Math.max(4, Math.round(peuple(t) * 0.1 * n * (debout(t, 'mat') ? MAT : 1))) + renfortGuerriers(t, n) + alliees(monde, t).reduce((s, o) => s + Math.round(peuple(o) * 0.03), 0);
/**
 * De quoi `o` se défend au lieu `but` : { total, parts: [{ nom, n }] }. `bandes` : celles de la saison.
 * Ce qui est à moins de 4 km du but compte en entier, le reste pour moitié.
 * `bientot` : pendant la saison, on compte aussi ce qui sera debout avant qu'elle finisse.
 */
export function defense(monde, o, but, bandes = [], bientot = false) {
  const pres = (c) => (ecart(monde, c, but) <= PRES_DU_BUT ? 1 : 0.5);
  const parts = [{ nom: 'habitants', n: Math.max(2, Math.round(peuple(o) * VEILLEURS)) }];
  const plus = (nom, n) => { if (n > 0) parts.push({ nom, n: Math.round(n) }); };
  plus('gardes', bandes.filter((b) => b.a === 'garde').reduce((s, b) => s + peuple(o) * 0.1 * pres(b.c), 0));
  plus('guerriers', guerriersAuCamp(o));
  let protege = false;
  for (const [type, nom, force] of [['palissade', 'palissade', FORCE_PALISSADE], ['tour', 'tour de guet', FORCE_TOUR]]) {
    plus(nom, (o.village?.batiments ?? []).filter((b) => b.type === type && b.reste <= (bientot ? 1 : 0) && b.abime == null).reduce((s, b) => { if (type === 'palissade' && pres(b.c) === 1) protege = true; return s + force * pres(b.c); }, 0));
  }
  if (dansLesMurs(monde, o, but, bientot)) { plus('rempart', DEFENSE_REMPART); protege = true; }
  plus('brigands amis', aideBrigands(monde, o));
  if (debout(o, 'porte')) plus('porte des gardiens', PORTE);
  plus('alliées', monde.tribus.filter((p) => !p.disparue && p.village?.renforts?.some((x) => x.o === o.id)).reduce((s, p) => s + peuple(p) * 0.1, 0));
  const places = placer(monde, o, but, parts); // tenir, tendre une embuscade ou sortir (tactiques.js)
  return { total: places.reduce((s, p) => s + p.n, 0), parts: places, protege: protege && tactiqueDe(o) !== 2 };
}
/** Ce qui arriverait si la bande arrivait maintenant : 'repousses', 'vivres' ou 'degats'. */
export const issue = (gens, force) => (force >= gens ? 'repousses' : force >= 0.7 * gens ? 'vivres' : 'degats');
/** Le bâtiment que l'on abîmerait à cet endroit : aucun s'il n'y a rien de fragile, ou si une palissade le protège. */
export function exposee(monde, o, but, bientot = false) {
  if (o.village.batiments.some((b) => b.type === 'palissade' && b.reste <= (bientot ? 1 : 0) && b.abime == null && ecart(monde, b.c, but) <= 3)) return null;
  if (dansLesMurs(monde, o, but, bientot)) return null;
  return o.village.batiments.find((b) => b.c === but && FRAGILES.has(b.type) && fini(b) && b.abime == null) ?? null;
}
/** Ce que la bande vise : le bâtiment le plus proche du lieu disputé (ou de chez eux), sinon le camp. */
function viser(monde, t, o) {
  const co = caseCamp(monde, o);
  const d = differend(monde, t, o);
  return viserDepuis(monde, o, d?.c >= 0 && ecart(monde, d.c, co) <= 14 ? d.c : caseCamp(monde, t));
}
export function viserDepuis(monde, o, depuis) {
  const co = caseCamp(monde, o);
  let but = co;
  let dMin = Infinity;
  for (const b of o.village.batiments) {
    if (!FRAGILES.has(b.type) || !fini(b) || b.abime != null || ecart(monde, b.c, co) > 9) continue;
    const x = ecart(monde, b.c, depuis);
    if (x < dMin) { dMin = x; but = b.c; }
  }
  return but;
}
/** Le chemin de la bande, à pied si possible ; sinon tout droit, en barque. */
export function cheminBande(monde, a, b) {
  const p = chemins(monde, a, 90, (x, y, km) => (monde.ocean[y] || monde.lacId[y] >= 0 ? Infinity : km * (1 + (monde.riviere[y] ? 2 : 0) + Math.min(2, monde.pente[y] * 4))), [b]);
  const r = [];
  if (p.cout.has(b)) for (let x = b; x !== undefined; x = p.prec.get(x)) r.push(x);
  else {
    const n = Math.max(1, Math.round(ecart(monde, a, b)));
    for (let i = n; i >= 0; i--) r.push(Math.round(((a / monde.N) | 0) + ((((b / monde.N) | 0) - ((a / monde.N) | 0)) * i) / n) * monde.N + Math.round((a % monde.N) + (((b % monde.N) - (a % monde.N)) * i) / n));
  }
  return r.reverse();
}
/** Une case du chemin à `km` du but : là où l'on voit les guetteurs ou la bande. */
function poste(monde, route, but, km) {
  const l = route.filter((c) => ecart(monde, c, but) >= km);
  const terre = l.filter((c) => !mouille(monde, c));
  return terre.at(-1) ?? l.at(-1) ?? route[0];
}
/** Une tribu voisine envoie ses guetteurs chez `o` : on les verra la saison prochaine. */
export function guetter(monde, t, o, n) {
  const but = viser(monde, t, o);
  t.village.guet = { o: monde.tribus.indexOf(o), tour: monde.survie.tour, n, but, c: poste(monde, cheminBande(monde, caseCamp(monde, t), but), caseCamp(monde, o), 7.5) };
}

/** Le calme obligé : le début de la partie, et les mois qui suivent une attaque. */
export function enRepit(monde, t, o) {
  const tour = monde.survie.tour;
  if (o.joueur && monde.fleau) return true; // un seul danger à la fois : on n'attaque pas un peuple que l'eau ou le feu menace
  return tour < monde.conflits + (avecDangers(monde) ? GRACE_DANGERS : GRACE) || tour < (differend(monde, t, o)?.repit ?? 0) || tour < (o.village?.repit ?? 0);
}
/** Une voisine a-t-elle envie d'en découdre avec `o` ? (Elle seule décide ainsi : le joueur, lui, choisit.) */
export function veutGuetter(monde, t, o) {
  if (!o.village || o.disparue || soumise(t, o) || allies(t, o) || enPaix(monde, t, o) || !rencontree(t, o) || t.population < 18 || enRepit(monde, t, o)) return false;
  if (ecart(monde, caseCamp(monde, t), caseCamp(monde, o)) > PORTEE_RAID) return false;
  // Une seule menace à la fois sur un village.
  const k = monde.tribus.indexOf(o);
  if (monde.tribus.some((x) => !x.disparue && (x.village?.raid?.o === k || x.village?.guet?.o === k)) || (avecBrigands(monde) && monde.bande?.cible === k)) return false;
  return rage(monde, t, o) >= SEUIL_GUET;
}
/** Une tribu affamée regarde du côté des réserves d'une voisine : un présent suffit souvent à l'en détourner. */
export function affamer(monde, t, o) {
  ouvrir(monde, t, o).faim[t.id] = 65;
}
/** `t` peut-elle se mettre à envier `o` ? Pas une amie, ni une alliée, ni une tribu lointaine. */
export const peutEnvier = (monde, t, o) => !t.disparue && Boolean(t.village) && !t.village.guet && !t.village.raid && t.population >= 18 && rencontree(t, o) && !allies(t, o) && !enPaix(monde, t, o)
  && conf(t, o) < 2 * (envieDe(monde, o) - SEUIL_GUET) && ecart(monde, caseCamp(monde, t), caseCamp(monde, o)) <= PORTEE_RAID && !enRepit(monde, t, o);
/** Plus une tribu grandit, plus on l'envie : l'amitié ne suffit plus toujours, il faut un pacte, des présents ou des guerriers. */
const envieDe = (monde, o) => ENVIE + (avecGuerre(monde) ? 5 * Math.min(4, o.village.age) : 0);
/** Nos réserves lui font envie : ses guetteurs viendront dès la saison prochaine, si rien ne l'apaise. */
export function envier(monde, t, o) {
  ouvrir(monde, t, o).envie = { de: t.id, n: envieDe(monde, o), tour: monde.survie.tour };
}
/** Les guetteurs sont repartis, ou la bande est rentrée : on n'y pense plus. */
export function oublierEnvie(monde, t, o) {
  const d = differend(monde, t, o);
  if (envie(d, t)) delete d.envie;
}
/** Des gardes ou une tour de guet de `o` surveillent-ils ce lieu ? */
export const surveille = (monde, o, c) => c >= 0 && ((o.village.gardes ?? []).some((x) => ecart(monde, x, c) <= PRES_DU_BUT)
  || o.village.batiments.some((b) => b.type === 'tour' && fini(b) && b.abime == null && ecart(monde, b.c, c) <= PRES_DU_BUT));
/** `t` laisse-t-elle `o` tranquille ? `finie` : la saison a déjà changé sa confiance ; sinon on compte ce qu'elle va y changer. */
export const renonce = (monde, t, o, finie = false) => o.disparue || !o.village || soumise(t, o) || allies(t, o) || enPaix(monde, t, o) || differend(monde, t, o)?.paix?.tour === monde.survie.tour || (avecBrigands(monde) ? (finie ? conf(t, o) : prevue(monde, t, o)) > MEFIANCE : rage(monde, t, o) - gestesRecus(monde, t, o) < SEUIL_RETOUR);

/** Pourquoi on ne peut pas aller prendre des vivres chez `o`, ou null. Sans `n` : pour la cible seulement ; 0 : rappeler la bande. */
export function raisonRaid(monde, t, o, n = null) {
  const v = t.village;
  if (!avecConflits(monde) || !o || o === t || o.disparue) return 'Personne à attaquer.';
  if (n === 0) return v.raid && monde.tribus[v.raid.o] === o ? null : 'Aucune bande n’est partie.';
  if (!rencontree(t, o)) return 'On ne les a jamais rencontrés.';
  if (!o.village) return 'Ils sont encore nomades et n’ont rien à prendre.';
  if (allies(t, o)) return 'On n’attaque pas une alliée. Il faudrait d’abord rompre le pacte.';
  if (soumise(t, o)) return 'Elle nous paie déjà un tribut.';
  if (v.raid) return 'Une bande est déjà partie.';
  if (v.rappel?.tour === monde.survie.tour) return 'La bande vient de rentrer.';
  if (ecart(monde, caseCamp(monde, t), caseCamp(monde, o)) > PORTEE_RAID) return 'Ils vivent trop loin.';
  if (t.population < 18) return 'Nous sommes trop peu nombreux.';
  return n != null && brasPris(v) + 0.1 * n > 0.55 ? 'Il ne resterait plus assez de bras pour la récolte.' : null;
}
/** Les bras partis au loin, en part de la tribu. */
export const brasEnArmes = (v) => 0.1 * ((v.raid?.n ?? 0) + (v.renforts?.length ?? 0) + (v.coup?.n ?? 0));
const brasPris = (v) => brasEnArmes(v) + 0.1 * v.batiments.filter((b) => b.type === 'eclaireur' || (b.actif && v.age < AGE_LIBRE)).length; // au village, les ateliers se vident d'eux-mêmes

// ── Les pactes ──────────────────────────────────────────────────────────────
export const coutPacte = (t) => ({ bois: 6 + 2 * t.village.age, vivres: Math.ceil(t.population * 0.25) });
/** Pourquoi on ne peut pas sceller un pacte avec `o`, ou null. */
export function raisonPacte(monde, t, o) {
  if (!avecConflits(monde) || !o || o === t || o.disparue) return 'Personne avec qui s’allier.';
  if (allies(t, o)) return 'Nous sommes déjà alliés.';
  if (!rencontree(t, o)) return 'On ne les a jamais rencontrés.';
  if (!o.village) return 'Ils sont encore nomades.';
  if (t.village.age < 1) return 'Il faut d’abord devenir un hameau.';
  if (soumise(t, o)) return 'Rendons-lui d’abord sa liberté.';
  if (ecart(monde, caseCamp(monde, t), caseCamp(monde, o)) > PORTEE_RAID) return 'Ils vivent trop loin.';
  if (t.village.ruptures?.some((r) => r.o === o.id && monde.survie.tour - r.tour < 12) || o.village.ruptures?.some((r) => r.o === t.id && monde.survie.tour - r.tour < 12)) return 'On n’oublie pas si vite un pacte rompu.';
  if (alliees(monde, t).length >= MAX_PACTES) return `Pas plus de ${MAX_PACTES} pactes à la fois.`;
  if (alliees(monde, o).length >= MAX_PACTES) return 'Ils ont déjà leurs alliées.';
  if (o.village.raid && monde.tribus[o.village.raid.o] === t) return 'Leur bande est en marche : il est trop tard.';
  if (t.village.raid && monde.tribus[t.village.raid.o] === o) return 'Notre bande est en marche contre eux.';
  if ((differend(monde, t, o)?.colere[o.id] ?? 0) >= 40) return 'Ils sont trop en colère : réglons d’abord la dispute.';
  if (conf(o, t) < CONFIANCE_PACTE) return `Ils ne nous font pas encore assez confiance (${Math.max(0, conf(o, t))} sur ${CONFIANCE_PACTE}) : échangeons avec eux.`;
  const prix = coutPacte(t);
  if (t.village.bois < prix.bois) return `Il manque ${prix.bois - t.village.bois} de bois pour la fête.`;
  if (t.vivres < prix.vivres) return `Il manque ${Math.ceil(prix.vivres - t.vivres)} de vivres pour la fête.`;
  return null;
}
/** Pourquoi on ne peut pas envoyer des gardes chez l'alliée `o` (v = 1) ou les rappeler (v = 0), ou null. */
export function raisonRenfort(monde, t, o, v = 1) {
  const brigands = o && o !== t && avecBrigands(monde) && monde.bande && monde.tribus[monde.bande.cible] === o; // contre eux, on aide qui l'on veut
  if (!avecConflits(monde) || !o || o.disparue || !(allies(t, o) || (brigands && rencontree(t, o)) || (!v && t.village.renforts?.some((x) => x.o === o.id)))) return 'Ce n’est pas une alliée.';
  const y = t.village.renforts?.some((x) => x.o === o.id);
  if (!v) return y ? null : 'Aucun garde n’est parti.';
  if (y) return 'Nos gardes y sont déjà.';
  if (brigands && ecart(monde, caseCamp(monde, t), caseCamp(monde, o)) > PORTEE_RAID) return 'Ils vivent trop loin.';
  if (!brigands && !menacesSur(monde, o).length) return 'Personne ne la menace.';
  return brasPris(t.village) + 0.1 > 0.55 ? 'Il ne resterait plus assez de bras pour la récolte.' : null;
}

// ── Les actions : appliquées, annulables pendant la saison ──────────────────
/** Pour les actions c, s, q, x et w de village.js. Rien d'autre que ce que `annulerConflit` sait défaire. */
export function appliquerConflit(monde, t, a) {
  const v = t.village;
  const o = monde.tribus[a.o];
  const tour = monde.survie.tour;
  if (a.k === 'c') {
    if (raisonCeder(monde, t, o, a.v)) return false;
    if (a.v) { const d = differend(monde, t, o); (v.cedes ??= []).push({ o: o.id, c: d.c, cause: d.cause, tour }); }
    else for (const z of v.cedes) if (z.o === o.id && z.tour < tour) z.repris = tour;
    return true;
  }
  if (a.k === 's') {
    if (raisonPacte(monde, t, o)) return false;
    const prix = coutPacte(t);
    v.bois -= prix.bois;
    t.vivres -= prix.vivres;
    (v.pactes ??= {})[o.id] = { tour, prix };
    (o.village.pactes ??= {})[t.id] = { tour };
    return true;
  }
  if (a.k === 'q') {
    if (!allies(t, o) || v.pactes[o.id].tour === tour) return false;
    (v.ruptures ??= []).push({ o: o.id, tour, pactes: [v.pactes[o.id], o.village.pactes[t.id]] });
    delete v.pactes[o.id];
    delete o.village.pactes[t.id];
    return true;
  }
  if (a.k === 'x') {
    if (raisonRaid(monde, t, o, a.n)) return false;
    if (!a.n) { v.rappel = { tour, raid: v.raid }; v.raid = null; return true; }
    const but = viser(monde, t, o);
    const route = cheminBande(monde, caseCamp(monde, t), but);
    v.raid = { o: a.o, n: a.n, tour, but, route, c: route[Math.min(route.length - 1, Math.floor(route.length * 0.55))] };
    return true;
  }
  if (a.k === 'w') {
    if (raisonRenfort(monde, t, o, a.v)) return false;
    if (a.v) (v.renforts ??= []).push({ o: o.id, tour });
    else { const i = v.renforts.findIndex((x) => x.o === o.id); (v.rappeles ??= []).push({ i, tour, x: v.renforts.splice(i, 1)[0] }); }
    return true;
  }
  return false;
}
export function annulerConflit(monde, t, a) {
  const v = t.village;
  const o = monde.tribus[a.o];
  const tour = monde.survie.tour;
  if (a.k === 'c') {
    if (a.v) { const i = (v.cedes ?? []).findLastIndex((z) => z.o === o.id && z.tour === tour); if (i >= 0) v.cedes.splice(i, 1); }
    else for (const z of v.cedes) if (z.o === o.id && z.repris === tour) delete z.repris;
  } else if (a.k === 's') {
    const p = v.pactes?.[o.id];
    if (p?.tour !== tour) return;
    v.bois += p.prix.bois;
    t.vivres += p.prix.vivres;
    delete v.pactes[o.id];
    delete o.village.pactes[t.id];
  } else if (a.k === 'q') {
    const i = (v.ruptures ?? []).findLastIndex((r) => r.o === o.id && r.tour === tour);
    if (i < 0) return;
    const [r] = v.ruptures.splice(i, 1);
    v.pactes[o.id] = r.pactes[0];
    o.village.pactes[t.id] = r.pactes[1];
  } else if (a.k === 'x') {
    if (a.n) v.raid = null;
    else if (v.rappel?.tour === tour) { v.raid = v.rappel.raid; v.rappel = null; }
  } else if (a.k === 'w') {
    if (a.v) { const i = (v.renforts ?? []).findLastIndex((x) => x.o === o.id && x.tour === tour); if (i >= 0) v.renforts.splice(i, 1); }
    else { const i = (v.rappeles ?? []).findLastIndex((x) => x.x.o === o.id && x.tour === tour); if (i >= 0) { const [r] = v.rappeles.splice(i, 1); v.renforts.splice(r.i, 0, r.x); } }
  }
}

// ── La fin de la saison ─────────────────────────────────────────────────────
export const CEDER = 14;                    // ce que vaut un lieu cédé, en confiance (confiance.js)
const RESPECT = 6;                   // … et ce que gagne une tribu qui repousse une bande
const PERTE_RENOM_ATTAQUE = 6;
const PERTE_RENOM_RUPTURE = 8;
/** Après la saison : les pactes se scellent ou se rompent, les bandes arrivent, les colères montent et retombent. */
export function apresConflits(monde, saison, bilans) {
  const tour = monde.survie.tour - 1; // la saison qui vient de finir
  if (!monde.differends) return;
  const B = new Map(bilans.map((b) => [b.tribu.id, b]));
  const villages = monde.tribus.filter((t) => !t.disparue && t.village);
  const joueur = villages.find((t) => t.joueur) ?? null;
  const quand = `${SAISONS[tour % 4]}, an ${Math.floor(tour / 4) + 1}`;
  const dire = (t, titre, texte, plus = {}) => {
    B.get(t.id)?.village?.evts.push({ genre: 'autres', titre, texte, ...plus });
    t.journal?.push({ tour, quand, texte: `${titre} : ${texte}`, type: plus.danger ? 'perte' : 'autres' });
  };
  const souvenir = (t, o, texte, valeur) => { t.souvenirs?.push({ tour, autre: o.id, texte, valeur }); };
  const moral = (t, n) => { t.moral = borne(t.moral + n, 0, 100); };
  const renom = (t, n) => { if (t.joueur) t.village.renom = Math.max(0, (t.village.renom ?? 0) + n); };
  /** Ce que le joueur entend dire de deux autres tribus, s'il en connaît au moins une. */
  const rumeur = (t, o, titre, texte) => { if (joueur && t !== joueur && o !== joueur && (rencontree(joueur, t) || rencontree(joueur, o))) dire(joueur, titre, texte); };
  const parId = (id) => monde.tribus.find((x) => x.id === id);

  // On oublie les tribus disparues ou fondues dans une autre.
  monde.differends = monde.differends.filter((d) => !parId(d.a)?.disparue && !parId(d.b)?.disparue);
  for (const t of villages) {
    const v = t.village;
    for (const id of Object.keys(v.pactes ?? {})) if (parId(id)?.disparue) delete v.pactes[id];
    if (v.raid && (monde.tribus[v.raid.o].disparue || !monde.tribus[v.raid.o].village)) v.raid = null;
    if (v.guet && monde.tribus[v.guet.o].disparue) v.guet = null;
  }

  // 1. Ce que chacun a décidé pendant la saison.
  for (const t of villages) {
    const v = t.village;
    for (const z of v.cedes ?? []) {
      const o = parId(z.o);
      if (z.tour === tour) {
        apaiser(monde, t, o, 40);
        lier(o, t, avecBrigands(monde) ? CEDER : 6);
        dire(t, 'Un lieu cédé', `On n’y récolte plus : ${la(o)} l’a pour elle, et sa colère retombe.`);
        if (o.joueur) dire(o, 'Ils nous laissent la place', `${La(t)} nous cède ${CAUSES[z.cause].lieu}.`);
      } else if (z.repris === tour) {
        ouvrir(monde, t, o).colere[o.id] = borne(ouvrir(monde, t, o).colere[o.id] + 25, 0, 100);
        lier(o, t, -8);
        dire(t, 'Un lieu repris', `Nos gens y retournent. ${La(o)} le prend mal.`);
      }
    }
    if (v.cedes) v.cedes = v.cedes.filter((z) => z.repris == null);
    for (const o of villages) {
      if (v.pactes?.[o.id]?.tour !== tour || !v.pactes[o.id].prix) continue;
      lier(t, o, 12);
      lier(o, t, 12);
      apaiser(monde, t, o, 100);
      apaiser(monde, o, t, 100);
      moral(t, 5);
      moral(o, 5);
      renom(t, 5);
      renom(o, 5);
      dire(t, 'Un pacte', `On a dansé toute la nuit avec ${la(o)}. On s’aidera aux champs et face aux bandes, et leurs chemins nous sont ouverts.`, { genre: 'pacte', grande: true });
      dire(o, 'Un pacte', `${La(t)} est venue faire la fête : nous voilà alliés.`, { genre: 'pacte', grande: true });
      souvenir(o, t, 'Nous avons scellé un pacte autour du feu.', 12);
      rumeur(t, o, 'Un pacte chez les voisins', `${La(t)} et ${la(o)} se sont alliées.`);
    }
    for (const r of v.ruptures ?? []) {
      if (r.tour !== tour) continue;
      const o = parId(r.o);
      lier(t, o, -15);
      lier(o, t, -35);
      for (const x of villages) if (x !== t && x !== o && rencontree(x, t)) lier(x, t, -5);
      renom(t, -PERTE_RENOM_RUPTURE);
      souvenir(o, t, 'Ils ont rompu notre pacte.', -35);
      dire(t, 'Un pacte rompu', `${La(o)} ne nous le pardonnera pas de sitôt, et les autres l’ont su : −${PERTE_RENOM_RUPTURE} de renom.`, { danger: true });
      if (o.joueur) dire(o, 'Un pacte rompu', `${La(t)} nous tourne le dos.`, { danger: true });
    }
    if (v.ruptures) v.ruptures = v.ruptures.filter((r) => tour - r.tour < 12);
    v.rappel = null;
    delete v.rappeles;
    v.gardes = (B.get(t.id)?.bandes ?? []).filter((b) => b.a === 'garde').map((b) => b.c);
  }

  // 2. Les bandes parties la saison d'avant arrivent.
  for (const t of villages) {
    const raid = t.village.raid;
    if (!raid || raid.tour >= tour) continue;
    t.village.raid = null;
    const o = monde.tribus[raid.o];
    const d = ouvrir(monde, t, o);
    // On les a calmés en chemin (le joueur, lui, rappelle sa bande lui-même).
    if (!t.joueur && renonce(monde, t, o, true)) {
      d.repit = tour + REPIT;
      o.village.repit = tour + 3;
      if (envie(d, t)) delete d.envie;
      if (o.joueur) dire(o, 'Ils font demi-tour', `La bande de ${la(t)} est rentrée chez elle : sa colère est retombée.`);
      continue;
    }
    const gens = gensRaid(monde, t, raid.n);
    const tenue = defense(monde, o, raid.but, B.get(o.id)?.bandes);
    const force = tenue.total;
    const guerre = avecGuerre(monde);
    const fin = guerre && seMetALAbri(monde, o, tour) ? 'abri' : issue(gens, force);
    // Un combat coûte des vies, des deux côtés (voir guerriers.js).
    const prix = guerre ? prixDuCombat(monde, t, o, gens, force, fin, tenue.protege) : null;
    const deuil = (n, m, eux) => (!prix || fin === 'abri' ? '' : n ? ` ${n} des nôtres ${n > 1 ? 'sont morts' : 'est mort'}${m ? `, ${m} ${m > 1 ? 'sont blessés' : 'est blessé'}` : ''}.${eux ? ` Eux en perdent ${eux}.` : ''}` : `${m ? ` ${m} blessé${m > 1 ? 's' : ''} chez nous, aucun mort.` : ' Aucun des nôtres n’est tombé.'}${eux ? ` Eux en perdent ${eux}.` : ''}`);
    const deuilO = prix ? deuil(prix.nous, prix.blessesNous, prix.eux) : '';
    const deuilT = prix ? deuil(prix.eux, prix.blessesEux, prix.nous) : '';
    if (prix) {
      porterLeDeuil(monde, o, prix.nous, prix.blessesNous, tour);
      porterLeDeuil(monde, t, prix.eux, prix.blessesEux, tour);
      endurcir(o, 1, fin === 'repousses' ? 2 : fin === 'abri' ? 0 : -2, fin === 'repousses' ? `${La(t)} repoussée` : `Débordés par ${la(t)}`, tour);
      endurcir(t, 1, fin === 'repousses' ? -2 : 1, fin === 'repousses' ? `Repoussés par ${la(o)}` : `Une victoire sur ${la(o)}`, tour);
      for (const x of [o, t]) x.village.corps.guerre.actif = tour;
      if (o.joueur || t.joueur) B.get((o.joueur ? o : t).id).guerre = { ...prix, defend: Boolean(o.joueur), fin };
    }
    const cible = exposee(monde, o, raid.but);
    noterFait(monde, { genre: 'raid', a: t.id, b: o.id, pris: fin !== 'repousses' });
    d.repit = tour + 1 + REPIT + (prix && prix.eux >= 2 ? 4 : 0); // de lourdes pertes les calment pour longtemps
    o.village.repit = tour + 1 + REPIT_VICTIME;
    if (fin === 'repousses') {
      d.colere[t.id] = Math.min(d.colere[t.id], 18);
      delete d.faim[t.id];
      if (envie(d, t)) delete d.envie;
      moral(o, 3);
      moral(t, -4);
      renom(o, 3);
      lier(o, t, -8);
      if (avecBrigands(monde)) lier(t, o, RESPECT); // on respecte ceux qui tiennent bon
      dire(o, 'Repoussés !', `La bande de ${la(t)} est repartie les mains vides. Ils étaient ${gens}, nous tenions ${force}.${deuilO}${recompenser(o, gens, tour)}`, { genre: 'defense' });
      dire(t, 'Les mains vides', `${La(o)} nous attendait : nous étions ${gens}, elle tenait ${force}.${deuilT}`, { danger: true });
      souvenir(o, t, 'Ils ont marché contre nous, et nous les avons repoussés.', -8);
      rumeur(t, o, 'Une bande repoussée', `${La(o)} a tenu tête à ${la(t)}.`);
    } else {
      const pris = Math.round(Math.min(o.vivres * (fin === 'degats' || fin === 'abri' ? 0.3 : 0.18), gens * (fin === 'degats' || fin === 'abri' ? 2 : 1.2)));
      o.vivres -= pris;
      t.vivres += pris;
      moral(o, fin === 'degats' ? -6 : fin === 'abri' ? -2 : -3);
      d.colere[t.id] = Math.min(d.colere[t.id], 10);
      delete d.faim[t.id];
      if (envie(d, t)) delete d.envie;
      d.colere[o.id] = borne(d.colere[o.id] + 35, 0, 100);
      if (d.c < 0) { d.cause = 'tort'; d.de = t.id; }
      lier(o, t, -25);
      lier(t, o, -4);
      const casse = fin === 'degats' && cible;
      if (casse) {
        cible.abime = tour;
        if (cible.actif) { cible.actif = false; cible.reprend = true; }
      }
      if (pris) B.get(o.id)?.village?.gains.push({ c: raid.but, n: -pris, a: 'perte' });
      dire(o, 'Des pillards', `${La(t)} ${pris ? `a pris ${pris} vivres` : 'n’a rien trouvé à prendre'}. ${fin === 'abri' ? 'Tout le monde était à l’abri : personne n’est blessé.' : `Ils étaient ${gens}, nous tenions ${force}.${deuilO}`}${casse ? ' Un bâtiment est abîmé : touche-le pour le réparer.' : ''}`, { danger: true });
      dire(t, 'La bande est rentrée', `${pris ? `Elle rapporte ${pris} vivres` : 'Elle revient sans rien'} de chez ${la(o)}.${t.joueur ? ` Les autres tribus se méfient : −${PERTE_RENOM_ATTAQUE} de renom.` : ''}${deuilT}`);
      souvenir(o, t, `Ils nous ont pris ${pris} vivres.`, -25);
      rumeur(t, o, 'Un pillage', `${La(t)} a pris des vivres à ${la(o)}.`);
    }
    if (t.joueur) renom(t, -PERTE_RENOM_ATTAQUE);
    for (const x of villages) if (x !== t && x !== o && rencontree(x, t) && rencontree(x, o)) lier(x, t, allies(x, o) ? -15 : -4);
    // Les alliées de la tribu attaquée : on se souvient de qui est venu.
    for (const p of alliees(monde, o)) {
      if (p === t || !p.village) continue;
      if (p.village.renforts?.some((x) => x.o === o.id)) {
        lier(o, p, 10);
        souvenir(o, p, 'Leurs gardes sont venus à notre secours.', 10);
        dire(p, 'Nos gardes rentrent', `${La(o)} n’oubliera pas notre aide.`);
      } else {
        lier(o, p, -14);
        souvenir(o, p, 'Nous les avons attendus en vain.', -14);
        if (p.joueur) dire(p, 'Une alliée déçue', `${La(o)} a été attaquée et a attendu nos gardes.`, { danger: true });
      }
    }
  }

  // 3. Les gardes prêtés rentrent quand le danger est passé.
  for (const t of villages) {
    if (!t.village.renforts?.length) continue;
    t.village.renforts = t.village.renforts.filter((x) => {
      const o = parId(x.o);
      const k = monde.tribus.indexOf(o);
      return allies(t, o) && !o.disparue && villages.some((y) => y.village.raid?.o === k || y.village.guet?.o === k);
    });
  }

  // 4. Une alliée qui n'a plus confiance s'en va ; les autres pactes se renforcent.
  for (const t of villages) {
    for (const o of alliees(monde, t)) {
      if (t.joueur || conf(t, o) >= 8) { if (t.id < o.id) { lier(t, o, 1); lier(o, t, 1); } continue; }
      delete t.village.pactes[o.id];
      delete o.village.pactes[t.id];
      (t.village.ruptures ??= []).push({ o: o.id, tour: tour - 6, pactes: [] });
      dire(o, 'Un pacte se défait', `${La(t)} ne nous fait plus confiance : elle reprend sa parole.`, { danger: true });
    }
  }

  // 5. Les colères montent là où l'on se gêne, et retombent ailleurs.
  for (let i = 0; i < villages.length; i++) {
    for (let j = i + 1; j < villages.length; j++) {
      const paire = [villages[i], villages[j]];
      const [t, o] = paire;
      if (!rencontree(t, o) || ecart(monde, caseCamp(monde, t), caseCamp(monde, o)) > 60) continue;
      let pire = null;
      let somme = 0;
      for (const [x, y] of [[t, o], [o, t]]) {
        const l = empietements(monde, x, y, B.get(x.id)?.bandes, tour);
        if (!l.length) continue;
        const gene = Math.min(14, l.reduce((s, e) => s + e.poids, 0));
        somme += gene;
        const parCause = {};
        for (const e of l) parCause[e.cause] = (parCause[e.cause] ?? 0) + e.poids;
        const cause = Object.keys(parCause).reduce((p, q) => (parCause[q] > parCause[p] ? q : p));
        const cy = caseCamp(monde, y);
        const c = l.filter((e) => e.cause === cause).reduce((p, q) => (ecart(monde, q.c, cy) < ecart(monde, p.c, cy) ? q : p)).c;
        if (!pire || gene > pire.gene) pire = { gene, cause, c, de: x };
        const d = ouvrir(monde, x, y);
        // La confiance freine la colère ; un pacte l'éteint presque ; ceux qui empiètent se croient dans leur droit.
        const treve = d.paix && tour < d.paix.tour + REPIT ? 0.4 : 1; // réconciliées depuis peu (voir diplomatie.js)
        for (const [z, w, part] of [[y, x, 1], [x, y, 0.35]]) {
          const frein = borne(1.05 - conf(z, w) / 160, 0.35, 1.3) * (allies(z, w) || enPaix(monde, z, w) ? 0.2 : 1) * ((z.contacts?.[w.id]?.parente ?? 0) >= 1 ? 0.7 : 1);
          d.colere[z.id] = borne(d.colere[z.id] + gene * part * frein * treve, 0, 100);
        }
      }
      const d = differend(monde, t, o);
      if (!d) continue;
      const avant = Math.max(d.colere[t.id], d.colere[o.id]);
      if (pire) {
        // La zone change de place seulement quand la gêne se déplace pour de bon.
        if (d.de !== pire.de.id || d.cause !== pire.cause || d.c < 0 || ecart(monde, d.c, pire.c) > RAYON_DISPUTE) { d.c = pire.c; d.cause = pire.cause; d.de = pire.de.id; }
        d.vu = tour;
      } else {
        for (const x of paire) d.colere[x.id] = Math.max(0, d.colere[x.id] - 4);
        if (tour - d.vu > 3) d.c = -1;
      }
      for (const x of paire) if (d.faim[x.id] && x.vivres > x.population * 0.5) delete d.faim[x.id];
      if (d.envie && tour - d.envie.tour >= DUREE_ENVIE) delete d.envie;
      // Une dispute qui dure use la confiance.
      if (somme && avant >= 30 && !avecBrigands(monde)) for (const [x, y] of [[t, o], [o, t]]) if (d.colere[x.id] >= 30) lier(x, y, -d.colere[x.id] / 15);
      if (joueur && (t === joueur || o === joueur)) annoncerDispute(monde, joueur, t === joueur ? o : t, d, dire);
    }
  }
  monde.differends = monde.differends.filter((d) => Math.max(d.colere[d.a], d.colere[d.b]) > 0 || d.faim[d.a] || d.faim[d.b] || d.envie || d.repit > tour
    || (avecBrigands(monde) && [[d.a, d.b], [d.b, d.a]].some(([x, y]) => (parId(x)?.relations[y] ?? 0) <= MEFIANCE)));
}
/** On dit au joueur quand une dispute commence, puis quand elle devient grave : pas à chaque saison. */
function annoncerDispute(monde, j, o, d, dire) {
  const n = Math.max(d.colere[j.id], d.colere[o.id]);
  const palier = d.c < 0 ? 0 : n >= 40 ? 2 : n >= SEUIL_DISPUTE ? 1 : 0;
  if (palier > (d.dit ?? 0)) {
    const C = CAUSES[d.cause];
    const nous = d.de === j.id;
    if (palier === 1) dire(j, C.nom, `Avec ${la(o)} : ${nous ? C.nous : C.eux}. La zone est cerclée sur la carte.`, { genre: 'dispute', c: d.c });
    else dire(j, nous ? 'La colère monte' : 'Nos gens s’impatientent', `${nous ? `${La(o)} ne supporte plus que ${C.nous.replace(/^nous /, 'nous ')}.` : `On n’accepte plus que ${C.eux}.`} Touche la zone cerclée.`, { genre: 'dispute', danger: true, c: d.c });
    d.dit = palier;
  } else if (n < 8) d.dit = 0;
}

// ── Pour l'affichage et pour décider ────────────────────────────────────────
/** Une phrase sur ce qui menace, selon ce que l'on sait : sans tour de guet, on ne compte pas les guetteurs. */
export function direMenace(monde, t, m, bandes) {
  const f = defense(monde, t, m.but, bandes, true);
  const tourDeGuet = t.village.batiments.some((b) => b.type === 'tour' && fini(b) && b.abime == null);
  const sait = m.etape === 'marche' || tourDeGuet;
  return { force: f, sait, gens: m.gens, issue: issue(m.gens, f.total), casse: Boolean(exposee(monde, t, m.but, true)), bandes: deBandes(m.n) };
}
/**
 * Ce que l'on peut attendre de `n` bandes envoyées chez `o` : `force`, ceux qui s'y trouvent ce soir ;
 * `garde`, ceux qu'ils seront en postant trois bandes, car ils nous voient venir une saison à l'avance.
 */
export function augure(monde, t, o, n) {
  const gens = gensRaid(monde, t, n);
  const but = viser(monde, t, o);
  const poste = (l) => defense(monde, o, but, l.map((c) => ({ a: 'garde', c }))).total;
  const force = poste(o.village.gardes ?? []);
  const garde = Math.max(force, poste([but, but, but]));
  return { gens, force, garde, issue: issue(gens, force), pire: issue(gens, garde) };
}
