// pont.js — Les vraies règles du jeu (js/), à portée de Godot. Godot dessine et reçoit les gestes ; tout ce qui se décide se décide ici.
// Aucune règle n'est réécrite : on appelle celles de js/, et l'on rend des textes, des nombres et des lieux prêts à montrer.
// Une partie est la même liste d'ordres que dans le jeu d'origine : les deux se rejouent l'une chez l'autre.
import { genererMonde, REGIONS, BIOMES, SAISONS } from './monde.js';
import { demarrerPartie, jouerSaison } from './partie.js';
import { nommerGens, porteurQuestion } from './gens.js';
import { effetsReponse } from './culture.js';
import {
  ACTIVITES, BANDES, NOMS_ACTIVITES, SEUIL_PISTE, SEUIL_SENTIER, coderBandes, decoderBandes, caseBandeValide, estRecolte, normaliser, placerBandes, prevoir, recolteBandes,
  repartitionConseillee, repartitionDe, reserveZone, validerBandes,
} from './survie.js';
import {
  AGES, BATIMENTS, GESTES, MAX_CHANTIER, OFFRES, TYPES, annulerAction, appliquerAction, batimentSur, capLibre, placesPossibles, raisonLieu, coderActions, coutBatiment, coutFete, coutReparer, decoderActions, direLot,
  distance, effetsVillage, estUnite, logement, meilleurChantier, moyenEchange, nomBatiment, objectifs, offreEchange, peutSArreter, porteeUnite, raisonAgrandir, raisonBatir, raisonEchange, raisonFete,
  raisonGeste, raisonReparer, rendementBande, rendementBateau, rendementChamp, seuilRenom, travaux,
} from './village.js';
import { bandesLibres } from './gouverner.js';
import { PRIORITES, estLibre, prioriteDe } from './emplois.js';
import { MAX_GARDES, defense, direMenace, menacesSur } from './conflits.js';
import { betesDe, betesVues, direBetes } from './dangers.js';
import { TACTIQUES, avecTactique, raisonTactique, tactiqueDe } from './tactiques.js';
import { brigandsVus, direBrigands } from './brigands.js';
import { CORPS, corpsDe, maxGroupes, prixGroupe, raisonCorps } from './guerriers.js';
import { NIVEAUX, avecRepaires, bandesQuilFaut, direAssaut, forceRepaire, prixRepaire, raisonRepaire } from './repaire.js';
import { fleauVu, meilleurPoste, sujetFleau } from './catastrophes.js';
import { disette, projeter } from './nourrir.js';
import { temperatureSaison } from './monde.js';
import { nomQuartier, QUARTIERS } from './quartiers.js';
import { panneauSaison, panneauTribu } from './panneau.js';
import { boisDeLaSaison, feuAVenir, signeDuTemps } from './almanach.js';
import { cielDeLaSaison } from './saisons.js';
import { EMPRISES, cellules, coeur, milieu } from './emprises.js';
import { creerTerrain, VEGETAUX, PAS, PAS_PLANTES, FIN } from './terrain.js';

const REGLES = ['bascule', 'batir', 'voisins', 'accueil', 'rencontres', 'engage', 'metiers', 'routes', 'conflits', 'diplomatie', 'ville', 'cites', 'dangers', 'guerre', 'brigands', 'catastrophes', 'buts', 'inventions', 'repaires', 'saisons', 'emprises'];
const CLE = 'strates:godot';
const CHANTIERS = { bois: 'Couper du bois', pierre: 'Tirer de la pierre' };
const TEINTES = { bois: 0xb98a55, pierre: 0xc9c4bb, chasse: 0xd9653b, cueillette: 0x8fbf4a, peche: 0x4fa3d9, garde: 0xc8402f }; // comme COULEUR_ACTIVITE, dans js/rendu.js
const TRAVAUX = { cueillette: 'Cueillir', chasse: 'Chasser', peche: 'Pêcher', bois: CHANTIERS.bois, pierre: CHANTIERS.pierre, garde: 'Monter la garde' };
const enPoste = (b) => Boolean(CHANTIERS[b.a]) || b.a === 'garde';
const signe = (x) => (Math.round(x) >= 0 ? `+${Math.round(x)}` : `−${Math.abs(Math.round(x))}`);
const pluriel = (n, un, des) => `${n} ${n > 1 ? des : un}`;
const arrondi = (x) => Math.round(x * 1000) / 1000;
const hacher = (a, b) => { let h = Math.imul(a, 374761393) + Math.imul(b, 668265263); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };

let monde = null;
let terrain = null;
let joueur = null;
let partie = null;                 // { graine, region, ordres }
let ordre = null;                  // { repartition, bandes, reponse }
let faits = [];                    // les actions de la saison, dans l'ordre
let memoire = [];                  // ce que « Annuler » reprend : l'état d'avant chaque geste
let nouvelles = [];
const saison = () => monde.survie.tour % 4;
const camp = (t = joueur) => t.position.y * monde.N + t.position.x;
const connait = (c) => Boolean(joueur.connu[c]);

// ── La partie ───────────────────────────────────────────────────────────────
const compacter = (o) => ({ d: -1, r: ACTIVITES.map((a) => Math.round(o.repartition[a] * 10)), q: o.reponse ?? -1, b: coderBandes(o.bandes), ...(o.actions.length ? { v: coderActions(o.actions) } : {}) });
const deplier = (o) => ({ destination: o.d >= 0 ? o.d : null, repartition: { chasse: o.r[0] / 10, cueillette: o.r[1] / 10, peche: o.r[2] / 10 }, reponse: o.q >= 0 ? o.q : null, bandes: decoderBandes(o.b), actions: decoderActions(o.v) });
const sauve = () => ({ graine: partie.graine, region: partie.region, ordres: partie.ordres, ...Object.fromEntries(REGLES.map((k) => [k, monde[k]])) });
function garder() { try { localStorage.setItem(CLE, JSON.stringify(sauve())); } catch { /* pas de place : la partie n'est pas gardée */ } }
function reprendre() { try { const p = JSON.parse(localStorage.getItem(CLE) ?? 'null'); return Number.isInteger(p?.graine) && Array.isArray(p.ordres) ? p : null; } catch { return null; } }

function jouer(o) {
  joueur = monde.tribus.find((t) => t.joueur);
  const vivant = joueur && !joueur.disparue;
  const bilans = jouerSaison(monde, vivant ? { [joueur.id]: o } : {});
  if (vivant) { joueur.repartition = { ...o.repartition }; joueur.bandesHier = o.bandes; }
  nommerGens(monde);
  joueur = monde.tribus.find((t) => t.joueur) ?? joueur;
  return bilans;
}
async function commencer(p, dire = () => {}) {
  const souffler = () => new Promise((r) => { setTimeout(r, 0); });
  const region = REGIONS[p.region] ? p.region : 'tempere';
  dire('Le pays se forme…');
  const m = await genererMonde(p.graine, { region, etape: souffler });
  for (const k of REGLES) m[k] = Number.isInteger(p[k]) ? p[k] : (p.ordres?.length ?? 0); // une règle née depuis : elle vaut à partir d'ici
  monde = m;
  demarrerPartie(m);
  nommerGens(m);
  partie = { graine: p.graine, region, ordres: [...(p.ordres ?? [])] };
  for (const [i, o] of partie.ordres.entries()) { if (i % 4 === 0) { dire(`Reprendre l’histoire · an ${i / 4 + 1}`); await souffler(); } jouer(deplier(o)); }
  joueur = m.tribus.find((t) => t.joueur);
  dire('On dessine la carte…');
  await souffler();
  terrain = creerTerrain(m);
  nouvelles = [];
  signatures = [];
  ouvrirSaison();
  garder();
}

// ── La saison qui s'ouvre : qui travaille où ────────────────────────────────
const conseillee = () => normaliser(repartitionConseillee(reserveZone(monde, monde.survie, camp(), saison())), joueur.mods?.minimum);
const danger = () => menacesSur(monde, joueur)[0]?.but ?? brigandsVus(monde, joueur)?.but ?? (betesVues(monde, joueur) ? camp() : null);
const gensSeuls = () => estLibre(joueur) && prioriteDe(joueur).id !== 'soi';
function ouvrirSaison() {
  faits = [];
  memoire = [];
  if (!joueur || joueur.disparue) return;
  const c0 = camp();
  const hier = (partie.ordres.length && joueur.bandesHier ? joueur.bandesHier : [{ a: 'bois', c: -1 }, { a: 'bois', c: -1 }]).filter(enPoste);
  ordre = { repartition: conseillee(), bandes: [], reponse: joueur.question?.conseil ?? null };
  if (gensSeuls()) formerSeules();
  else {
    const postes = [];
    for (const b of hier) {
      if (b.a === 'garde' && danger() == null) continue;
      postes.push({ a: b.a, c: caseBandeValide(monde, c0, b.c, b.a === 'garde' ? null : joueur) ? b.c : b.a === 'garde' ? c0 : meilleurChantier(monde, joueur, b.a, c0, postes.map((x) => x.c)) });
    }
    ordre.bandes = [...placerBandes(monde, monde.survie, joueur, c0, saison(), ordre.repartition, 0, BANDES - postes.length), ...postes];
    ordre.repartition = repartitionDe(ordre.bandes);
  }
  // Les bateaux et les éclaireurs que l'on a laissés libres reprennent la route.
  joueur.village.batiments.forEach((b, i) => { if (b.libre && estUnite(b) && !b.reste) partirLibre(i); });
  memoire = [];
}
function formerSeules() {
  const but = danger();
  ordre.bandes = bandesLibres(monde, joueur, camp(), saison(), { garde: but ?? camp(), danger: but != null });
  ordre.repartition = repartitionDe(ordre.bandes);
}
function partirLibre(i) {
  const c = capLibre(monde, joueur, i);
  if (c >= 0 && agir({ k: 'm', i, c })) return true;
  agir({ k: 'l', i, v: 0 });
  return false;
}
function agir(a) { if (!appliquerAction(monde, joueur, a)) return false; faits.push(a); return true; }
const retenir = () => memoire.push({ n: faits.length, bandes: ordre.bandes.map((b) => ({ ...b })), reponse: ordre.reponse });
function annuler() {
  const m = memoire.pop();
  if (!m) return;
  while (faits.length > m.n) annulerAction(monde, joueur, faits.pop());
  ordre.bandes = m.bandes;
  ordre.reponse = m.reponse;
  ordre.repartition = repartitionDe(ordre.bandes);
}

function prevision(bandes = ordre.bandes) {
  const e = effetsReponse(joueur, ordre.reponse, null);
  e.village = effetsVillage(monde, joueur, saison(), camp());
  e.gate = (e.gate ?? 1) * e.village.gate;
  const avant = joueur.saison;
  joueur.saison = e;
  try {
    const p = prevoir(monde, monde.survie, joueur, camp(), saison(), repartitionDe(bandes), 0, bandes);
    const apport = e.village.apport ?? 0;
    return { ...p, total: p.total + apport, apport, cout: e.cout ?? 0, gate: e.gate };
  } finally { joueur.saison = avant; }
}

// ── Les bandes : une de plus, une de moins ──────────────────────────────────
const nb = (a) => ordre.bandes.filter((b) => b.a === a).length;
/** La bande de récolte la moins utile, hors de l'activité `sauf`. */
function moinsUtile(sauf = null) {
  const { parBande } = prevision();
  let i = -1;
  ordre.bandes.forEach((b, k) => { if (estRecolte(b) && b.a !== sauf && nb(b.a) - 1 >= Math.round((joueur.mods?.minimum?.[b.a] ?? 0) * 10) && (i < 0 || parBande[k] < parBande[i])) i = k; });
  return i;
}
/** Le bois ou la pierre que rapportent les bandes de la saison. */
const gainDe = (a) => ordre.bandes.filter((b) => b.a === a).reduce((s, b) => s + Math.max(1, Math.round(rendementBande(monde, joueur, a, b.c))), 0);
const ranger = (l) => validerBandes(monde, monde.survie, joueur, camp(), saison(), l, 0);
function raisonBande(a, d) {
  if (d < 0) return nb(a) ? null : 'Personne.';
  if (CHANTIERS[a] && nb('bois') + nb('pierre') >= MAX_CHANTIER) return `Pas plus de ${MAX_CHANTIER} bandes au bois et à la pierre.`;
  if (a === 'garde' && nb('garde') >= MAX_GARDES) return `Pas plus de ${MAX_GARDES} bandes de gardes.`;
  if (!estRecolte({ a }) && ordre.bandes.filter(estRecolte).length <= 1) return 'Il faut garder des bras à la récolte.';
  return moinsUtile(a) < 0 ? 'Personne d’autre à envoyer.' : null;
}
function bande(a, d) {
  if (raisonBande(a, d)) return false;
  retenir();
  if (d > 0) {
    const i = moinsUtile(a);
    if (estRecolte({ a })) ordre.bandes = ranger(ordre.bandes.map((b, k) => (k === i ? { a, c: -1 } : b)));
    else ordre.bandes[i] = { a, c: a === 'garde' ? danger() ?? camp() : meilleurChantier(monde, joueur, a, camp(), ordre.bandes.filter((b) => CHANTIERS[b.a]).map((b) => b.c)) };
  } else {
    // Elle retourne là où elle rapporte le plus.
    const i = ordre.bandes.findLastIndex((b) => b.a === a);
    let mieux = null;
    for (const x of ACTIVITES) {
      if (x === a) continue;
      const l = ranger(ordre.bandes.map((b, k) => (k === i ? { a: x, c: -1 } : b)));
      const { total } = recolteBandes(monde, monde.survie, joueur, camp(), saison(), l, 0);
      if (!mieux || total > mieux.total) mieux = { total, l };
    }
    ordre.bandes = mieux.l;
  }
  ordre.repartition = repartitionDe(ordre.bandes);
  return true;
}

// ── Ce que l'on voit ────────────────────────────────────────────────────────
const lieu = (c, dessus = null) => { const [x, y] = [c % monde.N, (c / monde.N) | 0]; return [x + 0.5 - monde.N / 2, arrondi(dessus ?? terrain.surface(c)), y + 0.5 - monde.N / 2]; };
function cap(type, c) {
  const { N } = monde;
  const [x, y] = [c % N, (c / N) | 0];
  const eau = (px, py) => px >= 0 && py >= 0 && px < N && py < N && terrain.estEau(py * N + px);
  if (['hutte', 'reserve', 'cercle'].includes(type)) return hacher(c, 31) * 6.28;
  if (type === 'champ' || type === 'enclos') return Math.round(hacher(c, 31) * 4) * (Math.PI / 2);
  if (type === 'pont') { let m = null; for (let k = 0; k < 4; k++) { const a = (k * Math.PI) / 4; const n = [-2, -1, 1, 2].filter((d) => eau(Math.floor(x + 0.5 + Math.cos(a) * d), Math.floor(y + 0.5 - Math.sin(a) * d))).length; if (!m || n < m.n) m = { n, a }; } return m.a; }
  if (type === 'ponton') { let m = null; for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) { const d = Math.hypot(dx, dy); if (d && eau(x + dx, y + dy) && (!m || d < m.d)) m = { d, a: Math.atan2(-dy, dx) }; } return m?.a ?? 0; }
  if (type === 'maison' || type === 'porte') return 0;
  if (EMPRISES[type]) return Math.floor(hacher(c, 32) * 4) * (Math.PI / 2) + (hacher(c, 33) - 0.5) * 0.12; // d'aplomb sur ses cases, à un rien près
  return hacher(c, 32) * 0.8 - 0.4;
}
/** Là où se dresse un bâtiment : le milieu de la place qu'il prend, au coin de case près. */
const pied = (type, c, s) => { const [x, y] = milieu(monde, type, c, s); return [arrondi(x - monde.N / 2), arrondi(altitude(type, c, s)), arrondi(y - monde.N / 2)]; };
const altitude = (type, c, s = 0) => { const [x, y] = milieu(monde, type, c, s); return type === 'bateau' || type === 'pont' ? terrain.surface(c) + (type === 'pont' ? 0.18 : 0.05) : type === 'ponton' ? Math.max(terrain.hauteur(x, y), 0.05) + 0.06 : estMobile(type) ? terrain.surface(c) : terrain.hauteur(x, y) - 0.04; };
const estMobile = (type) => ['eclaireur', 'troupe', 'guetteurs', 'fauves', 'brigands', 'chasseurs', 'guerriers'].includes(type);
/** Le feu d'un camp se montre au sec, à côté de l'eau : la case des règles ne change pas. */
function foyer(t) {
  const c = camp(t);
  let m = c;
  let pres = Infinity;
  for (let dy = -3; dy <= 3; dy++) for (let dx = -3; dx <= 3; dx++) {
    const k = c + dy * monde.N + dx;
    const d = Math.hypot(dx, dy);
    if (d < pres && terrain.eauVue[k] === 0) { pres = d; m = k; }
  }
  return m;
}
const poser = (id, modele, base, c, couleur = null, { s = 0, ...plus } = {}) => ({ id, m: modele, c, p: pied(base, c, s), r: arrondi(cap(base, c)), ...(couleur != null ? { couleur } : {}), ...plus });
function modeleDe(b) {
  if (b.reste) return 'chantier';
  if (b.type === 'hutte' && b.etage) return `logis${b.etage}`;
  const base = b.actif && ['poterie', 'tissage', 'atelier'].includes(b.type) ? `${b.type}Actif` : b.niveau ? `${b.type}${b.niveau + 1}` : b.type;
  return b.abime != null ? `${base}!` : base;
}
const ESPECES = { loups: 'loup', lions: 'lion', jaguars: 'jaguar', crocodiles: 'crocodile', ours: 'ours' };
const NOMS_TROUVAILLES = { banc: 'Banc de poissons', epave: 'Bois flotté', filon: 'Belle pierre' };
const texteBetes = () => { const E = betesDe(monde); return E.nom ? E.nom.charAt(0).toUpperCase() + E.nom.slice(1) : 'Des bêtes'; };

function vue() {
  const t = joueur;
  const { survie } = monde;
  const objets = [];
  const etiquettes = [];
  if (!t || t.disparue) return { fini: true, titre: 'La tribu s’est éteinte', texte: `Elle a vécu ${Math.floor(survie.tour / 4) + 1} ans.` };
  const v = t.village;
  for (const o of monde.tribus) {
    if (o.disparue) continue;
    const c0 = foyer(o);
    const nous = o === t;
    if (!nous && !connait(c0)) continue;
    objets.push(poser(`${o.id}:feu`, 'feu', 'feu', c0, o.couleur, { voisine: !nous }));
    for (let k = 0, n = 0; k < 9 && n < Math.max(1, 5 - (o.village?.batiments.length ?? 0) / 3); k++) {
      const a = k * 2.4 + 0.6;
      const [x, , z] = lieu(c0);
      const [tx, tz] = [x + Math.cos(a) * 1.25, z + Math.sin(a) * 1.25];
      if (terrain.eauVue[Math.floor(tz + monde.N / 2) * monde.N + Math.floor(tx + monde.N / 2)]) continue;
      n++;
      objets.push({ id: `${o.id}:tente${k}`, m: 'tente', c: c0, couleur: o.couleur, p: [arrondi(tx), arrondi(terrain.hauteur(tx + monde.N / 2, tz + monde.N / 2) - 0.03), arrondi(tz)], r: arrondi(-a) });
    }
    etiquettes.push({ c: c0, p: lieu(c0), texte: nous ? 'Ta tribu' : o.nom.replace(/^Tribu /, ''), couleur: o.couleur, genre: nous ? 'nous' : 'voisine' });
    (o.village?.batiments ?? []).forEach((b, i) => {
      if (b.type === 'parti' || b.c < 0 || (!nous && !connait(b.c))) return;
      const route = nous && b.route?.length > 1 && b.route.at(-1) === b.c && b.parti === survie.tour ? { route: b.route.map((c) => lieu(c, altitude(b.type, c))) } : {};
      objets.push(poser(`${o.id}:${i}`, modeleDe(b), b.type, b.c, o.couleur, { voisine: !nous, s: b.s, ...route }));
      if (nous && b.reste) etiquettes.push({ c: b.c, p: lieu(b.c), texte: b.reste > 1 ? `Encore ${b.reste} saisons` : 'Fini à la fin de la saison', genre: 'chantier' });
    });
    for (const [genre, x] of [['troupe', o.village?.raid], ['guetteurs', o.village?.guet]]) if (x?.c >= 0 && connait(x.c)) { objets.push(poser(`${o.id}:${genre}`, genre, genre, x.c, o.couleur)); if (!nous) etiquettes.push({ c: x.c, p: lieu(x.c), texte: genre === 'troupe' ? 'Ils arrivent' : 'Guetteurs', genre: 'danger' }); }
  }
  const betes = betesVues(monde, t);
  if (betes) { objets.push(poser('betes', 'fauves', 'fauves', betes.c, betesDe(monde).couleur, { n: betes.n, espece: ESPECES[betesDe(monde).nom] ?? 'loup' })); etiquettes.push({ c: betes.c, p: lieu(betes.c), texte: `${texteBetes()} · ${betes.n}`, genre: 'danger' }); }
  const bandits = brigandsVus(monde, t);
  if (bandits) { objets.push(poser('brigands', 'brigands', 'brigands', bandits.c, 0x4a3f3a)); etiquettes.push({ c: bandits.c, p: lieu(bandits.c), texte: `Brigands · ${bandits.n}`, genre: 'danger' }); }
  const rep = avecRepaires(monde) ? monde.repaire : null;
  if (rep) { objets.push(poser('repaire', ['repaire', 'repaire2', 'repaire3'][rep.niveau], 'repaire', rep.c)); etiquettes.push({ c: rep.c, p: lieu(rep.c), texte: rep.amis ? `Brigands amis · ${rep.n}` : `${['Campement', 'Repaire', 'Fort'][rep.niveau]} · ${rep.n}`, genre: rep.amis ? 'nous' : 'danger' }); }
  if (monde.poste) { objets.push(poser('poste', 'poste', 'poste', monde.poste.c, t.couleur)); etiquettes.push({ c: monde.poste.c, p: lieu(monde.poste.c), texte: 'Notre poste', genre: 'nous' }); }
  const fleau = fleauVu(monde, t);
  if (fleau) etiquettes.push({ c: fleau.c, p: lieu(fleau.c), texte: sujetFleau(fleau), genre: 'danger' });
  for (const q of v.trouvailles) if (connait(q.c)) etiquettes.push({ c: q.c, p: lieu(q.c), texte: NOMS_TROUVAILLES[q.type], genre: 'bien' });

  for (const q of v.quartiers ?? []) { const { c } = v.batiments[q.centre]; etiquettes.push({ c, p: lieu(c), texte: nomQuartier(q), genre: 'quartier', couleur: QUARTIERS[q.type].couleur }); }

  const pistes = [];
  for (const [cle, u] of survie.usure) {
    const [a, b] = [Math.floor(cle / 65536), cle % 65536];
    const pavee = survie.routes?.aretes.has(cle);
    if ((u < SEUIL_SENTIER && !pavee) || !connait(a) || !connait(b) || monde.ocean[a] || monde.lacId[a] >= 0) continue;
    const [p, q] = [lieu(a), lieu(b)];
    pistes.push(p[0], p[2], q[0], q[2], pavee ? 2 : arrondi(Math.min(1, Math.max(0, (u - SEUIL_SENTIER) / (SEUIL_PISTE - SEUIL_SENTIER)))));
  }

  // Ce qui demande un geste : des pastilles à toucher, au bord de l'écran.
  const alertes = [];
  if (betes) { const x = direBetes(monde, t, ordre.bandes); alertes.push({ icone: 'griffe', texte: texteBetes(), eux: betes.n, nous: x.force, bien: ['traque', 'repousses'].includes(x.fin), c: betes.c, danger: true }); }
  if (bandits) { const x = direBrigands(monde, t, ordre.bandes); alertes.push({ icone: 'epees', texte: 'Brigands', eux: bandits.n, nous: x.force, bien: ['deloges', 'repousses'].includes(x.fin), c: bandits.c, danger: true }); }
  for (const m of menacesSur(monde, t)) { const x = direMenace(monde, t, m, ordre.bandes); alertes.push({ icone: 'epees', texte: m.etape === 'marche' ? 'Ils arrivent' : 'Guetteurs', ...(x.sait ? { eux: x.gens, nous: x.force.total } : {}), bien: x.issue === 'repousses', c: m.c, danger: true }); }
  if (fleau) alertes.push({ icone: 'alerte', texte: sujetFleau(fleau), c: fleau.c, danger: true });
  const casses = v.batiments.filter((b) => b.abime != null && b.c >= 0);
  if (casses.length) alertes.push({ icone: 'marteau', texte: casses.length > 1 ? `${casses.length} à réparer` : 'À réparer', c: casses[0].c });
  if (t.population > logement(t)) alertes.push({ icone: 'toit', texte: `${t.population - logement(t)} sans toit`, batir: 'hutte', c: -1 });

  const feu = feuAVenir(monde, t);
  if (feu && feu.a + gainDe('bois') < feu.faut) alertes.push({ icone: 'bois', texte: `Bois du feu ${feu.a}/${feu.faut}`, ouvre: 'saison', c: -1, danger: feu.quand === 'cette saison' });

  const p = prevision();
  const gain = gainDe;
  const bilan = p.total - p.cout - p.besoin;
  const suite = projeter(monde, t, { saison: saison(), lieu: camp(), prev: p, bandes: ordre.bandes });
  const faim = disette(suite);
  const but = objectifs(t);
  const prochain = but.find((b) => !b.fait) ?? but[0];
  const q = t.question && !t.question.discrete ? t.question : null;
  return {
    saison: saison(), nomSaison: SAISONS[saison()], an: Math.floor(survie.tour / 4) + 1, age: AGES[v.age].nom, tribu: t.nom, couleur: t.couleur,
    gens: t.population, toits: logement(t), vivres: Math.round(t.vivres), moral: Math.round(t.moral), bois: v.bois, pierre: v.pierre, renom: v.renom ?? 0, seuilRenom: seuilRenom(t),
    bilan: Math.round(bilan), faim: faim ? (faim.dans ? `Faim prévue : ${SAISONS[faim.saison].toLowerCase()}. Il manquera ${Math.ceil(faim.manque)} vivres.` : `Il manquera ${Math.ceil(faim.manque)} vivres cette saison.`) : '',
    detail: `Bandes ${signe(p.total - p.apport)} · village ${signe(p.apport)} · mangé −${Math.round(p.besoin)}`,
    age_suivant: AGES[v.age + 1]?.nom ?? '', buts: but, but: prochain ? `${prochain.texte} ${prochain.v} / ${prochain.sur}` : '',
    neige: arrondi(Math.max(['grandeNeige', 'hiverRude'].includes(survie.climat.evenement?.id) ? 0.85 : 0, Math.min(1, Math.max(0, (1.5 - temperatureSaison(monde, camp(), saison())) / 3.5)))),
    ciel: cielDeLaSaison(monde, saison(), temperatureSaison(monde, camp(), saison())), tropical: Boolean(monde.region?.tropical), signe: signeDuTemps(monde) != null,
    objets, etiquettes, pistes, camp: camp(), pcamp: lieu(foyer(t)),
    alertes, batailles, avance: prochain ? { texte: prochain.texte, v: Number(prochain.v) || 0, sur: Number(prochain.sur) || 1, faits: but.filter((b) => b.fait).length, tous: but.length } : null,
    gains: { gens: 0, vivres: Math.round(bilan), bois: gain('bois') - boisDeLaSaison(monde, t, saison()), pierre: gain('pierre') },
    bandes: ordre.bandes.map((b, i) => ({ a: b.a, i, couleur: TEINTES[b.a] ?? 0xf2cf5b, p: lieu(b.c >= 0 ? b.c : camp()) })),
    annuler: memoire.length > 0, nouvelles,
    question: q ? { titre: q.titre, texte: q.texte, qui: porteurQuestion(t, q, survie.tour)?.titre ?? '', reponses: (q.reponses ?? []).map((r, k) => ({ texte: r.texte, detail: r.detail ?? '', choisie: k === ordre.reponse, geste: { k: '?', v: k } })) } : null,
  };
}

/** Le pays connu, une case par octet. */
const connu = () => Uint8Array.from(joueur.connu, (x) => (x ? 255 : 0)).buffer;

const FAMILLES = {};
for (const [f, l] of Object.entries({ manger: ['bateau', 'champ', 'enclos', 'ponton', 'sechoir', 'reserve', 'grenier', 'canal', 'phare'], loger: ['hutte', 'maison', 'puits', 'abri', 'hameau', 'cercle', 'sanctuaire'], produire: ['atelier', 'poterie', 'tissage', 'marche', 'scierie', 'pont', 'eclaireur'], defendre: ['palissade', 'tour', 'rempart', 'digue'] })) for (const t of l) FAMILLES[t] = f;
/** « Bâtir » : une carte par bâtiment, avec son prix et ce qui manque. */
function cartes() {
  const v = joueur.village;
  const prix = (c) => [c.bois && `${c.bois} bois`, c.pierre && `${c.pierre} pierre`, c.vivres && `${c.vivres} vivres`].filter(Boolean).join(' · ');
  const l = TYPES.map((type) => ({ type, B: BATIMENTS[type] })).filter(({ type, B }) => B.age <= v.age + 1 && !B.but && (!B.cites || v.age >= 4))
    .sort((a, b) => a.B.age - b.B.age)
    .map(({ type, B }) => {
      const raison = raisonBatir(monde, joueur, type, null);
      const n = v.batiments.filter((b) => b.type === type).length;
      return { type, nom: n ? `${B.nom} · ${n}` : B.nom, prix: prix(coutBatiment(monde, type)), cout: coutBatiment(monde, type), famille: FAMILLES[type] ?? 'vivre', effet: B.effet, desc: B.desc, place: EMPRISES[type]?.join(' × ') ?? '', raison: raison ?? '', verrou: B.age > v.age };
    });
  return [...l.filter((x) => !x.verrou), ...l.filter((x) => x.verrou)];
}
/** Où poser ce type : [x, y, z, valeur de 0 à 1, place, …]. Une place est une case et son coin : case × 4 + coin. */
function places(type) {
  const toutes = placesPossibles(monde, joueur, type);
  // Une hutte au milieu d'un fleuve se verrait mal : on ne propose que les places sèches à l'œil, s'il en reste.
  const seches = AU_BORD.includes(type) ? toutes : toutes.filter(({ c, s }) => coeur(monde, type, c, s).every((x) => !terrain.eauVue[x]));
  const l = seches.length ? seches : toutes;
  const connues = new Map();
  const note = (c) => { if (!connues.has(c)) connues.set(c, valeur(type, c)); return connues.get(c); };
  const notes = l.map(({ c }) => note(c) ?? 1);
  let [bas, haut] = [Infinity, -Infinity];
  for (const n of notes) { bas = Math.min(bas, n); haut = Math.max(haut, n); }
  return l.flatMap(({ c, s }, k) => [...pied(type, c, s), haut - bas < 1e-6 ? 1 : arrondi((notes[k] - bas) / (haut - bas)), c * 4 + s]);
}
const AU_BORD = ['bateau', 'pont', 'ponton'];
const valeur = (type, c) => (type === 'bateau' ? rendementBateau(monde, joueur, c, 1) : type === 'champ' ? rendementChamp(monde, c, 2) : null);
const taille = (type) => (EMPRISES[type] ? ` (${EMPRISES[type].join(' × ')})` : '');
/** Le bâtiment tel qu'il serait là : sa place au sol, et ce qu'il y donnerait. */
function fantome(type, k) {
  const [c, s] = [k >> 2, k & 3];
  const E = EMPRISES[type];
  const n = valeur(type, c);
  return {
    m: type, p: pied(type, c, s), r: arrondi(cap(type, c)), cote: E ? [E[0] / 2, E[1] / 2] : [1, 1], nom: `${BATIMENTS[type].nom}${taille(type)}`,
    dit: n != null ? (type === 'bateau' ? `Pêche : ${signe(n)} vivres l’été.` : `Moisson d’automne : ${signe(n)} vivres.`) : `${BATIMENTS[type].effet}.`,
  };
}
/** Pourquoi rien ne se pose sous le doigt. */
const refus = (type, x, z) => {
  const [a, b] = [Math.floor((x + monde.N / 2) * 2), Math.floor((z + monde.N / 2) * 2)];
  return raisonLieu(monde, joueur, type, (b >> 1) * monde.N + (a >> 1), (a & 1) + 2 * (b & 1)) ?? 'Il y a trop d’eau ici.';
};
function destinations(i) {
  const b = joueur.village.batiments[i];
  const prises = new Set(joueur.village.batiments.filter((x) => x !== b).map((x) => x.c));
  return [...porteeUnite(monde, joueur, b).cout.keys()].filter((c) => c !== b.c && !prises.has(c) && peutSArreter(monde, b, c)).flatMap((c) => { const p = lieu(c); return [p[0], p[1], p[2], connait(c) ? 0.6 : 1, c]; });
}

// ── Les fiches : ce que l'on touche, ce que c'est, et ce que l'on peut y faire ──
const bouton = (nom, effet, geste, raison = null) => ({ nom, effet, geste, raison: raison ?? '' });
const former = (q) => { const p = prixGroupe(joueur, q); const n = corpsDe(joueur, q)?.n ?? 0; const a = { k: 'fo', q, n: 1 }; return bouton(n ? `Un groupe de ${CORPS[q].nom.toLowerCase()} de plus` : `Former des ${CORPS[q].nom.toLowerCase()}`, `−${p.bois} bois, −${p.pierre} pierre.`, a, raisonCorps(monde, joueur, a)); };
const ISSUES = { traque: 'Nos chasseurs les auront.', deloges: 'Nous les délogerons.', repousses: 'Nous les repousserons.', vivres: 'Ils nous prendront des vivres.', degats: 'Ils prendront des vivres et casseront un bâtiment.', abri: 'Nous serons cachés : ils pilleront, mais personne ne mourra.' };
const garde = () => bouton('Une bande de gardes', `${nb('garde')} au camp en ce moment.`, { k: '#', a: 'garde', d: 1 }, raisonBande('garde', 1));

/** Tenir, l'embuscade ou la sortie : ce que chacune donnerait. `dire()` rend { force, fin } avec la tactique du moment. */
const postures = (dire) => (!joueur.village.corps || (!tactiqueDe(joueur) && raisonTactique(monde, joueur, { k: 'ta', v: 1 })) ? [] : TACTIQUES.map((x, v) => {
  const { force, fin } = avecTactique(joueur, v, dire);
  return { nom: x.nom, effet: x.effet, force, bien: ['repousses', 'traque', 'deloges'].includes(fin), choisie: tactiqueDe(joueur) === v, geste: { k: 'ta', v } };
}));

function ficheDanger(c) {
  const pres = (x) => x >= 0 && distance(monde, x, c) <= 1.9;
  const betes = betesVues(monde, joueur);
  if (betes && pres(betes.c)) {
    const x = direBetes(monde, joueur, ordre.bandes);
    return { titre: texteBetes(), eux: betes.n, nous: x.force, texte: `Elles sont ${betes.n} et viennent au camp à la fin de la saison. Nous tenons ${x.force}. ${ISSUES[x.fin]}`, bien: ['traque', 'repousses'].includes(x.fin), postures: x.fin === 'traque' ? [] : postures(() => direBetes(monde, joueur, ordre.bandes)), gestes: [former(0), garde()] };
  }
  const b = brigandsVus(monde, joueur);
  if (b && pres(b.c)) {
    const x = direBrigands(monde, joueur, ordre.bandes);
    return { titre: 'Des brigands rôdent', eux: b.n, nous: x.force, texte: `Ils sont ${b.n} et frappent à la fin de la saison. Nous tenons ${x.force}. ${ISSUES[x.fin]}`, bien: ['deloges', 'repousses'].includes(x.fin), postures: x.fin === 'deloges' ? [] : postures(() => direBrigands(monde, joueur, ordre.bandes)), gestes: [garde(), former(1), bouton('Se mettre à l’abri', 'Personne ne meurt, mais ils pillent.', { k: 'ab' }, raisonCorps(monde, joueur, { k: 'ab' }))] };
  }
  const r = avecRepaires(monde) ? monde.repaire : null;
  if (r && pres(r.c)) {
    const faut = bandesQuilFaut(monde, joueur);
    const n = faut ?? 4;
    const x = direAssaut(monde, joueur, n);
    const g = (nom, effet, a) => bouton(nom, effet, a, raisonRepaire(monde, joueur, a));
    return { titre: r.amis ? 'Des brigands amis' : NIVEAUX[r.niveau].nom, ...(r.amis ? {} : { eux: x.force, nous: x.gens }), texte: r.amis ? `Ils sont ${r.n} et défendent le camp avec nous.` : `Ils sont ${r.n} et tiennent ${forceRepaire(r)}. Ils pillent nos caravanes. ${faut ? 'Nous pouvons les prendre.' : 'Trop forts pour nous seuls.'}`, bien: Boolean(r.amis || faut),
      gestes: r.amis ? [g('Rompre', 'Chacun de son côté.', { k: 'rp', v: 0 })] : [g('Prendre leur repaire', `${pluriel(n, 'bande', 'bandes')} : nous ${x.gens}, eux ${x.force}.`, { k: 'rp', v: 1, n }), former(1), g('Les payer', `−${direLot(prixRepaire(monde, 2))}. 4 saisons de paix.`, { k: 'rp', v: 2 }), g('S’allier avec eux', `−${direLot(prixRepaire(monde, 3))}. Ils nous défendront.`, { k: 'rp', v: 3 })] };
  }
  for (const m of menacesSur(monde, joueur)) if (pres(m.c)) {
    const x = direMenace(monde, joueur, m, ordre.bandes);
    return { titre: m.etape === 'marche' ? `${m.de.nom} : ils arrivent` : `${m.de.nom} : des guetteurs`, ...(x.sait ? { eux: x.gens, nous: x.force.total } : {}), texte: `${x.sait ? `Ils sont ${x.gens}. ` : ''}Nous tenons ${x.force.total}. ${m.etape === 'marche' ? ISSUES[x.issue] : 'Ils pourraient attaquer la saison prochaine.'}`, bien: x.issue === 'repousses', postures: m.etape === 'marche' ? postures(() => { const y = direMenace(monde, joueur, m, ordre.bandes); return { force: y.force.total, fin: y.issue }; }) : [], gestes: [garde(), former(1)] };
  }
  const f = fleauVu(monde, joueur);
  if (f && (pres(f.c) || f.cases.includes(c))) {
    const poste = meilleurPoste(monde, joueur, ordre.bandes);
    return { titre: sujetFleau(f), texte: 'Le danger approche. Une bande sur place met les nôtres à l’abri.', bien: false, gestes: [poste ? bouton('Envoyer une bande', 'Elle protège ce qui l’entoure.', { k: '#', a: 'garde', d: 1, c: poste.c ?? poste }, raisonBande('garde', 1)) : garde()] };
  }
  return null;
}
function ficheBatiment(b, i) {
  const B = BATIMENTS[b.type];
  const gestes = [];
  const lignes = [];
  if (b.reste) lignes.push(b.reste > 1 ? `Encore ${b.reste} saisons de travail.` : 'Fini à la fin de la saison.');
  else if (b.type === 'bateau') lignes.push(`Pêche : ${signe(rendementBateau(monde, joueur, b.c, saison(), b))} vivres ici cette saison.`);
  else if (b.type === 'champ') lignes.push(`Moisson d’automne : ${signe(rendementChamp(monde, b.c, 2, b, joueur))} vivres.`);
  else lignes.push(B.desc);
  if (!b.reste && estUnite(b)) {
    const parti = b.parti === monde.survie.tour;
    gestes.push(bouton(b.type === 'bateau' ? 'Naviguer' : 'Marcher', 'Choisis où il va sur la carte.', { k: '>', i }, parti ? 'Il a déjà voyagé cette saison.' : null));
    gestes.push(b.libre ? bouton('Le guider moi-même', 'Il attendra tes ordres.', { k: 'l', i, v: 0 }) : bouton('Explorer seul', 'Il part de lui-même à chaque saison.', { k: 'l', i, v: 1 }));
  }
  const A = !b.reste && b.abime == null ? travaux(monde, b) : null;
  if (A) gestes.push(bouton(A.nom, `${A.effet}. −${[A.bois && `${A.bois} bois`, A.pierre && `${A.pierre} pierre`, A.etoffes && `${A.etoffes} étoffes`].filter(Boolean).join(', −')}.`, { k: 'a', i }, raisonAgrandir(monde, joueur, b)));
  if (b.abime != null) { const p = coutReparer(monde, b); lignes.push('Il est abîmé.'); gestes.push(bouton('Réparer', `−${p.bois} bois, −${p.pierre} pierre.`, { k: 'd', i }, raisonReparer(monde, joueur, b))); }
  if (b.type === 'poterie' || b.type === 'tissage' || b.type === 'atelier') { if (!b.reste) gestes.push(b.actif ? bouton('Arrêter le travail', 'Ces bras retournent à la récolte.', { k: 't', i, v: 0 }) : bouton('Mettre au travail', 'Des artisans s’y installent.', { k: 't', i, v: 1 })); }
  return { titre: nomBatiment(b), modele: modeleDe(b).replace('!', ''), texte: lignes.join(' '), bien: true, gestes };
}
function ficheCamp() {
  const p = coutFete(joueur);
  const libre = estLibre(joueur);
  return { titre: joueur.nom, modele: 'tente', texte: `${joueur.population} personnes, ${logement(joueur)} places. ${joueur.population >= logement(joueur) ? 'Tout est plein : bâtis une hutte.' : 'Il reste de la place.'}`, bien: true, gestes: [
    bouton('Faire la fête', `−${p.bois} bois, −${p.vivres} vivres. Du moral et du renom.`, { k: 'f' }, raisonFete(monde, joueur)),
    ...(maxGroupes(joueur, 0) ? [former(0)] : []), ...(maxGroupes(joueur, 1) ? [former(1)] : []),
    ...(libre ? PRIORITES.map((x, v) => bouton(x.nom, x.texte, { k: 'pr', v }, (joueur.village.priorite ?? 0) === v ? 'C’est ce qui passe en premier.' : null)) : []),
  ] };
}
function ficheVoisine(o) {
  const i = monde.tribus.indexOf(o);
  const lien = Math.round(o.relations[joueur.id] ?? 0);
  const gestes = [];
  const non = raisonEchange(monde, joueur, o, null);
  if (!non) OFFRES.forEach((_, n) => { if (gestes.length < 8 && !raisonEchange(monde, joueur, o, n)) { const e = offreEchange(monde, joueur, o, n); gestes.push(bouton(Object.keys(e.recoit).length ? `Recevoir ${direLot(e.recoit)}` : 'Offrir un présent', `Contre ${direLot(e.donne)}.`, { k: 'e', o: i, n })); } });
  if (joueur.contacts[o.id]?.rencontree != null) GESTES.forEach((g, n) => { if (!raisonGeste(monde, joueur, o, n)) gestes.push(bouton(g.nom, g.effet, { k: 'r', o: i, n })); });
  const moyen = non ? null : moyenEchange(monde, joueur, o);
  return { titre: o.nom, texte: `${o.population} personnes. Confiance ${lien > 0 ? '+' : ''}${lien}. ${non ?? (moyen ? 'On peut échanger avec eux.' : '')}`, bien: lien >= 0, gestes };
}
function fiche(c) {
  if (c < 0 || c >= monde.N * monde.N) return null;
  const d = ficheDanger(c);
  if (d) return { ...d, c };
  const b = batimentSur(monde, joueur, c);
  if (b) return { ...ficheBatiment(b, joueur.village.batiments.indexOf(b)), c: b.c };
  if (Math.min(distance(monde, camp(), c), distance(monde, foyer(joueur), c)) <= 1.5) return { ...ficheCamp(), c: foyer(joueur) };
  const voisine = monde.tribus.find((o) => o !== joueur && !o.disparue && connait(camp(o)) && (Math.min(distance(monde, camp(o), c), distance(monde, foyer(o), c)) <= 1.5 || (connait(c) && batimentSur(monde, o, c))));
  if (voisine) return { ...ficheVoisine(voisine), c: camp(voisine) };
  if (!connait(c)) return { titre: 'Terre inconnue', texte: 'Envoie un bateau ou un éclaireur par ici.', bien: true, gestes: [], c };
  const q = joueur.village.trouvailles.find((x) => distance(monde, x.c, c) <= 1.2);
  if (q) return { titre: NOMS_TROUVAILLES[q.type], texte: `Amène un bateau ou un éclaireur à moins de 2 km : ${{ banc: '+14 vivres', epave: '+9 de bois', filon: '+7 de pierre' }[q.type]}.`, bien: true, gestes: [], c };
  const bm = BIOMES[monde.biome[c]];
  return { titre: bm.nom, texte: bm.desc, bien: true, gestes: [], c };
}
/** Le panneau « Tribu ». Une hutte au milieu d'un fleuve se verrait mal : on conseille des cases sèches à l'œil. */
const tribu = (onglet) => panneauTribu({ monde, joueur, repartition: repartitionDe(ordre.bandes), bandes: ordre.bandes, sec: (type, c) => ['bateau', 'pont', 'ponton'].includes(type) || !terrain.eauVue[c] }, onglet);
function travail() {
  const p = prevision();
  const seuls = gensSeuls();
  return { bilan: signe(p.total - p.cout - p.besoin), seuls: seuls ? 'Les gens choisissent seuls leur travail. Tu peux changer cette saison.' : '', lignes: Object.entries(TRAVAUX).map(([a, nom]) => {
    const n = nb(a);
    const gain = !n ? '' : a === 'garde' ? `défense ${defense(monde, joueur, danger() ?? camp(), ordre.bandes).total}` : CHANTIERS[a] ? `+${ordre.bandes.filter((b) => b.a === a).reduce((s, b) => s + Math.max(1, Math.round(rendementBande(monde, joueur, a, b.c))), 0)} ${a === 'bois' ? 'de bois' : 'de pierre'}` : `+${Math.round(p.parActivite[a])} vivres`;
    return { a, nom, n, gain, couleur: TEINTES[a], moins: raisonBande(a, -1) ?? '', plus: raisonBande(a, 1) ?? '' };
  }) };
}

/** Un geste venu de Godot. Rend un texte vide si c'est fait, sinon pourquoi ça ne l'est pas. */
function geste(g) {
  if (g.k === '#') {
    const non = raisonBande(g.a, g.d);
    if (non) return non;
    bande(g.a, g.d);
    if (g.c != null) ordre.bandes[ordre.bandes.findLastIndex((b) => b.a === g.a)].c = g.c;
    return '';
  }
  if (g.k === '?') { retenir(); ordre.reponse = g.v; return ''; }
  if (g.k === 'b') { const non = raisonBatir(monde, joueur, g.type, g.c, null, g.s); if (non) return non; }
  retenir();
  if (!agir(g)) { memoire.pop(); return 'Impossible pour l’instant.'; }
  if (g.k === 'l' && g.v && joueur.village.batiments[g.i].parti !== monde.survie.tour && !partirLibre(g.i)) return 'Il n’a plus rien à découvrir par ici.';
  if (g.k === 'pr') formerSeules();
  return '';
}

// ── Les combats de la saison, tels que les règles les ont décidés : Godot les met en scène ──
const lire1 = (t, r) => Number(t.match(r)?.[1] ?? 0);
/** Ceux que l'on voit venir, avant que la saison finisse. */
function assaillants(actions) {
  const l = [];
  const betes = betesVues(monde, joueur);
  if (betes) l.push({ genre: 'fauves', espece: ESPECES[betesDe(monde).nom] ?? 'loup', nom: texteBetes(), de: betes.c, c: foyer(joueur), eux: betes.n, titres: { 'Belle traque !': 'deloges', 'Tenus à distance': 'repousses', [`Les ${betesDe(monde).nom} au camp`]: 'pris' } });
  const b = brigandsVus(monde, joueur);
  if (b) l.push({ genre: 'brigand', nom: 'Brigands', de: b.c, c: b.but, eux: b.n, titres: { 'Brigands délogés !': 'deloges', 'Brigands repoussés': 'repousses', 'Des brigands au camp': 'pris' } });
  for (const m of menacesSur(monde, joueur)) if (m.etape === 'marche') l.push({ genre: 'garde', couleur: m.de.couleur, nom: m.de.nom, de: m.c, c: m.but, eux: m.gens, titres: { 'Repoussés !': 'repousses', 'Des pillards': 'pris' } });
  const r = monde.repaire;
  if (r && actions.some((a) => a.k === 'rp' && a.v === 1)) l.push({ genre: 'brigand', nom: 'Brigands', chez: true, de: r.c, c: r.c, eux: r.n, titres: { 'Le repaire est à nous !': 'deloges', 'Repoussés devant le repaire': 'battus' } });
  return l;
}
/** Où se battre : près de `but`, du côté d'où l'on vient, au sec, à découvert et loin des murs. */
function lice(but, de) {
  const [a, , b] = lieu(but);
  const [u, , v] = lieu(de);
  const [loin, angle] = [Math.hypot(u - a, v - b), Math.atan2(v - b, u - a)];
  const murs = monde.tribus.flatMap((t) => (t.disparue ? [] : [[foyer(t), 1.6], ...(t.village?.batiments ?? []).filter((x) => x.c >= 0 && !estUnite(x)).map((x) => [x.c, 1.1])])).map(([c, r]) => [lieu(c), r]).filter(([p]) => Math.hypot(p[0] - a, p[2] - b) < 9);
  const D = monde.N / 2;
  let m = null;
  for (let k = 0; k < 9; k++) for (let r = 1.4; r < 5; r += 0.45) {
    const t = angle + [0, 0.3, -0.3, 0.6, -0.6, 0.95, -0.95, 1.3, -1.3][k];
    const [x, z] = [a + Math.cos(t) * r, b + Math.sin(t) * r];
    const h = terrain.hauteur(x + D, z + D);
    let s = 0.5 * k / 2 + 0.35 * r;
    for (let i = 0; i < 8; i++) {
      const [px, pz] = [x + Math.cos(i * 0.785) * 1.3, z + Math.sin(i * 0.785) * 1.3];
      const c = Math.floor(pz + D) * monde.N + Math.floor(px + D);
      s += (terrain.eauVue[c] ? 1.5 : 0) + Math.min(2, Math.abs(terrain.hauteur(px + D, pz + D) - h) * 1.5) * 0.4 + 0.5 * terrain.arbres(c);
    }
    for (const [p, q] of murs) s += 4 * Math.max(0, q + 0.9 - Math.hypot(p[0] - x, p[2] - z));
    if (!m || s < m.s) m = { s, x, z };
  }
  const l = Math.hypot(u - m.x, v - m.z) || 1;
  return { front: [arrondi(m.x), arrondi(m.z)], vers: [arrondi((u - m.x) / l), arrondi((v - m.z) / l)], elan: arrondi(Math.min(5.5, Math.max(2.5, Math.min(l, loin)))) };
}
/** Ce qu'il en est advenu, lu dans les nouvelles de la saison. */
function combats(attendus, evts, tactique) {
  return attendus.flatMap(({ titres, ...x }) => {
    const e = evts.find((v) => titres[v.titre]);
    if (!e) return [];
    const t = e.texte ?? '';
    const issue = titres[e.titre];
    const nousAttaquons = Boolean(x.chez || issue === 'deloges'); // on est allé les chercher
    return [{ ...lice(nousAttaquons ? x.de : x.c, nousAttaquons ? foyer(joueur) : x.de), nous_attaquons: nousAttaquons, tactique: nousAttaquons ? 0 : tactique, notre_couleur: joueur.couleur, ...x, issue, titre: e.titre, nous: lire1(t, /(?:nous tenions|Nous étions) (\d+)/) || Math.round(joueur.population * 0.1), force: lire1(t, /(?:ils tenaient|étaient|, eux) (\d+)/) || x.eux,
      morts: lire1(t, /(\d+) des nôtres/), abri: /à l’abri/.test(t), p: [lieu(x.c)[0], lieu(x.c)[2]] }];
  });
}
let batailles = [];

function finir() {
  // Le moteur refait lui-même ce qui a été fait pendant la saison : la partie rejouée est ainsi la même.
  const o = { actions: [...faits], repartition: repartitionDe(ordre.bandes), bandes: ordre.bandes.map((b) => ({ ...b })), reponse: joueur.question ? ordre.reponse ?? joueur.question.conseil : null };
  while (faits.length) annulerAction(monde, joueur, faits.pop());
  const avant = { gens: joueur.population, vivres: joueur.vivres, bois: joueur.village.bois, pierre: joueur.village.pierre };
  const compact = compacter(o);
  const attendus = assaillants(o.actions);
  const bilans = jouer(deplier(compact));
  partie.ordres.push(compact);
  const b = bilans.find((x) => x.tribu.joueur) ?? bilans.find((x) => x.suivie?.joueur);
  batailles = joueur ? combats(attendus, b?.village?.evts ?? [], o.actions.findLast((a) => a.k === 'ta')?.v ?? 0) : [];
  nouvelles = (b?.village?.evts ?? []).map((e) => ({ titre: e.titre, texte: e.texte ?? '', danger: Boolean(e.danger), grande: Boolean(e.grande), c: e.c ?? e.repaire ?? -1 }));
  const e = monde.survie.climat.evenement;
  if (e?.texte) nouvelles.push({ titre: e.titre ?? 'Le temps qu’il fait', texte: e.texte, danger: false, grande: false, c: -1 });
  const augure = signeDuTemps(monde);
  if (augure) nouvelles.push({ titre: 'Un signe', texte: augure.texte, danger: false, grande: false, c: -1 });
  ouvrirSaison();
  garder();
  if (joueur && !joueur.disparue) {
    const v = joueur.village;
    nouvelles.unshift({ titre: SAISONS[(monde.survie.tour + 3) % 4], resume: true, danger: false, grande: false, c: -1, texte: [[joueur.population - avant.gens, 'personne'], [joueur.vivres - avant.vivres, 'vivres'], [v.bois - avant.bois, 'bois'], [v.pierre - avant.pierre, 'pierre']].filter(([x]) => Math.round(x)).map(([x, n]) => `${signe(x)} ${n}${n === 'personne' && Math.abs(x) > 1 ? 's' : ''}`).join(' · ') || 'Rien n’a changé.' });
  }
}

// ── La porte : des textes JSON et des tableaux d'octets, rien d'autre ───────
let signatures = [];
let voit = () => false;
/** Là où l'on a bâti, et tout autour du camp : rien n'y pousse. */
function terresPrises() {
  const pris = new Set();
  for (const t of monde.tribus) if (!t.disparue) {
    const l = [[foyer(t), 1.6], ...(t.village?.batiments ?? []).filter((x) => x.c >= 0 && !estUnite(x)).map((x) => { cellules(monde, x).forEach((c) => pris.add(c)); return [x.c, 0.8]; })];
    for (const [c, r] of l) for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) if (Math.hypot(dx, dy) <= r) pris.add(c + dy * monde.N + dx);
  }
  for (const x of [monde.repaire, monde.poste]) if (x) for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) pris.add(x.c + dy * monde.N + dx);
  return pris;
}
let etape = 'Un instant…';
let erreur = '';
let prete = false;
const json = (f) => (...a) => { try { return JSON.stringify(f(...a) ?? null); } catch (e) { console.error(e); return JSON.stringify({ erreur: String(e?.message ?? e) }); } };
const telephone = () => /Android|iPhone|iPad|Mobi/i.test(globalThis.navigator?.userAgent ?? '') || Boolean(globalThis.matchMedia?.('(pointer: coarse)').matches);
const api = {
  /** `graine` 0 : une partie au hasard. `neuve` 0 : on reprend celle que l'on a gardée. */
  lancer(region, graine, neuve) {
    prete = false; erreur = '';
    const p = (!neuve && reprendre()) || { graine: graine || 100000 + Math.floor(Math.random() * 900000), region: region || 'tempere', ordres: [] };
    commencer(p, (t) => { etape = t; }).then(() => { prete = true; }).catch((e) => { console.error(e); erreur = String(e?.message ?? e); });
  },
  charger(texte) { prete = false; erreur = ''; commencer(JSON.parse(texte), (t) => { etape = t; }).then(() => { prete = true; }).catch((e) => { console.error(e); erreur = String(e?.message ?? e); }); },
  etat: json(() => ({ prete, etape, erreur })),
  regions: json(() => Object.entries(REGIONS).map(([id, r]) => ({ id, nom: r.nom }))),
  pays: json(() => ({ N: monde.N, pas: PAS, fin: FIN, pasPlantes: PAS_PLANTES, semis: terrain.semis, vegetaux: VEGETAUX, graine: partie.graine, region: monde.region.nom })),
  hauteurs: () => terrain.h.buffer, rives: () => terrain.rives(), couleurs: () => terrain.couleurs(), carreau: (k) => terrain.carreau(k), eaux: (s, k) => terrain.eaux(s, k),
  connu: () => connu(),
  /** 255 là où il y a de l'eau : les gens la contournent, ou s'y mouillent les jambes. */
  eau: () => terrain.eauVue.buffer,
  /** Les semis dont une plante doit paraître ou disparaître, ou qui changent de saison : eux seuls sont à renvoyer. */
  aRefaire: json((a, b) => {
    const pris = terresPrises();
    voit = (c) => connait(c) && !pris.has(c);
    return terrain.semis.map((_, i) => i).filter((i) => { const s = terrain.signature(i, a, b, voit); if (signatures[i] === s) return false; signatures[i] = s; return true; });
  }),
  plantes: (i, a, b) => terrain.plantes(i, a, b, voit),
  vue: json(vue), cartes: json(cartes), places: json(places), fantome: json(fantome), refus: json((...x) => ({ non: refus(...x) })), destinations: json(destinations), fiche: json(fiche), tribu: json(tribu), almanach: json(() => panneauSaison({ monde, joueur, bois: gainDe('bois') })), travail: json(travail),
  geste: json((t) => ({ non: geste(JSON.parse(t)) })), annuler: json(() => { annuler(); return {}; }), finir: json(() => { finir(); return {}; }),
  sauvegarde: json(sauve),
  // Pour les essais au doigt (?essai) : Godot dit où sont ses boutons et ses cases à l'écran.
  essai: globalThis.location?.search.includes('essai') ?? false, vite: globalThis.location?.search.includes('vite') ?? false, ecran: null,
  noter(t) { api.ecran = JSON.parse(t); },
  get calcul() { return globalThis.calcul ?? 0; }, // en millisecondes par image
  // L'image choisie sur cet appareil : 0 belle, 1 fluide, 2 légère. Un téléphone commence à 1.
  image: json(() => { try { const q = JSON.parse(localStorage.getItem('strates:image') ?? 'null'); if ([0, 1, 2].includes(q?.n)) return { n: q.n, seul: Boolean(q.seul), effort: q.effort ?? 1 }; } catch { /* rien de gardé */ } return { n: telephone() ? 1 : 0, seul: true, effort: 1 }; }),
  garderImage(n, seul, effort) { try { localStorage.setItem('strates:image', JSON.stringify({ n, seul, effort })); } catch { /* tant pis */ } },
};
globalThis.strates = api;
