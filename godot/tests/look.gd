extends SceneTree
## Lets bots play and saves pictures: godot --path godot -s res://tests/look.gd -- --demo --touch /tmp/out 8 14 20
## The numbers are seconds of the match. Between them the match runs as fast as it can.

var game: Game


func _initialize() -> void:
	_run()


func _run() -> void:
	await process_frame
	game = Game.new()
	root.add_child(game)
	await process_frame
	var args := OS.get_cmdline_user_args()
	game.controls.touch = "--touch" in args
	var out := ""
	var n := 0
	for a in args:
		if a.begins_with("/"):
			out = a
		if not a.is_valid_float():
			continue
		while game.fight.time < a.to_float() - 0.7:
			game._step()
		game.focus = game.me if game.me.alive else game._mate()
		game._rig.reset(game.focus.y)
		game._soft = Vector2(game.focus.yaw, game.focus.pitch)
		for k in 21:
			await process_frame
		await RenderingServer.frame_post_draw
		root.get_texture().get_image().save_png("%s%d.png" % [out, n])
		n += 1
		var port := root.get_viewport_rid()
		print("time ", snappedf(game.fight.time, 0.1), " triangles ", RenderingServer.viewport_get_render_info(port, RenderingServer.VIEWPORT_RENDER_INFO_TYPE_VISIBLE, RenderingServer.VIEWPORT_RENDER_INFO_PRIMITIVES_IN_FRAME),
			" calls ", RenderingServer.viewport_get_render_info(port, RenderingServer.VIEWPORT_RENDER_INFO_TYPE_VISIBLE, RenderingServer.VIEWPORT_RENDER_INFO_DRAW_CALLS_IN_FRAME),
			" flat ", RenderingServer.viewport_get_render_info(port, RenderingServer.VIEWPORT_RENDER_INFO_TYPE_CANVAS, RenderingServer.VIEWPORT_RENDER_INFO_DRAW_CALLS_IN_FRAME),
			" scripts ", snappedf(game.meter.mine, 0.01), " match ", snappedf(game.meter.sim, 0.01), " ms")
	quit()
