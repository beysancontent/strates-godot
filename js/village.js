// village.js — Bâtir et naviguer : le cœur du jeu.
// On récolte du bois et de la pierre, on pose des bâtiments sur la carte, on envoie des bateaux pêcher et découvrir.
// Le campement devient hameau, village, puis bourg ; la Grande Maison en fait une ville (ses règles sont dans ville.js).
// Sans Three.js, comme survie.js : les parties se rejouent et se simulent dans Node.
//
// Actions du joueur pendant une saison (gardées dans la sauvegarde) :
//   { k: 'b', type, c, s } : ouvrir un chantier (s : le coin de la case, voir emprises.js) ; { k: 'm', i, c } : envoyer le bateau ou l'éclaireur n° i ailleurs ;
//   { k: 'e', o, n } : échanger avec la tribu n° o (dans monde.tribus), selon l'offre n° n ;
//   { k: 'a', i } : agrandir le bâtiment n° i ; { k: 'f' } : donner la grande fête ;
//   { k: 'l', i, v } : le bateau ou l'éclaireur n° i explore librement (v = 1) ou obéit de nouveau (0).
//   Cet ordre se retient d'une saison à l'autre ; les départs eux-mêmes restent des actions ordinaires.
// Un éclaireur est rangé avec les bâtiments, comme un bateau : il se recrute, se déplace et se retrouve de la même façon.
//   { k: 'h', i } : l'éclaireur n° i rentre au camp et reprend sa place à la récolte ;
//   { k: 't', i, v } : des artisans s'installent (v = 1) dans l'atelier n° i, ou en sortent (0) ;
//   { k: 'g', g, v } : garder (v = 1) les objets de la sorte n° g pour les échanges, ou s'en servir (0) ;
//   { k: 'r', o, n } : le geste n° n envers l'éclaireur de la tribu n° o que l'on a croisé ;
//   { k: 'p', c } : paver la route du camp jusqu'à la case c ;
//   { k: 'c', o, v } : céder à la tribu n° o le lieu que l'on se dispute (v = 1), ou reprendre ce qu'on lui a cédé (0) ;
//   { k: 'd', i } : réparer le bâtiment n° i ;
//   { k: 's', o } : sceller un pacte avec la tribu n° o ; { k: 'q', o } : le rompre ;
//   { k: 'x', o, n } : envoyer n bandes prendre des vivres chez la tribu n° o (0 : les rappeler) ;
//   { k: 'w', o, v } : envoyer des gardes à l'alliée n° o (v = 1), ou les rappeler (0) ;
//   ces règles-là sont dans conflits.js ;
//   { k: 'v', o, n } : ouvrir vers la tribu n° o une caravane qui refait l'échange n° n chaque saison (−1 : la fermer) ;
//   { k: 'y', a, b } : réconcilier les tribus n° a et n° b ; { k: 'z' } : convier les tribus à la grande assemblée.
//   Ces règles-ci sont dans diplomatie.js.
//   { k: 'u', i } : démonter le bâtiment n° i (dans ville.js) ;
//   { k: 'k', … } : les grands chantiers, bâtis au fil des saisons (dans chantiers.js).
//   { k: 'fo' | 'ex' | 'ar', q, … } et { k: 'ab' } : former, exercer, armer des chasseurs ou des guerriers, se mettre à l'abri (guerriers.js) ;
//   { k: 'pr', v } : ce qui passe en premier quand les gens choisissent leur travail (emplois.js).
//   { k: 'bu', n } : prendre le grand but n° n, ou y renoncer (−1) (buts.js).
//   { k: 'un', o } : proposer l'union à la tribu n° o ; { k: 'so', o, v } : la soumettre (1), la prendre (2), la libérer (0) (union.js).
//   { k: 'iv', v } : chercher d'abord l'invention n° v ; { k: 'ap' | 'en', o, v } : l'apprendre de la tribu n° o, ou la lui enseigner (inventions.js).
//   { k: 'ta', v } : comment recevoir ceux qui viennent (tactiques.js) : 0 tenir, 1 l'embuscade, 2 sortir à leur rencontre.
//   { k: 'rp', v, n } : le repaire des brigands (repaire.js) : 0 rompre, 1 l'assaut avec n bandes, 2 payer, 3 s'allier.
// Les tribus voisines bâtissent avec ces mêmes fonctions ; ce qu'elles décident est dans voisins.js.

import { SEMIS_TARDIF, anneeDesChamps, avecSaisons, brulerLeBois, semeTard } from './saisons.js';
import { ouvrirTerritoire } from './territoire.js';
import { EMPRISES, avecEmprises, couvre, raisonEmprise } from './emprises.js';
import { annulerRepaire, appliquerRepaire } from './repaire.js';
import { GAIN as INV, annulerInvention, appliquerInvention, ouvrirInventions, presDeLeau, sait } from './inventions.js';
import { annulerUnion, appliquerUnion } from './union.js';
import { creerAleatoire } from './bruit.js';
import { CAIRN, COLOSSE, ARBRE, GEANT, annulerBut, appliquerBut, debout, raisonMonument } from './buts.js';
import { annulerTactique, appliquerTactique } from './tactiques.js';
import { annulerCorps, appliquerCorps, ouvrirGuerre } from './guerriers.js';
import {
  BIENS, NOMS_BIENS as SORTES, METIERS, GAIN_POTS, SAISONS_MAITRE, enReserve, usureBiens, equipe, fabrication,
  nommerMetiers,
} from './metiers.js';
import { BIOME, SAISONS, SEUIL_FLEUVE } from './monde.js';
import { ouvrirDiplomatie, partirCaravanes, appliquerDiplomatie, annulerDiplomatie } from './diplomatie.js';
import { avecBrigands, avecCatastrophes, PORTEE_RAID, avecConflits, ouvrirConflits, estCede, allies, apaiser, recevoirPresent, menacesSur, brasEnArmes, appliquerConflit, annulerConflit } from './conflits.js';
import { noterLien } from './confiance.js';
import { QUARTIERS, primeQuartier, primePort, coeurDuVillage, formerQuartiers, nomQuartier, direGain } from './quartiers.js';
import { avecRoutes, ouvrirRoutes, voieSur, lien, primeRoute, user, traces, tracer, poserRoute, oterRoute, serontRelies, GAIN_ROUTE } from './routes.js';
import { brasAuLoin, brasAuPays, reveler } from './survie.js';
import { PLACES, PRIORITES, bateauxPossibles, emploie, estFerme, estLibre, figerEmplois, ouvrirEmplois, rempli } from './emplois.js';
import { EAU, etatEau, pecheEau, peineBateau, poissonRestant, porteBateau, saisonPoisson, vider } from './eaux.js';
import {
  ETAGES, avecVille, villeAchevee, HAMEAU, SANCTUAIRE, placesEtage, hameaux, hameauDe, partsHameaux, raisonHameau, raisonOuvrage, coursCanal, canalSur, primeVille, objectifsVille, vivreEnVille,
  appliquerVille, annulerVille,
} from './ville.js';
import { avancerChantier, appliquerChantier, annulerChantier } from './chantiers.js';
import { avecCites, citesAchevees, ouvrirCites, naviguerLignes, effetsCite, renomCite, objectifsCite, raisonPort, appliquerCite, annulerCite, denree, NACRE, OBSIDIENNE, TEINTURES, SCIE, AGE_CITE } from './cites.js';

/** Les voisines ont elles aussi des éclaireurs, que l'on peut croiser, à partir de la saison `monde.rencontres`. */
export const avecRencontres = (monde) => avecVoisins(monde) && monde.rencontres != null && monde.survie.tour >= monde.rencontres;

/** Un éclaireur prend des bras et court des risques, et des cartes partagées ou un renvoi ont des suites, à partir de la saison `monde.engage`. */
export const avecEngagement = (monde) => avecRencontres(monde) && monde.engage != null && monde.survie.tour >= monde.engage;
/** Les métiers, et les toits vides d'une petite tribu qui attirent du monde, à partir de la saison `monde.metiers`. */
export const avecMetiers = (monde) => avecEngagement(monde) && monde.metiers != null && monde.survie.tour >= monde.metiers;
/** Chaque village retient les règles de la saison, pour les calculs qui ne regardent que la tribu. */
function marquerRegles(monde) {
  if (!avecEngagement(monde)) return;
  ouvrirRoutes(monde);
  for (const t of monde.tribus) {
    const v = t.village;
    if (!v) continue;
    v.engage = true;
    if (avecRoutes(monde) && !v.quartiers) { v.quartiers = []; v.exigeQuartier = v.age < 2; }
    if (v.metiers || !avecMetiers(monde)) continue;
    v.metiers = true;
    v.biens ??= {};
    v.exigeMetier = v.age < 2; // un village déjà lancé garde ses anciens buts
  }
  ouvrirConflits(monde);
  ouvrirGuerre(monde);
  ouvrirInventions(monde);
  ouvrirDiplomatie(monde);
  ouvrirCites(monde);
  ouvrirTerritoire(monde);
  for (const t of monde.tribus) ouvrirEmplois(t);
}

const minuscule = (s) => s.charAt(0).toLowerCase() + s.slice(1);
const borne = (x, a, b) => (x < a ? a : x > b ? b : x);

/** Les règles du village ne valent qu'à partir de la saison `monde.batir` (les vieilles saisons se rejouent sans elles). */
export const avecVillage = (monde) => monde.batir != null && (monde.survie?.tour ?? 0) >= monde.batir;

/** Les voisines ne bâtissent, ne naviguent et ne commercent qu'à partir de la saison `monde.voisins`. */
export const avecVoisins = (monde) => avecVillage(monde) && monde.voisins != null && monde.survie.tour >= monde.voisins;

/** Le renom, la grande fête, les agrandissements et les savoir-faire du pays valent à partir de la saison `monde.accueil`. */
export const avecAccueil = (monde) => avecVoisins(monde) && monde.accueil != null && monde.survie.tour >= monde.accueil;

export const AGES = [
  { nom: 'Campement', texte: 'Quelques tentes au bord de l’eau.' },
  { nom: 'Hameau', texte: 'Des huttes, des champs : on reste.' },
  { nom: 'Village', texte: 'Des greniers pleins et des bateaux sur l’eau.' },
  { nom: 'Bourg', texte: 'On passe les fleuves et l’on rêve en grand.' },
  { nom: 'Ville', une: true, texte: 'Les huttes deviennent des maisons, et l’on fonde au loin.' },
  { nom: 'Cité', une: true, texte: 'Un grand port, des navires au large : tout le pays vient jusqu’à nous.' },
];
/** « un bourg », « une ville ». */
export const unAge = (n) => `${AGES[n].une ? 'une' : 'un'} ${AGES[n].nom.toLowerCase()}`;
export const BATIMENTS = {
  hutte: { nom: 'Hutte', age: 0, bois: 6, pierre: 0, effet: '+5 places', desc: 'Une famille s’y installe dès qu’elle est finie. Sans place, plus de naissances.' },
  bateau: { nom: 'Bateau', age: 0, bois: 8, pierre: 0, eau: true, effet: 'Pêche, navigue', desc: 'Il pêche tout seul. Les deux premiers se mènent en famille, les suivants prennent 2 pêcheurs chacun. Fais-le glisser sur l’eau : il découvre le pays.' },
  sechoir: { nom: 'Séchoir', age: 0, bois: 5, pierre: 0, max: 2, effet: '−30 % de pertes', desc: 'La viande et le poisson se gâtent moins.' },
  reserve: { nom: 'Réserve', age: 0, bois: 7, pierre: 0, effet: '+30 vivres gardés', desc: 'On peut garder davantage de vivres d’une saison à l’autre.' },
  champ: { nom: 'Champ', age: 1, bois: 6, pierre: 0, effet: 'Moisson d’automne', desc: 'Il donne un peu l’été, beaucoup à l’automne. Mieux sur une plaine au bord de l’eau.' },
  enclos: { nom: 'Enclos', age: 1, bois: 10, pierre: 0, effet: 'Vivres toute l’année', desc: 'Des bêtes, du lait et de la viande, même en hiver.' },
  ponton: { nom: 'Ponton', age: 1, bois: 10, pierre: 2, effet: '+30 % de pêche', desc: 'Les bateaux proches pêchent mieux. Posé sur un autre rivage, il ouvre un nouveau quartier autour de lui.' },
  atelier: { nom: 'Atelier', age: 1, bois: 10, pierre: 6, max: 2, effet: 'Bois, pierre, outils', desc: 'On y rapporte 40 % de bois et de pierre en plus, et ses tailleurs font des outils. Mieux près du silex et de la roche.' },
  cercle: { nom: 'Cercle de pierres', age: 1, bois: 0, pierre: 12, max: 3, effet: '+3 de moral', desc: 'On s’y rassemble. Il restera longtemps après nous.' },
  grenier: { nom: 'Grenier', age: 2, bois: 16, pierre: 10, effet: '+80 vivres gardés', desc: 'Les moissons passent l’hiver : −25 % de pertes.' },
  pont: { nom: 'Pont', age: 3, bois: 24, pierre: 18, eau: true, duree: 2, effet: 'Traverse le fleuve', desc: 'On passe le fleuve à pied sec, et des gens d’ailleurs viennent voir.' },
  maison: { nom: 'Grande Maison', age: 3, bois: 70, pierre: 55, max: 1, duree: 3, effet: 'L’œuvre de la tribu', desc: 'Trois saisons de travail. Quand son feu s’allume, la tribu est devenue un peuple.' },
  // Toujours ajouter à la fin : la sauvegarde retient le rang de chaque type.
  marche: { nom: 'Marché', age: 2, bois: 14, pierre: 8, max: 1, voisins: true, effet: 'Meilleurs échanges', desc: 'Les gens d’ailleurs viennent jusqu’ici : on reçoit un quart de plus à chaque échange.' },
  phare: { nom: 'Feu des marins', age: 3, bois: 20, pierre: 24, max: 1, voisins: true, effet: '+15 km par bateau', desc: 'Son feu se voit de loin : les bateaux vont jusqu’à 45 km et pêchent un peu mieux.' },
  eclaireur: { nom: 'Éclaireur', age: 0, bois: 2, pierre: 0, vivres: 10, max: 3, duree: 0, effet: 'Explore à pied', desc: 'Il part à pied découvrir le pays et rencontrer les autres tribus. Tant qu’il est parti, il manque un dixième des bras.' },
  poterie: { nom: 'Poterie', age: 1, bois: 10, pierre: 5, max: 2, metiers: true, effet: 'Fait des pots', desc: 'Des pots pour garder les vivres et pour échanger. Mieux près de l’argile, d’une rive et du bois.' },
  tissage: { nom: 'Tissage', age: 1, bois: 12, pierre: 0, max: 2, metiers: true, effet: 'Fait des étoffes', desc: 'Des étoffes contre le froid, pour le moral et pour échanger. Mieux près des enclos et des champs.' },
  palissade: { nom: 'Palissade', age: 1, bois: 10, pierre: 0, max: 3, conflits: true, effet: '+5 de défense', desc: 'Des pieux serrés. Rien de ce qui est à moins de 3 km ne peut être abîmé. Plus loin que 4 km du but des assaillants, elle compte pour moitié.' },
  tour: { nom: 'Tour de guet', age: 1, bois: 8, pierre: 3, max: 2, conflits: true, effet: '+3 de défense, voit venir', desc: 'Dès que des guetteurs rôdent, on sait combien ils sont et ce qu’ils visent.' },
  puits: { nom: 'Puits', age: 4, bois: 4, pierre: 9, ville: true, effet: 'Eau à 5 km', desc: 'Il donne l’eau à toutes les maisons à moins de 5 km. Petit : il se glisse entre les huttes, ou au milieu d’une rue.' },
  abri: { nom: 'Abri à bois', age: 4, bois: 9, pierre: 2, ville: true, effet: 'Feu à 5 km', desc: 'Il chauffe toutes les maisons à moins de 5 km. Petit : il s’adosse aux huttes. Elles brûlent un peu de bois, deux fois plus l’hiver.' },
  hameau: { nom: 'Hameau', age: 4, bois: 28, pierre: 8, vivres: 40, max: 3, duree: 2, ville: true, effet: 'Un second village', desc: 'Des familles partent vivre au loin. On bâtit autour d’elles comme au camp. Relie-les par une route, ou par un ponton de chaque côté.' },
  canal: { nom: 'Grand canal', age: 4, bois: 30, pierre: 60, max: 1, duree: 3, ville: true, effet: 'Eau et moissons', desc: 'Il amène l’eau jusqu’ici : +30 % pour les champs qu’il longe, et de l’eau pour les maisons.' },
  rempart: { nom: 'Rempart', age: 4, bois: 20, pierre: 85, max: 1, duree: 4, ville: true, effet: '+15 de défense', desc: 'Pose sa porte : le mur fait le tour du camp à cette distance. Rien de ce qui est dedans ne peut être abîmé.' },
  sanctuaire: { nom: 'Sanctuaire', age: 4, bois: 38, pierre: 60, max: 1, duree: 4, ville: true, effet: '+4 moral, +3 renom', desc: 'On vient le voir de très loin, et certains restent.' },
  scierie: { nom: 'Scierie', age: 4, bois: 14, pierre: 8, max: 3, cites: true, effet: 'Du bois sans bras', desc: 'Elle coupe du bois toute seule, chaque saison, et replante derrière elle. Mieux au cœur d’une forêt, près d’un hameau.' },
  digue: { nom: 'Digue', age: 1, bois: 4, pierre: 6, max: 4, catastrophes: true, effet: 'Arrête l’eau à 3 km', desc: 'Un talus de terre et de pierres au bord de l’eau. Quand elle monte, rien n’est inondé à moins de 3 km.' },
  // Les monuments des grands buts (buts.js) : un seul se bâtit, celui du but que l'on a choisi.
  colosse: { nom: 'Colosse du port', age: 2, bois: 30, pierre: 60, max: 1, duree: 3, but: true, effet: '+20 % de pêche', desc: 'Un géant de pierre, une torche à la main, tourné vers le large. Les bateaux rentrent plus chargés.' },
  arbre: { nom: 'Arbre de la paix', age: 2, bois: 30, pierre: 30, max: 1, duree: 3, but: true, effet: '+2 de confiance par saison', desc: 'Chaque tribu y noue un ruban de sa couleur. Toutes nous font un peu plus confiance, saison après saison.' },
  geant: { nom: 'Cercle géant', age: 2, bois: 15, pierre: 80, max: 1, duree: 3, but: true, effet: '+4 moral, +3 renom', desc: 'Deux anneaux de pierres levées, et des linteaux que l’on ne sait plus comment hisser.' },
  cairn: { nom: 'Grand cairn', age: 2, bois: 15, pierre: 65, max: 1, duree: 3, but: true, effet: '+12 km par voyage', desc: 'On le voit de si loin que l’on ose aller plus loin : bateaux et éclaireurs font 12 km de plus par saison.' },
  porte: { nom: 'Porte des gardiens', age: 2, bois: 45, pierre: 45, max: 1, duree: 3, but: true, effet: '+8 de défense', desc: 'Deux gardiens de bois et de pierre. Qui la voit de loin y réfléchit à deux fois.' },
  mat: { nom: 'Mât des victoires', age: 2, bois: 60, pierre: 25, max: 1, duree: 3, but: true, effet: '+25 % aux bandes', desc: 'Un tronc sculpté, chargé des boucliers pris au loin. Nos bandes partent plus nombreuses.' },
};
export const TYPES = Object.keys(BATIMENTS);
/** Ce qui se déplace : les bateaux et les éclaireurs. */
export const estUnite = (b) => b.type === 'bateau' || b.type === 'eclaireur';
/** Agrandir un bâtiment achevé : l'usage du surplus. `max` : combien de fois (1 si absent). */
export const AMELIORATIONS = {
  hutte: { nom: 'Grande hutte', age: 1, bois: 7, pierre: 6, effet: '+4 places' },
  bateau: { nom: 'Bateau et filets', age: 1, bois: 9, pierre: 2, effet: '+35 % de pêche' },
  champ: { nom: 'Champ irrigué', age: 1, bois: 4, pierre: 8, effet: '+50 % de moisson' },
  enclos: { nom: 'Grand enclos', age: 1, bois: 10, pierre: 4, effet: '+50 % de vivres' },
  cercle: { nom: 'Grand cercle', age: 1, bois: 0, pierre: 14, max: 2, effet: '+1 de renom par saison, +1 de moral' },
  ponton: { nom: 'Grand port', age: 5, bois: 45, pierre: 40, cites: true, effet: '2 lignes de navires' },
};
const PLACES_GRANDE = 4;
const niveau = (b) => b.niveau ?? 0;
/** Un bateau à filets peut encore recevoir une grande voile tissée. */
const VOILES = { nom: 'Grand voilier', age: 2, bois: 8, pierre: 0, etoffes: 4, max: 2, effet: '+15 km par saison' };
/** Le prochain agrandissement de ce bâtiment, ou null. */
export const travaux = (monde, b) => (!b ? null : b.type === 'bateau' && niveau(b) === 1 && avecMetiers(monde) ? VOILES : AMELIORATIONS[b.type]?.cites && !avecCites(monde) ? null : AMELIORATIONS[b.type] ?? null);
export const nomBatiment = (b) => (b.etage ? ETAGES[b.etage].nom : !niveau(b) ? BATIMENTS[b.type].nom : b.type === 'bateau' && niveau(b) > 1 ? VOILES.nom : AMELIORATIONS[b.type].nom);
/** Ce que chaque pays a appris : on bâtit en terre au Sahel, on pêche sous la glace et on élève des rennes dans le Nord. */
const SAVOIRS = {
  sahel: { bois: 0.6, texte: 'Ici, on bâtit en terre crue : il faut moins de bois.' },
  steppe: { bois: 0.75, enclos: 1.25, texte: 'Ici, on tend des yourtes de feutre et l’on suit les troupeaux : moins de bois, de meilleurs enclos.' },
  grandNord: { bois: 0.8, peche: 1.35, enclos: 1.6, rennes: 0.6, texte: 'Ici, on élève des rennes, on pêche sous la glace et on échange des fourrures. Les champs ne donnent presque rien.' },
};
/** Les mots du Grand Nord, posés au départ de la partie. */
const NOMS_NORD = [
  [BATIMENTS.enclos, { nom: 'Enclos à rennes', desc: 'Des rennes, du lait et de la viande. Ils trouvent le lichen sous la neige : l’hiver leur coûte peu.' }],
  [AMELIORATIONS.enclos, { nom: 'Grand enclos à rennes' }],
  [BATIMENTS.tissage, { nom: 'Pelleterie', effet: 'Fait des fourrures', desc: 'Des fourrures contre le froid, pour le moral et pour échanger contre des vivres. Mieux près de la taïga, du gibier et des rennes.' }],
];
const NOMS_AILLEURS = NOMS_NORD.map(([o, l]) => [o, Object.fromEntries(Object.keys(l).map((k) => [k, o[k]]))]);
export function nommerPays(monde) {
  nommerMetiers(monde);
  for (const [o, l] of monde.region?.id === 'grandNord' ? NOMS_NORD : NOMS_AILLEURS) Object.assign(o, l);
}
export const savoirDuPays = (monde) => (avecAccueil(monde) ? SAVOIRS[monde.region?.id] ?? null : null);
/** Le prix d'un bâtiment dans ce pays. */
export function coutBatiment(monde, type) {
  const B = BATIMENTS[type];
  const pays = savoirDuPays(monde);
  const k = B.eau ? 1 : (type === 'enclos' && pays?.rennes) || (pays?.bois ?? 1); // la terre crue ne fait ni bateau ni pont
  return { bois: Math.round(B.bois * k), pierre: B.pierre, ...(B.vivres ? { vivres: B.vivres } : {}) };
}
const GRANDS = new Set(['champ', 'enclos', 'cercle', 'maison', 'marche', 'hameau', 'sanctuaire', 'arbre', 'geant', 'porte']);
const PETITS = new Set(['puits', 'abri', 'digue']); // ils s'adossent aux huttes
/** En ville, il ne reste pas de grande place : le marché dresse ses étals entre les maisons. */
export const marcheSerre = (monde, t) => Boolean(t.joueur) && avecCites(monde) && t.village.age > 3;
/** Combien on peut en avoir : une ville a besoin de plusieurs marchés. */
export const maxDe = (t, type) => (type === 'marche' && t.village?.age > 3 ? 4 : BATIMENTS[type].max);

export const LOGEMENT_CAMP = 30;
const PLACES_HUTTE = 5;
export const RAYON_BATIR = 8;       // km autour du camp ou d'un ponton
const RAYON_PONTON = 6;
export const NAVIGATION = 30;       // km par saison
const TERRITOIRE = 6;               // km : on ne bâtit pas si près du camp d'une autre tribu
export const MAX_CHANTIER = 6;      // bandes au bois et à la pierre
/** Les seules questions posées au joueur bâtisseur ; pour le reste, les anciens tranchent sans déranger. */
export const GRANDES_QUESTIONS = new Set(['rencontre', 'union']);

const BOIS = { [BIOME.FORET]: 1, [BIOME.TAIGA]: 1, [BIOME.JUNGLE]: 1, [BIOME.PLAINE]: 0.4, [BIOME.MARAIS]: 0.35, [BIOME.GARRIGUE]: 0.4, [BIOME.PRAIRIE]: 0.25, [BIOME.SAVANE]: 0.35, [BIOME.STEPPE]: 0.2, [BIOME.TOUNDRA]: 0.2 };
const FERTILE = { [BIOME.PLAINE]: 1.2, [BIOME.PRAIRIE]: 1, [BIOME.SAVANE]: 0.9, [BIOME.JUNGLE]: 0.9, [BIOME.FORET]: 0.8, [BIOME.STEPPE]: 0.7, [BIOME.GARRIGUE]: 0.7, [BIOME.MARAIS]: 0.6, [BIOME.TAIGA]: 0.5, [BIOME.TOUNDRA]: 0.35 };
const SAISON_CHAMP = [0, 5, 16, 0];
const SAISON_CHAMP_TROPIQUES = [4, 5, 9, 3];
const SAISON_ENCLOS = [5, 6.5, 6, 4];
const SAISON_RENNES = [5, 6, 6.5, 6]; // ils grattent la neige pour le lichen : l'hiver leur coûte peu

const eau = (m, c) => Boolean(m.ocean[c] || m.lacId[c] >= 0 || m.riviere[c]);
export const surEau = eau;
export const distance = (m, a, b) => Math.hypot((a % m.N) - (b % m.N), ((a / m.N) | 0) - ((b / m.N) | 0));
const caseCamp = (m, t) => t.position.y * m.N + t.position.x;
const fini = (b) => b.reste === 0;
/** Achevé, et pas abîmé par des pillards. */
const sert = (b) => fini(b) && b.abime == null;
const compte = (v, type, avecChantiers = false) => v.batiments.filter((b) => b.type === type && (avecChantiers || fini(b))).length;

function* autour(m, c, r) {
  const x0 = c % m.N;
  const y0 = (c / m.N) | 0;
  const e = Math.ceil(r);
  for (let dy = -e; dy <= e; dy++) {
    for (let dx = -e; dx <= e; dx++) {
      const x = x0 + dx;
      const y = y0 + dy;
      if (x < 0 || y < 0 || x >= m.N || y >= m.N || Math.hypot(dx, dy) > r) continue;
      yield y * m.N + x;
    }
  }
}

/** Les villages des autres tribus. */
export const autresVillages = (monde, t) => (avecVoisins(monde) ? monde.tribus.filter((o) => o !== t && !o.disparue && o.village) : []);
export const navigation = (t) => (t.village.batiments.some((b) => b.type === 'phare' && fini(b)) ? NAVIGATION + 15 : NAVIGATION);

export function demarrerVillage(monde) {
  monde.coupe = new Float32Array(monde.N * monde.N); // part de la forêt déjà abattue, de 0 à 1
  monde.villageRng = creerAleatoire(`strates:${monde.graine}:village`);
  const j = monde.tribus.find((t) => t.joueur);
  if (j) equiperVillage(j);
  marquerRegles(monde);
}
export function equiperVillage(t) {
  t.village ??= { bois: 14, pierre: 2, age: 0, batiments: [], milles: 0, trouvailles: [], fini: null };
  return t.village;
}

/** Où l'on peut bâtir : autour du camp et de chaque ponton achevé. `lieu` : le camp prévu, s'il change. */
function ancres(monde, t, lieu = caseCamp(monde, t)) {
  return [{ c: lieu, r: RAYON_BATIR }, ...t.village.batiments.filter((b) => (b.type === 'ponton' || b.type === 'hameau') && fini(b)).map((b) => ({ c: b.c, r: b.type === 'hameau' ? HAMEAU.rayon : RAYON_PONTON }))];
}
/** Un bâtiment trop loin du camp et de tout ponton est à l'abandon : il attend le retour de la tribu. */
export const enService = (monde, t, b, lieu) => estUnite(b) || ancres(monde, t, lieu).some((a) => distance(monde, a.c, b.c) <= a.r + 1.5);

function ceQuiManque(v, prix) {
  const l = [];
  if (v.bois < prix.bois) l.push(`${prix.bois - v.bois} de bois`);
  if (v.pierre < prix.pierre) l.push(`${prix.pierre - v.pierre} de pierre`);
  for (const x of SORTES) if (prix[x] > enReserve(v, x)) l.push(direLot({ [x]: prix[x] - enReserve(v, x) }));
  return l.length ? `Il manque ${l.join(' et ')}.` : null;
}
/** Pourquoi on ne peut pas bâtir ce type ici, ou null si on le peut. `prix` : ce qu'il faut avoir pour commencer. */
export function raisonBatir(monde, t, type, c, prix = null, s = 0) {
  const v = t.village;
  const B = BATIMENTS[type];
  if (!B) return 'On ne sait pas bâtir cela.';
  if (B.voisins && !avecVoisins(monde)) return 'On ne sait pas encore bâtir cela.';
  if (B.metiers && !avecMetiers(monde)) return 'On ne sait pas encore bâtir cela.';
  if (B.conflits && !avecConflits(monde)) return 'On ne sait pas encore bâtir cela.';
  if (B.ville && !avecVille(monde)) return 'On ne sait pas encore bâtir cela.';
  if (B.cites && !avecCites(monde)) return 'On ne sait pas encore bâtir cela.';
  if (B.catastrophes && !avecCatastrophes(monde)) return 'On ne sait pas encore bâtir cela.';
  if (B.but && !v.batiments.some((b) => b.type === type)) {
    const raison = raisonMonument(monde, t, type);
    if (raison) return raison;
  }
  if (B.age > v.age) return `Il faut d’abord devenir ${unAge(B.age)}.`;
  const max = maxDe(t, type);
  if (max && compte(v, type, true) >= max) return type === 'eclaireur' ? `Pas plus de ${max} éclaireurs.` : max === 1 ? (B.ville || B.but ? 'Un seul suffit.' : 'Il n’y en aura qu’une.') : `Pas plus de ${max}.`;
  if (type === 'bateau' && compte(v, type, true) >= bateauxPossibles(t)) return `Personne pour le mener. Il faut être ${bateauxPossibles(t) * 14}.`;
  const manque = ceQuiManque(v, prix ?? coutBatiment(monde, type));
  if (manque) return manque;
  if (B.vivres > t.vivres) return `Il manque ${Math.ceil(B.vivres - t.vivres)} vivres pour la route.`;
  if (type === 'eclaireur' && avecMetiers(monde) && raisonArtisans(monde, t)) return raisonArtisans(monde, t);
  return c == null ? null : raisonLieu(monde, t, type, c, s) ?? (type === 'canal' && !coursCanal(monde, t, c) ? 'Aucun passage pour amener l’eau jusqu’ici.' : null);
}
export function raisonLieu(monde, t, type, c, s = 0) {
  return raisonCase(monde, t, type, c) ?? (avecEmprises(monde) ? raisonPlace(monde, t, type, c, s) : null);
}
const raisonPlace = (monde, t, type, c, s) => raisonEmprise(monde, t, type, c, s, {
  petits: PETITS, serre: PETITS.has(type) || seGlisse(monde, t, type), dansLEau: (x) => eau(monde, x), canal: (x) => canalSur(monde, t, x), camp: (o) => caseCamp(monde, o),
});
// Un pont se glisse entre les maisons de la rive : sans cela, des berges bien bâties privaient un bourg de pont pour toujours.
const seGlisse = (monde, t, type) => (type === 'marche' && marcheSerre(monde, t)) || (type === 'pont' && Boolean(t.joueur));
/** Ce que dit la case elle-même, sans regarder la place qu'il faut autour. */
function raisonCase(monde, t, type, c) {
  const v = t.village;
  if (c < 0 || c >= monde.N * monde.N) return 'Hors de la carte.';
  if (!t.connu[c]) return 'On ne bâtit pas en terre inconnue.';
  if (t.joueur && monde.repaire && distance(monde, monde.repaire.c, c) < 2.5) return 'Des brigands tiennent cet endroit.';
  if (t.joueur && monde.poste && distance(monde, monde.poste.c, c) < 1.5) return 'Notre poste occupe cet endroit.';
  const B = BATIMENTS[type];
  if (type === 'bateau') {
    if (!eau(monde, c)) return 'Un bateau se met à l’eau : mer, lac ou rivière.';
    if (!porteBateau(monde, c)) return 'Ce ruisseau est trop étroit pour un bateau.';
    const e = etatEau(monde, c, monde.survie.tour % 4);
    if (e === EAU.SEC) return 'Le lit est à sec en cette saison.';
    if (e === EAU.GELEE) return 'L’eau est gelée. Attends le dégel, ou pose-le en mer.';
  }
  if (type === 'pont' && !monde.riviere[c]) return 'Un pont se pose sur une rivière.';
  if (!B.eau && eau(monde, c)) return 'Il faut la terre ferme.';
  const presBateau = type === 'ponton' && v.batiments.some((b) => b.type === 'bateau' && fini(b) && distance(monde, b.c, c) <= 4);
  if (B.ville && raisonOuvrage(monde, t, type, c)) return raisonOuvrage(monde, t, type, c);
  if (type === 'hameau') {
    const r = raisonHameau(monde, t, c);
    if (r) return r;
  } else if (!presBateau && !ancres(monde, t).some((a) => distance(monde, a.c, c) <= a.r)) {
    return type === 'ponton' ? 'Trop loin : envoie d’abord un bateau près de ce rivage.' : 'Trop loin du camp et de tout ponton.';
  }
  if (type === 'scierie') {
    if (boisAutour(monde, c) < SCIERIE.foret) return 'Il n’y a pas assez d’arbres ici.';
    if (v.batiments.some((b) => b.type === 'scierie' && distance(monde, b.c, c) < SCIERIE.entre)) return 'Une autre scierie coupe déjà cette forêt.';
  }
  if (type === 'ponton' && ![...autour(monde, c, 1.5)].some((x) => eau(monde, x))) return 'Un ponton touche l’eau.';
  if (type === 'digue' && ![...autour(monde, c, 1.5)].some((x) => eau(monde, x))) return 'Une digue se dresse au bord de l’eau.';
  if (type === 'colosse' && ![...autour(monde, c, 1.5)].some((x) => eau(monde, x))) return 'Il se dresse au bord de l’eau.';
  if (!B.eau) {
    if (monde.biome[c] === BIOME.GLACIER) return 'Rien ne tient sur la glace.';
    if (monde.pente[c] > (GRANDS.has(type) ? 0.24 : 0.32)) return 'La pente est trop raide.';
    if (type === 'champ' && !FERTILE[monde.biome[c]]) return 'Rien ne pousse sur ce sol.';
    if (distance(monde, caseCamp(monde, t), c) < 2) return 'Laisse de la place autour du feu.';
  }
  if (!B.eau && type !== 'eclaireur' && type !== 'puits' && voieSur(monde, c) === 2) return 'La route passe là.'; // un puits peut se creuser au milieu d'une rue
  if (!B.eau && type !== 'eclaireur' && canalSur(monde, t, c)) return 'Le canal passe là.';
  const serre = seGlisse(monde, t, type);
  const place = avecEmprises(monde); // les emprises remplacent ces écarts, sauf entre ce qui bouge
  for (const b of v.batiments) {
    if (b.type === 'parti' || (place && EMPRISES[type] && !(estUnite(b) && B.eau))) continue;
    if (b.type === 'eclaireur' && type !== 'eclaireur') continue; // il se poussera
    const petit = PETITS.has(type) || PETITS.has(b.type);
    const d = serre ? (GRANDS.has(b.type) && type !== 'pont' ? 1.6 : PETITS.has(b.type) ? 1 : 1.35) : GRANDS.has(type) && GRANDS.has(b.type) ? 2.8 : GRANDS.has(type) || GRANDS.has(b.type) ? (petit ? 1.35 : 2.2) : petit ? 1 : 1.9;
    if (distance(monde, b.c, c) < d) return 'La place est prise.';
  }
  for (const o of autresVillages(monde, t)) {
    if (type !== 'bateau' && distance(monde, caseCamp(monde, o), c) < TERRITOIRE) return `C’est la terre de la ${minuscule(o.nom)}.`;
    if (o.village.batiments.some((b) => b.type !== 'eclaireur' && b.type !== 'parti' && distance(monde, b.c, c) < (GRANDS.has(type) || GRANDS.has(b.type) ? 2.8 : 1.9))) return `La ${minuscule(o.nom)} s’est déjà installée là.`;
  }
  return null;
}

// ── Ce que rapportent les bâtiments, les bateaux et les bandes ─────────────
/** De 0 à 1 : ce que donne ce bâtiment avec les gens qui y travaillent (emplois.js). */
export const plein = (t, b) => rempli(t, b, brasAuLoin(t));
export const personneABord = (t, b) => b.type === 'bateau' && b.reste === 0 && plein(t, b) === 0;
export function rendementBateau(monde, t, c, saison, sauf = null, lieu = undefined) {
  let p;
  if (estCede(monde, t, c)) return 0;
  if (sauf && personneABord(t, sauf)) return 0; // il reste à quai
  if (monde.ocean[c]) p = 5;
  else if (monde.lacId[c] >= 0) p = monde.lacs[monde.lacId[c]].sale ? 1.5 : 4.5;
  else if (porteBateau(monde, c)) p = monde.flux[c] < SEUIL_FLEUVE ? 3.2 : 4.2 + Math.min(1.6, monde.flux[c] / 1500);
  else return 0;
  for (const r of monde.ressources) {
    if (r.type !== 'poisson' && r.type !== 'coquillages') continue;
    if (distance(monde, r.c, c) <= 3) { p += r.type === 'poisson' ? 3 : 1.5; break; }
  }
  const v = t.village;
  const voisins = v.batiments.filter((b) => b !== sauf && b.type === 'bateau' && fini(b) && distance(monde, b.c, c) <= 3).length
    + autresVillages(monde, t).reduce((n, o) => n + o.village.batiments.filter((b) => b.type === 'bateau' && fini(b) && distance(monde, b.c, c) <= 3).length, 0); // on partage l'eau avec eux aussi
  const dA = Math.min(...ancres(monde, t, lieu).map((a) => distance(monde, a.c, c)));
  const loin = dA <= 12 ? 1 : dA <= 25 ? 0.6 : 0.2;
  const ponton = v.batiments.some((b) => b.type === 'ponton' && fini(b) && distance(monde, b.c, c) <= 6) ? 1.3 : 1;
  const feu = navigation(t) > NAVIGATION ? 1.15 : 1;
  const cl = monde.survie.climat;
  const filets = (sauf && niveau(sauf) ? 1.35 : 1) * (savoirDuPays(monde)?.peche ?? 1) * (sait(t, 'filet') ? INV.filet : 1);
  return (p * saisonPoisson(monde, c, saison) * pecheEau(monde, c, saison) * poissonRestant(monde, c) * loin * ponton * feu * filets * primePort(monde, v, c) * (debout(t, 'colosse') ? COLOSSE : 1) * cl.facteur * (cl.evenement?.effets?.peche ?? 1)) / (1 + 0.12 * voisins) * (sauf ? plein(t, sauf) : 1);
}
/** Après une crue ou une pluie de cendre, la terre donne plus pendant deux ans (catastrophes.js). */
export const FERTILITE = 1.3;
export const terreNourrie = (monde, b) => b?.limon != null && monde.survie.tour - b.limon <= 8;
/** `t` : la tribu qui le cultive ; ce qu'elle sait faire compte (inventions.js). */
export function rendementChamp(monde, c, saison, b = null, t = null) {
  const f = (FERTILE[monde.biome[c]] ?? 0) + (monde.fertile[c] ? 0.25 : 0);
  const cl = monde.survie.climat;
  const rigoles = t && sait(t, 'irrigation') && presDeLeau(monde, c);
  let annee = avecSaisons(monde) ? anneeDesChamps(monde, saison) * (saison === 2 && semeTard(monde, b) ? SEMIS_TARDIF : 1) : cl.facteur * (cl.evenement?.effets?.cueillette ?? 1);
  if (rigoles && annee < 1) annee = 1 - (1 - annee) * INV.secheresse;
  return (monde.region?.tropical ? SAISON_CHAMP_TROPIQUES : SAISON_CHAMP)[saison] * f * (b && niveau(b) ? 1.5 : 1) * (terreNourrie(monde, b) ? FERTILITE : 1) * annee
    * (rigoles ? INV.irrigation : 1) * (t && sait(t, 'charrue') && t.village.batiments.some((x) => x.type === 'enclos' && sert(x)) ? INV.charrue : 1);
}
/** Ce qu'un quartier et une route ajoutent à un champ, un enclos ou un atelier déjà bâti. */
export const primeLieu = (monde, t, b, lieu = caseCamp(monde, t)) => primeQuartier(t.village, b) * primeRoute(monde, lieu, b.c) * primeVille(monde, t, b);
export const rendementEnclos = (monde, saison, b = null) => (savoirDuPays(monde)?.rennes ? SAISON_RENNES : SAISON_ENCLOS)[saison] * (b && niveau(b) ? 1.5 : 1) * (savoirDuPays(monde)?.enclos ?? 1);
/** Bois ou pierre rapportés par une bande postée sur cette case. */
export function rendementBande(monde, t, a, c) {
  let s = 0;
  let n = 0;
  for (const x of autour(monde, c, 2)) {
    n++;
    if (a === 'bois') s += eau(monde, x) ? 0 : (BOIS[monde.biome[x]] ?? 0) * (1 - (monde.coupe?.[x] ?? 0));
    else if (monde.biome[x] === BIOME.ROCHE) s += 1;
    else if (monde.riviere[x]) s += 0.55; // galets de rivière
    else if (!eau(monde, x) && monde.pente[x] > 0.15) s += 0.45;
  }
  let v = a === 'bois' ? 1 + 4 * (s / n) : 0.8 + 3 * Math.min(1, (s / n) * 1.6);
  if (a === 'pierre' && monde.ressources.some((r) => r.type === 'silex' && distance(monde, r.c, c) <= 3)) v += 1.5;
  if (t.village.batiments.some((b) => b.type === 'atelier' && sert(b))) v *= 1.4;
  if (t.village.age > 3) v *= borne(t.population / 100, 1, 2.5); // en ville, une bande compte bien plus de monde
  if (t.village.age >= AGE_CITE) v *= SCIE; // cet âge n'existe qu'avec les Cités
  if (denree(t, 'obsidienne')) v *= OBSIDIENNE;
  if (sait(t, 'metal')) v *= INV.metal;
  return v * brasAuPays(t) * primeRoute(monde, caseCamp(monde, t), c);
}
/** Une scierie : ce qu'elle rapporte au moins, en pleine forêt en plus ; ce qu'il lui faut d'arbres, et la distance entre deux. */
export const SCIERIE = { moins: 2, foret: 0.15, plein: 9, entre: 7 };
/** La part de forêt encore debout autour d'une case, de 0 à 1. */
export function boisAutour(monde, c) {
  let s = 0;
  let n = 0;
  for (const x of autour(monde, c, 2)) {
    n++;
    if (!eau(monde, x)) s += (BOIS[monde.biome[x]] ?? 0) * (1 - (monde.coupe?.[x] ?? 0));
  }
  return s / n;
}
/** Le bois qu'une scierie rapporte chaque saison, ici. Un hameau que rien ne relie en garde la moitié. */
export function rendementScierie(monde, t, c, parts = partsHameaux(monde, t)) {
  const v = (SCIERIE.moins + SCIERIE.plein * boisAutour(monde, c)) * (t.village.age >= AGE_CITE ? SCIE : 1) * (denree(t, 'obsidienne') ? OBSIDIENNE : 1);
  return Math.round(v * (parts?.get(hameauDe(monde, t, c)) ?? 1));
}
/** Ce que chaque scierie rapporte cette saison : [{ c, n }]. */
export function boisDesScieries(monde, t) {
  const l = t.village.batiments.filter((b) => b.type === 'scierie' && sert(b) && enService(monde, t, b));
  if (!l.length) return l;
  const parts = partsHameaux(monde, t);
  return l.map((b) => ({ c: b.c, n: Math.round(rendementScierie(monde, t, b.c, parts) * plein(t, b)) }));
}
/** La meilleure place de la zone pour couper du bois ou tirer de la pierre (loin des bandes déjà posées). */
export function meilleurChantier(monde, t, a, c0, prises = []) {
  let mieux = -1;
  let vMax = -1;
  for (const c of autour(monde, c0, 6)) {
    if (eau(monde, c) || monde.biome[c] === BIOME.GLACIER || distance(monde, c0, c) < 2) continue;
    let v = rendementBande(monde, t, a, c) - distance(monde, c0, c) * 0.08;
    for (const p of prises) if (distance(monde, p, c) < 2) v -= 1;
    if (v > vMax) { vMax = v; mieux = c; }
  }
  return mieux >= 0 ? mieux : c0;
}
/** Effets du village sur une saison : vivres apportés, pertes, capacité, et le détail case par case. */
export function effetsVillage(monde, t, saison, lieu = undefined) {
  const e = { apport: 0, gate: 1, capacite: 0, moral: 0, gains: [] };
  const v = t.village;
  if (!v) return e;
  let sechoirs = 0;
  let cercles = 0;
  const parts = partsHameaux(monde, t, lieu);
  for (const b of v.batiments) {
    if (!sert(b) || !enService(monde, t, b, lieu)) continue;
    let g = 0;
    if (b.type === 'bateau') g = rendementBateau(monde, t, b.c, saison, b, lieu);
    else if (b.type === 'champ') g = rendementChamp(monde, b.c, saison, b, t) * primeLieu(monde, t, b, lieu) * plein(t, b);
    else if (b.type === 'enclos') g = rendementEnclos(monde, saison, b) * primeLieu(monde, t, b, lieu) * plein(t, b);
    else if (b.type === 'sechoir' && sechoirs++ < 2) e.gate *= 0.7;
    else if (b.type === 'grenier') { e.capacite += 80; e.gate *= 0.75; }
    else if (b.type === 'reserve') e.capacite += 30;
    else if (b.type === 'cercle') e.moral += (cercles++ ? 1 : 3) + niveau(b);
    else if (b.type === 'pont') e.moral += 1;
    else if (b.type === 'sanctuaire') e.moral += SANCTUAIRE.moral;
    else if (b.type === 'arbre') e.moral += ARBRE.moral;
    else if (b.type === 'geant') e.moral += GEANT.moral;
    if (g && parts) g *= parts.get(hameauDe(monde, t, b.c, lieu)) ?? 1; // ce qui se perd en chemin
    if (g > 0.05) { e.apport += g; e.gains.push({ c: b.c, n: g, a: 'village' }); }
  }
  const pots = equipe(t, 'pots');
  e.gate *= 1 - (GAIN_POTS + (sait(t, 'four') ? INV.pots : 0)) * pots;
  e.capacite += Math.round(0.6 * t.population * pots);
  e.moral += Math.round(3 * equipe(t, 'etoffes'));
  e.moral += coeurDuVillage(v);
  const loin = effetsCite(t);
  if (loin) { e.apport += loin.apport; e.gate *= loin.gate; e.moral += loin.moral; }
  e.gate = Math.max(0.25, e.gate);
  return e;
}
const COUPE = 0.08;    // part de la forêt qu'une bande abat autour d'elle en une saison
const REPOUSSE = 0.04;
function abattre(monde, c) {
  for (const x of autour(monde, c, 2)) if (BOIS[monde.biome[x]]) monde.coupe[x] = Math.min(0.85, monde.coupe[x] + COUPE * (1 - monde.coupe[x]));
}
/** Une hutte abîmée (l'eau, le feu, la cendre) ne loge personne tant qu'on ne l'a pas réparée. */
export const logement = (t) => LOGEMENT_CAMP + PLACES_HUTTE * t.village.batiments.filter((b) => b.type === 'hutte' && sert(b)).length
  + PLACES_GRANDE * t.village.batiments.filter((b) => b.type === 'hutte' && niveau(b) && b.abime == null).length
  + t.village.batiments.reduce((n, b) => n + (b.type === 'hutte' ? (b.abime == null ? placesEtage(b) : 0) : b.type === 'hameau' && fini(b) ? HAMEAU.places : 0), 0);

// ── Naviguer ────────────────────────────────────────────────────────────────
/** Cases d'eau atteignables par un bateau en une saison : { cout: Map(case → km), prec }. `peine` : pour marcher, l'effort par case (0 : infranchissable). */
export function portee(monde, c0, limite = NAVIGATION, peine = (x) => peineBateau(monde, x)) {
  const { N } = monde;
  const cout = new Map([[c0, 0]]);
  const prec = new Map();
  const peines = new Map(); // l'effort d'une case ne change pas pendant la recherche
  let front = [c0];
  // Pas de 1 km (1,4 en diagonale) : on relâche par vagues jusqu'à la limite.
  while (front.length) {
    const suite = new Set();
    for (const c of front) {
      const d = cout.get(c);
      const x0 = c % N;
      const y0 = (c / N) | 0;
      for (let y = Math.max(0, y0 - 1); y <= Math.min(N - 1, y0 + 1); y++) {
        for (let x = Math.max(0, x0 - 1); x <= Math.min(N - 1, x0 + 1); x++) {
          const v = y * N + x;
          if (v === c) continue;
          let p = peines.get(v);
          if (p === undefined) peines.set(v, p = peine(v));
          if (!p) continue;
          const n = d + (x !== x0 && y !== y0 ? 1.414 : 1) * p;
          if (n > limite || n >= (cout.get(v) ?? Infinity) - 1e-6) continue;
          cout.set(v, n);
          prec.set(v, c);
          suite.add(v);
        }
      }
    }
    front = [...suite];
  }
  return { cout, prec };
}
export function route(p, c) {
  const r = [];
  for (let x = c; x !== undefined; x = p.prec.get(x)) r.push(x);
  return r.reverse();
}

export const MARCHE = 24;             // km par saison, à pied et en terrain facile
/** L'effort d'un éclaireur : il contourne la mer et les lacs, passe les rivières à la nage, peine dans les pentes et les marais. */
function peineAPied(monde, c) {
  if (monde.ocean[c] || monde.lacId[c] >= 0) return 0;
  const voie = voieSur(monde, c);
  if (voie) return voie === 2 ? 0.5 : 0.8;
  if (monde.riviere[c] && !monde.survie.gues.has(c)) {
    const e = etatEau(monde, c, monde.survie.tour % 4);
    if (e !== EAU.SEC) return e === EAU.GELEE ? 1.5 : e === EAU.BASSE ? 1.8 : 3;
  }
  const b = monde.biome[c];
  return 1 + Math.min(2, monde.pente[c] * 4) + (b === BIOME.JUNGLE || b === BIOME.MARAIS ? 0.4 : b === BIOME.GLACIER ? 1 : 0);
}
/** Ce que cette unité peut parcourir en une saison (les nuits d'hiver raccourcissent la marche). */
export const allonge = (monde, t, b) => (debout(t, 'cairn') ? CAIRN : 0) + (b.type === 'bateau' ? navigation(t) + (niveau(b) > 1 ? 15 : 0) + (sait(t, 'voile') ? INV.voile : 0) : monde.survie.tour % 4 === 3 && !monde.region?.tropical ? 14 : MARCHE);
export const porteeUnite = (monde, t, b, limite = allonge(monde, t, b)) => (b.type === 'bateau' ? portee(monde, b.c, limite) : portee(monde, b.c, limite, (x) => peineAPied(monde, x)));
/** Un éclaireur ne s'arrête pas au milieu d'une rivière. */
export const peutSArreter = (monde, b, c) => b.type === 'bateau' || !eau(monde, c);

/** Le danger d'une marche, de 0 à 0,3 : loin du camp, l'hiver, les rivières à la nage et les pentes. Livré à lui-même, l'éclaireur ose davantage. */
export function risqueMarche(monde, t, chemin, libre = false) {
  if (!avecEngagement(monde) || !(chemin?.length > 1)) return 0;
  const camp = caseCamp(monde, t);
  let nage = 0;
  let pente = 0;
  for (const c of chemin) {
    if (monde.riviere[c] && !monde.survie.gues.has(c) && [EAU.HAUTE, EAU.CRUE].includes(etatEau(monde, c, monde.survie.tour % 4))) nage += 1;
    else if (monde.pente[c] > 0.3) pente += 1;
  }
  const r = Math.max(0, distance(monde, camp, chemin.at(-1)) - 25) * 0.0015 + (monde.survie.tour % 4 === 3 && !monde.region?.tropical ? 0.06 : 0)
    + Math.min(0.04, nage * 0.01) + Math.min(0.04, pente * 0.004);
  const k = Math.min(0.3, r * (libre ? 1.5 : 1));
  return k < 0.01 ? 0 : k;
}
/** Un éclaireur blessé se repose toute la saison. */
export const seRepose = (monde, b) => b.blesse != null && b.blesse >= monde.survie.tour;
/** L'éclaireur peut-il être de retour au camp cette saison ? */
export function peutRentrer(monde, t, b) {
  if (!avecEngagement(monde) || b?.type !== 'eclaireur' || b.parti === monde.survie.tour || seRepose(monde, b)) return false;
  const camp = caseCamp(monde, t);
  if (distance(monde, b.c, camp) <= 3) return true;
  for (const c of porteeUnite(monde, t, b).cout.keys()) if (distance(monde, c, camp) <= 3) return true;
  return false;
}

// ── Explorer librement ──────────────────────────────────────────────────────
/** Ce qu'il reste d'inconnu autour d'une case (une case sur quatre, pour aller vite). */
function inconnuAutour(m, t, c, r) {
  let n = 0;
  const x0 = c % m.N;
  const y0 = (c / m.N) | 0;
  for (let dy = -r; dy <= r; dy += 2) {
    for (let dx = -r; dx <= r; dx += 2) {
      const x = x0 + dx;
      const y = y0 + dy;
      if (dx * dx + dy * dy <= r * r && x >= 0 && y >= 0 && x < m.N && y < m.N && !t.connu[y * m.N + x]) n++;
    }
  }
  return n;
}
/** Où un bateau ou un éclaireur laissé libre irait cette saison : une trouvaille, puis le plus d'inconnu possible. -1 : il a tout vu. */
export function capLibre(monde, t, i) {
  const v = t.village;
  const b = v.batiments[i];
  if (!b || !estUnite(b) || !fini(b) || seRepose(monde, b) || personneABord(t, b)) return -1;
  const autres = v.batiments.filter((x) => x !== b && estUnite(x));
  const libres = autres.filter((x) => x.libre);
  const prise = (c) => !peutSArreter(monde, b, c) || v.batiments.some((x) => x !== b && x.c === c);
  const km = allonge(monde, t, b);
  for (const limite of [km, km * 3]) {
    const p = porteeUnite(monde, t, b, limite);
    let mieux = -1;
    let sMax = 0;
    for (const [c, d] of p.cout) {
      if (c === b.c || prise(c)) continue;
      let s = v.trouvailles.some((q) => distance(monde, q.c, c) <= 2.5) && d <= km ? 25 : 0;
      const n = inconnuAutour(monde, t, c, 7);
      if (n >= 5 && !libres.some((x) => distance(monde, x.c, c) < 12)) s += n;
      s -= s ? d * 0.1 : 0;
      if (s > sMax) { sMax = s; mieux = c; }
    }
    if (mieux < 0) continue;
    // Plus loin qu'une saison de route : il s'en approche.
    const etapes = route(p, mieux).filter((c) => p.cout.get(c) <= km && c !== b.c && !prise(c));
    if (etapes.length) return etapes.at(-1);
  }
  return -1;
}

// ── Objectifs ───────────────────────────────────────────────────────────────
export function objectifs(t) {
  const v = t.village;
  const n = (type) => compte(v, type);
  const but = (texte, x, sur, id = null) => ({ texte, v: Math.min(Math.floor(x), sur), sur, fait: x >= sur, id }); // `id` : ce qu'il faut faire, pour la fiche du chemin
  if (v.age === 0) return [but('Mettre un bateau à l’eau', n('bateau'), 1, 'bateau'), but('Bâtir des huttes', n('hutte'), 3, 'hutte'), but('Naviguer (km)', v.milles, 25, 'naviguer'), but('Être nombreux', t.population, 32, 'gens')];
  if (v.age === 1) return [but('Cultiver ou élever', n('champ') + n('enclos'), 3, 'champ'), but('Avoir une flotte', n('bateau'), 3, 'bateau'), but('Dresser un cercle de pierres', n('cercle'), 1, 'cercle'), but('Être nombreux', t.population, 45, 'gens')];
  if (v.age === 2) return [but('Bâtir un grenier', n('grenier'), 1, 'grenier'), but('Construire des pontons', n('ponton'), 2, 'ponton'), but('Naviguer (km)', v.milles, 150, 'naviguer'), but('Être nombreux', t.population, 62, 'gens'),
    ...(v.exigeMetier ? [but('Fabriquer des objets', v.fabriques ?? 0, 20, 'objets')] : []), ...(v.exigeQuartier ? [but('Former un quartier', v.quartiers.length, 1, 'quartier')] : [])];
  if (v.age === 4) return objectifsVille(t, but);
  if (v.age === 5) return objectifsCite(t, but);
  return [but('Jeter un pont', n('pont'), 1, 'pont'), but('Être nombreux', t.population, 80, 'gens'), but('Achever la Grande Maison', n('maison'), 1, 'maison')];
}

// ── Actions : vérifiées, appliquées, annulables pendant la saison ───────────
/** Paie `prix` et ouvre le chantier. */
export function ouvrirBatiment(monde, t, type, c, prix, s = 0) {
  const v = t.village;
  v.bois -= prix.bois;
  v.pierre -= prix.pierre;
  if (prix.vivres) t.vivres -= prix.vivres;
  const cours = type === 'canal' ? { cours: coursCanal(monde, t, c) } : type === 'rempart' ? { centre: caseCamp(monde, t) } : {};
  v.batiments.push({ type, c, ...(s ? { s } : {}), reste: BATIMENTS[type].duree ?? 1, tour: monde.survie.tour, ...cours, ...(METIERS[type] && avecMetiers(monde) ? { actif: !raisonArtisans(monde, t) } : {}) });
  return v.batiments.at(-1);
}
// Un geste défait rend les vivres au grain près : reprendre puis rendre 7 ne redonne pas toujours, à la dernière décimale, le nombre d'avant.
const VIVRES = new WeakMap(); // geste → [[tribu, vivres avant, vivres après]]
export function appliquerAction(monde, t, a) {
  const avant = monde.tribus.map((x) => x.vivres);
  if (!faireAction(monde, t, a)) return false;
  VIVRES.set(a, monde.tribus.flatMap((x, i) => (x.vivres === avant[i] ? [] : [[x, avant[i], x.vivres]])));
  return true;
}
function faireAction(monde, t, a) {
  const v = t.village;
  if (a.k === 'b') {
    if (raisonBatir(monde, t, a.type, a.c, undefined, a.s)) return false;
    ouvrirBatiment(monde, t, a.type, a.c, coutBatiment(monde, a.type), a.s);
    return true;
  }
  if (a.k === 'm') {
    const b = v.batiments[a.i];
    if (!b || !estUnite(b) || !fini(b) || b.parti === monde.survie.tour || a.c === b.c || seRepose(monde, b) || personneABord(t, b) || !peutSArreter(monde, b, a.c)) return false;
    if (v.batiments.some((x) => x !== b && x.c === a.c)) return false;
    const p = porteeUnite(monde, t, b);
    if (!p.cout.has(a.c)) return false;
    b.avant = b.c;
    b.route = route(p, a.c);
    b.km = p.cout.get(a.c);
    b.c = a.c;
    b.parti = monde.survie.tour;
    return true;
  }
  if (a.k === 'e') {
    const o = monde.tribus[a.o];
    if (raisonEchange(monde, t, o, a.n)) return false;
    const e = offreEchange(monde, t, o, a.n);
    const moyen = moyenEchange(monde, t, o);
    mouvoir(t, e.donne, -1); mouvoir(o, e.donne, 1);
    mouvoir(o, e.recoit, -1); mouvoir(t, e.recoit, 1);
    (v.echanges ??= []).push({ tour: monde.survie.tour, o: a.o, n: a.n, ...e, ...(avecRoutes(monde) ? { moyen } : {}) });
    return true;
  }
  if (a.k === 'a') {
    const b = v.batiments[a.i];
    if (raisonAgrandir(monde, t, b)) return false;
    const A = travaux(monde, b);
    v.bois -= A.bois;
    v.pierre -= A.pierre;
    for (const x of SORTES) if (A[x]) v.biens[x] -= A[x];
    b.niveau = niveau(b) + 1;
    b.agrandi = monde.survie.tour;
    return true;
  }
  if (a.k === 'f') {
    if (raisonFete(monde, t)) return false;
    const prix = coutFete(t);
    v.bois -= prix.bois;
    t.vivres -= prix.vivres;
    v.fete = { tour: monde.survie.tour, prix, avant: v.fete ?? null };
    return true;
  }
  if (a.k === 'l') {
    const b = v.batiments[a.i];
    if (!b || !estUnite(b) || !fini(b) || Boolean(b.libre) === Boolean(a.v)) return false;
    b.libre = Boolean(a.v);
    return true;
  }
  if (a.k === 't') {
    const b = v.batiments[a.i];
    if (b && PLACES[b.type] && !METIERS[b.type]) { // champ, enclos, bateau, scierie : à partir du village
      if (!estLibre(t) || !emploie(t, b) || estFerme(b) !== Boolean(a.v)) return false;
      if (a.v) delete b.ferme; else b.ferme = true;
      return true;
    }
    if (!b || !METIERS[b.type] || !avecMetiers(monde) || !fini(b) || Boolean(b.actif) === Boolean(a.v) || (a.v && raisonArtisans(monde, t))) return false;
    b.actif = Boolean(a.v);
    return true;
  }
  if (a.k === 'g') {
    const x = SORTES[a.g];
    if (!x || !avecMetiers(monde) || Boolean(v.garde?.[x]) === Boolean(a.v)) return false;
    (v.garde ??= {})[x] = Boolean(a.v);
    return true;
  }
  if (a.k === 'p') {
    const r = traceRoute(monde, t, a.c);
    if (raisonRoute(monde, t, r)) return false;
    v.pierre -= r.prix;
    poserRoute(monde, r.aretes);
    (v.paves ??= []).push({ tour: monde.survie.tour, c: a.c, aretes: r.aretes, prix: r.prix });
    v.paves.at(-1).km = r.km;
    return true;
  }
  if (a.k === 'h') {
    const b = v.batiments[a.i];
    if (!peutRentrer(monde, t, b)) return false;
    // Sa place dans la liste reste prise : les numéros des autres ne changent pas.
    b.rentre = { c: b.c, tour: monde.survie.tour };
    b.type = 'parti';
    b.c = -1;
    return true;
  }
  if (a.k === 'd') {
    const b = v.batiments[a.i];
    if (raisonReparer(monde, t, b)) return false;
    const prix = coutReparer(monde, b);
    v.bois -= prix.bois;
    v.pierre -= prix.pierre;
    b.repare = { tour: monde.survie.tour, abime: b.abime, reprend: b.reprend, actif: b.actif };
    delete b.abime;
    // Ses artisans s'y remettent, s'il reste des bras.
    if (b.reprend) { b.actif = !raisonArtisans(monde, t); delete b.reprend; }
    return true;
  }
  if ('csqxw'.includes(a.k)) return appliquerConflit(monde, t, a);
  if ('vyz'.includes(a.k)) return appliquerDiplomatie(monde, t, a);
  if (a.k === 'u') return appliquerVille(monde, t, a);
  if ('nioj'.includes(a.k)) return appliquerCite(monde, t, a);
  if (a.k === 'k') return appliquerChantier(monde, t, a);
  if (DE_GUERRE.includes(a.k)) return appliquerCorps(monde, t, a);
  if (a.k === 'ta') return appliquerTactique(monde, t, a);
  if (a.k === 'bu') return appliquerBut(monde, t, a);
  if (a.k === 'un' || a.k === 'so') return appliquerUnion(monde, t, a);
  if (a.k === 'rp') return appliquerRepaire(monde, t, a);
  if (DES_INVENTIONS.includes(a.k)) return appliquerInvention(monde, t, a);
  if (a.k === 'pr') {
    if (!estLibre(t) || !PRIORITES[a.v] || (v.priorite ?? 0) === a.v) return false;
    a.avant = v.priorite;
    v.priorite = a.v;
    return true;
  }
  if (a.k === 'r') {
    const o = monde.tribus[a.o];
    if (raisonGeste(monde, t, o, a.n)) return false;
    t.vivres -= GESTES[a.n].vivres ?? 0;
    (v.gestes ??= []).push({ tour: monde.survie.tour, o: a.o, n: a.n });
    return true;
  }
  return false;
}
/** Défait la dernière chose faite cette saison (chantier ouvert, bateau ou éclaireur envoyé). */
export function annulerAction(monde, t, a) {
  const exacts = (VIVRES.get(a) ?? []).filter(([x, , apres]) => x.vivres === apres);
  defaireAction(monde, t, a);
  for (const [x, avant] of exacts) if (Math.abs(x.vivres - avant) < 1e-6) x.vivres = avant; // sinon, le geste ne s'est pas défait
}
function defaireAction(monde, t, a) {
  const v = t.village;
  if (a.k === 'b') {
    const i = v.batiments.findLastIndex((b) => b.type === a.type && b.c === a.c && b.tour === monde.survie.tour);
    if (i < 0) return;
    v.batiments.splice(i, 1);
    const prix = coutBatiment(monde, a.type);
    v.bois += prix.bois;
    v.pierre += prix.pierre;
    if (prix.vivres) t.vivres += prix.vivres;
  } else if (a.k === 'e') {
    const i = (v.echanges ?? []).findLastIndex((e) => e.o === a.o && e.tour === monde.survie.tour);
    if (i < 0) return;
    const [e] = v.echanges.splice(i, 1);
    const o = monde.tribus[a.o];
    mouvoir(t, e.recoit, -1); mouvoir(o, e.recoit, 1);
    mouvoir(o, e.donne, -1); mouvoir(t, e.donne, 1);
  } else if (a.k === 'a') {
    const b = v.batiments[a.i];
    if (!b || b.agrandi !== monde.survie.tour) return;
    b.niveau -= 1;
    delete b.agrandi;
    const A = travaux(monde, b);
    v.bois += A.bois;
    v.pierre += A.pierre;
    for (const x of SORTES) if (A[x]) v.biens[x] += A[x];
  } else if (a.k === 'f') {
    if (v.fete?.tour !== monde.survie.tour) return;
    v.bois += v.fete.prix.bois;
    t.vivres += v.fete.prix.vivres;
    v.fete = v.fete.avant;
  } else if (a.k === 'l') {
    if (v.batiments[a.i]) v.batiments[a.i].libre = !a.v;
  } else if (a.k === 't') {
    const b = v.batiments[a.i];
    if (b && PLACES[b.type] && !METIERS[b.type]) { if (a.v) b.ferme = true; else delete b.ferme; } else if (b) b.actif = !a.v;
  } else if (a.k === 'g') {
    v.garde[SORTES[a.g]] = !a.v;
  } else if (a.k === 'p') {
    const i = (v.paves ?? []).findLastIndex((r) => r.c === a.c && r.tour === monde.survie.tour);
    if (i < 0) return;
    const [r] = v.paves.splice(i, 1);
    v.pierre += r.prix;
    oterRoute(monde, r.aretes);
  } else if (a.k === 'h') {
    const b = v.batiments[a.i];
    if (b?.rentre?.tour !== monde.survie.tour) return;
    b.type = 'eclaireur';
    b.c = b.rentre.c;
    delete b.rentre;
  } else if (a.k === 'd') {
    const b = v.batiments[a.i];
    if (b?.repare?.tour !== monde.survie.tour) return;
    const r = b.repare;
    b.abime = r.abime;
    if (r.reprend) { b.reprend = true; b.actif = r.actif; }
    delete b.repare;
    const prix = coutReparer(monde, b);
    v.bois += prix.bois;
    v.pierre += prix.pierre;
  } else if ('csqxw'.includes(a.k)) {
    annulerConflit(monde, t, a);
  } else if ('vyz'.includes(a.k)) {
    annulerDiplomatie(monde, t, a);
  } else if (a.k === 'pr') {
    if (a.avant === undefined) delete v.priorite; else v.priorite = a.avant;
  } else if (a.k === 'ta') {
    annulerTactique(t, a);
  } else if (a.k === 'bu') {
    annulerBut(monde, t);
  } else if (a.k === 'rp') {
    annulerRepaire(monde, t);
  } else if (DES_INVENTIONS.includes(a.k)) {
    annulerInvention(monde, t, a);
  } else if (a.k === 'un' || a.k === 'so') {
    annulerUnion(monde, t, a);
  } else if (DE_GUERRE.includes(a.k)) {
    annulerCorps(monde, t, a);
  } else if (a.k === 'k') {
    annulerChantier(monde, t, a);
  } else if ('nioj'.includes(a.k)) {
    annulerCite(monde, t, a);
  } else if (a.k === 'u') {
    annulerVille(monde, t, a);
  } else if (a.k === 'r') {
    const i = (v.gestes ?? []).findLastIndex((g) => g.o === a.o && g.tour === monde.survie.tour);
    if (i < 0) return;
    v.gestes.splice(i, 1);
    t.vivres += GESTES[a.n].vivres ?? 0;
  } else if (a.k === 'm') {
    const b = v.batiments[a.i];
    if (!b || b.parti !== monde.survie.tour) return;
    b.c = b.avant;
    delete b.parti;
    delete b.route;
  }
}
const CODE = {
  b: (a) => [0, TYPES.indexOf(a.type), a.c, ...(a.s ? [a.s] : [])],
  m: (a) => [1, a.i, a.c],
  e: (a) => [2, a.o, a.n],
  a: (a) => [3, a.i],
  f: () => [4],
  l: (a) => [5, a.i, a.v ? 1 : 0],
  r: (a) => [6, a.o, a.n],
  h: (a) => [7, a.i],
  t: (a) => [8, a.i, a.v ? 1 : 0],
  g: (a) => [9, a.g, a.v ? 1 : 0],
  p: (a) => [10, a.c],
  c: (a) => [11, a.o, a.v ? 1 : 0],
  d: (a) => [12, a.i],
  s: (a) => [13, a.o],
  q: (a) => [14, a.o],
  x: (a) => [15, a.o, a.n],
  w: (a) => [16, a.o, a.v ? 1 : 0],
  v: (a) => [17, a.o, a.n],
  y: (a) => [18, a.a, a.b],
  z: () => [19],
  u: (a) => [20, a.i],
  n: (a) => [21, ...a.s],
  i: (a) => [22, a.l],
  o: (a) => [23, a.l],
  j: (a) => [24, a.l],
  k: (a) => (a.type ? [25, TYPES.indexOf(a.type), a.c, ...(a.s ? [a.s] : [])] : [26, a.i, a.v]),
  // Il n'y a plus de lettre libre : deux lettres à partir d'ici.
  fo: (a) => [27, a.q, a.n],
  ex: (a) => [28, a.q],
  ar: (a) => [29, a.q],
  ab: () => [30],
  bu: (a) => [31, a.n],
  pr: (a) => [32, a.v],
  un: (a) => [33, a.o],
  so: (a) => [34, a.o, a.v],
  iv: (a) => [35, a.v],
  ap: (a) => [36, a.o, a.v],
  en: (a) => [37, a.o, a.v],
  rp: (a) => (a.v === 1 ? [38, 1, a.n] : [38, a.v]),
  ta: (a) => [39, a.v],
};
const DES_INVENTIONS = ['iv', 'ap', 'en'];
const DE_GUERRE = ['fo', 'ex', 'ar', 'ab'];
const coin = (s) => (s > 0 && s < 4 ? { s: s | 0 } : {});
const DECODE = [([, i, c, s]) => ({ k: 'b', type: TYPES[i], c, ...coin(s) }), ([, i, c]) => ({ k: 'm', i, c }), ([, o, n]) => ({ k: 'e', o, n }), ([, i]) => ({ k: 'a', i }), () => ({ k: 'f' }),
  ([, i, v]) => ({ k: 'l', i, v }), ([, o, n]) => ({ k: 'r', o, n }), ([, i]) => ({ k: 'h', i }), ([, i, v]) => ({ k: 't', i, v }), ([, g, v]) => ({ k: 'g', g, v }), ([, c]) => ({ k: 'p', c }),
  ([, o, v]) => ({ k: 'c', o, v }), ([, i]) => ({ k: 'd', i }), ([, o]) => ({ k: 's', o }), ([, o]) => ({ k: 'q', o }), ([, o, n]) => ({ k: 'x', o, n }), ([, o, v]) => ({ k: 'w', o, v }),
  ([, o, n]) => ({ k: 'v', o, n }), ([, a, b]) => ({ k: 'y', a, b }), () => ({ k: 'z' }), ([, i]) => ({ k: 'u', i }),
  ([, ...s]) => ({ k: 'n', s }), ([, l]) => ({ k: 'i', l }), ([, l]) => ({ k: 'o', l }), ([, l]) => ({ k: 'j', l }),
  ([, i, c, s]) => ({ k: 'k', type: TYPES[i], c, ...coin(s) }), ([, i, v]) => ({ k: 'k', i, v }),
  ([, q, n]) => ({ k: 'fo', q, n }), ([, q]) => ({ k: 'ex', q }), ([, q]) => ({ k: 'ar', q }), () => ({ k: 'ab' }), ([, n]) => ({ k: 'bu', n }), ([, x]) => ({ k: 'pr', v: x }), ([, o]) => ({ k: 'un', o }), ([, o, v]) => ({ k: 'so', o, v }),
  ([, x]) => ({ k: 'iv', v: x }), ([, o, v]) => ({ k: 'ap', o, v }), ([, o, v]) => ({ k: 'en', o, v }), ([, x, n]) => (x === 1 ? { k: 'rp', v: 1, n } : { k: 'rp', v: x }), ([, x]) => ({ k: 'ta', v: x })];
export const coderActions = (l) => l.map((a) => CODE[a.k](a));
export const decoderActions = (l) => (Array.isArray(l) ? l.filter((x) => DECODE[x?.[0]]).map((x) => DECODE[x[0]](x)) : []);

// ── Les routes ──────────────────────────────────────────────────────────────
export const AGE_ROUTE = 1;
/** Tous les tracés possibles depuis le camp : à garder tant que rien ne change (la recherche est longue). */
export function tracesRoutes(monde, t) {
  const pris = new Set();
  for (const o of monde.tribus) if (!o.disparue) for (const b of o.village?.batiments ?? []) if (b.type !== 'eclaireur' && b.type !== 'parti' && b.type !== 'pont') pris.add(b.c);
  return traces(monde, t.connu, caseCamp(monde, t), (c) => pris.has(c));
}
export const traceRoute = (monde, t, c, p = null) => (avecRoutes(monde) && c >= 0 && c < monde.N * monde.N ? tracer(monde, p ?? tracesRoutes(monde, t), c) : null);
/** Pourquoi on ne peut pas paver ce tracé, ou null. Sans tracé : aucun passage à pied sec. */
export function raisonRoute(monde, t, r = undefined) {
  if (!avecRoutes(monde)) return 'On ne sait pas encore tracer de route.';
  if (t.village.age < AGE_ROUTE) return `Il faut d’abord devenir ${unAge(AGE_ROUTE)}.`;
  if (r === undefined) return t.village.pierre < 1 ? 'Il faut de la pierre.' : null;
  if (!r) return 'Pas de passage à pied sec jusque-là : il faudrait un gué ou un pont.';
  if (!r.aretes.length) return 'La route y va déjà.';
  return ceQuiManque(t.village, { bois: 0, pierre: r.prix });
}
/** Les passages de la saison : bandes, bâtiments et porteurs creusent des sentiers. */
function userSentiers(monde, t, bandes) {
  const v = t.village;
  const c0 = caseCamp(monde, t);
  const buts = [];
  for (const b of bandes) if (b.c >= 0 && distance(monde, b.c, c0) >= 1.5) buts.push([b.c, 0.35]);
  for (const b of v.batiments) if (!BATIMENTS[b.type]?.eau && !estUnite(b) && b.type !== 'parti' && fini(b) && enService(monde, t, b) && distance(monde, b.c, c0) >= 1.5) buts.push([b.c, 0.12]);
  user(monde, c0, buts);
  const porteurs = (v.echanges ?? []).filter((e) => e.tour === monde.survie.tour - 1 && e.moyen !== 'bateau').map((e) => [caseCamp(monde, monde.tribus[e.o]), 1.2]);
  user(monde, c0, porteurs, 90);
}

// ── Le renom, la fête et les agrandissements ────────────────────────────────
/** Pourquoi on ne peut pas agrandir ce bâtiment, ou null. Un seul agrandissement par bâtiment et par saison. */
export function raisonAgrandir(monde, t, b) {
  const A = travaux(monde, b);
  if (!A || !avecAccueil(monde)) return 'On ne sait pas l’agrandir.';
  if (!fini(b)) return 'Il faut d’abord l’achever.';
  if (b.abime != null) return 'Il faut d’abord le réparer.';
  if (niveau(b) >= (A.max ?? 1)) return 'Il est déjà aussi grand que possible.';
  if (A.age > t.village.age) return `Il faut d’abord devenir ${unAge(A.age)}.`;
  if (b.agrandi === monde.survie.tour) return 'Les travaux de la saison sont faits.';
  if (A.cites && raisonPort(monde, t, b)) return raisonPort(monde, t, b);
  return ceQuiManque(t.village, A);
}
/** Réparer coûte un tiers du bâtiment, et il sert de nouveau dès la saison. */
export function coutReparer(monde, b) {
  const prix = coutBatiment(monde, b.type);
  return { bois: Math.ceil(prix.bois / 3), pierre: Math.ceil(prix.pierre / 3) };
}
export function raisonReparer(monde, t, b) {
  if (!b || b.abime == null) return 'Il n’y a rien à réparer.';
  return ceQuiManque(t.village, coutReparer(monde, b));
}
const PAUSE_FETE = 4; // saisons entre deux grandes fêtes
export const coutFete = (t) => ({ bois: 8 + 4 * t.village.age, vivres: Math.ceil(t.population * 0.4) });
export function raisonFete(monde, t) {
  const v = t.village;
  if (!avecAccueil(monde)) return 'On ne sait pas encore recevoir.';
  if (v.fete?.tour === monde.survie.tour) return 'La fête est prête.';
  if (v.fete && monde.survie.tour - v.fete.tour < PAUSE_FETE) return `Une grande fête par an : encore ${PAUSE_FETE - (monde.survie.tour - v.fete.tour)} saison${PAUSE_FETE - (monde.survie.tour - v.fete.tour) > 1 ? 's' : ''}.`;
  const prix = coutFete(t);
  if (v.bois < prix.bois) return `Il manque ${prix.bois - v.bois} de bois.`;
  if (t.vivres < prix.vivres) return `Il manque ${Math.ceil(prix.vivres - t.vivres)} de vivres.`;
  return null;
}
/** Une petite tribu avec bien des toits vides : on vient plus volontiers, et à plusieurs familles. */
export const toitsVides = (t) => Boolean(t.village?.metiers) && t.population < 40 && logement(t) - t.population >= 10;
/** Le renom qu'il faut pour qu'une famille de plus vienne vivre ici. */
export const seuilRenom = (t) => Math.round((toitsVides(t) ? 8 : 10 + 2 * Math.min(5, t.village.familles ?? 0)) * (denree(t, 'teintures') ? TEINTURES : 1));
const FAMILLE = 4;
export const arrivants = (t) => (toitsVides(t) ? 2 * FAMILLE : FAMILLE);
export const GAINS_RENOM = { fete: 8, trouvaille: 2, lieu: 2, rencontre: 5, echange: 2, present: 3, agrandi: 1, pont: 5, route: 5 };
/** Le renom gagné par les gestes de la saison ; au seuil, une famille s'installe si elle trouve un toit et de quoi manger. */
function faireRenom(monde, t, b, faits, evts) {
  const v = t.village;
  const G = GAINS_RENOM;
  let r = 0;
  for (const [k, n] of Object.entries(faits)) r += (G[k] ?? 0) * n;
  for (const x of v.batiments) if (x.type === 'cercle' && fini(x)) r += 1 + niveau(x);
  if (equipe(t, 'etoffes') >= 1) r += 1; // on nous reconnaît de loin à nos habits
  if (coeurDuVillage(v)) r += coeurDuVillage(v) - 1;
  if (v.batiments.some((x) => x.type === 'sanctuaire' && sert(x))) r += SANCTUAIRE.renom;
  if (debout(t, 'geant')) r += GEANT.renom;
  r += renomCite(t);
  if (b.manque > 0.05) r = Math.min(0, r - 6); // on ne va pas vivre là où l'on a faim
  v.renom = Math.max(0, (v.renom ?? 0) + r);
  v.gainRenom = r;
  if (v.renom < seuilRenom(t)) return;
  const place = logement(t) - t.population;
  const raison = b.manque > 0.05 ? 'nous n’avions pas de quoi la nourrir' : place < 2 ? 'il n’y avait plus de place sous nos toits' : null;
  if (raison) {
    v.renom = seuilRenom(t);
    evts.push({ titre: 'Une famille attend', texte: `Elle voulait vivre ici, mais ${raison}.` });
    return;
  }
  const n = Math.min(arrivants(t), place);
  v.renom -= seuilRenom(t);
  v.familles = (v.familles ?? 0) + 1;
  t.population += n;
  evts.push(n > FAMILLE ? { titre: 'Des familles arrivent', texte: `Nos toits vides les ont attirées : ${n} personnes de plus.` }
    : { titre: 'Une famille arrive', texte: `Notre renom l’a attirée : ${n} personnes de plus.` });
}

// ── Échanger avec les voisines ──────────────────────────────────────────────
/** Ce que l'on peut proposer : on donne ceci, on reçoit cela. Le dernier est un présent, sans retour. */
export const OFFRES = [
  { donne: ['bois', 10], recoit: 'pierre' },
  { donne: ['pierre', 8], recoit: 'bois' },
  { donne: ['vivres', 16], recoit: 'bois' },
  { donne: ['vivres', 16], recoit: 'pierre' },
  { donne: ['bois', 10], recoit: 'vivres' },
  { donne: ['pierre', 8], recoit: 'vivres' },
  { donne: ['vivres', 14], recoit: null },
  // Les objets des ateliers (`bien`), dans les deux sens.
  ...SORTES.flatMap((x) => [
    { bien: x, donne: [x, 5], recoit: 'vivres' }, { bien: x, donne: [x, 5], recoit: 'bois' }, { bien: x, donne: [x, 5], recoit: 'pierre' },
    { bien: x, donne: ['vivres', 14], recoit: x }, { bien: x, donne: ['bois', 9], recoit: x },
    ...SORTES.filter((y) => y !== x).map((y) => ({ bien: x, donne: [x, 5], recoit: y })),
  ]),
];
/** Le rang du présent dans la liste. */
export const PRESENT = 6;
export const VALEUR = { vivres: 1, bois: 1.6, pierre: 2, ...Object.fromEntries(SORTES.map((x) => [x, BIENS[x].valeur])) };
/** Le métier d'une tribu : le premier atelier où elle travaille, ou null. */
export const metierDe = (t) => t.village?.batiments.find((b) => METIERS[b.type] && b.actif && fini(b))?.type ?? null;
/** Ce que vaut un objet pour une voisine : cher si elle en manque, bon marché si elle en fabrique elle-même. */
function envie(o, x) {
  if (!BIENS[x]) return 1;
  if (o.village.batiments.some((b) => METIERS[b.type]?.bien === x && b.actif)) return 0.65;
  return enReserve(o.village, x) < 2 * usureBiens(o) ? 1.35 : 0.9;
}
const PORTEURS = 40;                  // km à pied, sans bateau : on porte moitié moins
export const ACCOSTAGE = 8;           // km : un bateau à cette distance d'un camp y commerce
export const reserves = (t, x) => (x === 'vivres' ? t.vivres : BIENS[x] ? enReserve(t.village, x) : t.village[x]);
export function mouvoir(t, lot, signe) {
  for (const [x, n] of Object.entries(lot)) if (x === 'vivres') t.vivres = Math.max(0, t.vivres + signe * n); else if (BIENS[x]) (t.village.biens ??= {})[x] = enReserve(t.village, x) + signe * n; else t.village[x] += signe * n;
}
const accoste = (monde, t, o) => t.village.batiments.some((b) => b.type === 'bateau' && fini(b) && distance(monde, b.c, caseCamp(monde, o)) <= ACCOSTAGE);
/** Une route va-t-elle d'un camp à l'autre ? */
export const parRoute = (monde, t, o) => lien(monde, caseCamp(monde, t), caseCamp(monde, o)) === 2;
/** Comment l'on rejoint une voisine : 'bateau' (le nôtre ou le leur est à quai), 'route', 'porteurs', ou null si elle est trop loin. */
export function moyenEchange(monde, t, o) {
  if (accoste(monde, t, o) || accoste(monde, o, t)) return 'bateau';
  if (parRoute(monde, t, o) || allies(t, o)) return 'route'; // une alliée ouvre ses chemins
  return distance(monde, caseCamp(monde, t), caseCamp(monde, o)) <= PORTEURS + (sait(t, 'roue') ? INV.roueKm : 0) ? 'porteurs' : null;
}
export function offreEchange(monde, t, o, n) {
  const f = OFFRES[n];
  const moitie = (moyenEchange(monde, t, o) ?? 'porteurs') === 'porteurs' ? 0.5 : 1;
  const q = Math.round(f.donne[1] * moitie);
  const donne = { [f.donne[0]]: q };
  if (!f.recoit) return { donne, recoit: {} };
  // Plus on se fait confiance, meilleur est l'échange ; ce dont ils manquent, ils le cèdent plus cher.
  const amitie = 0.9 + borne(o.relations[t.id] ?? 0, -40, 80) / 250;
  const marche = (t.village.batiments.some((b) => b.type === 'marche' && sert(b)) ? 1.25 : 1) * (denree(t, 'nacre') ? NACRE : 1) * (sait(t, 'ecriture') ? INV.ecriture : 1);
  const rare = BIENS[f.recoit] ? 1 : reserves(o, f.recoit) < (f.recoit === 'vivres' ? o.population : 25) ? 0.75 : 1;
  return { donne, recoit: { [f.recoit]: Math.max(1, Math.round((q * VALEUR[f.donne[0]] * amitie * marche * rare * envie(o, f.donne[0])) / VALEUR[f.recoit])) } };
}
const NOMS_LOTS = { bois: 'de bois', pierre: 'de pierre', vivres: 'de vivres' };
const direBien = (x, n) => (BIENS[x] ? `${BIENS[x].un}${n > 1 ? 's' : ''}` : NOMS_LOTS[x]);
export const direLot = (lot) => Object.entries(lot).map(([x, n]) => `${n} ${direBien(x, n)}`).join(' et ');
/** Pourquoi l'échange est impossible, ou null. Sans `n`, on regarde seulement si l'on peut commercer avec eux. */
export function raisonEchange(monde, t, o, n = null) {
  if (!avecVoisins(monde) || !o || o === t || o.disparue) return 'Personne avec qui échanger.';
  if (t.contacts?.[o.id]?.rencontree == null) return 'On ne les a jamais rencontrés : approche un bateau ou un éclaireur de leur camp.';
  if (!o.village) return 'Ils sont encore nomades et n’ont rien à échanger.';
  // Un présent s'offre toujours à des gens en colère, même de loin s'ils sont en route vers nous.
  const paix = avecConflits(monde) && n === PRESENT;
  if ((o.relations[t.id] ?? 0) <= -40 && !paix) return 'Ils se méfient trop de nous.';
  const loin = paix && (menacesSur(monde, t).some((m) => m.de === o) || (avecBrigands(monde) && (o.relations[t.id] ?? 0) < 0 && distance(monde, caseCamp(monde, t), caseCamp(monde, o)) <= PORTEE_RAID));
  if (!moyenEchange(monde, t, o) && !loin) return `Trop loin à pied : amène un bateau à moins de ${ACCOSTAGE} km de leur camp.`;
  const k = monde.tribus.indexOf(o);
  if (t.village.echanges?.some((e) => e.o === k && e.tour === monde.survie.tour)) return 'Déjà fait avec eux cette saison.';
  if (n == null) return null;
  if (!OFFRES[n] || (OFFRES[n].bien && !avecMetiers(monde))) return 'On ne propose pas cela.';
  const e = offreEchange(monde, t, o, n);
  for (const [x, q] of Object.entries(e.donne)) if (reserves(t, x) < q) { const k = Math.ceil(q - reserves(t, x)); return `Il nous manque ${k} ${direBien(x, k)}.`; }
  for (const [x, q] of Object.entries(e.recoit)) if (reserves(o, x) < q * (x === 'vivres' ? 2 : 1) + (BIENS[x] ? usureBiens(o) : 0)) return 'Ils n’en ont pas assez.';
  return null;
}

// ── Se croiser en chemin ────────────────────────────────────────────────────
/** Ce que l'on peut faire quand on croise l'éclaireur d'une autre tribu. */
export const GESTES = [
  { nom: 'Partager nos cartes', effet: 'Chacun apprend le pays de l’autre… et où sont ses trouvailles', eux: 5, nous: 5 },
  { nom: 'Partager un repas', effet: 'Ils s’en souviendront, et le renom monte', vivres: 8, eux: 12, nous: 3 },
  { nom: 'Le renvoyer chez lui', effet: 'Deux ans sans toucher à nos trouvailles, mais ils nous en voudront', eux: -14, nous: -6 },
];
const CROISER = 6;                   // km
/** L'éclaireur de `o` tout près de notre camp, d'un de nos bateaux ou d'un de nos éclaireurs ; ou null. */
export function croisement(monde, t, o) {
  if (!o?.village || !t.village) return null;
  const nous = [caseCamp(monde, t), ...t.village.batiments.filter((b) => estUnite(b) && fini(b)).map((b) => b.c)];
  return o.village.batiments.find((e) => e.type === 'eclaireur' && nous.some((c) => distance(monde, c, e.c) <= CROISER)) ?? null;
}
export function raisonGeste(monde, t, o, n = null) {
  if (!avecRencontres(monde) || !o || o === t || o.disparue) return 'Personne à qui parler.';
  if (!croisement(monde, t, o)) return 'Il est trop loin : approche un éclaireur ou un bateau.';
  const k = monde.tribus.indexOf(o);
  if (t.village.gestes?.some((g) => g.o === k && g.tour === monde.survie.tour)) return 'Déjà fait cette saison.';
  if (n == null) return null;
  const G = GESTES[n];
  if (!G) return 'On ne sait pas faire cela.';
  if (G.eux > 0 && (o.relations[t.id] ?? 0) <= -60) return 'Il refuse de nous approcher.';
  if (G.vivres > t.vivres) return `Il manque ${Math.ceil(G.vivres - t.vivres)} vivres.`;
  return null;
}
/** Chacun apprend ce que l'autre connaît autour de son camp et de son éclaireur. */
function partagerCartes(monde, t, o, e) {
  const centres = [caseCamp(monde, t), caseCamp(monde, o), e.c];
  for (const c0 of centres) {
    for (const c of autour(monde, c0, 22)) {
      if (t.connu[c] || o.connu[c]) { t.connu[c] = 1; o.connu[c] = 1; }
    }
  }
}

const RENVOI = 8;                    // saisons pendant lesquelles une tribu renvoyée évite notre pays
export const estRenvoyee = (monde, t) => t.village?.renvoi != null && monde.survie.tour - t.village.renvoi < RENVOI;

/** Au bout de la marche : le plus souvent rien, parfois une blessure, rarement une disparition. */
function dangersDeLaMarche(monde, t, evts) {
  const v = t.village;
  const tour = monde.survie.tour;
  for (const b of v.batiments) {
    if (b.type !== 'eclaireur' || b.parti !== tour - 1 || !(b.risque > 0) || monde.villageRng() >= b.risque) continue;
    if (monde.villageRng() < 0.65 || t.population <= 8) {
      b.blesse = tour;
      evts.push({ danger: true, titre: 'Un éclaireur blessé', texte: 'Il doit se reposer une saison là où il est.' });
    } else {
      b.type = 'parti';
      b.c = -1;
      t.population -= 1;
      t.moral = borne(t.moral - 3, 0, 100);
      evts.push({ danger: true, titre: 'Un éclaireur perdu', texte: 'Il n’est jamais revenu. La tribu compte une personne de moins.' });
    }
  }
}

// ── Les métiers ─────────────────────────────────────────────────────────────
/** Pourquoi on ne peut pas mettre plus d'artisans au travail, ou null. */
export const raisonArtisans = (monde, t) => (0.1 * (t.village.batiments.filter((b) => b.type === 'eclaireur' || (METIERS[b.type] && b.actif && !estLibre(t))).length + 1) + brasEnArmes(t.village) > 0.5 ? 'Il ne resterait plus assez de bras pour la récolte.' : null);
const RESERVE_VOISINE = 24;          // les voisines n'entassent pas plus d'objets que cela
/** On use quelques objets, puis les ateliers en font d'autres, là où ils ont de quoi travailler. */
function finirMetiers(monde, t, gains, evts) {
  const v = t.village;
  for (const x of SORTES) if (!v.garde?.[x] && enReserve(v, x)) v.biens[x] -= Math.min(v.biens[x], usureBiens(t));
  for (const b of v.batiments) {
    const M = METIERS[b.type];
    if (!M || !b.actif || !sert(b)) continue;
    if (!enService(monde, t, b)) { b.actif = false; continue; }
    const manque = Object.entries(M.prend).find(([x, n]) => v[x] < n);
    if (manque) {
      evts.push({ titre: BATIMENTS[b.type].nom, texte: `Les ${M.gens} n’ont rien fait : il leur faut ${direLot({ [manque[0]]: manque[1] })} par saison.` });
      continue;
    }
    for (const [x, n] of Object.entries(M.prend)) v[x] -= n;
    const q = (b.reliquat ?? 0) + fabrication(monde, t, b.type, b.c, b);
    const n = Math.floor(q);
    b.reliquat = q - n;
    b.metier = (b.metier ?? 0) + 1;
    if (n) {
      v.biens[M.bien] = enReserve(v, M.bien) + n;
      v.fabriques = (v.fabriques ?? 0) + n;
      gains.push({ c: b.c, n, a: M.bien });
    }
    if (b.metier === SAISONS_MAITRE) evts.push({ titre: 'Des mains expertes', texte: `Après ${SAISONS_MAITRE} saisons, nos ${M.gens} sont passés maîtres : ils font moitié plus d’objets qu’au début.` });
    if (!t.joueur) v.biens[M.bien] = Math.min(RESERVE_VOISINE, enReserve(v, M.bien));
  }
}

/** Une route finie jusque chez une voisine : on se rapproche, et cela se sait. */
function ouvrirChemins(monde, t, faits, evts) {
  const v = t.village;
  for (const r of (v.paves ??= [])) {
    if (r.tour === monde.survie.tour - 1) evts.push({ genre: 'route', titre: 'Une route', texte: `${Math.max(1, Math.round(r.km))} km de pierres : ce qu’elle relie au camp rapporte ${Math.round(GAIN_ROUTE * 100)} % de plus.` });
  }
  // Ce que nos routes traversent reste à nous (voir territoire.js).
  for (const r of v.paves) if (r.tour < monde.survie.tour) for (const x of r.aretes) for (const c of [Math.floor(x / 65536), x % 65536]) if (!(v.bordees ??= []).includes(c)) v.bordees.push(c);
  if (v.paves.length) v.paves = v.paves.filter((r) => r.tour >= monde.survie.tour);
  for (const o of monde.tribus) {
    if (o === t || o.disparue || !o.village || v.relies?.includes(o.id) || !serontRelies(monde, caseCamp(monde, t), caseCamp(monde, o))) continue;
    (v.relies ??= []).push(o.id);
    // Une route jusque chez des inconnus : on a fait connaissance en chemin.
    for (const [p, q] of [[t, o], [o, t]]) {
      const k = (p.contacts[q.id] ??= { connue: null, rencontree: null, parente: 0, vol: null });
      k.connue ??= monde.survie.tour;
      k.rencontree ??= monde.survie.tour;
    }
    faits.route += 1;
    t.relations[o.id] = borne((t.relations[o.id] ?? 0) + 6, -100, 100);
    evts.push({ genre: 'autres', titre: 'Une route vers les voisins', texte: `Elle mène chez la ${minuscule(o.nom)}. Dès maintenant, on y échange à pied autant qu’avec un bateau.` });
  }
}

// ── La saison du village ────────────────────────────────────────────────────
/** Avant la récolte : les chantiers s'ouvrent, les bateaux partent et découvrent ; le village nourrit la tribu. */
export function avantVillage(monde, saison, ordres) {
  const t = monde.tribus.find((x) => x.joueur && !x.disparue);
  if (!t) return;
  equiperVillage(t);
  for (const a of ordres[t.id]?.actions ?? []) appliquerAction(monde, t, a);
  preparerVillage(monde, t, saison, ordres[t.id]);
}
/** Les actions d'une tribu sont faites : ses bateaux découvrent, et l'on compte ce que donnera son village. */
export function preparerVillage(monde, t, saison, o) {
  const v = t.village;
  const evts = [];
  const lieuxAvant = new Set(monde.lieux.filter((l) => t.connu[l.c]).map((l) => l.c));
  const partis = v.batiments.filter((b) => estUnite(b) && b.parti === monde.survie.tour);
  figerEmplois(t, brasAuLoin(t)); // chacun est à son poste jusqu'à la fin de la saison
  for (const b of partis) {
    if (b.type === 'bateau') v.milles += b.km;
    else b.risque = risqueMarche(monde, t, b.route, b.libre);
    b.route.forEach((c, k) => { if (k % 3 === 0 || k === b.route.length - 1) reveler(monde, t, c % monde.N, (c / monde.N) | 0, 7); });
  }
  for (const g of v.gestes ?? []) {
    const e = g.tour === monde.survie.tour ? croisement(monde, t, monde.tribus[g.o]) : null;
    if (!e) continue;
    if (g.n === 0) partagerCartes(monde, t, monde.tribus[g.o], e);
    if (g.n === 2) monde.tribus[g.o].village.renvoi = g.tour;
  }
  const vus = monde.lieux.filter((l) => t.connu[l.c] && !lieuxAvant.has(l.c));
  const lieuxVus = Math.min(3, vus.length);
  if (vus.length) evts.push({ genre: 'decouverte', titre: 'Terre en vue', texte: `${partis.every((b) => b.type === 'bateau') ? 'Les bateaux' : partis.some((b) => b.type === 'bateau') ? 'Les bateaux et les éclaireurs' : 'Les éclaireurs'} ont découvert ${vus.length > 1 ? `${vus.length} lieux remarquables` : 'un lieu remarquable'}.` });
  const lieu = o?.destination ?? caseCamp(monde, t);
  const e = effetsVillage(monde, t, saison, lieu);
  t.saison ??= {};
  t.saison.apport = e.apport;
  t.saison.gate = (t.saison.gate ?? 1) * e.gate;
  t.saison.capacite = e.capacite;
  t.saison.places = logement(t);
  t.saison.village = { gains: e.gains, evts, moral: e.moral, lieux: lieuxVus };
}

const quandVillage = (saison, tour) => `${SAISONS[saison]}, an ${Math.floor((tour - 1) / 4) + 1}`;
/** Après la saison : bois et pierre rentrés, chantiers achevés, trouvailles, échanges, et peut-être un nouvel âge. */
export function apresVillage(monde, saison, bilans) {
  // La tribu du joueur d'abord : à égalité, c'est elle qui ramasse une trouvaille.
  const j = bilans.find((x) => x.tribu.joueur && x.tribu.village);
  if (j && !j.tribu.disparue) finirVillage(monde, saison, j, null);
  // `voisines` : après le premier tour de rôle, `survie.tour` est déjà celui de la saison qui vient.
  if (!(monde.voisins != null && monde.survie.tour - 1 >= monde.voisins)) return;
  for (const b of bilans) if (!b.tribu.joueur && b.tribu.village && !b.tribu.disparue) finirVillage(monde, saison, b, j && !j.tribu.disparue ? j : null);
  for (let c = 0; c < monde.coupe.length; c++) if (monde.coupe[c]) monde.coupe[c] = monde.coupe[c] < 0.02 ? 0 : monde.coupe[c] * (1 - REPOUSSE);
}
/** `j` : le bilan du joueur, quand on finit la saison d'une voisine (pour lui dire ce qu'il en voit) ; sinon null. */
function finirVillage(monde, saison, b, j) {
  const t = b.tribu;
  const voisines = monde.voisins != null && monde.survie.tour - 1 >= monde.voisins;
  const accueil = !j && voisines && monde.accueil != null && monde.survie.tour - 1 >= monde.accueil; // le joueur seulement
  const v = t.village;
  const faits = { route: 0, trouvaille: 0, lieu: t.saison?.village?.lieux ?? 0, rencontre: 0, echange: 0, present: 0, pont: 0, fete: 0, agrandi: 0 };
  const { gains, evts, moral } = t.saison?.village ?? { gains: [], evts: [], moral: 0 };
  const rng = monde.villageRng;
  const tour = monde.survie.tour;
  // Là où l'on a pêché, il y a moins de poisson : l'eau se repeuple en quelques saisons si on la laisse.
  for (const x of v.batiments) if (x.type === 'bateau' && fini(x) && !personneABord(t, x)) vider(monde, x.c, pecheEau(monde, x.c, saison));
  let bois = 0;
  let pierre = 0;
  b.bandes.forEach((x) => {
    if (x.a !== 'bois' && x.a !== 'pierre') return;
    const n = Math.max(1, Math.round(rendementBande(monde, t, x.a, x.c)));
    if (x.a === 'bois') bois += n; else pierre += n;
    if (voisines && x.a === 'bois') abattre(monde, x.c);
    gains.push({ c: x.c, n, a: x.a });
  });

  // Les trouvailles : un bateau, un éclaireur ou une bande à moins de 2,5 km les ramasse.
  const dire = (e) => {
    j.village.evts.push(e);
    j.tribu.journal.push({ tour: tour - 1, quand: quandVillage(saison, tour), texte: `${e.titre} : ${e.texte}`, type: 'autres' });
  };
  const connue = j && j.tribu.contacts?.[t.id]?.rencontree != null;
  if (j) {
    // Une voisine ramasse ce que le joueur n'a pas pris à temps.
    const w = j.tribu.village;
    w.trouvailles = w.trouvailles.filter((q) => {
      if (q.fin === tour + 3 || (v.engage && v.renvoi != null && tour - 1 - v.renvoi < RENVOI) || !v.batiments.some((x) => estUnite(x) && fini(x) && distance(monde, x.c, q.c) <= 2.5)) return true;
      if (q.type === 'banc') t.vivres += 14; else if (q.type === 'epave') bois += 9; else pierre += 7;
      dire({ titre: 'Trop tard !', texte: `${v.batiments.some((x) => x.type === 'bateau' && fini(x) && distance(monde, x.c, q.c) <= 2.5) ? 'Un bateau' : 'Un éclaireur'} de ${connue ? `la ${minuscule(t.nom)}` : 'gens inconnus'} a pris ${{ banc: 'le banc de poissons', epave: 'le bois flotté', filon: 'la belle pierre' }[q.type]}.` });
      return false;
    });
  }
  const mains = [...v.batiments.filter((x) => estUnite(x) && fini(x)).map((x) => x.c), ...b.bandes.map((x) => x.c)];
  v.trouvailles = v.trouvailles.filter((q) => {
    if (mains.some((c) => distance(monde, c, q.c) <= 2.5)) {
      faits.trouvaille += 1;
      if (q.type === 'banc') { t.vivres += 14; gains.push({ c: q.c, n: 14, a: 'village' }); evts.push({ titre: 'Un banc de poissons !', texte: '+14 vivres pour la tribu.' }); }
      else if (q.type === 'epave') { bois += 9; gains.push({ c: q.c, n: 9, a: 'bois' }); evts.push({ titre: 'Du bois flotté', texte: 'On a ramené 9 de bois.' }); }
      else { pierre += 7; gains.push({ c: q.c, n: 7, a: 'pierre' }); evts.push({ titre: 'Une belle pierre', texte: 'On en a tiré 7 de pierre.' }); }
      return false;
    }
    return q.fin > tour;
  });
  if (!j && v.trouvailles.length < 3 && rng() < 0.65) {
    const type = v.batiments.some((x) => x.type === 'bateau' && fini(x)) ? ['banc', 'epave', 'banc', 'filon'][Math.floor(rng() * 4)] : 'filon';
    const c0 = caseCamp(monde, t);
    for (let essai = 0; essai < 60; essai++) {
      const a = rng() * Math.PI * 2;
      const r = type === 'filon' ? 3 + rng() * 4 : 5 + rng() * 17;
      const x = Math.round((c0 % monde.N) + Math.cos(a) * r);
      const y = Math.round(((c0 / monde.N) | 0) + Math.sin(a) * r);
      if (x < 0 || y < 0 || x >= monde.N || y >= monde.N) continue;
      const c = y * monde.N + x;
      const bon = type === 'filon' ? !eau(monde, c) && t.connu[c] : monde.ocean[c] || monde.lacId[c] >= 0 || (essai > 30 && porteBateau(monde, c));
      if (!bon) continue;
      reveler(monde, t, x, y, 2);
      v.trouvailles.push({ type, c, fin: tour + 3 });
      break;
    }
  }

  // Un éclaireur près d'un camp inconnu : on fait connaissance.
  if (voisines) for (const o of monde.tribus) {
    if (o === t || o.disparue || t.contacts?.[o.id]?.rencontree != null) continue;
    const chezEux = v.batiments.some((x) => x.type === 'eclaireur' && distance(monde, x.c, caseCamp(monde, o)) <= ACCOSTAGE);
    if (!chezEux && !croisement(monde, t, o)) continue;
    for (const [p, q] of [[t, o], [o, t]]) {
      const k = (p.contacts[q.id] ??= { connue: null, rencontree: null, parente: 0, vol: null });
      k.connue ??= tour;
      k.rencontree ??= tour;
    }
    faits.rencontre += 1;
    evts.push({ genre: 'autres', titre: 'Une rencontre', texte: chezEux ? `Notre éclaireur est arrivé chez la ${minuscule(o.nom)}. ${o.village ? 'On peut échanger avec elle : touche son camp.' : 'Elle vit encore sous la tente.'}`
      : `Nous avons croisé un éclaireur de la ${minuscule(o.nom)}. Touche-le pour lui parler.` });
  }
  // Un éclaireur que l'on connaît déjà vient d'arriver près de chez le joueur.
  if (j && connue && croisement(monde, j.tribu, t)?.parti === tour - 1) dire({ titre: 'Un éclaireur étranger', texte: `Un éclaireur de la ${minuscule(t.nom)} est tout près. Touche-le pour lui parler.`, c: croisement(monde, j.tribu, t).c });
  for (const g of v.gestes ?? []) {
    if (g.tour !== tour - 1) continue;
    const o = monde.tribus[g.o];
    const G = GESTES[g.n];
    t.relations[o.id] = borne((t.relations[o.id] ?? 0) + G.nous, -100, 100);
    o.relations[t.id] = borne((o.relations[t.id] ?? 0) + G.eux, -100, 100);
    if (G.eux > 0) noterLien(monde, t, o, Boolean(G.vivres));
    if (G.vivres) { faits.present += 1; apaiser(monde, t, o, 10); }
    evts.push({ genre: 'autres', titre: ['Cartes partagées', 'Un repas partagé', 'Un éclaireur renvoyé'][g.n], texte: [`La ${minuscule(o.nom)} nous a montré le pays qu’elle connaît.`, `La ${minuscule(o.nom)} s’en souviendra.`, `La ${minuscule(o.nom)} n’a pas apprécié.`][g.n] });
  }
  if (v.gestes) v.gestes = v.gestes.filter((g) => g.tour >= tour);

  // Un bateau près d'un camp voisin : on échange.
  for (const o of monde.tribus) {
    if (o === t || o.disparue || !v.batiments.some((x) => x.type === 'bateau' && fini(x) && distance(monde, x.c, caseCamp(monde, o)) <= 8)) continue;
    const premiere = t.contacts?.[o.id]?.rencontree == null;
    if (!voisines) {
      bois += 3;
      pierre += 3;
      t.relations[o.id] = borne((t.relations[o.id] ?? 0) + 3, -100, 100);
      o.relations[t.id] = borne((o.relations[t.id] ?? 0) + 3, -100, 100);
    }
    for (const [p, q] of [[t, o], [o, t]]) {
      const k = (p.contacts[q.id] ??= { connue: null, rencontree: null, parente: 0, vol: null });
      k.connue ??= tour;
      k.rencontree ??= tour;
    }
    if (voisines) {
      const nom = `la ${minuscule(o.nom)}`;
      if (premiere) faits.rencontre += 1;
      if (!j && premiere) evts.push({ genre: 'autres', titre: 'Une rencontre', texte: `Notre bateau a accosté chez ${nom}. ${o.village ? 'On peut échanger avec elle : touche son camp.' : 'Elle vit encore sous la tente.'}` });
      else if (j && o === j.tribu && !v.visite?.[o.id]) dire({ titre: 'Des voiles étrangères', texte: `Un bateau de la ${minuscule(t.nom)} a jeté l’ancre près de chez nous. On peut échanger avec elle.` });
      if (o === j?.tribu) (v.visite ??= {})[o.id] = tour;
      continue;
    }
    evts.push({ titre: 'Échanges sur l’eau', texte: `La ${o.nom.charAt(0).toLowerCase()}${o.nom.slice(1)} nous a donné 3 de bois et 3 de pierre.` });
  }

  // Les échanges faits pendant la saison, ceux des caravanes compris : on se connaît mieux.
  const rentre = { bois, pierre };
  if (v.caravanes) evts.push(...partirCaravanes(monde, t, rentre));
  for (const e of v.echanges ?? []) {
    if (e.tour !== tour - 1) continue;
    const o = monde.tribus[e.o];
    const don = !Object.keys(e.recoit).length;
    t.relations[o.id] = borne((t.relations[o.id] ?? 0) + (don ? 4 : 3), -100, 100);
    o.relations[t.id] = borne((o.relations[t.id] ?? 0) + (don ? 14 : Math.max(1, Math.round(5 - (o.relations[t.id] ?? 0) / 20))), -100, 100);
    noterLien(monde, t, o, don);
    v.commerce = (v.commerce ?? 0) + 1;
    if (don) faits.present += 1; else faits.echange += 1;
    if (don) recevoirPresent(monde, t, o, e.donne.vivres);
    else { apaiser(monde, t, o, 5); apaiser(monde, o, t, 5); }
  }
  if (!j && citesAchevees(monde)) naviguerLignes(monde, t, saison, rentre, evts);
  if (v.quartiers) {
    userSentiers(monde, t, b.bandes);
    ouvrirChemins(monde, t, faits, evts);
  }
  if (v.echanges) v.echanges = v.echanges.filter((e) => e.tour >= tour);

  if (v.engage) dangersDeLaMarche(monde, t, evts);
  if (v.metiers) finirMetiers(monde, t, gains, evts);

  // Les chantiers avancent.
  const finis = [];
  const ou = {};
  for (const x of v.batiments) {
    if (fini(x) || (x.du && !avancerChantier(monde, t, x, gains, evts))) continue;
    x.reste -= 1;
    if (!fini(x)) continue;
    delete x.du;
    finis.push(x.type);
    ou[x.type] = x.c;
    if (x.type === 'champ' && saison === 1 && monde.saisons != null && !monde.region?.tropical) x.tard = tour;
    if (x.type === 'hutte') t.population += 2;
    if (x.type === 'pont') { monde.survie.gues.add(x.c); t.population += 3; faits.pont += 1; }
    if (x.type === 'maison') {
      v.fini = tour;
      t.moral = 100;
      evts.push({ genre: 'victoire', grande: true, titre: 'La Grande Maison', texte: `Son feu s’est allumé, l’an ${Math.floor(tour / 4) + 1}. La tribu est devenue un peuple.` });
    }
  }
  const familles = finis.filter((x) => x === 'hutte').length;
  if (familles) evts.push({ c: ou.hutte, titre: familles > 1 ? `${familles} huttes achevées` : 'Une hutte achevée', texte: `${familles * 2} personnes s’y installent.` });
  for (const type of new Set(finis)) {
    if (type === 'hutte' || type === 'maison') continue;
    const n = finis.filter((x) => x === type).length;
    evts.push({ c: ou[type], titre: `C’est fini : ${BATIMENTS[type].nom.toLowerCase()}${n > 1 ? ` × ${n}` : ''}`, texte: type === 'bateau' ? 'Prêt à prendre l’eau. Fais-le glisser pour naviguer.' : BATIMENTS[type].desc.split('. ')[0].replace(/\.$/, '') + '.' });
  }
  if (v.quartiers) for (const { q, grand } of formerQuartiers(monde, t, (x) => enService(monde, t, x))) {
    evts.push({ genre: 'quartier', titre: grand ? `Un grand quartier : ${nomQuartier(q)}` : `Un quartier est né : ${nomQuartier(q)}`, texte: `${direGain(q)}.` });
  }
  if (accueil) {
    faits.agrandi = v.batiments.filter((x) => x.agrandi === tour - 1).length;
    if (v.fete?.tour === tour - 1) {
      faits.fete = 1;
      t.moral = borne(t.moral + 8, 0, 100);
      evts.push({ titre: 'La grande fête', texte: `On en parlera loin d’ici : +${GAINS_RENOM.fete} de renom, et le moral remonte.` });
    }
    faireRenom(monde, t, b, faits, evts);
  }
  if (moral) t.moral = borne(t.moral + moral, 0, 100);
  const scies = j ? [] : boisDesScieries(monde, t);
  for (const { c, n } of scies) { v.bois += n; gains.push({ c, n, a: 'bois' }); }
  v.bois += rentre.bois;
  v.pierre += rentre.pierre;
  const ville = !j && villeAchevee(monde);
  if (monde.saisons != null && tour - 1 >= monde.saisons && !(ville && v.age >= 4)) brulerLeBois(monde, t, saison, evts);
  if (ville) vivreEnVille(monde, t, saison, b, evts);
  if (ville && v.age === 4 && v.rayonne == null && objectifs(t).every((o) => o.fait)) {
    v.rayonne = tour;
    t.moral = 100;
    evts.push({ genre: 'victoire', grande: true, titre: 'Une ville qui rayonne', texte: `L’an ${Math.floor(tour / 4) + 1}, on parle d’elle jusqu’au bout du pays. Il y a longtemps, c’étaient quelques tentes au bord de l’eau.` });
  }

  const cites = !j && citesAchevees(monde);
  if (cites && v.age === 5 && v.coeur == null && objectifs(t).every((o) => o.fait)) {
    v.coeur = tour;
    t.moral = 100;
    evts.push({ genre: 'victoire', grande: true, titre: 'La cité au cœur du monde', texte: `L’an ${Math.floor(tour / 4) + 1}, toutes les voiles passent par ici. Les enfants apprennent son nom avant celui des étoiles.` });
  }

  // Un nouvel âge. Une ville qui rayonne devient une cité la saison d'après.
  if (v.age === 4 ? cites && v.rayonne != null && v.rayonne < tour : v.age < (ville ? 4 : 3) && objectifs(t).every((o) => o.fait)) {
    v.age += 1;
    v.bois += 10;
    v.pierre += 5;
    t.moral = borne(t.moral + 10, 0, 100);
    evts.push({ genre: 'age', grande: true, age: v.age, titre: `Nous sommes ${unAge(v.age)} !`, texte: AGES[v.age].texte });
  }
  const quand = quandVillage(saison, tour);
  if (j && connue && evts.some((e) => e.genre === 'age')) dire({ titre: `Un ${AGES[v.age].nom.toLowerCase()} chez les voisins`, texte: `La ${minuscule(t.nom)} grandit : son camp est devenu un ${AGES[v.age].nom.toLowerCase()}.` });
  for (const e of evts) t.journal.push({ tour: tour - 1, quand, texte: `${e.titre} : ${e.texte}`, type: e.grande ? 'trace' : 'fait' });
  b.village = { gains, evts, bois, pierre, ...(scies.length ? { scie: scies.reduce((n, x) => n + x.n, 0) } : {}) };
}
/** À la fin de la saison : les règles de la suivante. */
export const ouvrirSaison = marquerRegles;

/** Au joueur bâtisseur, on ne pose que les grandes questions ; les anciens règlent le reste. */
export function filtrerQuestions(monde) {
  const t = monde.tribus.find((x) => x.joueur && !x.disparue);
  const q = t?.question;
  if (!q || GRANDES_QUESTIONS.has(q.type)) return;
  // Partir ou se séparer d'un village ne se décide pas dans son dos : on n'en parle plus.
  if (q.type === 'scission') t.question = null;
  else q.discrete = true;
}

/** Là où chercher une place : [case, rayon]. */
function centresDe(monde, t, type) {
  if (type === 'hameau') return [[caseCamp(monde, t), HAMEAU.loin]];
  return [...ancres(monde, t).map((a) => [a.c, a.r]), ...(type === 'ponton' ? t.village.batiments.filter((b) => b.type === 'bateau' && fini(b)).map((b) => [b.c, 4]) : [])];
}
/** Toutes les cases où l'on peut poser ce type (sans regarder le prix). */
export function casesPossibles(monde, t, type) {
  const vues = new Set();
  for (const [c0, r] of centresDe(monde, t, type)) for (const c of autour(monde, c0, r)) if (!vues.has(c) && !raisonLieu(monde, t, type, c)) vues.add(c);
  return [...vues];
}
/** Comme `casesPossibles`, au quart de case près : [{ c, s }]. */
export function placesPossibles(monde, t, type) {
  if (!avecEmprises(monde) || estUnite({ type })) return casesPossibles(monde, t, type).map((c) => ({ c, s: 0 }));
  const l = [];
  for (const [c0, r] of centresDe(monde, t, type)) for (const c of autour(monde, c0, r)) l.push(c);
  return [...new Set(l)].filter((c) => !raisonCase(monde, t, type, c)).flatMap((c) => [0, 1, 2, 3].filter((s) => !raisonPlace(monde, t, type, c, s)).map((s) => ({ c, s })));
}
/** Sans rivière à portée, les pontons à bâtir qui en rapprocheraient une : case → combien de places pour un pont. */
export function pontonsVersRiviere(monde, t) {
  const l = new Map();
  if (casesPossibles(monde, t, 'pont').length) return l;
  for (const c of casesPossibles(monde, t, 'ponton')) {
    const avec = { ...t, village: { ...t.village, batiments: [...t.village.batiments, { type: 'ponton', c, reste: 0 }] } };
    let n = 0;
    for (const x of autour(monde, c, RAYON_PONTON)) if (monde.riviere[x] && !raisonLieu(monde, avec, 'pont', x)) n += 1;
    if (n) l.set(c, n);
  }
  return l;
}
/** Le bâtiment posé sur une case (les grands et les ateliers débordent d'une case), ou null. */
export function batimentSur(monde, t, c) {
  const l = t?.village?.batiments ?? [];
  return l.find((b) => b.c === c && b.type === 'eclaireur') ?? l.find((b) => b.c === c) ?? (avecEmprises(monde) ? l.find((b) => couvre(monde, b, c)) : null) ?? l.find((b) => (GRANDS.has(b.type) && distance(monde, b.c, c) < 1.1) || (METIERS[b.type] && distance(monde, b.c, c) < 1.5)) ?? null;
}
