extends CanvasLayer
## L'habillage, pensé pour un pouce : les réserves en haut, les alertes sur le côté, les ordres en bas, et la fin de la saison dans un grand bouton rond.
## Il ne sait rien des règles : il montre des fiches et renvoie des demandes.

signal demande(quoi: String, valeur: Variant)

const DALLE := Color(0.114, 0.102, 0.09, 0.93)
const TEXTE := Color(0.953, 0.933, 0.902)
const DOUX := Color(0.78, 0.74, 0.68)
const OCRE := Color(0.706, 0.275, 0.169)
const OR := Color(0.95, 0.78, 0.36)
const VERT := Color(0.60, 0.83, 0.42)
const ROUGE := Color(0.98, 0.54, 0.42)
const SAISONS := ["printemps", "ete", "automne", "hiver"]
const CIELS := [Color(0.62, 0.85, 0.43), Color(0.95, 0.82, 0.36), Color(0.93, 0.55, 0.27), Color(0.75, 0.87, 0.95)]
const BORDS := {danger = Color(0.93, 0.4, 0.27), chantier = Color(0.95, 0.82, 0.36), bien = Color(0.55, 0.78, 0.36)}
const RANGS := ["danger", "nous", "chantier", "bien", "voisine", "quartier"]
const FAMILLES := [["Manger", "manger", "vivres"], ["Loger", "loger", "toit"], ["Produire", "produire", "produire"], ["Défendre", "defendre", "bouclier"]]
const METIERS := {cueillette = "panier", chasse = "arc", peche = "poisson", bois = "bois", pierre = "pierre", garde = "bouclier"}
const GESTES := {"#": "bouclier", "fo": "epees", "ab": "toit", "rp": "epees", ">": "boussole", "l": "oeil", "a": "fleche", "d": "marteau", "t": "produire", "f": "fete", "pr": "etoile", "ex": "fleche", "ar": "arc", "iv": "etoile", "ap": "savoir", "en": "parole", "bu": "objectif", "un": "fete", "so": "epees", "e": "echange", "r": "parole", "?": "parole"}
const LARGE := 460.0 # au-delà, les panneaux laissent la carte libre

var feuille := ""        # ce que montre la feuille du bas : fiche, cartes, travail…
var case_montree := -1
var onglet := "village"   # celui du panneau « Tribu »
var _racine := Control.new()
var _noms := Control.new()
var _etiquettes: Array[Dictionary] = []
var _haut := VBoxContainer.new()
var _saison := Label.new()
var _image_saison := TextureRect.new()
var _comptes := {}
var _suite := HBoxContainer.new()
var _objectif := Button.new()
var _but := Label.new()
var _avance := ProgressBar.new()
var _faim := Label.new()
var _alertes := VBoxContainer.new()
var _bas := VBoxContainer.new()
var _panneau := PanelContainer.new()
var _portrait := TextureRect.new()
var _titre := Label.new()
var _defile := ScrollContainer.new()
var _contenu := VBoxContainer.new()
var _guide := PanelContainer.new()
var _texte_guide := Label.new()
var _rang_guide: BoxContainer
var _ordres: HBoxContainer
var _ici: Button
var _mot := PanelContainer.new()
var _lignes_mot := VBoxContainer.new()
var _annuler: Button
var _finir: Button
var _duel := PanelContainer.new()
var _duel_titre := Label.new()
var _duel_eux := Label.new()
var _duel_nous := Label.new()
var _duel_barre := ProgressBar.new()
var _attente := PanelContainer.new()
var image := 0
var mesure := Callable()      # ce que l'appareil arrive à faire, en une ligne
var _mesure_ou: Label
var _texte_attente := Label.new()
var _nouvelles: Array = []
var _question: Variant = null
var _cartes: Array = []
var _famille := "manger"
var _bataille := {}
var _vie_mot: Tween

static func _vers(age: String) -> String:
	return ("la " if age in ["Ville", "Cité"] else "le ") + age.to_lower()

func _ready() -> void:
	# Sur un téléphone, les points sont petits : on agrandit tout l'habillage d'un coup.
	var ecran := DisplayServer.screen_get_scale()
	if ecran > 1.0:
		get_window().content_scale_factor = ecran
	for c: Control in [_noms, _racine]:
		c.mouse_filter = Control.MOUSE_FILTER_IGNORE
		c.set_anchors_preset(Control.PRESET_FULL_RECT)
		c.theme = _theme()
		c.texture_filter = CanvasItem.TEXTURE_FILTER_LINEAR_WITH_MIPMAPS
		add_child(c)
	_monter_haut()
	_monter_bas()
	_texte_attente.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	_texte_attente.vertical_alignment = VERTICAL_ALIGNMENT_CENTER
	_texte_attente.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	_texte_attente.add_theme_font_size_override("font_size", 20)
	_attente.add_child(_texte_attente)
	_attente.set_anchors_preset(Control.PRESET_FULL_RECT)
	_attente.add_theme_stylebox_override("panel", _boite(Color(0.114, 0.102, 0.09), 24))
	_racine.add_child(_attente)

## En haut : cinq réserves avec ce que la saison leur fera, puis la saison, le prochain pas et le menu ; dessous, ce qui presse.
func _monter_haut() -> void:
	_racine.add_child(_haut)
	_haut.add_theme_constant_override("separation", 6)
	_haut.mouse_filter = Control.MOUSE_FILTER_IGNORE
	var reserves := PanelContainer.new()
	reserves.add_theme_stylebox_override("panel", _boite(DALLE, 6))
	_haut.add_child(reserves)
	var rang := HBoxContainer.new()
	rang.add_theme_constant_override("separation", 2)
	reserves.add_child(rang)
	for nom in ["gens", "vivres", "moral", "bois", "pierre"]:
		var h := HBoxContainer.new()
		h.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		h.alignment = BoxContainer.ALIGNMENT_CENTER
		h.add_theme_constant_override("separation", 4)
		rang.add_child(h)
		h.add_child(_image(nom, 24))
		var v := VBoxContainer.new()
		v.add_theme_constant_override("separation", -5)
		v.alignment = BoxContainer.ALIGNMENT_CENTER
		h.add_child(v)
		var valeur := _etiquette("", 15, TEXTE, true)
		var gain := _etiquette("", 12, DOUX)
		v.add_child(valeur)
		v.add_child(gain)
		_comptes[nom] = [valeur, gain]
	var suite := _suite
	suite.add_theme_constant_override("separation", 6)
	suite.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_haut.add_child(suite)
	var date := _bouton("", func() -> void: demande.emit("saison", null), 44, DALLE)
	date.set_meta("nom", "Saison")
	date.custom_minimum_size.x = 116
	date.mouse_filter = Control.MOUSE_FILTER_STOP
	suite.add_child(date)
	var d := HBoxContainer.new()
	d.add_theme_constant_override("separation", 5)
	_remplir(date, d, 6)
	_image_saison.custom_minimum_size = Vector2(26, 26)
	_cadrer(_image_saison)
	d.add_child(_image_saison)
	_saison.add_theme_font_size_override("font_size", 14)
	_saison.add_theme_constant_override("line_spacing", -4)
	d.add_child(_saison)
	_objectif = _bouton("", func() -> void: demande.emit("menu", null), 44, DALLE)
	_objectif.set_meta("nom", "Objectif")
	_objectif.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	_objectif.mouse_filter = Control.MOUSE_FILTER_STOP
	suite.add_child(_objectif)
	var o := HBoxContainer.new()
	_remplir(_objectif, o, 5)
	o.add_child(_image("objectif", 24))
	var ov := VBoxContainer.new()
	ov.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	ov.alignment = BoxContainer.ALIGNMENT_CENTER
	ov.add_theme_constant_override("separation", 2)
	ov.mouse_filter = Control.MOUSE_FILTER_IGNORE
	o.add_child(ov)
	_but.add_theme_font_size_override("font_size", 12)
	_but.add_theme_constant_override("line_spacing", -3)
	_but.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	_but.max_lines_visible = 2
	_but.custom_minimum_size.y = 34
	_but.vertical_alignment = VERTICAL_ALIGNMENT_BOTTOM
	_but.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	_but.text_overrun_behavior = TextServer.OVERRUN_TRIM_ELLIPSIS
	ov.add_child(_but)
	_barrer(_avance, OR, 6)
	ov.add_child(_avance)
	var menu := _bouton_image("Menu", "menu", func() -> void:
		if feuille == "menu":
			fermer()
		else:
			demande.emit("menu", null), 44)
	suite.add_child(menu)
	_alertes.add_theme_constant_override("separation", 6)
	_alertes.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_haut.add_child(_alertes)
	# Le combat en cours : qui, combien, et qui a le dessus.
	_haut.add_child(_duel)
	_duel.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_duel.hide()
	var pile := VBoxContainer.new()
	pile.add_theme_constant_override("separation", 4)
	_duel.add_child(pile)
	_duel_titre.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	_duel_titre.add_theme_font_size_override("font_size", 20)
	_duel_titre.add_theme_font_override("font", _gras())
	pile.add_child(_duel_titre)
	var camps := HBoxContainer.new()
	pile.add_child(camps)
	for l: Label in [_duel_nous, _duel_eux]:
		l.add_theme_font_size_override("font_size", 15)
		l.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		camps.add_child(l)
	_duel_eux.horizontal_alignment = HORIZONTAL_ALIGNMENT_RIGHT
	_barrer(_duel_barre, VERT, 12, Color(0.80, 0.27, 0.18))
	_duel_barre.max_value = 1.0
	pile.add_child(_duel_barre)

## En bas : un mot, une feuille, puis les ordres, toujours au même endroit.
func _monter_bas() -> void:
	_racine.add_child(_bas)
	_bas.add_theme_constant_override("separation", 7)
	_bas.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_lignes_mot.add_theme_constant_override("separation", 2)
	_lignes_mot.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_mot.add_child(_lignes_mot)
	_mot.gui_input.connect(func(e: InputEvent) -> void:
		if e is InputEventMouseButton and e.pressed:
			_mot.hide()
			if _nouvelles.size():
				_montrer_nouvelles())
	_mot.hide()
	_bas.add_child(_mot)
	_bas.add_child(_panneau)
	_panneau.hide()
	var pile := VBoxContainer.new()
	pile.add_theme_constant_override("separation", 8)
	_panneau.add_child(pile)
	var tete := HBoxContainer.new()
	pile.add_child(tete)
	_portrait.custom_minimum_size = Vector2(56, 56)
	_cadrer(_portrait)
	tete.add_child(_portrait)
	_titre.add_theme_font_size_override("font_size", 19)
	_titre.add_theme_font_override("font", _gras())
	_titre.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	_titre.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	_titre.size_flags_vertical = Control.SIZE_SHRINK_CENTER
	tete.add_child(_titre)
	var x := _bouton_image("Fermer", "fermer", func() -> void:
		fermer()
		demande.emit("lacher", null), 40)
	x.size_flags_vertical = Control.SIZE_SHRINK_CENTER
	tete.add_child(x)
	_defile.horizontal_scroll_mode = ScrollContainer.SCROLL_MODE_DISABLED
	_defile.scroll_deadzone = 8
	pile.add_child(_defile)
	_contenu.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	_contenu.add_theme_constant_override("separation", 7)
	_defile.add_child(_contenu)
	_guide.hide()
	_bas.add_child(_guide)
	var rang_guide := BoxContainer.new()
	_rang_guide = rang_guide
	rang_guide.add_theme_constant_override("separation", 8)
	_guide.add_child(rang_guide)
	_texte_guide.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	_texte_guide.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	rang_guide.add_child(_texte_guide)
	var choix := HBoxContainer.new()
	choix.add_theme_constant_override("separation", 8)
	rang_guide.add_child(choix)
	var laisser := _bouton("Laisser", func() -> void: demande.emit("lacher", null), 48)
	laisser.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	choix.add_child(laisser)
	_ici = _bouton("Bâtir ici", func() -> void: demande.emit("batir_ici", null), 48, OCRE)
	_ici.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	_ici.size_flags_stretch_ratio = 1.6
	choix.add_child(_ici)
	var rang := HBoxContainer.new()
	rang.add_theme_constant_override("separation", 8)
	rang.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_bas.add_child(rang)
	_ordres = rang
	var socle := PanelContainer.new()
	socle.add_theme_stylebox_override("panel", _boite(DALLE, 5, 16))
	socle.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	socle.size_flags_vertical = Control.SIZE_SHRINK_END
	rang.add_child(socle)
	var ordres := HBoxContainer.new()
	ordres.add_theme_constant_override("separation", 3)
	socle.add_child(ordres)
	for b in [["Bâtir", "batir", "marteau"], ["Travail", "travail", "travail"], ["Tribu", "tribu", "gens"], ["Camp", "camp", "camp"], ["Annuler", "annuler", "annuler"]]:
		var q := _bouton(b[0], func() -> void:
			if feuille == b[1]:
				fermer()
			else:
				demande.emit(b[1], null), 60, Color(1, 1, 1, 0.0))
		q.add_theme_stylebox_override("pressed", _boite(Color(1, 1, 1, 0.16), 4, 12))
		for etat in ["normal", "hover", "disabled"]:
			q.add_theme_stylebox_override(etat, _vide(2))
		q.icon = Icones.prendre(b[2])
		q.icon_alignment = HORIZONTAL_ALIGNMENT_CENTER
		q.vertical_icon_alignment = VERTICAL_ALIGNMENT_TOP
		q.add_theme_constant_override("icon_max_width", 32)
		q.add_theme_constant_override("h_separation", 0)
		q.add_theme_font_size_override("font_size", 13)
		q.add_theme_color_override("icon_disabled_color", Color(1, 1, 1, 0.35))
		ordres.add_child(_large(q, 1.0))
		if b[1] == "annuler":
			_annuler = q
	_finir = Rond.new()
	_finir.text = "Finir\nla saison"
	_finir.custom_minimum_size = Vector2(88, 88)
	_finir.size_flags_vertical = Control.SIZE_SHRINK_END
	_finir.focus_mode = Control.FOCUS_NONE
	_finir.add_theme_font_size_override("font_size", 15)
	_finir.add_theme_font_override("font", _gras())
	_finir.add_theme_constant_override("line_spacing", -3)
	for etat in ["normal", "hover", "pressed", "disabled"]:
		_finir.add_theme_stylebox_override(etat, _vide(0))
	_finir.pressed.connect(func() -> void: demande.emit("finir", null), CONNECT_DEFERRED)
	rang.add_child(_finir)

## Le bouton rond : autour, les quatre saisons ; celle où l'on est brille.
class Rond extends Button:
	var saison := 0: set = _changer
	func _changer(s: int) -> void:
		saison = s
		queue_redraw()
	func _draw() -> void:
		var c := size / 2.0
		var r := minf(c.x, c.y)
		draw_circle(c, r, Color(0.114, 0.102, 0.09, 0.95), true, -1.0, true)
		for k in 4:
			var a := -PI / 2.0 + k * PI / 2.0
			draw_arc(c, r - 5.0, a + 0.09, a + PI / 2.0 - 0.09, 14, CIELS[k] if k == saison else Color(CIELS[k], 0.28), 5.0, true)
		draw_circle(c, r - 11.0, OCRE.darkened(0.25) if button_pressed or is_pressed() else OCRE, true, -1.0, true)
		draw_arc(c, r - 12.5, PI * 1.1, PI * 1.9, 20, Color(1, 1, 1, 0.22), 2.0, true)
		# Le texte se dessine avant ce dessin-ci : on le remet par-dessus.
		var f := get_theme_font("font")
		var t := get_theme_font_size("font_size")
		var l := text.split("\n")
		for i in l.size():
			draw_string(f, Vector2(0, c.y + t * 0.36 + (i - (l.size() - 1) / 2.0) * (t + 1)), l[i], HORIZONTAL_ALIGNMENT_CENTER, size.x, t, TEXTE)

## En français, « : », « ! », « ? » et « % » ne commencent jamais une ligne.
func _fr(t: String) -> String:
	for x in [":", "!", "?", "%", "»"]:
		t = t.replace(" " + x, "\u00a0" + x)
	return t.replace("« ", "«\u00a0")

# ── Les pièces ──────────────────────────────────────────────────────────────
var _police_grasse: FontVariation
func _gras() -> Font:
	if not _police_grasse:
		_police_grasse = FontVariation.new()
		_police_grasse.base_font = ThemeDB.fallback_font
		_police_grasse.variation_embolden = 0.7
	return _police_grasse

func _cadrer(t: TextureRect) -> void:
	t.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
	t.stretch_mode = TextureRect.STRETCH_KEEP_ASPECT_CENTERED
	t.mouse_filter = Control.MOUSE_FILTER_IGNORE

func _image(nom: String, taille: float) -> TextureRect:
	var t := TextureRect.new()
	t.texture = Icones.prendre(nom)
	t.custom_minimum_size = Vector2(taille, taille)
	_cadrer(t)
	return t

func _etiquette(texte: String, taille := 14, couleur := TEXTE, gras := false) -> Label:
	var l := Label.new()
	l.text = _fr(texte)
	l.add_theme_font_size_override("font_size", taille)
	l.add_theme_color_override("font_color", couleur)
	if gras:
		l.add_theme_font_override("font", _gras())
	return l

func _barrer(b: ProgressBar, plein: Color, haut: float, fond := Color(1, 1, 1, 0.16)) -> void:
	b.show_percentage = false
	b.custom_minimum_size.y = haut
	b.step = 0.0
	b.mouse_filter = Control.MOUSE_FILTER_IGNORE
	for x in [["fill", plein], ["background", fond]]:
		var q := StyleBoxFlat.new()
		q.bg_color = x[1]
		q.set_corner_radius_all(int(haut / 2.0))
		b.add_theme_stylebox_override(x[0], q)

## Pose un contenu dans un bouton : le doigt ne touche que le bouton, et le bouton a la taille de ce qu'il porte.
func _remplir(b: Button, c: Control, marge: float) -> void:
	var m := MarginContainer.new()
	for cote in ["left", "right", "top", "bottom"]:
		m.add_theme_constant_override("margin_" + cote, int(marge))
	m.mouse_filter = Control.MOUSE_FILTER_IGNORE
	c.mouse_filter = Control.MOUSE_FILTER_IGNORE
	m.set_anchors_preset(Control.PRESET_FULL_RECT)
	b.add_child(m)
	m.add_child(c)
	var haut := b.custom_minimum_size.y
	var suivre := func() -> void: b.custom_minimum_size.y = maxf(haut, m.get_combined_minimum_size().y)
	m.minimum_size_changed.connect(suivre)
	suivre.call_deferred()

func _bouton_image(nom: String, image: String, faire: Callable, taille: float) -> Button:
	var b := _bouton("", faire, taille, DALLE if image == "menu" else Color(1, 1, 1, 0.08))
	b.set_meta("nom", nom)
	b.icon = Icones.prendre(image)
	b.icon_alignment = HORIZONTAL_ALIGNMENT_CENTER
	b.add_theme_constant_override("icon_max_width", int(taille * 0.5))
	b.custom_minimum_size.x = taille
	b.mouse_filter = Control.MOUSE_FILTER_STOP
	return b

func _vide(marge: float) -> StyleBoxEmpty:
	var s := StyleBoxEmpty.new()
	s.set_content_margin_all(marge)
	return s

func _boite(fond: Color, marge := 12, rayon := 12) -> StyleBoxFlat:
	var s := StyleBoxFlat.new()
	s.bg_color = fond
	s.border_color = Color(1, 1, 1, 0.13)
	s.set_border_width_all(1)
	s.set_corner_radius_all(rayon)
	s.set_content_margin_all(marge)
	return s

func _theme() -> Theme:
	var t := Theme.new()
	t.default_font_size = 16
	t.set_color("font_color", "Label", TEXTE)
	t.set_stylebox("panel", "PanelContainer", _boite(DALLE, 11))
	for etat in ["font_color", "font_hover_color", "font_pressed_color", "font_focus_color", "font_hover_pressed_color"]:
		t.set_color(etat, "Button", TEXTE)
	t.set_color("font_disabled_color", "Button", Color(DOUX, 0.75))
	t.set_stylebox("normal", "Button", _boite(Color(1, 1, 1, 0.08), 8))
	t.set_stylebox("hover", "Button", _boite(Color(1, 1, 1, 0.08), 8))
	t.set_stylebox("pressed", "Button", _boite(Color(0.55, 0.69, 0.31, 0.55), 8))
	t.set_stylebox("disabled", "Button", _boite(Color(1, 1, 1, 0.03), 8))
	t.set_stylebox("focus", "Button", StyleBoxEmpty.new())
	return t

func _bouton(texte: String, faire: Callable, haut := 46, fond: Variant = null) -> Button:
	var b := Button.new()
	b.text = texte
	b.custom_minimum_size.y = haut
	b.focus_mode = Control.FOCUS_NONE
	b.mouse_filter = Control.MOUSE_FILTER_PASS # la feuille défile même si le doigt part d'un bouton
	if fond != null:
		for etat in ["normal", "hover", "disabled"]:
			b.add_theme_stylebox_override(etat, _boite(fond, 6))
	b.pressed.connect(faire, CONNECT_DEFERRED) # le bouton peut disparaître avec sa feuille
	return b

func _large(b: Button, part: float) -> Button:
	b.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	b.size_flags_stretch_ratio = part
	b.mouse_filter = Control.MOUSE_FILTER_STOP
	return b

func _mots(texte: String, couleur := TEXTE, taille := 15) -> Label:
	var l := Label.new()
	l.text = _fr(texte)
	l.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	l.add_theme_font_size_override("font_size", taille)
	l.add_theme_color_override("font_color", couleur)
	_contenu.add_child(l)
	return l

## Un choix : son dessin, son nom, ce qu'il fait, et pourquoi il est fermé s'il l'est.
func _choix(nom: String, effet: String, raison: String, faire: Callable, marque := false, image := "", dans: Control = null) -> void:
	var b := _bouton("", (func() -> void: dire(raison)) if raison else faire, 50, Color(0.55, 0.69, 0.31, 0.4) if marque else Color(1, 1, 1, 0.09))
	b.set_meta("nom", nom)
	var h := HBoxContainer.new()
	h.add_theme_constant_override("separation", 10)
	if image:
		h.add_child(_image(image, 30))
	var v := VBoxContainer.new()
	v.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	v.alignment = BoxContainer.ALIGNMENT_CENTER
	v.add_theme_constant_override("separation", 0)
	v.mouse_filter = Control.MOUSE_FILTER_IGNORE
	h.add_child(v)
	for x in [[nom, 16, TEXTE], [raison if raison else effet, 14, ROUGE if raison else DOUX]]:
		if x[0]:
			var l := _etiquette(x[0], x[1], x[2], x[1] == 16)
			l.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
			v.add_child(l)
	(dans if dans else _contenu).add_child(b)
	_remplir(b, h, 9)
	if raison:
		b.modulate.a = 0.75

func _ouvrir(quoi: String, titre: String, portrait: Texture2D = null) -> void:
	var meme := feuille == quoi
	var ou := _defile.scroll_vertical
	feuille = quoi
	_titre.text = _fr(titre)
	_portrait.texture = portrait
	_portrait.visible = portrait != null
	for n in _contenu.get_children():
		_contenu.remove_child(n)
		n.queue_free()
	_panneau.show()
	_mot.hide()
	if meme: # on a changé une ligne : la feuille reste où elle était
		await get_tree().process_frame
		_defile.scroll_vertical = ou
	else:
		_defile.scroll_vertical = 0

func fermer() -> void:
	feuille = ""
	_panneau.hide()

# ── Ce que l'on montre ──────────────────────────────────────────────────────
func montrer(v: Dictionary) -> void:
	var saison := int(v.saison)
	_saison.text = "%s\nan %d" % [v.nomSaison, v.an]
	_saison.add_theme_color_override("font_color", CIELS[saison])
	_image_saison.texture = Icones.prendre(SAISONS[saison])
	_finir.saison = saison
	var valeurs := {gens = "%d/%d" % [v.gens, v.toits], vivres = str(int(v.vivres)), moral = str(int(v.moral)), bois = str(int(v.bois)), pierre = str(int(v.pierre))}
	for nom: String in valeurs:
		_comptes[nom][0].text = valeurs[nom]
		var g := int(v.gains.get(nom, 0))
		var l: Label = _comptes[nom][1]
		l.text = "" if nom in ["gens", "moral"] else ("+%d" % g if g >= 0 else "−%d" % -g)
		l.add_theme_color_override("font_color", VERT if g > 0 else ROUGE if g < 0 else DOUX)
		l.visible = l.text != ""
	_comptes.gens[0].add_theme_color_override("font_color", ROUGE if v.gens > v.toits else TEXTE)
	_comptes.vivres[0].add_theme_color_override("font_color", ROUGE if v.faim else TEXTE)
	_objectif.visible = v.avance is Dictionary
	if v.avance is Dictionary:
		_but.text = "%s\u00a0· %s/%s" % [v.avance.texte, _nombre(v.avance.v), _nombre(v.avance.sur)]
		_avance.max_value = maxf(1.0, v.avance.sur)
		_avance.value = v.avance.v
	_annuler.disabled = not v.annuler
	_question = v.question
	for n in _alertes.get_children():
		_alertes.remove_child(n)
		n.queue_free()
	if v.faim:
		_alerter("vivres", v.faim, func() -> void: demande.emit("travail", null), ROUGE)
	if _question != null:
		_alerter("parole", _question.titre, _montrer_question, OR)
	for a: Dictionary in v.alertes.slice(0, 3):
		var faire := func() -> void: demande.emit(a.ouvre, null) if a.has("ouvre") else demande.emit("batir", a.batir) if a.has("batir") else demande.emit("alerte", a.c)
		_alerter(a.icone, a.texte, faire, ROUGE if a.get("danger", false) and not a.get("bien", false) else VERT if a.get("bien", false) else OR, a)
	for e in _etiquettes:
		e.noeud.queue_free()
	_etiquettes.clear()
	var l: Array = v.etiquettes.duplicate()
	l.sort_custom(func(a: Dictionary, b: Dictionary) -> bool: return RANGS.find(a.genre) < RANGS.find(b.genre))
	for e: Dictionary in l:
		var n := Label.new()
		n.text = e.texte
		n.mouse_filter = Control.MOUSE_FILTER_IGNORE
		n.add_theme_font_size_override("font_size", 13)
		var b := _boite(DALLE, 0)
		b.content_margin_left = 9
		b.content_margin_right = 9
		b.content_margin_top = 2
		b.content_margin_bottom = 2
		b.border_color = Color.hex(int(e.couleur) * 256 + 255) if e.has("couleur") else BORDS.get(e.genre, Color.WHITE)
		b.set_border_width_all(2)
		n.add_theme_stylebox_override("normal", b)
		_noms.add_child(n)
		_etiquettes.append({noeud = n, c = int(e.c), lieu = Vector3(e.p[0], float(e.p[1]) + 1.7, e.p[2])})

## Une pastille au bord de l'écran : ce qui presse, et combien ils sont contre nous.
func _alerter(image: String, texte: String, faire: Callable, couleur: Color, forces := {}) -> void:
	var b := _bouton("", faire, 40)
	b.set_meta("nom", texte)
	b.size_flags_horizontal = Control.SIZE_SHRINK_BEGIN
	b.mouse_filter = Control.MOUSE_FILTER_STOP
	for etat in ["normal", "hover", "pressed"]:
		var q := _boite(DALLE, 0, 20)
		q.border_color = Color(couleur, 0.85)
		q.set_border_width_all(2)
		b.add_theme_stylebox_override(etat, q)
	var h := HBoxContainer.new()
	h.add_theme_constant_override("separation", 6)
	h.add_child(_image(image, 24))
	var l := _etiquette(texte, 14)
	if texte.length() > 34:
		l.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
		l.custom_minimum_size.x = 230
	h.add_child(l)
	if forces.has("eux"):
		h.add_child(_etiquette("%d contre %d" % [forces.nous, forces.eux], 14, couleur, true))
	_alertes.add_child(b)
	_remplir(b, h, 6)
	b.custom_minimum_size.x = h.get_combined_minimum_size().x + 24

func montrer_fiche(f: Variant) -> void:
	if not f is Dictionary:
		fermer()
		return
	_ouvrir("fiche", f.titre, Modeles.vignette(f.modele) if f.has("modele") else Icones.prendre("epees") if f.has("eux") else null)
	case_montree = int(f.c)
	if f.has("eux"):
		_contenu.add_child(_face_a_face(f.nous, f.eux))
	if f.texte:
		_mots(f.texte, TEXTE if f.bien else ROUGE)
	if f.get("postures", []).size():
		_contenu.add_child(_postures(f.postures))
	for g: Dictionary in f.gestes:
		_choix(g.nom, g.effet, g.raison, func() -> void: demande.emit("geste", g.geste), false, GESTES.get(g.geste.k, ""))

## Tenir, l'embuscade ou la sortie : trois cartes, et la force que chacune donnerait.
func _postures(l: Array) -> Control:
	var rang := HBoxContainer.new()
	rang.add_theme_constant_override("separation", 6)
	for i in l.size():
		var p: Dictionary = l[i]
		var b := _bouton("", func() -> void:
			if not p.choisie:
				demande.emit("geste", p.geste), 104, Color(0.55, 0.69, 0.31, 0.42) if p.choisie else Color(1, 1, 1, 0.08))
		b.set_meta("nom", p.nom)
		var v := VBoxContainer.new()
		v.add_theme_constant_override("separation", 0)
		var h := HBoxContainer.new()
		h.alignment = BoxContainer.ALIGNMENT_CENTER
		h.mouse_filter = Control.MOUSE_FILTER_IGNORE
		h.add_child(_image(["bouclier", "oeil", "epees"][i], 26))
		h.add_child(_etiquette(str(int(p.force)), 20, VERT if p.bien else ROUGE, true))
		v.add_child(h)
		var nom := _etiquette(p.nom, 14, TEXTE, true)
		nom.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
		v.add_child(nom)
		var dit := _etiquette(p.effet, 12, DOUX)
		dit.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
		dit.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
		dit.custom_minimum_size = Vector2(60, 46)
		dit.add_theme_constant_override("line_spacing", -2)
		v.add_child(dit)
		rang.add_child(_large(b, 1.0))
		_remplir(b, v, 6)
	return rang

## Nous contre eux, en une barre.
func _face_a_face(nous: float, eux: float) -> Control:
	var v := VBoxContainer.new()
	v.add_theme_constant_override("separation", 3)
	var h := HBoxContainer.new()
	v.add_child(h)
	var a := _etiquette("Nous %d" % nous, 15, VERT, true)
	a.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	h.add_child(a)
	h.add_child(_etiquette("Eux %d" % eux, 15, ROUGE, true))
	var b := ProgressBar.new()
	_barrer(b, VERT, 12, Color(0.80, 0.27, 0.18))
	b.max_value = maxf(1.0, nous + eux)
	b.value = nous
	v.add_child(b)
	return v

## « Bâtir » : quatre familles, et des cartes que l'on fait glisser du doigt.
func montrer_cartes(l: Array, voulu := "") -> void:
	_cartes = l
	for c: Dictionary in l:
		if c.type == voulu:
			_famille = c.famille
	_ouvrir("batir", "Bâtir")
	var onglets := HBoxContainer.new()
	onglets.add_theme_constant_override("separation", 5)
	_contenu.add_child(onglets)
	for f: Array in FAMILLES:
		var b := _bouton(f[0], func() -> void:
			_famille = f[1]
			montrer_cartes(_cartes), 44, Color(0.55, 0.69, 0.31, 0.42) if f[1] == _famille else Color(1, 1, 1, 0.07))
		b.add_theme_font_size_override("font_size", 13)
		onglets.add_child(_large(b, 1.0))
	var ruban := ScrollContainer.new()
	ruban.vertical_scroll_mode = ScrollContainer.SCROLL_MODE_DISABLED
	ruban.horizontal_scroll_mode = ScrollContainer.SCROLL_MODE_SHOW_NEVER
	ruban.scroll_deadzone = 8
	ruban.custom_minimum_size.y = 180
	ruban.mouse_filter = Control.MOUSE_FILTER_PASS
	_contenu.add_child(ruban)
	var rang := HBoxContainer.new()
	rang.add_theme_constant_override("separation", 7)
	ruban.add_child(rang)
	var siennes := l.filter(func(c: Dictionary) -> bool: return c.famille == _famille)
	for c: Dictionary in siennes.filter(func(c: Dictionary) -> bool: return c.raison == "") + siennes.filter(func(c: Dictionary) -> bool: return c.raison != ""):
		rang.add_child(_carte_a_batir(c))

func _carte_a_batir(c: Dictionary) -> Button:
	var b := _bouton("", func() -> void:
		if c.raison:
			dire(c.nom + " : " + c.raison)
		else:
			demande.emit("poser", c.type), 176, Color(1, 1, 1, 0.09))
	b.set_meta("nom", c.nom)
	b.custom_minimum_size.x = 122
	var v := VBoxContainer.new()
	v.add_theme_constant_override("separation", 1)
	var p := TextureRect.new()
	p.texture = Modeles.vignette(c.type)
	p.custom_minimum_size = Vector2(0, 78)
	_cadrer(p)
	v.add_child(p)
	var nom := _etiquette(c.nom, 14, TEXTE, true)
	nom.clip_text = true
	nom.text_overrun_behavior = TextServer.OVERRUN_TRIM_ELLIPSIS
	v.add_child(nom)
	var dit := _etiquette(c.raison if c.raison else c.effet, 12, ROUGE if c.raison else DOUX)
	dit.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	dit.max_lines_visible = 3
	dit.text_overrun_behavior = TextServer.OVERRUN_TRIM_ELLIPSIS
	dit.size_flags_vertical = Control.SIZE_EXPAND_FILL
	dit.custom_minimum_size.y = 46
	dit.add_theme_constant_override("line_spacing", -2)
	v.add_child(dit)
	var prix := HBoxContainer.new()
	prix.add_theme_constant_override("separation", 3)
	prix.mouse_filter = Control.MOUSE_FILTER_IGNORE
	for r in ["bois", "pierre", "vivres"]:
		if int(c.cout.get(r, 0)):
			prix.add_child(_image(r, 18))
			prix.add_child(_etiquette(str(int(c.cout[r])), 14, OR, true))
	v.add_child(prix)
	_remplir(b, v, 8)
	if c.raison:
		p.modulate = Color(0.6, 0.6, 0.6, 0.75)
	return b

func montrer_travail(t: Dictionary) -> void:
	_ouvrir("travail", "Travail : %s vivres" % t.bilan)
	_contenu.add_theme_constant_override("separation", 7)
	_mots(t.seuls if t.seuls else "Dix bandes. Celle que tu ajoutes quitte le travail qui rapporte le moins.", DOUX, 14)
	for x: Dictionary in t.lignes:
		var rang := HBoxContainer.new()
		rang.add_theme_constant_override("separation", 7)
		_contenu.add_child(rang)
		var teinte := Color.hex(int(x.couleur) * 256 + 255)
		var pastille := PanelContainer.new() # la couleur du rond, sur la carte
		pastille.add_theme_stylebox_override("panel", _boite(Color(teinte, 0.35), 6, 10))
		pastille.size_flags_vertical = Control.SIZE_SHRINK_CENTER
		pastille.add_child(_image(METIERS.get(x.a, "travail"), 28))
		rang.add_child(pastille)
		var v := VBoxContainer.new()
		v.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		v.alignment = BoxContainer.ALIGNMENT_CENTER
		v.add_theme_constant_override("separation", 1)
		rang.add_child(v)
		v.add_child(_etiquette(x.nom, 15, TEXTE, true))
		if x.gain:
			v.add_child(_etiquette(x.gain, 13, VERT))
		var points := HBoxContainer.new() # une bande, un point
		points.add_theme_constant_override("separation", 3)
		points.custom_minimum_size.y = 7
		for k in int(x.n):
			var p := Panel.new()
			p.custom_minimum_size = Vector2(9, 7)
			p.mouse_filter = Control.MOUSE_FILTER_IGNORE
			var q := StyleBoxFlat.new()
			q.bg_color = teinte
			q.set_corner_radius_all(3)
			p.add_theme_stylebox_override("panel", q)
			points.add_child(p)
		v.add_child(points)
		for d in [-1, 1]:
			var raison: String = x.moins if d < 0 else x.plus
			var b := _bouton("−" if d < 0 else "+", func() -> void:
				if raison:
					dire(raison)
				else:
					demande.emit("geste", {k = "#", a = x.a, d = d}))
			b.custom_minimum_size.x = 48
			b.add_theme_font_size_override("font_size", 22)
			b.modulate.a = 0.4 if raison else 1.0
			if d > 0:
				var n := _etiquette(str(int(x.n)), 18, TEXTE, true)
				n.custom_minimum_size.x = 22
				n.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
				rang.add_child(n)
			rang.add_child(b)

## « Tribu » : six onglets, et des lignes que les règles ont préparées (pont/panneau.js).
func montrer_tribu(t: Dictionary) -> void:
	if onglet != t.onglet:
		feuille = "" # un autre onglet s'ouvre en haut
	onglet = t.onglet
	_ouvrir("tribu", t.titre)
	var rang := HBoxContainer.new()
	rang.add_theme_constant_override("separation", 3)
	_contenu.add_child(rang)
	for o: Dictionary in t.onglets:
		var b := _bouton(o.nom, func() -> void: demande.emit("tribu", o.id), 52, Color(0.55, 0.69, 0.31, 0.42) if o.id == onglet else Color(1, 1, 1, 0.07))
		b.icon = Icones.prendre(o.image)
		b.icon_alignment = HORIZONTAL_ALIGNMENT_CENTER
		b.vertical_icon_alignment = VERTICAL_ALIGNMENT_TOP
		b.add_theme_constant_override("icon_max_width", 24)
		b.add_theme_font_size_override("font_size", 11)
		for etat in ["normal", "hover", "disabled", "pressed"]:
			b.add_theme_stylebox_override(etat, _boite(Color(0.55, 0.69, 0.31, 0.42) if o.id == onglet else Color(1, 1, 1, 0.07), 2, 10))
		rang.add_child(_large(b, 1.0))
	_lignes(t.lignes)

## La feuille de la saison : le temps, les signes, le bois du feu, les champs et l'année.
func montrer_saison(t: Dictionary) -> void:
	_ouvrir("saison", t.titre)
	_lignes(t.lignes)

func _lignes(liste: Array) -> void:
	for x: Dictionary in liste:
		match x.t:
			"mot":
				_mots(x.texte, ROUGE if x.ton == "souci" else DOUX if x.ton == "doux" else TEXTE, 14)
			"titre":
				var h := HBoxContainer.new()
				var l := _etiquette(x.texte, 16, OR, true)
				l.size_flags_horizontal = Control.SIZE_EXPAND_FILL
				l.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
				h.add_child(l)
				h.add_child(_etiquette(x.droite, 14, DOUX, true))
				_contenu.add_child(h)
			_:
				_contenu.add_child(_ligne(x))

## Une ligne du panneau : son dessin, son nom, où elle en est, et ce que l'on peut en faire. La toucher mène à son lieu.
func _ligne(x: Dictionary) -> Control:
	var va: bool = int(x.get("c", -1)) >= 0
	var v := VBoxContainer.new()
	v.add_theme_constant_override("separation", 5)
	var tete := HBoxContainer.new()
	tete.add_theme_constant_override("separation", 9)
	var portrait: Texture2D = Modeles.vignette(x.modele) if x.has("modele") else Icones.prendre(x.image) if x.has("image") else null
	if portrait:
		var p := TextureRect.new()
		p.texture = portrait
		p.custom_minimum_size = Vector2(44, 44) if x.has("modele") else Vector2(30, 30)
		p.size_flags_vertical = Control.SIZE_SHRINK_CENTER
		_cadrer(p)
		tete.add_child(p)
	elif x.has("teinte"):
		var p := Panel.new()
		p.custom_minimum_size = Vector2(12, 12)
		p.size_flags_vertical = Control.SIZE_SHRINK_CENTER
		p.mouse_filter = Control.MOUSE_FILTER_IGNORE
		p.add_theme_stylebox_override("panel", _boite(Color.hex(int(x.teinte) * 256 + 255), 0, 6))
		tete.add_child(p)
	var texte := VBoxContainer.new()
	texte.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	texte.alignment = BoxContainer.ALIGNMENT_CENTER
	texte.add_theme_constant_override("separation", 1)
	tete.add_child(texte)
	var h := HBoxContainer.new()
	texte.add_child(h)
	var nom := _etiquette(x.nom, 15, TEXTE, true)
	nom.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	nom.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	h.add_child(nom)
	var ton: String = x.get("ton", "")
	if x.get("droite", ""):
		h.add_child(_etiquette(x.droite, 14, VERT if ton == "bien" else ROUGE if ton == "souci" else OR, true))
	if x.get("effet", ""):
		var e := _etiquette(x.effet, 13, ROUGE if ton == "souci" and va and not x.has("barre") else OR if ton == "attente" else DOUX)
		e.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
		texte.add_child(e)
	for y: Dictionary in x.get("liste", []):
		var rang := HBoxContainer.new()
		rang.add_child(_image("coche" if y.fait else "reste", 14))
		var e := _etiquette(y.texte, 13, VERT if y.fait else TEXTE)
		e.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
		e.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		rang.add_child(e)
		texte.add_child(rang)
	if x.get("note", ""):
		var e := _etiquette(x.note, 13, OR)
		e.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
		texte.add_child(e)
	if x.has("barre"):
		var b := ProgressBar.new()
		_barrer(b, VERT if ton == "bien" else ROUGE if ton == "souci" else OR, 6)
		b.max_value = maxf(1.0, float(x.barre[1]))
		b.value = float(x.barre[0])
		b.mouse_filter = Control.MOUSE_FILTER_IGNORE
		texte.add_child(b)
	var fond := Color(0.55, 0.69, 0.31, 0.25) if x.get("marque", false) else Color(1, 1, 1, 0.07)
	if va:
		var b := _bouton("", func() -> void: demande.emit("alerte", int(x.c)), 48, fond)
		b.set_meta("nom", x.nom)
		_remplir(b, tete, 8)
		v.add_child(b)
	else:
		var socle := PanelContainer.new()
		socle.mouse_filter = Control.MOUSE_FILTER_PASS
		socle.add_theme_stylebox_override("panel", _boite(fond, 8))
		socle.add_child(tete)
		v.add_child(socle)
	for p: Dictionary in x.get("poses", []):
		_choix(p.nom, "", p.raison, func() -> void: demande.emit("poser_la", p), false, "marteau", v)
	for g: Dictionary in x.get("gestes", []):
		_choix(g.nom, g.effet, g.raison, func() -> void: demande.emit("geste", g.geste), false, GESTES.get(g.geste.k, ""), v)
	return v

func montrer_menu(regions: Array, v: Dictionary) -> void:
	_ouvrir("menu", v.get("tribu", "Strates"))
	if v.has("buts"):
		_mots("L’image : %s" % ["belle, pour un ordinateur.", "fluide, pour un téléphone.", "légère, sans ombres."][image], DOUX, 14)
		var trois := HBoxContainer.new()
		trois.add_theme_constant_override("separation", 6)
		for k in 3:
			trois.add_child(_large(_bouton(["Belle", "Fluide", "Légère"][k], func() -> void: demande.emit("image", k), 44, Color(VERT, 0.35) if k == image else Color(1, 1, 1, 0.08)), 1.0))
		_contenu.add_child(trois)
		_mesure_ou = _mots(mesure.call(), DOUX, 12)
		_mots("%s. Vers %s :" % [v.age, _vers(v.age_suivant)] if v.age_suivant else v.age)
		for b: Dictionary in v.buts:
			_mots("%s%s : %s / %s" % ["Fait. " if b.fait else "", b.texte, _nombre(b.v), _nombre(b.sur)], VERT if b.fait else TEXTE, 14)
			var barre := ProgressBar.new()
			_barrer(barre, VERT if b.fait else OR, 7)
			barre.max_value = maxf(1.0, float(b.sur))
			barre.value = float(b.v)
			_contenu.add_child(barre)
	_mots("Une nouvelle partie remplace celle-ci.", DOUX, 14)
	for r: Dictionary in regions:
		_choix("Nouvelle partie : " + r.nom, "", "", func() -> void: demande.emit("nouvelle", r.id))

func _nombre(x: Variant) -> String:
	return str(int(x)) if x is float else str(x)

func _montrer_question() -> void:
	if _question == null:
		return
	_ouvrir("question", _question.titre)
	_mots(_question.texte)
	for r: Dictionary in _question.reponses:
		_choix(r.texte, r.detail, "", func() -> void: demande.emit("geste", r.geste), r.choisie, "parole")

func finir(v: Dictionary) -> void:
	montrer_menu([], {tribu = v.titre})
	_mots(v.texte)
	_choix("Recommencer", "Un autre pays, une autre tribu.", "", func() -> void: demande.emit("nouvelle", "tempere"))

# ── Les mots qui passent ────────────────────────────────────────────────────
func dire(texte: String, duree := 3.5) -> void:
	_parler([[texte, TEXTE, 15]], duree)

func _parler(lignes: Array, duree: float) -> void:
	for n in _lignes_mot.get_children():
		_lignes_mot.remove_child(n)
		n.queue_free()
	for x: Array in lignes:
		var l := _etiquette(x[0], x[2], x[1], x.size() > 3)
		l.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
		_lignes_mot.add_child(l)
	_mot.modulate.a = 1.0
	_mot.show()
	if _vie_mot:
		_vie_mot.kill()
	_vie_mot = create_tween()
	_vie_mot.tween_interval(duree)
	_vie_mot.tween_property(_mot, "modulate:a", 0.0, 0.4)
	_vie_mot.tween_callback(_mot.hide)

## Les nouvelles de la saison : quelques lignes, et tout le reste si l'on touche.
func annoncer(l: Array) -> void:
	_nouvelles = l
	if l.is_empty():
		return
	var lignes := []
	for n: Dictionary in l.slice(0, 5):
		if n.get("resume", false):
			lignes.append(["Bilan : " + n.texte, OR, 15, true])
		else:
			lignes.append([n.titre, ROUGE if n.danger else TEXTE, 15])
	lignes.append(["Et %d autres. Toucher pour lire." % (l.size() - 5) if l.size() > 5 else "Toucher pour lire.", DOUX, 13])
	_parler(lignes, 7.0)

## Pendant un combat, l'écran ne montre que lui. Vide : c'est fini.
func combattre(b: Dictionary) -> void:
	_bataille = b
	var oui := not b.is_empty()
	_duel.visible = oui
	_alertes.visible = not oui
	_suite.visible = not oui
	_noms.visible = not oui
	_finir.text = "Passer" if oui else "Finir\nla saison"
	_finir.queue_redraw()
	if oui:
		_mot.hide()
		_duel_titre.text = _fr("À l’assaut !" if b.nous_attaquons else ["%s : ils attaquent !" % b.nom, "Embuscade !", "On sort à leur rencontre !"][int(b.get("tactique", 0))])
		_duel_titre.add_theme_color_override("font_color", OR)
		_duel_nous.text = "Nous %d" % b.nous
		_duel_eux.text = "%s %d" % [b.nom, b.force]
		_duel_nous.add_theme_color_override("font_color", VERT)
		_duel_eux.add_theme_color_override("font_color", ROUGE)
		_duel_barre.value = 0.5

func pousser(part: float) -> void:
	if part == 0.0 or part == 1.0:
		_duel_titre.text = _fr(_bataille.titre)
		_duel_titre.add_theme_color_override("font_color", VERT if part == 1.0 else ROUGE)
	_duel_barre.value = part

func _montrer_nouvelles() -> void:
	_ouvrir("nouvelles", "Les nouvelles")
	for n: Dictionary in _nouvelles:
		if n.c >= 0:
			_choix(n.titre, n.texte + "\nToucher pour voir.", "", func() -> void: demande.emit("voir", n.c))
		else:
			_mots(n.titre, ROUGE if n.danger else VERT, 16)
			if n.texte:
				_mots(n.texte, DOUX, 14)

## `poser` : on tient un bâtiment ; les ordres laissent la place à « Bâtir ici ».
func guider(texte: String, poser := false) -> void:
	_texte_guide.text = _fr(texte)
	_guide.visible = texte != ""
	_ici.visible = poser
	_rang_guide.vertical = poser
	_ordres.visible = not poser

func attendre(texte: String) -> void:
	_texte_attente.text = texte
	_attente.visible = texte != ""

# ── Tenir dans l'écran ──────────────────────────────────────────────────────
func _ranger() -> void:
	var ecran := _racine.size
	var l := minf(ecran.x - 16.0, LARGE)
	_haut.position = Vector2(8, 6)
	_haut.size = Vector2(l, 0)
	# La feuille prend ce qu'il lui faut, jusqu'à un peu moins de la moitié de l'écran.
	_defile.custom_minimum_size.y = minf(_contenu.get_combined_minimum_size().y, ecran.y * 0.40)
	_bas.size = Vector2(l, 0)
	_bas.position = Vector2((ecran.x - l) / 2.0 if ecran.x < 900 else 8.0, ecran.y - _bas.size.y - 8)

var _d_ou := Transform3D()
var _calme := 0
func suivre(camera: Camera3D) -> void:
	_ranger()
	if _mesure_ou and is_instance_valid(_mesure_ou):
		_mesure_ou.text = mesure.call()
	# Rien n'a bougé : les noms sont déjà à leur place.
	_calme = _calme + 1 if camera.global_transform.is_equal_approx(_d_ou) else 0
	_d_ou = camera.global_transform
	if _calme % 10 > 1 and not _etiquettes.is_empty() and _etiquettes[-1].has("vue"):
		return
	if not _etiquettes.is_empty():
		_etiquettes[-1].vue = true
	var prises: Array[Rect2] = [_bas.get_rect()]
	for x: Control in _haut.get_children():
		if x.visible and x != _alertes:
			prises.append(x.get_global_rect())
	for x: Control in _alertes.get_children():
		prises.append(x.get_global_rect())
	for e in _etiquettes:
		var l: Label = e.noeud
		l.visible = not camera.is_position_behind(e.lieu)
		if not l.visible:
			continue
		l.position = camera.unproject_position(e.lieu) - l.size / 2.0
		var place := Rect2(l.position, l.size)
		for p in prises:
			if place.intersects(p):
				l.visible = false
				break
		if l.visible:
			prises.append(place)

## La case du nom touché, ou −1.
func etiquette_sous(ecran: Vector2) -> int:
	for e in _etiquettes:
		if e.noeud.visible and e.noeud.get_rect().grow(6).has_point(ecran):
			return e.c
	return -1

## Les boutons visibles et leur place, pour les essais.
func boutons() -> Array:
	var l := []
	for b: Button in _racine.find_children("*", "Button", true, false):
		if b.is_visible_in_tree():
			var r := b.get_global_rect()
			var x := b.get_parent()
			while x != _racine:
				if x is ScrollContainer:
					r = r.intersection(x.get_global_rect())
				x = x.get_parent()
			if r.size.y > 8 and r.size.x > 8:
				l.append({texte = b.get_meta("nom", b.text.replace("\n", " ")), ferme = b.disabled, x = r.get_center().x, y = r.get_center().y, l = r.size.x, h = r.size.y})
	return l
