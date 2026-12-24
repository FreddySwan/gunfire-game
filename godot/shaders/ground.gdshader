// The ground: three pictures that wear into each other.
shader_type spatial;
render_mode unshaded, fog_disabled, shadows_disabled, ambient_light_disabled;
#include "light.gdshaderinc"

uniform sampler2DArray pictures : filter_linear_mipmap, repeat_enable;
/// Picture, size in metres and shade of the main surface, of loose dirt and of slabs
uniform vec3 base;
uniform vec3 dirt;
uniform vec3 slab;
uniform float wet;
varying vec3 at;

void vertex() { at = (MODEL_MATRIX * vec4(VERTEX, 1.)).xyz; }

void fragment() {
	vec4 here = texture(shade_map, at.xz / map_size);
	float n0 = texture(noise_map, (at.xz * .21 + 3.7) / 32.).r, n1 = texture(noise_map, at.xz * 1.3 / 32.).g;
	vec3 a = seen(texture(pictures, vec3(at.xz / base.y, base.x)).rgb) * base.z;
	vec3 b = seen(texture(pictures, vec3(at.xz / dirt.y, dirt.x)).rgb) * dirt.z;
	vec3 c = seen(texture(pictures, vec3(at.xz / slab.y, slab.x)).rgb) * slab.z;
	float s = smoothstep(.46, .54, here.g);
	a = mix(a, c, s);
	float d = smoothstep(.42, .62, here.r * .9 + (n0 - .5) * .75 + (n1 - .5) * .35 + dot(b - a, vec3(.4)) * .35 - s * .16);
	c = mix(a, b, d) * (.82 + .34 * n0 + .1 * (n1 - .5));
	c *= 1. - .5 * smoothstep(.10, .0, abs(here.g - .5)) * step(.02, here.g) * (1. - d);
	float w = n0 * .72 + n1 * .22 + .03 - d * .1;
	c *= 1. - .5 * smoothstep(.8 - wet, 1. - wet, w);
	float lit = smoothstep(-.12, .12, at.y - here.b * HIGH + .02);
	c *= around(1.) * (.3 + .7 * here.a) + sun_light * sun_dir.y * lit;
	ALBEDO = film(mix(c, haze_color, haze(distance(at, CAMERA_POSITION_WORLD))));
}
