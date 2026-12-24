// Soldiers and their weapons. All movements are rows of one picture: every row holds where each joint is at one moment.
// The graphics chip works out the figure, so the processor has nothing to do with it.
#include "light.gdshaderinc"

uniform sampler2DArray pictures : filter_linear_mipmap, repeat_enable;
uniform sampler2D poses : filter_linear, repeat_disable;
/// Row now, row before, how much of the row before, and the row of loading or -1
uniform vec4 pose = vec4(0., 0., 0., -1.);
/// Looking up or down, the push of a shot, height of the hips against the row of loading, and a flash when hit
uniform vec4 lean = vec4(0.);
/// Which picture the cloth is printed with
uniform float print_layer = 52.;
/// Columns that the rows lie in, and how many rows each has
uniform vec2 sheet = vec2(9., 1743.);
/// Pattern on the weapon and on the suit: number, size, and the direction that fades run in. -1 leaves everything as it was made.
uniform float gun_kind = -1.;
uniform float gun_size = 1.;
uniform float suit_kind = -1.;
uniform float suit_size = 1.;
uniform vec3 gun_a = vec3(1.);
uniform vec3 gun_b = vec3(1.);
uniform vec3 gun_c = vec3(1.);
uniform vec3 suit_a = vec3(1.);
uniform vec3 suit_b = vec3(1.);
uniform vec3 suit_c = vec3(1.);
/// A golden weapon shines
uniform float gold = 0.;
/// Whoever cannot be seen well is drawn with holes
uniform float faint = 0.;

#ifdef CARD
/// Left, right, lower and upper end of the picture, in the world
uniform vec4 card = vec4(-1e6, 1e6, -1e6, 1e6);
#endif

/// How much a joint follows the aim, from the hips to the weapon
const float AIM[23] = float[23](0., .2, .4, .62, .75, .85, .7, .9, 1., 1., 0., 0., 0., 0., .7, .9, 1., 1., 0., 0., 0., 0., 1.);

#ifdef FINE
/// Colours of the scanned weapons, then their bumps and roughness, and the same for the other surfaces
uniform sampler2DArray arms : filter_linear_mipmap, repeat_enable;
uniform sampler2DArray bumps : filter_linear_mipmap, repeat_enable;
/// Light that a room without a sun has to have
uniform float studio = 0.;
varying flat float metal;
#endif

varying flat float layer;
varying flat float paint;
varying vec4 tint;
varying vec3 spot;
varying vec3 grain;
varying vec3 side;
varying vec3 at;
varying vec2 lit;
varying flat float arm;

vec4 joint(float b, float n, vec2 v) { return textureLod(poses, vec2((v.x * 69. + b * 3. + n + .5) / (69. * sheet.x), v.y), 0.); }

// Three rows of a matrix, the last one stays empty.
mat4 frame(vec2 b, vec2 w, float row) {
	vec2 v = vec2(floor(row / sheet.y), 0.);
	v.y = (row - v.x * sheet.y + .5) / sheet.y;
	mat4 m = mat4(joint(b.x, 0., v), joint(b.x, 1., v), joint(b.x, 2., v), vec4(0.));
	if (w.y > .02) { m = m * w.x + mat4(joint(b.y, 0., v), joint(b.y, 1., v), joint(b.y, 2., v), vec4(0.)) * w.y; }
	return m;
}

void vertex() {
	vec2 b = vec2(digits(CUSTOM1.x, 1., 32.), digits(CUSTOM1.x, 32., 32.)), w = vec2(digits(CUSTOM1.x, 1024., 256.) / 255.);
	w.y = 1. - w.x;
	float aim = AIM[int(b.x)] * w.x + AIM[int(b.y)] * w.y;
	arm = step(21.5, b.x);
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
#ifdef FINE
	metal = arm * digits(CUSTOM0.y, 1048576., 16.) / 15.;
#endif
	float lift = digits(CUSTOM0.y, 65536., 4.);
	bool dyed = arm > .5 && gun_kind > -.5 && paint > .5;
	lift = lift < .5 ? 1. : lift < 1.5 ? 2.63 : dyed ? 9. : 1.;
	tint = vec4(vec3(digits(CUSTOM0.x, 1., 256.), digits(CUSTOM0.x, 256., 256.), digits(CUSTOM0.x, 65536., 256.)) / 100. * lift, digits(CUSTOM0.y, 64., 256.) / 255.);
	if (arm < .5 && paint > .5) { tint.rgb = suit_kind < -.5 ? tint.rgb * (paint > 1.5 ? .84 : 1.) : mix(vec3(lift), tint.rgb, .35); }

	POSITION = PROJECTION_MATRIX * (MODELVIEW_MATRIX * vec4(q, 1.));
	// The own hands lie in front of everything, so that a weapon never sticks in a wall
#ifdef HANDS
	POSITION.z = POSITION.w - (POSITION.w - POSITION.z) * .12;
#endif
	lit = vec2(sunny(at + vec3(0., .1, 0.), vec3(0.)), haze(distance(at, CAMERA_POSITION_WORLD)));
}

float hash(vec3 p) { p = fract(p * vec3(.1031, .1030, .0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }

float noise(vec3 p) {
	vec3 i = floor(p), f = fract(p);
	f = f * f * (3. - 2. * f);
	return mix(mix(mix(hash(i), hash(i + vec3(1, 0, 0)), f.x), mix(hash(i + vec3(0, 1, 0)), hash(i + vec3(1, 1, 0)), f.x), f.y),
		mix(mix(hash(i + vec3(0, 0, 1)), hash(i + vec3(1, 0, 1)), f.x), mix(hash(i + vec3(0, 1, 1)), hash(i + vec3(1, 1, 1)), f.x), f.y), f.z);
}

/// The patterns of skins, in the order of PATTERNS in items.ts. The last number is how much a place glows.
vec4 pattern(int kind, float size, float fade, vec3 a, vec3 b, vec3 c, vec3 s) {
	vec3 q = s * size + .0131;
	float k = 0., glow = 0.;
	if (kind == 1) { k = step(.5, fract((q.z + q.y) * 7. + q.x * 2.)); }
	else if (kind == 2) { vec2 u = vec2(q.z, q.y + q.x) * 13.; u.x += .5 * mod(floor(u.y), 2.); k = 1. - smoothstep(.27, .33, length(fract(u) - .5)); }
	else if (kind == 3) { return vec4(noise(q * 13.) > .58 ? c : noise(q * 17. + 40.) > .6 ? mix(a, c, .5) * .6 : a, 0.); }
	else if (kind == 4) { float t = clamp(fade, 0., 1.) * 2.; return vec4(t < 1. ? mix(a, c, t) : mix(c, b, t - 1.), 0.); }
	else if (kind == 5) { k = step(.5, fract(q.y * 9. + abs(fract(q.z * 7.) - .5) * 1.5)); }
	else if (kind == 6) { k = mod(floor(q.z * 11.) + floor(q.y * 11.) + floor(q.x * 11.), 2.); }
	else if (kind == 7) {
		float n = noise(q * 7. + vec3(0., TIME * .05, 0.)), star = hash(floor(s * 52.)), on = step(.955, star) * (.55 + .45 * sin(TIME * 3. + star * 900.));
		return vec4(mix(mix(a, mix(c, b, noise(q * 5. + 9.)), smoothstep(.45, .95, n) * .7), vec3(1.), on), on);
	} else if (kind == 8) {
		float n = noise(q * 8. + vec3(0., -TIME * .35, TIME * .12));
		k = 1. - smoothstep(.02, .13, abs(n - .5));
		glow = k * (.55 + .2 * sin(TIME * 2. + q.z * 9.));
	}
	return vec4(mix(a, c, k), glow);
}

void fragment() {
#ifdef CARD
	if (at.x < card.x || at.x > card.y || at.y < card.z || at.y > card.w) { discard; }
#endif
	if (faint > .001 && fract(52.9829189 * fract(dot(FRAGCOORD.xy, vec2(.06711056, .00583715)))) < faint) { discard; }
#ifdef FINE
	bool scan = layer > 13.5 && layer < 16.5;
	vec3 raw = seen(scan ? texture(arms, vec3(UV, layer - 14.)).rgb : texture(pictures, vec3(UV, layer)).rgb), glow = vec3(0.);
#else
	vec3 raw = seen(texture(pictures, vec3(UV, layer)).rgb), glow = vec3(0.);
#endif
	vec3 c = raw * tint.rgb;
	if (paint > .5 && arm > .5) {
		if (gun_kind > -.5) {
			c = vec3(min(1.6, dot(raw, vec3(.33)))) * tint.rgb;
			vec4 p = paint > 1.5 ? vec4(gun_b, 0.) : pattern(int(gun_kind), gun_size, -1.25 * spot.z + .2, gun_a, gun_b, gun_c, spot);
			c *= p.rgb;
			glow = p.rgb * p.a;
		}
	} else if (paint > .5 && suit_kind > -.5) {
		vec4 p = paint > 1.5 ? vec4(suit_b * (.85 + .3 * noise(spot * 9.)), 0.) : pattern(int(suit_kind), suit_size, 2.35 - 1.6 * spot.y, suit_a, suit_b, suit_c, spot);
		c *= p.rgb;
		glow = p.rgb * p.a;
	} else if (paint > .5) {
		vec3 g = abs(grain);
		vec2 st = g.x > g.y && g.x > g.z ? spot.zy : g.y > g.z ? spot.xz : spot.xy;
		c *= seen(textureLod(pictures, vec3(st, print_layer), 1.).rgb);
	}
	vec3 n = normalize(side);
#ifdef FINE
	vec3 px = dFdx(at), py = dFdy(at), eye = normalize(CAMERA_POSITION_WORLD - at);
	vec2 ux = dFdx(UV), uy = dFdy(UV);
	float shine = 1., rough = .62, met = metal, wear = 0.;
	if (layer > .5 && (layer < 5.5 || layer > 11.5) && layer < 16.5) {
		vec3 r = scan ? texture(arms, vec3(UV, layer - 11.)).rgb : texture(bumps, vec3(UV, layer < 5.5 ? layer - 1. : layer - 7.)).rgb;
		rough = clamp(r.b, .16, 1.);
		// Edges are worn: where the surface bends fast, the paint is gone and bare metal shows
		float bend = length(fwidth(n)) / max(length(fwidth(at)), 1e-5);
		if (arm > .5 && layer > 1.5 && layer != 3. && layer != 4.) {
			float patchy = noise(spot * 190.) * .55 + noise(spot * 41.) * .45;
			wear = smoothstep(35., 260., bend) * smoothstep(.34, .62, patchy) * (paint > .5 ? .55 : .8);
			// Long thin scratches along the barrel
			wear = max(wear, smoothstep(.80, .9, noise(vec3(spot.x * 90., (spot.y + spot.z * .13) * 1100., spot.z * 34.))) * smoothstep(.45, .7, patchy) * .4);
			rough = clamp(rough + (patchy - .5) * .3, .16, 1.);
		}
		// Bumps, along the directions that the picture runs in
		vec3 q1 = cross(py, n), q2 = cross(n, px), t = q1 * ux.x + q2 * uy.x, b = q1 * ux.y + q2 * uy.y;
		float k = inversesqrt(max(max(dot(t, t), dot(b, b)), 1e-20));
		vec2 d = (r.rg * 2. - 1.) * 1.1;
		n = normalize(n * sqrt(max(.05, 1. - min(.95, dot(d, d)))) + (t * d.x - b * d.y) * k * (dot(cross(px, py), n) < 0. ? -1. : 1.));
	} else if (layer < .5) { rough = .45; }
	if (gold > .5 && arm > .5 && paint > .5) { met = 1.; rough = .14 + rough * .3; }
	c = mix(c, vec3(.34, .335, .32), wear);
	met = mix(met, 1., wear);
	rough = mix(rough, .34, wear);
	vec3 base = mix(vec3(.04), max(c, vec3(.02)) * 1.15, met), h = normalize(eye + sun_dir), mirror = reflect(-eye, n);
	float nv = max(dot(n, eye), 0.), nh = max(dot(n, h), 0.), a2 = rough * rough * rough * rough + .0008, den = nh * nh * (a2 - 1.) + 1.;
	vec3 fresnel = base + (max(vec3(1. - rough), base) - base) * pow(1. - nv, 5.);
	float open = .35 + .65 * tint.a;
	// A bright sky with a band of light above the horizon, blurred on rough surfaces
	float soft = rough * .8 + .08, up = mirror.y;
	vec3 room = mix(around(-1.) * .8, around(1.) * 1.35, smoothstep(-soft, soft, up)) + around(1.) * 1.5 * (1. - rough) * exp(-pow((up - .38) / (.12 + rough * .5), 2.)) * (.7 + .3 * sin(atan(mirror.x, mirror.z) * 3.));
	vec3 gloss = fresnel * (sun_light * min(a2 / (den * den) * .25, 9.) * max(dot(n, sun_dir), 0.) * lit.x / max(.25, 4. * mix(nv, 1., .4) * .5) + room * open * (1. + studio));
	c = c * (1. - met * .85) * (around(n.y) * open * (1. + studio * .5) + sun_light * max(dot(n, sun_dir), 0.) * lit.x * (.5 + .5 * tint.a)) + gloss;
#else
	c *= around(n.y) * (.35 + .65 * tint.a) + sun_light * max(dot(n, sun_dir), 0.) * lit.x * (.5 + .5 * tint.a);
	if (gold > .5 && arm > .5) { c = c * .8 + vec3(.55, .36, .10) * pow(max(dot(reflect(-VIEW, NORMAL), vec3(.3, .8, .5)), 0.), 6.); }
#endif
	c += glow + vec3(.5, .12, .05) * lean.w;
	ALBEDO = film(mix(c, haze_color, lit.y));
}
