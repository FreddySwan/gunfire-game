extends SceneTree
## Two players meet on a real server: start one with `PORT=8099 npm run dev:server`, then run
## godot --headless --path godot -s res://tests/online.gd -- --server=http://localhost:8099

var bad := 0


func _initialize() -> void:
	Engine.max_fps = 60
	_run()


func check(what: String, ok: bool) -> void:
	print("ok   " if ok else "FAIL ", what)
	if not ok:
		bad += 1


func until(what: String, seconds: float, done: Callable) -> void:
	var from := Net.now()
	while not done.call() and Net.now() - from < seconds:
		await process_frame
	check(what, done.call())


func wait(seconds: float) -> void:
	var from := Net.now()
	while Net.now() - from < seconds:
		await process_frame


func enter(name: String, code := "") -> Net:
	var n := Net.new()
	n.token = "test-token-" + name
	n.failed.connect(func(why: String) -> void: print("     ", name, ": ", why))
	root.add_child(n)
	Prefs.name = name
	n.enter(code)
	await until(name + " is in the room", 5.0, func() -> bool: return not n.room.is_empty())
	return n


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
	var a: Net = await enter("Alpha")
	var b: Net = await enter("Bravo", a.room.code)
	check("the first one is the host", a.hosting() and not b.hosting())
	check("they stand on different sides", a.room.players[0].squad != a.room.players[1].squad)
	a.say({t = "map", map = 0})
	a.say({t = "bots", level = 0})
	await until("the guest sees the chosen map", 3.0, func() -> bool: return int(b.room.map) == 0)
	a.say({t = "start"})
	await until("both get a seat", 3.0, func() -> bool: return not a.go.is_empty() and not b.go.is_empty())
	await until("updates come", 3.0, func() -> bool: return a.fresh.size() > 3)
	var games: Array[Game] = []
	for n: Net in [a, b]:
		var g := Game.new("brine", kit, rules, music, Meter.new(root, true), n)
		root.add_child(g)
		games.append(g)
	var one := games[0]
	var two := games[1]
	await wait(0.5)
	check("everybody has a name", one.fight.fighters.all(func(f: Fighter) -> bool: return f.name != ""))
	one.fight.choose(one.me, 0, 1)
	await until("the server gives the chosen weapon", 2.0, func() -> bool: return one.me.hand.w.num == rules.classes[0].arms[1] and two.fight.fighters[one.me.id].hand.w == one.me.hand.w)
	check("the class screen is open", one.deploy.visible)
	one.deploy._press()
	two.deploy._press()
	await until("the match begins", 8.0, func() -> bool: return one.fight.phase == "live" and two.fight.phase == "live")
	await wait(0.3)

	# Walking: what the player sees at once must be what the server says a moment later
	var from := Vector3(one.me.x, one.me.y, one.me.z)
	one.controls.active = true
	one.controls.move = Vector2(0, 1)
	var worst := 0.0
	var began := Net.now()
	while Net.now() - began < 2.5 and one.me.alive:
		var was := Vector3(one.me.x, one.me.y, one.me.z)
		var ticks := one.fight.tick
		await process_frame
		if one.fight.tick == ticks + 1:
			worst = maxf(worst, was.distance_to(Vector3(one.me.x, one.me.y, one.me.z)))
	one.controls.move = Vector2.ZERO
	var walked := from.distance_to(Vector3(one.me.x, one.me.y, one.me.z))
	print("     walked ", snappedf(walked, 0.01), " m, longest step ", snappedf(worst, 0.001), " m, ping ", a.ping, " ms, late ", snappedf((one.fight as Link)._late, 0.001))
	check("the player walks", walked > 4.0)
	check("without jumps", worst < 0.4)
	await wait(0.5)
	var there := two.fight.fighters[one.me.id]
	check("the other one sees it there", Vector2(there.x - one.me.x, there.z - one.me.z).length() < 0.3 or not one.me.alive)
	var gone := 0.0
	var at := one.fight.fighters.map(func(f: Fighter) -> Vector2: return Vector2(f.x, f.z))
	await wait(1.0)
	for f in one.fight.fighters:
		gone += at[f.id].distance_to(Vector2(f.x, f.z))
	check("bots run around", gone > 10.0)

	await until("the player is alive", 25.0, func() -> bool:
		if not one.me.alive and one.me.down > 5.0 and not one.me.ready:
			one.fight.deploy(one.me, -1)
		return one.me.alive)
	var ammo := one.me.hand.ammo
	one.controls.active = true
	one.controls.down.fire = true
	await wait(0.6)
	one.controls.down.fire = false
	await wait(0.5)
	check("shots use up ammo (%d, then %d)" % [ammo, one.me.hand.ammo], one.me.hand.ammo < ammo or not one.me.alive)
	var have := one.me.nades[1]
	one.controls.kind = 1
	one.controls.toss = true
	await until("a smoke grenade makes a cloud for both", 6.0, func() -> bool: return not one.fight.zones.is_empty() and not two.fight.zones.is_empty())
	check("and is gone from the belt", one.me.nades[1] < have or not one.me.alive)

	# The connection breaks and comes back to the same seat
	var seat := (one.fight as Link).you
	a._ws.close()
	await until("the connection is lost", 3.0, func() -> bool: return a.broken)
	await until("and comes back", 6.0, func() -> bool: return not a.broken and a._open)
	await wait(1.0)
	check("to the same seat", (one.fight as Link).you == seat and one.fight.fighters[seat].name == "Alpha")
	var tick: int = one.fight._now.n
	await wait(0.5)
	check("and the match goes on", one.fight._now.n > tick)

	one.pause(true)
	tick = one.fight._now.n
	await wait(0.5)
	check("the menu does not stop the match", one.fight._now.n > tick and one.menu.visible and not one.controls.active)
	b.leave()
	await until("a bot takes the place of whoever left", 3.0, func() -> bool: return one.fight.fighters[two.me.id].name != "Bravo")
	a.leave()
	print("all good" if not bad else "%d checks failed" % bad)
	quit(mini(bad, 1))
