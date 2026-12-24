Shader "Gunfire/Shield" {
	Properties {
_Color ("Color", Color) = (.5,.82,1,1)
_Strong ("Strong", Float) = 0
	}
	SubShader {
		Tags { "RenderPipeline" = "UniversalPipeline" "Queue" = "Transparent" "RenderType" = "Opaque" }
		Pass {
			Tags { "LightMode" = "UniversalForward" }
			Cull Off ZWrite Off Blend One One
			HLSLPROGRAM
			#pragma target 3.5
			#pragma vertex vert
			#pragma fragment frag
// Light around somebody whose skill protects or hides them: bright towards the outline, with a wave that runs over it.
#include "Light.hlsl"
CBUFFER_START(UnityPerMaterial)
float4 _Color;
float _Strong;
CBUFFER_END
struct Spot { float4 pos : SV_POSITION; float3 side : TEXCOORD0; float3 at : TEXCOORD1; float high : TEXCOORD2; };
Spot vert(float3 p : POSITION, float3 nor : NORMAL) {
	Spot o;
	o.high = p.y;
	o.at = TransformObjectToWorld(p);
	o.pos = TransformWorldToHClip(o.at);
	o.side = normalize(mul((float3x3)GetObjectToWorldMatrix(), nor));
	return o;
}
half4 frag(Spot i) : SV_Target {
	float f = pow(max(0., 1. - abs(dot(normalize(i.side), normalize(_WorldSpaceCameraPos - i.at)))), 2.2);
	float w = 1. - smoothstep(0., .35, abs(frac(_Time.y * .7) * 3.4 - 1.2 - i.high * 1.5));
	return half4((_Color.rgb + f * .35) * (f * .75 + w * .12 + .035) * _Strong, 0);
}
			ENDHLSL
		}
	}
}
