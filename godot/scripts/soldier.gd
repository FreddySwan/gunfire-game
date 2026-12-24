class_name Soldier extends Node3D
## Draws one fighter: chooses the rows of the picture with all movements, the rest happens in man.gdshader.

const FADE := 0.16
## From this far on a rougher figure is drawn.
const ROUGH := 7.0


## What all soldiers share.
class Kit:
	var clips: Array
	var reach: Dictionary
	var bodies: Array = [[], []]
	var guns: Array = []
	var muzzles: Array[Vector3] = []
	var poses: ImageTexture
	var pictures: TextureLayered
	var shader: Shader = load("res://shaders/man.gdshader")

	func _init(p: Pack, pics: TextureLayered) -> void:
		var d := p.head
		clips = d.clips
		reach = d.reach
		pictures = pics
		var raw := p.bytes(d.poses)
		var wide := int(d.bones) * 3
		poses = ImageTexture.create_from_image(Image.create_from_data(wide, d.rows, false, Image.FORMAT_RGBAH, raw))
		for m in d.men:
			bodies[int(m.role)].append(m.lods.map(p.mesh))
		for k in d.guns.size():
			var g: Dictionary = d.guns[k]
			guns.append(g.lods.map(p.mesh))
			# Where the barrel ends when somebody stands and aims
			var at := int(clips[k].idle.at) * wide * 8 + 22 * 3 * 8
			var tip := Vector4(0, 0.06, float(g.muzzle) * 1.06, 1)
			var to := Vector3.ZERO
			for a in 3:
				var row := Vector4(raw.decode_half(at + a * 8), raw.decode_half(at + a * 8 + 2), raw.decode_half(at + a * 8 + 4), raw.decode_half(at + a * 8 + 6))
				to[a] = row.dot(tip)
			muzzles.append(to)


var kit: Kit
var f: Fighter
var _body := MeshInstance3D.new()
var _gun := MeshInstance3D.new()
var _mat := ShaderMaterial.new()
var _lods: Array
var _clip := ""
var _row := 0.0
var _old := 0.0
var _mix := 0.0
var _phase := 0.0
var _gone := 0.0
var _fall := "fall0"
var _dead := false
var _kick := 0.0
var _flash := 0.0
var _slot := -1
var _lod := -1
var _load := 0.0
var _speed := Vector2.ZERO
var _air := 0.0
## Metres walked since the last footstep.
var _walked := 0.0
var stepped := false


func _init(k: Kit, who: Fighter) -> void:
	kit = k
	f = who
	_lods = kit.bodies[f.squad][f.id % kit.bodies[f.squad].size()]
	_mat.shader = kit.shader
	_mat.set_shader_parameter("poses", kit.poses)
	_mat.set_shader_parameter("pictures", kit.pictures)
	_mat.set_shader_parameter("print_layer", 40.0 + f.squad)
	for m: MeshInstance3D in [_body, _gun]:
		m.material_override = _mat
		m.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
		# Movements reach further than the figure at rest
		m.custom_aabb = AABB(Vector3(-1.6, -0.2, -1.6), Vector3(3.2, 2.6, 3.2))
		add_child(m)


func shot() -> void:
	_kick = 0.05


func struck(head: bool, from: Vector3) -> void:
	_flash = 0.5
	if not f.alive and not _dead:
		var way := angle_difference(f.yaw, atan2(-(from.x - f.x), -(from.z - f.z)))
		_fall = "fall2" if head else "fall0" if absf(way) > PI / 2 else "fall1"


## Where shots leave the weapon.
func muzzle() -> Vector3:
	var p: Vector3 = kit.muzzles[f.slot]
	p = Vector3(0, 1.3, 0) + (p - Vector3(0, 1.3, 0)).rotated(Vector3.RIGHT, f.pitch)
	p.y -= f.low() * 0.9
	return global_position + p.rotated(Vector3.UP, rotation.y)


## `k` is how far the picture is between two steps of the match. Hidden soldiers only keep count.
func update(at: Vector3, yaw: float, pitch: float, dt: float, seen: bool, far: float) -> void:
	position = at
	rotation.y = yaw
	stepped = false
	_kick = maxf(0.0, _kick - dt * 0.5)
	_flash = maxf(0.0, _flash - dt * 3.0)
	_mix = maxf(0.0, _mix - dt / FADE)
	var pace := sqrt(f.vx * f.vx + f.vz * f.vz)
	if f.alive and f.ground and f.slide <= 0.0 and pace > 1.0:
		_walked += pace * dt
		if _walked > 1.6:
			_walked = 0.0
			stepped = true
	if f.alive:
		_dead = false
		_gone = 0.0
	else:
		_dead = true
		_gone += dt
	if f.reload > 0.0:
		_load = 1.0 - f.reload / (1.425 if f.slot == 0 else 0.9)
	visible = seen and _gone < 6.0
	# The weapon slips away instead of hanging in the air
	_gun.visible = _gone < 0.25
	if not visible:
		_mix = 0.0
		return

	var table: Dictionary = kit.clips[f.slot]
	_speed = _speed.lerp(Vector2(f.vx, f.vz), 1.0 - exp(-14.0 * dt))
	pace = _speed.length()
	_air = _air + dt if not f.ground else 0.0
	var clip := "idle"
	var way := 0.0
	if _dead:
		clip = _fall
	elif f.vault > 0.0:
		clip = "vault"
	elif f.slide > 0.0:
		clip = "slide"
	elif _air > 0.09:
		clip = "air"
	else:
		var down := f.crouch > 0.5
		if pace > 0.7:
			var a := fposmod(angle_difference(yaw, atan2(-_speed.x, -_speed.y)) * -1.0, TAU)
			var d := roundi(a / TAU * 8.0) % 8
			# Between two directions the last one stays, so that nobody flickers
			if _clip.ends_with(str(d)) == false and (_clip.begins_with("run") or _clip.begins_with("creep")):
				var was := _clip.right(1).to_int()
				if absf(angle_difference(was * TAU / 8.0, a)) < TAU / 16.0 + 0.12:
					d = was
			if down:
				clip = "creep%d" % d
				way = kit.reach.creep
			elif f.sprint() > 0.5 and d == 0:
				clip = "sprint"
				way = kit.reach.sprint
			else:
				clip = "run%d" % d
				way = kit.reach.back if d > 2 and d < 6 else kit.reach.run
		elif down:
			clip = "sit"
	var c: Dictionary = table[clip]
	if clip != _clip:
		_old = _row
		_mix = 1.0 if _clip and not (_dead and _gone > 0.5) else 0.0
		# Running on in another direction keeps the legs in step
		if not (way > 0.0 and _phase >= 0.0):
			_phase = 0.0
		_clip = clip
	var k := 0.0
	if _dead:
		k = minf(1.0, _gone / 1.5)
	elif clip == "vault":
		k = 1.0 - f.vault / Fighter.VAULT
	elif way > 0.0:
		_phase = fposmod(_phase + pace * dt / way, 1.0)
		k = _phase
	elif clip == "idle" or clip == "sit":
		_phase = fposmod(_phase + dt / 3.4, 1.0)
		k = _phase
	_row = c.at + k * (c.n - 1)

	var loading := f.alive and f.reload > 0.0 and clip != "vault"
	var row := -1.0
	var hips := 0.0
	if loading:
		row = table.load.at + clampf(_load, 0.0, 1.0) * (table.load.n - 1)
		hips = c.hip[1] - table.load.hip[1]
	elif f.alive:
		hips = minf(0.0, c.hip[1] - 0.95) if clip in ["sit", "slide"] or clip.begins_with("creep") else 0.0
	var ease_mix := _mix * _mix * (3.0 - 2.0 * _mix)
	_mat.set_shader_parameter("pose", Vector4(_row, _old, ease_mix, row))
	_mat.set_shader_parameter("lean", Vector4(pitch if f.alive else 0.0, _kick, hips, _flash))
	var lod := 1 if far > ROUGH else 0
	if lod != _lod or f.slot != _slot:
		_lod = lod
		_slot = f.slot
		_body.mesh = _lods[lod]
		_gun.mesh = kit.guns[_slot][lod]
