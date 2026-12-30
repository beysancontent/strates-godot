shader_type spatial;
render_mode unshaded, cull_disabled, depth_draw_never, shadows_disabled;
// La fumée des foyers et des toits : des bouffées qui montent, grossissent et s'effacent. Tout se calcule ici, sans rien demander au processeur.
global uniform sampler2DArray matieres : filter_linear_mipmap, repeat_enable;
global uniform vec3 voute;
varying float age;
varying float force;

void vertex() {
	vec3 pied = MODEL_MATRIX[3].xyz;
	float phase = INSTANCE_CUSTOM.r;
	force = INSTANCE_CUSTOM.b;
	age = fract(TIME * 0.11 + phase);
	float t = mix(0.10, 0.62, age) * INSTANCE_CUSTOM.g;
	vec3 p = pied + vec3(age * age * 1.5 + 0.10 * sin(TIME * 0.9 + phase * 17.0) * age, age * 2.9, age * age * 0.5) * INSTANCE_CUSTOM.g;
	float a = phase * 40.0 + age * 1.5;
	vec2 q = mat2(vec2(cos(a), sin(a)), vec2(-sin(a), cos(a))) * VERTEX.xy * t;
	VERTEX = p + INV_VIEW_MATRIX[0].xyz * q.x + INV_VIEW_MATRIX[1].xyz * q.y;
	MODELVIEW_MATRIX = VIEW_MATRIX;
}

void fragment() {
	float r = length(UV * 2.0 - 1.0);
	float n = texture(matieres, vec3(UV * 0.35 + force, 0.0)).b;
	ALBEDO = mix(vec3(0.55, 0.52, 0.50), vec3(0.86, 0.87, 0.88), age);
	ALPHA = smoothstep(1.0, 0.15, r + (n - 0.5) * 0.8) * min(age * 7.0, 1.0) * (1.0 - age) * (1.0 - age) * 0.55 * force;
}
