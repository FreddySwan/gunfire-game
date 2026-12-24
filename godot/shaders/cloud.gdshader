// The solid heart of a smoke grenade. It hides whatever is behind it, and costs less than many soft puffs.
shader_type spatial;
render_mode unshaded, fog_disabled, shadows_disabled, ambient_light_disabled;
#include "light.gdshaderinc"
varying vec3 at;
varying vec3 side;

void vertex() {
	vec4 w = MODEL_MATRIX * vec4(VERTEX, 1.);
	float n = textureLod(noise_map, (w.xz + w.y * .7) * .06 + TIME * .01, 0.).r;
	w.xyz += normalize(mat3(MODEL_MATRIX) * NORMAL) * (n - .5) * .7;
	at = w.xyz;
	side = normalize(mat3(MODEL_MATRIX) * NORMAL);
	VERTEX = (inverse(MODEL_MATRIX) * w).xyz;
}

void fragment() {
	vec3 n = normalize(side);
	float grain = texture(noise_map, (at.xz + at.y) * .11 + TIME * .012).g;
	vec3 c = vec3(.42, .43, .43) * (.8 + .4 * grain) * (around(n.y) * .9 + sun_light * (.35 + .3 * max(dot(n, sun_dir), 0.)));
	ALBEDO = film(mix(c, haze_color, haze(distance(at, CAMERA_POSITION_WORLD))));
}
