// Soldiers and their weapons. All movements are rows of one picture: every row holds where each joint is at one moment.
// The graphics chip works out the figure, so the processor has nothing to do with it.
#include "Light.hlsl"
/// Photos of everybody, one on top of the other. Everything else that people carry is in the stack of surfaces.
TEXTURE2D_ARRAY(_People); SAMPLER(sampler_People);
TEXTURE2D_FLOAT(_Poses); SAMPLER(sampler_Poses);
CBUFFER_START(UnityPerMaterial)
/// Row now, row before, how much of the row before, and the row of loading or -1
float4 _Pose;
/// Looking up or down, the push of a shot, height of the hips against the row of loading, and a flash when hit
float4 _Lean;
/// Which picture the cloth is printed with. Then the pattern on the weapon and on the suit: number, size, whether it is gold. -1 leaves everything as it was made.
float _Print, _GunKind, _GunSize, _Gold, _SuitKind, _SuitSize, _Person;
float4 _GunA, _GunB, _GunC, _SuitA, _SuitB, _SuitC;
/// Whoever cannot be seen well is drawn with holes
float _Faint;
/// Columns that the rows lie in, and how many rows each has
float4 _Sheet;
/// Left, right, lower and upper end of the picture, in the world
float4 _Card;
/// The own arms in a blow: where the weapon is held (and 1 while it lasts), and the place the shoulders stay at
float4 _Grip, _RestA, _RestB, _RestC;
CBUFFER_END
/// How much a joint follows the aim, from the hips to the weapon
static const float AIM[23] = { 0., .2, .4, .62, .75, .85, .7, .9, 1., 1., 0., 0., 0., 0., .7, .9, 1., 1., 0., 0., 0., 0., 1. };
struct Corner { float3 pos : POSITION; float3 nor : NORMAL; float2 uv : TEXCOORD0; float2 look : TEXCOORD1; float pull : TEXCOORD2; };
struct Spot { float4 pos : SV_POSITION; float2 uv : TEXCOORD0; nointerpolation float4 kind : TEXCOORD1; half4 tint : TEXCOORD2; float3 spot : TEXCOORD3; half3 grain : TEXCOORD4; half3 side : TEXCOORD5; half2 lit : TEXCOORD6; float3 at : TEXCOORD7; };
float4 Joint(float b, float n, float2 v) { return SAMPLE_TEXTURE2D_LOD(_Poses, sampler_Poses, float2((v.x * 69. + b * 3. + n + .5) / (69. * _Sheet.x), v.y), 0); }
float3x4 One(float b, float2 v) { return float3x4(Joint(b, 0., v), Joint(b, 1., v), Joint(b, 2., v)); }
float3x4 Frame(float2 b, float2 w, float row) {
	float2 v = float2(floor(row / _Sheet.y), 0.);
	v.y = (row - v.x * _Sheet.y + .5) / _Sheet.y;
	float3x4 m = One(b.x, v);
	if (w.y > .02) m = m * w.x + One(b.y, v) * w.y;
	return m;
}
Spot vert(Corner i) {
	Spot o;
	float2 b = float2(Digits(i.pull, 1., 32.), Digits(i.pull, 32., 32.)), w = Digits(i.pull, 1024., 256.) / 255.;
	w.y = 1. - w.x;
	float aim = AIM[(int)b.x] * w.x + AIM[(int)b.y] * w.y;
	o.spot = i.pos;
	o.grain = i.nor;
	o.uv = i.uv;
	float3x4 m = Frame(b, w, _Pose.x);
	if (_Pose.z > .001) m = m * (1. - _Pose.z) + Frame(b, w, _Pose.y) * _Pose.z;
	if (_Pose.w >= 0. && aim > .1) {
		float3x4 l = Frame(b, w, _Pose.w);
		l[1].w += _Lean.z;
		float k = smoothstep(.1, .6, aim);
		m = m * (1. - k) + l * k;
	}
	float3 q = mul(m, float4(i.pos, 1.)), n = mul((float3x3)m, i.nor);
	// The upper body turns up and down around the chest
	float a = _Lean.x * aim, s = sin(a), c = cos(a), high = 1.3 + _Lean.z;
	q.y -= high;
	q = float3(q.x, q.y * c - q.z * s, q.y * s + q.z * c);
	n = float3(n.x, n.y * c - n.z * s, n.y * s + n.z * c);
	q.y += high;
	q.z += _Lean.y * smoothstep(.5, 1., aim);
	float3 at = TransformObjectToWorld(q);
#ifdef HANDS
	// Only the hands go all the way with the weapon. The arms stretch and bend between them and the shoulders
	if (_Grip.w > .5 && b.x < 21.5) {
		float4 p = float4(q, 1.);
		at = lerp(float3(dot(_RestA, p), dot(_RestB, p), dot(_RestC, p)), at, smoothstep(.6, .14, distance(q, _Grip.xyz)));
	}
#endif
	o.at = at;
	o.pos = TransformWorldToHClip(at);
	// The own hands lie in front of everything, so that a weapon never sticks in a wall
#ifdef HANDS
#if UNITY_REVERSED_Z
	o.pos.z = o.pos.w - (o.pos.w - o.pos.z) * .12;
#else
	o.pos.z = (o.pos.z + o.pos.w) * .12 - o.pos.w;
#endif
#endif
	o.side = normalize(mul((float3x3)GetObjectToWorldMatrix(), n));
	o.kind = float4(Digits(i.look.y, 1., 64.), Digits(i.look.y, 16384., 4.), step(21.5, b.x), step(21.5, b.x) * Digits(i.look.y, 262144., 4.));
	float lift = Digits(i.look.y, 65536., 4.);
	bool gun = o.kind.z > .5, dyed = gun && _GunKind > -.5 && o.kind.y > .5;
	lift = lift < .5 ? 1. : lift < 1.5 ? 2.63 : dyed ? 9. : 1.;
	float3 tint = float3(Digits(i.look.x, 1., 256.), Digits(i.look.x, 256., 256.), Digits(i.look.x, 65536., 256.)) / 100. * lift;
	// Photos of cloth are grey, and the side or a skin gives them their colour
	bool photo = o.kind.x > 62.5;
	if (photo) { if (o.kind.y > .5 && _SuitKind > -.5) tint = 2.5; }
	else if (!gun && o.kind.y > .5) tint = lift * (o.kind.y > 1.5 && _SuitKind < -.5 ? .84 : 1.);
	o.tint = half4(tint, Digits(i.look.y, 64., 256.) / 255.);
	o.lit = half2(Sunny(at + float3(0., .1, 0.), 0.), Haze(distance(at, _WorldSpaceCameraPos)));
	return o;
}
float Hash(float3 p) { p = frac(p * float3(.1031, .1030, .0973)); p += dot(p, p.yxz + 33.33); return frac((p.x + p.y) * p.z); }

float Noise(float3 p) {
	float3 i = floor(p), f = frac(p);
	f = f * f * (3. - 2. * f);
	return lerp(lerp(lerp(Hash(i), Hash(i + float3(1, 0, 0)), f.x), lerp(Hash(i + float3(0, 1, 0)), Hash(i + float3(1, 1, 0)), f.x), f.y),
		lerp(lerp(Hash(i + float3(0, 0, 1)), Hash(i + float3(1, 0, 1)), f.x), lerp(Hash(i + float3(0, 1, 1)), Hash(i + float3(1, 1, 1)), f.x), f.y), f.z);
}

float Rest(float v, float by) { return v - by * floor(v / by); }

/// The patterns of skins, in the order of PATTERNS in items.ts. The last number is how much a place glows.
float4 Pattern(int kind, float size, float fade, float3 a, float3 b, float3 c, float3 s) {
	float3 q = s * size + .0131;
	float k = 0., glow = 0., t = _Time.y;
	if (kind == 1) { k = step(.5, frac((q.z + q.y) * 7. + q.x * 2.)); }
	else if (kind == 2) { float2 u = float2(q.z, q.y + q.x) * 13.; u.x += .5 * Rest(floor(u.y), 2.); k = 1. - smoothstep(.27, .33, length(frac(u) - .5)); }
	else if (kind == 3) { return float4(Noise(q * 13.) > .58 ? c : Noise(q * 17. + 40.) > .6 ? lerp(a, c, .5) * .6 : a, 0.); }
	else if (kind == 4) { float u = saturate(fade) * 2.; return float4(u < 1. ? lerp(a, c, u) : lerp(c, b, u - 1.), 0.); }
	else if (kind == 5) { k = step(.5, frac(q.y * 9. + abs(frac(q.z * 7.) - .5) * 1.5)); }
	else if (kind == 6) { k = Rest(floor(q.z * 11.) + floor(q.y * 11.) + floor(q.x * 11.), 2.); }
	else if (kind == 7) {
		float n = Noise(q * 7. + float3(0., t * .05, 0.)), star = Hash(floor(s * 52.)), on = step(.955, star) * (.55 + .45 * sin(t * 3. + star * 900.));
		return float4(lerp(lerp(a, lerp(c, b, Noise(q * 5. + 9.)), smoothstep(.45, .95, n) * .7), 1., on), on);
	} else if (kind == 8) {
		float n = Noise(q * 8. + float3(0., -t * .35, t * .12));
		k = 1. - smoothstep(.02, .13, abs(n - .5));
		glow = k * (.55 + .2 * sin(t * 2. + q.z * 9.));
	}
	return float4(lerp(a, c, k), glow);
}

half4 frag(Spot i) : SV_Target {
#ifdef CARD
	clip(min(min(i.at.x - _Card.x, _Card.y - i.at.x), min(i.at.y - _Card.z, _Card.w - i.at.y)));
#endif
#ifdef FAINT
	clip(frac(52.9829189 * frac(dot(i.pos.xy, float2(.06711056, .00583715)))) - _Faint);
#endif
	bool photo = i.kind.x > 62.5;
	float2 dx = ddx(i.uv), dy = ddy(i.uv);
	float3 raw;
	UNITY_BRANCH if (photo) raw = Seen(SAMPLE_TEXTURE2D_ARRAY_GRAD(_People, sampler_People, float2(i.uv.x, -i.uv.y), _Person, float2(dx.x, -dx.y), float2(dy.x, -dy.y)).rgb);
	else raw = Seen(SAMPLE_TEXTURE2D_ARRAY_GRAD(_Pictures, sampler_Pictures, float2(i.uv.x, -i.uv.y), i.kind.x, float2(dx.x, -dx.y), float2(dy.x, -dy.y)).rgb);
	float3 c = raw * i.tint.rgb, glow = 0.;
	if (i.kind.y > .5 && i.kind.z > .5) {
		if (_GunKind > -.5) {
			c = min(1.6, dot(raw, .33)) * i.tint.rgb;
			float4 p = i.kind.y > 1.5 ? float4(_GunB.rgb, 0.) : Pattern((int)_GunKind, _GunSize, -1.25 * i.spot.z + .2, _GunA.rgb, _GunB.rgb, _GunC.rgb, i.spot);
			c *= p.rgb;
			glow = p.rgb * p.a;
		}
	} else if (i.kind.y > .5 && _SuitKind > -.5) {
		float4 p = i.kind.y > 1.5 ? float4(_SuitB.rgb * (.85 + .3 * Noise(i.spot * 9.)), 0.) : Pattern((int)_SuitKind, _SuitSize, 2.35 - 1.6 * i.spot.y, _SuitA.rgb, _SuitB.rgb, _SuitC.rgb, i.spot);
		c *= p.rgb;
		glow = p.rgb * p.a;
	} else if (i.kind.y > .5 && !photo) {
		float3 g = abs(i.grain);
		float2 st = g.x > g.y && g.x > g.z ? i.spot.zy : g.y > g.z ? i.spot.xz : i.spot.xy;
		c *= Seen(SAMPLE_TEXTURE2D_ARRAY_LOD(_Pictures, sampler_Pictures, st, _Print, 1).rgb);
	}
	float3 n = normalize(i.side);
	c *= Around(n.y) * (.35 + .65 * i.tint.a) + _SunLight.rgb * max(dot(n, _SunDir.xyz), 0.) * i.lit.x * (.5 + .5 * i.tint.a);
	if (_Gold > .5 && i.kind.z > .5) {
		// The browser game looks at the shine from the eye's side, so the direction is turned into the view
		float3 look = mul((float3x3)UNITY_MATRIX_V, normalize(i.at - _WorldSpaceCameraPos)), m = mul((float3x3)UNITY_MATRIX_V, n);
		c = c * .8 + float3(.55, .36, .10) * pow(max(dot(reflect(look, m), float3(.3, .8, .5)), 0.), 6.);
	}
	// Lamps and edges that shine by themselves
	c += glow + i.tint.rgb * i.kind.w + float3(.5, .12, .05) * _Lean.w;
	return half4(Film(lerp(c, _HazeColor.rgb, i.lit.y)), 1);
}
