extends SceneTree
## Takes a picture of every map for the menu, without anything flat on it:
## godot --path godot -s res://tools/cards.gd -- --demo   Writes baked/card_<map>.webp.


func _initialize() -> void:
	_run()


func _run() -> void:
	await process_frame
	Prefs.first = false
	Ui.start()
	root.size = Vector2i(1280, 800)
	var p := Pack.new("res://baked/men.bin")
	var kit := Soldier.Kit.new(p, load("res://baked/surfaces.png"))
	var rules := Rules.new(p.head)
	p.close()
	await Thumbs.make(root, kit)
	var music := Music.new()
	root.add_child(music)
	for a in OS.get_cmdline_user_args():
		if not a.begins_with("--map="):
			continue
		var id := a.trim_prefix("--map=")
		var game := Game.new(id, kit, rules, music, Meter.new(root, false))
		root.add_child(game)
		await process_frame
		game.hud.visible = false
		game.deploy.visible = false
		while game.fight.time < 26.0:
			game._step()
		game.set_process(false)
		var v := game.valley
		# From above a capture point, towards the one that is furthest away
		var from: Valley.Spot = v.points[0]
		var to: Valley.Spot = from
		for q: Valley.Spot in v.points:
			if Vector2(q.x - from.x, q.z - from.z).length() > Vector2(to.x - from.x, to.z - from.z).length():
				to = q
		var d := Vector3(to.x - from.x, 0, to.z - from.z).normalized()
		game._draw_all(1.0, 0.03)
		game.camera.position = Vector3(from.x, 5.2, from.z) - d * 3.0 + Vector3(-d.z, 0, d.x) * 5.0
		game.camera.fov = 62.0
		game.camera.look_at(Vector3(from.x, 2.2, from.z) + d * 24.0 + Vector3(-d.z, 0, d.x) * 7.0)
		game.hands.visible = false
		game.town.look(game.camera.position)
		for k in 4:
			await process_frame
		await RenderingServer.frame_post_draw
		var i := root.get_texture().get_image()
		i.resize(960, 600, Image.INTERPOLATE_LANCZOS)
		i.save_webp("res://baked/card_%s.webp" % id, true, 0.85)
		game.queue_free()
		await process_frame
	quit()
