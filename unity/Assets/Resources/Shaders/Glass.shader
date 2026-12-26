Shader "Gunfire/Glass" {
	SubShader {
		Tags { "RenderPipeline" = "UniversalPipeline" "Queue" = "Transparent" "RenderType" = "Opaque" }
		Pass {
			Tags { "LightMode" = "UniversalForward" }
			Cull Off ZWrite Off Blend SrcAlpha OneMinusSrcAlpha
			HLSLPROGRAM
			#pragma target 3.5
			#pragma vertex vert
			#pragma fragment frag
// Windows of the houses that people go into: a thin frame with a cross, and panes that mirror the sky from the side.
#include "Light.hlsl"
struct Corner { float3 pos : POSITION; float3 nor : NORMAL; float4 uv : TEXCOORD0; };
struct Spot { float4 pos : SV_POSITION; float4 uv : TEXCOORD0; float3 at : TEXCOORD1; half3 side : TEXCOORD2; half haze : TEXCOORD3; };
Spot vert(Corner v) {
	Spot o;
	o.at = TransformObjectToWorld(v.pos);
	o.pos = TransformWorldToHClip(o.at);
	o.side = v.nor;
	o.uv = v.uv;
	o.haze = Haze(distance(o.at, _WorldSpaceCameraPos));
	return o;
}
/// `uv` counts metres from one corner, and holds how wide and high the window is.
half4 frag(Spot i) : SV_Target {
	float2 p = i.uv.xy, s = i.uv.zw, edge = min(p, s - p), bar = abs(p - float2(s.x * .5, s.y * .62)), soft = max(fwidth(p), .001);
	float frame = saturate(max(max((.055 - edge.x) / soft.x, (.055 - edge.y) / soft.y), max((.02 - bar.x) / soft.x, (.02 - bar.y) / soft.y)) + .5);
	float3 to = normalize(_WorldSpaceCameraPos - i.at);
	float flat_ = 1. - abs(dot(to, i.side)), shine = .1 + .55 * flat_ * flat_ * flat_;
	float streak = smoothstep(.02, .0, abs(frac((p.x + p.y * .6) * .7) - .5) - .07) * .05;
	float3 light = Around(0.) + _SunLight.rgb * max(dot(i.side, _SunDir.xyz), 0.) * .6;
	float3 c = lerp(float3(.55, .68, .74) * _SkyLight.rgb * .8, float3(.30, .26, .21) * light, frame);
	return half4(Film(lerp(c, _HazeColor.rgb, i.haze)), max(frame, shine + streak));
}
			ENDHLSL
		}
	}
}
