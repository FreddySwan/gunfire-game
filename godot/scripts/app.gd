class_name App extends Node
## The whole game: loads what everything shares once, then goes back and forth between the main menu and matches.

var kit: Soldier.Kit
var rules: Rules
var meter: Meter
var music := Music.new()
var _now: Node
var _cover := CanvasLayer.new()
var _text: Label


func _ready() -> void:
	Prefs.read()
	Ui.start()
	TranslationServer.set_locale(Prefs.lang)
	Ui.fit(get_window())
	get_window().size_changed.connect(func() -> void: Ui.fit(get_window()))
	_cover.layer = 50
	add_child(_cover)
	var back := ColorRect.new()
	back.color = Color(0.078, 0.094, 0.066)
	_cover.add_child(Ui.full(back))
	_text = Ui.label("", 28)
	_text.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	_text.vertical_alignment = VERTICAL_ALIGNMENT_CENTER
	_cover.add_child(Ui.full(_text))
	await _wait(tr("Loading") + "…")
	var began := Time.get_ticks_msec()
	var p := Pack.new("res://baked/men.bin")
	kit = Soldier.Kit.new(p, load("res://baked/surfaces.png"))
	rules = Rules.new(p.head)
	p.close()
	await Thumbs.make(self, kit)
	meter = Meter.new(get_viewport(), OS.has_feature("mobile") or OS.has_feature("web_ios") or OS.has_feature("web_android"))
	meter.choose(Prefs.sharp)
	add_child(music)
	print("ready after ", Time.get_ticks_msec() - began, " ms")
	for a in OS.get_cmdline_user_args():
		if a.begins_with("--map="):
			Prefs.map = a.trim_prefix("--map=")
			fight()
			return
	home()


## Shows a line of text and waits until it is on the screen.
func _wait(text: String) -> void:
	_text.text = text
	_cover.visible = true
	for k in 3:
		await get_tree().process_frame


func _put(node: Node) -> void:
	if _now:
		_now.queue_free()
		await get_tree().process_frame
	_now = node
	add_child(node)
	for k in 2:
		await get_tree().process_frame
	_cover.visible = false


func home() -> void:
	Input.emulate_mouse_from_touch = true
	Input.mouse_mode = Input.MOUSE_MODE_VISIBLE
	music.turn("menu")
	var h := Home.new(kit, rules, meter)
	h.play.connect(fight)
	_put(h)


func fight() -> void:
	await _wait("%s\n%s…" % [tr(_name(Prefs.map)), tr("Loading")])
	if not await _fetch(Prefs.map):
		await _wait(tr("The map could not be loaded. Check the connection"))
		await get_tree().create_timer(2.5).timeout
		home()
		_cover.visible = false
		return
	var g := Game.new(Prefs.map, kit, rules, music, meter)
	g.left.connect(home)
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
