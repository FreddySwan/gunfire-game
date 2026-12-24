class_name Preview extends Node3D
## One weapon, one box, or a fighter who tries something on, up close and free to turn: drag to turn, pinch or scroll to come closer,
## two fingers or the right button to move along it, two taps to start over. It is drawn in the space of the menu, whose own
## picture is hidden meanwhile.

const FOV := 26.0
const NEAR := 0.05
## Radians that something swings to each side while nobody has touched it yet.
const SWING := 0.5
## Where the eye starts, how far it may be looked at from below and above, and how close the eye may come.
const STARTS := {
	gun = {yaw = -PI / 2.0 - 0.3, pitch = 0.2, zoom = 1.0, up = 0.0, low = -1.4, high = 1.4, near = 5.0},
	crate = {yaw = 0.55, pitch = 0.42, zoom = 1.0, up = 0.0, low = -0.2, high = 1.4, near = 4.0},
	suit = {yaw = 0.3, pitch = 0.08, zoom = 1.0, up = 0.0, low = -0.05, high = 1.2, near = 7.0},
	hat = {yaw = 0.45, pitch = 0.06, zoom = 4.6, up = 0.76, low = -0.25, high = 1.2, near = 8.0},
}
const LIGHT := {sun_dir = Vector3(-0.30, 0.74, 0.60), sun_light = Vector3(2.0, 1.92, 1.8), sky_light = Vector4(1.5, 1.45, 1.4, 1.5)}

var kit: Soldier.Kit
var rules: Rules
## The part of the screen that is free for it. Whatever is dragged here turns it.
var room: Control
var yaw := 0.0
var pitch := 0.0
var zoom := 1.0
## Middle of the view, as a share of the size of the thing.
var pan := Vector2.ZERO
var _from := {}
var _spin := 0.0
var _held := false
var _touched := false
var _t := 0.0
var _table := Node3D.new()
var _cam := Camera3D.new()
var _man: Soldier
## Half the width and height of what has to fit, and the height of its middle.
var _fit := Vector2.ONE
var _mid := 0.0
var _fingers := {}
var _way := 0.0
var _tapped := -9.0
var _last := 0.0


func _init(k: Soldier.Kit, r: Rules) -> void:
	kit = k
	rules = r
	_cam.keep_aspect = Camera3D.KEEP_HEIGHT
	add_child(_table)
	add_child(_cam)


func _ready() -> void:
	set_process(false)


## `kind` is gun, crate, hat, face or suit, `n` the weapon, the box or the skin + 1.
func open(kind: String, n: int, skin: int, on: Control, side := 0, gear: Array = []) -> void:
	var again := room == on
	_clear()
	room = on
	if not again:
		on.gui_input.connect(_input_in_room)
	if kind == "gun" or kind == "crate":
		_thing(kit.shape_of(n, skin) if kind == "gun" else -1, skin, n)
	else:
		_wearer(kind, skin, side, gear)
	if not again:
		_start(STARTS.get(kind, STARTS.hat))
	for q: String in LIGHT:
		RenderingServer.global_shader_parameter_set(q, LIGHT[q].normalized() if q == "sun_dir" else LIGHT[q])
	_cam.make_current()
	set_process(true)
	_process(0.0)


func close() -> void:
	_clear()
	room = null
	_fingers.clear()
	set_process(false)


func _clear() -> void:
	_man = null
	for q in _table.get_children():
		_table.remove_child(q)
		q.queue_free()


func _thing(shape: int, skin: int, box: int) -> void:
	var s := kit.guns[maxi(0, shape)]
	var mat := kit.material()
	mat.shader = load("res://shaders/card.gdshader")
	mat.set_shader_parameter("studio", 0.7)
	if shape < 0:
		kit.dye_crate(mat, Bag.rules.cases[box].colors)
	else:
		kit.dye_gun(mat, shape, skin, false)
	var at: int = s.clips.idle.at
	mat.set_shader_parameter("pose", Vector4(at, at, 0, -1))
	var m := MeshInstance3D.new()
	m.mesh = kit.crate if shape < 0 else s.lods[0]
	m.material_override = mat
	m.custom_aabb = AABB(Vector3.ONE * -9.0, Vector3.ONE * 18.0)
	var size := m.mesh.get_aabb().size
	m.transform = Transform3D(Basis.IDENTITY, -m.mesh.get_aabb().get_center()) * s.hold.affine_inverse()
	_table.add_child(m)
	_fit = Vector2(maxf(size.z, size.y) * 0.54, size.y * 0.75)
	if shape < 0:
		_fit = Vector2(size.x, size.x) * 0.75
	_mid = 0.0


func _wearer(kind: String, skin: int, side: int, gear: Array) -> void:
	var f := Fighter.new()
	f.id = 0
	f.squad = side
	f.kind = rules.classes[Prefs.kind]
	f.hand = Fighter.Arm.new()
	f.hand.w = rules.guns[f.kind.arms[clampi(Prefs.arm, 0, f.kind.arms.size() - 1)]]
	var wears := gear.duplicate() if gear else [0, 0, 0]
	wears[Bag.KINDS.find(kind)] = skin
	if kind == "suit":
		wears[0] = 0
		wears[1] = 0
	_man = Soldier.new(kit, f, wears)
	_man.calm = true
	_table.add_child(_man)
	_man._mat.shader = load("res://shaders/card.gdshader")
	_man._mat.set_shader_parameter("studio", -0.4)
	_fit = Vector2(0.62, 1.0)
	_mid = 0.93


# --- Turning ---


func _start(from: Dictionary) -> void:
	_from = from
	yaw = from.yaw
	pitch = from.pitch
	zoom = from.zoom
	pan = Vector2(0, from.up)
	_spin = 0.0
	_t = 0.0
	_touched = false
	_held = false
	_keep()


func _angle() -> float:
	return yaw + (0.0 if _touched else sin(_t * 0.6) * SWING)


## Stops the swing where it is.
func _grab() -> void:
	yaw = _angle()
	_touched = true
	_held = true
	_spin = 0.0


func _closer(by: float) -> void:
	if not _touched:
		_grab()
		_held = false
	zoom *= by
	_keep()


func _keep() -> void:
	pitch = clampf(pitch, _from.low, _from.high)
	zoom = clampf(zoom, 1.0, _from.near)
	# All of it is in view from afar, so there is nowhere to move to
	var free := 1.0 - 1.0 / zoom
	pan = pan.clamp(Vector2(-free, -free), Vector2(free, free))


func _drag(by: Vector2) -> void:
	var slow := 1.0 / sqrt(zoom)
	var now := Time.get_ticks_usec() / 1e6
	yaw += by.x * 0.011 * slow
	pitch += by.y * 0.008 * slow
	if now > _last:
		_spin += (clampf(by.x * 0.011 * slow / (now - _last), -9.0, 9.0) - _spin) * 0.4
	_last = now
	_keep()


func _shift(by: Vector2) -> void:
	var size := maxf(80.0, minf(room.size.x, room.size.y))
	pan += Vector2(-2.0 * by.x, 2.0 * by.y) / size / zoom
	_keep()


func _down(id: int, at: Vector2) -> void:
	_fingers[id] = at
	_way = 0.0
	_last = Time.get_ticks_usec() / 1e6
	_grab()


func _up(id: int) -> void:
	if not _fingers.erase(id) or not _fingers.is_empty():
		return
	var now := Time.get_ticks_usec() / 1e6
	# Whoever stopped before letting go does not want it to spin on
	if now - _last > 0.07:
		_spin = 0.0
	_held = false
	if _way < 8.0:
		if now - _tapped < 0.32:
			_start(_from)
			_tapped = -9.0
		else:
			_tapped = now


func _input_in_room(e: InputEvent) -> void:
	if e is InputEventScreenTouch:
		if e.pressed and _fingers.size() < 2:
			_down(e.index, e.position)
		elif not e.pressed:
			_up(e.index)
	elif e is InputEventScreenDrag and _fingers.has(e.index):
		_way += e.relative.length()
		if _fingers.size() < 2:
			_fingers[e.index] = e.position
			_drag(e.relative)
			return
		var was: Array = _fingers.values()
		var far: float = was[0].distance_to(was[1])
		_fingers[e.index] = e.position
		var now: Array = _fingers.values()
		if far > 1.0:
			_closer(now[0].distance_to(now[1]) / far)
		_shift((now[0] + now[1] - was[0] - was[1]) / 2.0)
	elif e.device == InputEvent.DEVICE_ID_EMULATION:
		return
	elif e is InputEventMouseButton:
		if e.button_index == MOUSE_BUTTON_WHEEL_UP and e.pressed:
			_closer(1.2)
		elif e.button_index == MOUSE_BUTTON_WHEEL_DOWN and e.pressed:
			_closer(1.0 / 1.2)
		elif e.button_index in [MOUSE_BUTTON_LEFT, MOUSE_BUTTON_RIGHT]:
			if e.pressed:
				_down(-1, e.position)
			else:
				_up(-1)
	elif e is InputEventMouseMotion and _fingers.has(-1):
		_way += e.relative.length()
		if e.button_mask & MOUSE_BUTTON_MASK_RIGHT:
			_shift(e.relative)
		else:
			_drag(e.relative)
	elif e is InputEventMagnifyGesture:
		_closer(e.factor)


func _process(dt: float) -> void:
	_t += dt
	if _held:
		_spin *= exp(-12.0 * dt)
	else:
		yaw += _spin * dt
		_spin *= exp(-3.5 * dt)
	_table.rotation.y = _angle()
	if _man:
		_man.update(Vector3.ZERO, PI, 0.0, dt, true, 1.0)
	# Far enough away to fit into the free part of the screen, and in the middle of it
	var all := get_viewport().get_visible_rect().size
	var box := room.get_global_rect()
	var tall := tan(deg_to_rad(FOV) / 2.0)
	var d := maxf(_fit.y * 1.1 * all.y / (tall * maxf(80.0, box.size.y)), _fit.x * 1.1 * all.y / (tall * maxf(80.0, box.size.x))) + (0.2 if _man else 0.0)
	var up := pan.y * _fit.y
	_cam.position = Vector3(pan.x * _fit.x, _mid + sin(pitch) * d + (up if _man else up * cos(pitch)), cos(pitch) * d - (0.0 if _man else up * sin(pitch)))
	_cam.rotation = Vector3(-pitch, 0, 0)
	var size := 2.0 * NEAR * tall / zoom
	var off := box.get_center() - all / 2.0
	_cam.set_frustum(size, Vector2(-off.x, off.y) / all.y * size, NEAR, 60.0)


## A soft light behind it in the colour of its rank.
static func glow(color: Color) -> Texture2D:
	var at := func(k: float) -> Color: return Color("20251a").lerp(color, k)
	var g := GradientTexture2D.new()
	g.gradient = Gradient.new()
	g.gradient.offsets = PackedFloat32Array([0.0, 0.55, 1.0])
	g.gradient.colors = PackedColorArray([at.call(0.36), at.call(0.12), Color("12150e")])
	g.fill = GradientTexture2D.FILL_RADIAL
	g.fill_from = Vector2(0.42, 0.48)
	g.fill_to = Vector2(1.05, 0.95)
	g.width = 256
	g.height = 256
	return g
