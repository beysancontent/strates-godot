// union.js — Réunir les tribus : par la confiance (l'union) ou par la force (le tribut, puis leurs terres et leurs gens). Sans affichage ni hasard.
//
// 1. L'union se propose à une tribu plus petite qui nous fait vraiment confiance. Une fête, et ses gens sont les nôtres à la fin de la saison.
// 2. Une tribu battue deux fois en quatre ans peut être soumise : elle paie un tribut chaque saison et ne nous attaque plus.
//    Son `joug` monte de saison en saison. Le commerce, un présent ou nos guerriers le font baisser ; à 100, elle se révolte.
// 3. Battue trois fois, ou soumise et calme depuis deux ans, elle peut être prise : ses terres et ses gens sont à nous.
//    Mais ses gens gardent leur `rancune` : le moral et les fêtes l'effacent ; à 100, la plupart s'en vont avec des vivres.
// 4. Les autres tribus voient tout cela, et se méfient.
// Dans les deux cas, leur camp devient un de nos hameaux.
//
// Actions (voir village.js) : { k: 'un', o } proposer l'union ; { k: 'so', o, v } soumettre (1), prendre (2), rendre sa liberté (0).
// État : `v.union` et `v.soumet`, l'ordre de la saison ; `tribut` ({ a, tour, joug }) dans le village soumis ;
// `v.conquis`, les peuples pris qui ne sont pas encore des nôtres ([{ nom, gens, tour, rancune }]).
// Rien ne naît sans l'une de ces actions : une ancienne partie se rejoue à l'identique, sans champ de sauvegarde.

import { allies, avecConflits, ouvrir } from './conflits.js';
import { noterFait } from './histoire.js';
import { heriter } from './inventions.js';
import { SAISONS } from './monde.js';
import { unir } from './relations.js';

export const CONFIANCE_UNION = 60;
export const PORTEE_UNION = 60;      // km
export const PART_UNION = 0.7;       // une tribu ne nous rejoint que si elle est plus petite que cette part de la nôtre
const PACTE_ANCIEN = 4;              // saisons d'alliance qui valent des mariages
const MEMOIRE = 16;                  // saisons pendant lesquelles une victoire compte
export const VICTOIRES = [0, 2, 3];  // ce qu'il faut pour un tribut, puis pour tout prendre
const PLUS_FORTS = 1.2;              // on ne tient pas une tribu aussi nombreuse que nous
const PATIENCE = 8;                  // saisons de tribut calme avant de pouvoir la prendre sans la battre encore
const CALME = 40;                    // le joug sous lequel elle est calme
export const GRONDE = 60;            // … et celui où l'on prévient
export const MAX_SOUMISES = 3;

const borne = (x, a, b) => (x < a ? a : x > b ? b : x);
const minuscule = (s) => s.charAt(0).toLowerCase() + s.slice(1);
const la = (t) => `la ${minuscule(t.nom)}`;
const La = (t) => `La ${minuscule(t.nom)}`;
const conf = (t, o) => t.relations?.[o.id] ?? 0;
const lier = (t, o, d) => { t.relations[o.id] = borne(Math.round(conf(t, o) + d), -100, 100); };
const rencontree = (t, o) => t.contacts?.[o.id]?.rencontree != null;
const caseCamp = (m, t) => t.position.y * m.N + t.position.x;
const ecart = (a, b) => Math.hypot(a.position.x - b.position.x, a.position.y - b.position.y);
const s = (n) => (n > 1 ? 's' : '');

// ── L'union ─────────────────────────────────────────────────────────────────
export const coutUnion = (t, o) => ({ bois: 8 + 2 * t.village.age, vivres: Math.ceil((t.population + o.population) * 0.2) });
/** Ce qu'il faut pour que `o` nous rejoigne : [{ texte, fait, ou }], à montrer tel quel. */
export function etapesUnion(monde, t, o) {
  const c = Math.max(0, Math.round(conf(o, t)));
  const pacte = t.village.pactes?.[o.id];
  const max = Math.floor(t.population * PART_UNION);
  const age = pacte ? monde.survie.tour - pacte.tour : 0;
  return [
    { texte: `Sa confiance : ${c} sur ${CONFIANCE_UNION}`, fait: conf(o, t) >= CONFIANCE_UNION },
    { texte: (t.contacts?.[o.id]?.parente ?? 0) >= 1 ? 'Des mariages entre nous' : `Un pacte d’un an${pacte ? ` : encore ${Math.max(0, PACTE_ANCIEN - age)} saison${s(PACTE_ANCIEN - age)}` : ', ou des mariages'}`, fait: (t.contacts?.[o.id]?.parente ?? 0) >= 1 || age >= PACTE_ANCIEN },
    { texte: `Plus petite que nous : ${o.population} personnes, ${max} au plus`, fait: o.population <= max },
    ...(ecart(t, o) > PORTEE_UNION ? [{ texte: `Trop loin : ${Math.round(ecart(t, o))} km, ${PORTEE_UNION} au plus`, fait: false }] : []),
  ];
}
/** Pourquoi on ne peut pas proposer l'union à `o`, ou null. */
export function raisonUnion(monde, t, o) {
  if (!avecConflits(monde) || !o || o === t || o.disparue) return 'Personne à qui le proposer.';
  if (!rencontree(t, o)) return 'On ne les a jamais rencontrés.';
  if (!o.village) return 'Ils sont encore nomades.';
  if (t.village.age < 1) return 'Il faut d’abord devenir un hameau.';
  if (t.village.union || t.village.soumet) return 'C’est assez pour une saison.';
  if (monde.tribus[t.village.raid?.o] === o || monde.tribus[o.village.raid?.o] === t) return 'Une bande est en marche entre nous.';
  if (etapesUnion(monde, t, o).some((e) => !e.fait)) return 'Elle n’est pas encore prête.';
  const prix = coutUnion(t, o);
  if (t.village.bois < prix.bois) return `Il manque ${prix.bois - t.village.bois} de bois pour la fête.`;
  return t.vivres < prix.vivres ? `Il manque ${Math.ceil(prix.vivres - t.vivres)} de vivres pour la fête.` : null;
}

// ── Soumettre ───────────────────────────────────────────────────────────────
/** À qui `o` paie-t-elle un tribut ? */
export const soumiseA = (o, t) => Boolean(o?.village?.tribut && o.village.tribut.a === t.id);
export const soumises = (monde, t) => monde.tribus.filter((o) => !o.disparue && soumiseA(o, t));
/** Nos victoires chez elle, assez récentes pour qu'elle s'en souvienne. */
export const victoiresSur = (monde, t, o) => (monde.histoire?.faits ?? []).filter((f) => f.genre === 'raid' && f.a === t.id && f.b === o.id && f.pris && monde.survie.tour - f.tour <= MEMOIRE).length;
/** Ce que `o` donne chaque saison : une part de ses vivres, et le bois et la pierre que ses gens tirent pour nous. */
export const tributDe = (o) => ({ vivres: Math.floor(Math.min(o.vivres * 0.3, o.population * 0.25)), bois: Math.floor(o.population / 15), pierre: Math.floor(o.population / 30) });
/** Pourquoi on ne peut pas soumettre `o` (v = 1), la prendre (2) ou lui rendre sa liberté (0), ou null. */
export function raisonSoumettre(monde, t, o, v = 1) {
  if (!avecConflits(monde) || !o || o === t || o.disparue || !o.village) return 'Personne à soumettre.';
  if (t.village.union || t.village.soumet) return 'C’est assez pour une saison.';
  if (v === 0) return soumiseA(o, t) ? null : 'Elle est libre.';
  if (v !== 1 && v !== 2) return 'On ne sait pas faire cela.';
  if (allies(t, o)) return 'C’est une alliée.';
  if (v === 1 && soumiseA(o, t)) return 'Elle paie déjà.';
  if (monde.tribus[t.village.raid?.o] === o) return 'Notre bande est encore en marche.';
  if (v === 1 && soumises(monde, t).length >= MAX_SOUMISES) return `Pas plus de ${MAX_SOUMISES} tribus à la fois.`;
  const n = victoiresSur(monde, t, o);
  const tr = soumiseA(o, t) ? o.village.tribut : null;
  const calme = v === 2 && tr && monde.survie.tour - tr.tour >= PATIENCE && tr.joug < CALME;
  if (n < VICTOIRES[v] && !calme) return `${n} victoire${s(n)} chez elle sur ${VICTOIRES[v]}, en quatre ans${tr ? `. Ou ${PATIENCE} saisons de tribut dans le calme` : ''}.`;
  return t.population < o.population * PLUS_FORTS ? `Nous sommes ${t.population}, eux ${o.population} : trop nombreux pour nous.` : null;
}
/** Ce qui change le joug d'une tribu soumise cette saison : [{ n, texte }]. */
export function pesees(monde, t, o, tour = monde.survie.tour) {
  const l = [{ n: 7, texte: 'le tribut' }];
  const k = monde.tribus.indexOf(o);
  const plus = (n, texte) => { if (n) l.push({ n, texte }); };
  if (t.population < o.population * PLUS_FORTS) plus(6, 'nous ne sommes plus assez nombreux');
  if (o.vivres < o.population * 0.2) plus(6, 'ils ont faim');
  plus(-Math.min(3, t.village.corps?.guerre?.n ?? 0), 'nos guerriers');
  const faits = (t.village.echanges ?? []).filter((e) => e.o === k && e.tour === tour);
  if (faits.some((e) => Object.keys(e.recoit).length) || t.village.caravanes?.some((c) => c.o === k && c.voyages)) plus(-4, 'le commerce');
  if (faits.some((e) => !Object.keys(e.recoit).length)) plus(-25, 'notre présent');
  return l;
}
/** Ce qui change la rancune des gens que l'on a pris : [{ n, texte }]. */
export function rancoeurs(monde, t, faim = false, tour = monde.survie.tour) {
  const l = [t.moral >= 70 ? { n: -7, texte: 'on vit bien ici' } : t.moral >= 50 ? { n: 3, texte: 'le moral n’est pas assez haut' } : { n: 10, texte: 'le moral est bas' }];
  if (faim) l.push({ n: 15, texte: 'la faim' });
  if (t.village.fete?.tour === tour) l.push({ n: -25, texte: 'la grande fête' });
  if (t.village.corps?.guerre?.n) l.push({ n: -3, texte: 'nos guerriers' });
  return l;
}
export const somme = (l) => l.reduce((x, y) => x + y.n, 0);

// ── Les actions ─────────────────────────────────────────────────────────────
export function appliquerUnion(monde, t, a) {
  const o = monde.tribus[a.o];
  const tour = monde.survie.tour;
  if (a.k === 'un') {
    if (raisonUnion(monde, t, o)) return false;
    const prix = coutUnion(t, o);
    t.village.bois -= prix.bois;
    t.vivres -= prix.vivres;
    t.village.union = { o: a.o, tour, prix };
    return true;
  }
  if (raisonSoumettre(monde, t, o, a.v)) return false;
  t.village.soumet = { o: a.o, v: a.v, tour };
  return true;
}
export function annulerUnion(monde, t, a) {
  const v = t.village;
  if (a.k === 'so') { delete v.soumet; return; }
  if (v.union?.tour !== monde.survie.tour) return;
  v.bois += v.union.prix.bois;
  t.vivres += v.union.prix.vivres;
  delete v.union;
}

// ── La fin de la saison ─────────────────────────────────────────────────────
/** `o` devient une part de `t` : son camp est un de nos hameaux, ses maisons sont à nous. */
function reunir(monde, t, o) {
  const c = caseCamp(monde, o);
  const tour = monde.survie.tour - 1;
  o.village.batiments = o.village.batiments.filter((b) => b.type !== 'eclaireur' && b.type !== 'parti' && !b.reste);
  const gens = o.population;
  delete o.village.tribut;
  heriter(t, o);
  unir(monde, t, o);
  if (!t.village.batiments.some((b) => b.c === c)) t.village.batiments.push({ type: 'hameau', c, reste: 0, tour });
  monde.relations.change = true;
  return { c, gens };
}
/** Après les conflits : les tribus se réunissent, les tributs rentrent, les rancunes montent ou s'éteignent. */
export function apresUnion(monde, bilans) {
  const tour = monde.survie.tour - 1; // la saison qui vient de finir
  const B = new Map(bilans.map((b) => [b.tribu.id, b]));
  const vivantes = () => monde.tribus.filter((t) => !t.disparue && t.village);
  const quand = `${SAISONS[tour % 4]}, an ${Math.floor(tour / 4) + 1}`;
  const dire = (t, titre, texte, plus = {}) => {
    B.get(t.id)?.village?.evts.push({ genre: 'autres', titre, texte, ...plus });
    t.journal?.push({ tour, quand, texte: `${titre} : ${texte}`, type: plus.grande ? 'trace' : plus.danger ? 'perte' : 'autres' });
  };
  const moral = (t, n) => { t.moral = borne(t.moral + n, 0, 100); };
  const renom = (t, n) => { t.village.renom = Math.max(0, (t.village.renom ?? 0) + n); };
  /** Les autres l'apprennent. Une alliée de la tribu touchée le prend bien plus mal. */
  const apprendre = (t, o, n) => { for (const x of vivantes()) if (x !== t && x !== o && rencontree(x, t)) lier(x, t, n < 0 && allies(x, o) ? 2.5 * n : n); };

  for (const t of vivantes()) {
    if (t.disparue) continue; // elle vient de rejoindre une autre tribu
    const v = t.village;
    // 1. L'ordre de la saison.
    const { union, soumet } = v;
    delete v.union;
    delete v.soumet;
    const o = monde.tribus[(union ?? soumet)?.o];
    if (o && (o.disparue || !o.village)) {
      if (union) { v.bois += union.prix.bois; t.vivres += union.prix.vivres; } // elle n'est plus là : la fête n'a pas eu lieu
    } else if (union) {
      const { c, gens } = reunir(monde, t, o);
      moral(t, 6);
      renom(t, 8);
      apprendre(t, o, 2);
      dire(t, 'Une seule tribu', `${La(o)} nous rejoint : ${gens} personnes de plus. Son camp devient un de nos hameaux.`, { genre: 'pacte', grande: true, c });
    } else if (soumet?.v === 0) {
      delete o.village.tribut;
      lier(o, t, 35);
      renom(t, 6);
      apprendre(t, o, 4);
      o.souvenirs?.push({ tour, autre: t.id, texte: 'Ils nous ont rendu notre liberté.', valeur: 35 });
      dire(t, 'Ils sont libres', `${La(o)} ne nous doit plus rien, et ne l’oubliera pas.`, { genre: 'pacte' });
    } else if (soumet?.v === 1) {
      o.village.tribut = { a: t.id, tour, joug: 20 };
      if (monde.tribus[o.village.guet?.o] === t) o.village.guet = null;
      if (monde.tribus[o.village.raid?.o] === t) o.village.raid = null;
      lier(o, t, -10);
      renom(t, -4);
      apprendre(t, o, -6);
      noterFait(monde, { genre: 'tribut', a: t.id, b: o.id });
      dire(t, 'Ils se soumettent', `${La(o)} paiera un tribut chaque saison. Les autres tribus se méfient de nous.`, { grande: true });
    } else if (soumet?.v === 2) {
      const nom = o.nom;
      const { c, gens } = reunir(monde, t, o);
      o.prise = true; // l'histoire s'en souvient (histoire.js)
      (v.conquis ??= []).push({ nom, gens, tour, rancune: 60 });
      moral(t, -5);
      renom(t, -10);
      apprendre(t, o, -12);
      dire(t, 'Leurs terres sont à nous', `${gens} personnes de ${la(o)} vivent sous nos lois. Elles nous en veulent encore.`, { grande: true, c });
    }

    // 2. Les gens que l'on a pris : ils s'habituent, ou ils s'en vont.
    if (v.conquis) {
      const n = somme(rancoeurs(monde, t, (B.get(t.id)?.manque ?? 0) > 0.05, tour));
      v.conquis = v.conquis.filter((q) => {
        if (q.tour === tour) return true;
        const avant = q.rancune;
        q.rancune = borne(q.rancune + n, 0, 100);
        if (!q.rancune) { moral(t, 3); dire(t, 'Ils sont des nôtres', `Les gens de la ${minuscule(q.nom)} ne se comptent plus à part.`, { genre: 'pacte' }); return false; }
        if (q.rancune >= 100) {
          const partis = Math.min(Math.round(q.gens * 0.7), Math.floor(t.population * 0.4));
          const pris = Math.round(Math.min(t.vivres * 0.25, partis * 1.5));
          t.population -= partis;
          t.vivres -= pris;
          moral(t, -8);
          renom(t, -4);
          dire(t, 'Une révolte', `${partis} personnes de la ${minuscule(q.nom)} s’en vont dans la nuit${pris ? `, avec ${pris} vivres` : ''}.`, { danger: true, grande: true });
          return false;
        }
        if (avant < GRONDE + 10 && q.rancune >= GRONDE + 10) dire(t, 'La révolte gronde', `Les gens de la ${minuscule(q.nom)} parlent de partir. Une grande fête, un meilleur moral les retiendraient.`, { danger: true });
        return true;
      });
      if (!v.conquis.length) delete v.conquis;
    }
  }

  // 3. Les tributs, et ce qu'ils coûtent.
  for (const o of vivantes()) {
    const x = o.village.tribut;
    if (!x) continue;
    const t = monde.tribus.find((y) => y.id === x.a);
    if (!t || t.disparue || !t.village) { delete o.village.tribut; continue; }
    if (x.tour === tour) continue;
    const don = tributDe(o);
    o.vivres -= don.vivres;
    t.vivres += don.vivres;
    for (const y of ['bois', 'pierre']) t.village[y] += don[y];
    const n = somme(pesees(monde, t, o, tour));
    const avant = x.joug;
    x.joug = borne(x.joug + n, 0, 100);
    if (x.joug >= 100) {
      delete o.village.tribut;
      o.relations[t.id] = Math.min(conf(o, t), -50);
      ouvrir(monde, o, t).repit = 0;
      t.village.repit = 0;
      renom(t, -4);
      noterFait(monde, { genre: 'revolte', a: o.id, b: t.id });
      dire(t, 'Ils se révoltent', `${La(o)} ne paie plus rien. Sa bande viendra sans doute : protégeons-nous.`, { danger: true, grande: true });
    } else if (avant < GRONDE && x.joug >= GRONDE) dire(t, 'La révolte gronde', `${La(o)} supporte mal le tribut. Un présent, du commerce ou des guerriers la calmeraient.`, { danger: true });
  }
}
