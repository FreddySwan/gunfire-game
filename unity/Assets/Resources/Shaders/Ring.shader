Shader "Gunfire/Ring" {
	Properties {
_Color ("Color", Color) = (1,1,1,1)
	}
	SubShader {
		Tags { "RenderPipeline" = "UniversalPipeline" "Queue" = "Transparent" "RenderType" = "Opaque" }
		Pass {
			Tags { "LightMode" = "UniversalForward" }
			Cull Off ZWrite Off Blend SrcAlpha OneMinusSrcAlpha
			HLSLPROGRAM
			#pragma target 3.5
			#pragma vertex vert
			#pragma fragment frag
// The edge of a capture point, painted on the floor.
#include "Light.hlsl"
CBUFFER_START(UnityPerMaterial)
float4 _Color;
CBUFFER_END
float4 vert(float3 p : POSITION) : SV_POSITION { return TransformObjectToHClip(p); }
half4 frag() : SV_Target { return _Color; }
			ENDHLSL
		}
	}
}
