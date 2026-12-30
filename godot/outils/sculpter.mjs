// sculpter.mjs — Refait les modèles 3D : les scripts de blender/ sculptent, puis Godot range tout dans donnees/.
//   node godot/outils/sculpter.mjs /chemin/vers/python /chemin/vers/Godot
// Python : une version où `import bpy` marche (python -m venv, puis pip install bpy numpy pillow). Une minute environ.
import { execFile, execFileSync } from 'node:child_process';
import { copyFileSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { promisify } from 'node:util';

const [python, godot] = process.argv.slice(2);
if (!python || !godot) { console.error('node godot/outils/sculpter.mjs <python avec bpy> <Godot 4.5>'); process.exit(1); }
const ici = resolve(import.meta.dirname, '..');
const atelier = mkdtempSync(join(tmpdir(), 'strates-'));
try {
  const lancer = (nom, sortie) => promisify(execFile)(python, ['-W', 'ignore', join(ici, 'blender', `${nom}.py`), join(atelier, sortie)], { maxBuffer: 1e8 });
  await Promise.all([lancer('matieres', 'matieres.webp'), ...['gens', 'betes', 'nature', 'batiments'].map((n) => lancer(n, `${n}.glb`))]);
  for (const f of ['matieres', 'feuillages']) copyFileSync(join(atelier, `${f}.webp`), join(ici, 'donnees', `${f}.bin`));
  const dit = execFileSync(godot, ['--headless', '--path', ici, '--script', 'res://outils/ranger.gd', '--', atelier], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
  console.log(dit.split('\n').filter((l) => l.startsWith('res://')).join('\n'));
} finally { rmSync(atelier, { recursive: true, force: true }); }
