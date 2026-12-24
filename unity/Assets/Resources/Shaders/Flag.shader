Shader "Gunfire/Flag" {
	Properties {
_Color ("Color", Color) = (1,1,1,1)
_Wave ("Wave", Float) = 0
	}
	SubShader {
		Tags { "RenderPipeline" = "UniversalPipeline" "Queue" = "Geometry" "RenderType" = "Opaque" }
		Pass {
			Tags { "LightMode" = "UniversalForward" }
			Cull Off
			HLSLPROGRAM
			#pragma target 3.5
			#pragma vertex vert
			#pragma fragment frag
// Flags and their poles. The cloth waves by itself.
#include "Light.hlsl"
CBUFFER_START(UnityPerMaterial)
float4 _Color;
float _Wave;
CBUFFER_END
struct Spot { float4 pos : SV_POSITION; half bright : TEXCOORD0; };
Spot vert(float3 p : POSITION, float3 nor : NORMAL) {
	Spot o;
	float x = p.x / 2.1, k = GetObjectToWorldMatrix()._m03, t = _Time.y;
	float slope = cos(x * 7. - t * 5. + k);
	p.z += _Wave * x * (sin(x * 7. - t * 5. + k) * .17 + sin(x * 3. - t * 2.3) * .12);
	float3 n = normalize(mul((float3x3)GetObjectToWorldMatrix(), nor));
	o.bright = lerp(.35 + .65 * max(dot(n, _SunDir.xyz), 0.), .8 + .25 * slope * x, _Wave);
	o.pos = TransformObjectToHClip(p);
	return o;
}
half4 frag(Spot i) : SV_Target { return half4(Film(Seen(_Color.rgb) * (float3(.32, .35, .38) + _SunLight.rgb * i.bright * .8)), 1); }
			ENDHLSL
		}
	}
}
