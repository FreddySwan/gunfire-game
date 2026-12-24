Shader "Gunfire/Flat" {
	// Everything flat. Letters only have one channel, so for them the colour comes from the corners alone.
	Properties { _MainTex ("Picture", 2D) = "white" {} _Letters ("Letters", Float) = 0 }
	SubShader {
		Tags { "Queue" = "Transparent" "RenderType" = "Transparent" }
		Pass {
			Cull Off ZWrite Off ZTest Always Blend SrcAlpha OneMinusSrcAlpha
			HLSLPROGRAM
			#pragma vertex vert
			#pragma fragment frag
			#include "UnityCG.cginc"
			sampler2D _MainTex;
			float _Letters;
			struct Spot { float4 pos : SV_POSITION; fixed4 color : COLOR; float2 uv : TEXCOORD0; };
			Spot vert(float4 p : POSITION, fixed4 color : COLOR, float2 uv : TEXCOORD0) { Spot o; o.pos = UnityObjectToClipPos(p); o.color = color; o.uv = uv; return o; }
			fixed4 frag(Spot i) : SV_Target { fixed4 t = tex2D(_MainTex, i.uv); return i.color * (_Letters > .5 ? fixed4(1, 1, 1, t.a) : t); }
			ENDHLSL
		}
	}
}
