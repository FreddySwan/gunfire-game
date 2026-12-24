class_name Hands extends Node3D
## The own arms and weapon in first person. The figure from Soldier is used again: its hands already hold the weapon,
## so the whole of it is moved until the weapon lies where the eyes expect it.

const FOV := 66.0

var kit: Soldier.Kit
var aimed := 0.0
var _arms := MeshInstance3D.new()
var _gun := MeshInstance3D.new()
var _mat: ShaderMaterial
var _shape: Soldier.Shape
var _held := ""
var _drawn := 1.0
var _kick := 0.0
var _twist := 0.0
var _swing := 9.0
var _steps := 0.0
var _stride := 0.0
var _turn := Vector2.ZERO
var _throw := 9.0
var _breath := 0.0
var _rush := 0.0


func _init(k: Soldier.Kit) -> void:
	kit = k
	_mat = kit.material()
	_mat.shader = load("res://shaders/hands.gdshader")
	_mat.render_priority = -20
	for m: MeshInstance3D in [_arms, _gun]:
		m.material_override = _mat
		m.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
		m.custom_aabb = AABB(Vector3.ONE * -4.0, Vector3.ONE * 8.0)
		add_child(m)
	visible = false


func shot(kick: float) -> void:
	_kick = minf(1.4, _kick + 0.45 + kick * 14.0)
	_twist = randf_range(-1.0, 1.0)


func blow() -> void:
	_swing = 0.0


func toss() -> void:
	_throw = 0.0


## Where shots leave the weapon, in the world.
func muzzle() -> Vector3:
	return _place(Vector3(0, _shape.bore, _shape.long)) if _shape else global_position


func port() -> Vector3:
	return _place(_shape.port) if _shape else global_position


func _place(at: Vector3) -> Vector3:
	return global_transform * _shape.hold * at


## `turn` is how far the view moved in this frame.
func update(f: Fighter, gear: Array, zoomed: bool, turn: Vector2, fov: float, dt: float) -> void:
	var arm := f.hand
	var key := "%d%s%d" % [arm.w.num, arm.gold, f.kind.num]
	if key != _held:
		_held = key
		var skin := int(gear[3 + arm.w.num]) if 3 + arm.w.num < gear.size() else 0
		var n := kit.shape_of(arm.w.num, skin)
		_shape = kit.guns[n]
		kit.dye_gun(_mat, n, skin, arm.gold)
		kit.dye_suit(_mat, f.squad, int(gear[2]) if gear.size() > 2 else 0)
		_arms.mesh = kit.people[f.squad][f.kind.num].arms
		_gun.mesh = _shape.lods[0]
		_drawn = 0.0
		_swing = 9.0
	var ease_by := func(rate: float) -> float: return 1.0 - exp(-rate * dt)
	_drawn = minf(1.0, _drawn + dt / 0.3)
	_swing += dt
	_throw += dt
	_breath += dt
	_kick *= exp(-11.0 * dt)
	var pace := Vector2(f.vx, f.vz).length()
	_stride += ((minf(1.0, pace / 6.0) if f.ground else 0.0) - _stride) * ease_by.call(8.0)
	_steps += dt * (6.0 + pace * 0.75)
	_rush += (f.sprint() * float(f.ground and f.reload <= 0.0 and not zoomed) - _rush) * ease_by.call(9.0)
	_turn += (turn / maxf(dt, 0.004) * 0.12 - _turn) * ease_by.call(10.0)
	_turn = _turn.limit_length(1.0)
	aimed += (float(zoomed and f.reload <= 0.0) - aimed) * ease_by.call(13.0)
	var a := aimed
	var calm := 1.0 - a * 0.85
	var away := 1.0 - smoothstep(0.0, 1.0, _drawn)
	var step := 0.012 * calm * _stride * (1.0 + _rush)
	var off := sin(clampf(_throw / 0.45, 0.0, 1.0) * PI)
	var at := Vector3(0.185 * (1.0 - a), -0.19 * (1.0 - a) - (_shape.sight + 0.004) * a, -0.43 + 0.11 * a)
	at += Vector3(cos(_steps) * step - _turn.x * 0.03 * calm, sin(_steps) ** 2.0 * -step + _turn.y * 0.02 * calm + sin(_breath * 1.9) * 0.003 * calm - away * 0.34 - _rush * 0.05 - off * 0.16, _kick * (0.055 - 0.02 * a) + _rush * 0.03)
	var turned := Basis.from_euler(Vector3(_kick * 0.07 * calm - away * 0.7 - _rush * 0.12 + _turn.y * 0.04 * calm - off * 0.4, 0.05 * (1.0 - a) + _rush * 0.42 - _turn.x * 0.05 * calm + _twist * _kick * 0.02, _turn.x * -0.06 * calm + _rush * 0.12 - _twist * _kick * 0.03 * calm))

	var table := _shape.clips
	var idle: Dictionary = table.idle
	var over := -1.0
	if f.reload > 0.0 and table.has("load"):
		over = table.load.at + clampf(1.0 - f.reload / (arm.w.reload * f.kind.load), 0.0, 1.0) * (table.load.n - 1)
		# The hands come to the middle, where one can see what they do
		var busy := smoothstep(0.0, 0.15, 1.0 - f.reload / (arm.w.reload * f.kind.load)) * smoothstep(0.0, 0.12, f.reload / (arm.w.reload * f.kind.load))
		at += Vector3(-0.07, -0.02, -0.06) * busy
	elif _swing < 0.5 and table.has("swing"):
		over = table.swing.at + _swing / 0.5 * (table.swing.n - 1)
	_mat.set_shader_parameter("pose", Vector4(idle.at, idle.at, 0.0, over))
	_mat.set_shader_parameter("lean", Vector4.ZERO)
	# The world zooms in while aiming, the weapon does not
	var k := tan(deg_to_rad(fov) / 2.0) / tan(deg_to_rad(FOV) / 2.0)
	transform = Transform3D(Basis.from_scale(Vector3(k, k, 1.0)), Vector3.ZERO) * Transform3D(turned, at) * _shape.hold.affine_inverse()
