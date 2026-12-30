class_name Regard
extends Camera3D
## La caméra du jeu : un doigt déplace, deux doigts zooment, tournent et penchent ; à la souris, glisser, bouton droit et molette.

signal touche(ecran: Vector2)
signal traine(ecran: Vector2)   # on déplace ce que l'on tient, au lieu de la carte
var saisir := Callable()         # (écran) → vrai si le doigt se pose sur ce que l'on tient
var _tient := false

const SEUIL := 9.0 # points avant qu'un toucher devienne un glissé

var cible := Vector3.ZERO
var distance := 30.0
var cap := 0.75
var pente := 0.82
var limite := 126.0
var _doigts := {}
var _depart := Vector2.ZERO
var _bouge := false
var _elan := Vector2.ZERO
var _vol: Tween

func _ready() -> void:
	fov = 42.0
	near = 0.5
	far = 320.0

func _process(dt: float) -> void:
	if _doigts.is_empty() and _elan.length() > 4.0:
		_glisser(_elan * dt)
		_elan *= exp(-dt * 5.0)
	cible.x = clampf(cible.x, -limite, limite)
	cible.z = clampf(cible.z, -limite, limite)
	distance = clampf(distance, 7.0, 95.0)
	pente = clampf(pente, 0.35, 1.45)
	var vers := Vector3(sin(cap) * cos(pente), sin(pente), cos(cap) * cos(pente))
	position = cible + vers * distance
	look_at(cible)

## Va voir un lieu. `autour` : le cap et la pente à prendre, si l'on veut le voir sous un certain angle.
func aller(lieu: Vector3, loin := 0.0, duree := 0.8, autour: Variant = null) -> void:
	_arreter()
	_vol = create_tween().set_parallel().set_trans(Tween.TRANS_CUBIC).set_ease(Tween.EASE_IN_OUT)
	_vol.tween_property(self, "cible", lieu, duree)
	if loin > 0.0:
		_vol.tween_property(self, "distance", loin, duree)
	if autour is Vector2:
		_vol.tween_property(self, "cap", cap + angle_difference(cap, autour.x), duree)
		_vol.tween_property(self, "pente", autour.y, duree)

func _arreter() -> void:
	_elan = Vector2.ZERO
	if _vol:
		_vol.kill()
		_vol = null

func _glisser(ecart: Vector2) -> void:
	var u := distance * 2.0 * tan(deg_to_rad(fov) / 2.0) / get_viewport().get_visible_rect().size.y
	var droite := Vector3(cos(cap), 0, -sin(cap))
	var devant := Vector3(-sin(cap), 0, -cos(cap))
	cible += (-droite * ecart.x + devant * ecart.y / sin(pente)) * u

func _unhandled_input(e: InputEvent) -> void:
	if e is InputEventScreenTouch:
		if e.pressed:
			_arreter()
			_doigts[e.index] = e.position
			if _doigts.size() == 1:
				_depart = e.position
				_bouge = false
				_tient = saisir.is_valid() and saisir.call(e.position)
			else:
				_bouge = true
				_tient = false
		elif _doigts.has(e.index):
			if _doigts.size() == 1 and not _bouge:
				touche.emit(e.position)
			elif _doigts.size() > 1:
				_elan = Vector2.ZERO
			_doigts.erase(e.index)
	elif e is InputEventScreenDrag and _doigts.has(e.index):
		if _doigts.size() == 1:
			if not _bouge and _depart.distance_to(e.position) < SEUIL:
				return
			_bouge = true
			if _tient:
				traine.emit(e.position)
			else:
				_glisser(e.position - _doigts[e.index])
				_elan = e.velocity.limit_length(2500.0)
		elif _doigts.size() == 2:
			var autre: Vector2 = _doigts[_doigts.keys().filter(func(k: int) -> bool: return k != e.index)[0]]
			var avant: Vector2 = _doigts[e.index] - autre
			var apres: Vector2 = e.position - autre
			distance *= clampf(avant.length() / maxf(apres.length(), 1.0), 0.8, 1.25)
			cap += avant.angle_to(apres)
			pente += (e.position.y - _doigts[e.index].y) * 0.0012
		_doigts[e.index] = e.position
	elif e.device == InputEvent.DEVICE_ID_EMULATION:
		return # la souris inventée à partir du doigt ne sert qu'aux boutons
	elif e is InputEventMouseButton:
		if e.button_index == MOUSE_BUTTON_WHEEL_UP and e.pressed:
			distance *= 0.9
		elif e.button_index == MOUSE_BUTTON_WHEEL_DOWN and e.pressed:
			distance /= 0.9
		elif e.button_index == MOUSE_BUTTON_LEFT:
			if e.pressed:
				_arreter()
				_depart = e.position
				_bouge = false
				_tient = saisir.is_valid() and saisir.call(e.position)
			elif not _bouge:
				touche.emit(e.position)
	elif e is InputEventMouseMotion:
		if e.button_mask & MOUSE_BUTTON_MASK_LEFT:
			if _bouge or _depart.distance_to(e.position) > 5.0:
				_bouge = true
				if _tient:
					traine.emit(e.position)
				else:
					_glisser(e.relative)
		elif e.button_mask & (MOUSE_BUTTON_MASK_RIGHT | MOUSE_BUTTON_MASK_MIDDLE):
			cap -= e.relative.x * 0.006
			pente += e.relative.y * 0.005
