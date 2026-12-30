# Strates

Un jeu de construction et de stratégie au tour par tour, en 3D dans le navigateur, sur téléphone comme sur ordinateur. Une tribu nomade se fixe, bâtit son village, met ses bateaux à l'eau et vit avec ses voisines. Un tour dure une saison. Le jeu est en français.

![Un village sur téléphone](godot/images/telephone.jpg)

L'image est faite avec [Godot 4.5](https://godotengine.org). Les règles sont en JavaScript, sans aucune dépendance. C'est une version en cours : il manque encore les sons, la nuit et le début guidé.

## Fabriquer et jouer

Il faut Node.js, Python, Godot 4.5 et ses modèles d'export web (« Export Templates »).

```bash
node godot/outils/exporter.mjs chemin/vers/Godot_v4.5
```

```bash
python3 -m http.server 8765 --directory godot/export
```

Puis ouvrir http://127.0.0.1:8765. Le jeu ne tourne que dans une page web, pas dans l'éditeur seul : ses règles y sont lues par le navigateur.

## Se repérer

- `js/` : les règles du jeu, sans affichage. Une partie est la liste de ses ordres : rejouée, elle donne exactement le même résultat.
- `godot/pont/` : la porte entre les règles et Godot. `pont.js` répond aux questions, `panneau.js` prépare les panneaux, `terrain.js` dessine le relief, les eaux et les plantes.
- `godot/scripts/` : la carte, la caméra, les panneaux, les combats et les nuanceurs.
- `godot/blender/` : les scripts qui sculptent les gens, les bêtes, les plantes et les bâtiments. Rien n'est téléchargé.
- `godot/donnees/` : ce que ces scripts produisent, prêt pour Godot.
- `godot/outils/` : l'export, et les essais.

## Vérifier

```bash
node godot/outils/essayer-pont.mjs 7 steppe
```

joue une partie sans écran et vérifie qu'elle se rejoue à l'identique. Avec [Playwright](https://playwright.dev), `essai-doigt.mjs gestes`, `carte` ou `saisons` joue la page exportée avec de vrais touchers.

Pour refaire les modèles après un changement dans `godot/blender/` : `node godot/outils/sculpter.mjs <python avec bpy> <Godot 4.5>`.

## Licence

Strates est un logiciel libre, sous licence [GNU GPL, version 3](LICENSE) ou ultérieure : code, modèles, images et textes. Tu peux l'utiliser, l'étudier, le modifier et le partager. Si tu distribues une version modifiée, elle doit rester sous la même licence, avec ses sources. Le jeu est fourni sans aucune garantie.

**Copyleft** 2026 beysancontent : le jeu est libre, et ses versions modifiées le restent.

La page exportée contient le moteur Godot, qui a sa propre licence (MIT).
