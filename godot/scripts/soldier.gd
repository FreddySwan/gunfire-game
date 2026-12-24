class_name Soldier extends Node3D
## Draws one fighter: chooses the rows of the picture with all movements, the rest happens in man.gdshader.

const FADE := 0.16
## From this far on a rougher figure and weapon are drawn.
const ROUGH := 7.0
const GOLD := ["#f7cd78", "#4a4136", "#f7cd78"]
const SIDES: Array[Color] = [Color("957048"), Color("485a6b")]


## What all soldiers share.
class Kit:
	var clips: Array
	var reach: Dictionary
	## For each side one figure for each class: `near` and `far` in one piece, then trunk, face and hat, and the arms alone.
	var people: Array = [[], []]
	## Faces and hats that can be won.
	var faces := {}
	var hats := {}
	var things := {}
	## Every weapon, then the shapes that skins give to the melee weapon.
	var guns: Array[Shape] = []
	var shapes := {}
	## The box that skins come in.
	var crate: ArrayMesh
	var items: Array
	var patterns: Array
	var poses: ImageTexture
	var sheet: Vector2
	var pictures: TextureLayered
	var shader: Shader = load("res://shaders/man.gdshader")
	## What close looks need on top.
	var arms: TextureLayered = load("res://baked/arms.png")
	var bumps: TextureLayered = load("res://baked/bumps.png")
	var _raw: PackedByteArray
	var _wide: int

	func _init(p: Pack, pics: TextureLayered) -> void:
		var d := p.head
		clips = d.clips
		reach = d.reach
		pictures = pics
		items = d.items
		patterns = d.patterns
		_raw = p.bytes(d.poses)
		_wide = int(d.bones) * 3
		sheet = Vector2(d.columns, d.rows)
		poses = ImageTexture.create_from_image(Image.create_from_data(_wide * int(d.columns), d.rows, false, Image.FORMAT_RGBAH, _raw))
		for m in d.men:
			people[int(m.role)].append({near = p.join([m.trunk, m.face, m.hat]), far = p.mesh(m.far), trunk = p.mesh(m.trunk), face = p.mesh(m.face), hat = p.mesh(m.hat), arms = p.mesh(m.arms)})
		for id: String in d.faces:
			faces[id] = p.mesh(d.faces[id])
		for id: String in d.hats:
			hats[id] = p.mesh(d.hats[id])
		for id: String in d.things:
			things[id] = p.mesh(d.things[id])
		var melee := -1
		for k in d.guns.size():
			var g: Dictionary = d.guns[k]
			var s := Shape.new()
			s.id = g.id
			s.lods = g.lods.map(p.mesh)
			s.melee = g.melee
			s.dye = g.dye
			s.bore = float(g.bore) * 1.06
			s.sight = float(g.sight) * 1.06
			s.long = float(g.muzzle) * 1.06
			s.shell = g.get("shell", "") if g.get("shell") else ""
			if g.get("port"):
				s.port = Vector3(g.port[0], g.port[1], g.port[2]) * 1.06
			if g.id == "blade":
				melee = k
			s.clips = clips[k if k < clips.size() else melee]
			s.hold = hold(s.clips.idle.at)
			guns.append(s)
			shapes[g.id] = k
		shapes.machete = shapes.blade
		crate = p.mesh(d.crate)
		_raw = PackedByteArray()

	## Place of the weapon in the first row of a movement.
	func hold(row: int) -> Transform3D:
		var col := row / int(sheet.y)
		var at := ((row % int(sheet.y)) * int(sheet.x) + col) * _wide * 8 + 22 * 3 * 8
		var r: Array[Vector4] = []
		for a in 3:
			r.append(Vector4(_raw.decode_half(at + a * 8), _raw.decode_half(at + a * 8 + 2), _raw.decode_half(at + a * 8 + 4), _raw.decode_half(at + a * 8 + 6)))
		return Transform3D(Vector3(r[0].x, r[1].x, r[2].x), Vector3(r[0].y, r[1].y, r[2].y), Vector3(r[0].z, r[1].z, r[2].z), Vector3(r[0].w, r[1].w, r[2].w))

	## The shape that somebody's skin gives to a weapon.
	func shape_of(w: int, skin: int) -> int:
		if skin > 0 and items[skin - 1].get("shape"):
			return shapes[items[skin - 1].shape]
		return w

	func material() -> ShaderMaterial:
		var m := ShaderMaterial.new()
		m.shader = shader
		m.set_shader_parameter("poses", poses)
		m.set_shader_parameter("sheet", sheet)
		m.set_shader_parameter("pictures", pictures)
		m.set_shader_parameter("arms", arms)
		m.set_shader_parameter("bumps", bumps)
		return m

	## Colours of a weapon: gold, a skin, its own two colours, or as the model was made.
	func dye_gun(m: ShaderMaterial, shape: int, skin: int, gold: bool) -> void:
		var paint: Variant = items[skin - 1].get("paint") if skin > 0 else null
		var c: Variant = null
		var kind := 0
		var size := 1.0
		if gold:
			c = GOLD
		elif paint:
			c = paint.c
			kind = patterns.find(paint.p)
			size = paint.get("size", 1.0) if paint.get("size") else 1.0
		elif guns[shape].dye:
			c = [guns[shape].dye[0], guns[shape].dye[1], guns[shape].dye[0]]
		m.set_shader_parameter("gold", 1.0 if gold else 0.0)
		m.set_shader_parameter("gun_kind", float(kind) if c else -1.0)
		if c:
			m.set_shader_parameter("gun_size", 1.0 / size)
			for k in 3:
				m.set_shader_parameter(["gun_a", "gun_b", "gun_c"][k], light(Color(c[k])))

	## The box of one kind of skins, in its two colours.
	func dye_crate(m: ShaderMaterial, colors: Array) -> void:
		m.set_shader_parameter("gun_kind", 0.0)
		for k in 3:
			m.set_shader_parameter(["gun_a", "gun_b", "gun_c"][k], light(Color(colors[k % 2])))

	func dye_suit(m: ShaderMaterial, side: int, skin: int) -> void:
		m.set_shader_parameter("print_layer", 52.0 + side)
		var paint: Variant = items[skin - 1].get("paint") if skin > 0 else null
		m.set_shader_parameter("suit_kind", float(patterns.find(paint.p)) if paint else -1.0)
		if paint:
			m.set_shader_parameter("suit_size", 0.62 / (float(paint.size) if paint.get("size") else 1.0))
			m.set_shader_parameter("suit_a", light(SIDES[side]))
			m.set_shader_parameter("suit_b", light(Color(paint.c[1])))
			m.set_shader_parameter("suit_c", light(Color(paint.c[2])))

	static func light(c: Color) -> Vector3:
		var l := c.srgb_to_linear()
		return Vector3(l.r, l.g, l.b)


class Shape:
	var id := ""
	## For the player's own hands, for others close by, and for further away.
	var lods: Array
	var melee := false
	var dye: Variant
	## Height of the barrel and of the sights, and where the barrel ends. The grip is the middle.
	var bore := 0.06
	var sight := 0.1
	var long := -0.5
	var port := Vector3.ZERO
	var shell := ""
	var clips: Dictionary
	## Where the weapon is when somebody stands and aims.
	var hold: Transform3D


var kit: Kit
var f: Fighter
## Numbers of skins + 1, as in the messages of the server: hat, face, suit, then one for each weapon.
var gear: Array = []
var _body := MeshInstance3D.new()
var _gun := MeshInstance3D.new()
## Head and hat apart, only for whoever wears a special one.
var _head: Array[MeshInstance3D] = []
var _mat: ShaderMaterial
var _figure: Dictionary
var _shape: Shape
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
var _swing := 9.0
var _held := ""
var _kind := -1
var _lod := -1
var _veil := 0.0
var _speed := Vector2.ZERO
var _air := 0.0
## Metres walked since the last footstep.
var _walked := 0.0
var stepped := false
## Metres a second.
var pace := 0.0
## Stands at ease with the weapon down, on the menu.
var calm := false


func _init(k: Kit, who: Fighter, wears: Array = []) -> void:
	kit = k
	f = who
	gear = wears
	_mat = kit.material()
	kit.dye_suit(_mat, f.squad, _skin(2))
	var parts: Array[MeshInstance3D] = [_body, _gun]
	if _skin(0) or _skin(1):
		for n in 2:
			_head.append(MeshInstance3D.new())
		parts.append_array(_head)
	for m in parts:
		m.material_override = _mat
		m.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
		# Movements reach further than the figure at rest
		m.custom_aabb = AABB(Vector3(-1.6, -0.2, -1.6), Vector3(3.2, 2.6, 3.2))
		add_child(m)


func _skin(slot: int) -> int:
	return int(gear[slot]) if slot < gear.size() else 0


func shot() -> void:
	_kick = 0.05


func blow() -> void:
	_swing = 0.0


func struck(head: bool, from: Vector3) -> void:
	_flash = 0.5
	if not f.alive and not _dead:
		var way := angle_difference(f.yaw, atan2(-(from.x - f.x), -(from.z - f.z)))
		_fall = "fall2" if head else "fall0" if absf(way) > PI / 2 else "fall1"


## A place on the weapon, in the world.
func on_gun(at: Vector3) -> Vector3:
	var p := _shape.hold * at if _shape else Vector3(0, 1.4, -0.6)
	p = Vector3(0, 1.3, 0) + (p - Vector3(0, 1.3, 0)).rotated(Vector3.RIGHT, f.pitch)
	p.y -= f.low() * 0.9
	return global_position + p.rotated(Vector3.UP, rotation.y)


## Where shots leave the weapon.
func muzzle() -> Vector3:
	return on_gun(Vector3(0, _shape.bore, _shape.long)) if _shape else on_gun(Vector3.ZERO)


func _take(arm: Fighter.Arm) -> void:
	var key := "%d%s" % [arm.w.num, arm.gold]
	if key == _held:
		return
	_held = key
	var skin := _skin(3 + arm.w.num)
	var n := kit.shape_of(arm.w.num, skin)
	_shape = kit.guns[n]
	kit.dye_gun(_mat, n, skin, arm.gold)
	_clip = ""
	_lod = -1


## `k` is how far the picture is between two steps of the match. Hidden soldiers only keep count.
func update(at: Vector3, yaw: float, pitch: float, dt: float, seen: bool, far: float, veil := 0.0) -> void:
	position = at
	rotation.y = yaw
	stepped = false
	_kick = maxf(0.0, _kick - dt * 0.5)
	_flash = maxf(0.0, _flash - dt * 3.0)
	_mix = maxf(0.0, _mix - dt / FADE)
	_swing += dt
	_veil += (veil - _veil) * (1.0 - exp(-8.0 * dt))
	pace = sqrt(f.vx * f.vx + f.vz * f.vz)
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
	visible = seen and _gone < 6.0 and f.hand != null
	if f.hand:
		_take(f.hand)
	# The weapon slips away instead of hanging in the air
	_gun.visible = _gone < 0.25
	if not visible:
		_mix = 0.0
		return

	var table: Dictionary = _shape.clips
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
		elif calm:
			clip = "rest"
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
	elif clip in ["idle", "sit", "rest"]:
		_phase = fposmod(_phase + dt / 3.4, 1.0)
		k = _phase
	_row = c.at + k * (c.n - 1)

	# Loading and blows move the upper body alone
	var over := ""
	var part := 0.0
	if f.alive and clip != "vault":
		if f.reload > 0.0 and table.has("load"):
			over = "load"
			part = 1.0 - f.reload / (f.hand.w.reload * f.kind.load)
		elif _swing < 0.5 and table.has("swing"):
			over = "swing"
			part = _swing / 0.5
	var row := -1.0
	var hips := 0.0
	if over:
		var o: Dictionary = table[over]
		row = o.at + clampf(part, 0.0, 1.0) * (o.n - 1)
		hips = c.hip[1] - o.hip[1]
	elif f.alive:
		hips = minf(0.0, c.hip[1] - 0.95) if clip in ["sit", "slide"] or clip.begins_with("creep") else 0.0
	var ease_mix := _mix * _mix * (3.0 - 2.0 * _mix)
	_mat.set_shader_parameter("pose", Vector4(_row, _old, ease_mix, row))
	_mat.set_shader_parameter("lean", Vector4(pitch if f.alive else 0.0, _kick, hips, _flash))
	_mat.set_shader_parameter("faint", _veil if f.alive else 0.0)
	if f.kind.num != _kind:
		_kind = f.kind.num
		_figure = kit.people[f.squad][_kind]
		_lod = -1
		for n in _head.size():
			var worn := _skin(1 - n)
			_head[n].mesh = [kit.faces, kit.hats][n]["%d-%d" % [f.squad, kit.items[worn - 1].model]] if worn else _figure[["face", "hat"][n]]
	var lod := 1 if far > ROUGH else 0
	if lod != _lod:
		_lod = lod
		_body.mesh = _figure.far if lod else _figure.near if _head.is_empty() else _figure.trunk
		for m in _head:
			m.visible = lod == 0
		_gun.mesh = _shape.lods[1 + lod]
