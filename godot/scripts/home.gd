class_name Home extends Node3D
## The main menu: a fighter of the chosen class in front of the sky, the way into a match, and everything around it.

signal play

const YAW := 2.75

var kit: Soldier.Kit
var rules: Rules
var meter: Meter
var net: Net
var bag: Bag
var vault: Vault
## What went wrong with the connection.
var why := ""
var _fighter: Fighter
var _soldier: Soldier
var _t := 0.0
var _back := TextureRect.new()
var _flat := CanvasLayer.new()
var _page: Control
## A page behind the first one is open.
var _inside := false
var _maps: Array = JSON.parse_string(FileAccess.get_file_as_string("res://baked/maps.json"))


func _init(k: Soldier.Kit, r: Rules, m: Meter, n: Net, b: Bag) -> void:
	kit = k
	net = n
	bag = b
	rules = r
	meter = m


func _ready() -> void:
	var white := Image.create_empty(4, 4, false, Image.FORMAT_RGB8)
	var shade := ImageTexture.create_from_image(white)
	RenderingServer.global_shader_parameter_set("shade_map", shade)
	set_meta("shade", shade)
	RenderingServer.global_shader_parameter_set("sun_dir", Vector3(0.45, 0.62, 0.64).normalized())
	RenderingServer.global_shader_parameter_set("sun_light", Vector3(2.6, 2.1, 1.55))
	RenderingServer.global_shader_parameter_set("haze_range", Vector2(500, 5000))
	RenderingServer.global_shader_parameter_set("sky_light", Vector4(1.3, 1.25, 1.2, 1.3))
	# A photo of the chosen map stands behind the fighter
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
	var cam := Camera3D.new()
	cam.fov = 27.0
	cam.near = 0.1
	cam.position = Vector3(-0.85, 1.22, 4.3)
	add_child(cam)
	add_child(_flat)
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


func _dress() -> void:
	if _soldier:
		_soldier.queue_free()
	_fighter = Fighter.new()
	_fighter.id = Prefs.kind
	_fighter.squad = Prefs.side
	_fighter.kind = rules.classes[Prefs.kind]
	var arm := Fighter.Arm.new()
	arm.w = rules.guns[_fighter.kind.arms[clampi(Prefs.arm, 0, _fighter.kind.arms.size() - 1)]]
	_fighter.hand = arm
	_soldier = Soldier.new(kit, _fighter, bag.gear())
	add_child(_soldier)


func _process(dt: float) -> void:
	_t += dt
	_soldier.update(Vector3.ZERO, YAW + sin(_t * 0.4) * 0.16, 0.0, dt, true, 3.0)


# --- Pages ---


func _show(c: Control) -> void:
	if _page:
		_page.queue_free()
	_page = c
	_flat.add_child(c)


func _margin(c: Control, width := 0.0) -> Control:
	var m := MarginContainer.new()
	Ui.full(m)
	var edge := 26.0 + Ui.inset(get_viewport())
	m.add_theme_constant_override("margin_left", roundi(edge))
	m.add_theme_constant_override("margin_right", roundi(edge if width <= 0.0 else maxf(edge, get_viewport().get_visible_rect().size.x - edge - width)))
	for k: String in ["top", "bottom"]:
		m.add_theme_constant_override("margin_" + k, 18)
	m.add_child(c)
	return m


## A page with a dark back, a heading and a way back.
func _sheet(title: String, inside: Control, back_to := front, beside: Control = null) -> void:
	var root := Control.new()
	Ui.full(root)
	var back := ColorRect.new()
	back.color = Color(0.05, 0.06, 0.04, 0.86)
	root.add_child(Ui.full(back))
	var all := Ui.column(12)
	var top := Ui.row(16)
	top.add_child(Ui.button("‹  " + tr("Back"), back_to, false, 48))
	var head := Ui.label(title, 30, Ui.PAPER, true)
	head.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	top.add_child(head)
	if beside:
		top.add_child(beside)
	all.add_child(top)
	all.add_child(Ui.scroll(inside))
	root.add_child(_margin(all))
	_show(root)
	_inside = true


func front() -> void:
	_inside = false
	_back.texture = load("res://baked/card_%s.webp" % Prefs.map)
	var root := Control.new()
	Ui.full(root)
	root.mouse_filter = Control.MOUSE_FILTER_IGNORE
	var shade := TextureRect.new()
	var g := GradientTexture2D.new()
	g.gradient = Gradient.new()
	g.gradient.set_color(0, Color(0.05, 0.06, 0.04, 0.9))
	g.gradient.set_color(1, Color(0.05, 0.06, 0.04, 0.0))
	g.fill_to = Vector2(0.72, 0)
	shade.texture = g
	shade.mouse_filter = Control.MOUSE_FILTER_IGNORE
	root.add_child(Ui.full(shade))

	var all := Ui.column(10)
	all.add_child(Ui.label("GUNFIRE", 50, Ui.PAPER, true))
	var name := LineEdit.new()
	name.placeholder_text = tr("Your name")
	name.text = Prefs.name
	name.max_length = 14
	name.custom_minimum_size.y = 48
	name.add_theme_font_override("font", Ui.rubik)
	name.add_theme_font_size_override("font_size", 20)
	name.add_theme_stylebox_override("normal", Ui.plate(Ui.PLATE))
	name.text_changed.connect(func(v: String) -> void:
		Prefs.name = v.strip_edges()
		Prefs.save())
	all.add_child(name)

	var kind := rules.classes[Prefs.kind]
	var go := Ui.button(tr("Play against bots"), func() -> void: play.emit(), true, 70)
	go.add_theme_font_override("font", Ui.russo)
	go.add_theme_font_size_override("font_size", 26)
	all.add_child(go)
	if net.there:
		all.add_child(Ui.button(tr("With friends"), _online, false, 54))
	var map: Dictionary = _map()
	all.add_child(_field("Map", tr(map.name), func() -> void: _pick_map(Prefs.map, _take_map, front)))
	all.add_child(_field("Class", tr(kind.name), _pick_class))
	var two := Ui.row(10)
	two.add_child(Menu._wide(_field("Bots", tr(["Easy", "Normal", "Hard"][Prefs.level]), func() -> void:
		Prefs.level = (Prefs.level + 1) % 3
		Prefs.save()
		front())))
	two.add_child(Menu._wide(_field("Side", tr("Raiders" if Prefs.side == 0 else "Wardens"), func() -> void:
		Prefs.side = 1 - Prefs.side
		Prefs.save()
		_dress()
		front())))
	all.add_child(two)
	var more := Ui.row(10)
	more.add_child(Menu._wide(Ui.button(tr("Settings"), _settings, false, 52)))
	more.add_child(Menu._wide(Ui.button(tr("How to play"), _help, false, 52)))
	all.add_child(more)
	root.add_child(_margin(Ui.scroll(all), 470.0))
	_corner(root)
	_show(root)


## The account, and what belongs to it, on the right.
func _corner(root: Control) -> void:
	var edge := 26.0 + Ui.inset(get_viewport())
	# Accounts live on the server, so without one there is nothing to show
	if not bag.known and not net.there:
		return
	var side := Ui.column(10)
	side.set_anchors_preset(Control.PRESET_TOP_RIGHT)
	side.grow_horizontal = Control.GROW_DIRECTION_BEGIN
	side.offset_left = -edge - 230
	side.offset_right = -edge
	side.offset_top = 18
	if bag.p:
		side.add_child(_field(bag.who, tr("Level {n}").format({n = Bag.level_of(bag.p.xp)}), vault.profile))
	else:
		side.add_child(Ui.button(tr("Log in"), vault.account, false, 52))
	var left := bag.missions_left() if bag.p else 0
	for q: Array in [["Inventory", vault.inventory], ["Shop", vault.shop], ["Progress", vault.progress]]:
		side.add_child(Ui.button(tr(q[0]) + (" (%d)" % left if q[0] == "Progress" and left else ""), q[1], false, 52))
	root.add_child(side)


func _map() -> Dictionary:
	for m: Dictionary in _maps:
		if m.id == Prefs.map:
			return m
	return _maps[0]


## A small heading and what is chosen below it.
func _field(title: String, value: String, run: Callable) -> Button:
	var b := Ui.button("", run, false, 62)
	b.draw.connect(func() -> void:
		b.draw_string(Ui.rubik, Vector2(16, 23), tr(title), HORIZONTAL_ALIGNMENT_LEFT, -1, 14, Color(Ui.PAPER, 0.65))
		b.draw_string(Ui.rubik, Vector2(16, 48), value, HORIZONTAL_ALIGNMENT_LEFT, b.size.x - 40, 21, Ui.PAPER)
		b.draw_string(Ui.rubik, Vector2(b.size.x - 26, 42), "›", HORIZONTAL_ALIGNMENT_LEFT, -1, 28, Ui.AMBER))
	return b


func _take_map(n: int) -> void:
	Prefs.map = _maps[n].id
	Prefs.save()
	front()


## All maps with a photo. `take` hears the number of the chosen one.
func _pick_map(chosen: String, take: Callable, back_to: Callable) -> void:
	var grid := GridContainer.new()
	grid.columns = 3
	grid.add_theme_constant_override("h_separation", 12)
	grid.add_theme_constant_override("v_separation", 12)
	for n in _maps.size():
		var m: Dictionary = _maps[n]
		var on: bool = m.id == chosen
		var b := Ui.button("", func() -> void: take.call(n), false, 190)
		b.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		var photo: Texture2D = load("res://baked/card_%s.webp" % m.id)
		b.draw.connect(func() -> void:
			var from := Vector2(photo.get_width(), photo.get_width() * b.size.y / b.size.x)
			b.draw_texture_rect_region(photo, Rect2(Vector2(4, 4), b.size - Vector2(8, 8)), Rect2(Vector2(0, (photo.get_height() - from.y) * 0.45), from))
			b.draw_rect(Rect2(4, b.size.y - 62, b.size.x - 8, 58), Color(0.05, 0.06, 0.04, 0.8))
			b.draw_string(Ui.russo, Vector2(16, b.size.y - 34), tr(m.name), HORIZONTAL_ALIGNMENT_LEFT, b.size.x - 32, 21, Ui.AMBER if on else Ui.PAPER)
			b.draw_string(Ui.rubik, Vector2(16, b.size.y - 13), "%s · %d×%d %s" % [tr("{n} points on the map").format({n = int(m.points)}), m.w * 2, m.h * 2, tr("m")], HORIZONTAL_ALIGNMENT_LEFT, b.size.x - 32, 14, Color(Ui.PAPER, 0.8))
			if on:
				b.draw_rect(Rect2(Vector2(2, 2), b.size - Vector2(4, 4)), Ui.AMBER, false, 4.0))
		grid.add_child(b)
	_sheet(tr("Map"), grid, back_to)


func _pick_class() -> void:
	var all := Ui.column(10)
	for c in rules.classes:
		var panel := PanelContainer.new()
		panel.add_theme_stylebox_override("panel", Ui.plate(Color(0.2, 0.17, 0.09, 0.92) if c.price else Ui.PLATE, 8, 14, Ui.AMBER if c.num == Prefs.kind else Color.TRANSPARENT))
		var row := Ui.row(18)
		panel.add_child(row)
		row.add_child(Menu._sign("class%d" % c.num, 54))
		var text := Ui.column(3)
		text.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		text.add_child(Ui.label(tr(c.name) + ("   %s" % tr("cost {n}").format({n = c.price}) if c.price else ""), 22, Ui.AMBER if c.price else Ui.PAPER, true))
		text.add_child(Ui.note("%s. %s: %s." % [tr(c.blurb), tr(c.skill.name), tr(c.skill.blurb)] + (" %s: %s." % [tr("Weakness"), tr(c.flaw)] if c.flaw else "")))
		row.add_child(text)
		var arms := Ui.row(8)
		arms.custom_minimum_size.x = c.arms.size() * 124
		for n in c.arms.size():
			var b := Deploy.arm(rules.guns[c.arms[n]], c.num == Prefs.kind and n == Prefs.arm)
			b.disabled = c.price > 0
			b.pressed.connect(func() -> void:
				Prefs.kind = c.num
				Prefs.arm = n
				Prefs.save()
				_dress()
				front())
			arms.add_child(b)
		row.add_child(arms)
		all.add_child(panel)
	_sheet(tr("Choose your class"), all)


# --- Games with friends ---


func _online() -> void:
	if net.room.is_empty():
		_door()
	else:
		_room()


func _leave() -> void:
	net.leave()
	why = ""
	front()


## Opens a room or goes into one.
func _door() -> void:
	var all := Ui.column(16)
	if why:
		all.add_child(Ui.note(tr(why), 20))
	if net.busy():
		all.add_child(Ui.label(tr("Connecting") + "…", 26, Ui.AMBER))
		_sheet(tr("With friends"), all, _leave)
		return
	all.add_child(Ui.note(tr("Create a room and send its code to your friends. Bots take the empty places."), 18))
	all.add_child(Ui.button(tr("Create a room"), func() -> void: _enter(""), true, 70))
	all.add_child(Ui.note(tr("Or enter a friend's code"), 18))
	var row := Ui.row(12)
	var code := LineEdit.new()
	code.placeholder_text = tr("Room code")
	code.max_length = 5
	code.custom_minimum_size = Vector2(260, 62)
	code.add_theme_font_override("font", Ui.russo)
	code.add_theme_font_size_override("font_size", 28)
	code.add_theme_stylebox_override("normal", Ui.plate(Ui.PLATE))
	code.text_changed.connect(func(v: String) -> void:
		var at := code.caret_column
		code.text = v.to_upper()
		code.caret_column = at)
	var join := func(_t := "") -> void:
		if code.text.strip_edges().length() == 5:
			_enter(code.text.strip_edges())
		else:
			why = "Room codes have 5 letters."
			_door()
	code.text_submitted.connect(join)
	row.add_child(code)
	row.add_child(Ui.button(tr("Join"), join, false, 62))
	all.add_child(row)
	_sheet(tr("With friends"), all, _leave)


func _enter(code: String) -> void:
	why = ""
	net.enter(code)
	_door()


## The room before a match: who plays on which side, and what the host has chosen.
func _room() -> void:
	why = ""
	var r := net.room
	var host := net.hosting()
	var all := Ui.column(12)
	var top := Ui.row(12)
	var map := int(r.map)
	var name: String = tr("Random") if map < 0 else tr(_maps[map].name)
	if map >= 0:
		_back.texture = load("res://baked/card_%s.webp" % _maps[map].id)
	var take := func(n: int) -> void:
		net.say({t = "map", map = n})
		_room()
	for b: Button in [_field("Map", name, func() -> void: _pick_map(_maps[map].id if map >= 0 else "", take, _room)),
			_field("Bots", tr(["Easy", "Normal", "Hard"][int(r.level)]), func() -> void: net.say({t = "bots", level = (int(r.level) + 1) % 3}))]:
		b.disabled = not host
		top.add_child(Menu._wide(b))
	all.add_child(top)
	var sides := Ui.row(12)
	for side in 2:
		var panel := PanelContainer.new()
		var mine: bool = r.players.any(func(p: Dictionary) -> bool: return p.id == r.you and int(p.squad) == side)
		panel.add_theme_stylebox_override("panel", Ui.plate(Ui.INK, 8, 14, Ui.SIDES[side] if mine else Color.TRANSPARENT))
		panel.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		var list := Ui.column(6)
		list.custom_minimum_size.y = 190
		panel.add_child(list)
		var head := Ui.row(10)
		var title := Ui.label(tr("Raiders" if side == 0 else "Wardens"), 23, Ui.SIDES[side].lightened(0.3), true)
		title.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		head.add_child(title)
		if not mine:
			head.add_child(Ui.button(tr("Switch side"), func() -> void: net.say({t = "squad", squad = side}), false, 44))
		list.add_child(head)
		for p: Dictionary in r.players:
			if int(p.squad) == side:
				var l := Ui.label(p.name + (" (%s)" % tr("host") if p.id == r.host else ""), 20, Ui.AMBER if p.id == r.you else Ui.PAPER if p.on else Color(Ui.PAPER, 0.4))
				l.clip_text = true
				list.add_child(l)
		sides.add_child(panel)
	all.add_child(sides)
	var go := Ui.button(tr("Start game" if host else "Waiting for the host"), func() -> void: net.say({t = "start"}), true, 66)
	go.disabled = not host
	all.add_child(go)
	all.add_child(Ui.note(tr("Bots fill the empty spots, eight on each side."), 16))
	var copy := Ui.button(tr("Copy the code"), func() -> void: DisplayServer.clipboard_set(r.code), false, 48)
	_sheet("%s: %s" % [tr("Room code"), r.code], all, _leave, copy)


func _settings() -> void:
	var s := Settings.new(meter)
	s.changed = _settings
	_sheet(tr("Settings"), s)


const HELP := [
	["What is the fight about?", ["Nobody owns the island of Saltwick, and both sides want it. Whoever holds the harbour, the fuel depot and the mountain posts controls the strait.", "It is all an exercise. Whoever is knocked out is back in the fight a few seconds later."]],
]


func _help() -> void:
	var all := Ui.column(12)
	for q: Array in HELP:
		all.add_child(Ui.label(tr(q[0]), 23, Ui.AMBER, true))
		for text: String in q[1]:
			all.add_child(Ui.note(tr(text), 18))
	for q: Array in [["Skills", rules.skills], ["Grenades", rules.nades]]:
		all.add_child(Ui.label(tr(q[0]), 23, Ui.AMBER, true))
		for n in q[1].size():
			var row := Ui.row(14)
			row.add_child(Menu._sign(q[1][n].id if q[0] == "Skills" else "nade%d" % n, 34))
			var l := Ui.note("%s: %s." % [tr(q[1][n].name), tr(q[1][n].blurb)], 18)
			l.size_flags_horizontal = Control.SIZE_EXPAND_FILL
			row.add_child(l)
			all.add_child(row)
	_sheet(tr("How to play"), all)


func _notification(what: int) -> void:
	if what == NOTIFICATION_WM_GO_BACK_REQUEST and net.busy():
		_leave()
	elif what == NOTIFICATION_WM_GO_BACK_REQUEST:
		get_tree().quit()
