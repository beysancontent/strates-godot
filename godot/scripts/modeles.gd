class_name Modeles
extends RefCounted
## Ce que Blender a sculpté (dossier blender/), rangé par outils/ranger.gd : les formes fixes, les gens, les bêtes, et leurs matières.

# La taille de chaque genre de bâtiment sur la carte, comme ECHELLE_BATI dans js/rendu.js.
const ECHELLES := {hutte = 1.9, sechoir = 1.8, reserve = 1.9, bateau = 1.95, champ = 1.3, enclos = 1.4, ponton = 1.6, cercle = 1.5, atelier = 1.65, poterie = 1.65, tissage = 1.65, pelleterie = 1.65, grenier = 1.7, pont = 1.5, maison = 1.6, marche = 1.5, phare = 1.7, trou = 1.95, palissade = 1.75, tour = 1.7, repaire = 1.9, poste = 1.8, barque = 1.8, logis = 1.6, navire = 1.9, puits = 1.2, abri = 1.1, hameau = 1.75, canal = 1.3, rempart = 1.6, sanctuaire = 1.55, scierie = 1.55, digue = 1.45, jauge = 1.5, braises = 1.3, volcan = 1.5, cratere = 1.5, colosse = 1.7, arbre = 1.75, geant = 1.6, cairn = 1.75, porte = 1.6, mat = 1.75, feu = 1.6, tente = 1.6}

# Les portraits des fiches, photographiés par outils/vignettes.gd : six par rangée.
const VIGNETTES := ["hutte", "bateau", "sechoir", "reserve", "champ", "enclos", "ponton", "atelier", "cercle", "grenier", "pont", "maison", "marche", "phare", "eclaireur", "poterie", "tissage", "palissade", "tour", "puits", "abri", "hameau", "canal", "rempart", "sanctuaire", "scierie", "digue", "colosse", "arbre", "geant", "cairn", "porte", "mat", "tente", "navire", "logis"]
const COTE_VIGNETTE := 160

var _formes: Dictionary
var gens: Resource
var betes: Resource
var _matieres: Texture2DArray
var _feuillages: Texture2DArray

func _init() -> void:
	_formes = load("res://donnees/formes.res").get_meta("maillages")
	gens = load("res://donnees/gens.res")
	betes = load("res://donnees/betes.res")
	# Douze tuiles l'une sous l'autre : relief en rouge et vert, clair-obscur en bleu.
	_matieres = _empiler("res://donnees/matieres.bin", Image.FORMAT_RGB8)
	RenderingServer.global_shader_parameter_set("matieres", _matieres)
	# Quatre feuillages découpés : rameau, branche de sapin, palme, broussaille.
	_feuillages = _empiler("res://donnees/feuillages.bin", Image.FORMAT_RGBA8)
	RenderingServer.global_shader_parameter_set("feuillages", _feuillages)

static func _empiler(chemin: String, format: Image.Format) -> Texture2DArray:
	var bande := Image.new()
	bande.load_webp_from_buffer(FileAccess.get_file_as_bytes(chemin))
	bande.convert(format)
	var c := bande.get_width()
	var tuiles: Array[Image] = []
	for i in bande.get_height() / c:
		var t := bande.get_region(Rect2i(0, i * c, c, c))
		t.generate_mipmaps()
		tuiles.append(t)
	var r := Texture2DArray.new()
	r.create_from_images(tuiles)
	return r

static var _planche: Texture2D

static func vignette(cle: String) -> Texture2D:
	var i := VIGNETTES.find(genre(cle))
	if i < 0:
		return null
	if not _planche:
		var im := Image.new()
		im.load_webp_from_buffer(FileAccess.get_file_as_bytes("res://donnees/vignettes.bin"))
		im.generate_mipmaps()
		_planche = ImageTexture.create_from_image(im)
	var t := AtlasTexture.new()
	t.atlas = _planche
	t.region = Rect2(i % 6 * COTE_VIGNETTE, i / 6 * COTE_VIGNETTE, COTE_VIGNETTE, COTE_VIGNETTE)
	return t

static func genre(cle: String) -> String:
	return cle.trim_suffix("!").trim_suffix("Actif").rstrip("0123456789")

func connait(cle: String) -> bool:
	return _formes.has(cle.trim_suffix("!"))

func echelle(cle: String) -> float:
	return ECHELLES.get(genre(cle), 1.7)

func prendre(cle: String) -> Mesh:
	return _formes.get(cle.trim_suffix("!"), _formes.chantier)
