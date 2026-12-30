// nourrir.js — Comment se nourrir : ce que deviendront les vivres, et ce qui rapporterait le plus, ici et maintenant.
// Aucune règle nouvelle et rien d'affiché : on ne fait que compter avec les règles du jeu. js/interface.js montre et agit.

import { apport, grandChantier } from './chantiers.js';
import { ACTIVITES, BANDES, PORTAGE, estRecolte, placerBandes, prevoir, repartitionConseillee, reserveZone } from './survie.js';
import { bateauxAuSec } from './eaux.js';
import { personneABord } from './village.js';
import { promet } from './emplois.js';
import { brasAuLoin } from './survie.js';
import { temperatureSaison } from './monde.js';
import {
  BATIMENTS, MAX_CHANTIER, OFFRES, casesPossibles, coutBatiment, effetsVillage, meilleurChantier, offreEchange, porteeUnite, raisonBatir, raisonEchange, rendementBande, rendementBateau,
  rendementChamp, rendementEnclos,
} from './village.js';
import { GARDE_FAIM, lignesOuvertes, recettes } from './cites.js';

const distance = (monde, a, b) => Math.hypot((a % monde.N) - (b % monde.N), ((a / monde.N) | 0) - ((b / monde.N) | 0));
const BANC = 14;       // vivres d'un banc de poissons
const RAMASSER = 2.5;  // km : assez près pour le prendre
const AN = [0, 1, 2, 3];
const moyenne = (f) => AN.reduce((n, s) => n + f(s), 0) / 4;

/** Compte comme si les chantiers étaient plus avancés de `n` saisons. */
function plusTard(t, n, f) {
  const garde = t.village.batiments.map((b) => b.reste);
  for (const b of t.village.batiments) if (b.reste > 0) b.reste = Math.max(0, b.reste - n);
  try { return f(); } finally { t.village.batiments.forEach((b, i) => { b.reste = garde[i]; }); }
}

/** Le bois et la pierre que ces bandes rapporteraient cette saison. */
function duChantier(monde, t, bandes) {
  const r = { bois: 0, pierre: 0 };
  for (const b of bandes ?? []) if (b.a in r) r[b.a] += Math.max(1, Math.round(rendementBande(monde, t, b.a, b.c)));
  return r;
}
const enVivres = (e) => (e.recoit.vivres ?? 0) - (e.donne.vivres ?? 0);

/**
 * Les vivres à la fin de cette saison et des trois suivantes, si l'on continue ainsi.
 * `prev` : la prévision de cette saison ({ total, besoin, cout, gate }) ; `bandes` : où sont les bras.
 * → [{ saison, reste, manque, gate, perdu, navires, marge }] ; `navires` : ce que nos lignes rapportent en fin de saison ;
 * `marge` : ce qui reste après le repas, avant que rien ne se gâte.
 */
export function projeter(monde, t, { saison, lieu, prev, bandes }) {
  const bras = bandes ? bandes.filter(estRecolte).length : BANDES;
  const suite = [];
  let vivres = t.vivres;
  let gens = t.population;
  const oeuvre = grandChantier(t);
  const repas = oeuvre ? apport(monde, t, oeuvre).repas : 0;
  const lignes = lignesOuvertes(t).length > 0;
  const chantier = lignes ? duChantier(monde, t, bandes) : null;
  const stock = { bois: 0, pierre: 0 }; // ce qui s'ajoute aux réserves d'aujourd'hui, ou s'en retire
  for (let k = 0; k < 4; k++) {
    const s = (saison + k) % 4;
    const e = plusTard(t, k, () => effetsVillage(monde, t, s, lieu));
    let recolte = prev.total - prev.cout;
    let besoin = prev.besoin;
    if (k) {
      const p = prevoir(monde, monde.survie, t, lieu, s, null, 0, placerBandes(monde, monde.survie, t, lieu, s, repartitionConseillee(reserveZone(monde, monde.survie, lieu, s)), 0, bras));
      recolte = p.total + e.apport;
      besoin = (p.besoin * gens) / t.population;
    }
    const reste = Math.max(0, vivres + recolte - besoin);
    const manque = Math.max(0, besoin - vivres - recolte);
    const gate = reste * (temperatureSaison(monde, lieu, s) < 0 ? 0.08 : s === 2 ? 0.12 : 0.3) * (t.mods?.gate ?? 1) * ((k ? null : prev.gate) ?? e.gate);
    const capacite = gens * PORTAGE + e.capacite;
    const perdu = Math.max(0, reste - gate - capacite);
    vivres = reste - gate - perdu;
    if (repas && k < oeuvre.reste) vivres = Math.max(0, vivres - repas); // les amis venus au grand chantier mangent avec nous
    let navires = 0;
    if (lignes) {
      stock.bois = Math.max(-t.village.bois, stock.bois + chantier.bois - (k ? t.village.brule ?? 0 : 0));
      stock.pierre += chantier.pierre;
      const x = recettes(monde, t, s, { ...stock, vivres: vivres - t.vivres });
      for (const b of Object.keys(stock)) stock[b] -= x.donne[b] ?? 0;
      navires = enVivres(x);
      vivres = Math.max(0, vivres + navires);
    }
    suite.push({ saison: s, reste: vivres, manque, gate, perdu, navires, marge: reste - manque });
    gens += 2 * t.village.batiments.filter((b) => b.type === 'hutte' && b.reste === k + 1).length; // une famille par hutte achevée
  }
  return suite;
}
/** La première saison où l'on aura faim : { dans, saison, manque }, ou null. */
export function disette(suite) {
  const dans = suite.findIndex((x) => x.manque > 0.5);
  return dans < 0 ? null : { dans, saison: suite[dans].saison, manque: suite[dans].manque };
}

/**
 * Ce qui nourrirait mieux la tribu, du plus au moins utile. `gain` : vivres par saison (ou en une fois, si `unique`).
 * `recolte(bandes)` : ce que rapporteraient ces bandes ; `valider(bandes)` : les mêmes, remises en règle.
 */
export function ideesVivres(monde, t, { saison, lieu, bandes, suite, recolte, valider }) {
  const v = t.village;
  const l = [];
  const ici = recolte(bandes);

  // En cité, le bois et la pierre partent sur les navires, et reviennent en vivres.
  const lignes = lignesOuvertes(t);
  const vendu = (b, manger, enPlus) => {
    if (!lignes.length) return 0;
    const r = duChantier(monde, t, b);
    for (const x in enPlus) r[x] += enPlus[x];
    return enVivres(recettes(monde, t, saison, r, manger));
  };
  const vente = vendu(bandes);
  const vendre = (enPlus) => {
    let mieux = null;
    for (const a of ['bois', 'pierre']) {
      let essai = bandes;
      for (let n = 0; n <= MAX_CHANTIER; n++) {
        if (n) {
          if (essai.filter((b) => !estRecolte(b) && b.a !== 'garde').length >= MAX_CHANTIER || essai.filter(estRecolte).length < 2) break;
          // On prend la bande qui manquera le moins.
          let suivant = null;
          for (const q of ACTIVITES) {
            const k = essai.findLastIndex((b) => b.a === q);
            if (k < 0) continue;
            const x = valider(essai.map((b, i) => (i === k ? { a, c: meilleurChantier(monde, t, a, lieu, essai.filter((z) => z.a === a).map((z) => z.c)) } : b)));
            const total = recolte(x);
            if (!suivant || total > suivant.total) suivant = { x, total };
          }
          if (suivant.x.filter((b) => b.a === a).length <= essai.filter((b) => b.a === a).length) break; // une loi garde ces bras
          essai = suivant.x;
        }
        const perte = ici - recolte(essai);
        if (perte > 0 && suite[0].marge < perte) break; // les navires rentrent après le repas : il faut tenir jusque-là
        const gain = vendu(essai, () => true, enPlus) - vente - perte;
        if (gain > (mieux ? mieux.gain + 1.5 : 2)) mieux = { id: 'vendre', gain, de: a, n, bandes: n ? essai : null, lignes: v.lignes.map((x, i) => (x.fermee == null && !x.manger ? i : -1)).filter((x) => x >= 0), toutDeSuite: !enPlus };
      }
    }
    return mieux;
  };
  if (lignes.length) {
    let x = vendre();
    // Les réserves sont trop basses pour vendre dès cette saison : ce que ces bras rapporteront une fois qu'elles seront remontées.
    if (!x || x.gain < 12) {
      const lent = vendre({ bois: Math.max(0, GARDE_FAIM.bois - v.bois) - (v.brule ?? 0), pierre: Math.max(0, GARDE_FAIM.pierre - v.pierre) });
      if (lent?.bandes && lent.gain > 12 + (x?.gain ?? 0)) x = lent;
    }
    if (x && (x.bandes || x.lignes.length)) l.push(x);
  }

  // Une bande au bois ou à la pierre ne rapporte pas de vivres, sauf par les navires.
  const i = ['bois', 'pierre'].map((a) => bandes.findLastIndex((b) => b.a === a)).find((k) => k >= 0) ?? -1;
  if (i >= 0) {
    let mieux = null;
    for (const a of ACTIVITES) {
      const essai = valider(bandes.map((b, k) => (k === i ? { a, c: -1 } : b)));
      const total = recolte(essai) + vendu(essai) - vente;
      if (!mieux || total > mieux.total) mieux = { total, essai };
    }
    if (mieux.total - ici > 0.5) l.push({ id: 'rappeler', gain: mieux.total - ici, de: bandes[i].a, bandes: mieux.essai, toutDeSuite: true });
  }

  // Les mêmes bras, mieux placés.
  const autres = bandes.filter((b) => !estRecolte(b));
  const bras = BANDES - autres.length;
  if (bras > 0) {
    const poser = (rep) => { const x = valider([...placerBandes(monde, monde.survie, t, lieu, saison, rep, 0, bras), ...autres]); return { rep, x, total: recolte(x) }; };
    let mieux = poser(repartitionConseillee(reserveZone(monde, monde.survie, lieu, saison)));
    for (let tour = 0; tour < 3; tour++) { // on essaie de déplacer un dixième des bras, tant que cela rapporte
      let suivant = null;
      for (const a of ACTIVITES) for (const b of ACTIVITES) {
        if (a === b || mieux.rep[a] < 0.1) continue;
        const p = poser({ ...mieux.rep, [a]: mieux.rep[a] - 0.1, [b]: mieux.rep[b] + 0.1 });
        if (p.total > (suivant ?? mieux).total + 0.2) suivant = p;
      }
      if (!suivant) break;
      mieux = suivant;
    }
    if (mieux.total - ici > 0.8) l.push({ id: 'placer', gain: mieux.total - ici, bandes: mieux.x, toutDeSuite: true });
  }

  // Les bateaux : un banc à prendre, une meilleure eau.
  const camp = t.position.y * monde.N + t.position.x;
  let banc = null;
  let eau = null;
  v.batiments.forEach((b, k) => {
    if (b.type !== 'bateau' || b.reste || b.parti === monde.survie.tour || personneABord(t, b)) return;
    const p = porteeUnite(monde, t, b);
    for (const q of v.trouvailles) {
      if (q.type !== 'banc' || v.batiments.some((x) => x.type === 'bateau' && !x.reste && distance(monde, x.c, q.c) <= RAMASSER)) continue;
      for (const [c, km] of p.cout) if (distance(monde, c, q.c) <= RAMASSER && (!banc || km < banc.km)) banc = { id: 'banc', gain: BANC, unique: true, i: k, c, km, lieu: q.c, toutDeSuite: true };
    }
    if (b.libre) return;
    const avant = rendementBateau(monde, t, b.c, saison, b);
    for (const c of p.cout.keys()) {
      if (distance(monde, c, camp) > 12 || v.batiments.some((x) => x !== b && x.c === c)) continue;
      const g = rendementBateau(monde, t, c, saison, b) - avant;
      if (g > Math.max(1.2, eau?.gain ?? 0)) eau = { id: 'eau', gain: g, i: k, c, lieu: c, toutDeSuite: true };
    }
  });
  // L'eau va baisser, geler ou se vider : on le dit une saison à l'avance, et l'on propose où aller.
  for (const { b, texte } of bateauxAuSec(monde, t, saison)) {
    if (b.libre || b.parti === monde.survie.tour || personneABord(t, b)) continue;
    const suite2 = (saison + 1) % 4;
    const reste = rendementBateau(monde, t, b.c, suite2, b);
    let mieux = null;
    for (const [c, km] of porteeUnite(monde, t, b).cout) {
      if (v.batiments.some((x) => x !== b && x.c === c)) continue;
      const g = rendementBateau(monde, t, c, suite2, b) - reste - km * 0.02;
      if (g > Math.max(1, mieux?.gain ?? 0)) mieux = { id: 'basses', gain: g, i: v.batiments.indexOf(b), c, lieu: c, texte, toutDeSuite: true, bientot: true };
    }
    if (mieux) { l.push(mieux); break; }
  }
  if (banc) l.push(banc);
  if (eau) l.push(eau);

  // Bâtir de quoi manger.
  const bois = (type) => { const cout = coutBatiment(monde, type); return { bois: Math.max(0, cout.bois - v.bois), pierre: Math.max(0, cout.pierre - v.pierre) }; };
  const batir = (type, vaut) => {
    if (BATIMENTS[type].age > v.age) return;
    let mieux = null;
    for (const c of casesPossibles(monde, t, type)) {
      const gain = vaut(c);
      const q = gain - (distance(monde, c, camp) < 2 ? 0.5 : 0); // à égalité, pas au milieu des tentes : on doit la voir
      if (!mieux || q > mieux.q) mieux = { c, gain, q };
    }
    if (!mieux || mieux.gain < 0.8) return;
    const manque = bois(type);
    const raison = raisonBatir(monde, t, type, null);
    if (raison && !manque.bois && !manque.pierre) return; // assez de bois, mais pas permis
    l.push({ id: type, gain: mieux.gain, c: mieux.c, lieu: mieux.c, manque: raison ? manque : null });
  };
  const tenu = (type) => promet(t, type, brasAuLoin(t)); // à partir du village, il faut aussi des gens pour y travailler
  batir('bateau', (c) => moyenne((s) => rendementBateau(monde, t, c, s)) * tenu('bateau'));
  batir('champ', (c) => moyenne((s) => rendementChamp(monde, c, s, null, t)) * tenu('champ'));
  batir('enclos', () => moyenne((s) => rendementEnclos(monde, s)) * tenu('enclos'));
  // … et de quoi garder.
  const gate = suite.reduce((n, x) => n + x.gate, 0) / 4;
  const perdu = suite.reduce((n, x) => n + x.perdu, 0) / 4;
  if (gate * 0.3 > 1) batir('sechoir', () => gate * 0.3);
  if (perdu > 1) batir('reserve', () => Math.min(perdu, 7.5));

  // Échanger avec une voisine.
  let troc = null;
  monde.tribus.forEach((o, k) => {
    if (o === t || raisonEchange(monde, t, o)) return;
    OFFRES.forEach((f, n) => {
      if (f.recoit !== 'vivres' || raisonEchange(monde, t, o, n)) return;
      const { donne, recoit } = offreEchange(monde, t, o, n);
      if (recoit.vivres > (troc?.gain ?? 2)) troc = { id: 'troc', gain: recoit.vivres, unique: true, o: k, n, donne, toutDeSuite: true };
    });
  });
  if (troc) l.push(troc);
  // Les tribus amies venues au grand chantier mangent avec nous.
  const oeuvre = grandChantier(t);
  const repas = oeuvre ? apport(monde, t, oeuvre).repas : 0;
  if (repas) l.push({ id: 'amis', gain: repas, i: v.batiments.indexOf(oeuvre) });

  // D'abord ce que l'on peut faire tout de suite ; un gain unique vaut moins qu'un gain qui revient.
  const presse = suite[0].manque > 0.5;
  const poids = (x) => (x.unique ? x.gain * (presse ? 1 : 0.6) : x.gain) * (x.manque ? 0.4 : 1) * (x.id === 'rappeler' && !presse ? 0.5 : 1) * (presse && !x.toutDeSuite ? 0.3 : 1);
  return l.sort((a, b) => poids(b) - poids(a));
}
