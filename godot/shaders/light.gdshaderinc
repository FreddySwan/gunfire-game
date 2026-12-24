// Light, haze and film colours, shared by everything that is drawn. There are no lamps and no shadow maps: the sun never moves,
// so how high its shadows reach is known for every place on the map.
global uniform vec3 sun_dir;
global uniform vec3 sun_light;
/// Light of the sky compared with that of the first map, and how much of it the ground throws back.
global uniform vec4 sky_light;
global uniform vec3 haze_color;
/// Metres across the map, and where the haze starts and how far it takes to close.
global uniform vec2 map_size;
global uniform vec2 haze_range;
global uniform sampler2D shade_map : filter_linear, repeat_disable;
global uniform sampler2D noise_map : filter_linear_mipmap, repeat_enable;

/// How high up a full byte of the shadow map is.
const float HIGH = 10.0;

vec3 around(float up) { return mix(vec3(.170, .144, .108) * sky_light.w, vec3(.493, .539, .582), up * .5 + .5) * sky_light.rgb; }

/// How much of the sun reaches a place, from 0 to 1.
float sunny(vec3 at, vec3 n) { return smoothstep(-.12, .12, at.y - texture(shade_map, (at.xz + n.xz * .35) / map_size).b * HIGH + .02); }

float haze(float d) { return 1. - exp(-3. * pow(max(d - haze_range.x, 0.) / haze_range.y, 1.25)); }

/// Pictures hold screen colours. This turns them into amounts of light.
vec3 seen(vec3 c) { return c * (c * (c * .305306011 + .682171111) + .012522878); }

/// The curve that the browser game uses, and the way back to screen colours: for materials without lights the engine changes neither
/// what is read from a picture nor what is drawn.
vec3 film(vec3 x) {
	x *= 1.72;
	const mat3 A = mat3(vec3(.59719, .07600, .02840), vec3(.35458, .90834, .13383), vec3(.04823, .01566, .83777));
	const mat3 B = mat3(vec3(1.60475, -.10208, -.00327), vec3(-.53108, 1.10813, -.07276), vec3(-.07367, -.00605, 1.07602));
	x = A * x;
	x = (x * (x + .0245786) - .000090537) / (x * (.983729 * x + .4329510) + .238081);
	return max(1.055 * pow(clamp(B * x, 0., 1.), vec3(.41666)) - .055, vec3(0.));
}

/// Several small numbers travel in one: takes out the one that starts at `from` and has `size` values.
float digits(float v, float from, float size) { return floor(mod(floor(v / from), size)); }
