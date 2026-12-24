class_name Gadgets extends Node3D
## What the match leaves in the world: sentry guns, crates, grenades in flight, smoke, fire, healing zones, shields and the recon pulse.
## Follows src/client/skills.ts and view.ts of the browser game.

const OWN := Color("6fe08a")
const FOE := Color("ff4a2e")
const BLUE := Color("7fd0ff")


class Post:
	var node: Node3D
	var head: Node3D
	var guns: Node3D
	var yaw := 0.0
	var age := 0.0
	var kick := 0.0
	var smoke := 0.0


var town: Town
var effects: Effects
var kit: Soldier.Kit
var _posts := {}
var _crates := {}
var _shells := {}
var _zones := {}
var _shields: Array[MeshInstance3D] = []
var _strong := PackedFloat32Array()
var _pulse: MeshInstance3D
var _pulse_t := 9.0
var _cloud: ShaderMaterial
var _ball: SphereMesh
var _chute: SphereMesh
var _cloth: ShaderMaterial
var _t := 0.0
var _puff := 0.0


func _init(t: Town, e: Effects, k: Soldier.Kit) -> void:
	town = t
	effects = e
	kit = k
	_cloud = Town._material("cloud")
	_ball = SphereMesh.new()
	_ball.radius = 1.0
	_ball.height = 2.0
	_ball.radial_segments = 14
	_ball.rings = 8
	_chute = SphereMesh.new()
	_chute.radius = 0.95
	_chute.height = 0.95
	_chute.is_hemisphere = true
	_chute.radial_segments = 14
	_chute.rings = 5
	_cloth = Town._material("flag")
	_cloth.set_shader_parameter("color", Color("5d6246"))
	for n in Match.SQUAD * 2:
		var m := _add(_ball, Town._material("shield"))
		m.scale = Vector3(0.72, 1.08, 0.72)
		m.visible = false
		_shields.append(m)
	_strong.resize(Match.SQUAD * 2)
	_pulse = _add(_tube(), Town._material("ring"))
	_pulse.visible = false


func _add(m: Mesh, mat: Material, to: Node3D = self) -> MeshInstance3D:
	var q := MeshInstance3D.new()
	q.mesh = m
	q.material_override = mat
	q.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	to.add_child(q)
	return q


## A wall around a circle, one metre wide and high.
static func _tube() -> ArrayMesh:
	var a := []
	a.resize(Mesh.ARRAY_MAX)
	var at := PackedVector3Array()
	var ix := PackedInt32Array()
	for k in 49:
		var w := k * TAU / 48.0
		at.append(Vector3(cos(w), 0, sin(w)))
		at.append(Vector3(cos(w), 1, sin(w)))
		if k:
			var n := k * 2
			ix.append_array([n - 2, n - 1, n, n, n - 1, n + 1])
	a[Mesh.ARRAY_VERTEX] = at
	a[Mesh.ARRAY_INDEX] = ix
	var m := ArrayMesh.new()
	m.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, a)
	return m


static func _disc(r0: float, r1: float) -> ArrayMesh:
	var a := []
	a.resize(Mesh.ARRAY_MAX)
	var at := PackedVector3Array()
	var ix := PackedInt32Array()
	for k in 41:
		var w := k * TAU / 40.0
		at.append(Vector3(cos(w) * r0, 0, sin(w) * r0))
		at.append(Vector3(cos(w) * r1, 0, sin(w) * r1))
		if k:
			var n := k * 2
			ix.append_array([n - 2, n - 1, n, n, n - 1, n + 1])
	a[Mesh.ARRAY_VERTEX] = at
	a[Mesh.ARRAY_INDEX] = ix
	var m := ArrayMesh.new()
	m.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, a)
	return m


func pulse(at: Vector3, own: bool) -> void:
	_pulse.position = at
	_pulse_t = 0.0
	_pulse.material_override.set_shader_parameter("color", BLUE if own else FOE)


## A sentry gun fired. Returns where its barrels end.
func fired(id: int, from: Vector3) -> Vector3:
	if not _posts.has(id):
		return from
	var p: Post = _posts[id]
	p.kick = 1.0
	return p.head.global_transform * Vector3(0.042 if randf() < 0.5 else -0.042, 0.05, -0.52)


## Takes away whatever is gone from the match.
static func _sync(have: Dictionary, now: Array) -> void:
	var ids := {}
	for q: Object in now:
		ids[q.id] = true
	for id: int in have.keys():
		if not ids.has(id):
			var q: Variant = have[id]
			(q.node if q is Post else q).queue_free()
			have.erase(id)


func update(m: Match, k: float, dt: float, squad: int, hidden: int) -> void:
	_t += dt
	_puff -= dt
	_sync(_posts, m.sentries)
	_sync(_crates, m.crates)
	_sync(_shells, m.shells)
	_sync(_zones, m.zones)
	for s in m.sentries:
		_sentry(s, m.fighters[s.by].squad == squad, dt)
	for c in m.crates:
		if not _crates.has(c.id):
			var node := _add(kit.things.supply, town.surface)
			node.visibility_range_end = 90.0
			var top := _add(_chute, _cloth, node)
			top.position.y = 1.55
			_crates[c.id] = node
		var q: Node3D = _crates[c.id]
		q.get_child(0).visible = c.y > 0.0
		q.position = Vector3(c.x, town.valley.floor_at(c.x, c.z) + (c.y if c.y > 0.0 else 0.1 + sin(_t * 2.5 + c.id) * 0.08), c.z)
		q.rotation.y = _t * 0.9 + c.id
	for s in m.shells:
		if not _shells.has(s.id):
			_shells[s.id] = _add(kit.things["nade%d" % s.kind], town.surface)
		var q: Node3D = _shells[s.id]
		q.position = s.was.lerp(s.at, k)
		if s.contact and s.v.length() > 25.0:
			q.look_at(q.position + s.v)
			if _puff <= 0.0:
				effects.puff(q.position, Vector3.ZERO, 0.16, 0.5, Color(0.55, 0.53, 0.5, 0.5), 0.9)
			effects.flash(q.position, 0.3)
		else:
			q.rotation += Vector3(9.0, 0, 5.0) * dt
	for z in m.zones:
		if z.kind == "flour":
			_smoke(z)
		elif z.kind == "sauce":
			_fire(z)
		else:
			_care(z, m.fighters[z.by].squad == squad)
	for f in m.fighters:
		_shield(f, squad, f.id == hidden, dt, f.was.lerp(Vector3(f.x, f.y, f.z), k))
		if f.lift and f.alive and _puff <= 0.0 and f.id != hidden:
			var s := sin(f.yaw)
			var c := cos(f.yaw)
			for side: float in [-0.15, 0.15]:
				effects.puff(Vector3(f.x + s * 0.3 + c * side, f.y + 0.95, f.z + c * 0.3 - s * side), Vector3(0, -3.5, 0), 0.1, 0.28, Color(1.0, 0.6, 0.2, 0.7), 0.3)
	if _puff <= 0.0:
		_puff = 0.05
	_pulse_t += dt / 0.95
	_pulse.visible = _pulse_t < 1.0
	if _pulse.visible:
		var r := 30.0 * (1.0 - pow(1.0 - _pulse_t, 2.0))
		_pulse.scale = Vector3(maxf(0.1, r), 1.6 * (1.0 - _pulse_t * 0.5), maxf(0.1, r))
		var mat: ShaderMaterial = _pulse.material_override
		var c: Color = mat.get_shader_parameter("color")
		c.a = 0.4 * (1.0 - _pulse_t)
		mat.set_shader_parameter("color", c)


func _sentry(s: Match.Sentry, own: bool, dt: float) -> void:
	if not _posts.has(s.id):
		var p := Post.new()
		p.node = Node3D.new()
		add_child(p.node)
		p.node.position = s.at
		_add(kit.things.sentrylegs, town.surface, p.node)
		p.head = Node3D.new()
		p.head.position.y = Match.SENTRY_EYE - 0.05
		p.node.add_child(p.head)
		_add(kit.things.sentryhead, town.surface, p.head)
		p.guns = _add(kit.things.sentryguns, town.surface, p.head)
		var lamp := Town._material("ring")
		lamp.set_shader_parameter("color", OWN if own else FOE)
		var bulb := _add(_ball, lamp, p.head)
		bulb.scale = Vector3.ONE * 0.03
		bulb.position = Vector3(0, 0.175, 0.06)
		p.yaw = s.yaw
		_posts[s.id] = p
	var p: Post = _posts[s.id]
	p.age += dt
	p.kick *= exp(-16.0 * dt)
	p.yaw = lerp_angle(p.yaw, s.yaw, 1.0 - exp(-14.0 * dt))
	# Unfolds from the ground: the legs first, then the head
	var up := smoothstep(0.0, 0.28, p.age)
	var out := smoothstep(0.22, 0.6, p.age)
	p.node.scale = Vector3(0.5 + 0.5 * up, 0.15 + 0.85 * up, 0.5 + 0.5 * up)
	p.head.scale = Vector3.ONE * (0.25 + 0.75 * out)
	p.head.rotation = Vector3(0.7 * (1.0 - out) + p.kick * 0.03, p.yaw + (1.0 - out) * 3.0, 0)
	p.guns.position.z = 0.24 * (1.0 - out) + p.kick * 0.05
	p.smoke -= dt
	if s.hp < 50.0 and p.smoke < 0.0:
		p.smoke = 0.16
		effects.puff(s.at + Vector3(0, 0.95, 0), Vector3(0.1, 0.9, 0.1), 0.12, 0.8, Color(0.25, 0.23, 0.21, 0.6))


## A few solid balls that grow and shrink, with soft edges around them.
func _smoke(z: Match.Zone) -> void:
	if not _zones.has(z.id):
		var g := Node3D.new()
		g.position = Vector3(z.at.x, town.valley.floor_at(z.at.x, z.at.z), z.at.z)
		add_child(g)
		for n in 11:
			var a := n * 2.4
			var far := sqrt(n / 11.0) * z.r * 0.66
			var m := _add(_ball, _cloud, g)
			m.position = Vector3(cos(a) * far, 0.6 + (n % 3) * 0.8, sin(a) * far)
		_zones[z.id] = g
	var age := 10.0 - z.t
	var open := minf(1.0, age / 0.7) * minf(1.0, z.t / 0.8)
	open *= 2.0 - open
	var g: Node3D = _zones[z.id]
	for n in g.get_child_count():
		g.get_child(n).scale = Vector3.ONE * maxf(0.01, z.r * (0.44 + (n % 4) * 0.045) * open * (1.0 + sin(_t * 1.1 + n * 1.7) * 0.05))
	for n in 9:
		var a := n * 0.698 + _t * 0.12
		effects.soft(g.position + Vector3(cos(a) * z.r * open, 0.7 + (n % 3) * 0.9, sin(a) * z.r * open), z.r * 0.42 * open, Color(0.72, 0.73, 0.72, 0.5 * open))


func _fire(z: Match.Zone) -> void:
	if not _zones.has(z.id):
		var black := Town._material("ring")
		black.set_shader_parameter("color", Color(0.03, 0.02, 0.015, 0.75))
		var m := _add(_disc(0.0, 1.0), black)
		m.position = z.at + Vector3(0, 0.035, 0)
		m.set_meta("t", z.t)
		_zones[z.id] = m
	var m: Node3D = _zones[z.id]
	var open := minf(1.0, (float(m.get_meta("t")) - z.t) / 0.35 + 0.05) * minf(1.0, z.t / 0.8)
	m.scale = Vector3(z.r * open, 1, z.r * open)
	for n in 18:
		var a := n * 2.4
		var far := sqrt((n + 0.5) / 18.0) * z.r * 0.88
		var tall := (0.55 + (n % 5) * 0.12) * open * (0.8 + 0.3 * sin(_t * 11.0 + n * 2.1))
		effects.flame(z.at + Vector3(cos(a) * far, tall * 0.85, sin(a) * far), tall, sin(_t * 7.0 + n) * 0.14, Color(1.0, 0.34 + 0.1 * (n % 3), 0.06, 0.9))
	if _puff <= 0.0 and randf() < 0.5:
		effects.puff(z.at + Vector3(randf() - 0.5, 0.9, randf() - 0.5) * z.r, Vector3(0, 1.4, 0), 0.4, 1.3, Color(0.2, 0.19, 0.18, 0.4), 0.8)


## A circle on the ground, a medical kit in the middle and crosses that rise.
func _care(z: Match.Zone, own: bool) -> void:
	var color := OWN if own else FOE
	if not _zones.has(z.id):
		var g := Node3D.new()
		g.position = z.at + Vector3(0, 0.03, 0)
		add_child(g)
		for q: Array in [[0.0, 1.0, 0.16], [0.93, 1.0, 0.85], [0.93, 1.0, 0.6]]:
			var mat := Town._material("ring")
			mat.set_shader_parameter("color", Color(color, q[2]))
			_add(_disc(q[0], q[1]), mat, g).position.y = 0.004 * g.get_child_count()
		_add(kit.things.medkit, town.surface, g)
		_zones[z.id] = g
	var g: Node3D = _zones[z.id]
	var k := smoothstep(0.0, 0.35, 8.0 - z.t) * smoothstep(0.0, 0.4, z.t)
	var beat := fposmod(_t * 0.7, 1.0)
	for n in 3:
		var r := maxf(0.01, z.r * k * (beat if n == 2 else 1.0))
		g.get_child(n).scale = Vector3(r, 1, r)
	g.get_child(3).scale = Vector3.ONE * maxf(0.01, k * 1.1)
	for n in 9:
		var q := fposmod(_t * 0.45 + n * 0.37, 1.0)
		var a := n * 2.4
		var far := z.r * (0.25 + 0.65 * fposmod(n * 0.37, 1.0))
		effects.cross(g.position + Vector3(cos(a) * far, 0.2 + q * 1.9, sin(a) * far), 0.09 * k * sin(q * PI), Color(color, 0.85))


func _shield(f: Fighter, squad: int, hidden: bool, dt: float, at: Vector3) -> void:
	var veil := f.uses("cloak")
	var on := f.guarded() or veil or (f.alive and f.safe > 0.0 and f.hurt > 1.0 and false)
	_strong[f.id] += (float(on) - _strong[f.id]) * (1.0 - exp(-(12.0 if on else 7.0) * dt))
	var k := _strong[f.id]
	var m := _shields[f.id]
	m.visible = k > 0.02 and not hidden and town.in_sight(at.x, at.z)
	if not m.visible:
		return
	var ours := f.squad == squad
	m.position = at + Vector3(0, 0.98, 0)
	var mat: ShaderMaterial = m.material_override
	mat.set_shader_parameter("strong", k * ((0.45 if ours else 0.1) if veil else 1.0))
	var c := Color("cfe6e0") if veil else BLUE if ours else Color("ff9a5c")
	mat.set_shader_parameter("color", Vector3(c.r, c.g, c.b))


func clean() -> void:
	for have: Dictionary in [_posts, _crates, _shells, _zones]:
		_sync(have, [])
	_strong.fill(0.0)
	_pulse_t = 9.0
