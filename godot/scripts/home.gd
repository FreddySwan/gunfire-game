class_name Home extends Node3D
## The main menu: fighters of the chosen class and side in a yard, the way into a match, and everything around it.

signal play

## Where the menu stands on the first map, where the eye is and what it looks at. tools/cards.gd takes the picture of the yard from there.
const STAND := Vector3(67, 0, 107)
const EYE := Vector3(-0.6, 1.35, 4.2)
const AIM := Vector3(-0.3, 1.2, -1.0)
const FOV := 46.0
const YARD := Vector2i(2080, 960)
## Place of a fighter, and where they look. The first one is the player.
const CAST := [[Vector3(-0.75, 0, -0.35), 0.12], [Vector3(-2.35, 0, -2.1), 0.5], [Vector3(0.75, 0, -1.9), -0.3]]
## A map that is drawn when the match starts.
const ANY := "any"

var kit: Soldier.Kit
var rules: Rules
var meter: Meter
var net: Net
var bag: Bag
var vault: Vault
var preview: Preview
## What went wrong with the connection.
var why := ""
var _soldiers: Array[Soldier] = []
var _cast := Node3D.new()
var _cam := Camera3D.new()
var _t := 0.0
var _back := TextureRect.new()
var _yard: Texture2D = load("res://baked/yard.webp")
var _light: Dictionary = JSON.parse_string(FileAccess.get_file_as_string("res://baked/yard.json"))
var _flat := CanvasLayer.new()
var _page: Control
## A page behind the first one is open.
var _inside := false
## Something lies on top of the page.
var _over: Control
var _friends := false
var _face: Texture2D
var _toast: Label
var _maps: Array = JSON.parse_string(FileAccess.get_file_as_string("res://baked/maps.json"))


func _init(k: Soldier.Kit, r: Rules, m: Meter, n: Net, b: Bag) -> void:
	kit = k
	net = n
	bag = b
	rules = r
	meter = m


func _ready() -> void:
	# The menu shows a few things close up and has time for smooth edges, a match has not
	get_viewport().msaa_3d = Viewport.MSAA_4X
	var dark := Image.create_empty(4, 4, false, Image.FORMAT_RGB8)
	var shade := ImageTexture.create_from_image(dark)
	RenderingServer.global_shader_parameter_set("shade_map", shade)
	set_meta("shade", shade)
	RenderingServer.global_shader_parameter_set("haze_range", Vector2(500, 5000))
	var behind := CanvasLayer.new()
	behind.layer = -10
	add_child(behind)
	_back.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
	_back.stretch_mode = TextureRect.STRETCH_KEEP_ASPECT_COVERED
	behind.add_child(Ui.full(_back))
	var env := WorldEnvironment.new()
	env.environment = Environment.new()
	env.environment.background_mode = Environment.BG_CANVAS
	env.environment.background_canvas_max_layer = -5
	add_child(env)
	_cam.near = 0.1
	add_child(_cam)
	_cam.look_at_from_position(EYE, AIM)
	add_child(_cast)
	preview = Preview.new(kit, rules)
	add_child(preview)
	add_child(_flat)
	_scene()
	get_viewport().size_changed.connect(_lens)
	_lens()
	vault = Vault.new(self, bag)
	_dress()
	bag.changed.connect(func() -> void:
		_dress()
		if not _inside:
			front())
	net.lobby.connect(func() -> void:
		if net.busy():
			_online()
		elif not _inside:
			front())
	net.failed.connect(func(what: String) -> void:
		why = what
		_online())
	if why or net.busy():
		_online()
	else:
		front()


## The picture covers the screen, so on very long ones it is cut above and below. The camera has to do the same.
func _lens() -> void:
	var size := get_viewport().get_visible_rect().size
	var cut := maxf(1.0, size.x / size.y / (float(YARD.x) / YARD.y))
	_cam.fov = rad_to_deg(atan(tan(deg_to_rad(FOV / 2.0)) / cut)) * 2.0


## Back to the yard, after the preview had the picture for itself.
func _scene() -> void:
	_back.texture = _yard
	for k: String in _light:
		RenderingServer.global_shader_parameter_set(k, str_to_var(_light[k]))
	_cam.make_current()


## Everybody on the picture. Two others of the squad show what else there is.
func _dress() -> void:
	for s in _soldiers:
		s.queue_free()
	_soldiers.clear()
	for n in CAST.size():
		var f := Fighter.new()
		f.id = n
		f.squad = Prefs.side
		f.kind = rules.classes[(Prefs.kind + [0, 2, 4][n]) % 5]
		f.hand = Fighter.Arm.new()
		f.hand.w = rules.guns[f.kind.arms[clampi(Prefs.arm, 0, f.kind.arms.size() - 1) if n == 0 else 0]]
		var s := Soldier.new(kit, f, bag.gear() if n == 0 else [])
		s.calm = true
		_cast.add_child(s)
		s.add_child(_blot())
		_soldiers.append(s)
	var face := await Thumbs.face(self, kit, rules, Prefs.kind, Prefs.side, bag.gear())
	if face != _face:
		_face = face
		if is_inside_tree() and not _inside and _page:
			front()


## The soft shadow below somebody.
func _blot() -> MeshInstance3D:
	var g := GradientTexture2D.new()
	g.gradient = Gradient.new()
	g.gradient.set_color(0, Color(0.03, 0.03, 0.03, 0.62))
	g.gradient.set_color(1, Color(0.03, 0.03, 0.03, 0.0))
	g.fill = GradientTexture2D.FILL_RADIAL
	g.fill_from = Vector2(0.5, 0.5)
	g.fill_to = Vector2(1.0, 0.5)
	var mat := StandardMaterial3D.new()
	mat.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	mat.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	mat.albedo_texture = g
	var m := MeshInstance3D.new()
	var q := PlaneMesh.new()
	q.size = Vector2(1.35, 1.1)
	m.mesh = q
	m.material_override = mat
	m.position.y = 0.01
	return m


func _process(dt: float) -> void:
	_t += dt
	_cast.visible = not preview.room and not (_page and _page.has_meta("solid"))
	if _cast.visible:
		for n in _soldiers.size():
			_soldiers[n].update(CAST[n][0], PI + CAST[n][1] + sin(_t * 0.4 + n * 2.0) * 0.08, sin(_t * 1.3 + n) * 0.05, dt, true, 3.0)


# --- Pages ---


func _show(c: Control) -> void:
	drop()
	if _page:
		_page.queue_free()
	_page = c
	_flat.add_child(c)


## Lays something over the page, which waits below.
func over(c: Control) -> void:
	drop()
	_over = c
	_page.visible = false
	_flat.add_child(c)


## Takes it away again.
func drop() -> void:
	if not _over:
		return
	_over.queue_free()
	_over = null
	preview.close()
	_scene()
	if _page:
		_page.visible = true


## A short answer at the top of the screen.
func toast(text: String) -> void:
	if _toast:
		_toast.queue_free()
	_toast = Ui.label(text, 18, Ui.BLACK)
	_toast.add_theme_stylebox_override("normal", Ui.plate(Ui.PAPER, 4, 11))
	_toast.z_index = 50
	_flat.add_child(_toast)
	_toast.set_anchors_and_offsets_preset(Control.PRESET_CENTER_TOP, Control.PRESET_MODE_MINSIZE, 16)
	var l := _toast
	var go := l.create_tween()
	go.tween_interval(2.2)
	go.tween_property(l, "modulate:a", 0.0, 0.3)
	go.tween_callback(func() -> void:
		l.queue_free()
		if _toast == l:
			_toast = null)


func _edge() -> float:
	return 16.0 + Ui.inset(get_viewport())


## Puts something in the middle, not wider than `width`, with free space around it.
func _margin(c: Control, width: float) -> Control:
	var m := MarginContainer.new()
	Ui.full(m)
	var side := maxf(_edge(), (get_viewport().get_visible_rect().size.x - width) / 2.0)
	for k: String in ["left", "right"]:
		m.add_theme_constant_override("margin_" + k, roundi(side))
	for k: String in ["top", "bottom"]:
		m.add_theme_constant_override("margin_" + k, 14)
	m.add_child(c)
	return m


## A page with a heading and a way back. It covers everything, or is a panel of some width in front of the yard.
func _sheet(title: String, inside: Control, back_to := front, beside: Control = null, wide := 0.0, back := "Back") -> void:
	var root := Control.new()
	Ui.full(root)
	var cover := ColorRect.new()
	cover.color = Color(0.075, 0.086, 0.06, 0.55) if wide else Ui.PAGE
	root.add_child(Ui.full(cover))
	var all := Ui.column(12)
	var top := Ui.row(16)
	top.add_child(Ui.head(title))
	var gap := Control.new()
	gap.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	top.add_child(gap)
	if beside:
		beside.size_flags_vertical = Control.SIZE_SHRINK_CENTER
		top.add_child(beside)
		top.add_child(gap.duplicate())
	top.add_child(Ui.button(tr(back), back_to, true, 52))
	all.add_child(top)
	all.add_child(Ui.scroll(inside))
	if wide:
		root.add_child(_margin(Ui.panel(all), wide))
	else:
		root.add_child(_margin(all, 1120.0))
		root.set_meta("solid", true)
	_show(root)
	_inside = true


# --- The first page ---


func front() -> void:
	_inside = false
	var root := Control.new()
	Ui.full(root)
	root.mouse_filter = Control.MOUSE_FILTER_IGNORE
	var shade := TextureRect.new()
	var g := GradientTexture2D.new()
	g.gradient = Gradient.new()
	g.gradient.set_color(0, Color(0.063, 0.075, 0.05, 0.66))
	g.gradient.set_color(1, Color(0.063, 0.075, 0.05, 0.0))
	g.fill_to = Vector2(0, 0.3)
	shade.texture = g
	shade.mouse_filter = Control.MOUSE_FILTER_IGNORE
	root.add_child(Ui.full(shade))
	var size := get_viewport().get_visible_rect().size
	var low := size.y < 640.0
	var edge := _edge()

	var logo := TextureRect.new()
	logo.texture = Ui.logo
	logo.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
	logo.stretch_mode = TextureRect.STRETCH_KEEP_ASPECT_CENTERED
	logo.texture_filter = CanvasItem.TEXTURE_FILTER_LINEAR_WITH_MIPMAPS
	logo.mouse_filter = Control.MOUSE_FILTER_IGNORE
	root.add_child(logo)
	logo.set_anchors_preset(Control.PRESET_CENTER_TOP)
	var high := 62.0 if low else 76.0
	logo.offset_left = -high * 2.5
	logo.offset_right = high * 2.5
	logo.offset_top = 8
	logo.offset_bottom = 8 + high

	var me := _me()
	root.add_child(me)
	me.position = Vector2(edge, 12)
	var right := Ui.row(8)
	if bag.p:
		var pill := PanelContainer.new()
		pill.add_theme_stylebox_override("panel", Ui.plate(Ui.PANEL, 4, 10))
		pill.add_child(Vault.coins(int(bag.p.coins)))
		right.add_child(pill)
	var lang := Ui.button("EN" if Prefs.lang == "uk" else "УК", func() -> void:
		Prefs.lang = "en" if Prefs.lang == "uk" else "uk"
		Prefs.save()
		TranslationServer.set_locale(Prefs.lang)
		front(), false, 46)
	lang.add_theme_font_size_override("font_size", 16)
	lang.custom_minimum_size.x = 48
	Ui.tint(lang, Ui.PANEL, Color.WHITE)
	right.add_child(lang)
	var gear := Ui.button("", _settings, false, 46)
	gear.custom_minimum_size.x = 48
	Ui.tint(gear, Ui.PANEL, Color.WHITE)
	gear.draw.connect(func() -> void: Ui.sign(gear, "gear", gear.size / 2.0, 28, Color.WHITE))
	right.add_child(gear)
	root.add_child(right)
	right.set_anchors_and_offsets_preset(Control.PRESET_TOP_RIGHT)
	right.grow_horizontal = Control.GROW_DIRECTION_BEGIN
	right.offset_right = -edge
	right.offset_top = 12

	var nav := Ui.column(6 if low else 9)
	nav.alignment = BoxContainer.ALIGNMENT_CENTER
	# Accounts live on the server, so without one there is nothing to show
	var there := bag.known or net.there
	for q: Array in [["progress", "Progress", vault.progress, bag.missions_left() if bag.p else 0], ["inventory", "Inventory", vault.inventory, int(bag.p.cases.reduce(func(a: float, b: float) -> float: return a + b)) if bag.p else 0], ["shop", "Shop", vault.shop, 0],
			["arsenal", "Arsenal", _arsenal, 0], ["help", "How to play", _help, 0]]:
		if there or q[0] in ["arsenal", "help"]:
			nav.add_child(_way(q[0], tr(q[1]), q[2], q[3], 48.0 if low else 54.0))
	root.add_child(nav)
	nav.set_anchors_preset(Control.PRESET_LEFT_WIDE)
	nav.offset_left = edge
	nav.offset_right = edge + 196
	nav.offset_top = 84
	nav.offset_bottom = -14

	var side := Ui.column()
	side.alignment = BoxContainer.ALIGNMENT_CENTER
	side.add_child(_play(low))
	root.add_child(side)
	side.set_anchors_preset(Control.PRESET_RIGHT_WIDE)
	side.offset_left = -edge - 380
	side.offset_right = -edge
	side.offset_top = 70
	side.offset_bottom = -10

	var kind := _class_button()
	root.add_child(kind)
	kind.set_anchors_preset(Control.PRESET_BOTTOM_LEFT)
	var mid := (edge + 196 + size.x - edge - 380) / 2.0
	kind.offset_left = mid - 145
	kind.offset_right = mid + 145
	kind.offset_top = -72
	kind.offset_bottom = -14
	_show(root)


## Badge, name and level, the way to the own page.
func _me() -> Button:
	var level := Bag.level_of(bag.p.xp) if bag.p else 1
	var name := bag.who if bag.who else Prefs.name if Prefs.name else tr("Player")
	var sub := "%s · %s" % [tr("Level {n}").format({n = level}), tr(Bag.title_of(level))] if bag.p else tr("Log in for levels")
	var b := Ui.button("", vault.profile, false, 62)
	Ui.tint(b, Ui.PANEL, Color.WHITE)
	b.custom_minimum_size.x = 84 + maxf(130.0, maxf(Ui.russo.get_string_size(name, HORIZONTAL_ALIGNMENT_LEFT, -1, 19).x, Ui.rubik.get_string_size(sub, HORIZONTAL_ALIGNMENT_LEFT, -1, 14).x))
	var mine := bag.badge()
	b.draw.connect(func() -> void:
		Ui.badge(b, Rect2(8, 7, 48, 48), Bag.rules.icons[mine[0]].id, Color(Bag.rules.colors[mine[1]]), Bag.place_of(level), level if bag.p else 0, _face)
		b.draw_string(Ui.russo, Vector2(70, 26), name, HORIZONTAL_ALIGNMENT_LEFT, -1, 19, Color.WHITE)
		b.draw_string(Ui.rubik, Vector2(70, 43), sub, HORIZONTAL_ALIGNMENT_LEFT, -1, 14, Color(Ui.PAPER, 0.85))
		if bag.p:
			var part: float = (bag.p.xp - Bag.xp_for(level)) / float(Bag.xp_for(level + 1) - Bag.xp_for(level))
			b.draw_rect(Rect2(70, 49, b.size.x - 84, 6), Color(0, 0, 0, 0.4))
			b.draw_rect(Rect2(70, 49, (b.size.x - 84) * part, 6), Ui.AMBER))
	return b


## One of the ways on the left, with a number of things that wait there.
func _way(icon: String, text: String, run: Callable, count: int, tall: float) -> Button:
	var b := Ui.button("", run, false, int(tall))
	Ui.tint(b, Ui.PANEL, Color.WHITE)
	b.draw.connect(func() -> void:
		var y := b.size.y / 2.0
		Ui.sign(b, icon, Vector2(30, y), 27, Ui.AMBER)
		b.draw_string(Ui.rubik, Vector2(56, y + 6), text, HORIZONTAL_ALIGNMENT_LEFT, b.size.x - (92 if count else 62), 17, Color.WHITE)
		if count:
			Ui.box(b, Rect2(b.size.x - 36, y - 12, 24, 24), Color("bb622c"))
			Ui.words(b, str(count), Rect2(b.size.x - 36, y - 8, 24, 20), 15, Color.WHITE))
	return b


## The class on the menu and in a room: icon, name, weapon.
func _class_button() -> Button:
	var c := rules.classes[Prefs.kind]
	var b := Ui.button("", _pick_class, false, 58)
	Ui.tint(b, Ui.PANEL, Color.WHITE)
	b.draw.connect(func() -> void:
		b.draw_rect(Rect2(0, 0, 4, b.size.y), Ui.AMBER)
		Ui.sign(b, "class%d" % c.num, Vector2(35, b.size.y / 2.0), 32, Ui.AMBER)
		b.draw_string(Ui.rubik, Vector2(64, 22), tr("Class"), HORIZONTAL_ALIGNMENT_LEFT, -1, 13, Color(Ui.PAPER, 0.8))
		b.draw_string(Ui.russo, Vector2(64, 44), tr(c.name), HORIZONTAL_ALIGNMENT_LEFT, -1, 20, Color.WHITE)
		Ui.gun(b, c.arms[clampi(Prefs.arm, 0, c.arms.size() - 1)], Rect2(b.size.x - 112, 5, 102, b.size.y - 10)))
	return b


## The panel on the right: against bots, or with friends.
func _play(low: bool) -> Control:
	var all := Ui.column(8 if low else 11)
	if net.there:
		all.add_child(Ui.seg(["Bots", "With friends"], int(_friends), func(n: int) -> void:
			_friends = n == 1
			why = ""
			front()))
	else:
		_friends = false
	if _friends:
		_door(all)
		return Ui.panel(all, 14 if low else 18)
	var sides := Ui.row(8)
	for n in 2:
		var on := Prefs.side == n
		var b := Ui.button("", func() -> void:
			Prefs.side = n
			Prefs.save()
			front()
			_dress(), false, 60)
		var ink: Color = [Color("bb622c"), Color("3f6f94")][n]
		Ui.tint(b, ink if on else ink.darkened(0.36), Color.WHITE, Ui.AMBER if on else Color.TRANSPARENT)
		b.draw.connect(func() -> void:
			var y := Ui.words(b, tr(["Raider", "Warden"][n]), Rect2(12, 9, b.size.x - 24, 24), 20, Color(1, 1, 1, 1.0 if on else 0.75), true, HORIZONTAL_ALIGNMENT_LEFT)
			Ui.words(b, tr(["Fast strike group", "Garrison of the island"][n]), Rect2(12, y + 2, b.size.x - 24, 16), 13, Color(1, 1, 1, 0.95 if on else 0.65), false, HORIZONTAL_ALIGNMENT_LEFT))
		sides.add_child(Menu._wide(b))
	all.add_child(sides)
	all.add_child(_map_box(Prefs.map, func(id: String) -> void:
		Prefs.map = id
		Prefs.save()
		front(), front))
	all.add_child(Ui.seg(["Easy", "Normal", "Hard"], Prefs.level, func(n: int) -> void:
		Prefs.level = n
		Prefs.save()
		front()))
	var go := Ui.button(tr("Play"), func() -> void: play.emit(), true, 62)
	go.add_theme_font_size_override("font_size", 28)
	all.add_child(go)
	return Ui.panel(all, 14 if low else 18)


func _map_of(id: String) -> Dictionary:
	for m: Dictionary in _maps:
		if m.id == id:
			return m
	return {id = ANY, name = "Random", blurb = "a different map every match"}


## The plan and name of the chosen map between two arrows. A tap on it shows all of them. `take` hears the map.
func _map_box(id: String, take: Callable, back_to: Callable, open := true) -> Control:
	var m := _map_of(id)
	var order := ["valley", ANY]
	for q: Dictionary in _maps:
		if not q.id in order:
			order.append(q.id)
	var box := PanelContainer.new()
	box.add_theme_stylebox_override("panel", Ui.plate(Ui.DARK, 4, 4))
	var row := Ui.row(0)
	box.add_child(row)
	var arrow := func(sign_of: String, by: int) -> void:
		var b := Ui.button("", func() -> void: take.call(order[posmod(order.find(m.id) + by, order.size())]), false, 66)
		b.custom_minimum_size.x = 44
		b.disabled = not open
		Ui.tint(b, Color(1, 1, 1, 0.0), Color.WHITE)
		b.draw.connect(func() -> void: Ui.sign(b, sign_of, b.size / 2.0, 24, Color(Ui.PAPER, 1.0 if open else 0.3)))
		row.add_child(b)
	arrow.call("left", -1)
	var mid := Ui.button("", func() -> void: _pick_map(m.id, take, back_to), false, 66)
	mid.disabled = not open
	Ui.tint(mid, Color(1, 1, 1, 0.0), Color.WHITE)
	var plan: Texture2D = load("res://baked/plan_%s.png" % m.id) if m.id != ANY else null
	mid.draw.connect(func() -> void:
		if plan:
			var k := 58.0 / maxf(plan.get_width(), plan.get_height())
			var at := plan.get_size() * k
			mid.draw_texture_rect(plan, Rect2(Vector2(33, mid.size.y / 2.0) - at / 2.0, at), false)
		else:
			Ui.words(mid, "?", Rect2(4, 12, 58, 40), 40, Ui.AMBER, true)
		mid.draw_string(Ui.rubik, Vector2(74, 21), tr(m.name), HORIZONTAL_ALIGNMENT_LEFT, mid.size.x - 74, 17, Color.WHITE)
		mid.draw_multiline_string(Ui.rubik, Vector2(74, 39), tr(m.blurb), HORIZONTAL_ALIGNMENT_LEFT, mid.size.x - 74, 13, 2, Color(Ui.PAPER, 0.8)))
	row.add_child(Menu._wide(mid))
	arrow.call("right", 1)
	return box


## All maps with a photo.
func _pick_map(chosen: String, take: Callable, back_to: Callable) -> void:
	var grid := GridContainer.new()
	grid.columns = 3
	grid.add_theme_constant_override("h_separation", 12)
	grid.add_theme_constant_override("v_separation", 12)
	for m: Dictionary in _maps + [_map_of(ANY)]:
		var on: bool = m.id == chosen
		var b := Ui.button("", func() -> void: take.call(m.id), false, 176)
		Ui.tint(b, Ui.CARD, Color.WHITE)
		b.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		var photo: Texture2D = load("res://baked/card_%s.webp" % m.id) if m.id != ANY else null
		b.draw.connect(func() -> void:
			if photo:
				var from := Vector2(photo.get_width(), photo.get_width() * b.size.y / b.size.x)
				b.draw_texture_rect_region(photo, Rect2(Vector2.ZERO, b.size), Rect2(Vector2(0, (photo.get_height() - from.y) * 0.45), from))
			else:
				Ui.words(b, "?", Rect2(0, 20, b.size.x, 80), 80, Ui.AMBER, true)
			b.draw_rect(Rect2(0, b.size.y - 58, b.size.x, 58), Color(0.075, 0.086, 0.06, 0.85))
			Ui.words(b, tr(m.name), Rect2(14, b.size.y - 50, b.size.x - 28, 24), 20, Ui.AMBER if on else Ui.PAPER, true, HORIZONTAL_ALIGNMENT_LEFT)
			Ui.words(b, tr(m.blurb), Rect2(14, b.size.y - 24, b.size.x - 28, 18), 14, Color(Ui.PAPER, 0.85), false, HORIZONTAL_ALIGNMENT_LEFT)
			if on:
				b.draw_rect(Rect2(Vector2(2, 2), b.size - Vector2(4, 4)), Ui.AMBER, false, 4.0))
		grid.add_child(b)
	_sheet(tr("Map"), grid, back_to)


# --- Classes and weapons ---


func _pick_class() -> void:
	var back_to := _room if net.busy() and not net.room.is_empty() else front
	var all := Ui.column(10)
	all.add_child(Ui.note(tr("Each class has its own skill and weapons. Five are free, the others cost match points for every life."), 16))
	all.add_child(Ui.label(tr("Main weapon"), 21, Ui.PAPER, true))
	var arms := Ui.row(8)
	var mine := rules.classes[Prefs.kind]
	for n in mine.arms.size():
		var w := rules.guns[mine.arms[n]]
		var on: bool = n == Prefs.arm
		var b := Ui.button("", _choose.bind(mine.num, n), false, 66)
		Ui.pick(b, on)
		b.draw.connect(func() -> void:
			Ui.gun(b, w.num, Rect2(8, 6, 96, b.size.y - 12))
			Ui.words(b, tr(w.name), Rect2(112, 10, b.size.x - 118, 22), 18, Ui.BLACK if on else Color.WHITE, true, HORIZONTAL_ALIGNMENT_LEFT)
			b.draw_multiline_string(Ui.rubik, Vector2(112, 44), tr(w.blurb), HORIZONTAL_ALIGNMENT_LEFT, b.size.x - 118, 13, 2, Color(Ui.BLACK if on else Ui.PAPER, 0.85)))
		arms.add_child(Menu._wide(b))
	all.add_child(arms)
	var free := GridContainer.new()
	free.columns = 5
	var paid := GridContainer.new()
	paid.columns = 4
	for g: GridContainer in [free, paid]:
		g.add_theme_constant_override("h_separation", 10)
	for c in rules.classes:
		(paid if c.price else free).add_child(_class_card(c, c.num == Prefs.kind))
	all.add_child(free)
	all.add_child(Ui.label(tr("For match points"), 21, Ui.PAPER, true))
	all.add_child(paid)
	_sheet(tr("Choose your class"), all, back_to, null, 0.0, "Done")


func _choose(kind: int, arm: int) -> void:
	Prefs.kind = kind
	Prefs.arm = arm
	Prefs.save()
	_dress()
	_pick_class()


## What a class can do, with its weapons.
func _class_card(c: Rules.Kind, on: bool) -> Button:
	var b := Ui.button("", _choose.bind(c.num, 0), false, 336)
	b.disabled = on or c.price > 0
	b.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	Ui.pick(b, on)
	if not on:
		b.add_theme_stylebox_override("disabled", Ui.plate(Ui.CARD, 4, 10))
	else:
		b.add_theme_stylebox_override("disabled", Ui.plate(Ui.PAPER, 4, 10, Ui.AMBER))
	var ink := Ui.BLACK if on else Ui.PAPER
	var mark := Ui.BLACK if on else Ui.AMBER
	b.draw.connect(func() -> void:
		var w := b.size.x - 24
		b.draw_rect(Rect2(0, 0, b.size.x, 4), Ui.AMBER if on else Color("8a6a24") if c.price else Ui.PLATE)
		Ui.sign(b, "class%d" % c.num, Vector2(28, 32), 30, mark)
		Ui.words(b, tr(c.name), Rect2(50, 20, w - 38 - (44 if c.price else 0), 24), 20, ink, true, HORIZONTAL_ALIGNMENT_LEFT)
		if c.price:
			Ui.star(b, Vector2(b.size.x - 44, 32), 18, Ui.AMBER)
			Ui.words(b, str(c.price), Rect2(b.size.x - 34, 21, 30, 24), 18, Ui.AMBER, true, HORIZONTAL_ALIGNMENT_LEFT)
		var lines := func(text: String, x: float, y: float, wide: float, size: int, most: int, color: Color) -> float:
			b.draw_multiline_string(Ui.rubik, Vector2(x, y + size), text, HORIZONTAL_ALIGNMENT_LEFT, wide, size, most, color)
			return y + minf(most * size * 1.2, Ui.rubik.get_multiline_string_size(text, HORIZONTAL_ALIGNMENT_LEFT, wide, size).y)
		var y: float = lines.call(tr(c.blurb), 12, 54, w, 14, 3, Color(ink, 0.95))
		if c.flaw:
			y = lines.call(tr(c.flaw), 12, y + 1, w, 13, 2, Color("ff9a7a"))
		y = maxf(y + 9, 108)
		var top := y
		y = lines.call(tr(c.skill.name), 50, y, w - 40, 15, 2, ink)
		y = lines.call(tr(c.skill.blurb), 50, y + 1, w - 40, 13, 4, Color(ink, 0.85))
		b.draw_rect(Rect2(12, top, 3, y - top), mark)
		Ui.sign(b, c.skill.id, Vector2(33, (top + y) / 2.0), 25, mark)
		var gun := rules.guns[c.arms[Prefs.arm if on and Prefs.arm < c.arms.size() else 0]]
		var box := Rect2(12, b.size.y - 138, w, 126)
		b.draw_rect(box, Color(0.125, 0.145, 0.106, 0.14) if on else Ui.DARK)
		Ui.gun(b, gun.num, Rect2(box.position + Vector2(8, 4), Vector2(w - 16, 66)))
		Ui.words(b, tr(gun.name), Rect2(box.position + Vector2(8, 71), Vector2(w - 16, 20)), 16, ink, true, HORIZONTAL_ALIGNMENT_LEFT)
		if c.second >= 0:
			Ui.gun(b, c.second, Rect2(box.position + Vector2(8, 96), Vector2(48, 26)))
			Ui.words(b, tr(rules.guns[c.second].name), Rect2(box.position + Vector2(62, 101), Vector2(w - 70, 18)), 13, Color(ink, 0.9), false, HORIZONTAL_ALIGNMENT_LEFT))
	return b


## Every weapon with its numbers, class by class.
func _arsenal() -> void:
	var all := Ui.column(10)
	all.add_child(Ui.note(tr("Every weapon belongs to a class. Classes with a price cost match points for one life."), 16))
	var bars := [["Damage", func(w: Rules.Gun) -> float: return w.dmg * w.pellets], ["Shots per second", func(w: Rules.Gun) -> float: return w.rate * (2.0 if w.ramp else 1.0)], ["Range", func(w: Rules.Gun) -> float: return w.reach], ["Magazine", func(w: Rules.Gun) -> float: return w.mag],
		["Recoil", func(w: Rules.Gun) -> float: return rad_to_deg(w.kick)], ["Spread, still", func(w: Rules.Gun) -> float: return rad_to_deg(w.spread) * 2.0], ["Spread, running", func(w: Rules.Gun) -> float: return rad_to_deg(w.spread * w.run) * 2.0]]
	var most := bars.map(func(q: Array) -> float: return rules.guns.reduce(func(m: float, w: Rules.Gun) -> float: return maxf(m, q[1].call(w)), 0.001))
	var add := func(n: int, note := "") -> void:
		var w := rules.guns[n]
		var melee := w.kind == Rules.MELEE
		var row := Ui.row(16)
		var pic := Ui.drawn(Vector2(210, 120), func(c: Control) -> void: Ui.gun(c, n, Rect2(Vector2.ZERO, c.size)))
		row.add_child(pic)
		var text := Ui.column(4)
		text.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		text.add_child(Ui.label(tr(w.name) + ("   " + note if note else ""), 21, Ui.BLACK, true))
		if w.about:
			var about := Ui.note(tr(w.about), 15)
			about.add_theme_color_override("font_color", Color(Ui.BLACK, 0.85))
			text.add_child(about)
		var stats := Ui.drawn(Vector2(0, (3 if melee else 7) * 20 + 22), func(c: Control) -> void:
			var y := 0.0
			for k in 3 if melee else 7:
				var v: float = bars[k][1].call(w)
				Ui.words(c, tr(bars[k][0]), Rect2(0, y, 142, 18), 14, Ui.BLACK, false, HORIZONTAL_ALIGNMENT_LEFT)
				c.draw_rect(Rect2(150, y + 6, c.size.x - 206, 7), Color("cdc6ae"))
				c.draw_rect(Rect2(150, y + 6, (c.size.x - 206) * maxf(0.03, v / most[k]), 7), Ui.PLATE)
				Ui.words(c, String.num(v, 1), Rect2(c.size.x - 52, y, 52, 18), 14, Ui.BLACK, false, HORIZONTAL_ALIGNMENT_RIGHT)
				y += 20.0
			Ui.words(c, tr("Spare ammo"), Rect2(0, y, 142, 18), 14, Ui.BLACK, false, HORIZONTAL_ALIGNMENT_LEFT)
			Ui.words(c, "–" if melee else str(w.mag * w.spare), Rect2(c.size.x - 52, y, 52, 18), 14, Ui.BLACK, false, HORIZONTAL_ALIGNMENT_RIGHT))
		text.add_child(stats)
		row.add_child(text)
		all.add_child(Ui.panel(row, 12, Ui.PAPER, false))
	for c in rules.classes:
		all.add_child(Ui.label(tr(c.name) + ("   ★ %d" % c.price if c.price else ""), 23, Ui.AMBER, true))
		all.add_child(Ui.note(tr(c.blurb) + "." + (" %s: %s." % [tr("Weakness"), tr(c.flaw)] if c.flaw else ""), 15))
		for n in c.arms:
			add.call(n)
		if c.second >= 0 and not c.price:
			add.call(c.second, "(%s)" % tr("Second weapon"))
	all.add_child(Ui.label(tr("Everybody carries"), 23, Ui.AMBER, true))
	for w in rules.guns:
		if w.kind == Rules.MELEE and not rules.classes.any(func(c: Rules.Kind) -> bool: return w.num in c.arms):
			add.call(w.num)
	_sheet(tr("Arsenal"), all, front, null, 800.0)


# --- Games with friends ---


func _online() -> void:
	if net.room.is_empty():
		_friends = true
		front()
	else:
		_room()


func _leave() -> void:
	net.leave()
	why = ""
	front()


## Opens a room or goes into one.
func _door(all: Container) -> void:
	if why:
		var l := Ui.note(tr(why), 16)
		l.add_theme_color_override("font_color", Color("ffb9a6"))
		all.add_child(l)
	if net.busy():
		all.add_child(Ui.label(tr("Connecting") + "…", 24, Ui.AMBER, true))
		all.add_child(Ui.button(tr("Back"), _leave, false, 50))
		return
	if not bag.who:
		all.add_child(Ui.label(tr("Your name"), 15))
		var name := Ui.field("Player", Prefs.name)
		name.text_changed.connect(func(v: String) -> void:
			Prefs.name = v.strip_edges()
			Prefs.save())
		all.add_child(name)
	all.add_child(Ui.button(tr("Create a room"), func() -> void: _enter(""), true, 60))
	var or_join := Ui.note(tr("Or enter a friend's code"), 15)
	or_join.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	all.add_child(or_join)
	var row := Ui.row(8)
	var code := Ui.field("Room code", "", 5)
	code.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	code.text_changed.connect(func(v: String) -> void:
		var at := code.caret_column
		code.text = v.to_upper()
		code.caret_column = at)
	var join := func(_t := "") -> void:
		if code.text.strip_edges().length() == 5:
			_enter(code.text.strip_edges())
		else:
			why = "Room codes have 5 letters."
			front()
	code.text_submitted.connect(join)
	row.add_child(code)
	row.add_child(Ui.button(tr("Join"), join, false, 48))
	all.add_child(row)


func _enter(code: String) -> void:
	why = ""
	net.enter(code)
	front()


## The room before a match: who plays on which side, and what the host has chosen.
func _room() -> void:
	why = ""
	var r := net.room
	var host := net.hosting()
	var all := Ui.column(10)
	var code := Ui.row(14)
	var big := Ui.column(0)
	big.add_child(Ui.label(tr("Room code"), 14, Color(Ui.PAPER, 0.8)))
	big.add_child(Ui.label(r.code, 38, Ui.AMBER, true))
	code.add_child(big)
	var copy := Ui.button(tr("Copy the code"), func() -> void:
		DisplayServer.clipboard_set(r.code)
		toast(tr("The code is copied")), false, 46)
	copy.size_flags_vertical = Control.SIZE_SHRINK_CENTER
	code.add_child(copy)
	var kind := Menu._wide(_class_button())
	kind.size_flags_vertical = Control.SIZE_SHRINK_CENTER
	code.add_child(kind)
	all.add_child(code)
	var sides := Ui.row(10)
	for side in 2:
		var mine: bool = r.players.any(func(p: Dictionary) -> bool: return p.id == r.you and int(p.squad) == side)
		var list := Ui.column(5)
		list.custom_minimum_size.y = 170
		var head := Ui.row(10)
		var title := Ui.label(tr("Raiders" if side == 0 else "Wardens"), 21, Color.WHITE, true)
		title.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		head.add_child(title)
		if not mine:
			var b := Ui.button(tr("Switch side"), func() -> void: net.say({t = "squad", squad = side}), false, 38)
			b.add_theme_font_size_override("font_size", 15)
			Ui.tint(b, Color(0, 0, 0, 0.3), Color.WHITE)
			head.add_child(b)
		list.add_child(head)
		for p: Dictionary in r.players:
			if int(p.squad) == side:
				list.add_child(_player(p, r))
		var box := Ui.panel(list, 12, [Color("a3562a"), Color("335b7a")][side], false)
		box.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		sides.add_child(box)
	all.add_child(sides)
	var map := int(r.map)
	var set_up := Ui.row(10)
	var place := _map_box(_maps[map].id if map >= 0 else ANY, func(id: String) -> void:
		net.say({t = "map", map = _maps.find(_map_of(id)) if id != ANY else -1})
		_room(), _room, host)
	place.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	set_up.add_child(place)
	var right := Ui.column(6)
	right.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	right.add_child(Ui.label(tr("Bot difficulty"), 14, Color(Ui.PAPER, 0.8)))
	right.add_child(Ui.seg(["Easy", "Normal", "Hard"], int(r.level), func(n: int) -> void:
		if host:
			net.say({t = "bots", level = n})))
	set_up.add_child(right)
	all.add_child(set_up)
	var go := Ui.button(tr("Start game" if host else "Waiting for the host"), func() -> void: net.say({t = "start"}), true, 60)
	go.disabled = not host
	all.add_child(go)
	all.add_child(Ui.note(tr("Bots fill the empty spots, eight on each side."), 15))
	_sheet(tr("With friends"), all, _leave, null, 860.0, "Leave")


func _player(p: Dictionary, r: Dictionary) -> Control:
	var b: Array = p.person.badge if p.get("person") else p.get("badge", [0, 0])
	var level := int(p.person.level) if p.get("person") else 0
	var row := Ui.row(11)
	row.add_child(Ui.badge_box(32, Bag.rules.icons[clampi(int(b[0]), 0, 15)].id, Color(Bag.rules.colors[clampi(int(b[1]), 0, 7)]), Bag.place_of(maxi(1, level)), level, _face if p.id == r.you else null))
	var l := Ui.label(p.name + (" (%s)" % tr("host") if p.id == r.host else ""), 18, Ui.AMBER if p.id == r.you else Color.WHITE if p.on else Color(1, 1, 1, 0.4))
	l.clip_text = true
	l.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	row.add_child(l)
	var box := Ui.panel(row, 5, Color(0, 0, 0, 0.2), false)
	return box


# --- Settings and help ---


func _settings() -> void:
	var s := Settings.new(meter)
	s.changed = _settings
	_sheet(tr("Settings"), s, front, null, 760.0)


const HELP := [
	["What is the fight about?", ["Nobody owns the island of Saltwick, and both sides want it. Whoever holds the harbour, the fuel depot and the mountain posts controls the strait.", "It is all an exercise. Whoever is knocked out is back in the fight a few seconds later."]],
]


func _help() -> void:
	var all := Ui.column(10)
	for q: Array in HELP:
		all.add_child(Ui.label(tr(q[0]), 21, Ui.AMBER, true))
		for text: String in q[1]:
			all.add_child(Ui.note(tr(text), 17))
	for q: Array in [["Skills", rules.skills], ["Grenades", rules.nades]]:
		all.add_child(Ui.label(tr(q[0]), 21, Ui.AMBER, true))
		for n in q[1].size():
			var row := Ui.row(14)
			var icon := Menu._sign(q[1][n].id if q[0] == "Skills" else "nade%d" % n, 32)
			icon.modulate = Ui.AMBER
			row.add_child(icon)
			var l := Ui.note("%s: %s." % [tr(q[1][n].name), tr(q[1][n].blurb)], 17)
			l.size_flags_horizontal = Control.SIZE_EXPAND_FILL
			row.add_child(l)
			all.add_child(row)
	_sheet(tr("How to play"), all, front, null, 760.0)


func _notification(what: int) -> void:
	if what != NOTIFICATION_WM_GO_BACK_REQUEST:
		return
	if _over:
		drop()
	elif net.busy():
		_leave()
	elif _inside:
		front()
	else:
		get_tree().quit()
