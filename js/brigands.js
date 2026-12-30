// brigands.js — Des gens sans tribu, qui vivent de rapines. Eux seuls frappent au hasard. Sans affichage.
//
// 1. Une bande se montre quand on ne l'attend pas, chez nous ou chez une voisine : son heure, son nombre et sa cachette viennent
//    du hasard de la partie. On la voit une saison à l'avance ; à la fin de cette saison, elle frappe. La toute première est pour nous.
// 2. Avec eux, ni présent, ni pacte, ni parole. On garde le camp, on se met à l'abri, ou l'on va les déloger : des gardes postés
//    près de leur cachette, et les guerriers y vont avec eux. On y retrouve ce qu'ils avaient volé, et tout le pays respire.
// 3. Prêter des gardes à une voisine qu'ils menacent, alliée ou non, vaut mieux qu'un présent.
//
// 4. Ceux que l'on n'a pas délogés s'installent : voir repaire.js. Les bandes suivantes sortent alors de là.
//
// Leurs attaques ne changent rien entre les tribus : la guerre entre elles vient de la confiance (confiance.js).
// État : `monde.bande` ({ c, n, tour, cible, but }) et `monde.bandeApres` (pas avant cette saison). Un générateur à part.

import { avecBrigands, avecGuerre, defense, exposee, issue, menacesSur, viserDepuis } from './conflits.js';
import { corpsDe, endurcir, gensCorps, porterLeDeuil, prixDuCombat, seMetALAbri } from './guerriers.js';
import { recompenser } from './tactiques.js';
import { creerAleatoire } from './bruit.js';
import { avecRepaires, enTreve, retourAuRepaire, sInstaller } from './repaire.js';
import { SAISONS } from './monde.js';
import { caseBandeValide, eauCase } from './survie.js';
import { boisAutour } from './village.js';

export { avecBrigands };
const PREMIERS = 4;                  // jamais la première année
const PREMIERE = 9;                  // la première bande est pour nous, et ne tarde pas plus que cela
const CALME = 4;                     // saisons après un passage
const CHANCE = 0.34;                 // … puis, à chaque saison
const CHEZ_NOUS = 0.72;              // le reste du temps, c'est une voisine qu'ils visent
export const PORTEE_ASSAUT = 2.5;    // km : des gardes à cette distance de leur cachette vont les déloger
const PAYS = 60;                     // km : les voisines dont on entend parler
const SANS_TRIBU = { population: 1000 }; // de quoi compter leurs pertes

const caseCamp = (m, t) => t.position.y * m.N + t.position.x;
const ecart = (m, a, b) => Math.hypot((a % m.N) - (b % m.N), ((a / m.N) | 0) - ((b / m.N) | 0));
const peuple = (t) => t.village?.peuple ?? t.population;
const borne = (x, a, b) => (x < a ? a : x > b ? b : x);
const minuscule = (s) => s.charAt(0).toLowerCase() + s.slice(1);
const rencontree = (t, o) => t.contacts?.[o.id]?.rencontree != null;

/** La bande que l'on voit rôder autour de `t` en ce moment, ou null. */
export const brigandsVus = (monde, t) => (t?.village && !t.disparue && avecBrigands(monde) && monde.bande && monde.tribus[monde.bande.cible] === t ? monde.bande : null);
/** Les gardes postés près de leur cachette. */
const assaillants = (monde, b, bandes) => bandes.filter((x) => x.a === 'garde' && x.c >= 0 && ecart(monde, x.c, b.c) <= PORTEE_ASSAUT).length;
/**
 * Ce qui arriverait si la saison finissait avec ces bandes : { n, force, parts, protege, assaut, fin }.
 * `assaut` : ceux qui vont à leur cachette (0 : personne). `fin` : 'deloges', 'abri', 'repousses', 'vivres' ou 'degats'.
 * `casse` : il y a là un bâtiment qu'ils abîmeraient.
 */
export function direBrigands(monde, t, bandes = [], bientot = true, tour = monde.survie.tour) {
  const b = monde.bande;
  const d = defense(monde, t, b.but, bandes, bientot);
  const n = assaillants(monde, b, bandes);
  const guerriers = n ? gensCorps(t, 1, t.village.raid?.n ?? 0) : 0;
  const assaut = n ? Math.max(1, Math.round(n * peuple(t) * 0.1)) + guerriers : 0;
  const fin = assaut >= b.n ? 'deloges' : seMetALAbri(monde, t, tour) ? 'abri' : issue(b.n, d.total);
  return { n: b.n, force: d.total, parts: d.parts, protege: d.protege, assaut, fin, casse: Boolean(exposee(monde, t, b.but, bientot)) };
}
/** Ce qu'il en coûterait en vies : { nous, eux, blessesNous, blessesEux }, ou null sans les règles de la guerre. */
export function pertesBrigands(monde, t, r) {
  if (!avecGuerre(monde)) return null;
  return prixDuCombat(monde, SANS_TRIBU, t, r.n, r.fin === 'deloges' ? r.assaut : r.force, r.fin === 'deloges' ? 'repousses' : r.fin, r.fin !== 'deloges' && r.protege);
}

/** À la fin d'une saison, avant les conflits : ceux que l'on voyait frappent, ou d'autres se montrent. */
export function apresBrigands(monde, bilans) {
  if (!avecBrigands(monde)) return;
  const tour = monde.survie.tour - 1;
  const rng = monde.brigandsRng ??= creerAleatoire(`strates:${monde.graine}:brigands`);
  const joueur = monde.tribus.find((t) => t.joueur && !t.disparue && t.village) ?? null;
  const dire = (t, titre, texte, plus = {}) => {
    bilans.find((b) => b.tribu === t)?.village?.evts.push({ genre: 'autres', titre, texte, ...plus });
    t.journal?.push({ tour, quand: `${SAISONS[tour % 4]}, an ${Math.floor(tour / 4) + 1}`, texte: `${titre} : ${texte}`, type: plus.danger ? 'perte' : 'autres' });
  };
  if (monde.bande) {
    const b = monde.bande;
    const t = monde.tribus[b.cible];
    if (b.repaire && t === joueur && (monde.repaire?.amis || (monde.repaire?.paix ?? -1) >= tour)) dire(t, 'La bande rentre', 'Les brigands tiennent parole : ils sont repartis sans rien prendre.', { genre: 'defense', repaire: monde.repaire.c });
    else if (t && !t.disparue && t.village) {
      const fin = frapper(monde, t, b, tour, bilans.find((x) => x.tribu === t), dire, joueur);
      if (b.repaire) retourAuRepaire(monde, b, fin);
      else if (fin !== 'deloges' && sInstaller(monde, b.n, tour)) dire(joueur, 'Des brigands s’installent', 'Ils n’ont pas quitté le pays : ils dressent un campement à quelques heures de marche. Mieux vaut les en chasser avant qu’ils grandissent.', { danger: true, repaire: monde.repaire.c });
    }
    monde.bande = null;
    monde.bandeApres = tour + CALME;
    return;
  }
  if (!joueur || tour < Math.max(monde.brigands + PREMIERS, monde.bandeApres ?? 0)) return;
  // Le hasard décide d'abord, puis l'on regarde s'il y a de la place : un seul danger à la fois.
  const [vient, chez, qui, combien] = [rng(), rng(), rng(), rng()];
  const premiere = monde.bandeApres == null;
  if (vient >= CHANCE && !(premiere && tour >= monde.brigands + PREMIERE)) return;
  const voisines = monde.tribus.filter((o) => o !== joueur && !o.disparue && o.village && rencontree(joueur, o) && ecart(monde, caseCamp(monde, joueur), caseCamp(monde, o)) <= PAYS);
  const r = avecRepaires(monde) ? monde.repaire : null;
  const treve = r && enTreve(monde); // payés ou amis : ils vont chez les autres
  if (treve && !voisines.length) return;
  const cible = !treve && (premiere || chez < CHEZ_NOUS || !voisines.length) ? joueur : voisines[Math.floor(qui * voisines.length)];
  if (menacesSur(monde, cible).length || (cible === joueur && (monde.betes || monde.fleau))) return;
  const c = cachette(monde, cible, rng);
  if (c < 0) return;
  monde.bande = { c, n: r ? Math.max(3, Math.round(r.n * (0.5 + 0.25 * combien))) : Math.round(borne(peuple(cible) * (0.08 + 0.14 * combien), 4, 60)), ...(r ? { repaire: true } : {}), tour, cible: monde.tribus.indexOf(cible), but: viserDepuis(monde, cible, c) };
}
/** À quelques kilomètres du camp, au sec, loin des bâtiments, et de préférence sous les arbres. -1 si rien ne convient. */
function cachette(monde, t, rng) {
  const c0 = caseCamp(monde, t);
  let mieux = -1;
  let sMax = -1;
  // Une grande ville occupe tout le pays : ils se cachent alors plus près des dernières maisons, puis plus près du camp.
  for (let k = 0; k < 60 && (k < 40 || mieux < 0); k++) {
    const a = rng() * Math.PI * 2;
    const r = (k < 40 ? 5 : 3.6) + rng() * 1.9;
    const x = Math.round(t.position.x + Math.cos(a) * r);
    const y = Math.round(t.position.y + Math.sin(a) * r);
    if (x < 2 || y < 2 || x >= monde.N - 2 || y >= monde.N - 2) continue;
    const c = y * monde.N + x;
    if (!caseBandeValide(monde, c0, c, t) || t.village.batiments.some((b) => b.type !== 'bateau' && ecart(monde, b.c, c) < (k < 30 ? 2 : 1.1))) continue;
    const mouille = [-1, 0, 1].reduce((s, dy) => s + [-1, 0, 1].filter((dx) => eauCase(monde, c + dy * monde.N + dx)).length, 0);
    const s = 2 * Math.min(1, boisAutour(monde, c)) + (mouille ? 0 : 1) + rng() * 0.5;
    if (s > sMax) { sMax = s; mieux = c; }
  }
  return mieux;
}
/** La bande frappe `t`, ou `t` l'a délogée avant. */
function frapper(monde, t, b, tour, bilan, dire, joueur) {
  const nom = `la ${minuscule(t.nom)}`;
  const r = direBrigands(monde, t, bilan?.bandes ?? [], false, tour);
  const prix = pertesBrigands(monde, t, r);
  const moral = (n) => { t.moral = borne(t.moral + n, 0, 100); };
  const renom = (x, n) => { if (x.joueur) x.village.renom = Math.max(0, (x.village.renom ?? 0) + n); };
  const deuil = !prix || r.fin === 'abri' ? '' : prix.nous ? ` ${prix.nous} des nôtres ${prix.nous > 1 ? 'sont morts' : 'est mort'}.` : prix.blessesNous ? ` ${prix.blessesNous} blessé${prix.blessesNous > 1 ? 's' : ''}, aucun mort.` : ' Aucun des nôtres n’est tombé.';
  if (prix) {
    porterLeDeuil(monde, t, prix.nous, prix.blessesNous, tour);
    endurcir(t, 1, { deloges: 2, repousses: 1, abri: 0 }[r.fin] ?? -2, { deloges: 'Des brigands délogés', repousses: 'Des brigands repoussés' }[r.fin] ?? 'Débordés par des brigands', tour);
    if (corpsDe(t, 1)) corpsDe(t, 1).actif = tour;
    if (t.joueur && bilan) bilan.guerre = { ...prix, defend: true, fin: r.fin, brigands: true };
  }
  if (r.fin === 'deloges') {
    const vivres = b.n * 2;
    const bois = Math.ceil(b.n / 2);
    t.vivres += vivres;
    t.village.bois += bois;
    moral(4);
    renom(t, 4);
    // Tout le pays dort mieux : les voisines s'en souviennent.
    const contentes = monde.tribus.filter((o) => o !== t && !o.disparue && o.village && rencontree(o, t) && ecart(monde, caseCamp(monde, o), caseCamp(monde, t)) <= 45);
    for (const o of contentes) o.relations[t.id] = borne((o.relations[t.id] ?? 0) + 4, -100, 100);
    dire(t, 'Brigands délogés !', `Nous étions ${r.assaut}, eux ${b.n}. Leur cachette rend ${vivres} vivres et ${bois} de bois. +4 de renom${contentes.length ? ', et les voisines nous font plus confiance' : ''}.${deuil}`, { genre: 'defense' });
  } else if (r.fin === 'repousses') {
    moral(3);
    renom(t, 2);
    dire(t, 'Brigands repoussés', `Ils étaient ${b.n}, nous tenions ${r.force}. Ils sont repartis les mains vides.${deuil}${recompenser(t, b.n, tour)}`, { genre: 'defense' });
  } else {
    const dur = r.fin !== 'vivres';
    const pris = Math.round(Math.min(t.vivres * (dur ? 0.3 : 0.18), b.n * (dur ? 2 : 1.2)));
    const casse = r.fin === 'degats' ? exposee(monde, t, b.but) : null;
    t.vivres -= pris;
    moral(r.fin === 'degats' ? -6 : r.fin === 'abri' ? -2 : -3);
    if (casse) { casse.abime = tour; if (casse.actif) { casse.actif = false; casse.reprend = true; } }
    if (pris) bilan?.village?.gains.push({ c: b.but, n: -pris, a: 'perte' });
    dire(t, 'Des brigands au camp', `${pris ? `Ils ont pris ${pris} vivres` : 'Ils n’ont rien trouvé à prendre'}. ${r.fin === 'abri' ? 'Tout le monde était à l’abri : personne n’est blessé.' : `Ils étaient ${b.n}, nous tenions ${r.force}.${deuil}`}${casse ? ' Un bâtiment est abîmé : touche-le pour le réparer.' : ''}`, { danger: true });
  }
  // Ceux qui ont prêté des gardes, alliés ou non : on ne l'oublie pas.
  for (const p of monde.tribus) {
    if (p === t || p.disparue || !p.village?.renforts?.some((x) => x.o === t.id)) continue;
    t.relations[p.id] = borne((t.relations[p.id] ?? 0) + 16, -100, 100);
    t.souvenirs?.push({ tour, autre: p.id, texte: 'Leurs gardes nous ont aidés contre les brigands.', valeur: 16 });
    p.village.renforts = p.village.renforts.filter((x) => x.o !== t.id);
    renom(p, 3);
    dire(p, 'Nos gardes rentrent', `${nom.charAt(0).toUpperCase()}${nom.slice(1)} n’oubliera pas notre aide contre les brigands.${p.joueur ? ' +3 de renom.' : ''}`, { genre: 'defense' });
  }
  if (joueur && t !== joueur && rencontree(joueur, t) && !['deloges', 'repousses'].includes(r.fin)) dire(joueur, 'Des brigands chez les voisins', `Une bande sans tribu a pillé ${nom}.`);
  return r.fin;
}
