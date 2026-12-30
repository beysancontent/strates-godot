// relations.js — Jalon 4 : les autres tribus.
// On aperçoit leurs fumées, on envoie des émissaires, on se rencontre ; puis on s'aide, on chasse ensemble,
// on se rassemble et l'on se marie… ou l'on se vole. Chaque tribu se souvient de ce que les autres lui ont fait.
// Une tribu trop nombreuse se scinde ; deux tribus parentes et amies peuvent s'unir.
// Les décisions passent par le conseil (une question par saison) : le joueur répond, les autres suivent leurs anciens.

import { avecVillage } from './village.js';
import { creerAleatoire } from './bruit.js';
import { direction8, SAISONS } from './monde.js';
import { nouvellesRegles, reserveZone } from './survie.js';
import { separer, fusionner } from './tribu.js';

const borne = (x, a, b) => (x < a ? a : x > b ? b : x);
const versLa = (d) => (/^[eo]/.test(d) ? `vers l’${d}` : `vers le ${d}`);
const minuscule = (s) => s.charAt(0).toLowerCase() + s.slice(1);
const la = (t) => `la ${minuscule(t.nom)}`;
const La = (t) => `La ${minuscule(t.nom)}`;

const RUMEUR = 75;          // km : on aperçoit les fumées d'un camp à cette distance (pas à chaque saison)
const CONTACT = 28;         // km : deux camps aussi proches finissent par se croiser
const RIVAUX = 14;          // km : les bandes se disputent le même gibier
const PORTEE = 90;          // km : jusqu'où l'on envoie des émissaires ou des présents
const SCISSION = 58;        // personnes : au-delà, un clan finit par vouloir partir
const MAX_TRIBUS = 9;       // au-delà, les autres tribus ne se divisent plus (la terre est pleine)
const COULEURS_NOUVELLES = [0x9a3f6b, 0x4f7f2f, 0xa0522d, 0x2f5f6f, 0x7a6a3a, 0x5a5a9a, 0x8a3a3a, 0x3a7a7a];
const NOMS_CLANS_NOUVEAUX = ['du Gué', 'de la Source', 'des Cendres', 'du Lichen', 'de la Rosée', 'des Galets', 'du Houx', 'de la Grêle',
  'de l’Écorce', 'du Torrent', 'de la Mousse', 'des Ronces', 'du Givre', 'de la Falaise', 'des Saules', 'du Jonc', 'de l’Ambre', 'de la Brume'];

const distance = (a, b) => Math.hypot(a.position.x - b.position.x, a.position.y - b.position.y);
const caseCamp = (monde, t) => t.position.y * monde.N + t.position.x;
const dirVers = (a, b) => direction8(b.position.x - a.position.x, b.position.y - a.position.y);

// ── État ─────────────────────────────────────────────────────────────────────
export function demarrerRelations(monde) {
  monde.relations = { rng: creerAleatoire(`strates:${monde.graine}:autres`), aFaire: [], voyages: [], change: false };
  for (const t of monde.tribus) equiper(t);
  return monde.relations;
}
function equiper(t) {
  t.relations ??= {};
  t.contacts ??= {};    // id → { connue: tour, rencontree: tour | null, parente: n, vol: { tour, quantite } | null }
  t.souvenirs ??= [];   // { tour, autre, texte, valeur } : ce que les autres nous ont fait
}
const contact = (t, o) => (t.contacts[o.id] ??= { connue: null, rencontree: null, parente: 0, vol: null });
export const confiance = (t, o) => t.relations[o.id ?? o] ?? 0;
function changerConfiance(t, o, d) { t.relations[o.id] = borne(Math.round(confiance(t, o) + d), -100, 100); }
function souvenir(monde, t, o, texte, valeur) {
  t.souvenirs.push({ tour: monde.survie.tour, autre: o.id, texte, valeur });
  if (t.souvenirs.length > 40) t.souvenirs.shift();
}
const rencontree = (t, o) => t.contacts[o.id]?.rencontree != null;
const connue = (t, o) => t.contacts[o.id]?.connue != null;

/** Comment une tribu voit une autre, en un mot. */
export function motRelation(t, o) {
  const c = confiance(t, o);
  const p = t.contacts[o.id]?.parente ?? 0;
  if (!rencontree(t, o)) return connue(t, o) ? 'jamais rencontrée' : 'inconnue';
  if (t.village?.pactes?.[o.id]) return 'alliée';
  if (c <= -50) return 'ennemie';
  if (c <= -15) return 'méfiante';
  if (c < 15) return 'indifférente';
  if (p >= 2 && c >= 40) return 'parente';
  if (c < 40) return 'amicale';
  // Depuis les pactes, « alliée » ne se dit que d'une tribu avec qui l'on en a scellé un.
  if (c < 70) return t.village?.conflits ? 'proche' : 'alliée';
  return 'sœur';
}
/** Les tribus que `t` connaît, de la plus proche à la plus lointaine. */
export function autresConnues(monde, t) {
  return monde.tribus.filter((o) => o !== t && connue(t, o)).sort((a, b) => distance(t, a) - distance(t, b));
}
export function infoRelation(monde, t, o) {
  const c = t.contacts[o.id] ?? {};
  return {
    mot: motRelation(t, o), confiance: confiance(t, o), parente: c.parente ?? 0,
    rencontree: c.rencontree != null, distance: Math.round(distance(t, o)), dir: dirVers(t, o),
    souvenirs: t.souvenirs.filter((s) => s.autre === o.id).slice(-4).reverse(),
    // Ce qu'eux pensent de nous : on le devine à leurs actes, pas au chiffre.
    eux: motRelation(o, t),
  };
}

// ── Les questions du conseil ─────────────────────────────────────────────────
const RITES = new Set(['fete', 'eclaireurs', 'fumoir', 'veillees', 'totem', 'pierres']);
const URGENT = new Set(['rationner', 'loi']);

function qEmissaires(t, o) {
  const cout = Math.max(3, Math.round(t.population * 0.12));
  return {
    type: 'emissaires', autre: o.id, cout, titre: 'Des fumées au loin',
    texte: `On a vu les fumées d’un camp ${versLa(dirVers(t, o))}, à ${Math.round(distance(t, o))} km. Faut-il envoyer deux jeunes, avec des présents, à la rencontre de ces gens ?`,
    reponses: [
      { texte: 'Envoyer des émissaires', detail: `−${cout} rations de présents ; on fera connaissance.` },
      { texte: 'Rester entre nous', detail: 'Rien ne change.' },
    ],
    conseil: t.vivres >= cout + t.population * 0.3 ? 0 : 1,
  };
}
function qRencontre(t, o, rng) {
  const cout = Math.max(3, Math.round(t.population * 0.12));
  const grognons = t.moral < 45 && rng() < 0.4;
  return {
    type: 'rencontre', autre: o.id, cout, titre: `${La(o).replace('La t', 'T')}`,
    texte: `${o.contacts?.[t.id]?.rencontree === o.contacts?.[t.id]?.connue ? 'Des gens' : 'Des émissaires'} de ${la(o)} sont venus jusqu’à nous (${o.population} personnes vivent là-bas). Comment leur répondre ?`,
    reponses: [
      { texte: 'Leur offrir des présents', detail: `−${cout} rations ; ils s’en souviendront.` },
      { texte: 'Les observer de loin', detail: 'Rien ne change.' },
      { texte: 'Les chasser de nos terres', detail: 'Moral +1, mais ils nous en voudront.' },
    ],
    conseil: grognons ? 2 : t.vivres >= cout + t.population * 0.35 ? 0 : 1,
  };
}
function qAide(t, o) {
  const besoin = Math.max(4, Math.round(o.population * 0.7 - o.vivres));
  const don = Math.max(3, Math.min(Math.round(t.vivres * 0.3), besoin));
  return {
    type: 'aide', autre: o.id, don, titre: 'Des voisins qui ont faim',
    texte: `${La(o)} a faim : ses gens viennent demander de quoi passer la saison.`,
    reponses: [
      { texte: `Donner ${don} rations`, detail: 'Moral +2 ; ils s’en souviendront longtemps.' },
      { texte: 'Garder nos vivres', detail: 'Ils nous en voudront un peu.' },
    ],
    conseil: t.vivres - don >= t.population * 0.45 ? 0 : 1,
  };
}
function qChasse(t, o) {
  return {
    type: 'chasse', autre: o.id, titre: 'Une grande chasse',
    texte: `Les chasseurs de ${la(o)} proposent de rabattre le gibier ensemble cette saison.`,
    reponses: [
      { texte: 'Chasser ensemble', detail: '+6 % de récolte pour les deux tribus ; l’amitié grandit.' },
      { texte: 'Chasser seuls', detail: 'Rien ne change.' },
    ],
    conseil: 0,
  };
}
function qRassemblement(t, o) {
  const cout = Math.max(3, Math.round(t.population * 0.15));
  return {
    type: 'rassemblement', autre: o.id, cout, titre: 'Le grand rassemblement',
    texte: `${La(o)} nous invite à camper près d’elle quelques jours : fêtes, échanges de savoirs… et mariages.`,
    reponses: [
      { texte: 'Se rassembler', detail: `−${cout} rations, moral +3 ; des jeunes se marieront, les tribus deviennent parentes.` },
      { texte: 'Rester entre nous', detail: 'Ils seront un peu déçus.' },
    ],
    conseil: t.vivres >= cout + t.population * 0.3 ? 0 : 1,
  };
}
function qUnion(t, o) {
  const grande = t.population >= o.population ? t : o;
  return {
    type: 'union', autre: o.id, titre: 'Ne faire qu’une tribu',
    texte: `${La(o)} et nous sommes parents, et amis de longue date. Les anciens des deux tribus parlent de s’unir : ${grande === t ? 'ils nous rejoindraient' : `nous rejoindrions ${la(o)}`}.`,
    reponses: [
      { texte: 'S’unir', detail: `Une seule tribu de ${t.population + o.population} personnes, avec les coutumes des deux.` },
      { texte: 'Rester deux tribus', detail: 'Rien ne change.' },
    ],
    conseil: Math.min(t.population, o.population) < 22 ? 0 : 1,
  };
}
function qScission(t, k, indice) {
  const reponses = [
    { texte: 'Les laisser partir en paix', detail: 'Le clan fonde sa propre tribu, sœur de la nôtre.' },
    { texte: 'Les retenir', detail: 'Moral −3 ; le clan reste, mais la question reviendra.' },
  ];
  if (t.joueur) reponses.push({ texte: 'Partir avec eux', detail: 'Tu suis le clan qui s’en va : c’est lui que tu guideras.' });
  return {
    type: 'scission', clan: indice, titre: `Le clan ${k.nom} veut partir`,
    texte: t.population >= SCISSION
      ? `La tribu compte ${t.population} personnes : le gibier ne suffit plus autour d’un seul camp. Le clan ${k.nom} veut fonder le sien plus loin.`
      : `Le clan ${k.nom} ne se sent plus chez lui et parle de s’en aller.`,
    reponses,
    conseil: 0,
  };
}
function qVengeance(t, o, vol) {
  return {
    type: 'vengeance', autre: o.id, titre: 'Les voleurs',
    texte: `${La(o)} nous a pris ${vol.quantite} rations. Que faire ?`,
    reponses: [
      { texte: 'Exiger réparation', detail: 'On ira réclamer notre dû ; ils nous en voudront.' },
      { texte: 'Pardonner', detail: 'Moral −2, mais la paix revient.' },
    ],
    conseil: t.population >= o.population * 0.8 ? 0 : 1,
  };
}

/** Au début de la saison : une affaire avec les voisins peut prendre la place de la question du conseil. */
export function preparerRelations(monde, saison) {
  const rng = monde.relations.rng;
  const tour = monde.survie.tour;
  for (const t of monde.tribus) {
    if (t.disparue) continue;
    equiper(t);
    if (t.question && URGENT.has(t.question.type)) continue;
    const depuis = (type) => tour - (t.memoire.questions[type] ?? -99);
    const vivantes = monde.tribus.filter((o) => o !== t && !o.disparue);
    let q = null;
    // 1. Ceux qui nous ont volés.
    const voleur = vivantes.find((o) => t.contacts[o.id]?.vol && tour - t.contacts[o.id].vol.tour <= 2);
    if (voleur) { q = qVengeance(t, voleur, t.contacts[voleur.id].vol); t.contacts[voleur.id].vol = null; }
    // 2. Une rencontre.
    if (!q && t.nouvelleRencontre) {
      const o = vivantes.find((x) => x.id === t.nouvelleRencontre);
      if (o) q = qRencontre(t, o, rng);
    }
    t.nouvelleRencontre = null;
    // 3. Un clan qui veut partir.
    const pleine = !t.joueur && monde.tribus.filter((x) => !x.disparue).length >= MAX_TRIBUS;
    if (!q && !pleine && t.clans.length >= 2 && depuis('scission') >= 8) {
      let pire = -1;
      t.clans.forEach((k, n) => { if (pire < 0 || k.humeur < t.clans[pire].humeur) pire = n; });
      const mecontent = t.clans[pire].humeur < 18 && t.population >= 28;
      if (t.population >= SCISSION || mecontent) {
        // Le plus mécontent part, ou, dans une tribu trop nombreuse, le clan le plus porté au voyage.
        const voyageur = t.clans.findIndex((k) => k.penchant === 'voyage');
        q = qScission(t, t.clans[mecontent ? pire : voyageur >= 0 ? voyageur : pire], mecontent ? pire : voyageur >= 0 ? voyageur : pire);
      }
    }
    const remplacable = !t.question || RITES.has(t.question.type);
    if (!q && remplacable) {
      const amies = vivantes.filter((o) => rencontree(t, o) && distance(t, o) <= PORTEE);
      // 4. Des voisins affamés.
      const affamee = amies.find((o) => (o.bilans.at(-1)?.manque ?? 0) > 0.05 && o.vivres < o.population * 0.25 && confiance(t, o) > -30);
      if (affamee && t.vivres >= t.population * 0.6 && depuis('aide') >= 2) q = qAide(t, affamee);
      // 5. Deux tribus parentes et amies.
      const parente = amies.find((o) => (t.contacts[o.id]?.parente ?? 0) >= 2 && confiance(t, o) >= 60 && confiance(o, t) >= 60 && distance(t, o) <= 60);
      if (!q && parente && depuis('union') >= 8 && Math.min(t.population, parente.population) < 30) q = qUnion(t, parente);
      // 6. L'été, le grand rassemblement.
      const invitee = amies.find((o) => confiance(t, o) >= 20 && distance(t, o) <= 60);
      if (!q && saison === 1 && invitee && depuis('rassemblement') >= 8) q = qRassemblement(t, invitee);
      // 7. Une chasse commune au printemps ou à l'automne.
      const chasseurs = amies.find((o) => confiance(t, o) >= 5 && distance(t, o) <= 45);
      if (!q && (saison === 0 || saison === 2) && chasseurs && depuis('chasse') >= 3 && rng() < 0.5) q = qChasse(t, chasseurs);
      // 8. Des fumées au loin : on peut aller voir.
      const lointaine = vivantes.find((o) => connue(t, o) && !rencontree(t, o) && distance(t, o) <= PORTEE + 20);
      if (!q && lointaine && depuis('emissaires') >= 4) q = qEmissaires(t, lointaine);
    }
    if (q) t.question = q;
  }
}

/** Ce qu'une réponse aux voisins change pour la saison (pour les prévisions et la survie). */
export function effetsRelations(q, k, e) {
  if (!q || k == null) return e;
  if (q.type === 'emissaires' && k === 0) { e.cout += q.cout; e.effort *= 0.98; }
  else if (q.type === 'rencontre' && k === 0) e.cout += q.cout;
  else if (q.type === 'aide' && k === 0) e.cout += q.don;
  else if (q.type === 'chasse' && k === 0) e.effort *= 1.06;
  else if (q.type === 'rassemblement' && k === 0) { e.cout += q.cout; e.effort *= 0.97; }
  else if (q.type === 'scission' && k === 1) e.effort *= 0.98;
  return e;
}
const SYMETRIQUES = new Set(['rassemblement', 'chasse', 'union']);
export const TYPES_RELATIONS = new Set(['emissaires', 'rencontre', 'aide', 'chasse', 'rassemblement', 'union', 'scission', 'vengeance']);

function rencontrer(monde, a, b) {
  const tour = monde.survie.tour;
  for (const [x, y] of [[a, b], [b, a]]) {
    const c = contact(x, y);
    c.connue ??= tour;
    c.rencontree ??= tour;
  }
}
const voyage = (monde, de, vers, role, retour = true) => monde.relations.voyages.push({ de: de.id, vers: vers.id, role, retour });

/** Juste avant la saison : on applique les réponses qui touchent les voisins. */
export function avantRelations(monde) {
  const rel = monde.relations;
  rel.aFaire = [];
  rel.voyages = [];
  rel.change = false;
  const parId = new Map(monde.tribus.map((t) => [t.id, t]));
  const faits = new Set();
  for (const t of monde.tribus) {
    const sa = t.saison;
    const q = sa?.question;
    if (t.disparue || !q || !TYPES_RELATIONS.has(q.type)) continue;
    const k = sa.reponse;
    const o = parId.get(q.autre);
    if (q.type !== 'scission' && (!o || o.disparue)) continue;
    // Deux tribus qui s'invitent l'une l'autre la même saison ne font qu'un seul rassemblement (ou une seule chasse).
    if (o && SYMETRIQUES.has(q.type)) {
      const cle = `${q.type}:${[t.id, o.id].sort().join(':')}`;
      if (faits.has(cle)) continue;
      if (k === 0) faits.add(cle);
    }
    const payer = (n) => { const p = Math.min(t.vivres, n); t.vivres -= p; return p; };
    switch (q.type) {
      case 'emissaires':
        if (k !== 0) break;
        payer(q.cout);
        // Ceux qui reçoivent les émissaires devront décider, la saison prochaine, comment répondre.
        if (!rencontree(o, t)) o.nouvelleRencontre = t.id;
        rencontrer(monde, t, o);
        changerConfiance(o, t, 15);
        changerConfiance(t, o, 5);
        souvenir(monde, o, t, `Leurs émissaires sont venus avec des présents.`, 15);
        sa.evenements.push({ genre: 'autres', texte: `Nos émissaires ont trouvé ${la(o)}, ${versLa(dirVers(t, o))}. Ils ont été bien reçus.` });
        note(monde, o, { genre: 'autres', texte: `Des émissaires de ${la(t)} sont venus, avec des présents.` });
        voyage(monde, t, o, 'eclaireur');
        break;
      case 'rencontre':
        if (k === 0) {
          payer(q.cout);
          changerConfiance(o, t, 15);
          changerConfiance(t, o, 5);
          souvenir(monde, o, t, 'Ils nous ont reçus avec des présents.', 15);
          sa.evenements.push({ genre: 'autres', texte: `${La(o)} a reçu nos présents.` });
          voyage(monde, t, o, 'ancien');
        } else if (k === 2) {
          changerConfiance(o, t, -25);
          changerConfiance(t, o, -10);
          souvenir(monde, o, t, 'Ils nous ont chassés de leurs terres.', -25);
          sa.moral.push({ texte: 'Nos terres défendues', valeur: 1 });
          sa.evenements.push({ genre: 'autres', texte: `Nous avons chassé les gens de ${la(o)}.` });
        }
        break;
      case 'aide':
        if (k === 0) {
          const don = payer(q.don);
          o.vivres += don;
          changerConfiance(o, t, 25);
          changerConfiance(t, o, 5);
          souvenir(monde, o, t, `Ils nous ont donné ${Math.round(don)} rations quand nous avions faim.`, 25);
          sa.moral.push({ texte: 'La main tendue', valeur: 2 });
          sa.evenements.push({ genre: 'autres', texte: `Nous avons donné ${Math.round(don)} rations à ${la(o)}.` });
          note(monde, o, { genre: 'autres', texte: `${La(t)} nous a donné ${Math.round(don)} rations.` });
          voyage(monde, t, o, 'cueilleur');
        } else {
          changerConfiance(o, t, -8);
          souvenir(monde, o, t, 'Ils nous ont refusé leur aide quand nous avions faim.', -8);
        }
        break;
      case 'chasse':
        if (k !== 0) break;
        changerConfiance(o, t, 8);
        changerConfiance(t, o, 8);
        if (o.saison) o.saison.effort *= 1.06;
        souvenir(monde, o, t, 'Nous avons chassé ensemble.', 8);
        sa.evenements.push({ genre: 'autres', texte: `Nos chasseurs ont rabattu le gibier avec ceux de ${la(o)}.` });
        note(monde, o, { genre: 'autres', texte: `Nos chasseurs ont chassé avec ceux de ${la(t)}.` });
        voyage(monde, t, o, 'chasseur', false);
        break;
      case 'rassemblement': {
        if (k !== 0) { changerConfiance(o, t, -3); break; }
        payer(q.cout);
        changerConfiance(o, t, 10);
        changerConfiance(t, o, 10);
        contact(t, o).parente += 1;
        contact(o, t).parente += 1;
        // On échange des savoirs : les coutumes des uns s'apprennent chez les autres.
        for (const [x, y] of [[t, o], [o, t]]) {
          for (const [id, s] of Object.entries(y.coutumes)) if (s >= 25) x.coutumes[id] = Math.min(100, (x.coutumes[id] ?? 0) + 6);
        }
        sa.moral.push({ texte: 'Le grand rassemblement', valeur: 3 });
        souvenir(monde, o, t, 'Nous nous sommes rassemblés ; des jeunes se sont mariés.', 10);
        sa.evenements.push({ genre: 'autres', texte: `Grand rassemblement avec ${la(o)} : on a dansé, échangé des savoirs, et des jeunes se sont mariés.` });
        note(monde, o, { genre: 'autres', texte: `${La(t)} est venue se rassembler avec nous : des jeunes se sont mariés.` });
        voyage(monde, t, o, 'enfant');
        voyage(monde, o, t, 'enfant');
        break;
      }
      case 'union':
        if (k === 0) rel.aFaire.push({ type: 'union', a: t.id, b: o.id });
        else changerConfiance(o, t, -5);
        break;
      case 'scission':
        if (k === 1) {
          const clan = t.clans[q.clan];
          if (clan) clan.humeur = borne(clan.humeur + 15, 0, 100);
          sa.moral.push({ texte: 'Les familles retenues', valeur: -3 });
        } else rel.aFaire.push({ type: 'scission', t: t.id, clan: q.clan, suivre: k === 2 });
        break;
      case 'vengeance':
        if (k === 0) {
          const vol = q.texte.match(/(\d+) rations/);
          const rendu = Math.min(o.vivres, Math.round((vol ? Number(vol[1]) : 10) * 0.5));
          o.vivres -= rendu;
          t.vivres += rendu;
          changerConfiance(o, t, -10);
          souvenir(monde, o, t, 'Ils sont venus réclamer leur dû.', -10);
          sa.moral.push({ texte: 'Justice rendue', valeur: 2 });
          sa.evenements.push({ genre: 'autres', texte: rendu > 0 ? `${La(o)} nous a rendu ${rendu} rations.` : `${La(o)} n’avait plus rien à rendre.` });
          voyage(monde, t, o, 'chasseur');
        } else {
          changerConfiance(o, t, 12);
          changerConfiance(t, o, 5);
          sa.moral.push({ texte: 'Le pardon', valeur: -2 });
        }
        break;
      default: break;
    }
  }
}

/** Un fait pour une autre tribu que celle qui décide : il ira dans son bilan, après la saison. */
function note(monde, t, e) {
  if (t.saison) t.saison.evenements.push(e);
  else (t.notesRelations ??= []).push(e);
}
/** Après la saison (quand le bilan existe déjà). */
function noteApres(monde, t, b, e) {
  if (b?.culture) b.culture.evenements.push(e);
  const tour = monde.survie.tour - 1;
  t.journal.push({ tour, quand: `${SAISONS[tour % 4]}, an ${Math.floor(tour / 4) + 1}`, texte: e.texte, type: 'autres' });
}

/** Après la saison : on s'aperçoit, on se croise, on se vole ; les clans partent, les tribus s'unissent. */
export function apresRelations(monde, saison, bilans) {
  const rel = monde.relations;
  const rng = rel.rng;
  const tour = monde.survie.tour;
  const bilanDe = new Map(bilans.map((b) => [b.tribu.id, b]));
  const vivantes = () => monde.tribus.filter((t) => !t.disparue);

  // 1. Unions et scissions décidées au conseil.
  for (const f of rel.aFaire) {
    if (f.type === 'union') {
      const a = monde.tribus.find((x) => x.id === f.a);
      const b = monde.tribus.find((x) => x.id === f.b);
      if (!a || !b || a.disparue || b.disparue) continue;
      // Le village du joueur accueille l'autre tribu, même plus nombreuse : on ne déplace pas des huttes.
      const chezNous = avecVillage(monde) ? [a, b].find((x) => x.joueur) : null;
      const [grande, petite] = chezNous ? [chezNous, chezNous === a ? b : a] : a.population >= b.population ? [a, b] : [b, a];
      unir(monde, grande, petite);
      if (nouvellesRegles(monde)) grande.memoire.questions.scission = tour; // on ne se sépare pas au lendemain d'une union
      for (const t of [grande, petite]) noteApres(monde, t, bilanDe.get(t.id), { genre: 'autres', grande: true, texte: `${La(petite)} a rejoint ${la(grande)} : les deux tribus n’en font plus qu’une, de ${grande.population} personnes.` });
      rel.change = true;
    } else if (f.type === 'scission') {
      const t = monde.tribus.find((x) => x.id === f.t);
      if (!t || t.disparue || !t.clans[f.clan] || t.population < 12) continue;
      const nouvelle = scinder(monde, t, f.clan, f.suivre);
      if (!nouvelle) continue;
      const texte = f.suivre
        ? `Tu as suivi le clan qui part : il fonde ${la(nouvelle)}, ${versLa(dirVers(t, nouvelle))}. ${La(t)} reste une tribu sœur.`
        : `Le clan est parti fonder ${la(nouvelle)}, ${versLa(dirVers(t, nouvelle))}, à ${Math.round(distance(t, nouvelle))} km. Une tribu sœur.`;
      noteApres(monde, t, bilanDe.get(t.id), { genre: 'autres', grande: true, texte });
      if (f.suivre) {
        (nouvelle.notesRelations ??= []).push({ genre: 'autres', texte });
        // Le bilan de la saison reste celui de la tribu que le joueur guidait : on le rattache à la nouvelle.
        const b = bilanDe.get(t.id);
        if (b) b.suivie = nouvelle;
      }
      voyage(monde, t, nouvelle, 'eclaireur', false);
      rel.change = true;
    }
  }

  // 2. Les vols : une tribu affamée et rancunière pille les réserves d'un voisin.
  // Depuis conflits.js, plus de vol sans prévenir : ce sont des bandes que l'on voit venir.
  const annonces = monde.differends != null;
  for (const t of vivantes()) {
    if (t.joueur || annonces) continue;
    const b = bilanDe.get(t.id);
    if (!b || b.manque < 0.15) continue;
    const cible = vivantes().find((o) => o !== t && rencontree(t, o) && confiance(t, o) <= -15 && distance(t, o) <= 45 && o.vivres >= 8);
    if (!cible || rng() >= 0.5) continue;
    const pris = Math.round(Math.min(cible.vivres * 0.3, t.population * 0.6));
    cible.vivres -= pris;
    t.vivres += pris;
    contact(cible, t).vol = { tour, quantite: pris };
    changerConfiance(cible, t, -30);
    changerConfiance(t, cible, -5);
    souvenir(monde, cible, t, `Ils nous ont volé ${pris} rations.`, -30);
    noteApres(monde, cible, bilanDe.get(cible.id), { genre: 'perte', texte: `Des gens de ${la(t)} ont pillé nos réserves : ${pris} rations volées.` });
    voyage(monde, t, cible, 'chasseur');
  }

  // 3. On s'aperçoit et l'on se croise.
  const T = vivantes();
  for (const t of T) {
    for (const o of T) {
      if (o === t) continue;
      const d = distance(t, o);
      const c = contact(t, o);
      if (c.connue == null) {
        const vu = t.connu?.[caseCamp(monde, o)];
        if (vu || (d <= RUMEUR && rng() < 0.22)) {
          c.connue = tour;
          noteApres(monde, t, bilanDe.get(t.id), { genre: 'decouverte', texte: vu ? `On a vu le camp de ${la(o)}, ${versLa(dirVers(t, o))}.` : `Des fumées au loin, ${versLa(dirVers(t, o))} : une autre tribu vit par là.` });
        }
      }
      if (c.rencontree == null && d <= CONTACT && t.id < o.id) {
        rencontrer(monde, t, o);
        t.nouvelleRencontre = o.id;
        o.nouvelleRencontre = t.id;
        for (const [x, y] of [[t, o], [o, t]]) noteApres(monde, x, bilanDe.get(x.id), { genre: 'autres', texte: `Nos bandes ont croisé des gens de ${la(y)}.` });
      }
      // Trop près : on se dispute le gibier, sauf entre parents.
      if (d <= RIVAUX && rencontree(t, o) && (c.parente ?? 0) < 1) changerConfiance(t, o, -2);
      // Le temps adoucit tout.
      if (t.relations[o.id]) t.relations[o.id] = Math.round(t.relations[o.id] * 0.98);
    }
    // Ce que d'autres ont fait pour elle pendant la saison, si elle n'avait pas de bilan ouvert.
    if (t.notesRelations?.length) {
      for (const e of t.notesRelations) noteApres(monde, t, bilanDe.get(t.id), e);
      t.notesRelations = [];
    }
  }
}

/** Deux tribus n'en font plus qu'une : la petite rejoint la grande, qui garde son camp et son nom. */
export function unir(monde, grande, petite) {
  const f = fusionner(grande, petite);
  const pop = grande.population + petite.population;
  grande.moral = Math.round((grande.moral * grande.population + petite.moral * petite.population) / pop);
  grande.population = pop;
  grande.vivres += petite.vivres;
  grande.clans = f.clans;
  grande.coutumes = f.coutumes;
  grande.niveaux = f.niveaux;
  grande.lois = f.lois;
  grande.lieux = f.lieux;
  grande.savoirs = f.savoirs;
  for (let c = 0; c < grande.connu.length; c++) grande.connu[c] |= petite.connu[c];
  for (const [id, c] of Object.entries(petite.contacts)) {
    if (id === grande.id) continue;
    const g = contact(grande, { id });
    g.connue ??= c.connue;
    g.rencontree ??= c.rencontree;
    g.parente = Math.max(g.parente, c.parente);
    grande.relations[id] = Math.round(((grande.relations[id] ?? 0) + (petite.relations[id] ?? 0)) / 2);
  }
  delete grande.relations[petite.id];
  if (grande.gens && petite.gens) grande.gens.chefs.push(...petite.gens.chefs);
  if (petite.joueur) { petite.joueur = false; grande.joueur = true; }
  if (petite.village && grande.village) {
    // Leurs maisons deviennent les nôtres ; les plus lointaines attendent qu'un ponton les rouvre.
    grande.village.bois += petite.village.bois;
    grande.village.pierre += petite.village.pierre;
    grande.village.batiments.push(...petite.village.batiments);
    for (const [x, n] of Object.entries(petite.village.biens ?? {})) (grande.village.biens ??= {})[x] = (grande.village.biens[x] ?? 0) + n;
    petite.village = null;
  }
  petite.disparue = true;
  petite.unie = grande.id;
  petite.population = 0;
}

/** Un clan s'en va fonder sa propre tribu, un peu plus loin. */
function scinder(monde, t, indice, suivre) {
  const clan = t.clans[indice];
  const part = borne(clan.poids, 0.25, 0.5);
  const c = placeNouvelle(monde, t);
  if (c < 0) return null;
  const n = monde.tribus.length;
  // Le nouveau peuple prend le nom du clan, sauf s'il est déjà porté par une autre tribu.
  const noms = new Set(monde.tribus.map((x) => x.nom));
  const nomClanLibre = [clan.nom, ...NOMS_CLANS_NOUVEAUX].find((x) => !noms.has(`Tribu ${x}`)) ?? `${clan.nom} ${n}`;
  const { restante, partante } = separer(t, part, {
    id: `t${n}`, nom: `Tribu ${nomClanLibre}`, totem: nomClanLibre.replace(/^(du |de la |de l’|des )/, ''),
    couleur: COULEURS_NOUVELLES[(n - 4 + COULEURS_NOUVELLES.length * 4) % COULEURS_NOUVELLES.length],
    x: c % monde.N, y: (c / monde.N) | 0, paisible: clan.humeur >= 18,
  });
  // La tribu restante garde l'objet d'origine (le monde, l'interface et le rendu y tiennent).
  t.population = restante.population;
  t.relations = restante.relations;
  const vivres = Math.round(t.vivres * part);
  t.vivres -= vivres;
  t.clans = t.clans.filter((k) => k !== clan);
  const reste = t.clans.reduce((s, k) => s + k.poids, 0) || 1;
  for (const k of t.clans) k.poids /= reste;
  if (t.gens) t.gens.chefs.splice(indice, 1);

  const p = partante;
  equiper(p);
  p.vivres = vivres;
  p.moral = t.moral;
  p.disparue = false;
  p.repartition = { ...t.repartition };
  p.connu = t.connu.slice();
  p.bilans = [];
  const pris = new Set([...t.clans, clan].map((k) => k.nom));
  const autre = NOMS_CLANS_NOUVEAUX.find((x) => !pris.has(x) && x !== nomClanLibre) ?? 'du Gué';
  p.clans = [{ ...clan, poids: 0.6, humeur: 65 }, { nom: autre, penchant: t.clans[0]?.penchant ?? 'foyer', poids: 0.4, humeur: 60 }];
  p.temperament = { ...t.temperament };
  p.memoire = { nes: { ...t.memoire.nes }, traditions: {}, questions: { scission: monde.survie.tour }, lieuxProposes: [...t.memoire.lieuxProposes], morts: 0 };
  p.immobile = 0;
  p.tropical = t.tropical;
  p.question = null;
  p.auto = [];
  p.saison = null;
  p.lieux = [];
  p.lois = [];
  // Elle connaît les mêmes tribus que sa mère, et sa mère est sa parente.
  for (const [id, x] of Object.entries(t.contacts)) { p.contacts[id] = { ...x, vol: null }; p.relations[id] = Math.round((t.relations[id] ?? 0) * 0.8); }
  p.relations[t.id] = partante.relations[t.id];
  p.contacts[t.id] = { connue: monde.survie.tour, rencontree: monde.survie.tour, parente: 3, vol: null };
  t.contacts[p.id] = { connue: monde.survie.tour, rencontree: monde.survie.tour, parente: 3, vol: null };
  t.memoire.questions.scission = monde.survie.tour;
  if (suivre && t.joueur) { t.joueur = false; p.joueur = true; }
  monde.tribus.push(p);
  return p;
}

/** Où un clan qui part plante son camp : sur la terre ferme, à 10–16 km, là où la nature est la plus riche. */
function placeNouvelle(monde, t) {
  const { N } = monde;
  let meilleur = -1;
  let valeur = -1;
  const saison = monde.survie.tour % 4;
  for (const r of [12, 16, 10]) {
    for (let k = 0; k < 16; k++) {
      const a = (k / 16) * Math.PI * 2;
      const x = Math.round(t.position.x + Math.cos(a) * r);
      const y = Math.round(t.position.y + Math.sin(a) * r);
      if (x < 3 || y < 3 || x >= N - 3 || y >= N - 3) continue;
      const c = y * N + x;
      if (monde.ocean[c] || monde.lacId[c] >= 0 || monde.riviere[c]) continue;
      if (monde.tribus.some((o) => !o.disparue && Math.hypot(o.position.x - x, o.position.y - y) < 8)) continue;
      const z = reserveZone(monde, monde.survie, c, saison);
      const v = z.chasse + z.cueillette + z.peche;
      if (v > valeur) { valeur = v; meilleur = c; }
    }
    if (meilleur >= 0) break;
  }
  return meilleur;
}
