Shader "Gunfire/Fx" {
	Properties {

	}
	SubShader {
		Tags { "RenderPipeline" = "UniversalPipeline" "Queue" = "Transparent+10" "RenderType" = "Opaque" }
		Pass {
			Tags { "LightMode" = "UniversalForward" }
			Cull Off ZWrite Off Blend One OneMinusSrcAlpha
			HLSLPROGRAM
			#pragma target 3.5
			#pragma vertex vert
			#pragma fragment frag
// Smoke, sparks, bullets in flight, marks on walls and the shade below people, all in one go. Effects.cs works out the corners.
#include "Light.hlsl"
struct Spot { float4 pos : SV_POSITION; half4 paint : COLOR; float3 st : TEXCOORD0; };
Spot vert(float3 p : POSITION, half4 paint : COLOR, float3 st : TEXCOORD0) { Spot o; o.pos = TransformWorldToHClip(p); o.paint = paint; o.st = st; return o; }
half4 frag(Spot i) : SV_Target {
	float2 st = i.st.xy;
	float r = length(st), a, kind = i.st.z;
	float3 c = i.paint.rgb;
	if (kind < .5) {
		a = (1. - smoothstep(.2, 1., r)) * i.paint.a;
		c *= a;
	} else if (kind < 1.5) {
		// Hot in the middle with uneven tongues
		float t = atan2(st.y, st.x);
		float k = 1. - smoothstep(0., 1., r * (1.25 + .45 * sin(t * 5.) + .2 * sin(t * 9. + 1.)));
		c = c * k * k * 2.5 * i.paint.a + float3(1., .9, .7) * (1. - smoothstep(0., .35, r)) * i.paint.a;
		a = 0.;
	} else if (kind < 2.5) {
		a = 0.;
		c *= (1. - abs(st.x)) * (.5 + .5 * st.y) * i.paint.a * 2.;
	} else if (kind < 3.5) {
		a = (1. - smoothstep(.25, 1., r)) * i.paint.a;
		c = 0.;
	} else {
		float rim = r + .16 * sin(atan2(st.y, st.x) * 5. + i.paint.b * 40.);
		a = max(1. - smoothstep(.3, .45, rim), (1. - smoothstep(.4, 1., rim)) * .4) * i.paint.a;
		c = lerp(float3(.23, .21, .18), .012, 1. - smoothstep(.32, .5, rim)) * a;
	}
	return half4(c, a);
}
			ENDHLSL
		}
	}
}
