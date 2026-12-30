shader_type spatial;
render_mode unshaded, blend_add, cull_disabled, depth_draw_never, shadows_disabled;
// Le feu : une flamme qui danse, toujours de face, et sa lueur autour.
global uniform sampler2DArray matieres : filter_linear_mipmap, repeat_enable;
uniform float halo = 0.0;
varying float phase;

void vertex() {
	vec3 p = (MODEL_MATRIX * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
	phase = p.x * 3.1 + p.z;
	float t = length(MODEL_MATRIX[0].xyz);
	vec3 haut = mix(vec3(0.0, 1.0, 0.0), INV_VIEW_MATRIX[1].xyz, halo > 0.5 ? 1.0 : 0.45);
	VERTEX = p + (INV_VIEW_MATRIX[0].xyz * VERTEX.x + haut * VERTEX.y) * t;
	MODELVIEW_MATRIX = VIEW_MATRIX;
}

void fragment() {
	vec2 u = UV * 2.0 - 1.0;
	float bat = 0.88 + 0.08 * sin(TIME * 9.0 + phase) + 0.06 * sin(TIME * 23.0 + phase * 2.0);
	if (halo > 0.5) {
		float r = 1.0 - clamp(length(u), 0.0, 1.0);
		ALBEDO = vec3(1.0, 0.42, 0.12) * r * r * 0.34 * bat;
	} else {
		float y = 1.0 - UV.y;
		float n = texture(matieres, vec3(vec2(UV.x * 0.35 + phase, UV.y * 0.30 + TIME * 0.42), 7.0)).b - 0.5;
		float x = u.x + n * 1.5 * y + 0.10 * sin(TIME * 5.0 + y * 5.0 + phase) * y;
		float corps_f = 1.0 - smoothstep(0.0, 1.0, abs(x) / (0.62 * sqrt(max(y + 0.05, 0.0)) * (1.05 - y) * 1.7 + 0.001));
		corps_f *= smoothstep(1.0, 0.55, y + n * 0.6) * smoothstep(0.0, 0.10, y);
		ALBEDO = mix(vec3(1.0, 0.20, 0.03), vec3(1.0, 0.86, 0.45), clamp(corps_f * 1.3 - y * 0.55, 0.0, 1.0)) * corps_f * 1.7 * bat;
	}
}
