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
// The ground: three pictures that wear into each other.
#include "Light.hlsl"
CBUFFER_START(UnityPerMaterial)
/// Picture, size in metres and shade of the main surface, of loose dirt and of slabs
float4 _Base, _Dirt, _Slab;
float _Wet;
CBUFFER_END
struct Spot { float4 pos : SV_POSITION; float3 at : TEXCOORD0; };
Spot vert(float3 p : POSITION) { Spot o; o.at = TransformObjectToWorld(p); o.pos = TransformWorldToHClip(o.at); return o; }
half4 frag(Spot i) : SV_Target {
	float2 at = i.at.xz;
	float4 here = SAMPLE_TEXTURE2D(_ShadeMap, sampler_ShadeMap, at / _Wide.xy);
	float n0 = SAMPLE_TEXTURE2D(_NoiseMap, sampler_NoiseMap, (at * .21 + 3.7) / 32.).r, n1 = SAMPLE_TEXTURE2D(_NoiseMap, sampler_NoiseMap, at * 1.3 / 32.).g;
	float3 a = Picture(at / _Base.y, _Base.x) * _Base.z, b = Picture(at / _Dirt.y, _Dirt.x) * _Dirt.z, c = Picture(at / _Slab.y, _Slab.x) * _Slab.z;
	float s = smoothstep(.46, .54, here.g);
	a = lerp(a, c, s);
	float d = smoothstep(.42, .62, here.r * .9 + (n0 - .5) * .75 + (n1 - .5) * .35 + dot(b - a, .4) * .35 - s * .16);
	c = lerp(a, b, d) * (.82 + .34 * n0 + .1 * (n1 - .5));
	c *= 1. - .5 * (1. - smoothstep(0., .10, abs(here.g - .5))) * step(.02, here.g) * (1. - d);
	float w = n0 * .72 + n1 * .22 + .03 - d * .1;
	c *= 1. - .5 * smoothstep(.8 - _Wet, 1. - _Wet, w);
	float lit = smoothstep(-.12, .12, i.at.y - here.b * HIGH + .02);
	c *= Around(1.) * (.3 + .7 * here.a) + _SunLight.rgb * _SunDir.y * lit;
	return half4(Film(lerp(c, _HazeColor.rgb, Haze(distance(i.at, _WorldSpaceCameraPos)))), 1);
}
			ENDHLSL
		}
	}
}
