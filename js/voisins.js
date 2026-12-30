// voisins.js — Ce que décident les autres tribus une fois qu'elles se fixent : où s'installer, quoi bâtir, où naviguer.
// Elles suivent exactement les règles de village.js et passent par les mêmes actions que le joueur.
// Aucun hasard ici : mêmes mondes, mêmes ordres, mêmes voisines (la partie se rejoue à l'identique).

import {
  RAYON_BATIR, ACCOSTAGE, equiperVillage, preparerVillage, appliquerAction, raisonBatir, raisonLieu, rendementBateau, rendementChamp,
  meilleurChantier, effetsVillage, logement, portee, surEau, distance, objectifs,
  avecRencontres, avecEngagement, avecMetiers, estRenvoyee, seRepose, capLibre, porteeUnite, peutSArreter, parRoute, traceRoute, PRESENT,
} from './village.js';
import {
  avecBrigands, avecConflits, avecGuerre, differend, estCede, menacesSur, defense, surveille, veutGuetter, guetter, renonce, affamer, rage, motif, oublierEnvie, raisonPacte, allies, PORTEE_RAID,
} from './conflits.js';
import { caractere } from './confiance.js';
import { brigandsVus } from './brigands.js';
import { corpsDe } from './guerriers.js';
import { negocier } from './diplomatie.js';
import { METIERS, emplacement, talentDuPays } from './metiers.js';
import { ambition } from './quartiers.js';
import { avecRoutes, jusquOu } from './routes.js';
import { caseBandeValide, explorerDepuis, reveler, raisonInterdite, reserveZone, repartitionConseillee, placerBandes, recolteBandes, besoinTribu, repartitionDe, BANDES } from './survie.js';

const caseCamp = (m, t) => t.position.y * m.N + t.position.x;
const ESPACE = 16;           // km entre deux villages, au moins
const PORTEE_VOISINE = 20;   // leurs marins vont moins loin que ceux du joueur : on les voit venir

/** Pour chaque tribu sans ordre du joueur qui se fixe ou s'est fixée : l'ordre de la saison (ses actions sont déjà faites). */
export function deciderVoisines(monde, saison) {
  const ordres = {};
  const joueur = monde.tribus.find((t) => t.joueur && !t.disparue);
  const nomades = monde.tribus.filter((t) => !t.joueur && !t.disparue && !t.village);
  if (joueur) nomades.sort((a, b) => distance(monde, caseCamp(monde, a), caseCamp(monde, joueur)) - distance(monde, caseCamp(monde, b), caseCamp(monde, joueur)) || (a.id < b.id ? -1 : 1));
  // Une seule tribu se fixe à la fois, la plus proche d'abord : les villages naissent l'un après l'autre.
  const depuis = monde.survie.tour - monde.voisins;
  const fixees = monde.tribus.filter((t) => !t.joueur && t.village).length;
  if (nomades.length && depuis >= 2 + fixees * 3) {
    const t = nomades[0];
    // Les deux premières viennent vivre à portée de voile du joueur, même de loin ; les suivantes se fixent dans leur pays.
    const venue = joueur && fixees < 2 ? choisirSite(monde, t, saison, joueur, true) : -1;
    const c = venue >= 0 ? venue : choisirSite(monde, t, saison, joueur);
    if (c >= 0) {
      if (c === venue && c !== caseCamp(monde, t)) {
        t.position = { x: c % monde.N, y: (c / monde.N) | 0 };
        if (monde.relations) monde.relations.change = true; // leur camp est ailleurs : la carte le redessine
        const k = (joueur.contacts[t.id] ??= { connue: null, rencontree: null, parente: 0, vol: null });
        k.connue ??= monde.survie.tour;
        reveler(monde, joueur, t.position.x, t.position.y, 3);
        joueur.saison?.village?.evts.push({ genre: 'autres', titre: 'De nouveaux voisins', texte: `Des gens venus de loin plantent leur camp à ${Math.round(distance(monde, c, caseCamp(monde, joueur)))} km d’ici. On voit leurs fumées.` });
      }
      equiperVillage(t);
      ordres[t.id] = ordreDe(monde, t, saison, c === caseCamp(monde, t) ? null : c, 10);
      preparerVillage(monde, t, saison, ordres[t.id]);
    }
  }
  for (const t of monde.tribus) {
    if (t.joueur || t.disparue || !t.village || ordres[t.id]) continue;
    if (avecConflits(monde)) { defendre(monde, t); convoiter(monde, t, joueur); negocier(monde, t, (a) => appliquerAction(monde, t, a)); }
    batir(monde, t);
    naviguer(monde, t, saison, joueur);
    if (avecConflits(monde)) pecherAuLoin(monde, t, saison);
    if (avecRencontres(monde)) marcher(monde, t, joueur);
    if (avecMetiers(monde)) tenirAtelier(monde, t);
    if (avecRoutes(monde)) paver(monde, t, joueur);
    ordres[t.id] = ordreDe(monde, t, saison, null, 7);
    preparerVillage(monde, t, saison, ordres[t.id]);
  }
  return ordres;
}

/** Un bon site : de l'eau, de la terre, des vivres, pas trop près des autres… et de préférence à portée de voile du joueur. */
function choisirSite(monde, t, saison, joueur, chezJoueur = false) {
  const { N } = monde;
  // Les eaux où le joueur peut mener ses bateaux en deux saisons.
  const camp = joueur ? caseCamp(monde, joueur) : -1;
  let eaux = null;
  if (chezJoueur) {
    let mouillage = -1;
    let dMin = 9;
    for (let c = 0; c < N * N; c++) if (surEau(monde, c) && distance(monde, c, camp) < dMin) { dMin = distance(monde, c, camp); mouillage = c; }
    eaux = mouillage >= 0 ? portee(monde, mouillage, 55).cout : null;
  }
  const ex = chezJoueur ? null : t.prevu?.tour === monde.survie.tour ? t.prevu.ex : explorerDepuis(monde, monde.survie, t, saison);
  const camps = monde.tribus.filter((o) => o !== t && !o.disparue).map((o) => caseCamp(monde, o));
  let mieux = -1;
  let sMax = 0;
  for (let c = 0; c < N * N; c++) {
    if ((ex && ex.cout[c] === Infinity) || ((c % N) + ((c / N) | 0) * 3) % 5 || raisonInterdite(monde, c)) continue;
    if (camps.some((o) => distance(monde, o, c) < ESPACE)) continue;
    if (chezJoueur && (distance(monde, c, camp) < 20 || distance(monde, c, camp) > 38)) continue;
    let eau = 0;
    let naviguable = false;
    let bon = 0;
    let n = 0;
    for (let dy = -5; dy <= 5; dy++) {
      for (let dx = -5; dx <= 5; dx++) {
        const x = (c % N) + dx;
        const y = ((c / N) | 0) + dy;
        if (x < 0 || y < 0 || x >= N || y >= N) continue;
        const k = y * N + x;
        n++;
        if (surEau(monde, k)) { eau++; naviguable ||= Boolean(eaux?.has(k)); }
        else if (monde.pente[k] < 0.24) bon += monde.fertile[k] ? 1.5 : 1;
      }
    }
    if (eau < 3 || bon < 30) continue;
    const z = reserveZone(monde, monde.survie, c, saison);
    let s = (z.chasse + z.cueillette + z.peche) * (0.6 + Math.min(1, eau / 25) * 0.4) * (0.6 + 0.4 * Math.min(1, bon / n));
    if (chezJoueur) s *= naviguable ? 2.5 : 1;
    else if (joueur) { const d = distance(monde, caseCamp(monde, joueur), c); if (d < 38) s *= 1.6; else if (d < 60) s *= 1.25; }
    if (s > sMax) { sMax = s; mieux = c; }
  }
  return mieux;
}

const conf = (t, o) => t.relations?.[o.id] ?? 0;
/** Ce qu'elle fait pour vivre en paix : réparer, se retirer d'un lieu disputé, offrir, s'allier, aider ses alliées. */
function defendre(monde, t) {
  const v = t.village;
  const tour = monde.survie.tour;
  const faire = (a) => appliquerAction(monde, t, a);
  v.batiments.forEach((b, i) => { if (b.abime != null) faire({ k: 'd', i }); });
  const M = menacesSur(monde, t);
  const fraiches = avecBrigands(monde);
  // Celles que l'on a menacées, ou qui en veulent à quelqu'un, forment des guerriers ; elles les exercent de loin en loin.
  if (avecGuerre(monde) && v.age > 0) {
    const c = corpsDe(t, 1);
    const veut = M.length || v.repit != null || v.guet || monde.tribus.some((o) => o !== t && !o.disparue && o.village && rage(monde, t, o) >= 30);
    if (c.n < (v.age > 2 ? 2 : 1) && veut && t.vivres > t.population * 0.4) faire({ k: 'fo', q: 1, n: 1 });
    if (c.n && c.pts < 3 + v.age && (tour + monde.tribus.indexOf(t)) % 4 === 0 && t.vivres > t.population * 0.6) faire({ k: 'ex', q: 1 });
  }
  monde.tribus.forEach((o, k) => {
    if (o === t || o.disparue || !o.village) return;
    const d = differend(monde, t, o);
    if (d) {
      const menace = M.some((m) => m.de === o);
      const eux = d.colere[o.id];
      // Elle se retire si l'on vient en armes, si le lieu est gardé, ou par amitié.
      if (d.de === t.id && (menace || (eux >= 20 && surveille(monde, o, d.c)) || (eux >= 35 && conf(t, o) >= 20))) faire({ k: 'c', o: k, v: 1 });
      if ((menace || eux >= 45) && t.vivres > t.population * 0.8 && tour - (v.dernierDon ?? -9) >= 3 && faire({ k: 'e', o: k, n: PRESENT })) v.dernierDon = tour;
    }
    // Une voisine se méfie d'elle : un présent, si elle n'est pas trop fière pour cela.
    if (fraiches && !o.joueur && conf(o, t) <= -10 && caractere(monde, t).fond >= 0 && t.vivres > t.population * 0.8 && tour - (v.dernierDon ?? -9) >= 4 && faire({ k: 'e', o: k, n: PRESENT })) v.dernierDon = tour;
    if (!o.joueur && (tour + monde.tribus.indexOf(t)) % 4 === 0 && conf(t, o) >= 40 && conf(o, t) >= 40 && !raisonPacte(monde, t, o) && t.vivres > t.population * 0.7) faire({ k: 's', o: k });
    if (!M.length && allies(t, o) && conf(t, o) >= 10 && t.vivres > t.population * 0.3) faire({ k: 'w', o: k, v: 1 });
  });
  // Ses bateaux quittent les eaux qu'elle a cédées.
  v.batiments.forEach((b, i) => {
    if (b.type !== 'bateau' || b.reste || !estCede(monde, t, b.c)) return;
    let but = -1;
    let dMin = distance(monde, b.c, caseCamp(monde, t)) + 6;
    for (const c of porteeUnite(monde, t, b, PORTEE_VOISINE).cout.keys()) {
      const x = distance(monde, c, caseCamp(monde, t));
      if (x < dMin && !estCede(monde, t, c) && !v.batiments.some((y) => y.c === c)) { dMin = x; but = c; }
    }
    if (but >= 0) faire({ k: 'm', i, c: but });
  });
}
/** Quand la colère ou la faim l'emporte : des guetteurs d'abord, une bande la saison suivante, ou l'on renonce. */
function convoiter(monde, t, joueur) {
  const v = t.village;
  if (v.guet) {
    const { o: k, n } = v.guet;
    const o = monde.tribus[k];
    v.guet = null;
    if (!renonce(monde, t, o)) for (let i = n; i > 0 && !appliquerAction(monde, t, { k: 'x', o: k, n: i }); i--);
    else if (oublierEnvie(monde, t, o), o === joueur) joueur.saison?.village?.evts.push({ genre: 'autres', titre: 'Les guetteurs sont partis', texte: `La ${t.nom.charAt(0).toLowerCase()}${t.nom.slice(1)} ne nous veut plus de mal.` });
    return;
  }
  if (v.raid || menacesSur(monde, t).length) return;
  const autres = monde.tribus.filter((o) => o !== t && !o.disparue && o.village && !allies(t, o) && distance(monde, caseCamp(monde, t), caseCamp(monde, o)) <= PORTEE_RAID);
  if (t.vivres < t.population * 0.2) {
    const riche = autres.filter((o) => conf(t, o) <= 45 && o.vivres >= Math.max(40, o.population * 0.5)).sort((a, b) => b.vivres - a.vivres)[0];
    if (riche && !avecBrigands(monde)) affamer(monde, t, riche);
  }
  const cible = autres.filter((o) => veutGuetter(monde, t, o)).sort((a, b) => rage(monde, t, b) - rage(monde, t, a))[0];
  // Une rivale tente d'abord sa chance avec une petite bande ; contre un village, elle vient plus nombreuse.
  if (cible) guetter(monde, t, cible, (avecBrigands(monde) || motif(monde, t, cible) === 'envie') && cible.village.age < 2 ? 1 : t.population < 45 || (avecGuerre(monde) && cible === joueur && joueur.village.age > 2) ? 3 : 2);
}
/** Les gardes qu'il lui faut pour tenir tête à ceux qu'elle voit venir : [{ a: 'garde', c }]. */
function gardesUtiles(monde, t) {
  const c0 = caseCamp(monde, t);
  const l = [];
  const bande = brigandsVus(monde, t);
  for (const m of avecConflits(monde) ? [...menacesSur(monde, t), ...(bande ? [{ but: bande.but, gens: bande.n }] : [])] : []) {
    let c = c0;
    for (let k = 0; k < monde.N * monde.N; k++) if (distance(monde, k, m.but) < distance(monde, c, m.but) && caseBandeValide(monde, c0, k)) c = k;
    while (l.length < 3 && defense(monde, t, m.but, l).total < m.gens) l.push({ a: 'garde', c });
  }
  return l;
}

/** Au plus deux chantiers par saison, dans l'ordre où un village en a besoin. */
function batir(monde, t) {
  const v = t.village;
  const n = (type) => v.batiments.filter((b) => b.type === type).length;
  const mer = (c) => rendementBateau(monde, t, c, 1);
  const essai = (type, score) => {
    if (raisonBatir(monde, t, type, null)) return false;
    const c = chercher(monde, t, type, score);
    return c >= 0 && appliquerAction(monde, t, { k: 'b', type, c });
  };
  // Une tribu que l'on a menacée se clôt, puis bâtit une tour.
  if (avecConflits(monde) && v.age > 0) {
    const but = menacesSur(monde, t)[0]?.but ?? caseCamp(monde, t);
    const pres = (c) => -distance(monde, c, but);
    if ((v.repit != null || but !== caseCamp(monde, t)) && n('palissade') < 1) essai('palissade', pres);
    else if (v.repit != null && v.age > 1 && n('tour') < 1) essai('tour', pres);
  }
  for (let i = 0; i < 2; i++) {
    if (n('bateau') < 1 && essai('bateau', mer)) continue;
    if (logement(t) <= t.population + 2) { if (essai('hutte')) continue; if (v.bois < 6) break; }
    if (v.age === 0) { if (n('hutte') < 3) { essai('hutte'); continue; } if (n('sechoir') < 1) essai('sechoir'); break; }
    if (n('champ') + n('enclos') < 2 + v.age * 2 && essai('champ', (c) => rendementChamp(monde, c, 2))) continue;
    if (n('bateau') < 2 + v.age && essai('bateau', mer)) continue;
    if (n('cercle') < 1) { essai('cercle'); break; }
    if (avecMetiers(monde) && !v.batiments.some((b) => METIERS[b.type])) {
      const M = (v.metier ??= choisirMetier(monde, t));
      if (M === 'tissage' && n('enclos') < 2 && essai('enclos')) continue;
      if (essai(M, (c) => emplacement(monde, t, M, c).q)) continue;
      if (v.bois < 20) break; // on met de côté pour l'atelier
    }
    if (n('sechoir') < 1 && essai('sechoir')) continue;
    if (v.age >= 2 && n('grenier') < 1) { essai('grenier'); break; }
    if (v.age >= 2 && n('ponton') < 2) { essai('ponton'); break; }
    if (n('reserve') < v.age && essai('reserve')) continue;
    if (v.age >= 3 && n('pont') < 1) essai('pont'); // la Grande Maison, elles ne la bâtissent pas : c'est l'œuvre du joueur
    break;
  }
}
/** Le métier où son pays la rend la meilleure, de préférence un que ses voisines n'ont pas. */
function choisirMetier(monde, t) {
  let mieux = 'poterie';
  let sMax = 0;
  for (const type of Object.keys(METIERS)) {
    const c = chercher(monde, t, type, (x) => emplacement(monde, t, type, x).q);
    if (c < 0) continue;
    // Le tissage attend ses enclos : on compte la laine à venir.
    const q = type === 'tissage' ? Math.max(1, emplacement(monde, t, type, c).q) : emplacement(monde, t, type, c).q;
    const s = q * talentDuPays(monde, type) * 0.45 ** monde.tribus.filter((o) => o !== t && !o.joueur && o.village?.metier === type).length;
    if (s > sMax) { sMax = s; mieux = type; }
  }
  return mieux;
}
/** Quand la faim menace, les artisans retournent aux champs ; ils reviennent avec les bonnes réserves. */
function tenirAtelier(monde, t) {
  t.village.batiments.forEach((b, i) => {
    if (!METIERS[b.type] || b.reste) return;
    if (b.actif && t.vivres < t.population * 0.2) appliquerAction(monde, t, { k: 't', i, v: 0 });
    else if (!b.actif && t.vivres > t.population * 0.6) appliquerAction(monde, t, { k: 't', i, v: 1 });
  });
}
const PAVES = 14;                    // pierre qu'elles gardent toujours pour bâtir
/** Un village ami trace sa part de la route vers le joueur, un bout par saison, quand il a de la pierre en trop. */
function paver(monde, t, joueur) {
  const v = t.village;
  if (!joueur?.village || v.age < 2 || v.pierre < PAVES + 8 || t.contacts?.[joueur.id]?.rencontree == null) return;
  if ((t.relations[joueur.id] ?? 0) < 25 || distance(monde, caseCamp(monde, t), caseCamp(monde, joueur)) > 42 || parRoute(monde, t, joueur)) return;
  const r = traceRoute(monde, t, caseCamp(monde, joueur));
  if (!r?.aretes.length) return;
  const c = jusquOu(monde, r, v.pierre - PAVES);
  if (c < 0 || !appliquerAction(monde, t, { k: 'p', c }) || v.versJoueur) return;
  v.versJoueur = true;
  joueur.saison?.village?.evts.push({ genre: 'autres', titre: 'Une route vers chez nous', texte: `La ${t.nom.charAt(0).toLowerCase()}${t.nom.slice(1)} pave un chemin dans notre direction. Trace le nôtre à sa rencontre.` });
}
const SANS_AVIS = () => 0;
function chercher(monde, t, type, score = SANS_AVIS) {
  let mieux = -1;
  let sMax = -Infinity;
  for (let dy = -RAYON_BATIR; dy <= RAYON_BATIR; dy++) {
    for (let dx = -RAYON_BATIR; dx <= RAYON_BATIR; dx++) {
      const x = t.position.x + dx;
      const y = t.position.y + dy;
      if (x < 0 || y < 0 || x >= monde.N || y >= monde.N) continue;
      const c = y * monde.N + x;
      if (raisonLieu(monde, t, type, c)) continue;
      const s = score(c) - Math.hypot(dx, dy) * 0.01 + (score === SANS_AVIS && avecRoutes(monde) ? 0.2 * (ambition(monde, t, type, c)?.note ?? 0) : 0);
      if (s > sMax) { sMax = s; mieux = c; }
    }
  }
  return mieux;
}

/** Le premier bateau voyage : vers une trouvaille, en visite chez le joueur, ou de retour à la pêche. */
function naviguer(monde, t, saison, joueur) {
  const v = t.village;
  const i = v.batiments.findIndex((b) => b.type === 'bateau' && b.reste === 0);
  if (i < 0) return;
  const b = v.batiments[i];
  const ici = caseCamp(monde, t);
  const p = portee(monde, b.c, PORTEE_VOISINE);
  let but = -1;
  const pres = (c0, rayon) => {
    let m = -1;
    let d = rayon;
    for (const c of p.cout.keys()) { const x = distance(monde, c, c0); if (x < d) { d = x; m = c; } }
    return m;
  };
  // Elle ne va que vers ce qu'elle connaît : nos cartes partagées lui montrent nos trouvailles, un renvoi l'en éloigne.
  const libre = (x) => !avecEngagement(monde) || (t.connu[x.c] && !estRenvoyee(monde, t));
  const q = joueur?.village?.trouvailles.find((x) => libre(x) && distance(monde, x.c, b.c) <= PORTEE_VOISINE + 2 && pres(x.c, 2.5) >= 0);
  const camp = joueur ? caseCamp(monde, joueur) : -1;
  // Un an sur deux environ, on rend visite au joueur s'il est à portée ; sinon on explore l'été.
  const visite = joueur && distance(monde, ici, camp) < 70 && (monde.survie.tour + monde.tribus.indexOf(t) * 3) % 9 < 4;
  if (q) but = pres(q.c, 2.5);
  else if (visite) { if (distance(monde, b.c, camp) > ACCOSTAGE - 2) but = pres(camp, distance(monde, b.c, camp)); }
  else if (objectifs(t).some((o) => /^Naviguer/.test(o.texte) && !o.fait) && distance(monde, b.c, ici) < 12) {
    let m = 0;
    for (const [c, d] of p.cout) if (d > m) { m = d; but = c; }
  } else if (distance(monde, b.c, ici) > 9) but = pres(ici, distance(monde, b.c, ici));
  if (but >= 0 && but !== b.c) appliquerAction(monde, t, { k: 'm', i, c: but });
}

/** Ses autres bateaux vont là où le poisson abonde, même si ces eaux sont aussi celles d'une voisine. */
function pecherAuLoin(monde, t, saison) {
  const v = t.village;
  const premier = v.batiments.findIndex((b) => b.type === 'bateau' && b.reste === 0);
  const flotte = v.batiments.flatMap((b, i) => (b.type === 'bateau' && b.reste === 0 && i !== premier ? [i] : []));
  if (!flotte.length || (monde.survie.tour + monde.tribus.indexOf(t)) % 3) return;
  const i = flotte[Math.floor(monde.survie.tour / 3) % flotte.length];
  const b = v.batiments[i];
  if (b.parti === monde.survie.tour) return;
  let but = -1;
  let mieux = rendementBateau(monde, t, b.c, saison, b) * 1.3 + 0.5;
  for (const c of portee(monde, b.c, PORTEE_VOISINE).cout.keys()) {
    if (distance(monde, c, caseCamp(monde, t)) > 12) continue;
    const g = rendementBateau(monde, t, c, saison, b);
    if (g > mieux && !v.batiments.some((x) => x.c === c)) { mieux = g; but = c; }
  }
  if (but >= 0) appliquerAction(monde, t, { k: 'm', i, c: but });
}

/** Son éclaireur : il explore, vient voir le joueur un an sur deux, et rentre chez lui si on l'a renvoyé. */
function marcher(monde, t, joueur) {
  const v = t.village;
  let i = v.batiments.findIndex((b) => b.type === 'eclaireur');
  if (i < 0) {
    if (v.batiments.filter((b) => b.type === 'hutte').length < 1 || t.vivres < t.population * 0.5 + 10 || raisonBatir(monde, t, 'eclaireur', null)) return;
    const c = chercher(monde, t, 'eclaireur');
    if (c < 0 || !appliquerAction(monde, t, { k: 'b', type: 'eclaireur', c })) return;
    i = v.batiments.length - 1;
  }
  const b = v.batiments[i];
  const tour = monde.survie.tour;
  const ici = caseCamp(monde, t);
  const camp = joueur ? caseCamp(monde, joueur) : -1;
  if (seRepose(monde, b)) return;
  const p = porteeUnite(monde, t, b);
  /** La case où s'arrêter pour s'approcher de `c0`, sans entrer dans le camp ; -1 si l'on n'y gagne rien. */
  const vers = (c0, ecart = 3.5) => {
    let mieux = -1;
    let dMin = distance(monde, b.c, c0) - 1;
    for (const c of p.cout.keys()) {
      const d = distance(monde, c, c0);
      if (d >= dMin || d < ecart || !peutSArreter(monde, b, c) || v.batiments.some((x) => x.c === c) || joueur?.village?.batiments.some((x) => distance(monde, x.c, c) < 2)) continue;
      dMin = d;
      mieux = c;
    }
    return mieux;
  };
  const renvoye = v.renvoi != null && tour - v.renvoi < 8;
  const visite = joueur && !renvoye && distance(monde, ici, camp) < 80 && (t.contacts?.[joueur.id]?.rencontree == null || (tour + monde.tribus.indexOf(t) * 3) % 8 < 3);
  if (visite && distance(monde, b.c, camp) <= 5) return; // il attend qu'on vienne lui parler
  const trouvaille = avecEngagement(monde) && !renvoye ? joueur?.village?.trouvailles.find((x) => t.connu[x.c] && distance(monde, b.c, x.c) <= 26) : null;
  const prise = trouvaille ? vers(trouvaille.c, 0) : -1;
  if (prise >= 0 && distance(monde, prise, trouvaille.c) <= 2.5) { appliquerAction(monde, t, { k: 'm', i, c: prise }); return; }
  let but = visite ? vers(camp) : renvoye ? vers(ici) : -1;
  if (but < 0 && !renvoye) but = capLibre(monde, t, i);
  if (but >= 0 && but !== b.c) appliquerAction(monde, t, { k: 'm', i, c: but });
}

/** Les bras : autant que possible au bois et à la pierre, tant que la saison reste nourrie. */
function ordreDe(monde, t, saison, destination, marge) {
  const s = monde.survie;
  const c0 = destination ?? caseCamp(monde, t);
  const v = t.village;
  const rep = repartitionConseillee(reserveZone(monde, s, c0, saison));
  const besoin = besoinTribu(monde, t, c0, saison);
  const apport = effetsVillage(monde, t, saison, c0).apport;
  const chantiers = [];
  let bandes = null;
  const gardes = gardesUtiles(monde, t);
  const max = marge >= 10 ? 0 : v.age >= 2 ? 4 : 3;
  for (let k = 0; k < max; k++) {
    const a = v.age > 0 && v.pierre < v.bois * 0.8 && k % 2 === 0 ? 'pierre' : 'bois';
    chantiers.push({ a, c: meilleurChantier(monde, t, a, c0, chantiers.map((x) => x.c)) });
  }
  for (;;) {
    const f = placerBandes(monde, s, t, c0, saison, rep, 0, BANDES - chantiers.length - gardes.length);
    bandes = [...f, ...chantiers, ...gardes];
    if (!chantiers.length) break;
    const total = recolteBandes(monde, s, t, c0, saison, bandes).total + apport;
    if (t.vivres + total - besoin > besoin * (saison === 2 ? 0.8 : 0.35)) break;
    chantiers.length = chantiers.length > 2 ? chantiers.length - 2 : 0;
  }
  return { destination, repartition: repartitionDe(bandes), bandes, reponse: null };
}
