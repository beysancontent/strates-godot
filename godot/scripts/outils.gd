class_name Outils
extends RefCounted

static func maillage(pos: PackedVector3Array, nor: PackedVector3Array, col := PackedColorArray(), uv := PackedVector2Array(), uv2 := PackedVector2Array()) -> ArrayMesh:
	var t := []
	t.resize(Mesh.ARRAY_MAX)
	t[Mesh.ARRAY_VERTEX] = pos
	t[Mesh.ARRAY_NORMAL] = nor
	if col.size():
		t[Mesh.ARRAY_COLOR] = col
	if uv.size():
		t[Mesh.ARRAY_TEX_UV] = uv
	if uv2.size():
		t[Mesh.ARRAY_TEX_UV2] = uv2
	var m := ArrayMesh.new()
	if pos.size():
		m.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, t)
	return m

## Un nombre toujours le même pour un même lieu, entre 0 et 1.
static func hacher(a: int, b: int) -> float:
	return (hash(Vector2i(a, b)) % 10007) / 10007.0
