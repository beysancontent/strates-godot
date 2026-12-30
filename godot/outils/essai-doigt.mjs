// essai-doigt.mjs — Joue la version Godot au doigt, sur un écran de téléphone, puis compare la partie avec les règles.
//   node godot/outils/essai-doigt.mjs gestes|carte|saisons [dossier des photos, ou - pour aller plus vite] [graine]      (après outils/exporter.mjs)
// Trois parts, à lancer deux par deux : chacune ouvre sa page et prend moins d'une minute.
import { createServer } from 'node:http';
import { createReadStream, existsSync, mkdirSync, statSync } from 'node:fs';
import { extname, join } from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const { chromium } = createRequire('/')('playwright');
const partie = process.argv[2] ?? 'gestes';
const photos = process.argv[3] === '-' ? '' : process.argv[3];
const graine = Number(process.argv[4] ?? 123456);
if (photos) mkdirSync(photos, { recursive: true });
const RACINE = fileURLToPath(new URL('../export', import.meta.url));
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.wasm': 'application/wasm', '.png': 'image/png' };
const serveur = createServer((q, r) => {
  const f = join(RACINE, decodeURIComponent(new URL(q.url, 'http://x').pathname).replace(/\/$/, '/index.html'));
  if (!f.startsWith(RACINE) || !existsSync(f) || !statSync(f).isFile()) { r.writeHead(404).end(); return; }
  r.writeHead(200, { 'content-type': TYPES[extname(f)] ?? 'application/octet-stream' });
  createReadStream(f).pipe(r);
});
await new Promise((r) => { serveur.listen(0, '127.0.0.1', r); });
const nav = await chromium.launch();
const ctx = await nav.newContext({ viewport: { width: 375, height: 740 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
const p = await ctx.newPage();
const erreurs = [];
p.on('console', (m) => { if (m.type() === 'error' || /SCRIPT ERROR|USER ERROR/.test(m.text())) erreurs.push(m.text().slice(0, 300)); });
p.on('pageerror', (e) => erreurs.push(String(e).slice(0, 300)));
const echecs = [];
const dire = (ok, t) => { console.log(`${ok ? 'bon ' : 'RATÉ'} ${t}`); if (!ok) echecs.push(t); };
const pause = (ms) => new Promise((r) => { setTimeout(r, ms); });
const photo = async (n) => { if (photos) await p.screenshot({ path: join(photos, `${n}.png`) }); };
const ecran = async () => { await p.evaluate(() => { strates.ecran = null; }); await p.waitForFunction(() => strates.ecran, null, { timeout: 20000 }); return p.evaluate(() => strates.ecran); };
const vue = () => p.evaluate(() => JSON.parse(strates.vue()));
const bouton = async (debut) => {
  const b = (await ecran()).boutons.find((x) => x.texte.startsWith(debut));
  if (!b) throw new Error(`bouton introuvable : ${debut}`);
  await p.touchscreen.tap(b.x, b.y);
  await pause(250);
  return b;
};
const attendre = () => p.waitForFunction(() => globalThis.strates?.ecran, null, { timeout: 90000 });

const debut = Date.now();
try {
  const t0 = Date.now();
  await p.addInitScript((g) => { localStorage['strates:godot'] ??= JSON.stringify({ graine: g, region: 'tempere', ordres: [] }); }, graine);
  await p.goto(`http://127.0.0.1:${serveur.address().port}/?essai${photos ? '' : '&vite'}`);
  await attendre();
  console.log(`ouvert en ${((Date.now() - t0) / 1000).toFixed(1)} s`);
  await pause(800);
  await photo('1-camp');
  let e = await ecran();
  dire(e.boutons.every((b) => b.x - b.l / 2 >= 0 && b.x + b.l / 2 <= 375 && b.y + b.h / 2 <= 740), 'tous les boutons tiennent dans l’écran');
  dire(e.boutons.every((b) => b.h >= 32), 'aucun bouton trop petit pour un doigt');

  const cdp = await ctx.newCDPSession(p);
  const doigts = async (type, l) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: l.map(([x, y], id) => ({ x, y, id })) });
  const glisser = async (de, a, n = 8) => { await doigts('touchStart', de); for (let k = 1; k <= n; k++) { await doigts('touchMove', de.map((q, i) => [q[0] + ((a[i][0] - q[0]) * k) / n, q[1] + ((a[i][1] - q[1]) * k) / n])); await pause(40); } await doigts('touchEnd', []); await pause(300); };
  if (partie === 'gestes') {
  // Poser un bateau, puis une hutte.
  for (const [type, nom] of [['hutte', 'Hutte'], ['bateau', 'Bateau']]) {
    const avant = await vue();
    await bouton('Bâtir');
    await bouton(type === 'hutte' ? 'Loger' : 'Manger');
    if (type === 'hutte') await photo('2-batir');
    await bouton(nom);
    await pause(900); // la carte va peut-être vers la meilleure place
    e = await ecran();
    const libres = e.places.filter(([x, y]) => x > 20 && x < 355 && y > 170 && y < 600).sort((a, b) => b[2] - a[2]);
    if (!libres.length) { dire(false, `${nom} : aucune case à l’écran`); continue; }
    await photo(`3-places-${type}`);
    const loin = libres.find(([x, y, , ]) => Math.hypot(x - libres[0][0], y - libres[0][1]) > 60) ?? libres.at(-1);
    await p.touchscreen.tap(loin[0], loin[1]);
    await pause(300);
    e = await ecran();
    dire(e.place >> 2 === loin[3], `${nom} : le bâtiment vient sous le doigt`);
    if (type === 'hutte') { // on le tient, et on le glisse ailleurs sans que la carte bouge
      const [x, y] = e.tenu;
      await glisser([[x, y]], [[x + (x > 187 ? -70 : 70), y]]);
      const f = await ecran();
      dire(f.place !== e.place && Math.hypot(f.cible[0] - e.cible[0], f.cible[1] - e.cible[1]) < 0.01, 'on glisse le bâtiment, pas la carte');
      await photo('3-glisse');
    }
    const place = (await ecran()).place;
    await bouton('Bâtir ici');
    await pause(700);
    const apres = await vue();
    dire(apres.objets.some((o) => o.c === place >> 2 && o.m === 'chantier'), `${nom} : bâti là où on le voyait`);
    dire(apres.objets.length === avant.objets.length + 1 && apres.bois < avant.bois, `${nom} posé au doigt (${avant.bois} → ${apres.bois} de bois)`);
    await photo(`4-pose-${type}`);
  }

  // Annuler, puis refaire.
  const v1 = await vue();
  await bouton('Annuler');
  dire((await vue()).objets.length === v1.objets.length - 1, '« Annuler » reprend le dernier bâtiment');

  // Le travail.
  await bouton('Travail');
  await photo('5-travail');
  const t1 = await p.evaluate(() => JSON.parse(strates.travail()).lignes.find((x) => x.a === 'chasse').n);
  e = await ecran();
  const plus = e.boutons.filter((b) => b.texte === '+');
  await p.touchscreen.tap(plus[1].x, plus[1].y);
  await pause(400);
  dire(await p.evaluate(() => JSON.parse(strates.travail()).lignes.find((x) => x.a === 'chasse').n) === t1 + 1, 'une bande de plus à la chasse');

  // Le panneau « Tribu » : ses six onglets, puis un ordre donné depuis l'un d'eux.
  await bouton('Tribu');
  for (const o of ['Quartiers', 'Forces', 'Voisins', 'But', 'Savoirs']) {
    await bouton(o);
    e = await ecran();
    dire(e.feuille === 'tribu' && e.boutons.every((b) => b.x - b.l / 2 >= 0 && b.x + b.l / 2 <= 375), `l’onglet « ${o} » s’ouvre et tient dans l’écran`);
  }
  await bouton('Chercher');
  dire(await p.evaluate(() => JSON.parse(strates.tribu('savoirs')).lignes.some((x) => x.marque)), 'une invention désignée depuis le panneau');
  await bouton('Fermer');

  // La saison : on touche sa date, tout y est dit.
  await bouton('Saison');
  e = await ecran();
  dire(e.feuille === 'saison' && await p.evaluate(() => JSON.parse(strates.almanach()).lignes.length >= 6), 'la feuille de la saison s’ouvre en touchant la date');
  await bouton('Fermer');

  } else if (partie === 'carte') {
  // Les cartes défilent sous le doigt, même parti d'un bouton.
  await bouton('Bâtir');
  await bouton('Manger');
  const b0 = (await ecran()).boutons.map((b) => b.texte).join('|');
  { const c = (await ecran()).boutons.find((x) => x.texte.startsWith('Bateau')); await glisser([[300, c.y]], [[90, c.y]]); }
  e = await ecran();
  dire(e.feuille === 'batir' && e.boutons.map((b) => b.texte).join('|') !== b0, 'les cartes défilent sans rien choisir');
  await bouton('Fermer');

  // La caméra : glisser, pincer, tourner.
  let a = await ecran();
  await glisser([[180, 350]], [[80, 300]]);
  let b = await ecran();
  dire(Math.hypot(b.cible[0] - a.cible[0], b.cible[1] - a.cible[1]) > 1, 'un doigt déplace la carte');
  a = b;
  await glisser([[150, 350], [220, 350]], [[80, 350], [300, 350]]);
  b = await ecran();
  dire(b.distance < a.distance * 0.75, `deux doigts zooment (${a.distance.toFixed(0)} → ${b.distance.toFixed(0)})`);
  a = b;
  await glisser([[120, 350], [260, 350]], [[180, 290], [200, 420]], 12);
  b = await ecran();
  dire(Math.abs(b.cap - a.cap) > 0.3, 'deux doigts tournent');
  await bouton('Camp');
  await pause(1100);

  // L'image : un téléphone commence à « fluide », et l'on choisit au menu.
  await bouton('Menu');
  await bouton('Légère');
  dire((await ecran()).image === 2 && await p.evaluate(() => JSON.parse(localStorage['strates:image']).n) === 2, 'l’image se choisit au menu, et le jeu s’en souvient');
  await bouton('Fermer');

  // Toucher le camp ouvre sa fiche.
  e = await ecran();
  await p.touchscreen.tap(e.camp[0], e.camp[1]);
  await pause(400);
  e = await ecran();
  dire(e.feuille === 'fiche', 'toucher le camp ouvre sa fiche');
  await photo('6-fiche');
  await bouton('Fermer');

  } else {
  // Six saisons, avec un bateau que l'on envoie ailleurs dès qu'il est à l'eau.
  await p.evaluate(() => { const l = JSON.parse(strates.places('bateau')); strates.geste(JSON.stringify({ k: 'b', type: 'bateau', c: l[4] >> 2 })); });
  await p.evaluate(() => { globalThis.temps = {}; for (const [n, f] of Object.entries(strates)) if (typeof f === 'function' && n !== 'noter') strates[n] = (...x) => { const t = performance.now(); try { return f(...x); } finally { temps[n] = (temps[n] ?? 0) + performance.now() - t; } }; });
  let navigue = false;
  let combats = 0;
  for (let k = 0; k < 6; k++) {
    await bouton('Finir la saison');
    await pause(1100);
    for (let n = 0; n < 6 && (await ecran()).combat; n++) { // un combat se regarde, ou se passe d'un toucher
      if (!n) { combats++; await photo(`7-combat-${k + 2}`); }
      await bouton('Passer');
      await pause(1200);
    }
    if (k < 4) await photo(`7-saison-${k + 2}`);
    const v = await vue();
    dire(!v.fini && v.saison === (k + 1) % 4, `saison ${k + 2} : ${v.gens} personnes, ${v.vivres} vivres`);
    const bateau = v.objets.find((x) => x.m === 'bateau' && !x.voisine);
    if (bateau && !navigue) {
      navigue = true;
      const [x, y] = await p.evaluate(() => strates.ecran.bateau);
      await p.touchscreen.tap(x, y);
      await pause(400);
      await bouton('Naviguer');
      const { places } = await ecran();
      const l = places.filter(([a, b]) => a > 20 && a < 355 && b > 170 && b < 600);
      await photo('8-naviguer');
      await p.touchscreen.tap(l.at(-1)[0], l.at(-1)[1]);
      await pause(1500);
      dire((await vue()).objets.find((o) => o.id === bateau.id).c !== bateau.c, 'le bateau navigue là où l’on a touché');
      await photo('8-arrive');
    }
  }
  dire(combats > 0, `${combats} combat(s) joué(s) sur la carte, puis passé(s)`);
  if (!navigue) dire(false, 'le bateau n’a pas été mis à l’eau');
  await photo('9-an-2');
  const m = await ecran();
  console.log(`     ${m.traces} tracés, ${Math.round(m.triangles / 1000)} mille triangles`);
  console.log(`     temps des règles sur six saisons : ${await p.evaluate(() => Object.entries(temps).sort((a, b) => b[1] - a[1]).slice(0, 5).map(([n, t]) => `${n} ${Math.round(t)} ms`).join(', '))}`);

  // La même partie, rejouée au prochain chargement.
  const avant = await p.evaluate(() => strates.sauvegarde());
  const v = await vue();
  await p.reload();
  await attendre();
  const w = await vue();
  dire(await p.evaluate(() => strates.sauvegarde()) === avant && w.gens === v.gens && w.vivres === v.vivres && w.objets.length === v.objets.length, 'la partie se retrouve en rouvrant la page');
  }
} catch (x) { dire(false, String(x).slice(0, 300)); await photo(`erreur-${partie}`); } finally { await nav.close(); serveur.close(); }
for (const x of [...new Set(erreurs)].slice(0, 8)) console.log(`erreur : ${x}`);
dire(!erreurs.length, 'aucune erreur dans la page');
console.log(echecs.length ? `${echecs.length} raté(s)` : `Tout est bon (${Math.round((Date.now() - debut) / 1000)} s).`);
process.exitCode = echecs.length ? 1 : 0;
