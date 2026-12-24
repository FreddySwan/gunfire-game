extends SceneTree
## Lets bots play and saves pictures: godot --path godot -s res://tests/look.gd -- --demo --touch --map=fair /tmp/out 8 14 20
## The numbers are seconds of the match. Between them the match runs as fast as it can. `--first` looks through the eyes,
## `--screens` saves the class screen, the pause, the note about a mission, the end and the new level instead.
## `--who=3` follows the first living fighter of that class. Without --demo the class screen is open before the match.

var game: Game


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
	Prefs.first = "--first" in OS.get_cmdline_user_args()
	Prefs.map = _arg("map", "valley")
	Prefs.kind = int(_arg("kind", "0"))
	Ui.start()
	TranslationServer.set_locale(Prefs.lang)
	var p := Pack.new("res://baked/men.bin")
	var kit := Soldier.Kit.new(p, load("res://baked/surfaces.png"))
	var rules := Rules.new(p.head)
	p.close()
	await Thumbs.make(root, kit)
	var music := Music.new()
	root.add_child(music)
	var args := OS.get_cmdline_user_args()
	var meter := Meter.new(root, false)
	var out := ""
	for a in args:
		if a.begins_with("/"):
			out = a
	game = Game.new(Prefs.map, kit, rules, music, meter)
	root.add_child(game)
	await process_frame
	game.controls.touch = "--touch" in args
	if "--screens" in args:
		await _screens(kit, out)
		quit()
		return
	var n := 0
	for a in args:
		if not a.is_valid_float():
			continue
		while game.fight.time < a.to_float() - 0.7:
			game._step()
		game.focus = game.me if game.me.alive else game._mate()
		var who := int(_arg("who", "-1"))
		for f in game.fight.fighters:
			if who >= 0 and f.kind.num == who and f.alive:
				game.focus = f
		game._rig.reset(game.focus.y)
		game._soft = Vector2(game.focus.yaw, game.focus.pitch)
		await _save("%s%d.png" % [out, n], 21)
		n += 1
		var port := root.get_viewport_rid()
		print("time ", snappedf(game.fight.time, 0.1), " triangles ", RenderingServer.viewport_get_render_info(port, RenderingServer.VIEWPORT_RENDER_INFO_TYPE_VISIBLE, RenderingServer.VIEWPORT_RENDER_INFO_PRIMITIVES_IN_FRAME),
			" calls ", RenderingServer.viewport_get_render_info(port, RenderingServer.VIEWPORT_RENDER_INFO_TYPE_VISIBLE, RenderingServer.VIEWPORT_RENDER_INFO_DRAW_CALLS_IN_FRAME),
			" flat ", RenderingServer.viewport_get_render_info(port, RenderingServer.VIEWPORT_RENDER_INFO_TYPE_CANVAS, RenderingServer.VIEWPORT_RENDER_INFO_DRAW_CALLS_IN_FRAME),
			" scripts ", snappedf(game.meter.mine, 0.01), " match ", snappedf(game.meter.sim, 0.01), " ms")
	quit()


func _screens(kit: Soldier.Kit, out: String) -> void:
	var bag := Bag.new(kit.items)
	bag.p = {xp = 480.0, coins = 340, cases = [1, 0, 0], items = {}, gear = [], daily = {day = bag.day, have = [0, 0, 0]}, badge = [5, 1]}
	game.bag = bag
	await _save(out + "deploy.png")
	while game.fight.phase == "ready":
		game._step()
	game.pause(true)
	await _save(out + "pause.png")
	game.pause(false)
	game.missions._told = [0, 0, 0]
	game.missions.look({ko = 3, goals = 2, mins = 2, cls = [[2, 0, 0], [2, 0, 0], [2, 0, 0], [2, 0, 0], [2, 0, 0]]})
	await create_timer(1.2).timeout
	await _save(out + "note.png", 1)
	game.fight.winner = game.me.squad
	game.fight.phase = "done"
	game._ended = true
	bag.who = "Kartoplya"
	bag.p.xp = 740.0
	game._prize = {p = bag.p, r = {xp = 260, coins = 60, from = 180.0, level = Bag.level_of(740.0), bonus = [1], case = 0, missions = [{from = 0, to = 3}, {from = 2, to = 2}, {from = 0, to = 2}], mastery = [[0, 2]], earned = []}}
	game._finish()
	await _save(out + "end.png")
	await create_timer(4.0).timeout
	await _save(out + "level.png")


func _save(name: String, frames := 6) -> void:
	for k in frames:
		await process_frame
	await RenderingServer.frame_post_draw
	root.get_texture().get_image().save_png(name)
