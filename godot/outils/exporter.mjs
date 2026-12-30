// exporter.mjs — Fabrique la version web : Godot l'exporte, puis les règles du jeu (js/) et le pont se rangent à côté.
//   node godot/outils/exporter.mjs chemin/vers/Godot_v4.5   → godot/export/index.html
// Le moteur (38 Mo) est coupé en morceaux de moins de 30 Mo, que la page recolle : certains hébergeurs refusent les gros fichiers.
import { execFileSync } from 'node:child_process';
import { copyFileSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const godot = process.argv[2];
if (!godot) { console.error('Il manque le chemin de Godot 4.5.'); process.exit(1); }
const ici = (p) => fileURLToPath(new URL(`../${p}`, import.meta.url));
rmSync(ici('export'), { recursive: true, force: true });
mkdirSync(ici('export/js'), { recursive: true });
writeFileSync(ici('export/.gdignore'), '');
execFileSync(godot, ['--headless', '--path', ici('.'), '--import'], { stdio: 'inherit' });
execFileSync(godot, ['--headless', '--path', ici('.'), '--export-release', 'Web'], { stdio: 'inherit' });
// Le pont et ce qu'il appelle, de proche en proche : ni l'affichage du jeu d'origine, ni three.js.

const vus = new Set();
const suivre = (f) => {
  if (vus.has(f)) return;
  vus.add(f);
  const source = readdirSync(ici('pont')).includes(f) ? ici(`pont/${f}`) : ici(`../js/${f}`);
  for (const [, g] of readFileSync(source, 'utf8').matchAll(/(?:from|import)\s*\(?\s*['"]\.\/([\w.-]+)['"]/g)) suivre(g);
  copyFileSync(source, ici(`export/js/${f}`));
};
suivre('pont.js');
const MORCEAU = 20e6;
const moteur = readFileSync(ici('export/index.wasm'));
const morceaux = [];
for (let o = 0; o < moteur.length; o += MORCEAU) { morceaux.push(`moteur-${morceaux.length + 1}.bin`); writeFileSync(ici(`export/${morceaux.at(-1)}`), moteur.subarray(o, o + MORCEAU)); }
rmSync(ici('export/index.wasm'));
renameSync(ici('export/index.pck'), ici('export/jeu.bin'));
const colle = `<script>
// Le moteur arrive en morceaux et le jeu sous un autre nom : on les rend à Godot comme il les attend.
{
  // Un téléphone annonce trois points ou plus par pixel de la page ; deux suffisent à l'œil, et c'est moitié moins à remplir.
  const points = window.devicePixelRatio;
  if (points > 2 && matchMedia('(pointer: coarse)').matches) Object.defineProperty(window, 'devicePixelRatio', { get: () => 2 });
  // Le temps que prend chaque image à calculer, pour le menu.
  const image = window.requestAnimationFrame.bind(window);
  window.requestAnimationFrame = (f) => image((t) => { const a = performance.now(); f(t); window.calcul = (window.calcul ?? 0) * 0.95 + (performance.now() - a) * 0.05; });
  const prendre = window.fetch;
  const suite = async (f, type) => {
    const r = await Promise.all(f.map((x) => prendre(x)));
    if (r.some((x) => !x.ok)) return r.find((x) => !x.ok);
    let k = 0;
    let l = r[0].body.getReader();
    return new Response(new ReadableStream({ async pull(c) {
      for (;;) {
        const { done, value } = await l.read();
        if (!done) { c.enqueue(value); return; }
        if (++k === r.length) { c.close(); return; }
        l = r[k].body.getReader();
      }
    } }), { headers: { 'content-type': type } });
  };
  window.fetch = (q, o) => (String(q).endsWith('index.wasm') ? suite(${JSON.stringify(morceaux)}, 'application/wasm') : String(q).endsWith('index.pck') ? suite(['jeu.bin'], 'application/octet-stream') : prendre(q, o));
}
</script>`;
// À la fin de chaque image, le moteur demande à la puce si la découpe est active, et la page attend la réponse : le calcul et le
// dessin se suivent au lieu d'aller ensemble. C'est ce qui faisait saccader les téléphones. On retient plutôt le dernier réglage.
const colleur = readFileSync(ici('export/index.js'), 'utf8');
const retouches = [
  ['var prevScissorTest=gl.getParameter(3089);', 'var prevScissorTest=!!gl.decoupe;'],
  ['_glEnable=x0=>GLctx.enable(x0);', '_glEnable=x0=>{if(x0==3089)GLctx.decoupe=true;GLctx.enable(x0)};'],
  ['_glDisable=x0=>GLctx.disable(x0);', '_glDisable=x0=>{if(x0==3089)GLctx.decoupe=false;GLctx.disable(x0)};'],
];
for (const [avant] of retouches) if (colleur.split(avant).length !== 2) throw new Error(`Le moteur a changé, à revoir : ${avant}`);
writeFileSync(ici('export/index.js'), retouches.reduce((t, [avant, apres]) => t.replace(avant, () => apres), colleur));

const page = readFileSync(ici('export/index.html'), 'utf8');
writeFileSync(ici('export/index.html'), page.replace('</title>', '</title>').replace('<html lang="en">', '<html lang="fr">').replace('<script type="module"', `${colle}\n<script type="module"`));
console.log(`Prêt : godot/export/index.html, avec ${vus.size} fichiers de règles.`);
