// repaire.js — Les brigands que l'on n'a pas délogés s'installent, et grandissent. Sans affichage.
//
// 1. Une bande qui repart libre se fait un repaire, à quelques heures de marche. Un campement d'abord, puis un repaire
//    fortifié, puis un fort : plus on attend, plus ils sont nombreux, et plus leurs murs comptent.
// 2. De là, ils pillent nos caravanes, à moins que nos guerriers les escortent, et les bandes qui rôdent (brigands.js) en sortent.
//    Chaque bande battue les affaiblit, chaque pillage les nourrit.
// 3. On peut le prendre : nos bandes et nos guerriers y vont, et l'endroit devient notre poste, qui tient des terres et garde le pays
//    longtemps. On peut les payer : une année de calme, mais ils en profitent. On peut s'en faire des alliés : ils se battent
//    pour nous et mangent nos vivres, les voisines n'aiment pas cela, et mal nourris ils nous quittent.
//
// État : `monde.repaire` ({ c, n, niveau, tour, monte, paix, amis }), `monde.poste` ({ c, tour }), `monde.repaireApres` ;
// `village.coup`, l'ordre de la saison. Un seul repaire à la fois. Un générateur à part, tiré de la graine.
// Action (voir village.js) : { k: 'rp', v, n } : 0 rompre, 1 donner l'assaut avec n bandes, 2 payer, 3 s'allier.

import { creerAleatoire } from './bruit.js';
import { avecBrigands, brasEnArmes } from './conflits.js';
import { endurcir, corpsDe, guerriersAuCamp, porterLeDeuil, prixDuCombat, renfortGuerriers } from './guerriers.js';
import { SAISONS } from './monde.js';
import { eauCase } from './survie.js';
import { boisAutour } from './village.js';

export const avecRepaires = (monde) => avecBrigands(monde) && monde.repaires != null && monde.survie.tour >= monde.repaires;
export const NIVEAUX = [
  { nom: 'Campement de brigands', part: 0.16, mur: 1, des: 0 },
  { nom: 'Repaire de brigands', part: 0.25, mur: 1.2, des: 10 },
  { nom: 'Fort de brigands', part: 0.36, mur: 1.45, des: 20 },
];
const MONTE = 5;                     // saisons pour passer d'un niveau au suivant
const MAX = 90;
export const TREVE = 4;              // saisons de calme quand on paie
const CALME = 6;                     // saisons sans nouveau repaire, deux fois plus avec un poste
const PREMIER = 10;                  // pas avant la troisième année
const VIENT = 0.12;                  // … puis, à chaque saison sans repaire
const VOL = [0.25, 0.4, 0.55];       // la chance qu'une caravane soit pillée, par niveau
const ESCORTE = 0.6;                 // nos guerriers les tiennent à distance s'ils pèsent au moins cette part d'eux
export const RENOM_AMIS = 12;
export const MAX_BANDES = 4;
const LOIN = 32;                     // km : si nous partons aussi loin, ils nous oublient
export const PORTEE_POSTE = 7;       // km de terres tenues autour du poste

const borne = (x, a, b) => (x < a ? a : x > b ? b : x);
const caseCamp = (m, t) => t.position.y * m.N + t.position.x;
const ecart = (m, a, b) => Math.hypot((a % m.N) - (b % m.N), ((a / m.N) | 0) - ((b / m.N) | 0));
const peuple = (t) => t.village?.peuple ?? t.population;
const SANS_TRIBU = { population: 1000 };
const leJoueur = (monde) => monde.tribus.find((t) => t.joueur && !t.disparue && t.village) ?? null;

/** Ce que pèse le repaire quand on l'attaque : leurs gens, et leurs murs. */
export const forceRepaire = (r) => Math.round(r.n * NIVEAUX[r.niveau].mur);
/** Ce que pèsent `n` de nos bandes, guerriers compris. */
export const gensAssaut = (monde, t, n) => Math.max(1, Math.round(peuple(t) * 0.1 * n)) + renfortGuerriers(t, n);
/** S'ils nous laissent tranquilles en ce moment : parce qu'on les a payés, ou parce que ce sont des amis. */
export const enTreve = (monde) => Boolean(monde.repaire && (monde.repaire.amis || (monde.repaire.paix ?? -1) >= monde.survie.tour));
/** Ce que des brigands amis ajoutent à la défense du camp. */
export const aideBrigands = (monde, t) => (t.joueur && monde.repaire?.amis ? Math.round(monde.repaire.n / 2) : 0);
/** Ce que mangent des brigands amis, chaque saison. */
export const partDesAmis = (r) => Math.ceil(r.n * 0.3);

/** L'issue d'un assaut avec `n` bandes : { gens, force, pris, nous, eux, blessesNous, blessesEux }. */
export function direAssaut(monde, t, n) {
  const r = monde.repaire;
  const gens = gensAssaut(monde, t, n);
  const force = forceRepaire(r);
  const pris = gens >= force;
  const x = prixDuCombat(monde, t, SANS_TRIBU, gens, force, pris ? 'vivres' : 'repousses');
  return { gens, force, pris, nous: x.eux, eux: x.nous, blessesNous: x.blessesEux, blessesEux: x.blessesNous };
}
/** Le plus petit nombre de bandes qui suffit, ou null. */
export const bandesQuilFaut = (monde, t) => [1, 2, 3, 4].find((n) => gensAssaut(monde, t, n) >= forceRepaire(monde.repaire)) ?? null;
export function prixRepaire(monde, v) {
  const { n, niveau } = monde.repaire;
  return v === 2 ? { vivres: Math.ceil(n * 1.2) + 4 } : v === 3 ? { vivres: n + 5, bois: 6 + 4 * niveau } : {};
}
/** Pourquoi on ne peut pas donner cet ordre, ou null. */
export function raisonRepaire(monde, t, a) {
  const r = monde.repaire;
  const v = t.village;
  if (!avecRepaires(monde) || !r || !t.joueur || !v?.conflits) return 'Il n’y a pas de repaire.';
  if (v.coup) return 'On a déjà décidé, cette saison.';
  if (a.v === 0) return r.amis ? null : 'Nous ne leur devons rien.';
  if (r.amis) return 'Ils sont avec nous. Il faudrait d’abord rompre.';
  if (a.v === 1) {
    if (!(a.n >= 1 && a.n <= MAX_BANDES)) return 'Il faut au moins une bande.';
    if (enTreve(monde)) return 'Nous avons donné notre parole.';
    if (t.population < 18) return 'Nous sommes trop peu nombreux.';
    return brasEnArmes(v) + 0.1 * a.n > 0.55 ? 'Il ne resterait plus assez de bras pour la récolte.' : null;
  }
  if (a.v !== 2 && a.v !== 3) return 'Ordre inconnu.';
  if (enTreve(monde)) { if (a.v === 2) return 'Ils sont déjà payés.'; }
  if (a.v === 3 && (v.renom ?? 0) < RENOM_AMIS) return `Ils ne suivent que ceux dont on parle : ${v.renom ?? 0} de renom sur ${RENOM_AMIS}.`;
  const p = prixRepaire(monde, a.v);
  if (t.vivres < p.vivres) return `Il manque ${Math.ceil(p.vivres - t.vivres)} de vivres.`;
  return p.bois && v.bois < p.bois ? `Il manque ${p.bois - v.bois} de bois.` : null;
}
export function appliquerRepaire(monde, t, a) {
  if (raisonRepaire(monde, t, a)) return false;
  const r = monde.repaire;
  const prix = prixRepaire(monde, a.v);
  t.village.coup = { v: a.v, n: a.v === 1 ? a.n : 0, prix, paix: r.paix, amis: r.amis };
  t.vivres -= prix.vivres ?? 0;
  t.village.bois -= prix.bois ?? 0;
  if (a.v === 0) r.amis = false;
  if (a.v === 2) r.paix = monde.survie.tour + TREVE - 1;
  if (a.v === 3) { r.amis = true; r.paix = null; }
  return true;
}
export function annulerRepaire(monde, t) {
  const x = t.village.coup;
  if (!x) return;
  t.vivres += x.prix.vivres ?? 0;
  t.village.bois += x.prix.bois ?? 0;
  monde.repaire.paix = x.paix;
  monde.repaire.amis = x.amis;
  delete t.village.coup;
}

const hasard = (monde) => (monde.repaireRng ??= creerAleatoire(`strates:${monde.graine}:repaire`));
/** Au sec, hors des terres des autres et loin de tout ce qui est bâti ; plutôt haut, plutôt sous les arbres. -1 si rien ne convient. */
function abri(monde, joueur) {
  const rng = hasard(monde);
  let [mieux, sMax] = [-1, -Infinity];
  for (let k = 0; k < 70; k++) {
    const a = rng() * Math.PI * 2;
    const d = 9 + rng() * 4;
    const x = Math.round(joueur.position.x + Math.cos(a) * d);
    const y = Math.round(joueur.position.y + Math.sin(a) * d);
    if (x < 3 || y < 3 || x >= monde.N - 3 || y >= monde.N - 3) continue;
    const c = y * monde.N + x;
    if ([-1, 0, 1].some((dy) => [-1, 0, 1].some((dx) => eauCase(monde, c + dy * monde.N + dx)))) continue;
    if (monde.tribus.some((t) => !t.disparue && ((t !== joueur && ecart(monde, caseCamp(monde, t), c) < 7) || t.village?.batiments.some((b) => ecart(monde, b.c, c) < 3)))) continue;
    const s = 2 * Math.min(1, boisAutour(monde, c)) - 3 * Math.min(1, monde.pente[c]) + rng();
    if (s > sMax) { sMax = s; mieux = c; }
  }
  return mieux;
}
/** Une bande repart libre : elle s'installe. Renvoie vrai si un repaire est né. */
export function sInstaller(monde, n, tour) {
  const joueur = leJoueur(monde);
  if (!avecRepaires(monde) || !joueur || monde.repaire || tour < (monde.repaireApres ?? 0)) return false;
  const c = abri(monde, joueur);
  if (c < 0) return false;
  monde.repaire = { c, n: Math.max(4, Math.round(n * 0.8)), niveau: 0, tour, monte: tour, paix: null, amis: false };
  return true;
}
/** Une bande sortie du repaire est revenue : battue, il lui manque du monde ; chargée de vivres, d'autres la rejoignent. */
export function retourAuRepaire(monde, b, fin) {
  const r = monde.repaire;
  if (!r) return;
  r.n = Math.max(3, Math.round(r.n + b.n * ({ deloges: -0.6, repousses: -0.3 }[fin] ?? 0.15)));
}

/** À la fin d'une saison, après les bandes qui rôdent : l'assaut, les vols, puis ils grandissent. */
export function apresRepaire(monde, bilans) {
  if (!avecBrigands(monde) || monde.repaires == null) return;
  const t = leJoueur(monde);
  const r = monde.repaire;
  if (!t) return;
  const v = t.village;
  const ordre = v.coup;
  delete v.coup;
  const tour = monde.survie.tour - 1;
  const rng = hasard(monde);
  if (!r) {
    // Même chez qui déloge tous les rôdeurs, des gens chassés d'ailleurs finissent par s'installer.
    if (!avecRepaires(monde) || v.age < 1 || tour < monde.repaires + PREMIER || rng() >= VIENT || monde.bande || !sInstaller(monde, Math.max(5, peuple(t) * 0.12), tour)) return;
    const texte = 'Des gens sans tribu dressent un campement à quelques heures de marche. Mieux vaut les en chasser avant qu’ils grandissent.';
    bilans.find((b) => b.tribu === t)?.village?.evts.push({ genre: 'autres', titre: 'Des brigands s’installent', texte, danger: true, repaire: monde.repaire.c });
    t.journal?.push({ tour, quand: `${SAISONS[tour % 4]}, an ${Math.floor(tour / 4) + 1}`, texte: `Des brigands s’installent : ${texte}`, type: 'perte' });
    return;
  }
  const [vol, laquelle] = [rng(), rng()]; // toujours deux tirages : rien d'autre ne décale la suite
  const bilan = bilans.find((b) => b.tribu === t);
  const dire = (titre, texte, plus = {}) => {
    bilan?.village?.evts.push({ genre: 'autres', titre, texte, repaire: r.c, ...plus });
    t.journal?.push({ tour, quand: `${SAISONS[tour % 4]}, an ${Math.floor(tour / 4) + 1}`, texte: `${titre} : ${texte}`, type: plus.danger ? 'perte' : 'autres' });
  };
  const moral = (n) => { t.moral = borne(t.moral + n, 0, 100); };
  const connues = monde.tribus.filter((o) => o !== t && !o.disparue && o.village && o.contacts?.[t.id]?.rencontree != null && ecart(monde, caseCamp(monde, o), r.c) <= 45);
  const lier = (n) => { for (const o of connues) o.relations[t.id] = borne((o.relations[t.id] ?? 0) + n, -100, 100); };
  const vie = (x) => (x.nous ? ` ${x.nous} des nôtres ${x.nous > 1 ? 'sont morts' : 'est mort'}.` : x.blessesNous ? ` ${x.blessesNous} blessé${x.blessesNous > 1 ? 's' : ''}, aucun mort.` : '');

  if (ordre?.v === 1) {
    const x = direAssaut(monde, t, ordre.n);
    porterLeDeuil(monde, t, x.nous, x.blessesNous, tour);
    if (corpsDe(t, 1)) corpsDe(t, 1).actif = tour;
    endurcir(t, 1, x.pris ? 3 : -1, x.pris ? 'Un repaire pris' : 'Repoussés devant un repaire', tour);
    if (x.pris) {
      const [vivres, bois, pierre] = [r.n * 3, r.n, Math.ceil(r.n / 2)];
      const venus = Math.max(0, Math.round((r.n - x.eux) * 0.15));
      t.vivres += vivres;
      v.bois += bois;
      v.pierre += pierre;
      t.population += venus;
      const dernier = t.bilans?.at(-1);
      if (dernier) dernier.population = t.population;
      v.renom = (v.renom ?? 0) + 6 + 4 * r.niveau;
      moral(6);
      lier(6);
      monde.poste = { c: r.c, tour };
      monde.repaire = null;
      monde.repaireApres = tour + 2 * CALME;
      monde.bandeApres = Math.max(monde.bandeApres ?? 0, tour + CALME);
      dire('Le repaire est à nous !', `Nous étions ${x.gens}, ils tenaient ${x.force}. On y trouve ${vivres} vivres, ${bois} de bois et ${pierre} de pierre${venus ? `, et ${venus > 1 ? `${venus} d’entre eux nous rejoignent` : 'l’un d’eux nous rejoint'}` : ''}. L’endroit devient notre poste : +${6 + 4 * r.niveau} de renom.${vie(x)}`, { genre: 'defense', grande: false });
      return;
    }
    r.n = Math.max(3, r.n - x.eux);
    moral(-4);
    dire('Repoussés devant le repaire', `Nous étions ${x.gens}, ils tenaient ${x.force}. Il leur manque ${x.eux} hommes.${vie(x)}`, { danger: true });
  } else if (ordre?.v === 3) {
    lier(-8);
    dire('Des brigands à notre service', `Ils sont ${r.n}, et défendront le camp avec nous. Il faudra les nourrir. Les voisines n’aiment pas cela : −8 de confiance.`);
  } else if (ordre?.v === 0) {
    dire('Chacun de son côté', 'Les brigands ne nous doivent plus rien. Gare à eux.', { danger: true });
  }
  // Nous sommes partis ailleurs : ils nous oublient.
  if (ecart(monde, caseCamp(monde, t), r.c) > LOIN) { monde.repaire = null; monde.repaireApres = tour + CALME; return; }

  if (r.amis) {
    const part = partDesAmis(r);
    lier(-1);
    if (t.vivres >= part + t.population * 0.3) t.vivres -= part;
    else {
      r.amis = false;
      dire('Les brigands nous quittent', `Il n’y avait pas de quoi les nourrir : il fallait ${part} vivres. Ils reprennent leurs habitudes.`, { danger: true });
    }
    // Au service d'une tribu, ils ne font que combler leurs pertes.
    if (r.amis && r.n < Math.min(30, peuple(t) * 0.12)) r.n++;
    return;
  }
  const treve = (r.paix ?? -1) >= tour;
  if (!treve) {
    // Une caravane qui passe : ils prennent ce qu'elle rapportait, sauf si des guerriers l'escortent.
    const parties = (v.caravanes ?? []).filter((c) => c.dernier?.tour === tour);
    if (parties.length && vol < VOL[r.niveau] && ordre?.v !== 1) {
      const c = parties[Math.floor(laquelle * parties.length)];
      const chez = monde.tribus[c.o].nom.replace(/^T/, 't');
      if (guerriersAuCamp(t) >= r.n * ESCORTE) dire('L’escorte a tenu bon', `Des brigands guettaient notre caravane sur la route de la ${chez}. En voyant nos guerriers, ils sont restés cachés.`, { genre: 'defense' });
      else {
        const pris = {};
        for (const [x, q] of Object.entries(c.dernier.recoit)) {
          const ou = x === 'vivres' ? t : x === 'bois' || x === 'pierre' ? v : v.biens;
          const n = Math.floor(Math.min(ou?.[x] ?? 0, q));
          if (n > 0) { ou[x] -= n; pris[x] = n; }
        }
        const total = Object.values(pris).reduce((a, b) => a + b, 0);
        if (total) {
          r.n += 1 + Math.floor(total / 12);
          moral(-2);
          bilan?.village?.gains.push({ c: r.c, n: -total, a: 'perte' });
          dire('Une caravane pillée', `Sur la route de la ${chez}, les brigands ont pris tout ce qu’elle rapportait : ${Object.entries(pris).map(([x, n]) => `${n} ${{ vivres: 'vivres', bois: 'de bois', pierre: 'de pierre', pots: 'pots', etoffes: 'étoffes', outils: 'outils' }[x] ?? x}`).join(', ')}. Des guerriers l’escorteraient.`, { danger: true });
        }
      }
    }
  }
  // Ils grandissent ; payés, un peu plus vite.
  const max = Math.min(MAX, Math.max(6, Math.round(peuple(t) * NIVEAUX[r.niveau].part)));
  if (r.n < max) r.n = Math.min(max, Math.round(r.n + 1 + r.n * (treve ? 0.08 : 0.04)));
  if (r.niveau < 2 && tour - r.monte >= MONTE && r.n >= 0.6 * max && r.n >= NIVEAUX[r.niveau + 1].des) {
    r.niveau++;
    r.monte = tour;
    dire(r.niveau === 1 ? 'Le repaire se fortifie' : 'Les brigands ont un fort', `Ils sont ${r.n}, derrière ${r.niveau === 1 ? 'une palissade' : 'des murs et une tour'}. Plus on attend, plus il sera dur de les en déloger.`, { danger: true });
  }
  if (r.paix === tour) dire('La trêve s’achève', 'Ce que l’on a donné aux brigands est mangé. Ils recommenceront bientôt.', { danger: true });
}
