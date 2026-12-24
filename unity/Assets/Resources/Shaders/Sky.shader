Shader "Gunfire/Sky" {
	Properties {
_Sky ("Sky", 2D) = "black" {}
_Turn ("Turn", Float) = 0
_Power ("Power", Float) = 1
	}
	SubShader {
		Tags { "RenderPipeline" = "UniversalPipeline" "Queue" = "Geometry+100" "RenderType" = "Opaque" }
		Pass {
			Tags { "LightMode" = "UniversalForward" }
			Cull Off ZWrite Off
			HLSLPROGRAM
			#pragma target 3.5
			#pragma vertex vert
			#pragma fragment frag
// A dome that is always behind everything.
#include "Light.hlsl"
TEXTURE2D(_Sky); SAMPLER(sampler_Sky);
CBUFFER_START(UnityPerMaterial)
float _Turn, _Power;
CBUFFER_END
struct Spot { float4 pos : SV_POSITION; float3 dir : TEXCOORD0; };
Spot vert(float3 p : POSITION) { Spot o; o.dir = p; o.pos = mul(UNITY_MATRIX_P, float4(mul((float3x3)UNITY_MATRIX_V, p) * 130., 1.)); return o; }
half4 frag(Spot i) : SV_Target {
	float3 d = normalize(i.dir);
	// The picture is imported with its first row on top
	float up = clamp(asin(d.y) / (PI * .5), .002, .998);
	float3 v = pow(SAMPLE_TEXTURE2D_LOD(_Sky, sampler_Sky, float2(atan2(d.z, d.x) / TWO_PI - _Turn, up), 0).rgb, 2.2);
	float3 c = v / max(1. - v, .02) * _Power;
	return half4(Film(lerp(c, _HazeColor.rgb, 1. - smoothstep(-.01, .12, d.y))), 1);
}
			ENDHLSL
		}
	}
}
