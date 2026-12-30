extends Node3D
## La carte : sol, eaux, plantes, pistes, bâtiments et gens. Elle montre ce que rend Pont, et rien de plus.

# Les lumières de js/rendu.js. Godot ne divise pas par π : les forces le sont ici.
const AMBIANCES := [
	{ciel = Color8(0xcf, 0xe1, 0xe8), soleil = Color8(0xff, 0xf3, 0xdf), voute = Color8(0xdc, 0xeb, 0xf3), force = 2.7 / PI, hauteur = 0.72},
	{ciel = Color8(0xd3, 0xe7, 0xf0), soleil = Color8(0xff, 0xf0, 0xd2), voute = Color8(0xe6, 0xf1, 0xf8), force = 3.0 / PI, hauteur = 1.0},
	{ciel = Color8(0xe6, 0xd8, 0xc2), soleil = Color8(0xff, 0xd5, 0xa0), voute = Color8(0xf0, 0xe0, 0xc6), force = 2.5 / PI, hauteur = 0.58},
	{ciel = Color8(0xdd, 0xe3, 0xe8), soleil = Color8(0xe2, 0xeb, 0xfb), voute = Color8(0xe3, 0xe9, 0xef), force = 2.2 / PI, hauteur = 0.36},
]
const TERRE := Color8(0x5d, 0x4b, 0x37)
const COUCHES := [[0.35, Color8(0x6b, 0x4a, 0x32)], [1.1, Color8(0xb0, 0x86, 0x55)], [2.0, Color8(0xd8, 0xc2, 0x93)], [3.1, Color8(0xa8, 0x55, 0x38)], [4.4, Color8(0x6f, 0x69, 0x64)]]
const TAILLE_GENS := 0.32
const TAILLE_BETES := 0.5
const PAR_BANDE := 2
const TOILE := 64 # cases d'un morceau de rivière, comme dans pont/terrain.js
const COQUES := {bateau = [0.52, 0.132], barque = [0.52, 0.132], navire = [0.92, 0.25]} # demi-longueur et demi-largeur au ras de l'eau, dans les mesures du modèle
# Le travail d'une bande : qui le fait, et son geste sur place.
const ROLES := {
	chasse = [["chasseur", "garde"], ["chasseur", "garde"]], cueillette = [["cueilleuse", "cueillir"], ["femme", "cueillir"]], peche = [["pecheur", "pecher"], ["pecheur", "pecher"]],
	bois = [["bucheron", "couper"], ["bucheron", "couper"]], pierre = [["carrier", "couper"], ["carrier", "couper"]], garde = [["garde", "garde"], ["garde", "garde"]],
}
const FLANEURS := [["enfant", "jouer"], ["femme", "parler"], ["homme", "parler"], ["ancien", "repos"], ["cueilleuse", "repos"], ["enfant", "jouer"], ["homme", "repos"]]
const AVEC_OUTIL := ["chasseur", "garde", "bucheron", "carrier", "eclaireur", "pecheur", "brigand"]
const MOBILES := ["eclaireur", "bateau", "fauves", "brigands", "troupe", "guetteurs", "chasseurs", "guerriers", "caravane"]
# Ceux qui ne sont que des gens : [qui, x, z, geste], tournés vers +x comme les bâtiments ; puis ce qu'ils ont avec eux : [forme, x, z, taille].
const GROUPES := {
	eclaireur = [[["eclaireur", 0.0, 0.0, "garde"]], []],
	troupe = [[["garde", 0.55, 0.0, "garde"], ["garde", 0.2, 0.5, "garde"], ["garde", 0.2, -0.5, "garde"], ["garde", -0.4, 0.3, "garde"], ["chasseur", -0.4, -0.3, "garde"]], [["repere", -0.1, 0.0, 0.9]]],
	guetteurs = [[["chasseur", 0.0, -0.2, "garde"], ["eclaireur", -0.15, 0.3, "garde"]], [["buisson_guet", 0.35, 0.0, 1.7]]],
	chasseurs = [[["chasseur", 0.4, 0.0, "garde"], ["chasseur", -0.1, 0.42, "garde"], ["chasseur", -0.15, -0.4, "garde"]], []],
	guerriers = [[["garde", 0.45, 0.0, "garde"], ["garde", 0.0, 0.45, "garde"], ["garde", 0.0, -0.45, "garde"], ["garde", -0.45, 0.0, "garde"]], [["repere", -0.2, 0.2, 0.8]]],
	brigands = [[["brigand", 0.6, 0.0, "menacer"], ["brigand", 0.15, 0.6, "en_garde"], ["brigand", 0.1, -0.55, "menacer"], ["brigand", -0.5, 0.3, "garde"], ["brigand", -0.5, -0.35, "parler"]], []],
	caravane = [[["homme", 0.75, 0.0, "repos"], ["femme", 0.1, 0.55, "parler"], ["homme", 0.0, -0.55, "repos"]], [["traineau", -0.1, 0.0, 2.0]]],
	fauves = [[], []],
}
# Ceux qui animent un bâtiment : [qui, x, y, z, vers où en degrés, geste], dans les mesures du modèle.
const HABITANTS := {
	bateau = [["pecheur", -0.12, 0.02, 0.0, 180, "pecher"]], bateau2 = [["pecheur", -0.12, 0.02, 0.0, 180, "pecher"]], bateau3 = [["pecheur", -0.12, 0.02, 0.0, 180, "pecher"]], barque = [["pecheur", -0.12, 0.02, 0.0, 180, "pecher"]],
	navire = [["homme", -0.72, 0.02, 0.0, 90, "repos"], ["garde", 0.62, 0.02, 0.0, 90, "garde"]],
	enclos = [["mouton", -0.2, 0.0, 0.3, 40, "brouter"], ["mouton", 0.3, 0.0, -0.1, 200, "brouter"], ["mouton", 0.1, 0.0, 0.5, 120, "repos"]],
	enclos2 = [["vache", 0.25, 0.0, 0.35, 70, "brouter"], ["chevre", 0.4, 0.0, -0.3, 210, "brouter"], ["mouton", -0.35, 0.0, 0.3, 120, "brouter"], ["mouton", -0.05, 0.0, 0.0, 300, "repos"]],
	atelierActif = [["carrier", -0.36, 0.0, 0.62, 180, "couper"]], poterieActif = [["femme", 0.22, 0.0, 0.55, 180, "cueillir"]], tissageActif = [["femme", -0.1, 0.0, 0.18, 180, "parler"]], pelleterieActif = [["homme", 0.1, 0.0, 0.36, 180, "cueillir"]],
	scierie = [["bucheron", 0.62, 0.0, -0.1, 90, "couper"]], marche = [["femme", -0.3, 0.0, 0.2, 200, "parler"], ["homme", 0.35, 0.0, 0.25, 170, "parler"], ["cueilleuse", 0.0, 0.0, 0.7, 180, "repos"]],
	chantier = [["bucheron", 0.05, 0.0, 0.42, 200, "couper"], ["carrier", 0.42, 0.0, 0.12, 250, "couper"]], cercle = [["ancien", 0.3, 0.02, 0.1, 270, "parler"]], cercle2 = [["ancien", 0.3, 0.02, 0.1, 270, "parler"]], cercle3 = [["ancien", 0.42, 0.02, 0.1, 270, "parler"]],
	poste = [["garde", 0.55, 0.0, 0.1, 90, "garde"], ["garde", 0.5, 0.0, 0.55, 60, "garde"]], tour = [["chasseur", 0.0, 0.92, 0.05, 90, "garde"]],
	repaire = [["brigand", 0.32, 0.0, 0.1, 270, "parler"], ["brigand", -0.1, 0.0, -0.35, 20, "repos"], ["brigand", 0.7, 0.0, -0.1, 90, "garde"]],
	repaire2 = [["brigand", 0.32, 0.0, 0.1, 270, "parler"], ["brigand", -0.1, 0.0, -0.35, 20, "repos"], ["brigand", 0.95, 0.0, 0.0, 90, "garde"], ["brigand", 0.6, 0.0, 0.9, 40, "garde"]],
	repaire3 = [["brigand", 0.32, 0.0, 0.1, 270, "parler"], ["brigand", -0.1, 0.0, -0.35, 20, "repos"], ["brigand", 1.0, 0.0, 0.15, 90, "garde"], ["brigand", 1.0, 0.0, -0.25, 90, "garde"], ["brigand", 0.6, 0.0, 0.9, 40, "garde"]],
	hameau = [["femme", 0.35, 0.0, 0.2, 120, "parler"], ["enfant", 0.55, 0.0, 0.5, 200, "jouer"]], sanctuaire = [["ancien", 1.0, 0.0, 0.62, 200, "parler"]],
}
## Les champs, du semis au chaume : hauteur des tiges, leur or, les épis.
const CHAMPS: Array[Vector3] = [Vector3(0.30, 0.0, 0.0), Vector3(0.82, 0.18, 0.5), Vector3(1.0, 1.0, 1.0), Vector3(0.16, 0.8, 0.0)]
const ETALES := ["champ", "enclos", "cercle", "repaire", "hameau"] # si larges qu'ils suivent la pente
const BETAIL := ["mouton", "chevre", "vache"]
# D'où sort la fumée : [x, y, z, taille, force], dans les mesures du modèle.
const FUMEES := {feu = [0.0, 0.25, 0.0, 0.62, 1.0], logis1 = [-0.24, 0.98, -0.13, 0.4, 0.7], logis2 = [-0.28, 1.45, 0.16, 0.4, 0.7], maison = [0.0, 1.7, 0.0, 0.6, 0.8], poterieActif = [-0.26, 0.62, -0.04, 0.55, 1.0], hutte = [0.0, 0.84, 0.0, 0.32, 0.45], hutte2 = [0.0, 1.14, 0.0, 0.32, 0.45], repaire = [0.0, 0.2, 0.0, 0.5, 0.9], repaire2 = [0.0, 0.2, 0.0, 0.5, 0.9], repaire3 = [0.0, 0.2, 0.0, 0.5, 0.9], poste = [0.25, 0.2, 0.28, 0.45, 0.8], braises = [0.0, 0.2, 0.0, 1.3, 1.0]}
# Les feux que l'on voit brûler : [x, y, z, taille].
const FLAMMES := {feu = [0.0, 0.02, 0.0, 0.30], repaire = [0.0, 0.02, 0.0, 0.26], repaire2 = [0.0, 0.02, 0.0, 0.26], repaire3 = [0.0, 0.02, 0.0, 0.26], poste = [0.25, 0.02, 0.28, 0.24], phare = [0.0, 1.28, 0.0, 0.24], sanctuaire = [0.0, 0.52, 0.0, 0.30], poterieActif = [-0.26, 0.04, 0.27, 0.14], braises = [0.1, 0.05, 0.0, 0.5], cercle3 = [0.16, 0.1, 0.0, 0.14], geant = [0.0, 0.18, 0.0, 0.3]}

var pont: Pont
var modeles := Modeles.new()
var regard: Regard
var cote := 256
var fin := 3               # points du sol par case, de chaque côté
var melange := 0.0: set = _melanger
var saison_a := 0
var saison_b := 0
var objets := {}          # id → {noeud, modele, c, vivants…}
var _hauteurs := PackedFloat32Array()
var _eau_ici := PackedByteArray()
var _connu_ici := PackedByteArray()
var _semis: Array[Dictionary] = []
var _gens: Array[Dictionary] = []
var _lieux: Array[Vector2] = []
var _materiaux := {}
var _sol := ShaderMaterial.new()
var _flanc := ShaderMaterial.new()
var _vert := ShaderMaterial.new()
var _eau := ShaderMaterial.new()
var _cours: Array[MeshInstance3D] = []
var _herbe := ShaderMaterial.new()
var _fleurs := ShaderMaterial.new()
var _touffes: Array[MultiMeshInstance3D] = []
var _flocons := MultiMeshInstance3D.new()
var _chute := ShaderMaterial.new()
var _fumees := MultiMeshInstance3D.new()
var _feu_vif := ShaderMaterial.new()
var _halo := ShaderMaterial.new()
var _libre: ImageTexture
var _froid := 0.0
var _ciel := {sorte = "pluie", part = 0.0, force = 0.5, sec = false}
var _averse := 0.0          # de 0 à 1 : ce qui tombe en ce moment
var _aride_a := 0.0
var _aride_b := 0.0
var _tropical := false
var _glisse: Tween
var _leger := false
var niveau := 0             # l'image : 0 belle, 1 fluide, 2 légère
var _pave := ShaderMaterial.new()
var _a_eclairer := false
var _depuis := 0.0
var _couleur := 0xb4462b
var _ronds := MeshInstance3D.new()
var _lueur := OmniLight3D.new()
var _connu: ImageTexture
var _pays := Node3D.new()   # ce qui se refait à chaque nouvelle partie
var _pistes := MeshInstance3D.new()
var _permis := MultiMeshInstance3D.new()
var _marque := MeshInstance3D.new()
var _soleil := DirectionalLight3D.new()
var _env := Environment.new()
var _temps := 0.0
var _pas_plantes := 16
var _tri := 0.0
var _sans_coque := false

func _ready() -> void:
	_soleil.shadow_enabled = true
	_soleil.directional_shadow_mode = DirectionalLight3D.SHADOW_ORTHOGONAL
	_soleil.directional_shadow_max_distance = 80.0
	_soleil.shadow_bias = 0.06
	_soleil.shadow_normal_bias = 1.4
	_soleil.shadow_blur = 1.3
	add_child(_soleil)
	# Les tons sont calculés par scripts/tons.gdshaderinc : Godot ne fait que les afficher.
	_env.background_mode = Environment.BG_COLOR
	_env.ambient_light_source = Environment.AMBIENT_SOURCE_DISABLED
	var monde := WorldEnvironment.new()
	monde.environment = _env
	add_child(monde)
	qualite(niveau)
	add_child(_pays)
	_pistes.material_override = _pave
	_pistes.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	add_child(_pistes)
	_preparer_permis()
	_preparer_ronds()
	_lueur.light_color = Color8(0xff, 0x9a, 0x40)
	_lueur.omni_range = 4.0
	_lueur.light_energy = 0.35
	add_child(_lueur)
	for i in 40:
		var m := Vivant.new(modeles.gens, TAILLE_GENS * (0.94 + 0.12 * Outils.hacher(i, 9)))
		m.visible = false
		add_child(m)
		_gens.append({noeud = m, role = [], ancre = Vector2.ZERO, but = Vector2.ZERO, attente = 0.0, ouvrage = false, vitesse = 0.55 + 0.25 * Outils.hacher(i, 3)})
	_preparer_vie()

## L'herbe, les fleurs, la fumée, les flocons : un seul tracé chacun, et tout le mouvement dans les nuanceurs.
func _preparer_vie() -> void:
	_feu_vif.shader = preload("res://scripts/flamme.gdshader")
	_halo.shader = _feu_vif.shader
	_halo.set_shader_parameter("halo", 1.0)
	for x in [[_herbe, "herbe", 86, 0.46, 0.0], [_fleurs, "fleurs", 36, 1.05, 1.0]]:
		var m: ShaderMaterial = x[0]
		m.set_shader_parameter("pas", x[3])
		m.set_shader_parameter("portee", x[2] * x[3] / 2.0)
		m.set_shader_parameter("fleur", x[4])
		m.set_shader_parameter("graine", x[4] * 31.0)
		var mm := MultiMesh.new()
		mm.transform_format = MultiMesh.TRANSFORM_3D
		mm.mesh = modeles.prendre(x[1])
		mm.instance_count = x[2] * x[2]
		for i in mm.instance_count:
			mm.set_instance_transform(i, Transform3D(Basis.IDENTITY, Vector3(i % int(x[2]) - x[2] / 2, 0, i / int(x[2]) - x[2] / 2)))
		mm.custom_aabb = AABB(Vector3(-200, -20, -200), Vector3(400, 60, 400))
		var n := MultiMeshInstance3D.new()
		n.multimesh = mm
		n.material_override = m
		n.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
		add_child(n)
		_touffes.append(n)
	var carre := QuadMesh.new()
	carre.size = Vector2(2, 2)
	for x in [[_fumees, "fumee", true], [_flocons, "flocons", false]]:
		var mm := MultiMesh.new()
		mm.transform_format = MultiMesh.TRANSFORM_3D
		mm.use_custom_data = x[2]
		mm.mesh = carre
		mm.custom_aabb = AABB(Vector3(-200, -20, -200), Vector3(400, 60, 400))
		x[0].multimesh = mm
		x[0].cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
		add_child(x[0])
	var f := ShaderMaterial.new()
	f.shader = preload("res://scripts/fumee.gdshader")
	_fumees.material_override = f
	_chute.shader = preload("res://scripts/flocons.gdshader")
	_flocons.material_override = _chute
	_flocons.visible = false
	_flocons.multimesh.instance_count = 700
	for i in 700:
		_flocons.multimesh.set_instance_transform(i, Transform3D(Basis.IDENTITY, Vector3(Outils.hacher(i, 1), Outils.hacher(i, 2), Outils.hacher(i, 3))))

# ── Le pays : une fois par partie ───────────────────────────────────────────
## Construit la carte carreau par carreau ; `dire` reçoit l'avancée de 0 à 1.
func charger(p: Pont, dire: Callable) -> void:
	pont = p
	for n in _pays.get_children():
		n.queue_free()
	for id: String in objets:
		objets[id].noeud.queue_free()
	objets.clear()
	_materiaux.clear()
	_semis.clear()
	for g in _gens:
		g.noeud.visible = false
	var pays: Dictionary = pont.lire("pays")
	cote = int(pays.N)
	fin = int(pays.fin)
	_hauteurs = pont.nombres("hauteurs")
	_eau_ici = pont.octets("eau")
	var image := Image.create_from_data(cote, cote * 4, false, Image.FORMAT_RGB8, pont.octets("couleurs"))
	_sol.set_shader_parameter("couleurs", ImageTexture.create_from_image(image))
	_connu = null
	_voir()
	var large := cote * fin + 1
	var im := Image.create_from_data(large, large, false, Image.FORMAT_RF, _hauteurs.to_byte_array())
	im.convert(Image.FORMAT_RH) # tous les téléphones ne savent pas lisser des nombres longs
	var fond := ImageTexture.create_from_image(im)
	var rives := ImageTexture.create_from_image(Image.create_from_data(large, large, false, Image.FORMAT_R8, pont.octets("rives")))
	for m: ShaderMaterial in [_sol, _eau]:
		m.set_shader_parameter("rives", rives)
	_libre = null
	_liberer([], [])
	for m: ShaderMaterial in [_herbe, _fleurs]:
		m.set_shader_parameter("couleurs", _sol.get_shader_parameter("couleurs"))
	for m: ShaderMaterial in [_sol, _eau, _herbe, _fleurs]:
		m.set_shader_parameter("fond", fond)
		m.set_shader_parameter("cote", float(cote))
	var pas := int(pays.pas)
	var n := (cote / pas) * (cote / pas)
	for k in n:
		var t := pont.octets("carreau", [k])
		var m := MeshInstance3D.new()
		m.mesh = Outils.maillage(t.slice(0, t.size() / 2).to_vector3_array(), t.slice(t.size() / 2).to_vector3_array())
		m.material_override = _sol
		_pays.add_child(m)
		if k % 4 == 3:
			dire.call(float(k + 1) / n)
			await get_tree().process_frame
	_construire_flancs()
	_eau.set_shader_parameter("connu", _connu)
	var d := cote / 2.0
	var coins := PackedVector3Array([Vector3(-d, 0, -d), Vector3(d, 0, -d), Vector3(d, 0, d), Vector3(-d, 0, -d), Vector3(d, 0, d), Vector3(-d, 0, d)])
	_nappe(MeshInstance3D.new(), coins, Color8(0x35, 0x86, 0xa3))
	_cours.clear()
	for k in (cote / TOILE) * (cote / TOILE):
		var i := MeshInstance3D.new()
		i.material_override = _eau
		i.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
		_pays.add_child(i)
		_cours.append(i)
	_pas_plantes = int(pays.pasPlantes)
	for x: Dictionary in pays.semis:
		var k := int(x.k)
		var cases := cote / _pas_plantes
		var centre := Vector2((k % cases + 0.5) * _pas_plantes - cote / 2.0, (k / cases + 0.5) * _pas_plantes - cote / 2.0)
		_semis.append({centre = Vector3(centre.x, hauteur(centre.x, centre.y), centre.y), noeud = _planter(), type = x.type, pres = false})

func _planter() -> MultiMeshInstance3D:
	var mm := MultiMesh.new()
	mm.transform_format = MultiMesh.TRANSFORM_3D
	mm.use_colors = true
	mm.use_custom_data = true
	var i := MultiMeshInstance3D.new()
	i.multimesh = mm
	i.material_override = _vert
	_pays.add_child(i)
	return i

func _nappe(i: MeshInstance3D, pos: PackedVector3Array, teinte: Color) -> void:
	i.mesh = _surface(pos, teinte)
	i.material_override = _eau
	i.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	_pays.add_child(i)

func _surface(pos: PackedVector3Array, teinte: Color) -> ArrayMesh:
	var col := PackedColorArray()
	col.resize(pos.size())
	col.fill(teinte)
	return Outils.maillage(pos, _debout(pos.size()), col)

func _debout(n: int) -> PackedVector3Array:
	var nor := PackedVector3Array()
	nor.resize(n)
	nor.fill(Vector3.UP)
	return nor

## Les rivières et les lacs de la saison : ils gèlent, baissent ou débordent. Un morceau par carré de 64 cases.
func _couler() -> void:
	for k in _cours.size():
		var x := pont.nombres("eaux", [saison_b, k])
		var n := int(x[0])
		_cours[k].visible = n > 0
		if not n:
			continue
		var t := []
		t.resize(Mesh.ARRAY_MAX)
		t[Mesh.ARRAY_VERTEX] = x.slice(1, 1 + n * 3).to_byte_array().to_vector3_array()
		t[Mesh.ARRAY_NORMAL] = _debout(n)
		var col := PackedColorArray()
		col.resize(n)
		for i in n:
			col[i] = Color(x[1 + n * 3 + i * 3], x[2 + n * 3 + i * 3], x[3 + n * 3 + i * 3])
		t[Mesh.ARRAY_COLOR] = col
		var tri := PackedInt32Array()
		tri.resize(x.size() - 1 - n * 6)
		for i in tri.size():
			tri[i] = int(x[1 + n * 6 + i])
		t[Mesh.ARRAY_INDEX] = tri
		var m := ArrayMesh.new()
		m.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, t)
		_cours[k].mesh = m

## Les couches du sous-sol, sur les quatre bords : la signature du jeu.
func _construire_flancs() -> void:
	var n := cote
	var demi := n / 2.0
	var pos := PackedVector3Array()
	var nor := PackedVector3Array()
	var col := PackedColorArray()
	for bord in 4:
		var dehors: Vector3 = [Vector3(0, 0, -1), Vector3(1, 0, 0), Vector3(0, 0, 1), Vector3(-1, 0, 0)][bord]
		for k in n:
			var coins: Array[Vector3] = []
			for q in [k, k + 1]:
				var ij: Vector2i = [Vector2i(q, 0), Vector2i(n, q), Vector2i(n - q, n), Vector2i(0, n - q)][bord]
				coins.append(Vector3(ij.x - demi, _hauteurs[(ij.y * (n * fin + 1) + ij.x) * fin], ij.y - demi))
			var haut := [coins[0].y, coins[1].y]
			for c in COUCHES.size():
				var bas := []
				for q in 2:
					bas.append(-5.0 if c == COUCHES.size() - 1 else minf(haut[q], 0.4 - COUCHES[c][0] + sin((bord * n + k + q) * 0.21 + c) * 0.16))
				var quad := [Vector3(coins[0].x, haut[0], coins[0].z), Vector3(coins[1].x, haut[1], coins[1].z), Vector3(coins[1].x, bas[1], coins[1].z), Vector3(coins[0].x, bas[0], coins[0].z)]
				for q in [0, 2, 1, 0, 3, 2]:
					pos.append(quad[q])
					nor.append(dehors)
					col.append(COUCHES[c][1])
				haut = bas
	var m := MeshInstance3D.new()
	m.mesh = Outils.maillage(pos, nor, col)
	m.material_override = _flanc
	_pays.add_child(m)

func hauteur(x: float, z: float) -> float:
	var u := clampf(x + cote / 2.0, 0.0, cote - 0.001) * fin
	var v := clampf(z + cote / 2.0, 0.0, cote - 0.001) * fin
	var i := int(u)
	var j := int(v)
	u -= i
	v -= j
	var a := j * (cote * fin + 1) + i
	var b := a + cote * fin + 1
	return lerpf(lerpf(_hauteurs[a], _hauteurs[a + 1], u), lerpf(_hauteurs[b], _hauteurs[b + 1], u), v)

## Le sol sec le plus proche : personne ne campe dans la rivière.
func au_sec(p: Vector2) -> Vector2:
	for r in [0.0, 0.8, 1.6, 2.4, 3.2]:
		for k in 8:
			var q: Vector2 = p + Vector2(r, 0).rotated(k * TAU / 8.0)
			if not _eau_ici[case_de(q.x, q.y)] and hauteur(q.x, q.y) > 0.05:
				return q
	return p

func case_de(x: float, z: float) -> int:
	return clampi(int(floorf(z + cote / 2.0)), 0, cote - 1) * cote + clampi(int(floorf(x + cote / 2.0)), 0, cote - 1)

# ── Lumière et saisons ──────────────────────────────────────────────────────
func _melanger(x: float) -> void:
	melange = x
	_a_eclairer = true

func _eclairer() -> void:
	_a_eclairer = false
	_depuis = 0.0
	var x := melange
	for m: ShaderMaterial in [_sol, _herbe, _fleurs]:
		m.set_shader_parameter("melange", x)
		m.set_shader_parameter("saison_a", float(saison_a))
		m.set_shader_parameter("saison_b", float(saison_b))
	_vert.set_shader_parameter("melange", x)
	var a: Dictionary = AMBIANCES[saison_a]
	var b: Dictionary = AMBIANCES[saison_b]
	var ciel: Color = a.ciel.lerp(b.ciel, x).lerp(Color8(0xa3, 0xad, 0xb5), 0.75 * _averse)
	_env.background_color = ciel
	_soleil.light_color = a.soleil.lerp(b.soleil, x)
	_soleil.light_energy = lerpf(a.force, b.force, x) * 1.12 * (1.0 - 0.62 * _averse)
	_soleil.look_at_from_position(Vector3(-0.62, 0.3 + lerpf(a.hauteur, b.hauteur, x) * 0.85, 0.34), Vector3.ZERO)
	var v: Color = a.voute.lerp(b.voute, x).lerp(TERRE, 0.10).lerp(Color8(0xb4, 0xc0, 0xcc), 0.6 * _averse).srgb_to_linear() * (1.22 - 0.16 * _averse) / PI
	RenderingServer.global_shader_parameter_set("voute", Vector3(v.r, v.g, v.b))
	var s: Color = _soleil.light_color.srgb_to_linear() * _soleil.light_energy
	RenderingServer.global_shader_parameter_set("soleil", Vector3(s.r, s.g, s.b))
	RenderingServer.global_shader_parameter_set("ciel", Vector3(ciel.r, ciel.g, ciel.b))
	RenderingServer.global_shader_parameter_set("vers_soleil", _soleil.basis.z.normalized())
	_enneiger()
	_sol.set_shader_parameter("aride", lerpf(_aride_a, _aride_b, x) * 0.75)
	var e: Vector3 = Vector3(0.9, 0.55, 0.8) if _tropical else CHAMPS[saison_a].lerp(CHAMPS[saison_b], x)
	RenderingServer.global_shader_parameter_set("epis", e)

var _neige_a := 0.0
var _neige_b := 0.0
func _enneiger() -> void:
	_froid = lerpf(_neige_a, _neige_b, melange)
	RenderingServer.global_shader_parameter_set("neige", _froid)

## Des averses et des éclaircies, comme dans js/ciel.js : `part` de la saison sous la pluie ou la neige.
func _pleuvoir(dt: float) -> void:
	var but := 0.0
	if _ciel.part > 0.0:
		but = smoothstep(-0.25, 0.25, 0.62 * sin(_temps * 0.11 + 0.6) + 0.38 * sin(_temps * 0.262 + 0.7) + (_ciel.part - 0.5) * 2.1) * float(_ciel.force)
	var avant := _averse
	_averse = move_toward(_averse, but, dt * 0.35)
	if absf(_averse - avant) > 0.00001:
		_a_eclairer = true
		var neige_ici: bool = _ciel.sorte != "pluie"
		_chute.set_shader_parameter("force", _averse * (1.0 if neige_ici else 0.9))
		_chute.set_shader_parameter("pluie", 0.0 if neige_ici else 1.0)
		_chute.set_shader_parameter("teinte", Vector3(0.36, 0.35, 0.34) if _ciel.sorte == "cendre" else Vector3(0.97, 0.98, 1.0) if neige_ici else Vector3(0.80, 0.87, 0.93))
		RenderingServer.global_shader_parameter_set("mouille", 0.0 if neige_ici else _averse)
	_flocons.visible = _averse > 0.02

func _materiau(couleur: int, voisine: bool, mobile := false, brise := false, drape := false, champ := false) -> ShaderMaterial:
	var cle := "%d:%s:%s:%s:%s:%s" % [couleur, voisine, mobile, brise, drape, champ]
	if not _materiaux.has(cle):
		var m := ShaderMaterial.new()
		m.set_meta("brise", brise)
		_modeler(m)
		var c := Color.hex(couleur * 256 + 255)
		m.set_shader_parameter("tribu", Vector3(c.r, c.g, c.b))
		m.set_shader_parameter("voisine", 1.0 if voisine else 0.0)
		m.set_shader_parameter("sous_la_neige", 0.0 if mobile else 1.0)
		if champ:
			m.set_shader_parameter("culture", 1.0)
		if drape:
			m.set_shader_parameter("drape", 1.0)
			m.set_shader_parameter("fond", _sol.get_shader_parameter("fond"))
			m.set_shader_parameter("cote", float(cote))
		_materiaux[cle] = m
	return _materiaux[cle]

## Le pays connu : le reste est un parchemin.
func _voir() -> void:
	_connu_ici = pont.octets("connu")
	var image := Image.create_from_data(cote, cote, false, Image.FORMAT_R8, _connu_ici)
	if _connu:
		_connu.update(image)
		return
	_connu = ImageTexture.create_from_image(image)
	for m: ShaderMaterial in [_sol, _flanc]:
		m.set_shader_parameter("connu", _connu)
		m.set_shader_parameter("cote", float(cote))

## Les cases d'herbe où rien n'est posé : l'herbe ne pousse ni dans l'eau, ni sous les murs, ni sur les pistes.
func _liberer(l: Array, pistes: Array) -> void:
	var t := PackedByteArray()
	t.resize(cote * cote)
	for c in t.size():
		t[c] = 0 if _eau_ici[c] or not _connu_ici[c] else 255
	for o: Dictionary in l:
		if o.m == "tente" or Modeles.genre(o.m) in MOBILES:
			continue
		for d in ([Vector2.ZERO] if o.m == "feu" else [Vector2.ZERO, Vector2(0.8, 0), Vector2(-0.8, 0), Vector2(0, 0.8), Vector2(0, -0.8)]):
			t[case_de(o.p[0] + d.x, o.p[2] + d.y)] = 0
	for i in range(0, pistes.size(), 5):
		for k in 3:
			t[case_de(lerpf(pistes[i], pistes[i + 2], k / 2.0), lerpf(pistes[i + 1], pistes[i + 3], k / 2.0))] = 0
	var im := Image.create_from_data(cote, cote, false, Image.FORMAT_R8, t)
	if _libre:
		_libre.update(im)
		return
	_libre = ImageTexture.create_from_image(im)
	for m: ShaderMaterial in [_herbe, _fleurs]:
		m.set_shader_parameter("libre", _libre)

## Les plantes, avec les couleurs des deux saisons. Seuls les carreaux qui changent sont refaits.
func vetir() -> void:
	for i: float in pont.lire("aRefaire", [saison_a, saison_b]):
		_remplir(_semis[int(i)].noeud.multimesh, pont.nombres("plantes", [int(i), saison_a, saison_b]), 20)
	_tri = 0.0

func _remplir(mm: MultiMesh, t: PackedFloat32Array, pas: int) -> void:
	mm.visible_instance_count = -1
	mm.instance_count = t.size() / pas
	if t.size():
		mm.buffer = t

# ── Une saison ──────────────────────────────────────────────────────────────
## Montre l'état `v`. `anime` : la saison vient de changer ; sinon c'est un geste, et rien ne saute.
func montrer(v: Dictionary, nouvelle: bool, anime: bool) -> void:
	if nouvelle:
		if _glisse:
			_glisse.kill()
		_ciel = v.ciel
		_tropical = v.tropical
		_aride_a = _aride_b if anime else float(v.ciel.sec)
		_aride_b = float(v.ciel.sec)
		saison_a = saison_b if anime else int(v.saison)
		saison_b = int(v.saison)
		_neige_a = _neige_b if anime else float(v.neige)
		_neige_b = float(v.neige)
		_couler()
		if anime:
			melange = 0.0
			# La saison arrive, puis elle avance encore un moment : la neige fond, les feuilles tournent, le blé mûrit.
			_glisse = create_tween()
			_glisse.tween_property(self, "melange", 0.72, 1.6)
			_glisse.tween_property(self, "melange", 1.0, 45.0)
		else:
			melange = 1.0
	var vus := {}
	for o: Dictionary in v.objets:
		vus[o.id] = true
		if o.m == "feu" and not o.get("voisine", false):
			_couleur = int(o.couleur)
		_poser(o, nouvelle and not anime)
	for id: String in objets.keys():
		if not vus.has(id):
			objets[id].noeud.queue_free()
			objets.erase(id)
	_voir()
	vetir()
	_tracer(v.pistes)
	_liberer(v.objets, v.pistes)
	_fumer(v.objets)
	_peupler(v)
	_cercler(v.bandes)

func _poser(o: Dictionary, sec: bool) -> void:
	var place := Vector3(o.p[0], o.p[1], o.p[2])
	var ancien: Dictionary = objets.get(o.id, {})
	if ancien and ancien.modele == o.m:
		if ancien.c != int(o.c):
			ancien.c = int(o.c)
			var route: Array = o.get("route", [])
			if ancien.vol:
				ancien.vol.kill()
			if sec:
				ancien.noeud.position = place
			else:
				ancien.vol = create_tween()
				if route.is_empty() or Vector3(route[0][0], 0, route[0][2]).distance_to(Vector3(ancien.noeud.position.x, 0, ancien.noeud.position.z)) > 1.5:
					route = [o.p]
				for q: Array in route:
					var but := Vector3(q[0], q[1], q[2])
					ancien.vol.tween_callback(_tourner.bind(ancien.noeud, but))
					ancien.vol.tween_property(ancien.noeud, "position", but, clampf(1.8 / route.size(), 0.07, 0.5))
		return
	if ancien:
		ancien.noeud.queue_free()
	var genre := Modeles.genre(o.m)
	var couleur := int(o.get("couleur", 0xb4462b))
	var voisine: bool = o.get("voisine", false)
	var n := Node3D.new()
	var e := modeles.echelle(o.m)
	n.position = place
	n.rotation.y = o.r
	add_child(n)
	var vivants: Array[Vivant] = []
	if GROUPES.has(genre):
		e = 1.0
		vivants = _grouper(n, genre, o, couleur, voisine)
	else:
		n.add_child(_forme(o.m, _materiau(couleur, voisine, false, o.m.ends_with("!"), genre in ETALES, genre == "champ")))
		if o.m.ends_with("!"):
			var d := _forme("decombres", _materiau(couleur, voisine))
			d.scale = Vector3.ONE * clampf(n.get_child(0).get_aabb().size.x * 0.9, 0.8, 1.7)
			n.add_child(d)
		else:
			for x: Array in HABITANTS.get(o.m, []):
				vivants.append(_asseoir(n, x[0], Vector3(x[1], x[2], x[3]), deg_to_rad(x[4]), x[5], couleur, voisine, e))
			if FLAMMES.has(o.m):
				_allumer(n, FLAMMES[o.m])
	objets[o.id] = {noeud = n, modele = o.m, c = int(o.c), base = place, vol = null, genre = genre, voisine = voisine, vivants = vivants, avant = place, marche = false}
	if o.m == "feu":
		var mat := _forme("repere", _materiau(couleur, voisine))
		mat.position = Vector3(-0.42, 0, 0.26)
		mat.scale = Vector3.ONE * 0.72
		n.add_child(mat)
		if not voisine:
			_lueur.position = place + Vector3(0, 0.8, 0)
	if sec:
		n.scale = Vector3.ONE * e
	else: # il sort de terre
		n.scale = Vector3(e, 0.02, e)
		create_tween().set_trans(Tween.TRANS_BACK).set_ease(Tween.EASE_OUT).tween_property(n, "scale", Vector3.ONE * e, 0.7)

func _forme(cle: String, materiau: Material) -> MeshInstance3D:
	var m := MeshInstance3D.new()
	m.mesh = modeles.prendre(cle)
	m.material_override = materiau
	return m

func _asseoir(n: Node3D, qui: String, ou: Vector3, vers: float, geste: String, couleur: int, voisine: bool, echelle: float) -> Vivant:
	var bete := qui in BETAIL
	var x := Vivant.new(modeles.betes if bete else modeles.gens, (TAILLE_BETES if bete else TAILLE_GENS) / echelle)
	x.habiller(qui, _materiau(couleur, voisine, true))
	n.add_child(x)
	x.position = ou
	x.rotation.y = vers
	x.jouer(geste)
	x.set_meta("repos", geste)
	return x

## Une troupe, une bande ou une meute : des corps, et ce qu'ils portent avec eux.
func _grouper(n: Node3D, genre: String, o: Dictionary, couleur: int, voisine: bool) -> Array[Vivant]:
	var l: Array[Vivant] = []
	if genre == "fauves":
		var combien := clampi(int(o.get("n", 4)), 2, 5)
		for i in combien:
			var b := Vivant.new(modeles.betes, 0.78)
			b.habiller(o.get("espece", "loup"), _materiau(0xffffff, false, true))
			n.add_child(b)
			b.position = Vector3(0.75 - 0.55 * i, 0, 0.42 * (i % 2 * 2 - 1) * (1.0 if i else 0.0))
			b.rotation.y = PI / 2.0
			b.jouer("marche")
			b.set_meta("repos", "marche")
			l.append(b)
		return l
	for x: Array in GROUPES[genre][0]:
		l.append(_asseoir(n, x[0], Vector3(x[1], 0, x[2]), PI / 2.0 + (0.5 - Outils.hacher(l.size(), 5)) * 0.7, x[3], couleur, voisine, 1.0))
	for x: Array in GROUPES[genre][1]:
		var f := _forme(x[0], _materiau(couleur, voisine))
		f.position = Vector3(x[1], 0, x[2])
		f.scale = Vector3.ONE * x[3]
		n.add_child(f)
	return l

func _tourner(n: Node3D, vers: Vector3) -> void:
	var d := vers - n.position
	if Vector2(d.x, d.z).length() > 0.05:
		n.rotation.y = atan2(-d.z, d.x)

func _allumer(n: Node3D, x: Array) -> void:
	for k in 2:
		var f := MeshInstance3D.new()
		var q := QuadMesh.new()
		q.size = Vector2(1.0, 1.5) if k == 0 else Vector2(5.5, 5.5)
		q.center_offset = Vector3(0, 0.68 if k == 0 else 0.4, 0)
		f.mesh = q
		f.material_override = _feu_vif if k == 0 else _halo
		f.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
		f.position = Vector3(x[0], x[1], x[2])
		f.scale = Vector3.ONE * x[3]
		n.add_child(f)

const BOUFFEES := 9
func _fumer(l: Array) -> void:
	var t := PackedFloat32Array()
	for o: Dictionary in l:
		if not FUMEES.has(o.m) or t.size() >= 16 * BOUFFEES * 40:
			continue
		var x: Array = FUMEES[o.m]
		var p := Vector3(o.p[0], o.p[1], o.p[2]) + Vector3(x[0], x[1], x[2]).rotated(Vector3.UP, o.r) * modeles.echelle(o.m)
		for k in BOUFFEES:
			t.append_array([1, 0, 0, p.x, 0, 1, 0, p.y, 0, 0, 1, p.z, fmod(float(k) / BOUFFEES + p.x * 0.37, 1.0), x[3] * 1.5, x[4], 0])
	_remplir(_fumees.multimesh, t, 16)

## Les pistes qui se creusent, et les routes pavées : cinq nombres par morceau.
func _tracer(l: Array) -> void:
	var pos := PackedVector3Array()
	var nor := PackedVector3Array()
	var col := PackedColorArray()
	var uv := PackedVector2Array()
	var uv2 := PackedVector2Array()
	for i in range(0, l.size(), 5):
		var a := Vector2(l[i], l[i + 1])
		var b := Vector2(l[i + 2], l[i + 3])
		var u := float(l[i + 4])
		var large := 0.85 if u >= 2.0 else 0.55 + 0.30 * u
		var teinte := Color8(0x97, 0x90, 0x86) if u >= 2.0 else Color8(0x8e, 0x80, 0x66).lerp(Color8(0x70, 0x61, 0x4e), u)
		var de_cote := (b - a).normalized().orthogonal() * large / 2.0
		for k in 3:
			var q := [a.lerp(b, k / 3.0), a.lerp(b, (k + 1) / 3.0)]
			var coins: Array[Vector3] = []
			for e: Vector2 in [q[0] + de_cote, q[1] + de_cote, q[1] - de_cote, q[0] - de_cote]:
				coins.append(Vector3(e.x, hauteur(e.x, e.y) + 0.05, e.y))
			for r in [0, 1, 2, 0, 2, 3]:
				pos.append(coins[r])
				nor.append(Vector3.UP)
				col.append(teinte)
				uv.append(Vector2(0.0 if r in [0, 1] else 1.0, u))
				uv2.append(Vector2(6.0 if u >= 2.0 else 7.0, 0.0))
	_pistes.mesh = Outils.maillage(pos, nor, col, uv, uv2)

# ── Les gens : deux par bande, là où elle travaille ; les autres vont et viennent au camp ──
func _peupler(v: Dictionary) -> void:
	var camp := Vector2(v.pcamp[0], v.pcamp[2])
	_lieux = [camp + Vector2(0.9, 0.9), camp + Vector2(-0.9, 0.7), camp + Vector2(0.2, -1.2)]
	for o: Dictionary in v.objets:
		if not o.get("voisine", false) and not (o.m.rstrip("0123456789!") in MOBILES) and Vector2(o.p[0], o.p[2]).distance_to(camp) < 9.0:
			_lieux.append(Vector2(o.p[0], o.p[2]))
	var au_travail: int = v.bandes.size() * PAR_BANDE
	var n := mini(au_travail + clampi(int(v.gens) / 8, 3, 10), _gens.size())
	for i in _gens.size():
		var g := _gens[i]
		var m: Vivant = g.noeud
		var cache := not m.visible
		m.visible = i < n
		m.veiller(i < n)
		if i >= n:
			continue
		g.ouvrage = i < au_travail
		if g.ouvrage:
			var b: Dictionary = v.bandes[i / PAR_BANDE]
			g.role = ROLES.get(b.a, FLANEURS.slice(5))[i % PAR_BANDE]
			g.ancre = Vector2(b.p[0], b.p[2]) + Vector2(0.55, 0.0).rotated(i * 2.1)
		else:
			g.role = FLANEURS[i % FLANEURS.size()]
			g.ancre = _lieux[i % _lieux.size()] + Vector2(0.9, 0.0).rotated(i * 2.4)
		if g.role[0] != "pecheur":
			g.ancre = au_sec(g.ancre)
		m.habiller(g.role[0], _materiau(int(v.couleur), false, true))
		if cache:
			m.position = Vector3(g.ancre.x, hauteur(g.ancre.x, g.ancre.y), g.ancre.y)
			m.rotation.y = i * 1.7
		g.but = g.ancre
		g.attente = 0.0

## L'image, du plus beau au plus léger. Un téléphone commence à 1.
## 1 : tout, sauf le sol, s'éclaire d'un seul coup, sans recevoir d'ombre ; le sol, qui les garde, lit trois fois moins d'images.
## 2 : plus d'ombres du tout, ni de touffes d'herbe ; des arbres simples et moins serrés.
const SOLS: Array[Shader] = [preload("res://scripts/terrain.gdshader"), preload("res://scripts/terrain_leger.gdshader"), preload("res://scripts/terrain_seul.gdshader")]
const PLANTES: Array[Shader] = [preload("res://scripts/plante.gdshader"), preload("res://scripts/plante_seul.gdshader")]
const EAUX: Array[Shader] = [preload("res://scripts/eau.gdshader"), preload("res://scripts/eau_seul.gdshader")]
const HERBES: Array[Shader] = [preload("res://scripts/herbe.gdshader"), preload("res://scripts/herbe_seul.gdshader")]
const PAVES: Array[Shader] = [preload("res://scripts/couleur.gdshader"), preload("res://scripts/couleur_seul.gdshader")]
const FLANCS: Array[Shader] = [preload("res://scripts/flanc.gdshader"), preload("res://scripts/flanc_seul.gdshader")]
const MODELES: Array[Shader] = [preload("res://scripts/modele.gdshader"), preload("res://scripts/modele_seul.gdshader"), preload("res://scripts/brise.gdshader"), preload("res://scripts/brise_seul.gdshader")]
func qualite(n: int) -> void:
	niveau = n
	_leger = n >= 2
	_sol.shader = SOLS[n]
	_vert.shader = PLANTES[mini(n, 1)]
	_eau.shader = EAUX[mini(n, 1)]
	for m: ShaderMaterial in [_herbe, _fleurs]:
		m.shader = HERBES[mini(n, 1)]
	_pave.shader = PAVES[n / 2]
	_flanc.shader = FLANCS[n / 2]
	for m: ShaderMaterial in _materiaux.values():
		_modeler(m)
	Vivant.cadence = [0.0, 0.05, 0.08][n]
	Vivant.loin = [0.0, 60.0, 42.0][n]
	Vivant.ombre = n == 0
	_soleil.shadow_enabled = n < 2
	get_viewport().msaa_3d = Viewport.MSAA_2X if n == 0 else Viewport.MSAA_DISABLED
	get_viewport().mesh_lod_threshold = [1.5, 4.0, 8.0][n]
	RenderingServer.directional_shadow_atlas_set_size(2048 if n == 0 else 1024, true)
	_tri = 0.0

func _modeler(m: ShaderMaterial) -> void:
	m.shader = MODELES[(2 if m.get_meta("brise") else 0) + mini(niveau, 1)]

## Un réglage n'est renvoyé que s'il change : écrire dans ce que la puce est en train de lire la fait attendre, surtout sur un téléphone.
var _brume := -1.0
var _dit := {}
func _dire(m: ShaderMaterial, nom: String, x: Variant) -> void:
	var cle := [m, nom]
	if _dit.get(cle) != x:
		_dit[cle] = x
		m.set_shader_parameter(nom, x)

func _process(dt: float) -> void:
	_temps += dt
	if Engine.get_process_frames() % 4 == 0:
		_vider_les_coques()
	for o: Dictionary in objets.values():
		var n: Node3D = o.noeud
		if o.genre in ["bateau", "barque", "navire"]:
			n.rotation.z = sin(_temps * 1.3 + o.base.x) * 0.04
			n.rotation.x = sin(_temps * 0.9 + o.base.z) * 0.03
		elif o.genre == "fauves":
			var a: float = _temps * 0.22
			var q := Vector2(o.base.x + cos(a) * 1.5, o.base.z + sin(a) * 1.5)
			n.position = Vector3(q.x, hauteur(q.x, q.y), q.y)
			n.rotation.y = -PI / 2.0 - a
			for b: Vivant in o.vivants: # chacune suit le terrain
				b.position.y = hauteur(b.global_position.x, b.global_position.z) - n.position.y
		elif GROUPES.has(o.genre): # ils marchent tant que leur groupe avance
			var marche: bool = n.position.distance_to(o.avant) > dt * 0.05
			o.avant = n.position
			if marche != o.marche:
				o.marche = marche
				for b: Vivant in o.vivants:
					b.jouer(("marche_outil" if b.tenue in AVEC_OUTIL else "marche") if marche else b.get_meta("repos"), 1.6 if marche else 1.0)
	for i in _gens.size():
		var g := _gens[i]
		var n: Vivant = g.noeud
		if n.visible:
			_marcher(g, n, i, dt)
	if regard:
		for k in 2:
			_touffes[k].visible = regard.distance < 46.0 and not _leger
			_dire(_touffes[k].material_override, "centre", Vector2(regard.cible.x, regard.cible.z) - Vector2(sin(regard.cap), cos(regard.cap)) * 2.0)
		if _flocons.visible:
			_dire(_chute, "centre", regard.cible.lerp(regard.position, 0.55))
		_soleil.directional_shadow_max_distance = clampf(regard.distance * 2.1 + 12.0, 28.0, [120.0, 60.0, 45.0][niveau])
		if absf(regard.distance - _brume) > 0.01:
			_brume = regard.distance
			RenderingServer.global_shader_parameter_set("brume_debut", _brume * 1.15 + 12.0)
			RenderingServer.global_shader_parameter_set("brume_fin", _brume * 2.4 + 130.0)
	_pleuvoir(dt)
	_depuis += dt
	if _a_eclairer and (_depuis > 0.1 or melange < 0.72):
		_eclairer()
	_tri -= dt
	if _tri <= 0.0 and regard:
		_tri = 0.3
		_alleger()

## Le nuanceur de l'eau apprend où sont les coques les plus proches de ce que l'on regarde.
func _vider_les_coques() -> void:
	var l := []
	for o: Dictionary in objets.values():
		if COQUES.has(o.genre) and regard and o.noeud.position.distance_to(regard.cible) < 45.0:
			l.append(o)
	if l.size() > 16:
		l.sort_custom(func(a: Dictionary, b: Dictionary) -> bool: return a.noeud.position.distance_squared_to(regard.cible) < b.noeud.position.distance_squared_to(regard.cible))
		l.resize(16)
	if l.is_empty() and _sans_coque:
		return
	_sans_coque = l.is_empty()
	var coques := PackedVector4Array()
	var largeurs := PackedFloat32Array()
	for o: Dictionary in l:
		var e: float = o.noeud.scale.x
		coques.append(Vector4(o.noeud.position.x, o.noeud.position.z, o.noeud.rotation.y, COQUES[o.genre][0] * e))
		largeurs.append(COQUES[o.genre][1] * e)
	_dire(_eau, "combien", l.size())
	coques.resize(16)
	largeurs.resize(16)
	_dire(_eau, "coques", coques)
	_dire(_eau, "largeurs", largeurs)

func _marcher(g: Dictionary, n: Vivant, i: int, dt: float) -> void:
	var ici := Vector2(n.position.x, n.position.z)
	var reste: Vector2 = g.but - ici
	if g.attente > 0.0:
		g.attente -= dt
		n.jouer(g.role[1])
		return
	if reste.length() < 0.08:
		g.attente = (7.0 if g.ouvrage else 3.0) + 5.0 * Outils.hacher(i, int(_temps))
		var tour: float = Outils.hacher(i * 7, int(_temps * 3.0))
		g.but = g.ancre + Vector2(0.5, 0).rotated(tour * TAU) if g.ouvrage else _lieux[int(tour * _lieux.size()) % _lieux.size()] + Vector2(0.9, 0).rotated(i * 2.4)
		if g.role[0] != "pecheur":
			g.but = au_sec(g.but)
		return
	# Qui change de travail court : on ne l'attend pas une minute.
	var loin := reste.length() > 3.0
	var vite: float = g.vitesse * (3.0 if loin else 1.0)
	n.jouer("marche_outil" if g.role[0] in AVEC_OUTIL else "marche", 1.7 if loin else 1.0)
	var pas: Vector2 = ici + reste.normalized() * minf(vite * dt, reste.length())
	n.position = Vector3(pas.x, maxf(hauteur(pas.x, pas.y), -0.12), pas.y)
	n.rotation.y = lerp_angle(n.rotation.y, atan2(reste.x, reste.y), minf(1.0, dt * 8.0))

## De loin, des arbres plus simples, puis un sur deux ; et l'on ne bouge que ce que l'on voit de près.
func _alleger() -> void:
	for g in _semis:
		var loin: float = maxf(0.0, regard.position.distance_to(g.centre) - 8.0)
		var mm: MultiMesh = g.noeud.multimesh
		var pres := not _leger and loin < ([20.0, 14.0, 0.0][niveau] as float) - (0.0 if g.pres else 4.0)
		if pres != g.pres or not mm.mesh:
			g.pres = pres
			mm.mesh = modeles.prendre(g.type if pres else g.type + "~")
		g.noeud.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_ON if loin < ([45.0, 26.0, 0.0][niveau] as float) else GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
		var n := ceili(mm.instance_count * (1.0 if loin < 70.0 else 0.7 if loin < 110.0 else 0.4) * ([1.0, 0.85, 0.65][niveau] as float))
		if mm.visible_instance_count != n:
			mm.visible_instance_count = n
	for g in _gens:
		if g.noeud.visible:
			g.noeud.veiller(_vu(g.noeud.position))
	for o: Dictionary in objets.values():
		if o.vivants:
			var oui := _vu(o.noeud.position)
			for b: Vivant in o.vivants:
				b.veiller(oui)
				b.visible = oui or regard.position.distance_to(o.noeud.position) < 90.0

func _vu(p: Vector3) -> bool:
	return regard.position.distance_to(p) < 62.0 and regard.is_position_in_frustum(p + Vector3(0, 0.4, 0))

## Sous chaque bande, un rond de la couleur de son travail.
func _preparer_ronds() -> void:
	var m := StandardMaterial3D.new()
	m.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	m.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	m.vertex_color_use_as_albedo = true
	m.cull_mode = BaseMaterial3D.CULL_DISABLED
	_ronds.material_override = m
	_ronds.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	add_child(_ronds)

func _cercler(bandes: Array) -> void:
	var pos := PackedVector3Array()
	var col := PackedColorArray()
	var deja := {}
	for b: Dictionary in bandes:
		var cle := Vector2(b.p[0], b.p[2])
		var n: int = deja.get(cle, 0) # plusieurs bandes au même endroit : des ronds l'un dans l'autre
		deja[cle] = n + 1
		var t := maxf(0.3, 1.0 - 0.2 * n) * 1.05
		var teinte := Color.hex(int(b.couleur) * 256 + 255)
		var bords: Array[Vector3] = []
		for i in 41:
			for r: float in [t - 0.05, t]:
				var q: Vector2 = cle + Vector2(r, 0).rotated(i * TAU / 40.0)
				bords.append(Vector3(q.x, maxf(hauteur(q.x, q.y), b.p[1] - 0.02) + 0.07, q.y))
		for i in 40:
			for k: int in [0, 1, 3, 0, 3, 2]:
				pos.append(bords[i * 2 + k])
				col.append(Color(teinte, 0.75))
	var nor := PackedVector3Array()
	nor.resize(pos.size())
	nor.fill(Vector3.UP)
	_ronds.mesh = Outils.maillage(pos, nor, col) if pos.size() else null

# ── Les combats ─────────────────────────────────────────────────────────────
var combat: Combat

## Joue un combat de la saison et attend qu'il soit fini, ou passé d'un toucher.
func batailler(b: Dictionary, suivre: Callable) -> void:
	combat = Combat.new(self, b)
	combat.pousse.connect(suivre)
	add_child(combat)
	var f := Vector2(b.front[0], b.front[1])
	for g in _gens: # ceux qui travaillaient là s'écartent en courant
		var ici := Vector2(g.noeud.position.x, g.noeud.position.z)
		if ici.distance_to(f) < 3.2:
			g.but = au_sec(f + (ici - f + Vector2(0.01, 0.01)).normalized() * 5.0)
			g.attente = 0.0
	_ouvrir_clairiere(f, 1.0)
	await combat.fini
	_ouvrir_clairiere(f, 0.0)
	combat.queue_free()
	combat = null

## Les arbres se couchent autour d'un combat, pour qu'on le voie, et se relèvent après.
func _ouvrir_clairiere(f: Vector2, but: float) -> void:
	var de := 1.0 - but
	create_tween().tween_method(func(x: float) -> void: _vert.set_shader_parameter("clairiere", Vector4(f.x, f.y, 3.4, x)), de, but, 0.7)

# ── Les cases où l'on peut poser, ou aller ──────────────────────────────────
var places := PackedFloat32Array()
func _preparer_permis() -> void:
	var mm := MultiMesh.new()
	mm.transform_format = MultiMesh.TRANSFORM_3D
	mm.use_colors = true
	var dalle := BoxMesh.new()
	dalle.size = Vector3(0.84, 0.05, 0.84)
	mm.mesh = dalle
	_permis.multimesh = mm
	var m := StandardMaterial3D.new()
	m.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	m.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	m.vertex_color_use_as_albedo = true
	_permis.material_override = m
	_permis.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	add_child(_permis)
	var anneau := TorusMesh.new()
	anneau.inner_radius = 0.82
	anneau.outer_radius = 1.0
	anneau.rings = 28
	anneau.ring_segments = 4
	_marque.mesh = anneau
	var a := StandardMaterial3D.new()
	a.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	a.albedo_color = Color(1.0, 0.93, 0.78)
	_marque.material_override = a
	_marque.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	_marque.scale = Vector3(1, 0.3, 1)
	_marque.visible = false
	add_child(_marque)

## `l` : cinq nombres par place, x, y, z, valeur de 0 à 1, numéro de la place. `large` : le côté d'une case.
func montrer_places(l: Array, large := 1.0) -> void:
	places = PackedFloat32Array(l)
	var mm := _permis.multimesh
	(mm.mesh as BoxMesh).size = Vector3(large * 0.84, 0.05, large * 0.84)
	mm.instance_count = places.size() / 5
	for i in mm.instance_count:
		mm.set_instance_transform(i, Transform3D(Basis.IDENTITY, Vector3(places[i * 5], places[i * 5 + 1] + 0.12, places[i * 5 + 2])))
		var x := places[i * 5 + 3]
		var c := Color(0.9, 0.42, 0.2).lerp(Color(0.95, 0.8, 0.3), x * 2.0) if x < 0.5 else Color(0.95, 0.8, 0.3).lerp(Color(0.42, 0.8, 0.25), x * 2.0 - 1.0)
		mm.set_instance_color(i, Color(c, 0.7 if large > 0.9 else 0.5))

## La case permise la plus proche, ou −1.
func place_pres(x: float, z: float) -> int:
	var mieux := -1
	var pres := 1.3
	for i in range(0, places.size(), 5):
		var e := Vector2(places[i] - x, places[i + 2] - z).length()
		if e < pres:
			pres = e
			mieux = int(places[i + 4])
	return mieux

## Le bâtiment que l'on s'apprête à poser, et les petites cases qu'il prendra. `d` vide : plus rien.
var _fantome: Node3D
var _fantome_de := ""
var _emprise := MeshInstance3D.new()
func fantomer(d: Dictionary) -> void:
	_emprise.visible = not d.is_empty()
	if _fantome and _fantome_de != d.get("m", ""):
		_fantome.queue_free()
		_fantome = null
	if d.is_empty():
		if _fantome_de:
			_vert.set_shader_parameter("clairiere", Vector4.ZERO)
		_fantome_de = ""
		return
	var p := Vector3(d.p[0], d.p[1], d.p[2])
	if not _fantome:
		_fantome_de = d.m
		_fantome = _forme(d.m, _materiau(_couleur, false, false, false, d.m in ETALES, d.m == "champ")) if modeles.connait(d.m) else Node3D.new()
		_fantome.scale = Vector3.ONE * modeles.echelle(d.m)
		add_child(_fantome)
		if not _emprise.is_inside_tree():
			var m := StandardMaterial3D.new()
			m.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
			m.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
			m.cull_mode = BaseMaterial3D.CULL_DISABLED
			m.albedo_color = Color(1.0, 0.95, 0.82, 0.62)
			_emprise.material_override = m
			_emprise.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
			add_child(_emprise)
	_fantome.position = p
	_vert.set_shader_parameter("clairiere", Vector4(p.x, p.z, maxf(d.cote[0], d.cote[1]) / 2.0 + 2.0, 1.0)) # les arbres s'écartent pour le laisser voir
	_fantome.rotation.y = d.r
	var pas := 0.5 if d.cote[0] != 1.0 or d.cote[1] != 1.0 else 1.0
	var pos := PackedVector3Array()
	for y in roundi(d.cote[1] / pas):
		for x in roundi(d.cote[0] / pas):
			var a := Vector2(p.x - d.cote[0] / 2.0 + x * pas, p.z - d.cote[1] / 2.0 + y * pas)
			for q: Vector2 in [Vector2(0.06, 0.06), Vector2(0.94, 0.06), Vector2(0.94, 0.94), Vector2(0.06, 0.06), Vector2(0.94, 0.94), Vector2(0.06, 0.94)]:
				var c := a + q * pas
				pos.append(Vector3(c.x, maxf(hauteur(c.x, c.y), 0.0) + 0.16, c.y))
	_emprise.mesh = Outils.maillage(pos, _debout(pos.size()))

func tenu() -> Vector3:
	return _fantome.position if _fantome else Vector3.ZERO

func marquer(c: int) -> void:
	_marque.visible = c >= 0
	if c >= 0:
		for o: Dictionary in objets.values():
			if o.c == c and o.modele != "tente":
				_marque.position = Vector3(o.noeud.position.x, maxf(o.noeud.position.y, 0.0) + 0.14, o.noeud.position.z)
				return
		var x := c % cote + 0.5 - cote / 2.0
		var z := c / cote + 0.5 - cote / 2.0
		_marque.position = Vector3(x, maxf(hauteur(x, z), 0.0) + 0.1, z)

func lieu(c: int) -> Vector3:
	var x := c % cote + 0.5 - cote / 2.0
	var z := c / cote + 0.5 - cote / 2.0
	return Vector3(x, maxf(hauteur(x, z), 0.0), z)

# ── Toucher ─────────────────────────────────────────────────────────────────
## La case touchée : un objet sous le doigt d'abord, sinon le sol ; −1 hors de la carte.
func toucher(ecran: Vector2, objets_aussi: bool) -> int:
	if objets_aussi:
		var mieux := -1
		var pres := 30.0
		for o: Dictionary in objets.values():
			var p: Vector3 = o.noeud.position + Vector3(0, 0.5, 0)
			if o.modele == "tente" or regard.is_position_behind(p):
				continue
			var e := regard.unproject_position(p).distance_to(ecran)
			if e < pres:
				pres = e
				mieux = o.c
		if mieux >= 0:
			return mieux
	var s: Variant = sol(ecran)
	return case_de(s.x, s.z) if s != null else -1

func sol(ecran: Vector2) -> Variant:
	var p := regard.project_ray_origin(ecran)
	var vers := regard.project_ray_normal(ecran)
	for k in 1400:
		p += vers * 0.2
		if absf(p.x) < cote / 2.0 and absf(p.z) < cote / 2.0 and p.y <= maxf(hauteur(p.x, p.z), 0.0):
			return p
		if p.y < -6.0:
			break
	return null
