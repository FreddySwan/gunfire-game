// A dome that is always behind everything.
shader_type spatial;
render_mode unshaded, fog_disabled, shadows_disabled, ambient_light_disabled, cull_disabled, depth_draw_never;
#include "light.gdshaderinc"

uniform sampler2D picture : filter_linear, repeat_enable;
uniform float turn;
uniform float power;
varying vec3 dir;

void vertex() {
	dir = VERTEX;
	POSITION = PROJECTION_MATRIX * vec4(mat3(VIEW_MATRIX) * VERTEX * 130., 1.);
}

void fragment() {
	vec3 d = normalize(dir);
	vec3 v = pow(textureLod(picture, vec2(atan(d.z, d.x) / TAU - turn, clamp(1. - asin(d.y) / (PI * .5), .002, .998)), 0.).rgb, vec3(2.2));
	vec3 c = v / max(1. - v, vec3(.02)) * power;
	ALBEDO = film(mix(c, haze_color, smoothstep(.12, -.01, d.y)));
}
