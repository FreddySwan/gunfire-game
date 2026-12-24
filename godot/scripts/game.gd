class_name Game extends Node3D
## One match on one map: runs it at an even pace, turns input into wishes of the player, and shows what came out.

signal left

## So many soldiers are drawn in every detail at the same time.
const FINE := 4

var valley: Valley
var town: Town
var rules: Rules
var fight: Match
## The connection, when the match runs on the server.
var net: Net
var me: Fighter
## Whoever the camera follows: the player, or a team-mate while they are out.
var focus: Fighter
var camera := Camera3D.new()
var controls := Controls.new()
var sounds := Sounds.new()
var music: Music
var effects: Effects
var gadgets: Gadgets
var hands: Hands
var meter: Meter
var hud: Hud
var deploy: Deploy
var missions: Missions
var menu: Menu
var yaw := 0.0
var pitch := 0.0
## Enemy below the crosshair, or -1, and the point to go for.
var on_foe := -1
var goal := 0
## Enemies that the team sees right now.
var spotted := {}
## Skins of the player: hat, face, suit, then one for each weapon.
var gear: Array = []

var _kit: Soldier.Kit
var _map: String
var _soldiers: Array[Soldier] = []
var _names: Array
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
var bag: Bag
## What the player did in a match against bots, for the reward: totals, then minutes, knockouts and points for each free class.
var _tally := {}
var _live := 0
var _moved := 0
## What the match has brought.
var _prize := {}
var _paused := false
var _ended := false
## When somebody of the team last saw an enemy, in steps.
var _seen_at := PackedInt32Array()
var _over := 0.0
## A new level is shown once.
var _risen := false
var _empty_t := 0.0
var _sim_ms := 0.0
var _auto := false
var _eyes := false
var _steps := 0.0
var _stride := 0.0
var _plan_t := 0
var _was_look := Vector2.ZERO


func _init(map: String, kit: Soldier.Kit, r: Rules, m: Music, meter_: Meter, online: Net = null) -> void:
	net = online
	_map = map
	_kit = kit
	rules = r
	music = m
	meter = meter_


func _ready() -> void:
	get_viewport().msaa_3d = Viewport.MSAA_DISABLED
	var p := Pack.new("res://baked/%s.bin" % _map)
	_names = p.head.names
	valley = Valley.new(p)
	town = Town.new(p, valley)
	add_child(town)
	p.close()
	effects = Effects.new(valley)
	add_child(effects)
	effects.clink.connect(func(at: Vector3) -> void: sounds.at("shell", at, camera.position))
	gadgets = Gadgets.new(town, effects, _kit)
	add_child(gadgets)
	if bag:
		gear = bag.gear()
	if net:
		net.paid.connect(paid)
	sounds.ground = "snow" if _map in ["peak", "glacier"] else "sand" if _map == "fair" else ""
	camera.near = 0.05
	camera.far = 1500.0
	camera.fov = 66.0
	add_child(camera)
	hands = Hands.new(_kit)
	camera.add_child(hands)
	add_child(sounds)
	add_child(controls)
	controls.pressed.connect(_pressed)
	# A demonstration for tests: bots play for everybody
	_auto = "--demo" in OS.get_cmdline_user_args()
	var flat := CanvasLayer.new()
	add_child(flat)
	hud = Hud.new(self)
	deploy = Deploy.new(self)
	menu = Menu.new(self)
	missions = Missions.new(self)
	_start()
	flat.add_child(hud)
	flat.add_child(missions)
	flat.add_child(deploy)
	flat.add_child(menu)


func _start() -> void:
	gadgets.clean()
	town.mend_all()
	if net:
		fight = Link.new(valley, rules, net)
		_cast()
		fight.choose(me, Prefs.kind, Prefs.arm)
	else:
		fight = Match.new(valley, rules, _names, 0, Prefs.level)
		me = fight.fighters[Prefs.side * Match.SQUAD]
		me.human = not _auto
		me.name = Prefs.name if Prefs.name else tr("You")
		if me.human:
			fight.choose(me, Prefs.kind, Prefs.arm)
		_cast()
	_tally = {ko = 0, out = 0, goals = 0, mins = 0, won = false, cls = range(5).map(func(_k: int) -> Array: return [0, 0, 0])}
	_live = 0
	_moved = 0
	_prize = {}
	_risen = false
	missions.start()
	if bag and not net:
		bag.begin()
	_ended = false
	_seen_at.resize(Match.SQUAD * 2)
	_seen_at.fill(-99)
	_face(me.yaw)
	_rig.reset(me.y)
	_over = 0.0
	hud.reset()
	deploy.close()
	meter.clear()


## Puts a figure on the map for everybody, in what they wear.
func _cast() -> void:
	for s in _soldiers:
		s.queue_free()
	_soldiers.clear()
	var link := fight as Link
	if link:
		link.recast = false
		me = link.fighters[link.you]
		gear = link.wears(link.you)
	focus = me
	for f in fight.fighters:
		var s := Soldier.new(_kit, f, link.wears(f.id) if link else gear if f == me else [])
		add_child(s)
		_soldiers.append(s)


func _face(to: float) -> void:
	_yaw_to = to
	_pitch_to = -0.05
	_soft = Vector2(to, -0.05)
	yaw = to
	pitch = -0.05
	_kick = Vector2.ZERO
	_kick_to = Vector2.ZERO


func map() -> String:
	return _map


func restart() -> void:
	_start()
	pause(false)


func _pressed(name: String) -> void:
	if name == "view":
		Prefs.first = not Prefs.first
		Prefs.save()
		_rig.reset(focus.y)
	else:
		pause(not _paused)


func pause(on: bool) -> void:
	if fight.phase == "done" and not on:
		return
	_paused = on
	controls.clear()
	controls.active = not on
	if on:
		Input.mouse_mode = Input.MOUSE_MODE_VISIBLE
		menu.open(tr("Pause"), "%s. %s" % [tr(valley.name), "%s: %s" % [tr("Room code"), net.room.get("code", "")] if net else tr("Play against bots")], false)
	else:
		menu.visible = false


func _notification(what: int) -> void:
	if not menu or not menu.is_inside_tree() or (what != NOTIFICATION_WM_GO_BACK_REQUEST and what != NOTIFICATION_APPLICATION_PAUSED):
		return
	# The back button opens the pause, and leaves the match from there
	if not _paused and fight.phase != "done":
		pause(true)
	elif what == NOTIFICATION_WM_GO_BACK_REQUEST:
		left.emit()


func _process(raw: float) -> void:
	var began := Time.get_ticks_usec()
	var dt := minf(raw, 0.1)
	# Fingers press buttons of a menu like a mouse. In the fight every finger counts for itself.
	Input.emulate_mouse_from_touch = _paused or deploy.visible
	# Others do not wait for somebody who looks at the menu
	if _paused and not net:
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
	sounds.right = camera.basis.x
	sounds.update(camera.position)
	hud.update(dt)
	deploy.update(dt)
	if _paused:
		controls.active = false
	music.turn(_mood())
	if fight.phase == "done":
		_over += dt
		if _over > 2.0 and not _ended:
			_ended = true
			_finish()
	meter.frame(raw, (Time.get_ticks_usec() - began) / 1000.0, _sim_ms, fight.phase == "live")


func _finish() -> void:
	var won := fight.winner == me.squad
	_paused = true
	controls.clear()
	controls.active = false
	Input.mouse_mode = Input.MOUSE_MODE_VISIBLE
	menu.open(tr("Your squad wins!" if won else "The other squad wins."), tr("Knocked out {a}, was out {b} times").format({a = me.kills, b = me.deaths}), true, Vault.reward(_prize, bag, rules) if bag else null)
	var r: Dictionary = _prize.get("r", {})
	if bag and r and int(r.level) > Bag.level_of(r.from) and not _risen:
		_risen = true
		_rise(r)


## The new level comes up shortly after the result of the match.
func _rise(r: Dictionary) -> void:
	await Thumbs.skins(self, _kit, rules)
	var face := await Thumbs.face(self, _kit, rules, Prefs.kind, me.squad, gear)
	await get_tree().create_timer(1.7).timeout
	if menu.visible and _risen:
		LevelUp.show_on(menu, r, bag, face, music)


func _mood() -> String:
	if fight.phase == "done":
		return "menu"
	if fight.phase == "ready":
		return "draw"
	return "hot" if fight.left < 60.0 or maxi(fight.score[0], fight.score[1]) > Match.GOAL * 0.88 else "live"


func zoomed() -> bool:
	return controls.zoom and me.alive and me.hand.w.kind != Rules.MELEE


## Turns the view: input, help for thumbs, and the push of shots.
func _look(dt: float) -> void:
	var assist := controls.touch and me.alive and fight.phase == "live"
	_assist += (float(assist and _near >= 0) - _assist) * Rig.ease_by(9.0, dt)
	var speed := Prefs.sens / (me.hand.w.zoom if zoomed() else 1.0) * (1.0 - 0.4 * _assist)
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


## The next weapon that can be used.
func _next_slot() -> int:
	for k in range(1, me.packs.size()):
		var n := (me.slot + k) % me.packs.size()
		if me.packs[n].ammo + me.packs[n].spare > 0:
			return n + 1
	return 0


## One step of the match, with the wishes of the player.
func _step() -> void:
	if me.human:
		var d := controls.down
		var g := me.hand.w
		me.yaw = yaw
		me.pitch = pitch
		me.mx = controls.move.x
		me.mz = controls.move.y
		# On a touch screen the weapon fires by itself once the crosshair has been on somebody for a moment
		_foe_t = _foe_t + Match.TICK if Prefs.auto and controls.touch and on_foe >= 0 and _foe_far < g.reach * 0.8 and me.hand.ammo > 0 else 0.0
		var fire: bool = d.fire or _foe_t > 0.13
		var slot := _next_slot() if controls.slot == 4 else controls.slot
		me.keys = (Fighter.FIRE if fire else 0) | (Fighter.JUMP if d.jump else 0) | (Fighter.RELOAD if d.reload else 0) | (Fighter.TOSS if controls.toss else 0) | (Fighter.SLIDE if d.slide else 0) \
			| (Fighter.CROUCH if d.crouch else 0) | (Fighter.SKILL if d.skill else 0) | (Fighter.ZOOM if zoomed() else 0) | (controls.kind << Fighter.NADE_BITS) | (slot << Fighter.SLOT_BITS)
		controls.toss = false
		controls.slot = 0
		_empty_t -= Match.TICK
		if fire and me.alive and me.hand.ammo + me.hand.spare <= 0 and _empty_t <= 0.0:
			_empty_t = 0.4
			sounds.own("empty")
	fight.step()
	if net and (fight as Link).recast:
		_cast()
	for e in fight.events:
		_event(e)
	_note()
	_plan_t += 1
	if net and net.broken and _plan_t % 60 == 0:
		hud.toast(tr("Connection lost. Reconnecting"))
	if _plan_t % 6 == 0:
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
		if f.squad == me.squad and f.alive and f.brain and f.brain._seen:
			spotted[f.brain._seen.id] = true
		elif f.squad != me.squad and (f.marked > 0.0 or fight.reveal[me.squad] > 0.0):
			spotted[f.id] = true
	if net:
		_scout()
	if on_foe >= 0:
		spotted[on_foe] = true


## Bots tell what they see. For people it is worked out: from the player and one team-mate after the other.
func _scout() -> void:
	var mate := fight.fighters[me.squad * Match.SQUAD + (_plan_t / 6) % Match.SQUAD]
	for f in fight.fighters:
		if f.squad == me.squad:
			continue
		for eye: Fighter in [me, mate]:
			if f.alive and eye.alive and _seen_at[f.id] < fight.tick - 6 and not f.unseen(eye.x, eye.z) and Vector2(f.x - eye.x, f.z - eye.z).length() < 55.0 \
					and Match.dir(eye.yaw, 0.0).dot(Vector3(f.x - eye.x, 0, f.z - eye.z)) > 0.0 and valley.can_see(eye.eye(), Vector3(f.x, f.y + 1.1, f.z)) and not fight.veiled(eye.eye(), Vector3(f.x, f.y + 1.1, f.z)):
				_seen_at[f.id] = fight.tick
		if f.alive and fight.tick - _seen_at[f.id] < 54:
			spotted[f.id] = true


## Counts what the player did, as the server does it in matches online. Without the server it is what gets paid.
func _note() -> void:
	var mine: Array = _tally.cls[me.kind.kin]
	var more := false
	if fight.phase == "live":
		_live += 1
		_moved += int(me.mx != 0.0 or me.mz != 0.0)
		if _live % 1800 == 0:
			_tally.mins += 1
			mine[0] += 1
			more = true
	for e in fight.events:
		if e.e == "ko" and e.by == me.id and e.to != me.id:
			_tally.ko += 1
			mine[1] += 1
			more = true
		elif e.e == "ko" and e.to == me.id:
			_tally.out += 1
		elif e.e == "take" and me.id in e.who:
			_tally.goals += 1
			mine[2] += 1
			more = true
		elif e.e == "done" and not net:
			_tally.won = e.squad == me.squad
			# Whoever only stood around has not earned anything
			if bag and _tally.mins and _moved >= 150 * _tally.mins:
				paid(await bag.finish(_tally))
			else:
				paid({})
	if more:
		missions.look(_tally)


## The reward can come after the last screen has opened.
func paid(m: Dictionary) -> void:
	# Its pictures are made on first use
	if m.get("r"):
		await Thumbs.skins(self, _kit, rules)
	_prize = m
	if _prize.get("p"):
		bag.p = _prize.p
	if _ended and is_inside_tree():
		_finish()


func _event(e: Dictionary) -> void:
	var ear := camera.position
	var who: Fighter = fight.fighters[e.i] if e.has("i") and not e.e in ["sentry", "clank"] else null
	var mine := who == me
	var here := Vector3(who.x, who.y + 1.0, who.z) if who else ear
	match e.e:
		"shot", "honk", "bonk":
			_shot(e, who, mine, ear)
		"hit":
			_hit(e)
		"ko":
			_ko(e, ear)
		"spawn":
			if mine:
				focus = me
				hud.banner("")
				_face(me.yaw)
				_rig.reset(me.y)
				sounds.own("deploy")
		"boom":
			effects.boom(e.at, e.r)
			sounds.at("boom", e.at, ear)
			_shake = maxf(_shake, 1.2 - ear.distance_to(e.at) / 14.0)
		"pop":
			if e.k == 2:
				effects.sparkle(e.at)
			sounds.at(["boom", "flour", "glitter", "burn"][e.k], e.at, ear)
		"toss":
			if mine:
				sounds.own("toss")
				hands.toss()
			else:
				sounds.at("toss", here, ear)
		"skill":
			_skill(e, who, mine, here, ear)
		"sentry":
			var from := gadgets.fired(e.i, e.a)
			effects.flash(from, 0.22)
			effects.bullet(from, e.b, Vector3.ZERO, "popper", true)
			sounds.at("sentry", e.a, ear)
		"clank":
			_sparks(e.at, 6)
			if e.by == me.id:
				sounds.own("metal")
				hud.mark(false, false)
				hud.number(e.at + Vector3(0, 0.3, 0), e.d, Color("b8c4cc"))
			else:
				sounds.at("metal", e.at, ear)
		"scrap":
			effects.boom(e.at, 1.6)
			effects.bits(e.at, 20, 4.5, [Color("4f5736"), Color("2b2e29"), Color("8a8f86"), Color("ffb45c")])
			sounds.at("scrap", e.at, ear)
			if e.by == me.id:
				hud.mark(false, true)
				hud.toast(tr("Sentry gun destroyed"))
			elif e.of == me.id:
				hud.toast(tr("Your sentry gun was destroyed"))
		"break":
			_broken(e.n, ear)
		"gone":
			town.break_prop(e.n, true)
		"mend":
			town.break_prop(e.n, false)
		"crate":
			effects.bits(e.at + Vector3(0, 0.8, 0), 24, 4.0, [Color("e9a92c"), Color("d0682f"), Color("4d8fc6"), Color("8fd45a")])
			var sound: String = "dud" if e.loot == "dud" else "spring" if e.loot == "spring" else "crate"
			if mine:
				sounds.own(sound)
				hud.toast(tr(LOOT[e.loot]))
			else:
				sounds.at(sound, here, ear)
		"points":
			if mine:
				hud.gain(e.n)
				if fight.phase == "live":
					sounds.own("coin")
		"chain":
			if mine:
				hud.banner(tr("Double knockout!" if e.n == 2 else "Triple knockout!" if e.n == 3 else "Unstoppable!"), tr("Bonus points"), 1.6)
		"assist":
			if mine:
				hud.toast(tr("You helped knock out {n}").format({n = fight.fighters[e.to].name}))
		"dazzled":
			if e.by == me.id:
				hud.mark(false, false)
				hud.toast(tr("{n} is dazzled").format({n = fight.fighters[e.to].name}))
		"take", "free":
			var ours: bool = e.squad == me.squad
			var name: String = valley.points[e.k].name
			if e.e == "take":
				hud.banner(tr("Point {s} taken" if ours else "Point {s} lost").format({s = name}), tr("Well done") if ours and me.id in e.who else "", 1.8)
				sounds.own("plant" if ours else "dud")
			elif not ours and not deploy.visible:
				hud.toast(tr("They are taking point {s}").format({s = name}))
		"live":
			hud.banner(tr("Go!"), tr("Take and hold the points"), 2.2)
			sounds.own("live")
			music.sting("go")
		"done":
			var won: bool = e.squad == me.squad
			music.sting("victory" if won else "defeat")
			hud.banner(tr("Victory!" if won else "Defeat"), tr(e.reason), 2.5)
			deploy.close()
		"ammo":
			if mine:
				hud.toast(tr("Ammo refilled"))
				sounds.own("ammo")
			else:
				sounds.at("ammo", here, ear)
		"reload":
			if mine:
				var w := me.hand.w
				var long := w.reload * me.kind.load
				sounds.reload("out", w)
				_later(long * 0.55, "in", w)
				_later(long * 0.83, "act", w)
		"slide", "jump":
			if mine:
				sounds.own(e.e)
			else:
				sounds.at(e.e, here, ear, 0.5)


const LOOT := {
	heal = "Field kit! +50 health", armor = "Armor plates! +50 armor", golden = "Your weapon turned golden!", reveal = "Your team can see everyone", rush = "Adrenaline!",
	jars = "Grenades! +1 of each kind", spring = "Booby trap!", dud = "The crate was empty.",
}


func _sparks(at: Vector3, n: int) -> void:
	for k in n:
		effects.spark(at, Vector3(randf_range(-3, 3), randf_range(0.5, 4), randf_range(-3, 3)))


func _shot(e: Dictionary, who: Fighter, mine: bool, ear: Vector3) -> void:
	var s := _soldiers[who.id]
	var w: Rules.Gun = rules.guns[e.w] if e.has("w") else who.hand.w
	# The server's answer to a shot that was already seen and heard: only the bullets are new
	var late: bool = e.get("late", false)
	if w.kind == Rules.MELEE:
		s.blow()
	elif not late:
		s.shot()
	var eyes := _eyes and who == focus
	if eyes and not late:
		if w.kind == Rules.MELEE:
			hands.blow()
		else:
			hands.shot(w.kick)
	if late:
		pass
	elif mine:
		sounds.shot_own(w)
		var k := (0.7 if controls.zoom else 1.0) * (0.8 if controls.touch else 1.0) * (1.2 if Vector2(me.vx, me.vz).length() > 3.0 else 1.0) * (1.0 - 0.2 * me.crouch)
		_kick_to.y = minf(0.32, _kick_to.y + w.kick * k)
		_kick_to.x += randf_range(-1.0, 1.0) * w.sway * k
		_kick_rest = 0.0
	else:
		sounds.shot(w, Vector3(who.x, who.y + 1.4, who.z), ear)
	if w.kind == Rules.MELEE:
		return
	var from := hands.muzzle() if eyes else s.muzzle()
	# Nobody sees shots that start and end out of sight
	var near := town.in_sight(from.x, from.z)
	if near and (s.visible or eyes) and not late:
		effects.flash(from, (0.16 if eyes else 0.22) + w.dmg * w.pellets * 0.0009)
		if who == focus and s._shape and s._shape.shell:
			var side := camera.basis.x
			effects.shell(hands.port() if eyes else s.on_gun(s._shape.port), side, s._shape.shell == "shot")
	if e.e == "honk":
		var d := Match.dir(e.yaw, e.pitch)
		for k in range(1, 5):
			effects.bits(from + d * k * 1.6, 4, 2.5, [Color("e9a92c"), Color("f2ecd9"), Color("d0682f")])
		return
	var p: Array = e.get("p", [])
	var flown := 0.0
	for k in range(0, p.size(), 3):
		# A piece that starts elsewhere belongs to a bullet that bounced or went through something
		var a: Vector3 = p[k]
		var b: Vector3 = p[k + 1]
		var own: bool = k == 0 or a.distance_to(p[0]) < 0.01
		if own:
			flown = 0.0
			a = from
		if near or town.in_sight(b.x, b.z):
			effects.bullet(a, b, p[k + 2], w.id, w.dmg < 24.0, flown)
		flown += a.distance_to(b)


func _hit(e: Dictionary) -> void:
	var by: Fighter = fight.fighters[e.by] if e.by >= 0 else null
	var to := fight.fighters[e.to]
	var from := Vector3(by.x, by.y + 1.4, by.z) if by else Vector3(e.at)
	_soldiers[e.to].struck(e.h, from)
	var soak: bool = e.a >= e.d * 0.6
	var kind := "lucky" if e.l else "head" if e.h else "guard" if e.g else "armor" if soak else "hit"
	if town.in_sight(to.x, to.z):
		effects.struck(e.at, from)
		if kind in ["guard", "armor"]:
			_sparks(e.at, 4)
	if by == me and to.squad != me.squad:
		if e.w != Match.BY_SENTRY:
			hud.mark(e.h or e.l, false)
			sounds.own(kind)
		hud.number(Vector3(to.x, to.y + 1.5, to.z), e.d, Ui.AMBER if e.h or e.l else Color("8fd0ff") if kind != "hit" else Ui.PAPER, e.h or e.l)
	if to == me:
		if by != me:
			hud.hurt(e.d - e.a, from)
		sounds.own("guard" if e.g else "armor" if soak else "hurt")
		_shake = minf(1.0, _shake + 0.12 + e.d / 130.0)


func _ko(e: Dictionary, ear: Vector3) -> void:
	var by: Fighter = fight.fighters[e.by] if e.by >= 0 else null
	var to := fight.fighters[e.to]
	hud.feed(by, to, e.w, e.h or e.l)
	var at := Vector3(to.x, to.y + 1.0, to.z)
	sounds.at("ko", at, ear)
	if to == me:
		hud.banner(tr("Knocked out"), tr("Knocked out by {n}").format({n = by.name}) if by and by != me else "", 2.2)
		deploy.by = by.name if by and by != me else ""
		controls.clear()
		focus = me
	elif by == me:
		hud.mark(e.h, true)
		hud.banner(tr("Knockout!"), tr("Critical hit") if e.l else to.name, 1.1)
		sounds.own("kill")


func _skill(e: Dictionary, who: Fighter, mine: bool, here: Vector3, ear: Vector3) -> void:
	var id := rules.skills[e.k].id
	var sound: String = {dash = "dash", blitz = "dash", jet = "dash", heal = "heal", scan = "scan", cloak = "scan", guard = "shield", siege = "shield"}.get(id, "deploy")
	if mine:
		sounds.own(sound)
	else:
		sounds.at(sound, here, ear)
	if id in ["dash", "blitz"] and town.in_sight(who.x, who.z):
		for k in 6:
			effects.puff(Vector3(who.x + randf() - 0.5, who.y + 0.2 + k * 0.2, who.z + randf() - 0.5), Vector3(-who.vx, 2, -who.vz) * 0.06, 0.2, 0.5, Color(0.5, 0.47, 0.4, 0.4))
	if id == "scan":
		gadgets.pulse(Vector3(who.x, who.y, who.z), who.squad == me.squad)
		var hit: Array = e.get("hit", [])
		if mine:
			hud.toast(tr("Enemies shown: {n}").format({n = hit.size()}))
		elif me.id in hit:
			hud.toast(tr("Enemy recon sees you"))


func _broken(n: int, ear: Vector3) -> void:
	town.break_prop(n, true)
	var q := valley.props[n]
	var at := Vector3(q.x, q.base + 0.7, q.z)
	if q.what == "barrel":
		return
	effects.bits(at, 34 if q.what == "tall" else 24, 3.4, [Color("94794a"), Color("6f5a35"), Color("b5986a"), Color("4f5736")])
	for k in 6:
		effects.puff(at + Vector3(cos(k) * 0.6, -0.3, sin(k) * 0.6), Vector3(cos(k), 0.9, sin(k)), 0.45, 1.0, Color(0.6, 0.52, 0.38, 0.6))
	sounds.at("smash", at, ear)


func _later(time: float, step: String, w: Rules.Gun) -> void:
	get_tree().create_timer(time).timeout.connect(func() -> void:
		if me.reload > 0.0 and me.hand.w == w:
			sounds.reload(step, w))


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
	if not me.alive and (not focus.alive or focus == me) and fight.phase == "live" and me.down > Deploy.LOOK_BACK:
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
	var zoom := zoomed() and f == me
	var hurry := 3.0 if f.dash > 0.0 else 1.3 if f.slide > 0.0 else f.sprint()
	_rush += (hurry - _rush) * Rig.ease_by(26.0 if f.dash > 0.0 else 9.0, dt)
	_shake = maxf(0.0, _shake - dt * 2.4)
	var fov := rad_to_deg(2.0 * atan(tan(deg_to_rad(66.0 + 6.0 * _rush) / 2.0) / (me.hand.w.zoom if zoom else 1.0)))
	camera.fov = lerpf(camera.fov, fov, Rig.ease_by(16.0, dt))
	_rig.third(valley, at, f.low(), y, p, zoom, dt)
	_eyes = f.alive and (Prefs.first or _rig.back < 0.7)
	var place := _rig.place
	if _eyes:
		var pace := Vector2(f.vx, f.vz).length()
		_stride += ((minf(1.0, pace / 6.0) if f.ground else 0.0) - _stride) * Rig.ease_by(8.0, dt)
		_steps += dt * (6.0 + pace * 0.75)
		var c := _stride * 0.016
		place = Vector3(at.x + cos(y) * cos(_steps) * c * 0.6, _rig._y + Fighter.EYE - _rig._low + (sin(_steps) ** 2.0 - 0.5) * c, at.z - sin(y) * cos(_steps) * c * 0.6)
	camera.position = place
	camera.rotation = Vector3(p + randf_range(-1, 1) * _shake * 0.012, y + randf_range(-1, 1) * _shake * 0.012, 0)
	town.look(camera.position)
	hands.visible = _eyes
	if _eyes:
		hands.update(f, gear if f == me else [], zoom, Vector2(angle_difference(_was_look.x, y), p - _was_look.y), camera.fov, dt)
	_was_look = Vector2(y, p)

	on_foe = -1
	_near = -1
	if me.alive and me.human:
		_aim(at, k)


func _aim(at: Vector3, k: float) -> void:
	var eye := Vector3(at.x, at.y + 1.5 - me.low(), at.z)
	var c := camera.position
	var d := Match.dir(yaw, pitch)
	var from := c if _eyes else c + d * maxf(0.0, (eye - c).dot(d))
	var far := valley.hit_t if valley.raycast(from.x, from.y, from.z, d.x, d.y, d.z, 90.0) else 90.0
	var best := 0.12
	for o in fight.fighters:
		if o.squad == me.squad or not o.alive or o.unseen(me.x, me.z):
			continue
		var there := o.was.lerp(Vector3(o.x, o.y, o.z), k)
		var low := o.low()
		var to := there + Vector3(0, 1.0 - low * 0.6, 0) - from
		var long := to.length()
		if long > 60.0 or to.x * d.x + to.z * d.z < 0.0 or fight.veiled(eye, there + Vector3(0, 1, 0)):
			continue
		var off := Vector2(angle_difference(yaw, atan2(-to.x, -to.z)), atan2(to.y, Vector2(to.x, to.z).length()) - pitch)
		var gap := Vector2(off.x, off.y * 0.7).length()
		if gap < best + 0.5 / long and valley.can_see(eye, there + Vector3(0, 1.1, 0)):
			best = gap
			_near = o.id
			_near_off = off
		var m := to.dot(d)
		var q := from + d * m - there
		var r := Vector2(q.x, q.z).length()
		if m < far and ((q.y > 0.0 and q.y < Match.BODY_TOP - low and r < 0.5) or Vector2(r, q.y - Match.HEAD_Y + low).length() < Match.HEAD_R):
			far = m
			on_foe = o.id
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
	var near := me.hand.w.zoom if zoomed() else 1.0
	# In a crowd only the closest ones are drawn in every detail
	var fars := PackedFloat32Array()
	for s in _soldiers:
		if s.visible:
			fars.append(s.position.distance_squared_to(c))
	fars.sort()
	var fine := sqrt(fars[FINE]) if fars.size() > FINE else INF
	for s in _soldiers:
		var f := s.f
		var own := f == me and f.alive and me.human
		var at := f.was.lerp(Vector3(f.x, f.y, f.z), k)
		if at.distance_squared_to(f.was) > 9.0:
			at = Vector3(f.x, f.y, f.z)
		var to := at - c
		var ahead := to.dot(look) > -2.0
		var seen := f == focus or (ahead and town.in_sight(at.x, at.z))
		if f == focus and _eyes:
			seen = false
		var veil := 0.0
		if f.uses("cloak"):
			veil = 0.55 if f.squad == me.squad else 0.97 if f.unseen(focus.x, focus.z) else 0.7
		s.update(at, yaw if own else lerp_angle(f.was_yaw, f.yaw, k), pitch if own else lerpf(f.was_pitch, f.pitch, k), dt, seen, to.length() / near if to.length() < fine else INF, veil)
		if s.stepped:
			if own:
				sounds.own("step")
			elif s.pace > 3.4 and to.length_squared() < 700.0 and not f.uses("cloak"):
				sounds.at("step", at, c)
		if s.visible and to.length_squared() < 1600.0 and veil < 0.8:
			effects.shade(at, 0.62 if f.alive else 0.85)
	gadgets.update(fight, k, dt, me.squad, focus.id if _eyes else -1)
	if controls.down.nade and me.alive and me.nades[controls.kind] > 0:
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
	var q := Match.Shell.new()
	var n := rules.nades[controls.kind]
	Match.toss_from(me, q, n.speed)
	for k in 48:
		if fight.drift(q, Match.TICK) and n.splat:
			break
		if k % 2:
			effects.soft(q.at, 0.07, Color(1.0, 0.75, 0.3, 0.9))
