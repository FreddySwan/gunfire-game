// Soldiers and their weapons. All movements are rows of one picture: every row holds where each joint is at one moment.
// The graphics chip works out the figure, so the processor has nothing to do with it.
shader_type spatial;
render_mode unshaded, fog_disabled, shadows_disabled, ambient_light_disabled;
#include "light.gdshaderinc"

uniform sampler2DArray pictures : filter_linear_mipmap, repeat_enable;
uniform sampler2D poses : filter_linear, repeat_disable;
/// Row now, row before, how much of the row before, and the row of loading or -1
uniform vec4 pose = vec4(0., 0., 0., -1.);
/// Looking up or down, the push of a shot, height of the hips against the row of loading, and a flash when hit
uniform vec4 lean = vec4(0.);
/// Which picture the cloth is printed with
uniform float print_layer = 40.;

const float ROWS = 1122.;
/// How much a joint follows the aim, from the hips to the weapon
const float AIM[23] = float[23](0., .2, .4, .62, .75, .85, .7, .9, 1., 1., 0., 0., 0., 0., .7, .9, 1., 1., 0., 0., 0., 0., 1.);

varying flat float layer;
varying flat float paint;
varying vec4 tint;
varying vec3 spot;
varying vec3 grain;
varying vec3 side;
varying vec3 at;
varying vec2 lit;

vec4 joint(float b, float n, float v) { return textureLod(poses, vec2((b * 3. + n + .5) / 69., v), 0.); }

// Three rows of a matrix, the last one stays empty.
mat4 frame(vec2 b, vec2 w, float row) {
	float v = (row + .5) / ROWS;
	mat4 m = mat4(joint(b.x, 0., v), joint(b.x, 1., v), joint(b.x, 2., v), vec4(0.));
	if (w.y > .02) { m = m * w.x + mat4(joint(b.y, 0., v), joint(b.y, 1., v), joint(b.y, 2., v), vec4(0.)) * w.y; }
	return m;
}

void vertex() {
	vec2 b = vec2(digits(CUSTOM1.x, 1., 32.), digits(CUSTOM1.x, 32., 32.)), w = vec2(digits(CUSTOM1.x, 1024., 256.) / 255.);
	w.y = 1. - w.x;
	float aim = AIM[int(b.x)] * w.x + AIM[int(b.y)] * w.y;
	spot = VERTEX;
	grain = NORMAL;
	mat4 m = frame(b, w, pose.x);
	if (pose.z > .001) { m = m * (1. - pose.z) + frame(b, w, pose.y) * pose.z; }
	if (pose.w >= 0. && aim > .1) {
		mat4 l = frame(b, w, pose.w);
		l[1].w += lean.z;
		float k = smoothstep(.1, .6, aim);
		m = m * (1. - k) + l * k;
	}
	vec4 p = vec4(VERTEX, 1.);
	vec3 q = (p * m).xyz, n = (vec4(NORMAL, 0.) * m).xyz;
	// The upper body turns up and down around the chest
	float a = lean.x * aim, s = sin(a), c = cos(a), high = 1.3 + lean.z;
	q.y -= high;
	q = vec3(q.x, q.y * c - q.z * s, q.y * s + q.z * c);
	n = vec3(n.x, n.y * c - n.z * s, n.y * s + n.z * c);
	q.y += high;
	q.z += lean.y * smoothstep(.5, 1., aim);
	VERTEX = q;
	NORMAL = n;
	at = (MODEL_MATRIX * vec4(q, 1.)).xyz;
	side = normalize(mat3(MODEL_MATRIX) * n);
	layer = digits(CUSTOM0.y, 1., 64.);
	paint = digits(CUSTOM0.y, 16384., 4.);
	float lift = digits(CUSTOM0.y, 65536., 4.);
	lift = lift < .5 ? 1. : lift < 1.5 ? 2.63 : 9.;
	tint = vec4(vec3(digits(CUSTOM0.x, 1., 256.), digits(CUSTOM0.x, 256., 256.), digits(CUSTOM0.x, 65536., 256.)) / 100. * lift, digits(CUSTOM0.y, 64., 256.) / 255.);
	if (paint > .5) { tint.rgb = vec3(lift * (paint > 1.5 ? .84 : 1.)); }
	lit = vec2(sunny(at + vec3(0., .1, 0.), vec3(0.)), haze(distance(at, CAMERA_POSITION_WORLD)));
}

void fragment() {
	vec3 c = seen(texture(pictures, vec3(UV, layer)).rgb) * tint.rgb;
	if (paint > .5) {
		vec3 g = abs(grain);
		vec2 st = g.x > g.y && g.x > g.z ? spot.zy : g.y > g.z ? spot.xz : spot.xy;
		c *= seen(textureLod(pictures, vec3(st, print_layer), 1.).rgb);
	}
	vec3 n = normalize(side);
	c *= around(n.y) * (.35 + .65 * tint.a) + sun_light * max(dot(n, sun_dir), 0.) * lit.x * (.5 + .5 * tint.a);
	c += vec3(.5, .12, .05) * lean.w;
	ALBEDO = film(mix(c, haze_color, lit.y));
}
