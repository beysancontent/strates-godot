#include "res://scripts/tons.gdshaderinc"
// Chaque plante porte deux couleurs : celle de la saison qui finit, celle de la saison qui vient. Leur transparence dit s'il reste des feuilles.
uniform float melange = 0.0;
uniform vec4 clairiere = vec4(0.0); // x, z, rayon, et de 0 à 1 : là où l'on se bat, les plantes s'effacent
varying flat vec3 teinte;
varying flat float feuille;
varying vec3 au_monde;
varying float gris;
global uniform sampler2DArray feuillages : filter_linear_mipmap, repeat_disable;

void vertex() {
	float couche = floor(UV2.x + 0.01);
	feuille = step(9.5, couche);
	float pierre = step(5.5, couche) * step(couche, 6.5);
	teinte = mix(vers_lineaire(COLOR.rgb), vers_lineaire(INSTANCE_CUSTOM.rgb), melange);
	// Deux arbres voisins n'ont ni la même clarté, ni tout à fait le même vert.
	float sort = fract(sin(dot(MODEL_MATRIX[3].xz, vec2(12.9898, 78.233))) * 43758.5);
	teinte *= (0.78 + 0.40 * sort) * mix(vec3(1.0), mix(vec3(0.84, 1.0, 0.92), vec3(1.20, 1.03, 0.80), fract(sort * 17.0)), feuille);
	float touffu = mix(COLOR.a, INSTANCE_CUSTOM.a, melange);
	// COLOR est déjà la couleur de la plante multipliée par celle du modèle : un tronc reprend la sienne ici.
	if (feuille + pierre < 0.5) teinte = couche > 1.5 ? vec3(0.125, 0.075, 0.040) : couche > 0.5 ? vec3(0.2) : vec3(0.42, 0.05, 0.03);
	if (feuille > 0.5) VERTEX = mix(vec3(0.0, 0.42, 0.0) * step(0.2, VERTEX.y), VERTEX, clamp(touffu * 1.3, 0.0, 1.0));
	VERTEX *= 1.0 + 0.25 * (1.0 - pierre);
	gris = UV2.y;
	vec3 pied = MODEL_MATRIX[3].xyz;
	VERTEX *= 1.0 - clairiere.w * (1.0 - smoothstep(clairiere.z - 0.8, clairiere.z, distance(pied.xz, clairiere.xy)));
	float vent = VERTEX.y * VERTEX.y * (sin(TIME * 1.3 + pied.x * 0.35 + pied.z * 0.21) + 0.45 * sin(TIME * 3.1 + pied.x * 1.7 + VERTEX.x * 4.0));
	VERTEX.xz += vent * 0.022 * (1.0 - pierre);
	au_monde = (MODEL_MATRIX * vec4(VERTEX, 1.0)).xyz;
}

void fragment() {
	float couche = floor(UV2.x + 0.01);
	vec3 n = NORMAL;
	vec4 m;
	if (couche > 12.5) { // un feuillage découpé ; sa normale est celle de l'arbre entier
		vec4 f = texture(feuillages, vec3(UV, couche - 13.0));
		// De loin l'image s'affine et les feuilles se perdraient : on coupe de moins en moins.
		vec2 g = fwidth(UV) * 256.0;
		if (f.a < mix(0.45, 0.16, clamp(log2(max(max(g.x, g.y), 1.0)) * 0.3, 0.0, 1.0))) discard;
		m = vec4(0.5, 0.5, clamp((f.g - 0.46) * 1.7 + 0.5, 0.0, 1.0), 1.0);
	} else {
		m = texture(matieres, vec3(UV * (couche == 10.0 ? 1.0 : 1.4), min(couche, 11.0)));
		if (!FRONT_FACING) n = -n;
		n = creuser(n, VERTEX, UV, (m.rg - 0.5) * 0.9);
	}
	vec3 nm = normalize((INV_VIEW_MATRIX * vec4(n, 0.0)).xyz);
	// Le feuillage laisse passer un peu de lumière : ses faces à l'ombre restent vertes.
	NORMAL = normalize(mix(n, (VIEW_MATRIX * vec4(0.0, 1.0, 0.0, 0.0)).xyz, 0.28 * feuille));
	float recoin = mix(gris, 1.0, 0.15);
	vec3 c = teinte * mix(vec3(1.0), vec3(0.74, 0.68, 0.62), feuille) * (0.65 + 0.7 * m.b) * mix(1.0, 0.60 + 0.62 * smoothstep(0.1, 0.9, recoin), feuille);
	// La neige tient sur le dessus ; entre les aiguilles, le vert reste.
	float prise = couche > 12.5 ? 0.85 * smoothstep(0.42, 0.72, m.b * 0.7 + nm.y * 0.3) : 0.9 * smoothstep(0.30, 0.75, nm.y + (m.b - 0.5) * 0.7);
	c = mix(c, vec3(0.80, 0.85, 0.92), neige * prise);
	nuage = ombre_de_nuage(au_monde.xz);
	ECLAIRER(c, du_ciel(nm.y, recoin) * mix(vec3(1.0), vec3(1.34, 1.36, 1.26), feuille), length(VERTEX))
}
