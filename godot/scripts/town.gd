class_name Town extends Node3D
## Draws the map. For every cell it is known beforehand which squares of the map can be seen from it, so the rest is not drawn at all.

const NEAR := 22.0
const LOOP := 6.283185

## Direction and light of the sun, and light of the sky.
var light := {}
var valley: Valley
var surface: ShaderMaterial
var pictures: TextureLayered
## Triangles that the squares drawn right now hold, for tests.
var shown := 0

var _seen: PackedByteArray
var _row: int
var _eyes: Array
var _step: int
var _nx: int
var _count: int
var _box: Array[AABB] = []
var _parts: Array[RID] = []
var _tris: PackedInt32Array
var _on: PackedByteArray
var _keep: Array = []
var _sky: MeshInstance3D
var _cell := -2
var _band := -1
var _looked := Vector3.INF
var _boxes: Array[MeshInstance3D] = []
var _rings: Array[ShaderMaterial] = []
var _cloths: Array[ShaderMaterial] = []
var _cloth_nodes: Array[Node3D] = []
var _flags: Array[Node3D] = []
var _up: PackedFloat32Array
## For every prop that can break: the shapes that hold it, where its corners start in them, and the corners.
var _cuts := {}
var _rubble: Array = []
var _heaps := {}

const COLORS: Array[Color] = [Color("e6e1d0"), Color("c8622a"), Color("3f7fb4")]


func _init(p: Pack, v: Valley) -> void:
	valley = v
	var d := p.head
	pictures = load("res://baked/surfaces.png")
	_light(p, d)
	surface = _material("surface")
	surface.set_shader_parameter("pictures", pictures)
	surface.set_shader_parameter("snow", d.snow)

	_row = d.row
	_eyes = d.eyes
	_step = d.step
	_nx = d.nx
	_seen = p.bytes(d.seen)
	_count = d.squares.size()
	_on.resize(_count * 2)
	for q in d.squares:
		var b: Variant = q.box
		_box.append(AABB() if b == null else AABB(Vector3(b[0], b[1], b[2]), Vector3(b[3] - b[0], b[4] - b[1], b[5] - b[2])))
		var shapes := {}
		for part in ["near", "far"]:
			var m := p.mesh(q[part])
			shapes[part] = m
			var node := RID()
			if m:
				node = RenderingServer.instance_create()
				RenderingServer.instance_set_base(node, m.get_rid())
				RenderingServer.instance_geometry_set_material_override(node, surface.get_rid())
				RenderingServer.instance_set_visible(node, false)
				_keep.append(m)
			_parts.append(node)
			_tris.append(int(q[part].t) if m else 0)
		for cut: Array in q.cuts:
			var all := []
			for k in 2:
				var m: ArrayMesh = shapes[["near", "far"][k]]
				if m and cut[2 + k * 2]:
					var at: Array = q[["near", "far"][k]].ix
					all.append([m, int(cut[1 + k * 2]), p.ints([at[0] + cut[1 + k * 2] * 4, cut[2 + k * 2] * 4]), m.surface_get_array_len(0) <= 65536])
			_cuts[int(cut[0])] = all
	for q in d.rubble:
		_rubble.append(p.mesh(q))

	var ground := _material("ground")
	ground.set_shader_parameter("pictures", pictures)
	ground.set_shader_parameter("wet", d.wet)
	for k in 3:
		var f: Array = d.floors[k]
		ground.set_shader_parameter(["base", "dirt", "slab"][k], Vector3(f[0], f[1], f[2]))
	ground.render_priority = 10
	_add(p.plain(d.earth), ground)
	_add(p.mesh(d.outside), surface)
	_add(p.mesh(d.rim), surface)
	var ice := p.mesh(d.ice)
	if ice:
		_add(ice, surface)

	var sky := _material("sky")
	sky.set_shader_parameter("picture", load("res://baked/sky_%s.webp" % d.photo))
	sky.set_shader_parameter("turn", d.sun.turn)
	sky.set_shader_parameter("power", d.sun.sky)
	sky.render_priority = 100
	var ball := SphereMesh.new()
	ball.radius = 10.0
	ball.height = 20.0
	ball.radial_segments = 32
	ball.rings = 16
	_sky = _add(ball, sky)
	_sky.custom_aabb = AABB(Vector3.ONE * -2000.0, Vector3.ONE * 4000.0)

	var ammo := p.mesh(d.ammo)
	for at in v.ammo_spots:
		var m := _add(ammo, surface)
		m.position = Vector3(at.x, v.floor_at(at.x, at.y), at.y)
		m.visibility_range_end = 60.0
		_boxes.append(m)
	_points(p, d)


func _enter_tree() -> void:
	for node in _parts:
		if node.is_valid():
			RenderingServer.instance_set_scenario(node, get_world_3d().scenario)


func _exit_tree() -> void:
	for node in _parts:
		if node.is_valid():
			RenderingServer.free_rid(node)
	_parts.clear()


func _add(m: Mesh, mat: Material) -> MeshInstance3D:
	var q := MeshInstance3D.new()
	q.mesh = m
	q.material_override = mat
	q.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	add_child(q)
	return q


static func _material(name: String) -> ShaderMaterial:
	var m := ShaderMaterial.new()
	m.shader = load("res://shaders/%s.gdshader" % name)
	return m


## Tells all shaders about the sun, the haze and the map of shadows.
func _light(p: Pack, d: Dictionary) -> void:
	var g: Dictionary = d.ground
	var shade := ImageTexture.create_from_image(Image.create_from_data(g.w, g.h, false, Image.FORMAT_RGBA8, p.bytes(g.data)))
	var c: Array = d.sun.color
	var to: Array = d.sun.dir
	_keep.append(shade)
	RenderingServer.global_shader_parameter_set("map_size", Vector2(d.w, d.h) * Valley.CELL)
	RenderingServer.global_shader_parameter_set("haze_range", Vector2(d.haze[0], d.haze[1] - d.haze[0]))
	RenderingServer.global_shader_parameter_set("shade_map", shade)
	# The numbers in the shader were matched to the first map
	var skies: Dictionary = JSON.parse_string(FileAccess.get_file_as_string("res://baked/skies.json"))
	var sky: Array = skies[d.photo]
	var first: Array = skies.fair
	var strong := float(d.sun.sky) / 0.66
	light.sky_light = Vector4(clampf(sky[0] / first[0] * strong, 0.9, 1.9), clampf(sky[1] / first[1] * strong, 0.9, 1.7), clampf(sky[2] / first[2] * strong, 0.85, 1.6), 1.9 if d.snow else 1.2)
	light.sun_dir = Vector3(to[0], to[1], to[2])
	light.sun_light = Vector3(c[0], c[1], c[2]) * float(d.sun.power) * 0.8 / PI
	for k: String in light:
		RenderingServer.global_shader_parameter_set(k, light[k])
	RenderingServer.global_shader_parameter_set("haze_color", Vector3(d.sun.fog[0], d.sun.fog[1], d.sun.fog[2]))
	# Soft spots, eight points of the picture for each of them
	var noise := RandomNumberGenerator.new()
	noise.seed = 7
	var small := PackedByteArray()
	for n in 32 * 32 * 2:
		small.append(noise.randi() % 256)
	var soft := Image.create_empty(256, 256, false, Image.FORMAT_RG8)
	for y in 256:
		for x in 256:
			var i := x / 8
			var j := y / 8
			var u := smoothstep(0.0, 1.0, (x % 8) / 8.0)
			var v := smoothstep(0.0, 1.0, (y % 8) / 8.0)
			var o := [0.0, 0.0]
			for k in 2:
				var a := lerpf(small[(j * 32 + i) * 2 + k], small[(j * 32 + (i + 1) % 32) * 2 + k], u)
				var b := lerpf(small[((j + 1) % 32 * 32 + i) * 2 + k], small[((j + 1) % 32 * 32 + (i + 1) % 32) * 2 + k], u)
				o[k] = lerpf(a, b, v) / 255.0
			soft.set_pixel(x, y, Color(o[0], o[1], 0.0))
	soft.generate_mipmaps()
	var t := ImageTexture.create_from_image(soft)
	_keep.append(t)
	RenderingServer.global_shader_parameter_set("noise_map", t)


## A ring on the ground, a box of radios and a flag at every capture point.
func _points(p: Pack, d: Dictionary) -> void:
	var beacon := p.mesh(d.beacon)
	var pole := CylinderMesh.new()
	pole.top_radius = 0.045
	pole.bottom_radius = 0.065
	pole.height = 6.7
	pole.radial_segments = 6
	pole.rings = 0
	var cloth := PlaneMesh.new()
	cloth.size = Vector2(2.1, 1.3)
	cloth.subdivide_width = 7
	cloth.orientation = PlaneMesh.FACE_Z
	cloth.center_offset = Vector3(1.05, 0, 0)
	for q in d.points:
		var ring := _material("ring")
		_add(p.plain(q.rim), ring).visibility_range_end = 75.0
		_rings.append(ring)
		var flag := Node3D.new()
		flag.position = Vector3(q.x, valley.floor_at(q.x, q.z), q.z)
		add_child(flag)
		_flags.append(flag)
		var steel := _material("flag")
		steel.set_shader_parameter("color", Color("8f958f"))
		var stick := _add(pole, steel)
		stick.reparent(flag, false)
		stick.position.y = 3.35
		var box := _add(beacon, surface)
		box.reparent(flag, false)
		box.position.z = 0.42
		box.scale = Vector3.ONE * 0.9
		box.visibility_range_end = 40.0
		var paint := _material("flag")
		paint.set_shader_parameter("wave", 1.0)
		_cloths.append(paint)
		var sheet := _add(cloth, paint)
		sheet.reparent(flag, false)
		_cloth_nodes.append(sheet)
		_up.append(0.0)


## Shows who holds the points. `owner` is -1, 0 or 1 and `lean` goes from -1 to 1.
func flags(owners: PackedInt32Array, leans: PackedFloat32Array, fought: PackedByteArray, dt: float) -> void:
	for k in _flags.size():
		var lean := leans[k]
		var side := 1 if lean < 0.0 else 2 if lean > 0.0 else 0
		_up[k] += (absf(lean) - _up[k]) * (1.0 - exp(-6.0 * dt))
		_cloth_nodes[k].position.y = 2.6 + 3.15 * _up[k]
		_cloths[k].set_shader_parameter("color", COLORS[side])
		var c := COLORS[owners[k] + 1]
		c.a = 0.75 if not fought[k] else 0.45 + 0.4 * sin(Time.get_ticks_msec() * 0.009)
		_rings[k].set_shader_parameter("color", c)


func boxes(left: PackedFloat32Array) -> void:
	for k in _boxes.size():
		_boxes[k].visible = left[k] <= 0.0


## Takes a prop out of the squares, and leaves broken pieces where it stood.
func break_prop(n: int, gone: bool) -> void:
	for q: Array in _cuts.get(n, []):
		var ix: PackedInt32Array = q[2]
		if gone:
			ix = PackedInt32Array()
			ix.resize(q[2].size())
		var raw := PackedByteArray()
		if q[3]:
			raw.resize(ix.size() * 2)
			for k in ix.size():
				raw.encode_u16(k * 2, ix[k])
		else:
			raw = ix.to_byte_array()
		RenderingServer.mesh_surface_update_index_region(q[0].get_rid(), 0, q[1] * (2 if q[3] else 4), raw)
	if gone and not _heaps.has(n):
		var p: Valley.Prop = valley.props[n]
		var m := _add(_rubble[1 if p.what == "barrel" else 0], surface)
		m.position = Vector3(p.x, p.base, p.z)
		m.rotation.y = n * 1.7
		m.visibility_range_end = 45.0
		_heaps[n] = m
	elif not gone and _heaps.has(n):
		_heaps[n].queue_free()
		_heaps.erase(n)


func mend_all() -> void:
	for n: int in _heaps.keys():
		break_prop(n, false)


## Which square of the map a place belongs to.
func square(x: float, z: float) -> int:
	var i := clampi(int(x / Valley.CELL) / _step, 0, _nx - 1)
	return clampi(int(z / Valley.CELL) / _step, 0, _count / _nx - 1) * _nx + i


func in_sight(x: float, z: float) -> bool:
	var k := square(x, z) * 2
	return _on[k] + _on[k + 1] > 0


## Works out what can be seen from here. Only does something when the camera has moved a little.
func look(eye: Vector3) -> void:
	var cell := valley.cell_at(eye.x, eye.z)
	var band := _eyes.size()
	for k in _eyes.size():
		if eye.y <= float(_eyes[k]) + 0.05:
			band = k
			break
	if cell == _cell and band == _band and eye.distance_squared_to(_looked) < 2.0:
		return
	_cell = cell
	_band = band
	_looked = eye
	# Inside a wall or high up nothing is known, so everything counts
	var known := cell >= 0 and band < _eyes.size() and valley.heights[cell] != Valley.WALL
	var at := (band * valley.w * valley.h + cell) * _row if known else 0
	shown = 0
	for k in _count:
		var see := not known or (_seen[at + (k >> 3)] >> (k & 7)) & 1 == 1
		var close := false
		if see:
			var b := _box[k]
			var p := eye.clamp(b.position, b.end)
			close = p.distance_squared_to(eye) < NEAR * NEAR
		_show(k * 2, close)
		_show(k * 2 + 1, see and not close)


func _show(n: int, on: bool) -> void:
	if on:
		shown += _tris[n]
	if (_on[n] == 1) == on:
		return
	_on[n] = 1 if on else 0
	if _parts[n].is_valid():
		RenderingServer.instance_set_visible(_parts[n], on)
