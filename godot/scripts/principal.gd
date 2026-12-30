extends Node3D
## Le jeu sous Godot : les gestes vont aux règles (Pont), et l'on montre ce qu'elles répondent.

enum {LIBRE, POSER, ALLER}

@onready var carte := $Carte
@onready var ui := $Interface
var pont: Pont
var regard := Regard.new()
var vue: Dictionary
var prete := false
var _mode := LIBRE
var _type := ""
var _unite := -1
var _finesse := 1.0
var _effort := 1.0     # de 1 à 0,6 : les points que l'on enlève encore quand l'appareil peine
var _image := 0        # belle, fluide ou légère (carte.qualite)
var _seul := true      # l'image s'allège toute seule, tant que l'on n'a pas choisi
var _dite := ""
var _place := -1       # la place où attend le bâtiment que l'on tient
var _prise := Vector2.ZERO
var _lenteur := 0.0

func _ready() -> void:
	add_child(regard)
	carte.regard = regard
	regard.touche.connect(_toucher)
	ui.demande.connect(_demander)
	regard.saisir = _saisir
	ui.mesure = _mesurer
	Engine.physics_ticks_per_second = 10 # rien ici ne tombe ni ne se cogne
	regard.traine.connect(_trainer)
	if not OS.has_feature("web"):
		ui.attendre("Les règles du jeu tournent dans la page web : lance outils/exporter.mjs, puis ouvre export/index.html.")
		return
	pont = Pont.new()
	while not pont.ouvert():
		ui.attendre("Un instant…")
		await get_tree().process_frame
		pont = Pont.new()
	if pont.js.vite: # les essais sans photos : la carte en gros points, le reste à l'identique
		get_viewport().msaa_3d = Viewport.MSAA_DISABLED
		get_viewport().mesh_lod_threshold = 60.0
		_regler(2)
	else:
		var q: Dictionary = pont.lire("image")
		_seul = q.seul
		_effort = float(q.effort)
		_regler(int(q.n))
	_commencer("", 0, false)

func _commencer(region: String, graine: int, neuve: bool) -> void:
	prete = false
	_lacher()
	ui.fermer()
	pont.js.lancer(region, graine, 1 if neuve else 0)
	while true:
		var e: Dictionary = JSON.parse_string(str(pont.js.etat()))
		if e.erreur:
			ui.attendre("La partie ne s’ouvre pas : " + e.erreur)
			return
		if e.prete:
			break
		ui.attendre(e.etape)
		await get_tree().process_frame
	await carte.charger(pont, func(x: float) -> void: ui.attendre("On dessine la carte… %d %%" % int(x * 100)))
	regard.limite = carte.cote / 2.0 - 2.0
	_montrer(true, false)
	var c: Array = vue.get("pcamp", [0, 0, 0])
	regard.cible = Vector3(c[0], c[1], c[2])
	regard.distance = 24.0
	if pont.js.essai:
		_poser_regard()
	ui.attendre("")
	prete = true

## Relit tout et le montre. `nouvelle` : une autre saison ; `anime` : en glissant de l'une à l'autre.
func _montrer(nouvelle: bool, anime: bool) -> void:
	vue = pont.lire("vue")
	if vue.get("fini", false):
		ui.finir(vue)
		return
	carte.montrer(vue, nouvelle, anime)
	ui.montrer(vue)

## Un écran de téléphone a deux ou trois fois plus de points que l'œil n'en voit dans un paysage : on dessine la carte en moins fin.
func _regler(n: int) -> void:
	_image = n
	ui.image = n
	carte.qualite(n)
	get_viewport().scaling_3d_scale = minf(1.0, [1.6, 1.35, 1.1][n] / maxf(1.0, DisplayServer.screen_get_scale())) * _effort
	if pont.js.vite:
		get_viewport().scaling_3d_scale = 0.2

## Un appareil qui peine voit l'image s'alléger toute seule, un cran à la fois, et s'en souvient la fois d'après.
func _menager(dt: float) -> void:
	_lenteur = _lenteur + dt if Engine.get_frames_per_second() < 50.0 else maxf(_lenteur - dt * 2.0, 0.0)
	if _lenteur < 2.0 or not _seul or Engine.max_fps:
		return
	_lenteur = -1.5
	if _image < 2:
		_regler(_image + 1)
	elif _effort > 0.7:
		_effort -= 0.2
		_regler(_image)
	elif Engine.get_frames_per_second() < 42.0:
		Engine.max_fps = 30 # trente images régulières valent mieux que quarante qui sautent
	pont.js.garderImage(_image, true, _effort)

## Ce que l'appareil arrive à faire : à montrer quand le jeu saccade.
func _mesurer() -> String:
	if Engine.get_process_frames() % 30 == 0 or not _dite:
		var t := Vector2(get_window().size) * get_viewport().scaling_3d_scale
		_dite = "%d images par seconde. Calcul : %d ms. Paysage : %d × %d. Puce : %s." % [Engine.get_frames_per_second(), roundi(float(pont.js.calcul)), t.x, t.y, RenderingServer.get_video_adapter_name().left(60)]
	return _dite

func _process(dt: float) -> void:
	if prete:
		if not pont.js.essai:
			_menager(minf(dt, 0.25))
		ui.suivre(regard)
		if pont.js.essai and Engine.get_process_frames() % 6 == 0:
			_noter()

# ── Ce que demandent les boutons ────────────────────────────────────────────
func _demander(quoi: String, valeur: Variant) -> void:
	if quoi == "nouvelle":
		_commencer(valeur, 0, true)
		return
	if not prete:
		return
	if carte.combat:
		carte.combat.passer()
		return
	match quoi:
		"geste":
			_agir(valeur)
		"batir":
			_lacher()
			ui.montrer_cartes(pont.lire("cartes"), str(valeur) if valeur else "")
		"poser":
			_type = valeur
			_tenir(POSER, "Choisis la place.", pont.lire("places", [valeur]))
			if _mode == POSER:
				_viser(_meilleure())
				# Bien en vue : ni sous la barre du bas, ni au bord.
				var e := regard.unproject_position(carte.tenu()) / get_viewport().get_visible_rect().size
				if e.x < 0.15 or e.x > 0.85 or e.y < 0.22 or e.y > 0.68:
					regard.aller(carte.tenu())
		"travail":
			_lacher()
			ui.montrer_travail(pont.lire("travail"))
		"tribu":
			_lacher()
			ui.montrer_tribu(pont.lire("tribu", [str(valeur) if valeur else ui.onglet]))
		"saison":
			_lacher()
			ui.montrer_saison(pont.lire("almanach"))
		"poser_la": # le panneau conseille une place : on y va, et on la montre
			_demander("poser", valeur.type)
			if _mode == POSER and int(valeur.c) >= 0:
				regard.aller(carte.lieu(int(valeur.c)), 18.0)
				_viser(int(valeur.c) * 4)
		"annuler":
			_lacher()
			pont.lire("annuler")
			_montrer(false, false)
			ui.fermer()
		"finir":
			_lacher()
			ui.fermer()
			pont.lire("finir")
			_montrer(true, true)
			for b: Dictionary in vue.get("batailles", []):
				await _batailler(b)
			ui.annoncer(vue.get("nouvelles", []))
		"voir":
			ui.fermer()
			regard.aller(carte.lieu(int(valeur)), 20.0)
			carte.marquer(int(valeur))
		"alerte": # ce qui presse : on y va, et l'on ouvre sa fiche
			_lacher()
			regard.aller(carte.lieu(int(valeur)), 20.0)
			carte.marquer(int(valeur))
			ui.montrer_fiche(pont.lire("fiche", [int(valeur)]))
		"batir_ici":
			_batir_ici()
		"image":
			_seul = false
			_effort = 1.0
			Engine.max_fps = 0
			_regler(int(valeur))
			pont.js.garderImage(_image, false, 1.0)
			ui.montrer_menu(pont.lire("regions"), vue)
		"camp":
			regard.aller(Vector3(vue.pcamp[0], vue.pcamp[1], vue.pcamp[2]), 24.0)
		"menu":
			_lacher()
			ui.montrer_menu(pont.lire("regions"), vue)
		"lacher":
			_lacher()

## Un combat de la saison : on va le voir de côté, puis l'on revient où l'on était.
func _batailler(b: Dictionary) -> void:
	var avant := [regard.cible, regard.distance, Vector2(regard.cap, regard.pente)]
	var f := Vector2(b.front[0], b.front[1])
	var v := Vector2(b.vers[0], b.vers[1])
	var cotes := [atan2(v.y, -v.x), atan2(-v.y, v.x)]
	cotes.sort_custom(func(x: float, y: float) -> bool: return absf(angle_difference(regard.cap, x)) < absf(angle_difference(regard.cap, y)))
	# Un peu plus loin que le front : la mêlée se joue au milieu de ce que les panneaux laissent voir.
	var vise := f - Vector2(sin(cotes[0]), cos(cotes[0])) * 0.7
	regard.aller(Vector3(vise.x, carte.hauteur(f.x, f.y) + 0.3, vise.y), 10.5, 0.9, Vector2(cotes[0], 0.68))
	ui.combattre(b)
	await carte.batailler(b, ui.pousser)
	ui.combattre({})
	regard.aller(avant[0], avant[1], 0.9, avant[2])

func _agir(g: Dictionary) -> void:
	if g.k == ">":
		_unite = int(g.i)
		_tenir(ALLER, "Touche où il doit aller. Les cases vives sont inconnues.", pont.lire("destinations", [_unite]))
		return
	var non := pont.geste(g)
	if non:
		ui.dire(non)
		return
	_montrer(false, false)
	if g.k == "#" and ui.feuille == "travail":
		ui.montrer_travail(pont.lire("travail"))
	elif ui.feuille == "tribu":
		ui.montrer_tribu(pont.lire("tribu", [ui.onglet]))
	elif g.k == "?":
		ui.fermer()
	elif ui.feuille == "fiche":
		ui.montrer_fiche(pont.lire("fiche", [ui.case_montree]))

func _tenir(mode: int, texte: String, places: Array) -> void:
	_mode = mode
	ui.fermer()
	carte.marquer(-1)
	carte.montrer_places(places, 0.5 if mode == POSER and _type not in ["bateau", "eclaireur"] else 1.0)
	if places.is_empty():
		_lacher()
		ui.dire("Aucune place pour l’instant.")
	else:
		ui.guider(texte)

func _lacher() -> void:
	_mode = LIBRE
	_place = -1
	carte.montrer_places([])
	carte.fantomer({})
	carte.marquer(-1)
	ui.guider("")

func _toucher(ecran: Vector2) -> void:
	if not prete:
		return
	if carte.combat:
		carte.combat.passer()
		return
	if _mode != LIBRE:
		var s: Variant = carte.sol(ecran)
		var c: int = carte.place_pres(s.x, s.z) if s != null else -1
		if c < 0:
			ui.dire(pont.lire("refus", [_type, s.x, s.z]).non if _mode == POSER and s != null else "Pas ici : touche une case de couleur.")
		elif _mode == POSER:
			_viser(c)
		else:
			var g := {k = "m", i = _unite, c = c}
			_lacher()
			_agir(g)
		return
	if ui.feuille:
		ui.fermer()
	var c: int = ui.etiquette_sous(ecran)
	if c < 0:
		c = carte.toucher(ecran, true)
	carte.marquer(-1)
	if c < 0:
		return
	var f: Variant = pont.lire("fiche", [c])
	if f is Dictionary:
		carte.marquer(int(f.c))
		ui.montrer_fiche(f)

# ── Tenir un bâtiment : on le voit à sa place, on le glisse, puis « Bâtir ici » ──
func _viser(k: int) -> void:
	if k == _place:
		return
	_place = k
	var d: Dictionary = pont.lire("fantome", [_type, k])
	carte.fantomer(d)
	ui.guider("%s : %s Glisse-le du doigt, ou touche une autre place." % [d.nom, d.dit], true)

## La meilleure place parmi celles que l'on a sous les yeux.
func _meilleure() -> int:
	var mieux := -1
	var note := -INF
	for i in range(0, carte.places.size(), 5):
		var x: float = carte.places[i + 3] * 6.0 - Vector2(carte.places[i] - regard.cible.x, carte.places[i + 2] - regard.cible.z).length()
		if x > note:
			note = x
			mieux = int(carte.places[i + 4])
	return mieux

func _batir_ici() -> void:
	if _mode != POSER or _place < 0:
		return
	var g := {k = "b", type = _type, c = _place >> 2, s = _place & 3}
	_lacher()
	_agir(g)

func _ou_tenu() -> Array:
	var e := regard.unproject_position(carte.tenu()) if _place >= 0 else Vector2.ZERO
	return [e.x, e.y]

func _saisir(ecran: Vector2) -> bool:
	if _mode != POSER or _place < 0:
		return false
	_prise = regard.unproject_position(carte.tenu()) - ecran
	return _prise.length() < 48.0

func _trainer(ecran: Vector2) -> void:
	var s: Variant = carte.sol(ecran + _prise)
	var k: int = carte.place_pres(s.x, s.z) if s != null else -1
	if k >= 0:
		_viser(k)

## Une vue choisie, pour les photos (« pose » dans la page) : jamais appelé en jeu.
func _poser_regard() -> void:
	var q: Variant = JavaScriptBridge.eval("JSON.stringify(globalThis.pose ?? null)")
	var d: Variant = JSON.parse_string(str(q))
	if d is Dictionary:
		regard.distance = d.dist if d.dist else regard.distance
		regard.cap = d.cap if d.cap != null else regard.cap
		regard.pente = d.pente if d.pente != null else regard.pente
		regard.cible += Vector3(d.dx, 0, d.dz)

## Où toucher, pour les essais automatiques (outils/essai-doigt.mjs) : jamais appelé en jeu.
func _noter() -> void:
	var places := []
	for i in range(0, carte.places.size(), 5):
		var p := Vector3(carte.places[i], carte.places[i + 1], carte.places[i + 2])
		var e := regard.unproject_position(p)
		places.append([e.x, e.y, carte.places[i + 3], int(carte.places[i + 4]) >> 2 if _mode == POSER else int(carte.places[i + 4])])
	var camp := regard.unproject_position(Vector3(vue.pcamp[0], vue.pcamp[1], vue.pcamp[2]))
	var bateau := [0, 0]
	for o: Dictionary in carte.objets.values():
		if o.modele == "bateau" and not o.voisine:
			var q := regard.unproject_position(o.noeud.position + Vector3(0, 0.4, 0))
			bateau = [q.x, q.y]
	pont.js.noter(JSON.stringify({boutons = ui.boutons(), places = places, camp = [camp.x, camp.y], bateau = bateau, combat = carte.combat != null, feuille = ui.feuille, mode = _mode, place = _place, tenu = _ou_tenu(), image = _image, distance = regard.distance, cap = regard.cap, cible = [regard.cible.x, regard.cible.z], images = Engine.get_frames_per_second(), traces = RenderingServer.get_rendering_info(RenderingServer.RENDERING_INFO_TOTAL_DRAW_CALLS_IN_FRAME), triangles = RenderingServer.get_rendering_info(RenderingServer.RENDERING_INFO_TOTAL_PRIMITIVES_IN_FRAME)}))
