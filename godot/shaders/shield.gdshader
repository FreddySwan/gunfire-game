// Light around somebody whose skill protects or hides them: bright towards the outline, with a wave that runs over it.
shader_type spatial;
render_mode unshaded, fog_disabled, shadows_disabled, depth_draw_never, cull_disabled, blend_add;
uniform vec3 color = vec3(.5, .82, 1.);
uniform float strong = 0.;
varying float high;

void vertex() { high = VERTEX.y; }

void fragment() {
	float f = pow(1. - abs(dot(normalize(NORMAL), VIEW)), 2.2);
	float w = smoothstep(.35, 0., abs(fract(TIME * .7) * 3.4 - 1.2 - high * 1.5));
	ALBEDO = (color + f * .35) * (f * .75 + w * .12 + .035) * strong;
}
