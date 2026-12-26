Shader "Gunfire/Ground" {
	Properties {
_Base ("Base", Vector) = (0,1,1,0)
_Dirt ("Dirt", Vector) = (0,1,1,0)
_Slab ("Slab", Vector) = (0,1,1,0)
_Wet ("Wet", Float) = 0
	}
	SubShader {
		Tags { "RenderPipeline" = "UniversalPipeline" "Queue" = "Geometry+10" "RenderType" = "Opaque" }
		Pass {
			Tags { "LightMode" = "UniversalForward" }
			Cull Back
			HLSLPROGRAM
			#pragma target 3.5
			#pragma vertex vert
			#pragma fragment frag
			#pragma multi_compile_local _ DUG
// The ground: three pictures that wear into each other.
#include "Light.hlsl"
CBUFFER_START(UnityPerMaterial)
/// Picture, size in metres and shade of the main surface, of loose dirt and of slabs
float4 _Base, _Dirt, _Slab;
float _Wet;
CBUFFER_END
#ifdef DUG
/// More than a half where the ground is still whole
TEXTURE2D(_HoleMap); SAMPLER(sampler_HoleMap);
#endif
struct Corner { float3 pos : POSITION; float3 nor : NORMAL; float2 dug : TEXCOORD0; };
/// `dug` says that this is the bowl of a hole, and how deep inside it is: 0 at the rim, 1 in the middle
struct Spot { float4 pos : SV_POSITION; float3 at : TEXCOORD0; half3 side : TEXCOORD1; half2 dug : TEXCOORD2; };
Spot vert(Corner v) { Spot o; o.at = TransformObjectToWorld(v.pos); o.pos = TransformWorldToHClip(o.at); o.side = v.nor; o.dug = v.dug; return o; }
half4 frag(Spot i) : SV_Target {
	float2 at = i.at.xz;
#ifdef DUG
	clip(SAMPLE_TEXTURE2D(_HoleMap, sampler_HoleMap, at / _Wide.xy).r - .5 + step(.01, i.dug.x));
#endif
	float4 here = SAMPLE_TEXTURE2D(_ShadeMap, sampler_ShadeMap, at / _Wide.xy);
	float n0 = SAMPLE_TEXTURE2D(_NoiseMap, sampler_NoiseMap, (at * .21 + 3.7) / 32.).r, n1 = SAMPLE_TEXTURE2D(_NoiseMap, sampler_NoiseMap, at * 1.3 / 32.).g;
	float3 a = Picture(at / _Base.y, _Base.x) * _Base.z, b = Picture(at / _Dirt.y, _Dirt.x) * _Dirt.z, c = Picture(at / _Slab.y, _Slab.x) * _Slab.z;
#ifdef DUG
	// The same surfaces, but in smaller bits, the deeper the more
	float bits = smoothstep(.1, .55, i.dug.y + (n1 - .5) * .5) * .75;
	a = lerp(a, Picture(at.yx / _Base.y * 2.3 + .37, _Base.x) * _Base.z, bits);
	b = lerp(b, Picture(at.yx / _Dirt.y * 2.3 + .37, _Dirt.x) * _Dirt.z, bits);
	c = lerp(c, Picture(at.yx / _Slab.y * 2.3 + .37, _Slab.x) * _Slab.z, bits);
#endif
	float s = smoothstep(.46, .54, here.g);
	a = lerp(a, c, s);
	float d = smoothstep(.42, .62, here.r * .9 + (n0 - .5) * .75 + (n1 - .5) * .35 + dot(b - a, .4) * .35 - s * .16);
	c = lerp(a, b, d) * (.82 + .34 * n0 + .1 * (n1 - .5));
	c *= 1. - .5 * (1. - smoothstep(0., .10, abs(here.g - .5))) * step(.02, here.g) * (1. - d);
	float w = n0 * .72 + n1 * .22 + .03 - d * .1;
	c *= 1. - .5 * smoothstep(.8 - _Wet, 1. - _Wet, w);
	float lit = smoothstep(-.12, .12, (i.dug.x > .01 ? 0. : Above(i.at)) - here.b * HIGH + .02);
	float3 n = normalize(i.side);
	c *= (1. - i.dug.y * (.34 + .3 * n1)) * (Around(n.y) * (.3 + .7 * here.a) + _SunLight.rgb * max(dot(n, _SunDir.xyz), 0.) * lit);
	return half4(Film(lerp(c, _HazeColor.rgb, Haze(distance(i.at, _WorldSpaceCameraPos)))), 1);
}
			ENDHLSL
		}
	}
}
