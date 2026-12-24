extends SceneTree
## Measures the scripts in the worst moment of a match: everybody fights in one place. Prints milliseconds of a frame at 60 frames a second.
## godot --path godot -s res://tests/crowd.gd -- --demo --map=valley

## What is left out in turn, to see how much it costs.
const PARTS := ["nothing", "words", "sound", "effects"]

var _sum := {}
var _all := {}


func _initialize() -> void:
	_run()


func _arg(name: String, other: String) -> String:
	for a in OS.get_cmdline_user_args():
		if a.begins_with("--%s=" % name):
			return a.split("=")[1]
	return other


func _time(name: String, what: Callable) -> void:
	var began := Time.get_ticks_usec()
	what.call()
	_sum[name] = _sum.get(name, 0.0) + (Time.get_ticks_usec() - began) / 1000.0


func _run() -> void:
	await process_frame
	Prefs.map = _arg("map", "valley")
	Prefs.first = true
	Ui.start()
	seed(7)
	var p := Pack.new("res://baked/men.bin")
	var kit := Soldier.Kit.new(p, load("res://baked/surfaces.png"))
	var rules := Rules.new(p.head)
	p.close()
	await Thumbs.make(root, kit)
	var music := Music.new()
	root.add_child(music)
	var g := Game.new(Prefs.map, kit, rules, music, Meter.new(root, false))
	root.add_child(g)
	g.set_process(false)
	g.controls.touch = true
	await process_frame
	while g.fight.phase != "live":
		g._step()
	for k in 240:
		g._step()
	print("crowd begins")
	var dt := 1.0 / 60.0
	for n in int(_arg("frames", "960")):
		if n % 120 == 0:
			_gather(g)
			_hide(g, PARTS[n / 120 % PARTS.size()])
		_sum.clear()
		_time("look", func() -> void: g._look(dt))
		if n % 2:
			var m := g.fight
			_time("sim", func() -> void: m.step())
			_time("events", func() -> void:
				for e in m.events:
					g._event(e))
			g._plan_t += 1
			if g._plan_t % 6 == 0:
				_time("plan", func() -> void: g._plan())
		_time("watch", func() -> void: g._watch(0.5 * (n % 2), dt))
		_time("draw", func() -> void: g._draw_all(0.5 * (n % 2), dt))
		_time("hud", func() -> void: 
			g.sounds.update(g.camera.position)
			g.hud.update(dt))
		var began := Time.get_ticks_usec()
		await process_frame
		_sum["engine"] = (Time.get_ticks_usec() - began) / 1000.0
		var whole := 0.0
		for q: String in _sum:
			if q != "engine":
				whole += _sum[q]
			if not _all.has(q):
				_all[q] = []
			_all[q].append(_sum[q])
		if not _all.has("whole"):
			_all.whole = []
		_all.whole.append(whole)
	for q: String in _all:
		var list: Array = _all[q]
		list.sort()
		var sum := 0.0
		for v: float in list:
			sum += v
		print("%-10s mean %6.2f  half %6.2f  95%% %6.2f  most %6.2f" % [q, sum / list.size(), list[list.size() / 2], list[int(list.size() * 0.95)], list[-1]])
	print("part end")
	print("crowd ends")
	quit()


func _hide(g: Game, what: String) -> void:
	print("part ", what)
	g.hud.visible = what != "words"
	g.effects.visible = what != "effects"
	Prefs.effects = 0.0 if what == "sound" else 1.0


## Puts everybody who is alive around one point of the map.
func _gather(g: Game) -> void:
	var v := g.valley
	var c: Valley.Spot = v.points[1]
	var k := 0
	for f in g.fight.fighters:
		if not f.alive:
			g.fight.spawn(f)
		for t in 60:
			var a := f.id * 0.4 + t
			var r := 5.0 + (t % 9)
			var x := c.x + cos(a) * r
			var z := c.z + sin(a) * r
			if v.is_open(v.cell_at(x, z)):
				f.x = x
				f.z = z
				f.y = v.floor_at(x, z)
				f.was = Vector3(x, f.y, z)
				break
		k += 1
