// tribu.js — Le modèle commun à toutes les tribus, y compris celle du joueur.
// Fusionner, se séparer ou changer de groupe suivi ne sont que des opérations
// sur ce modèle : aucune tribu n'a de statut particulier dans les données.

let suivant = 1;

/** Crée une tribu. `x` et `y` sont les coordonnées de son camp (en cases). */
export function creerTribu({ id, nom, totem, couleur = 0xb4462b, x, y, population = 25, joueur = false, lignee = [] }) {
  return {
    id: id ?? `tribu-${suivant++}`,
    nom,
    totem,
    couleur,
    joueur,
    position: { x, y },
    population,
    clans: [],      // les familles qui la composent : { nom, penchant, poids, humeur }
    coutumes: {},   // id d'une coutume → solidité (0 à 100) ; voir culture.js
    niveaux: {},    // id d'une coutume → 0 habitude, 1 coutume, 2 tradition, 3 loi
    lois: [],       // { id, tour } : les traditions devenues lois par un vote des clans
    lieux: [],      // monuments de la tribu : pierres levées, tombes, lieux néfastes, pierres de loi
    savoirs: [],    // découvertes portées par les anciens
    relations: {},  // jalon 4 : id d'une autre tribu → confiance (-100 à 100)
    lignee,         // ids des tribus dont celle-ci descend (arbre des peuples)
    journal: [],    // événements marquants
  };
}

/** Réunit deux tribus en une seule. La première donne son camp et, par défaut, son nom. */
export function fusionner(a, b, { id, nom = a.nom, totem = a.totem, couleur = a.couleur } = {}) {
  const total = a.population + b.population || 1;

  // Les coutumes partagées se renforcent, les autres sont pondérées par la population.
  const coutumes = {};
  for (const cle of new Set([...Object.keys(a.coutumes), ...Object.keys(b.coutumes)])) {
    const sa = a.coutumes[cle] ?? 0;
    const sb = b.coutumes[cle] ?? 0;
    let solidite = (sa * a.population + sb * b.population) / total;
    if (cle in a.coutumes && cle in b.coutumes) solidite = Math.min(100, solidite + 10);
    coutumes[cle] = solidite;
  }

  const relations = {};
  for (const cle of new Set([...Object.keys(a.relations), ...Object.keys(b.relations)])) {
    if (cle === a.id || cle === b.id) continue;
    relations[cle] = ((a.relations[cle] ?? 0) + (b.relations[cle] ?? 0)) / 2;
  }

  // Une tradition de l'un reste au moins une coutume de la tribu réunie ; les lois des deux sont gardées.
  const niveaux = {};
  for (const cle of new Set([...Object.keys(a.niveaux ?? {}), ...Object.keys(b.niveaux ?? {})])) {
    niveaux[cle] = Math.max(Math.min(2, a.niveaux?.[cle] ?? 0), Math.min(2, b.niveaux?.[cle] ?? 0));
  }
  const lois = [...(a.lois ?? [])];
  for (const l of b.lois ?? []) if (!lois.some((x) => x.id === l.id)) lois.push({ ...l });
  for (const l of lois) niveaux[l.id] = 3;

  const fusion = creerTribu({
    id, nom, totem, couleur,
    x: a.position.x, y: a.position.y,
    population: a.population + b.population,
    joueur: a.joueur || b.joueur,
    lignee: [a.id, b.id],
  });
  fusion.clans = [...a.clans.map((c) => ({ ...c })), ...b.clans.map((c) => ({ ...c, origine: b.id }))];
  fusion.coutumes = coutumes;
  fusion.niveaux = niveaux;
  fusion.lois = lois;
  fusion.lieux = [...(a.lieux ?? []), ...(b.lieux ?? [])];
  fusion.savoirs = [...new Set([...a.savoirs, ...b.savoirs])];
  fusion.relations = relations;
  return fusion;
}

/**
 * Sépare une partie de la tribu (`part` entre 0 et 1).
 * Le groupe qui part emporte ses coutumes et ses anciens, donc une partie du savoir.
 * Renvoie { restante, partante }.
 */
export function separer(tribu, part, { id, nom, totem = tribu.totem, couleur = tribu.couleur, x, y, paisible = true } = {}) {
  const partants = Math.max(1, Math.min(tribu.population - 1, Math.round(tribu.population * part)));
  const restante = { ...tribu, population: tribu.population - partants, relations: { ...tribu.relations } };
  const partante = creerTribu({
    id, nom, totem, couleur,
    x: x ?? tribu.position.x,
    y: y ?? tribu.position.y,
    population: partants,
    lignee: [tribu.id],
  });
  partante.coutumes = Object.fromEntries(Object.entries(tribu.coutumes).map(([cle, s]) => [cle, s * 0.9]));
  // Le groupe qui part garde le souvenir des coutumes, pas les lois : il devra les voter à nouveau.
  partante.niveaux = Object.fromEntries(Object.entries(tribu.niveaux ?? {}).map(([cle, n]) => [cle, Math.min(n, 2)]));
  partante.savoirs = [...tribu.savoirs];

  const lien = paisible ? 40 : -40; // tribu sœur ou tribu rancunière
  restante.relations[partante.id] = lien;
  partante.relations[tribu.id] = lien;
  return { restante, partante };
}

/** Le joueur choisit de suivre un autre groupe : seul le drapeau `joueur` change de main. */
export function changerDeGroupe(ancienne, nouvelle) {
  return { ancienne: { ...ancienne, joueur: false }, nouvelle: { ...nouvelle, joueur: true } };
}
