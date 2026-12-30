// essayer-pont.mjs — Joue par le pont seul, sans Godot : tout ce que l'écran demanderait, saison après saison, puis la même partie rejouée par le jeu.
//   node godot/outils/essayer-pont.mjs [graine] [région] [saisons]
import { cpSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const RACINE = fileURLToPath(new URL('../..', import.meta.url));
const d = mkdtempSync(join(tmpdir(), 'pont-'));
try {
  for (const f of readdirSync(join(RACINE, 'js'))) if (f.endsWith('.js')) cpSync(join(RACINE, 'js', f), join(d, f));
  for (const f of readdirSync(join(RACINE, 'godot/pont'))) cpSync(join(RACINE, 'godot/pont', f), join(d, f));
  await import(pathToFileURL(join(d, 'pont.js')).href);
  const S = globalThis.strates;
  const J = (t) => { const x = JSON.parse(t); if (x?.erreur) throw new Error(x.erreur); return x; };
  const attendre = async () => { for (;;) { const e = J(S.etat().replace('"erreur":""', '"erreur":null')); if (e.prete) return; await new Promise((r) => { setTimeout(r, 5); }); } };
  const [graine, region, K] = [Number(process.argv[2] ?? 123456), process.argv[3] ?? 'tempere', Number(process.argv[4] ?? 24)];
  S.lancer(region, graine, 1);
  await attendre();
  const pays = J(S.pays());
  let octets = S.hauteurs().byteLength + S.couleurs().byteLength + Array.from({ length: (pays.N / 64) ** 2 }, (_, k) => S.eaux(0, k).byteLength).reduce((a, b) => a + b);
  for (let k = 0; k < (pays.N / pays.pas) ** 2; k++) octets += S.carreau(k).byteLength;
  J(S.aRefaire(0, 1)).forEach((i) => { octets += S.plantes(i, 0, 1).byteLength; });
  console.log(`${pays.region} ${graine} : ${pays.semis.reduce((s, x) => s + x.n, 0)} plantes, ${Math.round(octets / 1e6)} Mo de carte`);
  const faits = {};
  let refus = 0;
  for (let k = 0; k < K; k++) {
    let v = J(S.vue());
    if (!v.fini && J(S.almanach()).lignes.length < 6) throw new Error('feuille de la saison incomplète');
    if (!v.fini) for (const o of ['village', 'quartiers', 'forces', 'voisins', 'savoirs', 'but']) if (!J(S.tribu(o)).lignes.length) throw new Error(`onglet vide : ${o}`);
    if (v.fini) { console.log(`saison ${k + 1} : ${v.titre}`); break; }
    for (const e of v.etiquettes) { // on touche tout ce qui a un nom, et l'on tente le premier geste permis
      const f = J(S.fiche(e.c));
      const g = f?.gestes.find((x) => !x.raison && x.geste.k !== '>');
      if (g && (e.genre === 'danger' || (k % 3 === 1 && e.genre !== 'nous'))) { const { non } = J(S.geste(JSON.stringify(g.geste))); if (non) refus++; else faits[g.geste.k] = (faits[g.geste.k] ?? 0) + 1; }
    }
    for (const o of v.objets) if (!o.voisine) J(S.fiche(o.c));
    const voulu = v.gens + 3 > v.toits ? ['bateau', 'hutte', 'champ', 'enclos'] : ['bateau', 'eclaireur', 'champ', 'sechoir', 'cercle', 'ponton', 'grenier', 'hutte'];
    for (const c of J(S.cartes())) if (!c.raison && voulu.includes(c.type)) {
      const l = J(S.places(c.type));
      let m = -1;
      for (let i = 0; i < l.length; i += 5) if (m < 0 || l[i + 3] > l[m + 3]) m = i;
      if (m >= 0) { if (!J(S.fantome(c.type, l[m + 4])).dit) throw new Error('fantôme muet'); const { non } = J(S.geste(JSON.stringify({ k: 'b', type: c.type, c: l[m + 4] >> 2, s: l[m + 4] & 3 }))); if (non) refus++; else faits.b = (faits.b ?? 0) + 1; }
    }
    // Un geste, son annulation : rien ne doit avoir bougé.
    const avant = S.vue();
    const plus = J(S.travail()).lignes.find((x) => !x.plus);
    if (plus) { J(S.geste(JSON.stringify({ k: '#', a: plus.a, d: 1 }))); J(S.annuler()); if (S.vue() !== avant) throw new Error(`saison ${k + 1} : « Annuler » n’a pas tout repris`); }
    J(S.finir());
    v = J(S.vue());
    if (k % 4 === 3 && !v.fini) console.log(`an ${(k + 1) / 4} : ${v.age}, ${v.gens} personnes, ${v.vivres} vivres, ${v.objets.length} objets · ${v.nouvelles.map((n) => n.titre).slice(0, 4).join(', ')}`);
  }
  const fin = S.vue();
  S.charger(S.sauvegarde());
  await attendre();
  if (process.env.GARDER) writeFileSync(process.env.GARDER, S.sauvegarde());
  const nettoyer = (t) => JSON.stringify({ ...J(t), nouvelles: null });
  const pareil = nettoyer(S.vue()) === nettoyer(fin);
  console.log(`gestes ${JSON.stringify(faits)}, refus ${refus} · rejeu ${pareil ? 'identique' : 'DIFFÉRENT'}`);
  process.exitCode = pareil ? 0 : 1;
} finally { rmSync(d, { recursive: true, force: true }); }
