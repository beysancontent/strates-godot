// Ce que Blender a sculpté : bâtiments, gens, bêtes. UV2 porte la matière (et +100 pour la couleur de la tribu) et l'ombre des recoins.
#include "res://scripts/tons.gdshaderinc"
uniform vec3 tribu = vec3(0.7, 0.27, 0.17);
uniform float voisine = 0.0;
uniform vec3 teinte = vec3(1.0);   // linéaire : la couleur d'une peau de tente, d'un pelage
uniform float sous_la_neige = 1.0; // 0 pour ce qui bouge
uniform float drape = 0.0;         // 1 : le modèle épouse le terrain (champs, enclos)
uniform float culture = 0.0;       // 1 : un champ, qui change avec l'année
uniform sampler2D fond : filter_linear, repeat_disable;
uniform float cote = 256.0;
varying vec3 ici;
varying vec3 au_monde;
varying float tige;                // 1 sur ce qui pousse dans un champ

void vertex() {
	ici = VERTEX;
	tige = 0.0;
	if (culture > 0.5) { // le blé lève, monte, mûrit, puis il ne reste que le chaume ; l'épouvantail, lui, ne bouge pas
		float quoi = floor(UV2.x + 0.01);
		float veille = min(distance(VERTEX.xz, vec2(0.32, 0.27)), distance(VERTEX.xz, vec2(0.38, 0.0)));
		tige = max(step(10.5, quoi) * step(quoi, 11.5), step(2.5, quoi) * step(quoi, 3.5) * max(step(VERTEX.y, 0.38), step(0.12, veille)));
		VERTEX.y *= mix(1.0, epis.x, tige);
	}
	if (drape > 0.5) {
		vec2 q = (MODEL_MATRIX * vec4(VERTEX, 1.0)).xz;
		float d = textureLod(fond, AU_SOL(fond, q, cote), 0.0).r - MODEL_MATRIX[3].y;
		VERTEX.y += (max(d, -0.04) + 0.03) / length(MODEL_MATRIX[1].xyz);
	}
	au_monde = (MODEL_MATRIX * vec4(VERTEX, 1.0)).xyz;
}

void fragment() {
	float marque = step(50.0, UV2.x);
	float couche = floor(UV2.x - marque * 100.0 + 0.01);
	float lueur = step(11.5, couche);
	vec4 m = texture(matieres, vec3(UV, min(couche, 11.0)));
	float recoin = UV2.y;
	vec3 t = vers_lineaire(tribu);
	vec3 c = vers_lineaire(COLOR.rgb);
	c = mix(c, mix(vec3(0.085, 0.215, 0.030), c, max(epis.y, 0.0)), tige);
	c = mix(c * mix(vec3(1.0), mix(t, vec3(1.0), 0.62), voisine), t * c, marque) * teinte;
	c *= (0.42 + 1.16 * m.b) * mix(1.3, 1.0, sous_la_neige); // les gens ressortent un peu
	vec3 n = creuser(NORMAL, VERTEX, UV, (m.rg - 0.5) * 1.7);
	vec3 nm = normalize((INV_VIEW_MATRIX * vec4(n, 0.0)).xyz);
#ifdef BRISE
	float trou = texture(matieres, vec3(ici.xz * 0.8 + ici.y * 0.37, 7.0)).b * 0.6 + texture(matieres, vec3(ici.xy * 0.45 + 0.3, 0.0)).b * 0.6;
	if (ici.y > 0.12 && trou > 0.66 && (couche == 3.0 || couche == 4.0 || couche == 5.0 || couche == 1.0)) discard;
	c *= mix(vec3(0.16, 0.13, 0.12), vec3(0.62, 0.58, 0.55), smoothstep(0.62, 0.40, trou)) ;
#endif
	float blanc = neige * sous_la_neige * smoothstep(0.35, 0.75, nm.y + (m.b - 0.5) * 0.5) * smoothstep(0.25, 0.7, recoin);
	c = mix(c, vec3(0.80, 0.85, 0.92), blanc);
	c *= 1.0 - 0.22 * mouille * sous_la_neige;
	NORMAL = n;
	nuage = ombre_de_nuage(au_monde.xz);
	ECLAIRER(c * mix(0.75, 1.08, recoin), du_ciel(nm.y, recoin) * 1.45 + lueur * vec3(1.6, 1.25, 0.9), length(VERTEX))
}
