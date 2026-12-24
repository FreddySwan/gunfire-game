class_name Effects extends Node3D
## Bullets in flight, flashes, smoke, dust and marks. Everything lies in two lists that are drawn with one call each.

## An empty case touched the floor.
signal clink(at: Vector3)

const MOST := 220
## How the bits that are empty cases are told from the rest.
const CASE := -0.05
const MARKS := 70

enum { SOFT, STAR, STREAK, SHADE, MARK, FLAME, CROSS }
## Colour, how many metres a second, length and width of the bullets of a weapon. The rest look like the rifle's.
const SHOTS := {
	hose = [Color(0.55, 0.9, 1.0), 46.0, 1.3, 0.07], calmer = [Color(0.5, 1.0, 0.7), 110.0, 1.0, 0.02], labeler = [Color(1.0, 0.45, 0.3), 150.0, 3.0, 0.024],
	woofer = [Color(1.0, 0.9, 0.7), 210.0, 9.0, 0.045], postcard = [Color(1.0, 0.9, 0.7), 200.0, 7.0, 0.034], ghost = [Color(0.8, 0.9, 1.0), 190.0, 4.0, 0.02],
}


class Bit:
	var kind := SOFT
	var at := Vector3.ZERO
	var v := Vector3.ZERO
	var size := 1.0
	var grow := 0.0
	var turn := 0.0
	var color := Color.WHITE
	var life := 0.0
	var long := 1.0
	var pull := 0.0
	var tail := 1.0
	var end := Vector3.ZERO
	var normal := Vector3.ZERO


var valley: Valley
var _bits: Array[Bit] = []
var _live := 0
var _mesh := MultiMesh.new()
var _marks := MultiMesh.new()
var _mark := 0
var _buf := PackedFloat32Array()
var _n := 0


func _init(v: Valley) -> void:
	valley = v
	var mat := ShaderMaterial.new()
	mat.shader = load("res://shaders/fx.gdshader")
	var quad := QuadMesh.new()
	quad.size = Vector2.ONE
	quad.material = mat
	for m: MultiMesh in [_marks, _mesh]:
		m.transform_format = MultiMesh.TRANSFORM_3D
		m.use_colors = true
		m.mesh = quad
		m.instance_count = MARKS if m == _marks else MOST + Match.SQUAD * 2 + 160
		m.visible_instance_count = 0
		var node := MultiMeshInstance3D.new()
		node.multimesh = m
		node.custom_aabb = AABB(Vector3(-50, -50, -50), Vector3(400, 200, 400))
		node.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
		add_child(node)
	_buf.resize(_mesh.instance_count * 16)
	for k in MOST:
		_bits.append(Bit.new())


func _new(kind: int, at: Vector3, size: float, color: Color, life: float) -> Bit:
	var b: Bit
	if _live < MOST:
		b = _bits[_live]
		_live += 1
	else:
		b = _bits[randi() % MOST]
	b.kind = kind
	b.at = at
	b.v = Vector3.ZERO
	b.size = size
	b.grow = 0.0
	b.turn = randf() * TAU
	b.color = color
	b.life = life
	b.long = life
	b.pull = 0.0
	b.normal = Vector3.ZERO
	return b


func puff(at: Vector3, v: Vector3, size: float, life: float, color: Color, grow := 1.5) -> void:
	var b := _new(SOFT, at, size, color, life)
	b.v = v
	b.grow = grow


func flash(at: Vector3, size := 0.34) -> void:
	_new(STAR, at, size * randf_range(0.8, 1.2), Color(1.0, 0.55, 0.2), 0.05)


## `late` is how many metres the bullet has flown before it gets here.
func bullet(from: Vector3, to: Vector3, normal: Vector3, id: String, small := false, late := 0.0) -> void:
	var how: Array = SHOTS.get(id, [Color(1.0, 0.82, 0.45), 150.0 if small else 165.0, 2.2 if small else 4.0, 0.022])
	var b := _new(STREAK, from, how[3], how[0], 0.0)
	var d := to - from
	var far := d.length()
	if far < 0.5:
		b.life = 0.0
		return
	b.v = d / far * float(how[1])
	b.long = far / b.v.length()
	b.life = b.long
	b.at -= b.v / float(how[1]) * late
	b.life += late / float(how[1])
	b.tail = how[2]
	b.end = to
	b.normal = normal


func spark(at: Vector3, v: Vector3, color := Color(1.0, 0.6, 0.25), life := 0.3) -> void:
	var b := _new(STREAK, at, 0.012, color, life * randf_range(0.6, 1.0))
	b.v = v
	b.pull = 9.0
	b.tail = 0.0


func struck(at: Vector3, from: Vector3) -> void:
	var d := (from - at).normalized()
	for k in 3:
		puff(at + d * 0.25, d * 0.8 + Vector3(randf() - 0.5, randf() * 0.6, randf() - 0.5), 0.09, 0.35, Color(0.5, 0.44, 0.34, 0.65))


func boom(at: Vector3, r := 4.2) -> void:
	_new(STAR, at, 0.8 * r, Color(1.0, 0.5, 0.15), 0.12)
	var c := _new(SOFT, at, 1.2, Color(1.0, 0.75, 0.4, 0.9), 0.14)
	c.grow = 14.0
	for k in 11:
		var a := k * 0.571
		puff(at + Vector3(cos(a), randf(), sin(a)) * 0.5, Vector3(cos(a) * 2.2, 1.0 + randf() * 1.6, sin(a) * 2.2), 0.7, 1.1 + randf() * 0.7, Color(0.36, 0.34, 0.31, 0.62), 1.4)
	for k in 14:
		spark(at, Vector3(randf() - 0.5, randf() * 0.7, randf() - 0.5) * 22.0, Color(1.0, 0.6, 0.2), 0.5)
	var y := valley.ground_below(at.x, at.y, at.z)
	if at.y - y < 1.0:
		_stick(Vector3(at.x, y, at.z), Vector3.UP, 1.3)


## An empty case that flies out of a weapon.
func shell(at: Vector3, side: Vector3, red: bool) -> void:
	var b := _new(STREAK, at, 0.011, Color(0.75, 0.2, 0.12) if red else Color(0.85, 0.62, 0.2), 0.55)
	b.v = side * randf_range(1.6, 2.6) + Vector3(0, randf_range(1.6, 2.6), 0)
	b.pull = 9.0
	b.tail = CASE
	b.color.a = 0.0


## Pieces of a crate, a sentry gun or of somebody's clothes.
func bits(at: Vector3, n: int, fast: float, colors: Array[Color]) -> void:
	for k in n:
		var b := _new(STREAK, at + Vector3(randf() - 0.5, randf() - 0.5, randf() - 0.5) * 0.5, randf_range(0.02, 0.045), colors[k % colors.size()], randf_range(0.5, 0.9))
		b.v = Vector3(randf() - 0.5, randf() * 0.8, randf() - 0.5) * fast
		b.pull = 12.0
		b.tail = -0.12
		b.color.a = 0.0


## The white burst of a flashbang.
func sparkle(at: Vector3) -> void:
	_new(STAR, at, 4.5, Color(1.0, 0.98, 0.9), 0.16)
	for k in 6:
		puff(at, Vector3(cos(k * 1.05) * 3.0, 1, sin(k * 1.05) * 3.0), 0.4, 1.2, Color(0.88, 0.9, 0.9, 0.5))
	for k in 16:
		spark(at, Vector3(randf() - 0.5, randf() * 0.7, randf() - 0.5) * 22.0, Color(1.0, 0.95, 0.8), 0.4)


## Fire, smoke and light that are there for as long as somebody asks for them. Call before update().
func flame(at: Vector3, tall: float, turn: float, color: Color) -> void:
	if _n < _mesh.instance_count:
		_put(Vector3.ZERO, Vector3(FLAME, tall, turn), Vector3.ZERO, at, color)


func cross(at: Vector3, size: float, color: Color) -> void:
	if _n < _mesh.instance_count:
		_put(Vector3.ZERO, Vector3(CROSS, size, 0), Vector3.ZERO, at, color)


func soft(at: Vector3, size: float, color: Color) -> void:
	if _n < _mesh.instance_count:
		_put(Vector3.ZERO, Vector3(SOFT, size, 0), Vector3.ZERO, at, color)


## Leaves a mark where a bullet met something.
func _hit(b: Bit) -> void:
	var n := b.normal
	if n == Vector3.ZERO:
		return
	puff(b.end + n * 0.08, n * 1.2 + Vector3(0, 0.4, 0), 0.1, 0.5, Color(0.68, 0.64, 0.55, 0.6), 0.7)
	if randf() < 0.5:
		for k in 3:
			spark(b.end + n * 0.03, (n + Vector3(randf() - 0.5, randf() - 0.5, randf() - 0.5) * 1.4) * 4.0, Color(1.0, 0.7, 0.35), 0.22)
	_stick(b.end, n, 0.075)


func _stick(at: Vector3, n: Vector3, size: float) -> void:
	var a := (Vector3.RIGHT if absf(n.x) < 0.5 else Vector3.UP).cross(n).normalized()
	var turn := randf() * TAU
	a = a.rotated(n, turn)
	_marks.set_instance_transform(_mark, Transform3D(a * size, Vector3(MARK, 0, 0), n.cross(a) * size, at + n * 0.015))
	_marks.set_instance_color(_mark, Color(0, 0, randf(), 1))
	_mark = (_mark + 1) % MARKS
	_marks.visible_instance_count = mini(MARKS, _marks.visible_instance_count + 1)


func _put(a: Vector3, m: Vector3, o: Vector3, at: Vector3, c: Color) -> void:
	var i := _n * 16
	_n += 1
	_buf[i] = a.x
	_buf[i + 1] = m.x
	_buf[i + 2] = o.x
	_buf[i + 3] = at.x
	_buf[i + 4] = a.y
	_buf[i + 5] = m.y
	_buf[i + 6] = o.y
	_buf[i + 7] = at.y
	_buf[i + 8] = a.z
	_buf[i + 9] = m.z
	_buf[i + 10] = o.z
	_buf[i + 11] = at.z
	_buf[i + 12] = c.r
	_buf[i + 13] = c.g
	_buf[i + 14] = c.b
	_buf[i + 15] = c.a


## The soft shade under somebody. Asked for every frame, before update().
func shade(at: Vector3, size: float) -> void:
	var y := valley.ground_below(at.x, at.y, at.z)
	var strong := clampf(0.55 - (at.y - y) * 0.3, 0.0, 0.55)
	_put(Vector3(size, 0, 0), Vector3(SHADE, 0, 0), Vector3(0, 0, size), Vector3(at.x, y + 0.03, at.z), Color(0, 0, 0, strong))


func update(dt: float) -> void:
	var k := 0
	while k < _live:
		var b := _bits[k]
		b.life -= dt
		if b.life <= 0.0:
			if b.kind == STREAK and b.tail > 0.0:
				_hit(b)
			elif b.kind == STREAK and b.tail == CASE:
				clink.emit(b.at)
			_live -= 1
			_bits[k] = _bits[_live]
			_bits[_live] = b
			continue
		k += 1
		b.at += b.v * dt
		b.v.y -= b.pull * dt
		var left := b.life / b.long
		match b.kind:
			STREAK:
				var tail := minf(b.tail, b.v.length() * (b.long - b.life) + 0.2) if b.tail > 0.0 else 0.03 * b.v.length() if b.tail == 0.0 else -b.tail
				if b.life > b.long:
					continue
				_put(b.v.normalized() * tail, Vector3(STREAK, b.size, 0), Vector3.ZERO, b.at, b.color)
			STAR:
				_put(Vector3.ZERO, Vector3(STAR, b.size, b.turn), Vector3.ZERO, b.at, b.color)
			_:
				b.v *= 1.0 - minf(1.0, dt * 2.0)
				b.size += b.grow * dt
				var c := b.color
				c.a *= left
				_put(Vector3.ZERO, Vector3(SOFT, b.size, b.turn), Vector3.ZERO, b.at, c)
	_mesh.visible_instance_count = _n
	if _n:
		_mesh.buffer = _buf
	_n = 0
