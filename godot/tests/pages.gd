extends SceneTree
## Pictures of the pages of the menu with a made up account, without a server:
## godot --path godot -s res://tests/pages.gd -- /tmp/pages front shop gun --size=1220x570 --lang=en
## Without names of pages it goes through all of them.


func _initialize() -> void:
	_run()


func _arg(name: String, other: String) -> String:
	for a in OS.get_cmdline_user_args():
		if a.begins_with("--%s=" % name):
			return a.split("=")[1]
	return other


func _run() -> void:
	await process_frame
	Prefs.lang = _arg("lang", "uk")
	Prefs.kind = int(_arg("kind", "0"))
	Prefs.side = int(_arg("side", "0"))
	Prefs.map = "valley"
	var size := _arg("size", "1280x720").split_floats("x")
	root.size = Vector2i(int(size[0]), int(size[1]))
	root.content_scale_size = root.size
	Ui.start()
	TranslationServer.set_locale(Prefs.lang)
	var p := Pack.new("res://baked/men.bin")
	var kit := Soldier.Kit.new(p, load("res://baked/surfaces.png"))
	var rules := Rules.new(p.head)
	p.close()
	await Thumbs.make(root, kit)
	var bag := Bag.new(kit.items)
	var gear := []
	gear.resize(3 + rules.guns.size())
	var items := {}
	for n in range(0, kit.items.size(), 4):
		items[kit.items[n].id] = 1 + n % 3 / 2
	bag.who = "Kartoplya"
	bag.known = true
	bag.p = {xp = 4300.0, coins = 1240, cases = [2, 0, 1], items = items, gear = gear, badge = [5, 1], mastery = [700, 120, 0, 9000, 300], daily = {day = bag.day, have = [3, 4, 0]}, played = 31, won = 17, ko = 240, out = 151, best = 16, goals = 38, row = 2, bestRow = 6, recent = [[1, 12, 5], [0, 4, 9], [1, 16, 7]]}
	var net := Net.new()
	var h := Home.new(kit, rules, Meter.new(root, false), net, bag)
	root.add_child(h)
	var of := func(kind: String) -> int: return range(kit.items.size()).filter(func(n: int) -> bool: return kit.items[n].kind == kind)[int(_arg("n", "3"))]
	var pages := {
		front = h.front, friends = func() -> void:
			h._friends = true
			h.front(),
		map = func() -> void: h._pick_map("valley", Callable(), h.front), cls = h._pick_class, arsenal = h._arsenal, settings = h._settings, help = h._help,
		profile = h.vault.profile, progress = h.vault.progress, inventory = h.vault.inventory, shop = h.vault.shop, account = func() -> void:
			bag.who = ""
			h.vault.account()
			bag.who = "Kartoplya",
		case = func() -> void: h.vault.open_case(0, h.front), won = func() -> void: h.vault._won(0, of.call("gun"), h.front),
		gun = func() -> void: h.vault._detail(of.call("gun"), "buy"), hat = func() -> void: h.vault._detail(of.call("hat"), "own"), suit = func() -> void: h.vault._detail(of.call("suit"), "look"),
		box = func() -> void: h.vault._look("crate", 0, 0, Color("6f7a5c"), Ui.label("…")),
		level = func() -> void: LevelUp.show_on(h._flat, {from = 200, level = 5, bonus = [1, 2]}, bag, h._face, Music.new()),
	}
	await Thumbs.skins(h, kit, rules)
	await _wait(0.4)
	var out := ""
	var some := []
	for a in OS.get_cmdline_user_args():
		if a.begins_with("/"):
			out = a
		elif not a.begins_with("--"):
			some.append(a)
	for name: String in some if some else pages.keys():
		await pages[name].call()
		await _wait(3.0 if name == "level" else 0.35)
		# `--drag=200,60` turns what is shown
		var drag := _arg("drag", "").split_floats(",")
		if drag.size() == 2 and h.preview.room:
			_drag(Vector2(drag[0], drag[1]))
			await _wait(0.2)
		root.get_texture().get_image().save_png("%s_%s.png" % [out, name])
		print(name)
		h.drop()
	quit()


func _wait(time: float) -> void:
	await create_timer(time).timeout
	await RenderingServer.frame_post_draw


func _drag(by: Vector2) -> void:
	var at := Vector2(root.size) * Vector2(0.35, 0.45)
	for k in 12:
		var e: InputEvent
		if k in [0, 11]:
			e = InputEventMouseButton.new()
			e.button_index = MOUSE_BUTTON_LEFT
			e.pressed = k == 0
		else:
			e = InputEventMouseMotion.new()
			e.relative = by / 10.0
			e.button_mask = MOUSE_BUTTON_MASK_LEFT
		e.position = at + by * minf(k, 10) / 10.0
		e.global_position = e.position
		root.push_input(e, true)
