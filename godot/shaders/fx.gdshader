// Smoke, sparks, bullets in flight, marks on walls and the shade below people, all in one go.
// The matrix of each one holds: a direction in the first column, kind, size and turn in the second, the place in the last.
shader_type spatial;
render_mode unshaded, fog_disabled, shadows_disabled, cull_disabled, depth_draw_never, blend_premul_alpha, skip_vertex_transform;
varying flat float kind;
varying vec4 paint;
varying vec2 st;

void vertex() {
	vec3 at = MODEL_MATRIX[3].xyz, dir = MODEL_MATRIX[0].xyz, more = MODEL_MATRIX[1].xyz, other = MODEL_MATRIX[2].xyz, p;
	st = VERTEX.xy * 2.;
	kind = more.x;
	paint = COLOR;
	if (kind > 2.5 && kind < 4.5) {
		p = at + dir * st.x + other * st.y;
	} else if (kind > 1.5) {
		// A streak that turns its wide side to the eye, and never gets thinner than a point of the screen
		vec3 to = at - CAMERA_POSITION_WORLD, wide = normalize(cross(dir, to));
		p = at - dir * (.5 - VERTEX.y) + wide * st.x * max(more.y, length(to) * .0012);
	} else {
		float s = sin(more.z), c = cos(more.z);
		vec2 q = vec2(st.x * c - st.y * s, st.x * s + st.y * c) * more.y;
		p = at + INV_VIEW_MATRIX[0].xyz * q.x + INV_VIEW_MATRIX[1].xyz * q.y;
	}
	VERTEX = (VIEW_MATRIX * vec4(p, 1.)).xyz;
	NORMAL = vec3(0., 0., 1.);
}

void fragment() {
	float r = length(st), a;
	vec3 c = paint.rgb;
	if (kind < .5) {
		a = smoothstep(1., .2, r) * paint.a;
		c *= a;
	} else if (kind < 1.5) {
		// Hot in the middle with uneven tongues
		float t = atan(st.y, st.x);
		float k = smoothstep(1., .0, r * (1.25 + .45 * sin(t * 5.) + .2 * sin(t * 9. + 1.)));
		c = c * k * k * 2.5 * paint.a + vec3(1., .9, .7) * smoothstep(.35, .0, r) * paint.a;
		a = 0.;
	} else if (kind < 2.5) {
		// Bullets glow, pieces that fly about are solid
		a = 1. - step(.001, paint.a);
		c *= a > .5 ? .8 : (1. - abs(st.x)) * (.5 + .5 * st.y) * paint.a * 2.;
	} else if (kind < 3.5) {
		a = smoothstep(1., .25, r) * paint.a;
		c = vec3(0.);
	} else if (kind > 5.5) {
		vec2 q = abs(st);
		a = step(min(q.x, q.y), .3) * step(max(q.x, q.y), .95) * paint.a;
		c *= a;
	} else if (kind > 4.5) {
		float up = st.y * .5 + .5, w = abs(st.x) / max(.05, (1. - up) * (.45 + 1.1 * up));
		a = smoothstep(1., .3, w) * smoothstep(1., .55, up);
		c = (c + vec3(.5, .4, .15) * (1. - up)) * a * paint.a;
		a *= .25;
	} else {
		float edge = r + .16 * sin(atan(st.y, st.x) * 5. + paint.b * 40.);
		a = max(smoothstep(.45, .3, edge), smoothstep(1., .4, edge) * .4) * paint.a;
		c = mix(vec3(.23, .21, .18), vec3(.012), smoothstep(.5, .32, edge)) * a;
	}
	ALBEDO = c;
	ALPHA = a;
}
