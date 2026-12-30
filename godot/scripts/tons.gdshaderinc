// La lumière du jeu, la même pour tout ce qui se dessine.
// Le rendu « Compatibilité » (le seul qui marche sur le web) dessine le soleil et ses ombres dans une seconde
// passe, ajoutée en couleurs d'écran : tout devient trop clair et trop vif. On calcule donc nous-mêmes la couleur
// voulue avec et sans soleil, et on ne laisse à la seconde passe que la différence.
global uniform vec3 voute;          // la lumière du ciel, linéaire
global uniform vec3 ciel;           // la couleur de l'horizon, telle qu'à l'écran
global uniform vec3 vers_soleil;
global uniform vec3 soleil;         // la lumière du soleil, linéaire
global uniform float brume_debut;
global uniform float brume_fin;
global uniform float neige;         // de 0 à 1 : ce qui se pose sur les toits et les branches
global uniform float mouille;       // de 0 à 1 : la pluie assombrit la terre et les toits
global uniform vec3 epis;           // les champs : hauteur des tiges, leur or, et les épis
global uniform sampler2DArray matieres : filter_linear_mipmap, repeat_enable;
// L'endroit d'un point du pays dans une image qui a un point par coin de case, ou plusieurs.
#define AU_SOL(T, P, C) ((((P) / (C) + 0.5) * (vec2(textureSize(T, 0)) - 1.0) + 0.5) / vec2(textureSize(T, 0)))
varying vec3 base;                  // la couleur de la surface, linéaire
varying vec3 jour;                  // la lumière du ciel qui arrive là : moins dans les recoins, moins par-dessous
varying float brume;
varying float nuage;                // l'ombre des nuages

vec3 vers_lineaire(vec3 c) { return mix(c / 12.92, pow((max(c, vec3(0.0)) + 0.055) / 1.055, vec3(2.4)), step(0.04045, c)); }
vec3 vers_ecran(vec3 c) { return mix(c * 12.92, 1.055 * pow(max(c, vec3(0.0)), vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c)); }

vec3 courbe(vec3 c) {
	c = mat3(vec3(0.59719, 0.07600, 0.02840), vec3(0.35458, 0.90834, 0.13383), vec3(0.04823, 0.01566, 0.83777)) * (c / 0.6);
	c = (c * (c + 0.0245786) - 0.000090537) / (c * (0.983729 * c + 0.4329510) + 0.238081);
	c = mat3(vec3(1.60475, -0.10208, -0.00327), vec3(-0.53108, 1.10813, -0.07276), vec3(-0.07367, -0.00605, 1.07602)) * c;
	return clamp(mix(vec3(dot(c, vec3(0.30, 0.59, 0.11))), c, 0.88), 0.0, 1.0); // un peu moins vif, comme une photo
}

// Le ciel éclaire par-dessus, un peu bleu ; le sol renvoie par-dessous un reste de chaleur.
vec3 du_ciel(float haut, float recoin) {
	return voute * mix(vec3(0.62, 0.55, 0.46), vec3(1.10, 1.14, 1.20), haut * 0.5 + 0.5) * recoin;
}
float voile(float loin) { float x = clamp((loin - brume_debut) / (brume_fin - brume_debut), 0.0, 1.0); return x * x * 0.8; }
float ombre_de_nuage(vec2 lieu) {
	float n = texture(matieres, vec3(lieu * 0.011 + TIME * vec2(0.0022, 0.0012), 0.0)).b;
	return 1.0 - 0.42 * smoothstep(0.50, 0.62, n);
}
// Le relief d'une matière, sans tangentes : la pente de l'image suffit.
vec3 creuser(vec3 n, vec3 p, vec2 uv, vec2 pente) {
	vec3 px = dFdx(p);
	vec3 py = dFdy(p);
	vec2 ux = dFdx(uv);
	vec2 uy = dFdy(uv);
	vec3 a = cross(py, n);
	vec3 b = cross(n, px);
	vec3 t = a * ux.x + b * uy.x;
	vec3 s = a * ux.y + b * uy.y;
	float k = inversesqrt(max(max(dot(t, t), dot(s, s)), 1e-12));
	return normalize(n + (t * pente.x + s * pente.y) * k);
}

#ifdef SEUL
// D'un seul coup, soleil compris : deux fois moins de travail pour un téléphone, mais rien ne reçoit d'ombre.
#define ECLAIRER(B, J, LOIN) base = (B); jour = (J); brume = voile(LOIN); ALBEDO = mix(vers_ecran(courbe(base * (jour + soleil * clamp(dot(NORMAL, (VIEW_MATRIX * vec4(vers_soleil, 0.0)).xyz), 0.0, 1.0) * nuage))), ciel, brume);
#define AJOUTER(L) ALBEDO += (L);
#else
#define ECLAIRER(B, J, LOIN) base = (B); jour = (J); brume = voile(LOIN); ALBEDO = vers_ecran(base); EMISSION = mix(vers_ecran(courbe(base * jour)), ciel, brume);
#define AJOUTER(L) EMISSION += (L);

void light() {
	float face = clamp(dot(NORMAL, LIGHT), 0.0, 1.0);
	vec3 recue = LIGHT_COLOR / PI * face * ATTENUATION;
	if (LIGHT_IS_DIRECTIONAL) {
		vec3 ombre = vers_ecran(courbe(base * jour));
		vec3 plein = vers_ecran(courbe(base * (jour + recue * nuage)));
		DIFFUSE_LIGHT += vers_lineaire(max(plein - ombre, vec3(0.0)) * (1.0 - brume)) / max(base, vec3(0.001));
	} else {
		DIFFUSE_LIGHT += recue;
	}
}
#endif
