// Light, haze and film colours, shared by everything that is drawn. There are no lamps and no shadow maps: the sun never moves,
// so how high its shadows reach is known for every place on the map.
#include "Packages/com.unity.render-pipelines.universal/ShaderLibrary/Core.hlsl"

float4 _SunDir, _SunLight, _HazeColor;
/// Light of the sky compared with that of the first map, and how much of it the ground throws back.
float4 _SkyLight;
/// Metres across the map, then where the haze starts and how far it takes to close.
float4 _Wide;
/// Height of the ground where it is not flat, and how to find a place in it: one step, half a step.
float4 _Lands;
TEXTURE2D(_LandMap); SAMPLER(sampler_LandMap);
TEXTURE2D(_ShadeMap); SAMPLER(sampler_ShadeMap);
TEXTURE2D(_NoiseMap); SAMPLER(sampler_NoiseMap);
TEXTURE2D_ARRAY(_Pictures); SAMPLER(sampler_Pictures);

/// How high up a full byte of the shadow map is.
#define HIGH 10.0

float3 Around(float up) { return lerp(float3(.170, .144, .108) * _SkyLight.w, float3(.493, .539, .582), up * .5 + .5) * _SkyLight.rgb; }

/// How far above the ground a place is.
float Above(float3 at) { return at.y - SAMPLE_TEXTURE2D_LOD(_LandMap, sampler_LandMap, at.xz * _Lands.x + _Lands.y, 0).r; }

/// How much of the sun reaches a place, from 0 to 1.
float Sunny(float3 at, float3 n) { return smoothstep(-.12, .12, Above(at) - SAMPLE_TEXTURE2D_LOD(_ShadeMap, sampler_ShadeMap, (at.xz + n.xz * .35) / _Wide.xy, 0).b * HIGH + .02); }

float Haze(float d) { return 1. - exp(-3. * pow(max(d - _Wide.z, 0.0001) / _Wide.w, 1.25)); }

/// Pictures hold screen colours. This turns them into amounts of light.
half3 Seen(half3 c) { return c * (c * (c * .305306011 + .682171111) + .012522878); }

/// The curve that the browser game uses, and the way back to screen colours. The project works in gamma space, so nothing else changes them.
half3 Film(float3 x) {
	x *= 1.72;
	x = float3(dot(x, float3(.59719, .35458, .04823)), dot(x, float3(.07600, .90834, .01566)), dot(x, float3(.02840, .13383, .83777)));
	x = (x * (x + .0245786) - .000090537) / (x * (.983729 * x + .4329510) + .238081);
	x = float3(dot(x, float3(1.60475, -.53108, -.07367)), dot(x, float3(-.10208, 1.10813, -.00605)), dot(x, float3(-.00327, -.07276, 1.07602)));
	return max(1.055 * pow(saturate(x), .41666) - .055, 0.);
}

/// Several small numbers travel in one: takes out the one that starts at `from` and has `size` values.
float Digits(float v, float from, float size) { float q = floor(v / from); return q - size * floor(q / size); }

/// Pictures were stored with the first row on top.
half3 Picture(float2 uv, float layer) { return Seen(SAMPLE_TEXTURE2D_ARRAY(_Pictures, sampler_Pictures, float2(uv.x, -uv.y), layer).rgb); }
