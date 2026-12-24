// The edge of a capture point, painted on the floor.
shader_type spatial;
render_mode unshaded, fog_disabled, shadows_disabled, depth_draw_never, cull_disabled;
uniform vec4 color;
void fragment() { ALBEDO = color.rgb; ALPHA = color.a; }
