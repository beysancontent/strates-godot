class_name Pont
extends RefCounted
## La porte vers les vraies règles du jeu (pont/pont.js). Elles tournent dans la page, à côté de Godot.

var js: JavaScriptObject

func _init() -> void:
	if OS.has_feature("web"):
		js = JavaScriptBridge.get_interface("strates")

func ouvert() -> bool:
	return js != null

## Une question aux règles ; la réponse arrive en JSON.
func lire(nom: String, args := []) -> Variant:
	var r: Variant = JSON.parse_string(str(js.callv(nom, args)))
	if r is Dictionary and r.get("erreur", ""):
		push_error("%s : %s" % [nom, r.erreur])
		return null
	return r

func octets(nom: String, args := []) -> PackedByteArray:
	return JavaScriptBridge.js_buffer_to_packed_byte_array(js.callv(nom, args))

func nombres(nom: String, args := []) -> PackedFloat32Array:
	return octets(nom, args).to_float32_array()

## Un geste du joueur. Rend un texte vide si c'est fait, sinon la raison.
func geste(g: Dictionary) -> String:
	var r: Variant = lire("geste", [JSON.stringify(g)])
	return r.non if r is Dictionary else "Impossible pour l’instant."
