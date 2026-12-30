// histoire.js — La mémoire du monde : combien étaient les gens de chaque tribu, saison après saison, et ce qui leur est arrivé.
// On ne fait que noter : rien ici ne change une règle. Au chargement, la partie est rejouée, et l'histoire s'écrit de nouveau.
//
// `monde.histoire.vies` : une vie par tribu { id, debut, fin, de, vers, gens: [population par saison], ages: [[saison, âge]] }.
// `monde.histoire.faits` : { tour, genre, a, b } avec a et b des ids de tribus.
//   scission (a naît de b), union (a rejoint b), fin, age (n), maison, pacte, rupture, raid (a chez b ; `pris` ou non), but (a atteint le grand but n),
//   tribut (b se soumet à a), revolte (a contre b), conquete (a est prise par b).

const creer = (monde) => (monde.histoire ??= { vies: new Map(), faits: [], pactes: new Set() });

/** Un fait que l'on ne devine pas en regardant les tribus. */
export function noterFait(monde, fait) {
  creer(monde).faits.push({ tour: monde.survie.tour, ...fait });
}

/** À la fin de chaque saison (et une fois au début), on compte tout le monde. */
export function noterSaison(monde) {
  const h = creer(monde);
  const tour = monde.survie.tour;
  const noter = (genre, a, plus) => h.faits.push({ tour, genre, a: a.id, ...plus });
  for (const t of monde.tribus) {
    let v = h.vies.get(t.id);
    if (!v) {
      if (t.disparue) continue;
      v = { id: t.id, debut: tour, fin: null, de: tour > 0 ? t.lignee?.[0] ?? null : null, vers: null, gens: [], ages: [], maison: null };
      h.vies.set(t.id, v);
      if (v.de != null) noter('scission', t, { b: v.de });
    }
    if (v.fin != null) continue;
    if (t.disparue) {
      v.fin = tour;
      v.vers = t.unie ?? null;
      noter(v.vers != null ? (t.prise ? 'conquete' : 'union') : 'fin', t, v.vers != null ? { b: v.vers } : {});
      continue;
    }
    v.gens[tour - v.debut] = t.population;
    const age = t.village?.age ?? 0;
    if (age > (v.ages.at(-1)?.[1] ?? 0)) {
      v.ages.push([tour, age]);
      noter('age', t, { n: age });
    }
    if (t.village?.fini != null && v.maison == null) { v.maison = tour; noter('maison', t); }
  }
  // Les pactes : ceux qui n'y étaient pas, et ceux qui n'y sont plus.
  const pactes = new Set();
  for (const t of monde.tribus) {
    if (t.disparue) continue;
    for (const id of Object.keys(t.village?.pactes ?? {})) if (monde.tribus.some((o) => o.id === id && !o.disparue)) pactes.add([t.id, id].sort().join(' '));
  }
  const vivante = (id) => h.vies.get(id)?.fin == null;
  for (const p of pactes) if (!h.pactes.has(p)) { const [a, b] = p.split(' '); h.faits.push({ tour, genre: 'pacte', a, b }); }
  for (const p of h.pactes) if (!pactes.has(p)) { const [a, b] = p.split(' '); if (vivante(a) && vivante(b)) h.faits.push({ tour, genre: 'rupture', a, b }); }
  h.pactes = pactes;
}

/** Combien étaient-ils à la saison `tour` ? (0 si la tribu n'était pas là) */
export const gensA = (v, tour) => v.gens[tour - v.debut] ?? 0;
/** L'âge de son village à la saison `tour`. */
export const ageA = (v, tour) => v.ages.reduce((a, [q, n]) => (q <= tour ? n : a), 0);
