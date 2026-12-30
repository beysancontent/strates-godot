class_name Vivant
extends Node3D
## Une personne ou une bête : un corps, un squelette et des gestes. Elle regarde vers +z.

var corps := MeshInstance3D.new()
var tenue := ""
var geste := ""
var _source: Resource
var _joueur: AnimationPlayer
var _du := 0.0
## Un téléphone ne plie pas quarante squelettes à chaque image : entre deux gestes, tant de secondes. 0 : à chaque image.
static var cadence := 0.0
static var loin := 0.0        # au-delà, on ne les dessine plus ; 0 : toujours
static var ombre := true

func _init(source: Resource, taille: float) -> void:
	_source = source
	var s: Node3D = source.get_meta("squelette").instantiate()
	s.scale = Vector3.ONE * taille
	add_child(s)
	_joueur = s.get_node("Gestes")
	_joueur.playback_default_blend_time = 0.25
	corps.skin = source.get_meta("peau")
	corps.extra_cull_margin = 0.6
	s.find_children("*", "Skeleton3D", true, false)[0].add_child(corps)
	corps.skeleton = NodePath("..")

func habiller(nom: String, materiau: Material) -> void:
	if tenue != nom:
		tenue = nom
		corps.mesh = _source.get_meta("maillages")[nom]
	corps.material_override = materiau

## Chacun commence son geste à un autre moment : personne ne marche au pas.
func jouer(nom: String, vitesse := 1.0) -> void:
	if geste == nom:
		return
	var neuf := geste == ""
	geste = nom
	_joueur.play(nom, -1, vitesse * randf_range(0.92, 1.08))
	_joueur.seek(randf() * _joueur.current_animation_length, neuf)

## Un geste que l'on fait une fois, tout de suite. Rend sa durée.
func faire(nom: String, vitesse := 1.0) -> float:
	geste = nom + " une fois"
	_joueur.stop(true)
	_joueur.play(nom, 0.08, vitesse)
	return _joueur.current_animation_length / vitesse

## De loin ou hors de l'image, on ne bouge plus : c'est autant de gagné pour le téléphone.
func veiller(oui: bool) -> void:
	if _joueur.active != oui:
		_joueur.active = oui
	var seul := cadence > 0.0
	if seul != (_joueur.callback_mode_process == AnimationMixer.ANIMATION_CALLBACK_MODE_PROCESS_MANUAL):
		_joueur.callback_mode_process = AnimationMixer.ANIMATION_CALLBACK_MODE_PROCESS_MANUAL if seul else AnimationMixer.ANIMATION_CALLBACK_MODE_PROCESS_IDLE
		corps.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_ON if ombre else GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
		corps.visibility_range_end = loin
		_du = randf() * cadence # pas tous à la même image
	set_process(oui and seul)

func _ready() -> void:
	set_process(false)

func _process(dt: float) -> void:
	_du += dt
	if _du >= cadence:
		_joueur.advance(_du)
		_du = 0.0
