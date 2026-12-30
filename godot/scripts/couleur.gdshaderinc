#include "res://scripts/tons.gdshaderinc"
// Les pistes : de la terre battue, ou des pavés, aux bords mangés par l'herbe.
varying vec3 au_monde;

void vertex() { au_monde = (MODEL_MATRIX * vec4(VERTEX, 1.0)).xyz; }

void fragment() {
	vec4 m = mix(texture(matieres, vec3(au_monde.xz * 0.7, UV2.x)), texture(matieres, vec3(au_monde.zx * 0.23, UV2.x)), 0.35);
	float large = texture(matieres, vec3(au_monde.xz * 0.21, 7.0)).b;
	float x = UV.x * 2.0 - 1.0 + (large - 0.5) * 0.5;
	float bord = 1.0 - abs(x) + (texture(matieres, vec3(au_monde.xz * 0.55, 7.0)).b - 0.5) * 1.1;
	// Deux ornières plus sombres, et de l'herbe qui revient au milieu des sentiers.
	float orniere = smoothstep(0.22, 0.05, abs(abs(x) - 0.38)) * step(UV.y, 1.5);
	vec3 c = vers_lineaire(COLOR.rgb) * (0.42 + 1.16 * m.b) * (1.0 - 0.20 * orniere);
	c = mix(c, vec3(0.80, 0.85, 0.92), neige * 0.75);
	nuage = ombre_de_nuage(au_monde.xz);
	ECLAIRER(c, du_ciel(1.0, 1.0), length(VERTEX))
	ALPHA = smoothstep(0.05, 0.75, bord) * COLOR.a * mix(0.55 + 0.45 * orniere, 1.0, smoothstep(0.3, 1.0, UV.y));
}
