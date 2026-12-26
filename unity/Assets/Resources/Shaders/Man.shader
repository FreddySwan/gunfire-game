Shader "Gunfire/Man" {
	Properties {
_Pose ("Pose", Vector) = (0,0,0,-1)
_Lean ("Lean", Vector) = (0,0,0,0)
_Print ("Print", Float) = 52
_Poses ("Poses", 2D) = "black" {}
_Sheet ("Sheet", Vector) = (1,1,0,0)
_GunKind ("Gun kind", Float) = -1
_GunSize ("Gun size", Float) = 1
_Gold ("Gold", Float) = 0
_SuitKind ("Suit kind", Float) = -1
_SuitSize ("Suit size", Float) = 1
_GunA ("Gun A", Vector) = (1,1,1,1)
_GunB ("Gun B", Vector) = (1,1,1,1)
_GunC ("Gun C", Vector) = (1,1,1,1)
_SuitA ("Suit A", Vector) = (1,1,1,1)
_SuitB ("Suit B", Vector) = (1,1,1,1)
_SuitC ("Suit C", Vector) = (1,1,1,1)
_Person ("Person", Float) = 0
_Faint ("Faint", Float) = 0
_Grip ("Grip", Vector) = (0,0,0,0)
_RestA ("Rest A", Vector) = (1,0,0,0)
_RestB ("Rest B", Vector) = (0,1,0,0)
_RestC ("Rest C", Vector) = (0,0,1,0)
_Card ("Card", Vector) = (-1000000,1000000,-1000000,1000000)
	}
	SubShader {
		Tags { "RenderPipeline" = "UniversalPipeline" "Queue" = "Geometry" "RenderType" = "Opaque" }
		Pass {
			Tags { "LightMode" = "UniversalForward" }
			Cull Back
			HLSLPROGRAM
			#pragma target 3.5
			#pragma vertex vert
			#pragma fragment frag
			#pragma multi_compile_local _ FAINT HANDS CARD
#include "Man.hlsl"
			ENDHLSL
		}
	}
}
