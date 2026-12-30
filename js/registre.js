// registre.js — Le registre du village : chaque bâtiment, dans quel état il est, et ce qu'il rapporte vraiment.
// Rien ici ne change la partie : on lit les mêmes calculs que la fin de saison.

import { PLACES, estFerme, estLibre, gensAu } from './emplois.js';
import { plein } from './village.js';
import { brasAuLoin } from './survie.js';
import {
  casesPossibles, effetsVillage, enService, logement, rendementBateau, rendementChamp, rendementEnclos, boisDesScieries,
} from './village.js';
import { BIENS, METIERS, fabrication } from './metiers.js';
import { BESOINS, DEFENSE_REMPART, HAMEAU, SANCTUAIRE, arroses, besoinDe, logis, placesEtage, lienHameau } from './ville.js';
import { estPort } from './cites.js';
import { ARBRE, CAIRN, GEANT, PORTE } from './buts.js';

/** À quoi sert chaque bâtiment : l'ordre des rubriques, et des types dans chacune. */
export const RUBRIQUES = [
  { id: 'manger', nom: 'À manger', types: ['bateau', 'champ', 'enclos', 'ponton', 'canal'] },
  { id: 'garder', nom: 'Garder les vivres', types: ['sechoir', 'reserve', 'grenier'] },
  { id: 'loger', nom: 'Se loger', types: ['hutte', 'hameau', 'puits', 'abri'] },
  { id: 'faire', nom: 'Fabriquer, échanger', types: ['atelier', 'poterie', 'tissage', 'scierie', 'marche'] },
  { id: 'defendre', nom: 'Se défendre', types: ['palissade', 'tour', 'rempart', 'digue', 'porte', 'mat'] },
  { id: 'vivre', nom: 'Vivre ensemble', types: ['cercle', 'sanctuaire', 'pont', 'phare', 'maison', 'colosse', 'arbre', 'geant', 'cairn'] },
];
const NOURRISSENT = new Set(['bateau', 'champ', 'enclos']);
const GATE = { sechoir: 0.7, grenier: 0.75 };          // ce que chacun laisse encore se gâter
const GARDE = { grenier: 80, reserve: 30 };
const DEFEND = { palissade: 5, tour: 3, rempart: DEFENSE_REMPART, porte: PORTE };
/** Les monuments des grands buts : ce que chacun donne, et comment on le dit. */
const MONUMENTS = {
  colosse: ['+20 % de pêche', 'Pour tous nos bateaux.'], arbre: [`+${ARBRE.confiance} confiance`, `Avec chaque tribu, chaque saison, et +${ARBRE.moral} de moral.`], geant: [`+${GEANT.moral} moral`, `Et +${GEANT.renom} de renom chaque saison.`],
  cairn: [`+${CAIRN} km`, 'Pour chaque bateau et chaque éclaireur, chaque saison.'], porte: [`+${PORTE} de défense`, 'Partout chez nous.'], mat: ['+25 % de gens', 'Dans nos bandes, chez les autres.'],
};
const dixieme = (n) => String(Math.round(n * 10) / 10).replace('.', ',');
const plus = (n) => `${n < 0 ? '−' : '+'}${Math.abs(Math.round(n))}`;
const pc = (n) => `−${Math.round((1 - n) * 100)} %`;
const somme = (l) => l.reduce((s, x) => s + x, 0);

/** Les vivres de chaque bâtiment, saison par saison : la vraie météo pour la saison en cours, un temps ordinaire pour les autres. */
function vivresParSaison(monde, t) {
  const courante = monde.survie.tour % 4;
  const vrai = monde.survie.climat;
  const lire = (s) => new Map(effetsVillage(monde, t, s).gains.filter((g) => g.a === 'village').map((g) => [g.c, g.n]));
  try {
    return [0, 1, 2, 3].map((s) => { monde.survie.climat = s === courante ? vrai : { facteur: 1, evenement: null }; return lire(s); });
  } finally { monde.survie.climat = vrai; }
}
/** L'état d'un bâtiment : 'travaux', 'abime', 'loin', 'ferme' (on n'y travaille plus), 'bras' (personne pour y travailler) ou 'bon'. */
export function etatDe(monde, t, b) {
  if (b.reste) return 'travaux';
  if (b.abime != null) return 'abime';
  if (!enService(monde, t, b)) return 'loin';
  if (METIERS[b.type] && t.village.metiers && !b.actif) return 'ferme';
  if (!estLibre(t) || !PLACES[b.type]) return 'bon';
  return estFerme(b) ? 'ferme' : plein(t, b) === 0 ? 'bras' : 'bon';
}

/**
 * Tout le registre : { rubriques: [{ id, nom, total, saisons, lignes: [{ type, n, valeur, dit, saisons, etats, liste: [{ b, etat, valeur, saisons }] }] }], n }.
 * `saisons` : les vivres du printemps, de l'été, de l'automne et de l'hiver. `etats` : combien sont en travaux, abîmés, trop loin, fermés.
 */
export function registre(monde, t) {
  const v = t.village;
  const courante = monde.survie.tour % 4;
  const vivres = vivresParSaison(monde, t);
  const scies = new Map(boisDesScieries(monde, t).map((x) => [x.c, x.n]));
  const maisons = v.age >= 4 ? logis(monde, t) : [];
  const ecart = (a, b) => Math.hypot((a % monde.N) - (b % monde.N), ((a / monde.N) | 0) - ((b / monde.N) | 0));
  const bons = (type) => v.batiments.filter((b) => b.type === type && etatDe(monde, t, b) === 'bon');
  /** Ce que vaut ce bâtiment, en un ou deux mots. */
  const valeur = (b, etat, rang) => {
    if (etat !== 'bon') return null;
    if (NOURRISSENT.has(b.type)) return plus(vivres[courante].get(b.c) ?? 0);
    if (b.type === 'ponton') { const n = bons('bateau').filter((x) => ecart(x.c, b.c) <= 6).length; return n ? `${n} bateau${n > 1 ? 'x' : ''}` : 'aucun bateau'; }
    if (b.type === 'canal') { const n = arroses(monde, t, b.cours); return `${n} champ${n > 1 ? 's' : ''}`; }
    if (GATE[b.type] && GARDE[b.type]) return `+${GARDE[b.type]}, ${pc(GATE[b.type])}`;
    if (b.type === 'sechoir') return rang < 2 ? pc(GATE.sechoir) : 'en trop';
    if (GARDE[b.type]) return `+${GARDE[b.type]}`;
    if (b.type === 'hutte') return `${placesDe(b)} places`;
    if (b.type === 'hameau') return `${HAMEAU.places} places`;
    if (besoinDe(b.type)) { if (v.age < 4) return null; const n = maisons.filter((h) => ecart(h.c, b.c) <= BESOINS[besoinDe(b.type)].rayon).length; return `${n} maison${n > 1 ? 's' : ''}`; }
    if (METIERS[b.type] && v.metiers) { const n = fabrication(monde, t, b.type, b.c, b); return `+${dixieme(n)} ${n >= 2 ? BIENS[METIERS[b.type].bien].nom.toLowerCase() : BIENS[METIERS[b.type].bien].un}`; }
    if (b.type === 'scierie') return `+${scies.get(b.c) ?? 0} bois`;
    if (DEFEND[b.type]) return `+${DEFEND[b.type]}`;
    if (b.type === 'digue') return 'à 3 km';
    if (b.type === 'cercle') return `+${(rang ? 1 : 3) + (b.niveau ?? 0)} moral`;
    if (b.type === 'sanctuaire') return `+${SANCTUAIRE.moral} moral`;
    if (b.type === 'pont') return '+1 moral';
    if (MONUMENTS[b.type]) return MONUMENTS[b.type][0];
    return null;
  };
  const libre = estLibre(t);
  const rubriques = RUBRIQUES.map((R) => {
    const lignes = R.types.map((type) => {
      const l = v.batiments.filter((b) => b.type === type);
      if (!l.length) return null;
      let rang = 0;
      const liste = l.map((b) => { const etat = etatDe(monde, t, b); return { b, etat, valeur: valeur(b, etat, etat === 'bon' ? rang++ : 0), saisons: NOURRISSENT.has(type) ? vivres.map((m) => m.get(b.c) ?? 0) : null }; });
      const ok = liste.filter((x) => x.etat === 'bon');
      const saisons = NOURRISSENT.has(type) ? [0, 1, 2, 3].map((s) => somme(liste.map((x) => x.saisons[s]))) : null;
      const etats = {};
      for (const x of liste) if (x.etat !== 'bon') etats[x.etat] = (etats[x.etat] ?? 0) + 1;
      return { type, n: l.length, liste, etats, saisons, ...bilanType(type, ok, saisons) };
    }).filter(Boolean);
    return { ...R, lignes, ...bilanRubrique(R.id, lignes) };
  }).filter((r) => r.lignes.length);

  /** À partir du village : combien de gens y travaillent, et combien il en faudrait. */
  function direGens(ok) {
    const l = ok.map((x) => x.b).filter((b) => !b.reste);
    const la = somme(l.map((b) => gensAu(t, b, brasAuLoin(t))));
    const faut = somme(l.map((b) => PLACES[b.type]));
    return la < faut ? `${la} au travail sur ${faut} : il manque des bras.` : `${la} personne${la > 1 ? 's' : ''} au travail.`;
  }
  /** Ce qu'un type apporte en tout, et comment. */
  function bilanType(type, ok, saisons) {
    const n = ok.length;
    if (!n) return { valeur: null, dit: null };
    if (saisons) return { valeur: `${plus(saisons[courante])} vivres`, dit: libre ? direGens(ok) : null };
    if (type === 'ponton') return { valeur: '+30 % de pêche', dit: ok.some((x) => estPort(x.b)) ? 'Pour les bateaux à moins de 6 km. Les grands ports ont aussi leurs navires.' : 'Pour les bateaux à moins de 6 km.' };
    if (type === 'canal') return { valeur: '+30 % de moisson', dit: `Il arrose ${ok[0].valeur}, et compte comme une eau pour les maisons.` };
    if (type === 'sechoir') return { valeur: `${pc(0.7 ** Math.min(2, n))} de pertes`, dit: 'La viande et le poisson se gâtent moins.' };
    if (type === 'reserve') return { valeur: `+${30 * n} gardés`, dit: 'De la place pour les vivres d’une saison à l’autre.' };
    if (type === 'grenier') return { valeur: `+${80 * n} gardés`, dit: `Et ${pc(0.75 ** n)} de pertes.` };
    if (type === 'hutte') return { valeur: `${somme(ok.map((x) => placesDe(x.b)))} places`, dit: 'Sans place libre, plus de naissances ni d’arrivées.' };
    if (type === 'hameau') { const seuls = ok.filter((x) => !lienHameau(monde, t, x.b)).length; return { valeur: `${HAMEAU.places * n} places`, dit: seuls ? 'Sans route ni pontons, la moitié de ce qu’il produit se perd.' : 'Relié au camp : rien ne se perd en chemin.' }; }
    if (type === 'puits' || type === 'abri') return { valeur: type === 'puits' ? 'De l’eau' : 'Du feu', dit: `Pour les maisons à moins de ${BESOINS[besoinDe(type)].rayon} km.` };
    if (type === 'scierie') return { valeur: `+${somme(ok.map((x) => scies.get(x.b.c) ?? 0))} bois`, dit: libre ? `Chaque saison. ${direGens(ok)}` : 'Chaque saison, sans prendre de bras.' };
    if (type === 'marche') return { valeur: '+25 % reçus', dit: 'À chaque échange avec une autre tribu.' };
    if (METIERS[type] && v.metiers) {
      const x = somme(ok.map((y) => fabrication(monde, t, type, y.b.c, y.b)));
      return { valeur: `+${dixieme(x)} ${BIENS[METIERS[type].bien].nom.toLowerCase()}`, dit: `${type === 'atelier' ? 'Et 40 % de bois et de pierre en plus pour nos bandes. ' : ''}${libre ? direGens(ok) : `Occupe ${10 * n} % des bras.`}` };
    }
    if (type === 'atelier') return { valeur: '+40 %', dit: 'De bois et de pierre pour nos bandes.' };
    if (type === 'palissade') return { valeur: `+${5 * n} de défense`, dit: 'Protège ce qui est à moins de 3 km.' };
    if (type === 'tour') return { valeur: `+${3 * n} de défense`, dit: 'On sait combien ils sont et ce qu’ils visent.' };
    if (type === 'digue') return { valeur: 'Arrête l’eau', dit: 'Quand elle monte, rien n’est inondé à moins de 3 km.' };
    if (type === 'rempart') return { valeur: `+${DEFENSE_REMPART} de défense`, dit: 'Rien de ce qui est dedans ne peut être abîmé.' };
    if (type === 'cercle') return { valeur: `+${moralCercles(ok)} moral`, dit: 'Le premier compte le plus.' };
    if (type === 'sanctuaire') return { valeur: `+${SANCTUAIRE.moral} moral`, dit: `Et +${SANCTUAIRE.renom} de renom chaque saison.` };
    if (type === 'pont') return { valeur: `+${n} moral`, dit: 'On passe le fleuve à pied sec.' };
    if (MONUMENTS[type]) return { valeur: MONUMENTS[type][0], dit: MONUMENTS[type][1] };
    if (type === 'phare') return { valeur: '+15 km', dit: 'Pour chaque bateau, avec 15 % de pêche en plus.' };
    return { valeur: 'Achevée', dit: 'La grande œuvre de la tribu.' };
  }
  function bilanRubrique(id, lignes) {
    const ok = (type) => (lignes.find((l) => l.type === type)?.liste ?? []).filter((x) => x.etat === 'bon');
    if (id === 'manger') {
      const saisons = [0, 1, 2, 3].map((s) => somme(lignes.filter((l) => l.saisons).map((l) => l.saisons[s])));
      return { saisons, total: `${plus(saisons[courante])} vivres` };
    }
    if (id === 'garder') return { total: `${pc(0.7 ** Math.min(2, ok('sechoir').length) * 0.75 ** ok('grenier').length)} de pertes` };
    if (id === 'loger') return { total: `${t.population} / ${logement(t)}` };
    if (id === 'defendre') return { total: `+${somme(Object.keys(DEFEND).map((x) => DEFEND[x] * ok(x).length))}` };
    if (id === 'vivre') return { total: `+${moralCercles(ok('cercle')) + SANCTUAIRE.moral * ok('sanctuaire').length + ok('pont').length + GEANT.moral * ok('geant').length + ARBRE.moral * ok('arbre').length} moral` };
    return { total: null };
  }
  return { rubriques, courante, n: somme(rubriques.flatMap((r) => r.lignes.map((l) => l.n))) };
}
const placesDe = (b) => 5 + (b.niveau ? 4 : 0) + placesEtage(b);
const moralCercles = (l) => somme(l.map((x, i) => (i ? 1 : 3) + (x.b.niveau ?? 0)));

/** Ce qu'un nouveau bâtiment donnerait au mieux, ici : les vivres saison par saison, ou null si ce n'est pas ce qu'il fait. */
export function auMieux(monde, t, type) {
  if (!NOURRISSENT.has(type)) return null;
  const vrai = monde.survie.climat;
  try {
    monde.survie.climat = { facteur: 1, evenement: null };
    if (type === 'enclos') return [0, 1, 2, 3].map((s) => rendementEnclos(monde, s));
    const vaut = type === 'champ' ? (c, s) => rendementChamp(monde, c, s, null, t) : (c, s) => rendementBateau(monde, t, c, s);
    let mieux = -1;
    let max = 0;
    for (const c of casesPossibles(monde, t, type)) { const n = vaut(c, 2); if (n > max) { max = n; mieux = c; } }
    return mieux < 0 ? null : [0, 1, 2, 3].map((s) => vaut(mieux, s));
  } finally { monde.survie.climat = vrai; }
}
