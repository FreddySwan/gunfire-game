Shader "Gunfire/Surface" {
	Properties {
_Snow ("Snow", Float) = 0
_Wash ("Wash", Color) = (1, 1, 1, 1)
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
// Houses, fences, props: everything that stands on the map. Every corner says which picture it shows.
#include "Light.hlsl"
CBUFFER_START(UnityPerMaterial)
/// Snow on whatever faces up
float _Snow;
/// Darkens what has burnt out
float4 _Wash;
CBUFFER_END
struct Corner { float3 pos : POSITION; float3 nor : NORMAL; float2 uv : TEXCOORD0; float2 look : TEXCOORD1; };
struct Spot { float4 pos : SV_POSITION; float2 uv : TEXCOORD0; nointerpolation float layer : TEXCOORD1; half4 tint : TEXCOORD2; half3 more : TEXCOORD3; float3 at : TEXCOORD4; half3 side : TEXCOORD5; };
Spot vert(Corner v) {
	Spot o;
	o.at = TransformObjectToWorld(v.pos);
	o.pos = TransformWorldToHClip(o.at);
	o.side = normalize(mul((float3x3)GetObjectToWorldMatrix(), v.nor));
	o.uv = v.uv;
	// Tint in hundredths, then how open the place is to the sky, then dirt and glow
	o.layer = Digits(v.look.y, 1., 64.);
	o.tint = half4(float3(Digits(v.look.x, 1., 256.), Digits(v.look.x, 256., 256.), Digits(v.look.x, 65536., 256.)) / 100., Digits(v.look.y, 64., 256.) / 255.);
	o.more = half3(Digits(v.look.y, 16384., 256.) / 255., Digits(v.look.y, 4194304., 4.) / 3., Haze(distance(o.at, _WorldSpaceCameraPos)));
	return o;
}
half4 frag(Spot i) : SV_Target {
	float3 c = Picture(i.uv, i.layer) * i.tint.rgb * _Wash.rgb;
	float broad = SAMPLE_TEXTURE2D(_NoiseMap, sampler_NoiseMap, (i.at.xz * .31 + i.at.y * .27) / 32.).r;
	c *= .86 + .28 * broad;
	c = lerp(c, c * float3(.40, .36, .31), smoothstep(.25, .95, i.more.x + broad * .65 - .2) * .8 * step(.004, i.more.x));
	float3 n = normalize(i.side);
	c = lerp(c, float3(.80, .84, .90) * (.93 + .1 * broad), smoothstep(.62, .86, n.y + (broad - .5) * .3) * _Snow * step(.3, i.tint.a));
	float sun = max(dot(n, _SunDir.xyz), 0.);
	float3 light = Around(n.y) * (.35 + .65 * i.tint.a) + _SunLight.rgb * sun * Sunny(i.at, n);
	c = c * light + i.tint.rgb * i.more.y * 9.;
	return half4(Film(lerp(c, _HazeColor.rgb, i.more.z)), 1);
}
			ENDHLSL
		}
	}
}
