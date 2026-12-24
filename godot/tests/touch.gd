extends SceneTree
## Plays with fingers on a pretended screen: godot --headless --path godot -s res://tests/touch.gd --fixed-fps 30

var game: Game
var bad := 0


func _initialize() -> void:
	_run()


func check(what: String, ok: bool) -> void:
	print("ok   " if ok else "FAIL ", what)
	if not ok:
		bad += 1


func finger(id: int, at: Vector2, down: bool) -> void:
	var e := InputEventScreenTouch.new()
	e.index = id
	e.position = at
	e.pressed = down
	root.push_input(e, true)


func drag(id: int, at: Vector2, by: Vector2) -> void:
	var e := InputEventScreenDrag.new()
	e.index = id
	e.position = at
	e.relative = by
	root.push_input(e, true)


func wait(seconds: float) -> void:
	for k in int(seconds * 30):
		await process_frame


func at(name: String) -> Vector2:
	return game.controls.buttons[name][0]


func _run() -> void:
	await process_frame
	game = Game.new()
	root.add_child(game)
	await process_frame
	var me := game.me
	# Alone on the map, so that nobody interferes
	for f in game.fight.fighters:
		if f != me:
			f.alive = false
			f.down = -999.0
	await wait(1.0)
	var from := Vector2(me.x, me.z)
	finger(0, Vector2(200, 500), true)
	drag(0, Vector2(200, 430), Vector2(0, -70))
	await wait(1.0)
	check("nobody moves before the start", from.distance_to(Vector2(me.x, me.z)) < 0.1)
	await wait(4.5)
	check("the match runs", game.fight.phase == "live")
	check("the stick makes somebody run", from.distance_to(Vector2(me.x, me.z)) > 3.0)
	check("and sprint", me.sprint() > 0.9 or Vector2(me.vx, me.vz).length() < 1.0)
	finger(0, Vector2(200, 430), false)
	await wait(0.5)
	check("lifting the thumb stops", Vector2(me.vx, me.vz).length() < 0.3)
	var yaw := game.yaw
	finger(1, Vector2(800, 200), true)
	drag(1, Vector2(700, 200), Vector2(-100, 0))
	await wait(0.6)
	check("dragging turns the view", absf(angle_difference(yaw, game.yaw) - 0.58) < 0.05)
	finger(1, Vector2(700, 200), false)
	finger(2, at("fire"), true)
	await wait(1.0)
	check("the fire button shoots", me.ammo[0] < 24 and me.ammo[0] > 15)
	yaw = game.yaw
	drag(2, at("fire") + Vector2(50, 0), Vector2(50, 0))
	await wait(0.4)
	check("and turns the view while held", absf(angle_difference(yaw, game.yaw)) > 0.15)
	finger(2, at("fire"), false)
	finger(2, at("reload"), true)
	await wait(0.1)
	finger(2, at("reload"), false)
	await wait(1.6)
	check("reloading", me.ammo[0] == 30 and me.spare[0] < 90)
	finger(2, at("swap"), true)
	finger(2, at("swap"), false)
	await wait(0.2)
	check("the pistol comes out", me.slot == 1)
	finger(2, at("jump"), true)
	await wait(0.15)
	check("jumping", me.y > game.valley.floor_at(me.x, me.z) + 0.3)
	finger(2, at("jump"), false)
	await wait(1.0)
	finger(2, at("frag"), true)
	await wait(0.3)
	check("holding a grenade does not throw it", me.frags == 1)
	finger(2, at("frag"), false)
	await wait(0.1)
	check("letting go does", me.frags == 0 and game.fight.frags.size() == 1)
	await wait(2.0)
	finger(2, at("slide"), true)
	finger(2, at("slide"), false)
	await wait(0.3)
	check("crouching", me.crouch == 1.0)
	finger(2, at("slide"), true)
	finger(2, at("slide"), false)
	me.cool = 0.0
	finger(2, at("skill"), true)
	await wait(0.1)
	check("the dash", me.dash > 0.0 or me.cool > 6.0)
	finger(2, at("skill"), false)
	finger(2, at("zoom"), true)
	finger(2, at("zoom"), false)
	await wait(0.6)
	check("aiming brings things closer", game.camera.fov < 62.0)
	finger(2, at("zoom"), true)
	finger(2, at("zoom"), false)

	finger(3, at("menu"), true)
	finger(3, at("menu"), false)
	await wait(0.2)
	check("the pause opens", game.menu.visible)
	var tick := game.fight.tick
	await wait(0.5)
	check("and stops the match", game.fight.tick == tick)
	game.pause(false)
	await wait(0.2)
	check("which goes on afterwards", game.fight.tick > tick)

	# Knocked out by a grenade of somebody else
	var foe := game.fight.fighters[9]
	me.safe = 0.0
	game.fight._hurt(me, foe, 200.0, false, Vector3(me.x, 1, me.z), 0)
	await wait(2.0)
	check("out", not me.alive and me.deaths == 1)
	await wait(4.0)
	check("and back after five seconds", me.alive and me.hp == 100.0)

	game.fight.score[0] = Match.GOAL
	await wait(3.0)
	check("the match ends", game.fight.phase == "done" and game.menu.visible and not game.menu._go.visible)
	check("with measured frames", not game.meter.summary().is_empty())
	print(game.menu._rate.text)
	game.restart()
	await wait(1.0)
	check("a new one starts", game.fight.phase == "ready" and not game.menu.visible and game.me.alive)
	print("FAILED" if bad else "passed")
	quit(1 if bad else 0)
