#include "res://scripts/tons.gdshaderinc"
// L'herbe et les fleurs qui suivent le regard : chaque touffe trouve elle-même sa place, sa hauteur et sa couleur.
uniform sampler2D couleurs : filter_linear, repeat_disable;
uniform sampler2D fond : filter_linear, repeat_disable;
uniform sampler2D libre : filter_nearest, repeat_disable; // une case d'herbe où rien n'est posé
uniform float cote = 256.0;
uniform float saison_a = 0.0;
uniform float saison_b = 0.0;
uniform float melange = 0.0;
uniform float pas = 0.6;
uniform float portee = 18.0;
uniform vec2 centre;
uniform float fleur = 0.0;
uniform float graine = 0.0;
varying vec3 teinte;
varying vec3 au_monde;

vec3 saison(vec2 uv, float s) { return vers_lineaire(textureLod(couleurs, vec2(uv.x, (clamp(uv.y, 0.003, 0.997) + s) / 4.0), 0.0).rgb); }
vec2 hasard(vec2 p) { p = mod(p, 289.0) + graine; return fract(sin(vec2(dot(p, vec2(12.9898, 78.233)), dot(p, vec2(39.346, 11.135)))) * 43758.5453); }

void vertex() {
	vec2 cellule = floor(centre / pas) + MODEL_MATRIX[3].xz;
	vec2 r = hasard(cellule);
	vec2 q = (cellule + r) * pas;
	vec2 uv = q / cote + 0.5;
	float h = textureLod(fond, AU_SOL(fond, q, cote), 0.0).r;
	vec3 sol = mix(saison(uv, saison_a), saison(uv, saison_b), melange);
	float vert = smoothstep(0.02, 0.14, sol.g - sol.b) * smoothstep(-0.10, 0.02, sol.g - sol.r + 0.06) * step(0.5, textureLod(libre, uv, 0.0).r) * smoothstep(0.05, 0.12, h);
	float bouquet = smoothstep(0.35, 0.62, textureLod(matieres, vec3(q * 0.05 + 0.3 * fleur, 0.0), 0.0).b);
	float t = vert * mix(0.72 + 0.6 * bouquet, 0.25 + bouquet, fleur) * (0.7 + 0.6 * fract(r.x * 7.3)) * smoothstep(portee, portee * 0.7, distance(q, centre)) * (1.0 - neige * 0.8);
	float a = r.y * 6.283;
	vec3 p = VERTEX * t * 1.7;
	p.xz = mat2(vec2(cos(a), sin(a)), vec2(-sin(a), cos(a))) * p.xz;
	float vent = VERTEX.y * (sin(TIME * 1.7 + q.x * 0.5 + q.y * 0.3) + 0.4 * sin(TIME * 4.0 + q.x * 2.0));
	p.xz += vent * 0.16 * t;
	au_monde = vec3(q.x, h - 0.02, q.y) + p;
	VERTEX = au_monde;
	MODELVIEW_MATRIX = VIEW_MATRIX;
	NORMAL = vec3(0.0, 1.0, 0.0);
	MODELVIEW_NORMAL_MATRIX = mat3(VIEW_MATRIX);
	teinte = UV2.x < 1.0 ? vers_lineaire(COLOR.rgb) : sol * mix(vec3(0.62, 0.66, 0.5), vec3(1.35, 1.38, 1.05), clamp(p.y / 0.26, 0.0, 1.0));
}

void fragment() {
	nuage = ombre_de_nuage(au_monde.xz);
	ECLAIRER(teinte, du_ciel(1.0, 1.0), length(VERTEX))
}
