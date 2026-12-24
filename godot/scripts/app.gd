class_name App extends Node
## The whole game: loads what everything shares once, then goes back and forth between the main menu and matches.

var kit: Soldier.Kit
var rules: Rules
var meter: Meter
var music := Music.new()
var sounds := Sounds.new()
var net := Net.new()
var bag: Bag
var _now: Node
var _cover := CanvasLayer.new()
var _text: Label
var _photo := TextureRect.new()
var _line := Control.new()
var _part := 0.0
var _loads := false


func _ready() -> void:
	Prefs.read()
	Ui.start()
	TranslationServer.set_locale(Prefs.lang)
	Ui.fit(get_window())
	get_window().size_changed.connect(func() -> void: Ui.fit(get_window()))
	_cover.layer = 50
	add_child(_cover)
	_curtain()
	await _wait(tr("Loading") + "…")
	var began := Time.get_ticks_msec()
	var p := Pack.new("res://baked/men.bin")
	kit = Soldier.Kit.new(p, load("res://baked/surfaces.png"))
	rules = Rules.new(p.head)
	p.close()
	_come(0.7)
	await Thumbs.make(self, kit)
	_come(1.0)
	meter = Meter.new(get_viewport(), OS.has_feature("mobile") or OS.has_feature("web_ios") or OS.has_feature("web_android"))
	meter.choose(Prefs.sharp)
	add_child(music)
	add_child(sounds)
	# Every button clicks
	get_tree().node_added.connect(func(n: Node) -> void:
		if n is BaseButton:
			n.pressed.connect(sounds.own.bind("click")))
	add_child(net)
	bag = Bag.new(kit.items)
	add_child(bag)
	net.lobby.connect(_lobby)
	net.started.connect(_go)
	net.failed.connect(func(why: String) -> void: home(why))
	print("ready after ", Time.get_ticks_msec() - began, " ms")
	for a in OS.get_cmdline_user_args():
		if a.begins_with("--map="):
			Prefs.map = a.trim_prefix("--map=")
			fight()
			return
	home()


## What is seen while something loads: the logo, a photo of the map, a line of text and how far it has come.
func _curtain() -> void:
	var back := ColorRect.new()
	back.color = Color("14170f")
	_cover.add_child(Ui.full(back))
	_photo.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
	_photo.stretch_mode = TextureRect.STRETCH_KEEP_ASPECT_COVERED
	_photo.modulate = Color(0.42, 0.42, 0.4)
	_cover.add_child(Ui.full(_photo))
	var all := Ui.column(20)
	all.alignment = BoxContainer.ALIGNMENT_CENTER
	var logo := TextureRect.new()
	logo.texture = Ui.logo
	logo.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
	logo.stretch_mode = TextureRect.STRETCH_KEEP_ASPECT_CENTERED
	logo.texture_filter = CanvasItem.TEXTURE_FILTER_LINEAR_WITH_MIPMAPS
	logo.custom_minimum_size.y = 96
	all.add_child(logo)
	_text = Ui.label("", 24, Ui.PAPER, true)
	_text.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	all.add_child(_text)
	_line.custom_minimum_size = Vector2(320, 5)
	_line.size_flags_horizontal = Control.SIZE_SHRINK_CENTER
	_line.draw.connect(func() -> void:
		_line.draw_rect(Rect2(Vector2.ZERO, _line.size), Color(Ui.PAPER, 0.16))
		_line.draw_rect(Rect2(0, 0, _line.size.x * _part, _line.size.y), Ui.AMBER))
	all.add_child(_line)
	_cover.add_child(Ui.full(all))


func _come(part: float) -> void:
	_part = part
	_line.queue_redraw()


## Shows a line of text and waits until it is on the screen.
func _wait(text: String) -> void:
	_text.text = text
	_cover.visible = true
	for k in 3:
		await get_tree().process_frame


func _put(node: Node) -> void:
	if _now:
		_now.queue_free()
		_now = null
		await get_tree().process_frame
	_now = node
	add_child(node)
	for k in 2:
		await get_tree().process_frame
	_cover.visible = false


## The main menu, or the room when there is one. `why` tells what went wrong.
func home(why := "") -> void:
	Input.emulate_mouse_from_touch = true
	Input.mouse_mode = Input.MOUSE_MODE_VISIBLE
	music.turn("menu")
	var h := Home.new(kit, rules, meter, net, bag)
	h.why = why
	h.play.connect(fight)
	_put(h)


## Something changed in the room. A new round starts there.
func _lobby() -> void:
	if net.busy() and not net.room.playing and (_now is Game or _loads):
		home()


## A match has started on the server, or somebody took a seat or left it.
func _go() -> void:
	var id: String = JSON.parse_string(FileAccess.get_file_as_string("res://baked/maps.json"))[int(net.go.map)].id
	if not _loads and not (_now is Game and _now.net and _now.map() == id):
		fight(id, net)


func fight(id := Prefs.map, online: Net = null) -> void:
	_loads = true
	if id == Home.ANY:
		id = JSON.parse_string(FileAccess.get_file_as_string("res://baked/maps.json")).pick_random().id
	_photo.texture = load("res://baked/card_%s.webp" % id)
	_come(0.0)
	await _wait("%s\n%s…" % [tr(_name(id)), tr("Loading")])
	var got := await _fetch(id)
	_loads = false
	_come(1.0)
	# Somebody may have ended it in the meantime
	if online and got and online.go.is_empty():
		if not _now is Home:
			home()
		return
	if not got:
		await _wait(tr("The map could not be loaded. Check the connection"))
		await get_tree().create_timer(2.5).timeout
		net.leave()
		home()
		_cover.visible = false
		return
	var g := Game.new(id, kit, rules, music, meter, online)
	g.bag = bag
	g.left.connect(func() -> void:
		net.leave()
		home())
	_put(g)


## In a browser the maps lie next to the game and are loaded once somebody wants to play there.
func _fetch(id: String) -> bool:
	if FileAccess.file_exists("res://baked/%s.bin" % id):
		return true
	var ask := HTTPRequest.new()
	add_child(ask)
	if ask.request(str(JavaScriptBridge.eval("new URL('map-%s.bin', document.baseURI).href" % id))) != OK:
		ask.queue_free()
		return false
	var done := [false, 0, 0]
	ask.request_completed.connect(func(result: int, code: int, _h: PackedStringArray, body: PackedByteArray) -> void:
		Pack.given = body
		done[0] = true
		done[1] = result
		done[2] = code)
	while not done[0]:
		var all := ask.get_body_size()
		if all > 0:
			_come(float(ask.get_downloaded_bytes()) / all)
			_text.text = "%s\n%s… %d%%" % [tr(_name(id)), tr("Loading"), ask.get_downloaded_bytes() * 100 / all]
		await get_tree().process_frame
	ask.queue_free()
	if done[1] != HTTPRequest.RESULT_SUCCESS or done[2] != 200:
		print("map ", id, ": result ", done[1], ", answer ", done[2])
		return false
	return true


static func _name(id: String) -> String:
	for m: Dictionary in JSON.parse_string(FileAccess.get_file_as_string("res://baked/maps.json")):
		if m.id == id:
			return m.name
	return id
