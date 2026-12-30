#include "res://scripts/tons.gdshaderinc"
// L'eau : au bord on voit le fond, plus loin elle s'assombrit ; des rides glissent, le ciel et le soleil s'y reflètent.
// Elle s'arrête là où le pays est inconnu.
uniform sampler2D connu : filter_linear, repeat_disable;
uniform sampler2D fond : filter_linear, repeat_disable; // la hauteur du sol, un point par coin de case
uniform sampler2D rives : filter_linear, repeat_disable; // la distance au bord de l'eau
uniform float cote = 256.0;
uniform vec3 eclat = vec3(1.0, 0.95, 0.85);
// Les bateaux : x, z, cap, demi-longueur ; et leur demi-largeur au ras de l'eau. L'eau ne se dessine pas dans une coque.
uniform vec4 coques[16];
uniform float largeurs[16];
uniform int combien = 0;
varying vec3 lieu;

void vertex() { lieu = (MODEL_MATRIX * vec4(VERTEX, 1.0)).xyz; }

void fragment() {
	if (texture(connu, lieu.xz / cote + 0.5).r < 0.45) discard;
	for (int i = 0; i < combien; i++) {
		vec2 d = lieu.xz - coques[i].xy;
		float co = cos(coques[i].z), si = sin(coques[i].z);
		float t = abs(co * d.x - si * d.y) / coques[i].w;
		if (t < 1.0 && abs(si * d.x + co * d.y) < largeurs[i] * pow(1.0 - pow(t, 2.4), 0.62)) discard;
	}
	float s = (texture(rives, AU_SOL(rives, lieu.xz, cote)).r - 0.5) * 3.0;
	if (s < -0.75) discard; // plus loin que la berge, il n'y a pas d'eau
	vec3 profonde = vers_lineaire(COLOR.rgb);
	float glace = smoothstep(0.45, 0.62, profonde.r);
	float bas = texture(fond, AU_SOL(fond, lieu.xz, cote)).r;
	float mer = smoothstep(0.0, -0.25, bas) * smoothstep(0.06, 0.02, lieu.y); // une rivière qui arrive à la mer en prend la couleur
	float prof = max(0.0, mix(lieu.y, min(lieu.y, 0.0), mer) - bas);
	profonde = mix(profonde, mix(vec3(0.030, 0.095, 0.105), vec3(0.012, 0.042, 0.066), smoothstep(0.2, 2.2, prof)), mer * (1.0 - glace));
	// Trois trains de rides, de plus en plus fines ; de loin, on ne garde que les grandes.
	float loin = length(VERTEX);
	float fines = smoothstep(60.0, 12.0, loin);
	vec2 a = texture(matieres, vec3(lieu.xz * 0.085 + TIME * vec2(0.010, 0.006), 0.0)).rg - 0.5;
	vec2 b = texture(matieres, vec3(lieu.zx * 0.23 - TIME * vec2(0.018, 0.012), 7.0)).rg - 0.5;
	vec2 d = texture(matieres, vec3(lieu.xz * 0.61 + TIME * vec2(-0.030, 0.034), 7.0)).rg - 0.5;
	vec2 ride = a * 0.55 + (b * 0.22 + d * 0.16 * fines) * mix(0.75, 1.25, mer);
	vec3 n = normalize(vec3(ride.x, 1.0, ride.y));
	n = normalize(mix(n, vec3(0.0, 1.0, 0.0), glace * 0.85));
	vec3 vers = normalize(CAMERA_POSITION_WORLD - lieu);
	float face = clamp(dot(n, vers), 0.0, 1.0);
	// Le fond, vu à travers : la vase et le sable s'effacent, le rouge d'abord.
	float grain = texture(matieres, vec3(lieu.xz * 0.40 + n.xz * 0.12, 7.0)).b;
	vec3 lit = vec3(0.20, 0.160, 0.100) * (0.6 + 0.8 * grain);
	vec3 passe = exp(-prof * vec3(20.0, 12.0, 11.0) / max(vers.y, 0.35));
	vec3 c = mix(profonde * (0.86 + 0.28 * texture(matieres, vec3(lieu.xz * 0.021, 0.0)).b), lit, passe * (1.0 - glace));
	c = mix(c, vec3(0.74, 0.80, 0.86) * (0.7 + 0.6 * texture(matieres, vec3(lieu.xz * 0.16, 6.0)).b), glace * 0.7);
	// Le ciel : pâle à l'horizon, bleu là-haut.
	vec3 r = reflect(-vers, n);
	vec3 voit = mix(vers_lineaire(ciel) * 0.95, vec3(0.16, 0.30, 0.50), smoothstep(0.05, 0.85, r.y));
	float miroir = 0.05 + 0.95 * pow(1.0 - face, 4.0);
	// L'écume : un liseré qui va et vient sur les plages, presque rien au bord des rivières.
	float va = sin(prof * 46.0 - TIME * 0.9 + (a.x + b.y) * 12.0);
	float ecume = smoothstep(0.35, 1.0, va + (grain - 0.5) * 1.4) * smoothstep(0.11, 0.015, prof) * mix(0.10, 0.55, mer) * (1.0 - glace);
	// Là où le lit descend, l'eau court et blanchit.
	vec3 pente = normalize(cross(dFdx(lieu), dFdy(lieu)));
	float chute = smoothstep(0.004, 0.10, 1.0 - abs(pente.y)) * (1.0 - glace);
	float remous = texture(matieres, vec3(lieu.xz * 0.9 + vec2(TIME * 0.05, -TIME * 0.04) + b * 0.3, 7.0)).b * 0.6 + texture(matieres, vec3(lieu.zx * 0.47 - TIME * vec2(0.06, 0.05), 0.0)).b * 0.5;
	ecume = max(ecume, chute * smoothstep(0.50, 0.72, remous + chute * 0.12));
	float reflet = pow(clamp(dot(r, vers_soleil), 0.0, 1.0), 140.0) * (1.0 - glace);
	nuage = ombre_de_nuage(lieu.xz);
	c = mix(c, vec3(0.72, 0.76, 0.76), ecume);
	ECLAIRER(c * (1.0 - miroir * 0.8), du_ciel(1.0, 1.0), loin)
	AJOUTER((voit * miroir * 0.85 * (1.0 - ecume) + eclat * smoothstep(0.25, 1.0, reflet) * 0.6 * nuage) * (1.0 - brume))
}
