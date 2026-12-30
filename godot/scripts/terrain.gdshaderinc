#include "res://scripts/tons.gdshaderinc"
// Quatre saisons empilées dans une image : une case, une couleur. On glisse de l'une à l'autre.
// De près : de l'herbe, de la terre ou de la roche, selon la couleur et la pente. Les terres que l'on n'a jamais vues sont un parchemin plat.
uniform sampler2D couleurs : filter_linear, repeat_disable;
uniform sampler2D connu : filter_linear, repeat_disable;
uniform sampler2D fond : filter_linear, repeat_disable;
uniform sampler2D rives : filter_linear, repeat_disable; // la distance au bord de l'eau
uniform float cote = 256.0;
uniform float saison_a = 0.0;
uniform float saison_b = 0.0;
uniform float melange = 0.0;
uniform float aride = 0.0;       // une sécheresse jaunit l'herbe
varying float vu;
varying float altitude;
varying vec2 lieu;

vec3 saison(vec2 uv, float s) { return vers_lineaire(textureLod(couleurs, vec2(uv.x, (clamp(uv.y, 0.003, 0.997) + s) / 4.0), 0.0).rgb); }
float haut(vec2 p) { return texture(fond, AU_SOL(fond, p, cote)).r; }

void vertex() {
	lieu = VERTEX.xz;
	altitude = VERTEX.y;
	vu = smoothstep(0.25, 0.7, textureLod(connu, VERTEX.xz / cote + 0.5, 0.0).r);
	VERTEX.y = mix(0.14, VERTEX.y, vu);
}

void fragment() {
	// Les limites entre deux terres serpentent au lieu de suivre les cases.
	vec4 large = texture(matieres, vec3(lieu * 0.09, 7.0));
	vec4 moyen = texture(matieres, vec3(lieu * 0.031, 0.0));
#ifdef LEGER
	float ample = 0.5;
#else
	float ample = texture(matieres, vec3(lieu.yx * 0.0071 + 0.3, 0.0)).b;
#endif
	vec2 uv = (lieu + (large.rg - 0.5) * 1.8 + (moyen.b - 0.5) * 2.2) / cote + 0.5;
	vec3 c = saison(uv, saison_b);
	if (melange < 0.999) c = mix(saison(uv, saison_a), c, melange);
#ifndef LEGER
	vec3 lisse_n = normalize(vec3(haut(lieu - vec2(0.8, 0.0)) - haut(lieu + vec2(0.8, 0.0)), 1.6, haut(lieu - vec2(0.0, 0.8)) - haut(lieu + vec2(0.0, 0.8))));
#endif
	vec3 n = normalize((INV_VIEW_MATRIX * vec4(NORMAL, 0.0)).xyz);
#ifdef LEGER
	float h = altitude;
#else
	n = normalize(mix(n, lisse_n, 0.85));
	float h = haut(lieu);
#endif
	float blanc = smoothstep(0.42, 0.62, min(c.r, c.b));
	float verdure = smoothstep(0.012, 0.06, c.g - c.b) * smoothstep(-0.07, 0.0, c.g - c.r);
	float roc = smoothstep(0.88, 0.68, n.y + (large.b - 0.5) * 0.35);
	vec2 paroi = vec2(lieu.x + lieu.y * 0.4, h * 1.3 + lieu.y * 0.35);
#ifdef LEGER
	vec4 herbe = texture(matieres, vec3(lieu * 0.34, 11.0));
	vec4 terre = texture(matieres, vec3(lieu * 0.27, 7.0));
	vec4 pierre = texture(matieres, vec3(paroi * 0.30, 6.0));
	float strates = moyen.b;
#else
	// Chaque matière à deux échelles, de travers l'une sur l'autre : on ne voit plus qu'elle se répète.
	vec2 biais = mat2(vec2(0.80, 0.60), vec2(-0.60, 0.80)) * lieu;
	vec4 herbe = mix(texture(matieres, vec3(lieu * 0.55, 11.0)), texture(matieres, vec3(biais * 0.17, 11.0)), 0.45);
	vec4 terre = mix(texture(matieres, vec3(lieu * 0.40, 7.0)), texture(matieres, vec3(biais * 0.13, 7.0)), 0.45);
	vec4 pierre = mix(texture(matieres, vec3(paroi * 0.42, 6.0)), texture(matieres, vec3(paroi.yx * 0.11, 6.0)), 0.5);
	float strates = texture(matieres, vec3(lieu.x * 0.02, h * 0.55 + moyen.b * 0.3, 7.0)).b;
#endif
	// Des plaques sèches et des plaques drues ; çà et là, la terre se montre.
	float sec = smoothstep(0.36, 0.66, moyen.b * 0.6 + ample * 0.55 - 0.05);
	c *= mix(vec3(1.0), mix(vec3(0.80, 0.92, 0.86), vec3(1.22, 1.08, 0.86), sec), 0.75 * (1.0 - blanc));
	float nu = verdure * smoothstep(0.60, 0.74, large.b * 0.7 + moyen.b * 0.4) * (1.0 - blanc);
	c = mix(c, vec3(0.20, 0.150, 0.092), nu * 0.55);
	vec4 m = mix(mix(terre, herbe, verdure * (1.0 - nu)), pierre, roc);
	float detail = mix(m.b, 0.5 + (terre.b - 0.5) * 0.25, blanc);
	c = mix(c, mix(vec3(0.150, 0.138, 0.124), vec3(0.265, 0.235, 0.196), 0.35 + 0.5 * smoothstep(0.3, 0.7, strates) * large.b), roc * (1.0 - blanc) * 0.85);
	c *= (0.42 + 1.16 * detail) * (0.84 + 0.32 * large.b);
	// La berge : du sable sec, puis mouillé, puis la vase du fond. L'herbe y descend par endroits.
	float s = (texture(rives, AU_SOL(rives, lieu, cote)).r - 0.5) * 3.0 + (large.b - 0.5) * 0.35 + (terre.b - 0.5) * 0.18;
	float greve = smoothstep(-0.42, -0.12, s) * (1.0 - blanc * 0.8);
	vec3 sable = mix(vec3(0.34, 0.275, 0.185), vec3(0.17, 0.135, 0.088), smoothstep(-0.20, 0.0, s)) * (0.62 + 0.76 * terre.b);
	c = mix(c, sable, greve * (1.0 - roc * 0.6));

	c *= 1.0 - 0.30 * mouille * (1.0 - blanc);
	c = mix(c, vec3(dot(c, vec3(0.5, 0.45, 0.05))) * vec3(1.28, 1.02, 0.60), aride * verdure * (1.0 - blanc));
	float trait = smoothstep(0.93, 1.0, sin((lieu.x + lieu.y) * 1.1 + sin(lieu.x * 0.31) * 2.0)) * 0.05;
	vec3 papier = vers_lineaire(vec3(0.83, 0.75, 0.58)) * (0.86 + 0.28 * large.b - trait);
	float su = smoothstep(0.35, 0.65, vu + (large.b - 0.5) * 0.25);
	c = mix(papier, c, su);
	vec2 pente = (m.rg - 0.5) * 1.1 * su * (1.0 - blanc * 0.7);
	n = normalize(n + vec3(pente.x, 0.0, pente.y));
	NORMAL = normalize((VIEW_MATRIX * vec4(mix(vec3(0.0, 1.0, 0.0), n, su), 0.0)).xyz);
	nuage = mix(1.0, ombre_de_nuage(lieu), su);
	ECLAIRER(c, du_ciel(n.y, 0.9 + 0.1 * detail), length(VERTEX))
}
