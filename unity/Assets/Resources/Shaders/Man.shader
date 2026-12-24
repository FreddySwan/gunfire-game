Shader "Gunfire/Man" {
	Properties {
_Pose ("Pose", Vector) = (0,0,0,-1)
_Lean ("Lean", Vector) = (0,0,0,0)
_Print ("Print", Float) = 40
_Poses ("Poses", 2D) = "black" {}
	}
	SubShader {
		Tags { "RenderPipeline" = "UniversalPipeline" "Queue" = "Geometry" "RenderType" = "Opaque" }
		Pass {
			Tags { "LightMode" = "UniversalForward" }
			Cull Back
			HLSLPROGRAM
			#pragma target 3.5
			#pragma vertex vert
			#pragma fragment frag
// Soldiers and their weapons. All movements are rows of one picture: every row holds where each joint is at one moment.
// The graphics chip works out the figure, so the processor has nothing to do with it.
#include "Light.hlsl"
TEXTURE2D_FLOAT(_Poses); SAMPLER(sampler_Poses);
CBUFFER_START(UnityPerMaterial)
/// Row now, row before, how much of the row before, and the row of loading or -1
float4 _Pose;
/// Looking up or down, the push of a shot, height of the hips against the row of loading, and a flash when hit
float4 _Lean;
/// Which picture the cloth is printed with
float _Print;
CBUFFER_END
#define ROWS 1122.
/// How much a joint follows the aim, from the hips to the weapon
static const float AIM[23] = { 0., .2, .4, .62, .75, .85, .7, .9, 1., 1., 0., 0., 0., 0., .7, .9, 1., 1., 0., 0., 0., 0., 1. };
struct Corner { float3 pos : POSITION; float3 nor : NORMAL; float2 uv : TEXCOORD0; float2 look : TEXCOORD1; float pull : TEXCOORD2; };
struct Spot { float4 pos : SV_POSITION; float2 uv : TEXCOORD0; nointerpolation float2 kind : TEXCOORD1; half4 tint : TEXCOORD2; float3 spot : TEXCOORD3; half3 grain : TEXCOORD4; half3 side : TEXCOORD5; half2 lit : TEXCOORD6; };
float4 Joint(float b, float n, float v) { return SAMPLE_TEXTURE2D_LOD(_Poses, sampler_Poses, float2((b * 3. + n + .5) / 69., v), 0); }
float3x4 One(float b, float v) { return float3x4(Joint(b, 0., v), Joint(b, 1., v), Joint(b, 2., v)); }
float3x4 Frame(float2 b, float2 w, float row) {
	float v = (row + .5) / ROWS;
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
	o.pos = TransformWorldToHClip(at);
	o.side = normalize(mul((float3x3)GetObjectToWorldMatrix(), n));
	o.kind = float2(Digits(i.look.y, 1., 64.), Digits(i.look.y, 16384., 4.));
	float lift = Digits(i.look.y, 65536., 4.);
	lift = lift < .5 ? 1. : lift < 1.5 ? 2.63 : 9.;
	float3 tint = float3(Digits(i.look.x, 1., 256.), Digits(i.look.x, 256., 256.), Digits(i.look.x, 65536., 256.)) / 100. * lift;
	if (o.kind.y > .5) tint = lift * (o.kind.y > 1.5 ? .84 : 1.);
	o.tint = half4(tint, Digits(i.look.y, 64., 256.) / 255.);
	o.lit = half2(Sunny(at + float3(0., .1, 0.), 0.), Haze(distance(at, _WorldSpaceCameraPos)));
	return o;
}
half4 frag(Spot i) : SV_Target {
	float3 c = Picture(i.uv, i.kind.x) * i.tint.rgb;
	if (i.kind.y > .5) {
		float3 g = abs(i.grain);
		float2 st = g.x > g.y && g.x > g.z ? i.spot.zy : g.y > g.z ? i.spot.xz : i.spot.xy;
		c *= Seen(SAMPLE_TEXTURE2D_ARRAY_LOD(_Pictures, sampler_Pictures, st, _Print, 1).rgb);
	}
	float3 n = normalize(i.side);
	c *= Around(n.y) * (.35 + .65 * i.tint.a) + _SunLight.rgb * max(dot(n, _SunDir.xyz), 0.) * i.lit.x * (.5 + .5 * i.tint.a);
	c += float3(.5, .12, .05) * _Lean.w;
	return half4(Film(lerp(c, _HazeColor.rgb, i.lit.y)), 1);
}
			ENDHLSL
		}
	}
}
