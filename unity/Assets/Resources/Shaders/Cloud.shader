Shader "Gunfire/Cloud" {
	Properties {
		_Shade ("Shade", Float) = 1
	}
	SubShader {
		Tags { "RenderPipeline" = "UniversalPipeline" "Queue" = "Geometry+20" "RenderType" = "Opaque" }
		Pass {
			Tags { "LightMode" = "UniversalForward" }
			Cull Back
			HLSLPROGRAM
			#pragma target 3.5
			#pragma vertex vert
			#pragma fragment frag
// The solid heart of a smoke grenade. It hides whatever is behind it, and costs less than many soft puffs.
#include "Light.hlsl"
CBUFFER_START(UnityPerMaterial)
float _Shade;
CBUFFER_END
struct Spot { float4 pos : SV_POSITION; float3 at : TEXCOORD0; float3 side : TEXCOORD1; };
Spot vert(float3 p : POSITION, float3 nor : NORMAL) {
	Spot o;
	float3 w = TransformObjectToWorld(p);
	o.side = normalize(mul((float3x3)GetObjectToWorldMatrix(), nor));
	w += o.side * (SAMPLE_TEXTURE2D_LOD(_NoiseMap, sampler_NoiseMap, (w.xz + w.y * .7) * .06 + _Time.y * .01, 0).r - .5) * .7;
	o.at = w;
	o.pos = TransformWorldToHClip(w);
	return o;
}
half4 frag(Spot i) : SV_Target {
	float3 n = normalize(i.side);
	float grain = SAMPLE_TEXTURE2D(_NoiseMap, sampler_NoiseMap, (i.at.xz + i.at.y) * .11 + _Time.y * .012).g;
	float3 c = float3(.42, .43, .43) * _Shade * (.8 + .4 * grain) * (Around(n.y) * .9 + _SunLight.rgb * (.35 + .3 * max(dot(n, _SunDir.xyz), 0.)));
	return half4(Film(lerp(c, _HazeColor.rgb, Haze(distance(i.at, _WorldSpaceCameraPos)))), 1);
}
			ENDHLSL
		}
	}
}
