extends SceneTree
## Range les modèles sortis de Blender dans donnees/, comprimés et avec leurs versions allégées pour le lointain.
##   Godot --headless --path godot --script res://outils/ranger.gd -- /chemin/des/glb
## Lancé par outils/sculpter.mjs, après les scripts de blender/.

const UNE_FOIS := ["frapper", "piquer", "parer", "touche", "tomber", "mordre", "mordre_croc", "tomber_croc"] # les autres gestes tournent en rond

func _init() -> void:
	var d := OS.get_cmdline_user_args()[0]
	var fixes := {}
	for f in ["batiments", "nature"]:
		var racine := _lire("%s/%s.glb" % [d, f])
		for m in _corps(racine):
			if str(m.name) in ["mouton", "chevre", "vache"]: # ceux de betes.py bougent
				continue
			fixes[str(m.name)] = _alleger(m.mesh, f != "nature" and not str(m.name).begins_with("champ"))
		racine.free()
	_garder({maillages = fixes}, "res://donnees/formes.res")
	for f in ["gens", "betes"]:
		var racine := _lire("%s/%s.glb" % [d, f])
		var corps := {}
		var peau: Skin
		for m in _corps(racine):
			corps[str(m.name)] = _alleger(m.mesh)
			peau = m.skin
			m.get_parent().remove_child(m)
			m.free()
		var joueur: AnimationPlayer = racine.find_children("*", "AnimationPlayer", true, false)[0]
		joueur.name = "Gestes"
		for a in joueur.get_animation_list():
			joueur.get_animation(a).loop_mode = Animation.LOOP_NONE if a in UNE_FOIS else Animation.LOOP_LINEAR
		for n in racine.find_children("*", "", true, false):
			n.owner = racine
		var scene := PackedScene.new()
		scene.pack(racine)
		_garder({maillages = corps, peau = peau, squelette = scene}, "res://donnees/%s.res" % f)
		racine.free()
	quit()

func _lire(chemin: String) -> Node:
	var doc := GLTFDocument.new()
	var etat := GLTFState.new()
	if doc.append_from_file(chemin, etat) != OK:
		push_error("Illisible : " + chemin)
		quit(1)
	return doc.generate_scene(etat, 30)

## Selon qu'il y a un squelette ou non, Godot rend l'une ou l'autre classe.
func _corps(racine: Node) -> Array:
	return racine.find_children("*", "ImporterMeshInstance3D", true, false) + racine.find_children("*", "MeshInstance3D", true, false)

## Les plantes ont déjà leur forme de loin : on ne simplifie pas un feuillage découpé, ni un champ, que la pente plie.
func _alleger(m: Resource, simplifier := true) -> ArrayMesh:
	var t: Array = m.get_surface_arrays(0) if m is ImporterMesh else m.surface_get_arrays(0)
	t[Mesh.ARRAY_TANGENT] = null
	for c in [Mesh.ARRAY_TEX_UV, Mesh.ARRAY_TEX_UV2]: # le format glTF compte la hauteur à l'envers
		var uv: PackedVector2Array = t[c]
		for i in uv.size():
			uv[i].y = 1.0 - uv[i].y
		t[c] = uv
	var r := ArrayMesh.new()
	# Un corps qui a un squelette ne se comprime pas : Godot 4.5 en tord les membres.
	var serre := 0 if t[Mesh.ARRAY_BONES] else Mesh.ARRAY_FLAG_COMPRESS_ATTRIBUTES
	r.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, t, [], _lointains(t, m.get_aabb().get_longest_axis_size() if m is ArrayMesh else 1.7) if simplifier else {}, serre)
	return r

## Des versions de moins en moins détaillées, que Godot choisit selon la taille à l'écran.
## Nos arêtes vives séparent tous les triangles : on simplifie donc la forme soudée, puis chaque coin reprend, parmi les
## sommets d'origine au même endroit, celui dont la face regarde comme la sienne.
func _lointains(t: Array, taille: float) -> Dictionary:
	var st := SurfaceTool.new()
	st.begin(Mesh.PRIMITIVE_TRIANGLES)
	var ici := {}
	for i: int in t[Mesh.ARRAY_INDEX]:
		var p: Vector3 = t[Mesh.ARRAY_VERTEX][i]
		st.add_vertex(p)
		if not ici.has(p):
			ici[p] = {}
		ici[p][i] = true
	st.index()
	var pos: PackedVector3Array = st.commit_to_arrays()[Mesh.ARRAY_VERTEX]
	var lods := {}
	var avant: int = t[Mesh.ARRAY_INDEX].size()
	for e: float in [0.004, 0.010, 0.022, 0.05]:
		var l := st.generate_lod(e)
		if l.size() > avant * 0.75 or l.size() < 36:
			continue
		avant = l.size()
		var fin := PackedInt32Array()
		for k in range(0, l.size(), 3):
			var n := (pos[l[k + 2]] - pos[l[k]]).cross(pos[l[k + 1]] - pos[l[k]]).normalized()
			for q in 3:
				var mieux := -1
				var score := -9.0
				for i: int in ici[pos[l[k + q]]]:
					var d := n.dot(t[Mesh.ARRAY_NORMAL][i])
					if d > score:
						score = d
						mieux = i
				fin.append(mieux)
		lods[e * taille] = fin
	return lods

func _garder(quoi: Dictionary, chemin: String) -> void:
	var r := Resource.new()
	for k: String in quoi:
		r.set_meta(k, quoi[k])
	if ResourceSaver.save(r, chemin, ResourceSaver.FLAG_COMPRESS) != OK:
		push_error("Impossible d'écrire " + chemin)
	print(chemin, " : ", FileAccess.get_file_as_bytes(chemin).size() / 1024, " Ko")
