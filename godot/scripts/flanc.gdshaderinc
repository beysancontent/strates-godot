#include "res://scripts/tons.gdshaderinc"
// Les couches du sous-sol, sur les bords de la carte : elles s'arrêtent sous le parchemin tant que l'on n'a pas vu.
uniform sampler2D connu : filter_linear, repeat_disable;
uniform float cote = 256.0;
varying vec3 ici;

void vertex() {
	float vu = smoothstep(0.25, 0.7, textureLod(connu, VERTEX.xz / cote + 0.5, 0.0).r);
	VERTEX.y = min(VERTEX.y, mix(0.14, 30.0, vu));
	ici = VERTEX;
}

void fragment() {
	nuage = 1.0;
	ECLAIRER(vers_lineaire(COLOR.rgb) * (0.5 + texture(matieres, vec3((ici.x + ici.z) * 0.3, ici.y * 0.5, 6.0)).b), du_ciel(0.2, 1.0), length(VERTEX))
}
