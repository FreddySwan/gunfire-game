// Houses, fences, props: everything that stands on the map. Every corner says which picture it shows.
shader_type spatial;
render_mode unshaded, fog_disabled, shadows_disabled, ambient_light_disabled;
#include "light.gdshaderinc"

/// Snow on whatever faces up
uniform float snow = 0.;
uniform sampler2DArray pictures : filter_linear_mipmap, repeat_enable;
varying flat float layer;
varying vec4 tint;
varying vec2 more;
varying vec3 at;
varying vec3 side;
varying float far;

void vertex() {
	vec4 wh = MODEL_MATRIX * vec4(VERTEX, 1.);
	at = wh.xyz;
	side = normalize(mat3(MODEL_MATRIX) * NORMAL);
	// Tint in hundredths, then how open the place is to the sky, then dirt and glow
	layer = digits(CUSTOM0.y, 1., 64.);
	tint = vec4(digits(CUSTOM0.x, 1., 256.) / 100., digits(CUSTOM0.x, 256., 256.) / 100., digits(CUSTOM0.x, 65536., 256.) / 100., digits(CUSTOM0.y, 64., 256.) / 255.);
	more = vec2(digits(CUSTOM0.y, 16384., 256.) / 255., digits(CUSTOM0.y, 4194304., 4.) / 3.);
	far = haze(distance(at, CAMERA_POSITION_WORLD));
}

void fragment() {
	vec3 c = seen(texture(pictures, vec3(UV, layer)).rgb) * tint.rgb;
	float broad = texture(noise_map, (at.xz * .31 + at.y * .27) / 32.).r;
	c *= .86 + .28 * broad;
	c = mix(c, c * vec3(.40, .36, .31), smoothstep(.25, .95, more.x + broad * .65 - .2) * .8 * step(.004, more.x));
	vec3 n = normalize(side);
	c = mix(c, vec3(.80, .84, .90) * (.93 + .1 * broad), smoothstep(.62, .86, n.y + (broad - .5) * .3) * snow * step(.3, tint.a));
	float sun = max(dot(n, sun_dir), 0.);
	vec3 light = around(n.y) * (.35 + .65 * tint.a) + sun_light * sun * sunny(at, n);
	c = c * light + tint.rgb * more.y * 9.;
	ALBEDO = film(mix(c, haze_color, far));
}
