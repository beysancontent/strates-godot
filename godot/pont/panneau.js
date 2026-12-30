// panneau.js — Le panneau « Tribu », en six onglets, prêt à montrer : Godot n'a qu'à dessiner les lignes.
// Rien ici ne change la partie. Une ligne : { nom, effet, droite, modele ou image, teinte, barre: [v, sur], c (y aller), poser: { type, c }, gestes: [{ nom, effet, geste, raison }], ton }.
import { almanach, direAnnee } from './almanach.js';
import { AGES, BATIMENTS, casesPossibles, coutBatiment, direLot, distance, nomBatiment, raisonBatir, unAge } from './village.js';
import { registre } from './registre.js';
import { QUARTIERS, ambition, direGain, nomQuartier, quartiersEnVue } from './quartiers.js';
import { forces, inconnues, voisines } from './tableau.js';
import { ARMES, CORPS, FORCE_MAX, corpsDe, motForce, prixArmes, prixGroupe, raisonCorps } from './guerriers.js';
import { INVENTIONS, LECON, MERCI, avance, avecInventions, pratique, prixLecon, raisonInvention, sait } from './inventions.js';
import { AGE_BUT, BUTS, avecButs, butDe, butsPossibles, etapesBut, lieuDuBut, raisonBut } from './buts.js';
import { avecRoutes } from './routes.js';
import { CONFIANCE_UNION, PART_UNION, coutUnion, etapesUnion, raisonSoumettre, raisonUnion, soumiseA } from './union.js';

const ONGLETS = [['village', 'Village', 'toit'], ['quartiers', 'Quartiers', 'quartier'], ['forces', 'Forces', 'epees'], ['voisins', 'Voisins', 'parole'], ['savoirs', 'Savoirs', 'savoir'], ['but', 'But', 'objectif']];
const ETATS = { travaux: 'en travaux', abime: 'à réparer', loin: 'abandonné, trop loin', ferme: 'fermé', bras: 'personne pour y travailler' };
const UNITES = { attend: 'Attend un ordre.', soin: 'Blessé, il se repose.', route: 'A voyagé cette saison.', seul: 'Explore seul.', peche: 'Pêche ici.', quai: 'À quai : personne à bord.', glace: 'Pris par la glace.', trou: 'Pêche sous la glace.', sable: 'Peu d’eau ici.' };
const majuscule = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const minuscule = (s) => s.charAt(0).toLowerCase() + s.slice(1);
const pluriel = (n, un, des) => `${n} ${n > 1 ? des : un}`;
const chez = (o) => minuscule(o.nom);
const titre = (texte, droite = '') => ({ t: 'titre', texte, droite });
const mot = (texte, ton = '') => ({ t: 'mot', texte, ton });
const ligne = (x) => ({ t: 'ligne', ...x });
const ordre = (nom, effet, geste, raison = null) => ({ nom, effet, geste, raison: raison ?? '' });
const prixDe = (p) => `−${direLot(p)}.`;

/** La feuille de la saison : le temps, ce qui vient, le bois du feu, les champs, et l'année entière. */
const IMAGES = ['printemps', 'ete', 'automne', 'hiver'];
export function panneauSaison({ monde, joueur, bois }) {
  const x = almanach(monde, joueur);
  const l = [titre(`${x.nom}, an ${x.an}`, `${x.degres} °C`.replace('-', '−'))];
  l.push(x.temps ? ligne({ nom: x.temps.titre, image: IMAGES[x.saison], effet: x.temps.texte }) : ligne({ nom: 'Un temps ordinaire', image: IMAGES[x.saison], effet: 'Rien de rare cette saison.' }));
  l.push(titre('Ce qui vient'));
  l.push(x.signe ? ligne({ nom: `${x.signe.quand} : ${minuscule(x.signe.titre)}`, image: 'oeil', effet: x.signe.texte }) : mot('Les anciens regardent le ciel et les bêtes : rien d’inhabituel ne s’annonce.', 'doux'));
  if (x.champs) l.push(ligne({ nom: `Champs : ${minuscule(x.champs.etat)}`, modele: 'champ', effet: `${direAnnee(x.champs.annee)}.${x.champs.tard ? ` ${pluriel(x.champs.tard, 'champ semé', 'champs semés')} trop tard : une petite moisson cette année.` : ''}`, ton: x.champs.annee < 0.8 ? 'souci' : '' }));
  if (x.feu) {
    const manque = x.feu.faut - x.feu.a - bois;
    l.push(ligne({ nom: 'Bois pour les foyers', image: 'bois', droite: `${Math.min(x.feu.a, x.feu.faut)} / ${x.feu.faut}`, barre: [Math.min(x.feu.a, x.feu.faut), x.feu.faut], ton: manque > 0 ? 'souci' : '',
      effet: `Il en faut ${x.feu.faut} ${x.feu.quand}. ${manque > 0 ? 'Envoie des bras au bois : sans feu, le moral tombe et le froid tue.' : 'Il y en aura assez.'}` }));
  }
  l.push(titre('L’année qui vient'));
  for (const q of x.annee) l.push(ligne({ nom: q.nom, image: IMAGES[q.saison], droite: `${q.degres} °C`.replace('-', '−'), effet: `Le village donne ${q.vivres} vivres${q.bois ? `, et brûle ${q.bois} de bois` : ''}.` }));
  return { titre: 'La saison', lignes: l };
}

function village({ monde, joueur }) {
  const { rubriques } = registre(monde, joueur);
  if (!rubriques.length) return [mot('Rien encore. Touche « Bâtir » : une hutte loge une famille, un bateau pêche tout seul.')];
  const suivre = rubriques.flatMap((r) => r.lignes.flatMap((l) => l.liste.filter((x) => x.etat !== 'bon')));
  return [
    ...(suivre.length ? [titre('À suivre', String(suivre.length)), ...suivre.map(({ b, etat }) => ligne({ nom: nomBatiment(b), modele: b.type, c: b.c, ton: etat === 'travaux' ? '' : 'souci', effet: majuscule(etat === 'travaux' ? (b.reste > 1 ? `encore ${b.reste} saisons` : 'fini à la fin de la saison') : ETATS[etat]) }))] : []),
    ...rubriques.flatMap((r) => [titre(r.nom, r.total ?? ''), ...r.lignes.map((l) => ligne({
      nom: `${BATIMENTS[l.type].nom}${l.n > 1 ? ` · ${l.n}` : ''}`, modele: l.type, droite: l.valeur ?? '', effet: l.dit ?? '', c: l.liste[0].b.c,
    }))]),
  ];
}

/** Pourquoi on ne peut pas bâtir ce type, ou null. */
const pasBatir = (monde, t, id) => (BATIMENTS[id].age > t.village.age ? `Il faut d’abord devenir ${unAge(BATIMENTS[id].age)}.` : raisonBatir(monde, t, id, null));
/** La meilleure case : tout près du centre du quartier, ou là où il commence le mieux. */
function placeQuartier({ monde, joueur, sec }, x, id) {
  const cases = casesPossibles(monde, joueur, id).filter((c) => sec(id, c));
  if (x.c >= 0) return cases.filter((c) => distance(monde, c, x.c) <= QUARTIERS[x.type].rayon).sort((a, b) => distance(monde, a, x.c) - distance(monde, b, x.c))[0] ?? -1;
  let mieux = { note: 0, c: -1 };
  for (const c of cases) { const a = ambition(monde, joueur, id, c); if (a?.quartier === x.type && a.note > mieux.note) mieux = { note: a.note, c }; }
  return mieux.c;
}
function quartiers(ctx) {
  const { monde, joueur } = ctx;
  const v = joueur.village;
  const quoi = mot('Des bâtiments qui vont ensemble, tout près les uns des autres. Le quartier naît tout seul à la fin de la saison.', 'doux');
  if (!avecRoutes(monde) || v.age < 1) return [quoi, mot(`Il faut d’abord devenir ${unAge(1)}.`), ...Object.values(QUARTIERS).map((Q) => ligne({ nom: Q.nom, teinte: Q.couleur, effet: `${Q.effet(Q.gain[0])}.` }))];
  const nes = (v.quartiers ?? []).map((q) => {
    const n = QUARTIERS[q.type].grand - q.membres.length - 1;
    return ligne({ nom: nomQuartier(q), teinte: QUARTIERS[q.type].couleur, droite: q.grand ? 'Grand' : '', c: v.batiments[q.centre].c, effet: `${direGain(q)}.${q.grand ? '' : ` Plus grand avec ${n > 0 ? `${pluriel(n, 'bâtiment', 'bâtiments')} de plus et ` : ''}une route depuis le camp.`}` });
  });
  const enVue = quartiersEnVue(monde, joueur).sort((a, b) => a.reste - b.reste).map((x) => {
    const Q = QUARTIERS[x.type];
    const connus = Q.centre.filter((id) => BATIMENTS[id].age <= v.age);
    const dire = (e) => (e.des ? pluriel(e.n, e.un, e.des) : (connus.length ? connus : Q.centre).map((id) => minuscule(BATIMENTS[id].nom)).join(' ou '));
    const manque = x.etapes.find((e) => e.a < e.n);
    const ids = manque ? manque.types.filter((id) => BATIMENTS[id].age <= v.age) : [];
    const [a, n] = x.etapes.reduce((s, e) => [s[0] + e.a, s[1] + e.n], [0, 0]);
    return ligne({
      nom: Q.nom, teinte: Q.couleur, droite: `${a} / ${n}`, barre: [a, n], effet: `${Q.effet(Q.gain[0])}.`,
      liste: x.etapes.map((e) => ({ texte: `${majuscule(dire(e))}${e.n > 1 && e.a < e.n ? ` (${e.a} sur ${e.n})` : ''}`, fait: e.a >= e.n })),
      ...(manque ? {} : { note: `${majuscule(x.texte)}.` }),
      ...(manque && !ids.length ? { note: `Il faut d’abord devenir ${unAge(Math.min(...manque.types.map((id) => BATIMENTS[id].age)))}.` } : {}),
      poses: ids.map((id) => { const non = pasBatir(monde, joueur, id); const c = non ? -1 : placeQuartier(ctx, x, id); return { nom: `Poser : ${minuscule(BATIMENTS[id].nom)}`, type: id, raison: non ?? (c < 0 ? 'Plus de place juste à côté.' : ''), c }; }),
    });
  });
  return [...(nes.length ? [titre('Nos quartiers', String(nes.length)), ...nes] : []), ...(enVue.length ? [titre('À former'), quoi, ...enVue] : [])];
}

function lesForces({ monde, joueur }) {
  const f = forces(monde, joueur);
  const l = [];
  for (const x of f.corps) {
    const K = CORPS[x.i];
    const fo = { k: 'fo', q: x.i, n: 1 };
    const ex = { k: 'ex', q: x.i };
    const ar = { k: 'ar', q: x.i };
    l.push(ligne({
      nom: K.nom, image: x.i ? 'epees' : 'arc', droite: `${x.n} / ${x.max}`, ...(x.n ? { barre: [x.pts, FORCE_MAX] } : {}),
      effet: x.n ? `${pluriel(x.n, 'groupe', 'groupes')}, ${motForce(x.pts)}. En défense, ils valent ${x.vaut} personnes.` : x.i ? 'Aucun groupe. Ils tiennent face aux troupes et aux brigands.' : 'Aucun groupe. Ils traquent les bêtes et ramènent plus de gibier.',
      gestes: [ordre('Former un groupe', prixDe(prixGroupe(joueur, x.i)), fo, raisonCorps(monde, joueur, fo)),
        ...(x.n ? [ordre('S’exercer', 'Plus forts, mais moins de bras.', ex, raisonCorps(monde, joueur, ex)), ...(ARMES[corpsDe(joueur, x.i).arme] ? [ordre(ARMES[corpsDe(joueur, x.i).arme].nom, prixDe(prixArmes(joueur, x.i)), ar, raisonCorps(monde, joueur, ar))] : [])] : [])],
    }));
  }
  if (f.blesses) l.push(mot(`${pluriel(f.blesses, 'blessé se repose', 'blessés se reposent')}.`, 'souci'));
  if (f.raid) l.push(mot(`${pluriel(f.raid.n, 'bande', 'bandes')} en marche vers la ${chez(f.raid.chez)}.`));
  for (const [nom, un, liste] of [['Éclaireurs', 'Éclaireur', f.eclaireurs], ['Bateaux', 'Bateau', f.bateaux]]) if (liste.length) {
    l.push(titre(nom, String(liste.length)), ...liste.map((x) => ligne({
      nom: x.km <= 1 ? `${un} au camp` : `${un} à ${x.km} km`, modele: x.b.type, effet: UNITES[x.etat], c: x.b.c, ton: ['attend', 'quai', 'sable'].includes(x.etat) ? 'attente' : '',
    })));
  }
  return l.length ? l : [mot('Personne encore. Forme un éclaireur dans « Bâtir », « Produire ».')];
}

function lesVoisins({ monde, joueur }) {
  const l = voisines(monde, joueur);
  const n = inconnues(monde, joueur);
  const reste = n ? [mot(`Encore ${pluriel(n, 'tribu à rencontrer', 'tribus à rencontrer')}. Un éclaireur ou un bateau les trouvera.`, 'doux')] : [];
  if (!l.length) return [mot('Nous ne connaissons personne.'), ...reste];
  return [...l.map((x) => {
    const { o } = x;
    const k = monde.tribus.indexOf(o);
    const etat = x.menace ? 'Elle nous menace !' : soumiseA(o, joueur) ? 'Elle nous paie un tribut.' : x.alliee ? 'Notre alliée.' : x.pres && x.dans === 0 ? 'Elle se méfie : elle peut attaquer.' : x.pres && x.dans != null && x.dans <= 3 ? `Dans ${pluriel(x.dans, 'saison', 'saisons')}, elle pourra attaquer.` : x.cap > 0 ? 'Elle se rapproche de nous.' : x.cap < 0 ? 'Elle s’éloigne de nous.' : 'Rien ne change.';
    const pourquoi = x.raisons.slice(0, 2).map((r) => `${r.n > 0 ? '+' : '−'}${Math.abs(Math.round(r.n))} ${minuscule(r.texte)}`).join(', ');
    const proche = !soumiseA(o, joueur) && x.note >= CONFIANCE_UNION / 2 && o.population <= joueur.population * PART_UNION;
    return ligne({
      nom: o.nom, teinte: o.couleur, droite: `${x.note > 0 ? '+' : x.note < 0 ? '−' : ''}${Math.abs(x.note)}`, barre: [x.note + 100, 200], c: k >= 0 ? o.position.y * monde.N + o.position.x : -1, ton: x.menace || (x.pres && x.dans === 0) ? 'souci' : '',
      effet: `${o.population} personnes, à ${x.km} km. ${etat}${pourquoi ? ` ${majuscule(pourquoi)}.` : ''}`,
      ...(proche ? { liste: etapesUnion(monde, joueur, o).map((e) => ({ texte: e.texte, fait: e.fait })) } : {}),
      gestes: [
        ...(proche ? [ordre('Proposer l’union', `${prixDe(coutUnion(joueur, o))} Ses gens et ses terres seront les nôtres.`, { k: 'un', o: k }, raisonUnion(monde, joueur, o))] : []),
        ...(soumiseA(o, joueur) ? [ordre('Lui rendre sa liberté', 'Plus de tribut, et la colère retombe.', { k: 'so', o: k, v: 0 }, raisonSoumettre(monde, joueur, o, 0))] : !raisonSoumettre(monde, joueur, o, 1) ? [ordre('Exiger un tribut', 'Des vivres, du bois et de la pierre chaque saison.', { k: 'so', o: k, v: 1 })] : []),
        ...(!raisonSoumettre(monde, joueur, o, 2) ? [ordre('Prendre leurs terres', 'Leurs gens et leurs terres sont à nous. Ils nous en voudront.', { k: 'so', o: k, v: 2 })] : []),
      ],
    });
  }), ...reste];
}

function savoirs({ monde, joueur, repartition, bandes }) {
  if (!avecInventions(monde) || !joueur.village.inventions) return [mot('Bientôt.')];
  const s = pratique(repartition, bandes);
  const { veut } = joueur.village.inventions;
  const l = INVENTIONS.map((I, v) => ({ I, v, a: avance(monde, joueur, v, s) }));
  const connues = monde.tribus.map((o, k) => ({ o, k })).filter(({ o }) => o !== joueur && !o.disparue && o.village?.inventions && joueur.contacts?.[o.id]?.rencontree != null);
  const cours = l.filter((x) => !x.a.sue && x.a.pret).sort((x, y) => (y.v === veut) - (x.v === veut) || (y.a.pas > 0) - (x.a.pas > 0) || (x.a.saisons ?? 99) - (y.a.saisons ?? 99));
  const sues = l.filter((x) => x.a.sue);
  const tard = l.filter((x) => !x.a.sue && !x.a.pret);
  return [
    mot('On apprend en faisant. L’invention que tu désignes avance deux fois plus vite.', 'doux'),
    ...cours.map(({ I, v, a }) => ligne({
      nom: I.nom, image: 'savoir', droite: `${Math.floor(a.pts)} / ${a.sur}`, barre: [a.pts, a.sur], marque: v === veut,
      effet: `${I.effet}. ${a.pas ? `S’apprend ${I.en} : ${a.saisons ? `encore ${pluriel(a.saisons, 'saison', 'saisons')} environ` : 'très lentement'}.` : `N’avance pas. ${I.faire}`}`,
      gestes: [v === veut ? ordre('Cherchée d’abord', 'Touche pour ne plus la chercher.', { k: 'iv', v: -1 }) : ordre('Chercher d’abord', 'Deux fois plus vite.', { k: 'iv', v }),
        ...connues.filter(({ o, k }) => sait(o, I.id) && !raisonInvention(monde, joueur, { k: 'ap', o: k, v })).slice(0, 1).map(({ o, k }) => ordre(`Apprendre chez la ${chez(o)}`, `${prixDe(prixLecon(joueur))} ${LECON} points d’un coup.`, { k: 'ap', o: k, v }))],
    })),
    ...(cours.length ? [] : [mot('On sait tout ce que l’on peut savoir à cet âge.')]),
    ...(sues.length ? [titre('Déjà trouvées', `${sues.length} sur ${l.length}`), ...sues.map(({ I, v }) => ligne({
      nom: I.nom, image: 'savoir', ton: 'bien', effet: `${I.effet}.`,
      gestes: connues.filter(({ o, k }) => !raisonInvention(monde, joueur, { k: 'en', o: k, v })).slice(0, 1).map(({ o, k }) => ordre(`L’enseigner à la ${chez(o)}`, `+${MERCI} de confiance.`, { k: 'en', o: k, v })),
    }))] : []),
    ...(tard.length ? [titre('Plus tard', String(tard.length)), ...tard.map(({ I }) => ligne({ nom: I.nom, image: 'cadenas', effet: `${I.effet}. Il faut d’abord devenir ${unAge(I.age)}.` }))] : []),
  ];
}

function notreBut({ monde, joueur }) {
  const v = joueur.village;
  if (!avecButs(monde)) return [mot('Bientôt.')];
  if (v.age < AGE_BUT) return [mot(`Quand nous serons ${unAge(AGE_BUT)}, la tribu pourra choisir un grand but. Chacun a son monument.`), ...BUTS.map((B) => ligne({ nom: B.nom, modele: B.monument, effet: B.dit }))];
  const but = butDe(joueur);
  const l = [];
  if (but) {
    const B = BUTS[but.n];
    const etapes = etapesBut(monde, joueur, but.n);
    const reste = etapes.filter((e) => !e.fait).length;
    const la = v.batiments.find((b) => b.type === B.monument);
    const non = reste ? `Il reste ${pluriel(reste, 'étape', 'étapes')} avant lui.` : pasBatir(monde, joueur, B.monument);
    l.push(titre(B.nom, `${etapes.length - reste} / ${etapes.length}`), mot(B.dit, 'doux'),
      ...etapes.map((e) => ligne({ nom: e.texte, droite: e.fait ? 'Fait' : `${Math.floor(e.v)} / ${e.sur}`, barre: [e.v, e.sur], ton: e.fait ? 'bien' : '', effet: e.fait ? '' : e.aide })),
      ligne({ nom: BATIMENTS[B.monument].nom, modele: B.monument, effet: `${BATIMENTS[B.monument].effet}. ${la ? (la.reste ? 'En travaux.' : 'Il est debout.') : prixDe(coutBatiment(monde, B.monument))}`, c: la ? la.c : lieuDuBut(monde, joueur), ...(la ? {} : { poses: [{ nom: 'Bâtir', type: B.monument, raison: non ?? '', c: lieuDuBut(monde, joueur) }] }) }));
  } else l.push(mot('Que voulons-nous devenir ? Rien ne presse, et l’on peut changer d’avis.'));
  const autres = butsPossibles(monde, joueur).filter((x) => x.n !== but?.n);
  if (autres.length) l.push(...(but ? [titre('Changer de but'), mot('Une étape déjà faite le reste.', 'doux')] : []), ...autres.map(({ n, c }) => {
    const B = BUTS[n];
    const e = etapesBut(monde, joueur, n);
    return ligne({ nom: B.nom, modele: B.monument, droite: `${e.filter((y) => y.fait).length} / ${e.length}`, c, effet: `${B.dit} ${BATIMENTS[B.monument].nom} : ${minuscule(BATIMENTS[B.monument].effet)}.`, gestes: [ordre('En faire notre but', '', { k: 'bu', n }, raisonBut(monde, joueur, n))] });
  }));
  for (const f of v.butsFaits ?? []) l.push(ligne({ nom: BUTS[f.n].court, modele: BUTS[f.n].monument, droite: `an ${Math.floor(f.tour / 4) + 1}`, ton: 'bien', effet: 'But atteint.' }));
  return l;
}

const PAGES = { village, quartiers, forces: lesForces, voisins: lesVoisins, savoirs, but: notreBut };
/** `ctx` : { monde, joueur, repartition, bandes, sec(type, c) : cette case se voit-elle au sec ? } */
export function panneauTribu(ctx, onglet) {
  const o = PAGES[onglet] ? onglet : 'village';
  const t = ctx.joueur;
  return { titre: t.nom, sous: `${AGES[t.village.age].nom}, ${t.population} personnes`, onglet: o, onglets: ONGLETS.map(([id, nom, image]) => ({ id, nom, image })), lignes: PAGES[o](ctx) };
}
