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


## One of the small pictures of weapons and grenades.
func tap(name: String) -> void:
	for q: Array in game.controls.chips:
		if q[1] == name:
			finger(5, q[0].get_center(), true)
			finger(5, q[0].get_center(), false)
			return
	check("there is a picture for " + name, false)


func drag(id: int, at: Vector2, by: Vector2) -> void:
	var e := InputEventScreenDrag.new()
	e.index = id
	e.position = at
	e.relative = by
	root.push_input(e, true)


## Presses a button of a menu with a finger, as a phone does.
func press(b: Control) -> void:
	for down in [true, false]:
		var e := InputEventScreenTouch.new()
		e.position = root.get_screen_transform() * b.get_global_rect().get_center()
		e.pressed = down
		Input.parse_input_event(e)


func wait(seconds: float) -> void:
	for k in int(seconds * 30):
		await process_frame


func at(name: String) -> Vector2:
	return game.controls.buttons[name][0]


func _run() -> void:
	await process_frame
	Ui.start()
	var p := Pack.new("res://baked/men.bin")
	var kit := Soldier.Kit.new(p, load("res://baked/surfaces.png"))
	var rules := Rules.new(p.head)
	p.close()
	var music := Music.new()
	root.add_child(music)
	Prefs.kind = 0
	Prefs.arm = 0
	Prefs.side = 0
	Prefs.first = false
	game = Game.new("valley", kit, rules, music, Meter.new(root, true))
	root.add_child(game)
	await process_frame
	var me := game.me
	# Alone on the map, so that nobody interferes
	for f in game.fight.fighters:
		if f != me:
			f.alive = false
			f.down = -999.0
	await wait(0.5)
	check("the class screen is open before the match", game.deploy.visible)
	press(game.deploy._cards.get_child(3))
	await wait(0.2)
	check("a tap takes another class", me.kind.id == "sniper" and me.hand.w.num == me.kind.arms[0])
	press(game.deploy._arms.get_child(1))
	await wait(0.2)
	check("and another weapon", me.hand.w.num == me.kind.arms[1])
	check("classes with a price are closed", game.deploy._cards.get_child(5).disabled)
	press(game.deploy._cards.get_child(0))
	await wait(0.2)
	press(game.deploy._go)
	await wait(0.2)
	check("ready", me.ready or game.fight.phase == "live")
	while game.fight.phase == "ready":
		await process_frame
	await wait(0.2)
	check("the screen closes when the match starts", not game.deploy.visible)
	var from := Vector2(me.x, me.z)
	finger(0, Vector2(200, 500), true)
	drag(0, Vector2(200, 430), Vector2(0, -70))
	await wait(3.0)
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
	# Browsers tell the way between two fingers instead of the way of one
	yaw = game.yaw
	for k in 8:
		drag(0, Vector2(200, 430), Vector2(-500, 230))
		drag(1, Vector2(700, 200), Vector2(500, -230))
	await wait(0.4)
	check("a second finger does not throw the view around", absf(angle_difference(yaw, game.yaw)) < 0.02)
	finger(1, Vector2(700, 200), false)
	finger(2, at("fire"), true)
	await wait(1.0)
	check("the fire button shoots", me.hand.ammo < 27 and me.hand.ammo > 10)
	yaw = game.yaw
	drag(2, at("fire") + Vector2(50, 0), Vector2(50, 0))
	await wait(0.4)
	check("and turns the view while held", absf(angle_difference(yaw, game.yaw)) > 0.15)
	finger(2, at("fire"), false)
	finger(2, at("reload"), true)
	await wait(0.1)
	finger(2, at("reload"), false)
	await wait(1.6)
	check("reloading", me.hand.ammo == me.hand.w.mag and me.hand.spare < me.hand.w.mag * me.hand.w.spare)
	finger(2, at("swap"), true)
	finger(2, at("swap"), false)
	await wait(0.2)
	check("the pistol comes out", me.slot == 1)
	tap("slot2")
	await wait(0.2)
	check("a tap on the knife takes it", me.slot == 2)
	tap("slot0")
	await wait(0.5)
	finger(2, at("view"), true)
	finger(2, at("view"), false)
	await wait(0.3)
	check("the view through the eyes", Prefs.first and game.hands.visible and game.hands._gun.mesh != null)
	finger(2, at("view"), true)
	finger(2, at("view"), false)
	await wait(0.3)
	check("and back behind the shoulder", not game.hands.visible)
	finger(2, at("jump"), true)
	await wait(0.15)
	check("jumping", me.y > game.valley.floor_at(me.x, me.z) + 0.3)
	finger(2, at("jump"), false)
	await wait(1.0)
	tap("kind1")
	await wait(0.1)
	check("a tap chooses the smoke grenade", game.controls.kind == 1)
	finger(2, at("nade"), true)
	await wait(0.3)
	check("holding a grenade does not throw it", me.nades[1] == 1)
	finger(2, at("nade"), false)
	await wait(0.1)
	check("letting go does", me.nades[1] == 0 and game.fight.shells.size() == 1)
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
	game.fight.hurt(me, foe, 400.0, false, Vector3(me.x, 1, me.z), 0, Vector3(foe.x, 1, foe.z))
	await wait(2.0)
	check("out", not me.alive and me.deaths == 1)
	check("the class screen opens", game.deploy.visible)
	press(game.deploy._go)
	await wait(4.0)
	check("and back after five seconds", me.alive and me.hp == 100.0 and not game.deploy.visible)

	game.fight.score[0] = Match.GOAL
	await wait(3.0)
	check("the match ends", game.fight.phase == "done" and game.menu.visible)
	check("with measured frames", not game.meter.summary().is_empty())
	game.restart()
	await wait(1.0)
	check("a new one starts", game.fight.phase == "ready" and not game.menu.visible and game.me.alive and game.deploy.visible)
	print("FAILED" if bad else "passed")
	quit(1 if bad else 0)
