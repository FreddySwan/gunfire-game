class_name Game extends Node3D
## Ties everything together: runs the match at an even pace, turns input into wishes of the player, and shows what came out.

var valley: Valley
var town: Town
var fight: Match
var me: Fighter
## Whoever the camera follows: the player, or a team-mate while they are out.
var focus: Fighter
var camera := Camera3D.new()
var controls := Controls.new()
var sounds := Sounds.new()
var effects: Effects
var meter: Meter
var hud: Hud
var menu: Menu
var sens := 1.0
var yaw := 0.0
var pitch := 0.0
## Enemy below the crosshair, or -1, and the point to go for.
var on_foe := -1
var goal := 0
var return_at := -1
## Enemies that the team sees right now.
var spotted := {}

var _kit: Soldier.Kit
var _soldiers: Array[Soldier] = []
var _guns: Array
var _names: Array
var _frag_mesh: ArrayMesh
var _frags: Array[MeshInstance3D] = []
var _rig := Rig.new()
var _acc := 0.0
var _yaw_to := 0.0
var _pitch_to := 0.0
var _soft := Vector2.ZERO
var _kick := Vector2.ZERO
var _kick_to := Vector2.ZERO
var _kick_rest := 9.0
var _near := -1
var _near_off := Vector2.ZERO
var _assist := 0.0
var _foe_t := 0.0
var _foe_far := 0.0
var _rush := 0.0
var _shake := 0.0
var _paused := false
var _over := 0.0
var _empty_t := 0.0
var _steps_left := 0
var _sim_ms := 0.0
var _auto := false


func _ready() -> void:
	var p := Pack.new("res://baked/valley.bin")
	_names = p.head.names
	valley = Valley.new(p)
	town = Town.new(p, valley)
	add_child(town)
	_frag_mesh = p.mesh(p.head.frag)
	var q := Pack.new("res://baked/men.bin")
	_kit = Soldier.Kit.new(q, town.pictures)
	_guns = q.head.weapons
	p.close()
	q.close()
	effects = Effects.new(valley)
	add_child(effects)
	for k in 4:
		var m := town._add(_frag_mesh, town.surface)
		m.visible = false
		_frags.append(m)
	camera.near = 0.08
	camera.far = 1500.0
	camera.fov = 66.0
	add_child(camera)
	add_child(sounds)
	add_child(controls)
	controls.pressed.connect(func(_n: String) -> void: pause(not _paused))
	meter = Meter.new(get_viewport(), OS.has_feature("mobile") or OS.has_feature("web_ios") or OS.has_feature("web_android"))
	var flat := CanvasLayer.new()
	add_child(flat)
	hud = Hud.new(self)
	_start()
	flat.add_child(hud)
	menu = Menu.new(self)
	flat.add_child(menu)
	# A demonstration for tests: bots play for everybody
	_auto = "--demo" in OS.get_cmdline_user_args()
	me.human = not _auto


func _start() -> void:
	for s in _soldiers:
		s.queue_free()
	_soldiers.clear()
	fight = Match.new(valley, _guns, _names)
	me = fight.fighters[0]
	me.human = not _auto
	me.name = "Ти"
	focus = me
	for f in fight.fighters:
		var s := Soldier.new(_kit, f)
		add_child(s)
		_soldiers.append(s)
	_face(me.yaw)
	_rig.reset(me.y)
	_over = 0.0
	hud.reset()
	meter.clear()


func _face(to: float) -> void:
	_yaw_to = to
	_pitch_to = -0.05
	_soft = Vector2(to, -0.05)
	yaw = to
	pitch = -0.05
	_kick = Vector2.ZERO
	_kick_to = Vector2.ZERO


func restart() -> void:
	_start()
	pause(false)


func pause(on: bool) -> void:
	if fight.phase == "done" and not on:
		return
	_paused = on
	controls.clear()
	controls.active = not on
	if on:
		Input.mouse_mode = Input.MOUSE_MODE_VISIBLE
		menu.open("Пауза", "Пробна гра на Godot: одна мапа, один клас, боти", false)
	else:
		menu.visible = false


func _notification(what: int) -> void:
	if not menu or (what != NOTIFICATION_WM_GO_BACK_REQUEST and what != NOTIFICATION_APPLICATION_PAUSED):
		return
	# The back button opens the pause, and leaves the game from there
	if not _paused and fight.phase != "done":
		pause(true)
	elif what == NOTIFICATION_WM_GO_BACK_REQUEST:
		get_tree().quit()


func _unhandled_input(e: InputEvent) -> void:
	var at := Vector2.INF
	if e is InputEventScreenTouch and e.pressed:
		at = e.position
	elif e is InputEventMouseButton and e.pressed and Input.mouse_mode != Input.MOUSE_MODE_CAPTURED:
		at = e.position
	if at.is_finite() and not me.alive and not _paused:
		for q: Array in hud.places:
			if q[0].has_point(at):
				return_at = q[1]
				sounds.own("click")


func _process(raw: float) -> void:
	var began := Time.get_ticks_usec()
	var dt := minf(raw, 0.1)
	if _paused:
		meter.frame(raw, 0.0, 0.0, false)
		return
	_look(dt)
	_acc += dt
	var sim := Time.get_ticks_usec()
	var turns := 0
	while _acc >= Match.TICK and turns < 4:
		_acc -= Match.TICK
		turns += 1
		_step()
	if turns == 4:
		_acc = 0.0
	_sim_ms = (Time.get_ticks_usec() - sim) / 1000.0
	var k := clampf(_acc / Match.TICK, 0.0, 1.0)
	_watch(k, dt)
	_draw_all(k, dt)
	hud.update(dt)
	if fight.phase == "done":
		_over += dt
		if _over > 2.0 and not _paused:
			var won := fight.winner == me.squad
			_paused = true
			controls.clear()
			controls.active = false
			Input.mouse_mode = Input.MOUSE_MODE_VISIBLE
			menu.open("Перемога!" if won else "Поразка", "Рахунок %d : %d. Нокаутів: %d, програв сутичок: %d" % [fight.score[0], fight.score[1], me.kills, me.deaths], true)
	meter.frame(raw, (Time.get_ticks_usec() - began) / 1000.0, _sim_ms, fight.phase == "live")


## Turns the view: input, help for thumbs, and the push of shots.
func _look(dt: float) -> void:
	var assist := controls.touch and me.alive and fight.phase == "live"
	_assist += (float(assist and _near >= 0) - _assist) * Rig.ease_by(9.0, dt)
	var speed := sens / (fight.gun(me).zoom if controls.zoom else 1.0) * (1.0 - 0.4 * _assist)
	var turn := controls.look * speed
	controls.look = Vector2.ZERO
	_yaw_to -= turn.x
	_pitch_to -= turn.y
	if assist and _near >= 0 and (controls.move != Vector2.ZERO or absf(turn.x) > 0.0005):
		_yaw_to += _near_off.x * Rig.ease_by(3.0, dt) * _assist
		_pitch_to += _near_off.y * Rig.ease_by(2.0, dt) * _assist
	_pitch_to = clampf(_pitch_to, -1.4, 1.4)
	var to := Vector2(_yaw_to, _pitch_to)
	var far := minf(1.0, (to - _soft).length() / 0.12)
	_soft += (to - _soft) * Rig.ease_by(15.0 + 24.0 * far if controls.touch else 34.0 + 50.0 * far, dt)
	_kick_rest += dt
	_kick_to *= exp(-dt * (6.5 if _kick_rest > 0.14 else 1.4))
	_kick += (_kick_to - _kick) * Rig.ease_by(26.0, dt)
	yaw = _soft.x + _kick.x
	pitch = minf(1.45, _soft.y + _kick.y)


## One step of the match, with the wishes of the player.
func _step() -> void:
	if me.human:
		var d := controls.down
		me.yaw = yaw
		me.pitch = pitch
		me.mx = controls.move.x
		me.mz = controls.move.y
		var g := fight.gun(me)
		# On a touch screen the weapon fires by itself once the crosshair has been on somebody for a moment
		_foe_t = _foe_t + Match.TICK if controls.touch and on_foe >= 0 and _foe_far < g.reach * 0.8 and me.ammo[me.slot] > 0 else 0.0
		var fire: bool = d.fire or _foe_t > 0.13
		me.keys = (Fighter.FIRE if fire else 0) | (Fighter.JUMP if d.jump else 0) | (Fighter.RELOAD if d.reload else 0) | (Fighter.TOSS if controls.toss else 0) | (Fighter.SLIDE if d.slide else 0) \
			| (Fighter.CROUCH if d.crouch else 0) | (Fighter.SKILL if d.skill else 0) | (Fighter.ZOOM if controls.zoom else 0) | (Fighter.SWAP if controls.swap else 0)
		controls.toss = false
		controls.swap = false
		_empty_t -= Match.TICK
		if fire and me.alive and me.ammo[me.slot] + me.spare[me.slot] <= 0 and _empty_t <= 0.0:
			_empty_t = 0.4
			sounds.own("empty")
		if not me.alive and fight.phase == "live":
			fight.deploy(me, return_at if fight.can_spawn(me.squad, return_at) else -1)
	fight.step()
	for e in fight.events:
		_event(e)
	if fight.tick % 6 == 0:
		_plan()


## The closest point that is not ours, and who the team can see.
func _plan() -> void:
	var here := valley.cell_at(me.x, me.z)
	var low := 99999
	for k in fight.flags.size():
		var far := valley.distance(k, here) + (400 if fight.flags[k].owner == me.squad else 0) - (6 if k == goal else 0)
		if far < low:
			low = far
			goal = k
	spotted.clear()
	for f in fight.fighters:
		if f.squad == me.squad and f.alive and f.brain._seen:
			spotted[f.brain._seen.id] = true
	if on_foe >= 0:
		spotted[on_foe] = true


func _event(e: Dictionary) -> void:
	var ear := camera.position
	match e.e:
		"shot":
			var s := _soldiers[e.i]
			var mine: bool = fight.fighters[e.i] == me
			s.shot()
			if mine:
				sounds.own("s16" if e.w == 0 else "s14")
				var g := fight.guns[e.w]
				var k := (0.7 if controls.zoom else 1.0) * (0.8 if controls.touch else 1.0) * (1.2 if Vector2(me.vx, me.vz).length() > 3.0 else 1.0) * (1.0 - 0.2 * me.crouch)
				_kick_to.y = minf(0.32, _kick_to.y + g.kick * k)
				_kick_to.x += randf_range(-1.0, 1.0) * g.sway * k
				_kick_rest = 0.0
			else:
				sounds.shot(e.w, e.a, ear)
			var from := s.muzzle()
			var there: Vector3 = e.b
			# Nobody sees shots that start and end out of sight
			var near := town.in_sight(from.x, from.z)
			if near and s.visible:
				effects.flash(from, 0.3 if e.w == 0 else 0.22)
			if near or town.in_sight(there.x, there.z):
				effects.bullet(from, there, e.n, e.w == 0)
		"hit":
			var by := fight.fighters[e.by]
			var to := fight.fighters[e.to]
			var from := Vector3(by.x, by.y + 1.4, by.z)
			_soldiers[e.to].struck(e.h, from)
			if town.in_sight(to.x, to.z):
				effects.struck(e.at, from)
			if by == me and to != me:
				hud.mark(e.h, false)
				hud.number(Vector3(to.x, to.y + 1.5, to.z), e.d, e.h)
				sounds.own("head" if e.h else "hit")
			if to == me:
				hud.hurt(e.d, from)
				sounds.own("hurt")
				_shake = minf(1.0, _shake + 0.12 + e.d / 130.0)
		"ko":
			var by := fight.fighters[e.by]
			var to := fight.fighters[e.to]
			hud.feed(by, to, e.w, e.h)
			sounds.at("ko", Vector3(to.x, to.y + 1, to.z), ear)
			if to == me:
				hud.banner("Нокаут", "" if by == me else "Тебе вибив " + by.name, 2.2)
				controls.clear()
				return_at = me.brain._landing(fight, me)
				focus = _mate()
			elif by == me:
				hud.mark(e.h, true)
				hud.banner("Вибито!", to.name, 1.1)
				sounds.own("kill")
		"spawn":
			if e.i == me.id:
				focus = me
				_face(me.yaw)
				_rig.reset(me.y)
		"boom":
			effects.boom(e.at)
			sounds.at("boom", e.at, ear)
			_shake = maxf(_shake, 1.2 - ear.distance_to(e.at) / 14.0)
		"take", "free":
			var ours: bool = e.squad == me.squad
			var name: String = Hud.LETTERS[e.k]
			if e.e == "take":
				hud.banner("Точка %s ваша" % name if ours else "Точку %s втрачено" % name, "", 1.8)
				sounds.own("ammo" if ours else "lose", 0.6)
			elif not ours:
				hud.toast("Вороги захоплюють точку " + name)
		"live":
			hud.banner("Вперед!", "Захоплюйте й утримуйте точки", 2.2)
			sounds.own("live")
		"done":
			sounds.own("win" if e.squad == me.squad else "lose")
			hud.banner("Перемога!" if e.squad == me.squad else "Поразка", "", 2.5)
		"ammo":
			if e.i == me.id:
				hud.toast("Набої поповнено")
				sounds.own("ammo")
		"reload":
			if e.i == me.id:
				var n := "0" if me.slot else "1"
				var long := fight.gun(me).reload
				sounds.own("out" + n)
				_later(long * 0.55, "in" + n)
				_later(long * 0.83, "act" + n)
		"dash", "slide", "jump", "toss":
			var f := fight.fighters[e.i]
			if f == me:
				sounds.own(e.e)
			else:
				sounds.at(e.e, Vector3(f.x, f.y + 1, f.z), ear)
			if e.e == "dash" and town.in_sight(f.x, f.z):
				for k in 5:
					effects.puff(Vector3(f.x + randf() - 0.5, f.y + 0.2 + k * 0.2, f.z + randf() - 0.5), Vector3(-f.vx, 2, -f.vz) * 0.06, 0.2, 0.5, Color(0.5, 0.47, 0.4, 0.4))


func _later(time: float, name: String) -> void:
	get_tree().create_timer(time).timeout.connect(func() -> void:
		if me.reload > 0.0:
			sounds.own(name))


func _mate() -> Fighter:
	var best := me
	var near := INF
	for f in fight.fighters:
		if f != me and f.alive and f.squad == me.squad:
			var d := Vector2(f.x - me.x, f.z - me.z).length()
			if d < near:
				near = d
				best = f
	return best


## Puts the camera behind whoever is watched and finds out what the crosshair points at.
func _watch(k: float, dt: float) -> void:
	if not me.alive and (not focus.alive or focus == me) and fight.phase == "live" and me.down > 1.2:
		focus = _mate()
		_rig.reset(focus.y)
	var f := focus
	var at := f.was.lerp(Vector3(f.x, f.y, f.z), k)
	var y := yaw
	var p := pitch
	if f != me or _auto:
		y = lerp_angle(_soft.x, f.yaw, Rig.ease_by(6.0, dt))
		p = lerpf(_soft.y, f.pitch, Rig.ease_by(6.0, dt))
		_soft = Vector2(y, p)
		_yaw_to = y
		_pitch_to = p
		yaw = y
		pitch = p
	var zoomed := controls.zoom and f == me and me.alive
	_rig.third(valley, at, f.low(), y, p, zoomed, dt)
	var hurry := 3.0 if f.dash > 0.0 else 1.3 if f.slide > 0.0 else f.sprint()
	_rush += (hurry - _rush) * Rig.ease_by(26.0 if f.dash > 0.0 else 9.0, dt)
	_shake = maxf(0.0, _shake - dt * 2.4)
	camera.fov = lerpf(camera.fov, (66.0 + 6.0 * _rush) / (fight.gun(me).zoom if zoomed else 1.0), Rig.ease_by(18.0, dt))
	camera.position = _rig.place
	camera.rotation = Vector3(p + randf_range(-1, 1) * _shake * 0.012, y + randf_range(-1, 1) * _shake * 0.012, 0)
	town.look(camera.position)

	on_foe = -1
	_near = -1
	if not me.alive or not me.human:
		return
	var eye := Vector3(at.x, at.y + 1.5 - me.low(), at.z)
	var c := camera.position
	var d := Match.dir(yaw, pitch)
	var from := c + d * maxf(0.0, (eye - c).dot(d))
	var far := valley.hit_t if valley.raycast(from.x, from.y, from.z, d.x, d.y, d.z, 90.0) else 90.0
	var best := 0.12
	for n in range(Match.SQUAD, Match.SQUAD * 2):
		var o := fight.fighters[n]
		if not o.alive:
			continue
		var there := o.was.lerp(Vector3(o.x, o.y, o.z), k)
		var low := o.low()
		var to := there + Vector3(0, 1.0 - low * 0.6, 0) - from
		var long := to.length()
		if long > 60.0 or to.x * d.x + to.z * d.z < 0.0:
			continue
		var off := Vector2(angle_difference(yaw, atan2(-to.x, -to.z)), atan2(to.y, Vector2(to.x, to.z).length()) - pitch)
		var gap := Vector2(off.x, off.y * 0.7).length()
		if gap < best + 0.5 / long and valley.can_see(eye, there + Vector3(0, 1.1, 0)):
			best = gap
			_near = n
			_near_off = off
		var m := to.dot(d)
		var q := from + d * m - there
		var r := Vector2(q.x, q.z).length()
		if m < far and ((q.y > 0.0 and q.y < Match.BODY_TOP - low and r < 0.5) or Vector2(r, q.y - Match.HEAD_Y + low).length() < Match.HEAD_R):
			far = m
			on_foe = n
	_foe_far = far
	var aim := from + d * far - eye
	if aim.length() > 0.8:
		me.aim_yaw = atan2(-aim.x, -aim.z)
		me.aim_pitch = atan2(aim.y, Vector2(aim.x, aim.z).length())
	else:
		me.aim_yaw = yaw
		me.aim_pitch = pitch


func _draw_all(k: float, dt: float) -> void:
	var c := camera.position
	var look := -camera.basis.z
	for s in _soldiers:
		var f := s.f
		var own := f == me and f.alive and me.human
		var at := f.was.lerp(Vector3(f.x, f.y, f.z), k)
		if at.distance_squared_to(f.was) > 9.0:
			at = Vector3(f.x, f.y, f.z)
		var to := at - c
		var far := to.length() / fight.gun(me).zoom if controls.zoom else to.length()
		var ahead := to.dot(look) > -2.0
		var seen := f == focus or (ahead and town.in_sight(at.x, at.z))
		if f == focus and _rig.back < 0.7:
			seen = false
		s.update(at, yaw if own else lerp_angle(f.was_yaw, f.yaw, k), pitch if own else lerpf(f.was_pitch, f.pitch, k), dt, seen, far)
		if s.stepped:
			if own:
				sounds.own("step")
			elif to.length_squared() < 700.0:
				sounds.at("step", at, c, 1.6)
		if s.visible and to.length_squared() < 1600.0:
			effects.shade(at, 0.62 if f.alive else 0.85)
	for n in _frags.size():
		var on := n < fight.frags.size()
		_frags[n].visible = on
		if on:
			_frags[n].position = fight.frags[n].was.lerp(fight.frags[n].at, k)
			_frags[n].rotation.x += dt * 9.0
	if controls.down.frag and me.alive and me.frags > 0:
		_arc()
	var owners := PackedInt32Array()
	var leans := PackedFloat32Array()
	var fought := PackedByteArray()
	for q in fight.flags:
		owners.append(q.owner)
		leans.append(q.lean)
		fought.append(1 if q.n[0] and q.n[1] else 0)
	town.flags(owners, leans, fought, dt)
	if fight.tick % 10 == 0:
		town.boxes(fight.boxes)
	effects.update(dt)


## Where a grenade would fly.
func _arc() -> void:
	var q := Match.Frag.new()
	Match.toss_from(me, q)
	for n in 44:
		fight.drift(q, Match.TICK)
		if n % 2:
			effects._put(Vector3.ZERO, Vector3(Effects.SOFT, 0.07, 0), Vector3.ZERO, q.at, Color(1.0, 0.75, 0.3, 0.9))
