class_name Combat
extends Node3D
## Un combat que les règles ont déjà décidé, joué sur la carte : ils accourent, on se fait face, on frappe, on pare, on tombe, puis les vaincus s'enfuient.

signal pousse(part: float)      # qui a le dessus, de 0 (eux) à 1 (nous)
signal fini

const NOTRES := ["garde", "chasseur", "garde", "bucheron", "garde", "chasseur", "garde"]
const COUPS := {garde = "piquer", chasseur = "piquer", eclaireur = "piquer", bucheron = "frapper", brigand = "frapper"}
const COURSE := 2.5
const MELEE := 4.8

var _carte: Node3D
var _b: Dictionary
var _qui: Array[Dictionary] = []
var _temps := 0.0
var _phase := ""
var _depuis := 0.0
var _vers := Vector2.RIGHT      # du front vers ceux qui attaquent
var _front := Vector2.ZERO
var _chutes: Array[Dictionary] = []
var _nous_gagnons := true
var _promis: Array[Array] = []   # ce qui doit arriver, et quand
var _hasard := RandomNumberGenerator.new()
var _eclat: StandardMaterial3D

func _init(carte: Node3D, bataille: Dictionary) -> void:
	_carte = carte
	_b = bataille
	_hasard.seed = int(bataille.eux) * 97 + int(bataille.nous)
	_front = Vector2(bataille.front[0], bataille.front[1])
	_vers = Vector2(bataille.vers[0], bataille.vers[1]).normalized()

func _ready() -> void:
	var g := GradientTexture2D.new()
	g.fill = GradientTexture2D.FILL_RADIAL
	g.fill_from = Vector2(0.5, 0.5)
	g.fill_to = Vector2(1.0, 0.5)
	g.gradient = Gradient.new()
	g.gradient.set_color(0, Color.WHITE)
	g.gradient.set_color(1, Color(1, 1, 1, 0))
	_eclat = StandardMaterial3D.new()
	_eclat.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	_eclat.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	_eclat.billboard_mode = BaseMaterial3D.BILLBOARD_ENABLED
	_eclat.billboard_keep_scale = true
	_eclat.albedo_texture = g
	_nous_gagnons = _b.issue in ["deloges", "repousses"]
	# Ceux qui se battent sur la carte : un pour trois ou quatre, en gardant qui est le plus nombreux.
	var plus := maxf(_b.force, _b.nous)
	var n_eux := clampi(roundi(6.0 * _b.force / plus), 2, 6)
	var n_nous := 0 if _b.abri else clampi(roundi(6.0 * _b.nous / plus), 2, 6)
	if _b.genre == "fauves":
		n_eux = clampi(int(_b.eux), 2, 5)
	_ranger(n_eux, n_nous)
	var morts := clampi(ceili(float(_b.morts) / maxf(1.0, _b.nous) * n_nous), 0, maxi(0, n_nous - 1)) if _b.morts else 0
	var tombent := maxi(1, roundi(n_eux * (0.45 if _b.issue == "deloges" else 0.3))) if _nous_gagnons and not (_b.genre == "fauves" and _b.issue == "repousses") else 0
	for x in [[0, tombent], [1, morts]]:
		for k in x[1]:
			_chutes.append({camp = x[0], quand = 1.3 + 3.0 * (k + 0.5 * x[0] + 0.3) / (x[1] + 0.5)})
	_passer_a("course")

## Chacun a son vis-à-vis ; ceux qui sont de trop l'entourent.
func _ranger(n_eux: int, n_nous: int) -> void:
	var de_cote := _vers.orthogonal()
	var attaque_nous: bool = _b.nous_attaquons
	var moins := maxi(1, mini(n_eux, n_nous))
	var ecart := 1.06 if _b.genre == "fauves" else 0.72
	for camp in 2:
		var n: int = n_nous if camp else n_eux
		var devant := 1.0 if (camp == 1) == attaque_nous else -1.0
		for i in n:
			var rang := i % moins
			var place := _front + de_cote * (rang - (moins - 1) / 2.0) * 1.05 + _vers * devant * ecart / 2.0
			if i >= moins: # en plus : de biais, contre le même
				var autre := place - _vers * devant * ecart
				place = autre + (_vers * devant * ecart * 1.05).rotated((1.0 if (rang * 2 >= moins) else -1.0) * 0.95 * devant * (1 + i / (moins * 2)))
			var tenue: String = _b.espece if camp == 0 and _b.genre == "fauves" else _b.genre if camp == 0 else NOTRES[i % NOTRES.size()]
			var bete: bool = camp == 0 and _b.genre == "fauves"
			var v := Vivant.new(_carte.modeles.betes if bete else _carte.modeles.gens, 0.82 if bete else 0.46 + 0.03 * _hasard.randf())
			v.habiller(tenue, _carte._materiau(int(_b.get("couleur", 0x4a3f3a)) if camp == 0 else int(_b.notre_couleur), false, true))
			add_child(v)
			var depart: Vector2 = place + _vers * devant * (_b.elan if devant > 0.0 else 2.6) + de_cote * (_hasard.randf() - 0.5) * 1.2
			# Comment on les reçoit : on tient sa place, on sort des fourrés quand ils passent, ou on leur court dessus.
			var tactique := int(_b.get("tactique", 0)) if camp == 1 and not attaque_nous else -1
			var attend := 0.0
			match tactique:
				0:
					depart = place + _vers * devant * 0.05
				1:
					depart = place + de_cote * (1.0 if i % 2 else -1.0) * (2.6 + 0.5 * _hasard.randf()) + _vers * (0.6 + 0.5 * _hasard.randf())
					attend = maxf(0.0, (_b.elan - 1.4) / COURSE)
				2:
					depart = place + _vers * devant * (3.6 + 0.6 * _hasard.randf()) + de_cote * (_hasard.randf() - 0.5) * 0.8
			_qui.append({attend = attend, v = v, camp = camp, p = depart, place = place, but = place, contre = -1, etat = "court", occupe = 0.0, prochain = 0.3 + _hasard.randf() * 0.9, vite = COURSE * (0.9 + 0.2 * _hasard.randf()), bete = bete,
				coup = ("mordre_croc" if tenue == "crocodile" else "mordre") if bete else COUPS.get(tenue, "piquer"), chute = "tomber_croc" if tenue == "crocodile" else "tomber", rang = rang, elan = 0.0, regarde = -_vers * devant})
	for x in _qui:
		x.contre = _vis_a_vis(x)

func _plus_tard(dans: float, quoi: Callable) -> void:
	_promis.append([_temps + dans, quoi])

func _vis_a_vis(x: Dictionary) -> int:
	var mieux := -1
	var pres := INF
	for i in _qui.size():
		var y := _qui[i]
		if y.camp != x.camp and y.etat != "mort" and x.place.distance_to(y.place) < pres:
			pres = x.place.distance_to(y.place)
			mieux = i
	return mieux

func _passer_a(phase: String) -> void:
	_phase = phase
	_depuis = 0.0
	if phase == "issue":
		pousse.emit(1.0 if _nous_gagnons else 0.0)
		for x in _qui:
			if x.etat == "mort":
				continue
			var gagne: bool = (x.camp == 1) == _nous_gagnons
			if gagne and _nous_gagnons:
				x.etat = "joie"
				x.occupe = _hasard.randf() * 0.35
			elif gagne: # ils vont se servir, puis repartent
				x.etat = "pille"
				x.but = Vector2(_b.p[0], _b.p[1]) + Vector2(0.9, 0).rotated(_hasard.randf() * TAU) if not _b.nous_attaquons else x.p
			else:
				x.etat = "fuit"
				var devant := 1.0 if (x.camp == 1) == bool(_b.nous_attaquons) else -1.0
				x.but = x.p + (_vers * devant).rotated((_hasard.randf() - 0.5) * 0.7) * 9.0
				x.occupe = _hasard.randf() * 0.25

func passer() -> void:
	if _phase != "fin":
		_phase = "fin"
		fini.emit()

func _process(brut: float) -> void:
	var dt := minf(brut, 0.1)
	_temps += dt
	_depuis += dt
	for x: Array in _promis.filter(func(y: Array) -> bool: return y[0] <= _temps):
		_promis.erase(x)
		x[1].call()
	match _phase:
		"course":
			if _qui.all(func(x: Dictionary) -> bool: return x.etat != "court") or _depuis > 4.5:
				_passer_a("melee" if not _b.abri else "issue")
		"melee":
			_battre(dt)
			if _depuis > MELEE and _chutes.is_empty() or _depuis > MELEE + 2.5:
				_passer_a("issue")
		"issue":
			if _depuis > (3.0 if _nous_gagnons else 4.2):
				passer()
	for x in _qui:
		_mener(x, dt)

func _battre(dt: float) -> void:
	for x in _qui:
		if x.etat != "garde":
			continue
		x.prochain -= dt
		if x.prochain > 0.0 or x.occupe > 0.0:
			continue
		if x.contre < 0 or _qui[x.contre].etat == "mort":
			x.contre = _vis_a_vis(x)
			if x.contre < 0:
				continue
			var y := _qui[x.contre]
			x.but = y.place + (x.p - y.place).normalized() * 0.7
			if x.p.distance_to(x.but) > 0.25:
				x.etat = "court"
				x.prochain = 0.2
				continue
		var cible := _qui[x.contre]
		if cible.occupe > 0.0 or cible.etat != "garde":
			x.prochain = 0.12
			continue
		var duree: float = x.v.faire(x.coup, 0.95 + 0.2 * _hasard.randf())
		x.occupe = duree
		x.elan = duree
		x.prochain = duree + 0.35 + _hasard.randf() * 1.0
		cible.occupe = maxf(cible.occupe, duree * 0.54)
		_plus_tard(duree * 0.52, _toucher.bind(x, cible))
	pousse.emit(clampf(0.5 + (0.32 if _nous_gagnons else -0.32) * _depuis / MELEE + 0.07 * sin(_temps * 5.0), 0.05, 0.95))

func _toucher(x: Dictionary, cible: Dictionary) -> void:
	if _phase == "fin" or cible.etat != "garde":
		return
	var milieu: Vector2 = cible.p.lerp(x.p, 0.35)
	for k in _chutes.size():
		if _chutes[k].camp == cible.camp and _depuis >= _chutes[k].quand:
			_chutes.remove_at(k)
			cible.etat = "mort"
			cible.v.faire(cible.chute)
			_jaillir(milieu, 0.5, Color(1.0, 0.93, 0.72), 0.55, 0.22)
			_plus_tard(0.55, func() -> void: _poudrer(cible.p - cible.regarde * 0.25))
			return
	var pare: bool = not cible.bete and _hasard.randf() < 0.6
	cible.occupe = cible.v.faire("parer" if pare else "touche") if cible.chute != "tomber_croc" else 0.3
	cible.prochain = maxf(cible.prochain, cible.occupe * 0.7)
	if not pare:
		cible.p -= cible.regarde * 0.07
	_jaillir(milieu, 0.45, Color(1.0, 0.85, 0.45) if pare else Color(1, 1, 1), 0.42 if pare else 0.5, 0.18)

func _mener(x: Dictionary, dt: float) -> void:
	var v: Vivant = x.v
	x.occupe = maxf(0.0, x.occupe - dt)
	x.elan = maxf(0.0, x.elan - dt)
	if x.attend > 0.0: # tapi : on ne bondit que lorsqu'ils sont à portée
		x.attend -= dt
		v.jouer("en_garde")
		v.scale.y = v.scale.x * 0.72
		v.rotation.y = atan2(_front.x - x.p.x, _front.y - x.p.y)
		v.position = Vector3(x.p.x, maxf(_carte.hauteur(x.p.x, x.p.y), -0.12), x.p.y)
		if x.attend <= 0.0:
			v.scale.y = v.scale.x
		return
	var cap := v.rotation.y
	match x.etat:
		"court", "fuit", "pille":
			var reste: Vector2 = x.but - x.p
			if x.etat == "pille" and x.occupe > 0.0:
				v.jouer("cueillir" if not x.bete else "brouter", 1.6)
			elif reste.length() < 0.06:
				if x.etat == "court":
					x.etat = "garde"
				elif x.etat == "pille" and not x.get("servi", false):
					x.servi = true
					x.occupe = 1.3
					x.but = x.p + _vers.rotated((_hasard.randf() - 0.5) * 0.5) * 9.0
				else:
					v.jouer("en_garde")
			elif x.etat != "fuit" or x.occupe <= 0.0:
				v.jouer("courir")
				x.p += reste.normalized() * minf(x.vite * (1.15 if x.etat == "fuit" else 1.0) * dt, reste.length())
				cap = atan2(reste.x, reste.y)
		"garde":
			if x.occupe <= 0.0:
				v.jouer("en_garde")
			var face: Vector2 = _qui[x.contre].p - x.p if x.contre >= 0 else x.regarde
			x.regarde = face.normalized()
			cap = atan2(face.x, face.y)
		"joie":
			if x.occupe <= 0.0:
				v.jouer("victoire")
	v.rotation.y = lerp_angle(v.rotation.y, cap, 1.0 - exp(-dt * 11.0))
	# Il se fend en frappant, et revient.
	var avance: float = sin(clampf(x.elan, 0.0, 0.7) / 0.7 * PI) * (0.22 if x.bete else 0.13)
	var q: Vector2 = x.p + x.regarde * avance
	v.position = Vector3(q.x, maxf(_carte.hauteur(q.x, q.y), -0.12), q.y)

## Un éclat là où le coup porte.
func _jaillir(ou: Vector2, haut: float, teinte: Color, taille: float, duree: float) -> void:
	var m := MeshInstance3D.new()
	m.mesh = QuadMesh.new()
	var mat: StandardMaterial3D = _eclat.duplicate()
	mat.albedo_color = teinte
	m.material_override = mat
	m.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	add_child(m)
	m.position = Vector3(ou.x, _carte.hauteur(ou.x, ou.y) + haut, ou.y)
	m.scale = Vector3.ONE * taille * 0.4
	var t := create_tween().set_parallel()
	t.tween_property(m, "scale", Vector3.ONE * taille, duree).set_ease(Tween.EASE_OUT)
	t.tween_property(mat, "albedo_color:a", 0.0, duree)
	t.chain().tween_callback(m.queue_free)

func _poudrer(ou: Vector2) -> void:
	for k in 4:
		var a := k * TAU / 4.0 + 0.4
		_jaillir(ou + Vector2(0.22, 0).rotated(a), 0.08, Color(0.72, 0.62, 0.46, 0.7), 0.6, 0.6)
