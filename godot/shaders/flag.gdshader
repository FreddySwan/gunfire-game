// Flags and their poles. The cloth waves by itself.
shader_type spatial;
render_mode unshaded, fog_disabled, shadows_disabled, cull_disabled;
#include "light.gdshaderinc"
uniform vec4 color;
uniform float wave = 0.;
varying float bright;

void vertex() {
	float x = VERTEX.x / 2.1, k = NODE_POSITION_WORLD.x;
	float slope = cos(x * 7. - TIME * 5. + k);
	VERTEX.z += wave * x * (sin(x * 7. - TIME * 5. + k) * .17 + sin(x * 3. - TIME * 2.3) * .12);
	vec3 n = normalize(mat3(MODEL_MATRIX) * NORMAL);
	bright = mix(.35 + .65 * max(dot(n, sun_dir), 0.), .8 + .25 * slope * x, wave);
}

void fragment() { ALBEDO = film(seen(color.rgb) * (vec3(.32, .35, .38) + sun_light * bright * .8)); }
