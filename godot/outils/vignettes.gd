extends SceneTree
## Photographie chaque bâtiment pour les fiches, dans donnees/vignettes.bin. Il faut un écran, vrai ou simulé, et l'affichage OpenGL :
##   xvfb-run -a Godot --path godot --rendering-driver opengl3 --script res://outils/vignettes.gd

func _init() -> void:
	_photographier()

func _photographier() -> void:
	await process_frame
	var c := Modeles.COTE_VIGNETTE
	var modeles := Modeles.new()
	RenderingServer.global_shader_parameter_set("voute", Vector3(0.40, 0.40, 0.42))
	RenderingServer.global_shader_parameter_set("brume_debut", 500.0)
	RenderingServer.global_shader_parameter_set("brume_fin", 900.0)
	var planche := Image.create_empty(c * 6, c * ceili(Modeles.VIGNETTES.size() / 6.0), false, Image.FORMAT_RGBA8)
	var studio := SubViewport.new()
	studio.size = Vector2i(c, c) * 2
	studio.transparent_bg = true
	studio.msaa_3d = Viewport.MSAA_4X
	studio.own_world_3d = true
	studio.render_target_update_mode = SubViewport.UPDATE_ALWAYS
	root.add_child(studio)
	var soleil := DirectionalLight3D.new()
	studio.add_child(soleil)
	soleil.light_energy = 1.0
	soleil.look_at_from_position(Vector3(0.1, 0.9, 0.9), Vector3.ZERO)
	var oeil := Camera3D.new()
	oeil.projection = Camera3D.PROJECTION_ORTHOGONAL
	studio.add_child(oeil)
	var m := ShaderMaterial.new()
	m.shader = load("res://scripts/modele.gdshader")
	m.set_shader_parameter("tribu", Vector3(0.706, 0.275, 0.169))
	for i in Modeles.VIGNETTES.size():
		var nom: String = Modeles.VIGNETTES[i]
		var n: Node3D
		var boite: AABB
		if nom == "eclaireur":
			var v := Vivant.new(modeles.gens, 1.0)
			studio.add_child(v)
			v.habiller(nom, m)
			v.jouer("garde")
			v.rotation.y = 0.9
			n = v
			boite = AABB(Vector3(-0.5, 0, -0.5), Vector3(1.0, 1.75, 1.0))
		else:
			var f := MeshInstance3D.new()
			f.mesh = modeles.prendre(nom + "1" if nom == "logis" else nom)
			f.material_override = m
			studio.add_child(f)
			n = f
			boite = f.mesh.get_aabb()
			boite.position.y = maxf(boite.position.y, -0.12)
		var vers := Vector3(1.0, 0.72, 1.25).normalized()
		oeil.look_at_from_position(boite.get_center() + vers * 12.0, boite.get_center())
		# Le cadre serre ce que l'on voit : les huit coins, vus de la caméra.
		var bas := Vector2(INF, INF)
		var haut := -bas
		for k in 8:
			var q := oeil.global_transform.affine_inverse() * boite.get_endpoint(k)
			bas = bas.min(Vector2(q.x, q.y))
			haut = haut.max(Vector2(q.x, q.y))
		oeil.size = maxf(haut.x - bas.x, haut.y - bas.y) * 0.96
		oeil.position += oeil.basis.x * (bas.x + haut.x) / 2.0 + oeil.basis.y * (bas.y + haut.y) / 2.0
		for k in 4:
			await process_frame
		var im := studio.get_texture().get_image()
		im.convert(Image.FORMAT_RGBA8)
		im.resize(c, c, Image.INTERPOLATE_LANCZOS)
		planche.blit_rect(im, Rect2i(0, 0, c, c), Vector2i(i % 6 * c, i / 6 * c))
		n.free()
	var f := FileAccess.open("res://donnees/vignettes.bin", FileAccess.WRITE)
	f.store_buffer(planche.save_webp_to_buffer(true, 0.86))
	f.close()
	var voir := Image.create_empty(planche.get_width(), planche.get_height(), false, Image.FORMAT_RGBA8)
	voir.fill(Color(0.2, 0.17, 0.14))
	voir.blend_rect(planche, Rect2i(Vector2i.ZERO, planche.get_size()), Vector2i.ZERO)
	if OS.get_cmdline_user_args().size():
		voir.save_png(OS.get_cmdline_user_args()[0])
	print("res://donnees/vignettes.bin : %d Ko" % (FileAccess.get_file_as_bytes("res://donnees/vignettes.bin").size() / 1024))
	quit()
