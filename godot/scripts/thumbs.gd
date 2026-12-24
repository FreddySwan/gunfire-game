class_name Thumbs extends RefCounted
## Pictures of all weapons, drawn once when the game starts.

const WIDE := 256
const HIGH := 128
const ACROSS := 4


## Every weapon as it was made. Takes two frames.
static func make(on: Node, kit: Soldier.Kit) -> void:
	var i := await draw(on, kit, range(kit.guns.size()).map(func(k: int) -> Array: return [k, 0]), WIDE, HIGH)
	# Weapons are nearly black, and so are the panels they are shown on
	var raw := i.get_data()
	for k in range(0, raw.size(), 4):
		if raw[k + 3]:
			for c in 3:
				raw[k + c] = int(255.0 * minf(1.0, 0.25 + pow(raw[k + c] / 255.0, 0.7) * 1.15))
	i = Image.create_from_data(i.get_width(), i.get_height(), false, Image.FORMAT_RGBA8, raw)
	Ui.add_guns(i, WIDE, HIGH)


const SKIN := Vector2i(192, 120)
const ROW := 10
static var _skins: ImageTexture
static var _count := 0


## Pictures of all skins, made when somebody looks at them for the first time.
static func skins(on: Node, kit: Soldier.Kit, rules: Rules) -> void:
	if _skins:
		return
	var jobs := []
	for n in kit.items.size():
		var q: Dictionary = kit.items[n]
		jobs.append([kit.shape_of(int(q.gun), n + 1), n + 1] if q.kind == "gun" else [q.kind, n + 1])
	for c in Bag.rules.cases.size():
		jobs.append(["crate", c])
	var i := await draw(on, kit, jobs, SKIN.x, SKIN.y, ROW, rules)
	i.fix_alpha_edges()
	i.generate_mipmaps()
	_skins = ImageTexture.create_from_image(i)
	_count = kit.items.size()


## The box of one kind of skins.
static func crate(on: CanvasItem, c: int, at: Rect2, color := Color.WHITE) -> void:
	var n := _count + c
	on.draw_texture_rect_region(_skins, at, Rect2(Vector2(n % ROW * SKIN.x, n / ROW * SKIN.y), SKIN), color)


static var _faces := {}


## The head of a fighter, for the player's badge.
static func face(on: Node, kit: Soldier.Kit, rules: Rules, kind: int, side: int, gear: Array) -> Texture2D:
	var key := "%d,%d,%s" % [kind, side, gear.slice(0, 3)]
	if not _faces.has(key):
		var i := await draw(on, kit, [["face", 0, kind, side, gear]], 128, 128, 1, rules)
		i.generate_mipmaps()
		_faces[key] = ImageTexture.create_from_image(i)
	return _faces[key]


static func skin(n: int) -> AtlasTexture:
	var a := AtlasTexture.new()
	a.atlas = _skins
	a.region = Rect2(Vector2(n % ROW * SKIN.x, n / ROW * SKIN.y), SKIN)
	return a


## Draws many things side by side: [shape of a weapon, its skin], or [hat, face or suit, its skin] on a soldier.
static func draw(on: Node, kit: Soldier.Kit, jobs: Array, wide: int, high: int, across := ACROSS, rules: Rules = null) -> Image:
	var down := ceili(float(jobs.size()) / across)
	var port := SubViewport.new()
	port.size = Vector2i(across * wide, down * high)
	port.own_world_3d = true
	port.transparent_bg = true
	port.render_target_update_mode = SubViewport.UPDATE_ONCE
	var cam := Camera3D.new()
	cam.projection = Camera3D.PROJECTION_ORTHOGONAL
	cam.size = down
	var step := float(wide) / high
	cam.position = Vector3(across * step / 2.0, -down / 2.0, 20.0)
	cam.far = 60.0
	port.add_child(cam)
	on.add_child(port)
	for n in jobs.size():
		var place := Vector3((n % across + 0.5) * step, -(n / across) - 0.5, 0)
		if jobs[n][0] is String:
			if jobs[n][0] == "crate":
				_crate(port, kit, jobs[n][1], place)
			else:
				_wear(port, kit, rules, jobs[n], place, step)
			continue
		var k: int = jobs[n][0]
		var s := kit.guns[k]
		var mat := kit.material()
		kit.dye_gun(mat, k, jobs[n][1], false)
		var at: int = s.clips.idle.at
		mat.set_shader_parameter("pose", Vector4(at, at, 0, -1))
		var m := MeshInstance3D.new()
		m.mesh = s.lods[0]
		m.material_override = mat
		m.custom_aabb = AABB(Vector3.ONE * -9.0, Vector3.ONE * 18.0)
		var box: AABB = s.lods[0].get_aabb()
		var size := minf((step - 0.14) / maxf(0.1, box.size.z), 0.92 / maxf(0.1, box.size.y))
		# The barrel points along -Z: turned so that it looks to the left
		var turn := Basis(Vector3.UP, PI / 2.0).scaled(Vector3.ONE * size)
		var middle := turn * (box.get_center() * 1.0)
		m.transform = Transform3D(turn, place - middle) * s.hold.affine_inverse()
		port.add_child(m)
	await RenderingServer.frame_post_draw
	await RenderingServer.frame_post_draw
	var i := port.get_texture().get_image()
	i.convert(Image.FORMAT_RGBA8)
	port.queue_free()
	return i


static func _crate(port: Node, kit: Soldier.Kit, c: int, place: Vector3) -> void:
	var mat := kit.material()
	mat.shader = load("res://shaders/card.gdshader")
	mat.set_shader_parameter("studio", 0.6)
	kit.dye_crate(mat, Bag.rules.cases[c].colors)
	var at: int = kit.guns[0].clips.idle.at
	mat.set_shader_parameter("pose", Vector4(at, at, 0, -1))
	var m := MeshInstance3D.new()
	m.mesh = kit.crate
	m.material_override = mat
	m.custom_aabb = AABB(Vector3.ONE * -9.0, Vector3.ONE * 18.0)
	var box := kit.crate.get_aabb()
	var turn := Basis.from_euler(Vector3(0.42, 0.55 + PI, 0)).scaled(Vector3.ONE * 0.92 / box.size.length())
	m.transform = Transform3D(turn, place - turn * box.get_center()) * kit.guns[0].hold.affine_inverse()
	port.add_child(m)


## A soldier who wears something, close enough to see it: [hat, face or suit, its skin], or [face, 0, class, side, everything worn].
static func _wear(port: Node, kit: Soldier.Kit, rules: Rules, job: Array, place: Vector3, wide: float) -> void:
	var kind: String = job[0]
	var f := Fighter.new()
	f.kind = rules.classes[job[2] if job.size() > 2 else 0]
	f.squad = job[3] if job.size() > 2 else 0
	f.hand = Fighter.Arm.new()
	f.hand.w = rules.guns[f.kind.arms[0]]
	var gear: Array = [0, 0, 0]
	if job.size() > 2 and job[4]:
		gear = job[4]
	elif job.size() < 3:
		gear[Bag.KINDS.find(kind)] = job[1]
	var s := Soldier.new(kit, f, gear)
	port.add_child(s)
	s.update(Vector3.ZERO, PI + 0.35, 0.0, 0.0, true, 1.0)
	s._gun.visible = false
	var size := 1.0 if kind == "suit" else 2.3
	s.scale = Vector3.ONE * size
	s.position = place - Vector3(0, (1.12 if kind == "suit" else 1.62) * size, 0)
	s._mat.shader = load("res://shaders/card.gdshader")
	s._mat.set_shader_parameter("card", Vector4(place.x - wide / 2.0, place.x + wide / 2.0, place.y - 0.5, place.y + 0.5))
