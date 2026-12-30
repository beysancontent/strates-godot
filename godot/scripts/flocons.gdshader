shader_type spatial;
render_mode unshaded, cull_disabled, depth_draw_never, shadows_disabled;
// Ce qui tombe du ciel : toujours la même poignée de grains, qui revient autour du regard. De la neige, de la pluie ou de la cendre.
uniform vec3 centre;
uniform float force = 0.0;
uniform float pluie = 0.0;
uniform vec3 teinte = vec3(0.97, 0.98, 1.0);

void vertex() {
	vec3 g = MODEL_MATRIX[3].xyz;
	vec3 flotte = vec3(sin(TIME * 0.7 + g.x * 40.0) * 0.6 + TIME * 0.5, -TIME * (0.9 + g.z * 0.7), cos(TIME * 0.5 + g.y * 30.0) * 0.6);
	vec3 raie = vec3(TIME * 2.6, -TIME * (15.0 + g.z * 5.0), 0.0);
	float etendue = mix(26.0, 19.0, pluie);
	vec3 p = g * etendue + mix(flotte, raie, pluie);
	p = centre + (fract((p - centre) / etendue) - 0.5) * etendue;
	float la = step(g.x * 0.999, force) * smoothstep(3.0, 6.0, distance(p, CAMERA_POSITION_WORLD)); // rien contre l'œil
	vec3 droite = INV_VIEW_MATRIX[0].xyz;
	vec3 neige_ici = (droite * VERTEX.x + INV_VIEW_MATRIX[1].xyz * VERTEX.y) * 0.05;
	vec3 pluie_ici = droite * VERTEX.x * 0.011 + vec3(-0.16, 1.0, 0.0) * VERTEX.y * 0.42;
	VERTEX = p + mix(neige_ici, pluie_ici, pluie) * la;
	MODELVIEW_MATRIX = VIEW_MATRIX;
}

void fragment() {
	vec2 q = UV * 2.0 - 1.0;
	ALBEDO = teinte;
	ALPHA = mix(smoothstep(1.0, 0.3, length(q)) * 0.85, (1.0 - abs(q.y)) * (1.0 - abs(q.x)) * 0.6, pluie);
}
