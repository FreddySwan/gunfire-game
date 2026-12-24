class_name Match extends RefCounted
## The match itself: lives, shots, grenades, skills, capture points and the score. Follows src/sim/world.ts of the browser game.
## It draws nothing. What happened during a step is left in `events`.

const TICK := 1.0 / 30.0
const SQUAD := 8
const READY := 12.0
const LONG := 600.0
const GOAL := 250
const HOLD := 10.0
const RESPAWN := 5.0
const AUTO := 20.0

const HEAD_Y := 1.57
const HEAD_R := 0.28
const BODY_TOP := 1.36
const MEDIC := 1
const SNIPER := 3
## What a knockout was made with, when it was no weapon: a sentry gun, or a grenade by its number.
const BY_SENTRY := 99
const BY_NADE := 100
const LOOT := ["heal", "armor", "golden", "reveal", "rush", "jars", "spring", "dud"]
const SENTRY_R := 0.34
const SENTRY_TALL := 0.95
const SENTRY_EYE := 0.72
const SENTRY_REACH := 18.0


class Flag:
	var owner := -1
	## From -1 for all Raiders to 1 for all Wardens.
	var lean := 0.0
	var n := PackedInt32Array([0, 0])


## A grenade, or the shell of a launcher.
class Shell:
	var id := 0
	var by := 0
	var kind := 0
	var at := Vector3.ZERO
	var was := Vector3.ZERO
	var v := Vector3.ZERO
	var fuse := 1.6
	var dmg := 60.0
	var contact := false
	var blast := 4.2
	var burn := false
	## What it is called when it knocks somebody out.
	var w := BY_NADE


## What a smoke grenade, a fire or a medic leaves behind.
class Zone:
	var id := 0
	## flour, sauce or care
	var kind := ""
	var by := 0
	var at := Vector3.ZERO
	var r := 1.0
	var t := 0.0


class Sentry:
	var id := 0
	var by := 0
	var at := Vector3.ZERO
	var yaw := 0.0
	var hp := 110.0
	var t := 0.0
	var fire := 0.7


class Crate:
	var id := 0
	var x := 0.0
	var z := 0.0
	## Height above the floor while it falls.
	var y := 14.0


class Damage:
	var d := 0.0
	var head := false
	var at := Vector3.ZERO


var valley: Valley
var rules: Rules
var fighters: Array[Fighter] = []
var flags: Array[Flag] = []
var shells: Array[Shell] = []
var zones: Array[Zone] = []
var sentries: Array[Sentry] = []
var crates: Array[Crate] = []
var boxes := PackedFloat32Array()
var phase := "ready"
var left := READY
var time := 0.0
var score := PackedInt32Array([0, 0])
## Seconds that a side sees all enemies.
var reveal := PackedFloat32Array([0, 0])
var winner := -1
var tick := 0
var events: Array[Dictionary] = []
var rng := RandomNumberGenerator.new()
## 0 easy, 1 normal, 2 hard.
var level := 1
## Smoke that hides people: place and radius of each cloud.
var clouds: Array[Vector4] = []
var _held := [0.0, 0.0]
var _next := 1
var _crate_t := 10.0
var _zone_t := 0.0
## Broken props and the seconds until they stand again.
var _mends := {}
## What the last _strike found.
var _hit_t := 0.0
var _hit_head := false


func _init(v: Valley = null, r: Rules = null, names: Array = [], seed: int = 0, how_hard := 1) -> void:
	if not v:
		return
	valley = v
	rules = r
	level = how_hard
	v.mend_all()
	if seed:
		rng.seed = seed
	for p in v.points:
		flags.append(Flag.new())
	boxes.resize(v.ammo_spots.size())
	var pool := names.duplicate()
	for i in SQUAD * 2:
		var f := Fighter.new()
		f.id = i
		f.squad = 0 if i < SQUAD else 1
		f.name = pool.pop_at(rng.randi() % pool.size())
		f.brain = Brain.new()
		f.alive = false
		f.kind = r.classes[0]
		f.next_kind = f.kind
		f.base_kind = f.kind
		fighters.append(f)
	for f in fighters:
		f.brain.dress(self, f)
		spawn(f)


static func dir(yaw: float, pitch: float) -> Vector3:
	var c := cos(pitch)
	return Vector3(-sin(yaw) * c, sin(pitch), -cos(yaw) * c)


# --- Lives ---


## Before the match it counts at once. Later it waits for the next life, where a class with a price is paid for.
func choose(f: Fighter, n: int, arm: int) -> void:
	var c := rules.classes[n]
	if c.price > f.points:
		return
	f.next_kind = c
	f.next_arm = clampi(arm, 0, c.arms.size() - 1)
	if c.price == 0:
		f.base_kind = c
		f.base_arm = f.next_arm
	if phase == "ready":
		_kit(f)


func can_spawn(squad: int, at: int) -> bool:
	return at < 0 or (at < flags.size() and flags[at].owner == squad and flags[at].n[1 - squad] == 0)


## Says where to come back, and that somebody is ready to. Before the match only the second part matters.
func deploy(f: Fighter, at: int) -> void:
	f.at = at
	f.ready = true


## Class, weapons and armor for a new life.
func _kit(f: Fighter) -> void:
	if f.next_kind.price > f.points:
		f.next_kind = f.base_kind
		f.next_arm = f.base_arm
	var c := f.next_kind
	f.points -= c.price
	f.kind = c
	f.arm = f.next_arm
	f.armor = c.armor
	f.hp = c.hp
	f.nades.fill(0 if c.price else 1)
	f.cool = 0.0
	f.act = 0.0
	_arm(f, c.arms[f.arm], false)
	# The next life is free again unless they ask for more
	if c.price:
		f.next_kind = f.base_kind
		f.next_arm = f.base_arm


func _arm(f: Fighter, w: int, gold: bool) -> void:
	var all: Array[int] = [w]
	if f.kind.second >= 0:
		all.append(f.kind.second)
	if rules.guns[w].kind != Rules.MELEE:
		all.append(rules.melee)
	f.packs.clear()
	for q in all:
		var p := Fighter.Arm.new()
		p.w = rules.guns[q]
		p.gold = gold and f.packs.is_empty()
		p.ammo = p.mag()
		p.spare = p.ammo * p.w.spare
		f.packs.append(p)
	f.forced = false
	_hold_arm(f, 0)
	f.fire = 0.25


func _hold_arm(f: Fighter, slot: int) -> void:
	f.slot = slot
	f.hand = f.packs[slot]
	f.reload = 0.0
	f.heat = 0.0
	f.fire = 0.35


## Takes out another weapon. An empty one stays where it is.
func swap(f: Fighter, slot: int) -> bool:
	if slot < 0 or slot >= f.packs.size() or slot == f.slot or f.packs[slot].ammo + f.packs[slot].spare <= 0:
		return false
	f.forced = false
	_hold_arm(f, slot)
	events.append({e = "swap", i = f.id})
	return true


func spawn(f: Fighter) -> void:
	var at := f.at if can_spawn(f.squad, f.at) else -1
	var best := Vector3.ZERO
	var top := -INF
	if at < 0:
		for s: Array in valley.spawns[f.squad]:
			var q := -_crowd(s[0], s[1])
			if q > top:
				top = q
				best = Vector3(s[0], s[2], s[1])
	else:
		var p: Valley.Spot = valley.points[at]
		for n in 14:
			var c := valley.center(p.landing[rng.randi() % p.landing.size()])
			var q := -_crowd(c.x, c.y) * 100.0
			for o in fighters:
				if o.alive and o.squad != f.squad:
					var far := Vector2(o.x - c.x, o.z - c.y).length()
					q -= maxf(0.0, 40.0 - far)
					if far < 60.0 and valley.can_see(o.eye(), Vector3(c.x, valley.floor_at(c.x, c.y) + 1.5, c.y)):
						q -= 45.0
			if q > top:
				top = q
				best = Vector3(c.x, _face(c.x, c.y, at), c.y)
	f.x = best.x
	f.z = best.z
	f.y = valley.floor_at(f.x, f.z)
	f.yaw = best.y
	f.pitch = 0.0
	f.aim_yaw = f.yaw
	f.aim_pitch = 0.0
	f.vx = 0.0
	f.vy = 0.0
	f.vz = 0.0
	f.ground = true
	f.jumps = 0
	f.lift = false
	f.slide = 0.0
	f.run = 0.0
	f.crouch = 0.0
	f.vault = 0.0
	f.dash = 0.0
	f.alive = true
	f.rush = 0.0
	f.slow = 0.0
	f.marked = 0.0
	f.blind = 0.0
	f.chain = 0
	f.chain_t = 0.0
	f.hit_by.clear()
	f.hurt = 9.0
	f.down = 0.0
	f.ready = false
	f.at = -1
	f.toss = 0.0
	f.safe = 2.5 if phase == "live" else 0.0
	f.was = Vector3(f.x, f.y, f.z)
	f.was_yaw = f.yaw
	f.was_pitch = 0.0
	_kit(f)
	f.brain.wake(self, f)
	if phase == "live":
		events.append({e = "spawn", i = f.id, at = at})


## Yaw that looks along the way to a point.
func _face(x: float, z: float, at: int) -> float:
	var n := valley.next_step(x, z, at)
	return atan2(-(n.x - x), -(n.y - z))


## How many people stand close to a place.
func _crowd(x: float, z: float) -> float:
	var n := 0.0
	for o in fighters:
		if o.alive and Vector2(o.x - x, o.z - z).length() < 1.5:
			n += 1.0
	return n


func _earn(f: Fighter, n: int) -> void:
	f.points += n
	events.append({e = "points", i = f.id, n = n})


# --- Step ---


func step() -> void:
	events.clear()
	tick += 1
	time += TICK
	left -= TICK
	if phase == "ready":
		# Nobody has to wait for the clock once everybody is ready
		var wait := false
		for f in fighters:
			if f.human and not f.ready:
				wait = true
		if not wait:
			left = minf(left, 2.0)
		if left <= 0.0:
			_begin()
	var live := phase == "live"
	reveal[0] = maxf(0.0, reveal[0] - TICK)
	reveal[1] = maxf(0.0, reveal[1] - TICK)
	for f in fighters:
		f.was = Vector3(f.x, f.y, f.z)
		f.was_yaw = f.yaw
		f.was_pitch = f.pitch
		if not f.human:
			f.brain.think(self, f, TICK)
		if f.alive:
			_apply(f)
			f.rush = maxf(0.0, f.rush - TICK)
			f.slow = maxf(0.0, f.slow - TICK)
			f.marked = maxf(0.0, f.marked - TICK)
			f.act = maxf(0.0, f.act - TICK)
			f.blind = maxf(0.0, f.blind - TICK)
			f.chain_t = maxf(0.0, f.chain_t - TICK)
			f.hurt += TICK
			f.safe = maxf(0.0, f.safe - TICK)
			if live:
				var some := f.kind.hp * 0.6
				if f.hurt > 5.0 and f.hp < some:
					f.hp = minf(some, f.hp + 8.0 * TICK)
				if f.kind.num == MEDIC:
					_nurse(f)
		elif live:
			f.down += TICK
			if f.down >= RESPAWN and (f.ready or f.down >= AUTO):
				spawn(f)
	_fly()
	if live:
		_hold()
		_stock()
		_drop()
		_burn()
		_guard()
		_mend()
		var ahead := score[0] - score[1]
		if ahead and (maxi(score[0], score[1]) >= GOAL or left <= 0.0):
			phase = "done"
			winner = 0 if ahead > 0 else 1
			events.append({e = "done", squad = winner, reason = "Score reached" if left > 0.0 else "Time ran out"})


func _begin() -> void:
	phase = "live"
	left = LONG
	for f in fighters:
		f.ready = false
	for n in ceili(valley.crate_spots.size() * 0.6):
		_drop_crate()
	events.append({e = "live"})


## Medics heal whoever is close.
func _nurse(f: Fighter) -> void:
	for n in range(f.squad * SQUAD, (f.squad + 1) * SQUAD):
		var o := fighters[n]
		if o != f and o.alive and o.hp < o.kind.hp and Vector3(o.x - f.x, o.y - f.y, o.z - f.z).length_squared() < 36.0:
			o.hp = minf(o.kind.hp, o.hp + 5.0 * TICK)


## Broken cover comes back after a while, but never on top of somebody.
func _mend() -> void:
	for n: int in _mends.keys():
		_mends[n] -= TICK
		if _mends[n] > 0.0 or (tick + n) % 10:
			continue
		var p := valley.props[n]
		var free := true
		for f in fighters:
			if f.alive and Vector2(f.x - p.x, f.z - p.z).length() < 4.0:
				free = false
		for s in sentries:
			if Vector2(s.at.x - p.x, s.at.z - p.z).length() < 2.0:
				free = false
		if free:
			_mends.erase(n)
			valley.break_prop(n, false)
			events.append({e = "mend", n = n})


func _hold() -> void:
	var pull := PackedFloat32Array()
	pull.resize(flags.size() * 2)
	for q in flags:
		q.n[0] = 0
		q.n[1] = 0
	for f in fighters:
		# Nobody takes a point while flying over it
		if f.alive and f.y - valley.floor_at(f.x, f.z) < 2.4:
			var k := valley.point_at(f.x, f.z)
			if k >= 0:
				flags[k].n[f.squad] += 1
				pull[k * 2 + f.squad] += f.kind.take
	for k in flags.size():
		var q := flags[k]
		var more := q.n[1] - q.n[0]
		var owner := q.owner
		if more:
			var side := 1 if more > 0 else 0
			var rate := (1.0 + (clampf(pull[k * 2 + side] - pull[k * 2 + 1 - side], 1.0, 3.0) - 1.0) / 2.0) / 8.0 * TICK
			q.lean = clampf(q.lean + (rate if side else -rate), -1.0, 1.0)
			# Whoever takes a point first makes it neutral, then theirs
			if owner == 1 - side and (q.lean >= 0.0 if side else q.lean <= 0.0):
				q.owner = -1
				q.lean = 0.0
				_taken(k, side, false)
			elif owner != side and absf(q.lean) == 1.0:
				q.owner = side
				_taken(k, side, true)
		elif q.n[0] == 0:
			q.lean = move_toward(q.lean, 0.0 if owner < 0 else owner * 2.0 - 1.0, TICK / 16.0)
		if q.owner >= 0:
			_held[q.owner] += TICK
			if _held[q.owner] >= HOLD:
				_held[q.owner] -= HOLD
				score[q.owner] += 1


func _taken(k: int, side: int, full: bool) -> void:
	var who := []
	for f in fighters:
		if f.alive and f.squad == side and f.y - valley.floor_at(f.x, f.z) < 2.4 and valley.point_at(f.x, f.z) == k:
			who.append(f.id)
	events.append({e = "take" if full else "free", k = k, squad = side, who = who})
	for i: int in who:
		_earn(fighters[i], 200 if full else 100)
	for f in fighters:
		f.brain.replan()


## Ammo boxes fill the spare magazines of whoever walks over them.
func _stock() -> void:
	for k in boxes.size():
		if boxes[k] > 0.0:
			boxes[k] = maxf(0.0, boxes[k] - TICK)
	# Everybody looks around a few times a second
	for f in fighters:
		if not f.alive or (tick + f.id) % 4:
			continue
		for k in boxes.size():
			var at := valley.ammo_spots[k]
			if boxes[k] > 0.0 or absf(at.x - f.x) > 1.2 or Vector2(at.x - f.x, at.y - f.z).length() > 1.2 or absf(f.y - valley.floor_at(at.x, at.y)) > 1.2:
				continue
			if refill(f):
				boxes[k] = 18.0
				events.append({e = "ammo", i = f.id})


## Adds a spare magazine to everything that fires, up to one and a half times the starting amount. False when there is no room.
func refill(f: Fighter) -> bool:
	var any := false
	for p in f.packs:
		var most := p.mag() * maxi(2, p.w.spare) * 1.5
		if p.w.kind == Rules.MELEE or p.spare >= floori(most):
			continue
		p.spare = floori(minf(most, p.spare + maxi(p.mag(), ceili(most / 6.0))))
		any = true
	# Whoever only had the spare weapon out because the main one was empty gets the main one back
	if any and f.forced:
		swap(f, 0)
	return any


static func spread_of(g: Rules.Gun, v: float, ground: bool, zoom: bool, heat: float, crouch: float) -> float:
	var running := clampf((v - 0.8) / 4.0, 0.0, 1.0)
	return (g.spread * (1.0 + (g.run - 1.0) * running) * (1.0 + g.bloom * heat) + (0.0 if ground or g.spread == 0.0 else 0.03)) * (0.55 if zoom else 1.0) * (1.0 - 0.3 * crouch)


## Running speed with everything that changes it.
static func speed_of(f: Fighter) -> float:
	if f.uses("siege"):
		return 0.0
	return f.hand.w.speed * f.kind.speed * (1.35 if f.rush > 0.0 else 1.0) * (0.6 if f.slow > 0.0 and not f.guarded() else 1.0)


func _apply(f: Fighter) -> void:
	# Both hands are busy on a fence
	if f.vault > 0.0:
		f.keys &= ~(Fighter.FIRE | Fighter.TOSS | Fighter.SKILL)
	f.toss = maxf(0.0, f.toss - TICK)
	f.fire = maxf(0.0, f.fire - TICK)
	var dash := f.dash
	var slide := f.slide
	var up := f.ground
	f.move(valley, speed_of(f), phase != "live", TICK)
	if f.dash > dash:
		f.act = f.kind.skill.time
		events.append({e = "skill", i = f.id, k = f.kind.skill.num})
	if f.slide > 0.0 and slide <= 0.0:
		events.append({e = "slide", i = f.id})
	if up and not f.ground and (f.vy > 2.0 or f.vault > 0.0) and not f.lift:
		events.append({e = "jump", i = f.id})
	if phase != "live":
		return
	if f.keys & (Fighter.FIRE | Fighter.TOSS | Fighter.SKILL):
		f.safe = 0.0
	if f.keys & Fighter.SKILL and f.cool <= 0.0:
		_skill(f)
	var slot := (f.keys >> Fighter.SLOT_BITS) & 3
	if slot:
		swap(f, mini(slot, f.packs.size()) - 1)
	# With nothing left the next best weapon comes out by itself
	if f.hand.ammo + f.hand.spare <= 0 and f.fire <= 0.0:
		for k in f.packs.size():
			if f.packs[k].ammo + f.packs[k].spare > 0:
				f.forced = swap(f, k)
				break
	var p := f.hand
	var g := p.w
	var fire := f.keys & Fighter.FIRE != 0
	if f.reload > 0.0:
		f.reload -= TICK
		if f.reload <= 0.0:
			f.reload = 0.0
			var n := mini(p.mag() - p.ammo, p.spare)
			p.ammo += n
			p.spare -= n
	elif p.spare > 0 and (p.ammo <= 0 or (f.keys & Fighter.RELOAD and p.ammo < p.mag())):
		f.reload = g.reload * f.kind.load
		events.append({e = "reload", i = f.id})
	elif g.kind == Rules.MELEE:
		if fire and f.fire <= 0.0:
			f.fire = 1.0 / g.rate
			_swing(f, g)
	elif fire and f.fire <= 0.0 and p.ammo > 0:
		# Every weapon keeps firing at its own pace while the trigger is held
		f.fire = 1.0 / (g.rate * (0.7 + f.heat * 1.3 if g.ramp else 1.0))
		p.ammo -= 1
		_shoot(f, g)
	f.heat = clampf(f.heat + (TICK / 1.6 if fire and p.ammo > 0 and f.reload <= 0.0 else -TICK * 1.5), 0.0, 1.0)
	var kind := (f.keys >> Fighter.NADE_BITS) & 3
	if f.keys & Fighter.TOSS and f.nades[kind] > 0 and f.toss <= 0.0:
		f.nades[kind] -= 1
		f.toss = 0.8
		var q := Shell.new()
		q.id = _id()
		q.by = f.id
		q.kind = kind
		q.w = BY_NADE + kind
		q.fuse = rules.nades[kind].fuse
		toss_from(f, q, rules.nades[kind].speed)
		shells.append(q)
		events.append({e = "toss", i = f.id, k = kind})


func _id() -> int:
	_next += 1
	return _next


# --- Grenades and shells ---


## Where a grenade leaves the hand and how fast. The aiming line uses this too.
static func toss_from(f: Fighter, q: Shell, speed: float) -> void:
	var d := dir(f.aim_yaw, minf(1.4, f.aim_pitch + 0.12))
	q.at = Vector3(f.x + d.x * 0.5, f.y + 1.5 - f.low() + d.y * 0.3, f.z + d.z * 0.5)
	q.was = q.at
	q.v = Vector3(d.x * speed + f.vx * 0.4, d.y * speed + 1.5, d.z * speed + f.vz * 0.4)


## Moves a grenade by one step and bounces it. True when it touched something, and then `valley.hit_n` says which side.
func drift(q: Shell, dt: float) -> bool:
	q.v.y -= 16.0 * dt
	var long := maxf(1e-6, q.v.length())
	var d := q.v / long
	if not valley.raycast(q.at.x, q.at.y, q.at.z, d.x, d.y, d.z, long * dt):
		q.at += q.v * dt
		return false
	q.at += d * maxf(0.0, valley.hit_t - 0.02)
	if valley.hit_n.x:
		q.v.x *= -0.5
	elif valley.hit_n.z:
		q.v.z *= -0.5
	else:
		q.v = Vector3(q.v.x * 0.7, q.v.y * -0.45, q.v.z * 0.7)
	return true


func _launch(f: Fighter, g: Rules.Gun, yaw: float, pitch: float) -> void:
	var speed := g.shell if g.shell else 21.0
	var fast := speed > 30.0
	var d := dir(yaw, minf(1.4, pitch + (0.02 if fast else 0.12)))
	var q := Shell.new()
	q.id = _id()
	q.by = f.id
	q.at = Vector3(f.x + d.x * 0.5, f.y + 1.5 - f.low() + d.y * 0.3, f.z + d.z * 0.5)
	q.was = q.at
	q.v = Vector3(d.x * speed + f.vx * 0.4, d.y * speed + (0.0 if fast else 1.5), d.z * speed + f.vz * 0.4)
	q.fuse = 2.2
	q.dmg = g.dmg * _force(f)
	q.contact = true
	q.blast = g.blast if g.blast else 4.2
	q.burn = g.burn
	q.w = g.num
	shells.append(q)


func _fly() -> void:
	for k in range(shells.size() - 1, -1, -1):
		var q := shells[k]
		q.was = q.at
		q.fuse -= TICK
		var hit := drift(q, TICK)
		var pop := q.fuse <= 0.0 or (hit and q.contact) or (hit and valley.hit_n.y and rules.nades[q.kind].splat)
		var by := fighters[q.by]
		if q.contact and not pop:
			for n in range((1 - by.squad) * SQUAD, (2 - by.squad) * SQUAD):
				var o := fighters[n]
				if o.alive and Vector3(o.x - q.at.x, o.y + 0.9 - q.at.y, o.z - q.at.z).length() < 0.95:
					pop = true
		if pop:
			shells.remove_at(k)
			_pop(q, by)


func _pop(q: Shell, by: Fighter) -> void:
	var kind := rules.nades[q.kind].id
	var floor_y := valley.floor_at(q.at.x, q.at.z)
	if kind == "jar":
		_explode(Vector3(q.at.x, maxf(0.1, q.at.y), q.at.z), q.blast, q.dmg, by, q.w)
		if q.burn:
			_zone("sauce", q.by, Vector3(q.at.x, floor_y, q.at.z), 1.7, 3.5)
		return
	events.append({e = "pop", at = q.at, k = q.kind})
	if kind == "glitter":
		_dazzle(q)
	elif kind == "flour":
		# Smoke smothers fire, and nothing catches fire where smoke hangs
		for n in range(zones.size() - 1, -1, -1):
			var z := zones[n]
			if z.kind == "sauce" and Vector2(z.at.x - q.at.x, z.at.z - q.at.z).length() <= 3.6 + z.r * 0.6:
				zones.remove_at(n)
		_zone("flour", q.by, Vector3(q.at.x, floor_y + 1.1, q.at.z), 3.6, 10.0)
	else:
		for z in zones:
			if z.kind == "flour" and Vector2(z.at.x - q.at.x, z.at.z - q.at.z).length() < z.r:
				return
		_zone("sauce", q.by, Vector3(q.at.x, floor_y, q.at.z), 2.7, 6.0)


func _zone(kind: String, by: int, at: Vector3, r: float, t: float) -> void:
	var z := Zone.new()
	z.id = _id()
	z.kind = kind
	z.by = by
	z.at = at
	z.r = r
	z.t = t
	zones.append(z)


func _dazzle(q: Shell) -> void:
	var by := fighters[q.by]
	for f in fighters:
		if not f.alive or (f.squad == by.squad and f != by):
			continue
		var eye := f.eye()
		var to := q.at - eye
		var d := maxf(0.1, to.length())
		if d > 24.0 or not valley.can_see(eye, q.at + Vector3(0, 0.1, 0)) or veiled(eye, q.at):
			continue
		var facing := dir(f.yaw, f.pitch).dot(to) / d
		var t := 2.4 * (1.0 if facing > 0.45 else 0.5 if facing > -0.1 else 0.15) * (1.0 - d / 24.0 * 0.5)
		f.blind = maxf(f.blind, t)
		if f != by and t > 0.8:
			events.append({e = "dazzled", by = by.id, to = f.id})
			f.hit_by[by.id] = time


## Whether smoke hides one place from another.
func veiled(a: Vector3, b: Vector3) -> bool:
	for c in clouds:
		var m := Vector3(c.x, c.y, c.z)
		if Geometry3D.get_closest_point_to_segment(m, a, b).distance_to(m) < c.w * 0.85:
			return true
	return false


func _burn() -> void:
	clouds.clear()
	for k in range(zones.size() - 1, -1, -1):
		var z := zones[k]
		z.t -= TICK
		if z.t <= 0.0:
			zones.remove_at(k)
		elif z.kind == "flour" and z.t > 0.8:
			clouds.append(Vector4(z.at.x, z.at.y, z.at.z, z.r))
	_zone_t -= TICK
	if _zone_t > 0.0:
		return
	_zone_t = 0.25
	for z: Zone in zones.duplicate():
		if z.kind == "flour":
			continue
		var by := fighters[z.by]
		for f in fighters:
			if not f.alive or Vector2(f.x - z.at.x, f.z - z.at.z).length() > z.r:
				continue
			if z.kind == "care":
				if f.squad == by.squad and absf(f.y - z.at.y) < 1.5:
					f.hp = maxf(f.hp, minf(f.kind.hp, f.hp + 14.0 * 0.25))
			elif (f == by or f.squad != by.squad) and absf(f.y - z.at.y) <= 0.9:
				hurt(f, by, 22.0 * 0.25, false, Vector3(f.x, f.y + 0.6, f.z), BY_NADE + 3, Vector3(by.x, 0, by.z))


func _explode(at: Vector3, r: float, dmg: float, by: Fighter, w: int) -> void:
	events.append({e = "boom", at = at, r = r})
	for f in fighters:
		if not f.alive or (f.squad == by.squad and f != by):
			continue
		var d := Vector3(f.x, f.y + 0.8, f.z) - at
		var far := maxf(0.1, d.length())
		if far > r:
			continue
		d /= far
		if far > 0.6 and valley.raycast(at.x, at.y + 0.2, at.z, d.x, d.y, d.z, far - 0.3):
			continue
		var k := 1.0 - far / r * 0.75
		f.vx += d.x * 8.0 * k
		f.vz += d.z * 8.0 * k
		f.vy = maxf(f.vy, 4.0 * k)
		f.ground = false
		hurt(f, by, dmg * k * (0.5 if f == by else 1.0), false, Vector3(f.x, f.y + 1.0, f.z), w, at)
	for s: Sentry in sentries.duplicate():
		var d := (s.at + Vector3(0, 0.5, 0)).distance_to(at)
		if d < r and fighters[s.by].squad != by.squad:
			_wear(s, dmg * (1.0 - d / r * 0.5), by)
	# Cover in the open takes twice as much, but a wall in between protects it
	var from := at + Vector3(0, 0.1, 0)
	var c := valley.cell_at(at.x, at.z)
	var wide := ceili(r / Valley.CELL) + 1
	for j in range(-wide, wide + 1):
		for i in range(-wide, wide + 1):
			var e := c + j * valley.w + i
			var n := valley.prop_in[e] if c >= 0 and e >= 0 and e < valley.prop_in.size() else -1
			if n < 0 or valley.props[n].tough <= 0.0:
				continue
			var p := valley.props[n]
			var d := Vector3(p.x, p.base + 0.6, p.z) - at
			var far := maxf(0.1, d.length())
			if far - 0.9 >= r:
				continue
			d /= far
			if not valley.raycast(from.x, from.y, from.z, d.x, d.y, d.z, far) or valley.prop_hit(from, d, valley.hit_t) == n:
				chip(n, dmg * 2.0 * (1.0 - maxf(0.0, far - 0.9) / r), by)


## Damages a prop. Wood falls apart, a barrel goes off and can set off its neighbours.
func chip(n: int, dmg: float, by: Fighter) -> void:
	if n < 0 or valley.props[n].tough <= 0.0:
		return
	var p := valley.props[n]
	p.tough -= dmg
	if p.tough > 0.0:
		return
	valley.break_prop(n, true)
	_mends[n] = 75.0
	events.append({e = "break", n = n})
	if p.what == "barrel":
		_explode(Vector3(p.x, p.base + 0.6, p.z), 4.2, 75.0, by, BY_NADE)


# --- Weapons ---


static func _force(f: Fighter) -> float:
	return 1.25 if f.hand.gold else 1.0


func _swing(f: Fighter, g: Rules.Gun) -> void:
	_uncloak(f)
	events.append({e = "bonk", i = f.id})
	var o := f.eye()
	# A swing is wide: the middle counts first, then both sides of it
	for side: float in [0.0, -0.18, 0.18, -0.36, 0.36]:
		var d := dir(f.aim_yaw + side, f.aim_pitch)
		var hit := _strike(f, o, d, g.reach, {})
		if not hit:
			continue
		var t := _hit_t
		if valley.raycast(o.x, o.y, o.z, d.x, d.y, d.z, t):
			continue
		var back := absf(angle_difference(hit.yaw, f.aim_yaw)) < 0.9
		hit.vx += d.x * 5.0
		hit.vz += d.z * 5.0
		hurt(hit, f, g.dmg * (2.0 if back else 1.0), back, Vector3(hit.x, hit.y + 1.2, hit.z), g.num, Vector3(f.x, 0, f.z))
		return
	var d := dir(f.aim_yaw, f.aim_pitch)
	var solid := valley.raycast(o.x, o.y, o.z, d.x, d.y, d.z, g.reach)
	var far := valley.hit_t if solid else g.reach
	var gun := _sentry_hit(f, o, d, far)
	if gun:
		_wear(gun, g.dmg * 1.5, f)
	elif solid:
		chip(valley.prop_hit(o, d, far), g.dmg, f)


func _shoot(f: Fighter, g: Rules.Gun) -> void:
	# The flash of a hunter's shot shows everybody where it came from
	if f.kind.skill.id == "cloak":
		_uncloak(f)
		if f.slot == 0:
			f.marked = maxf(f.marked, 2.5)
	var wide := spread_of(g, sqrt(f.vx * f.vx + f.vz * f.vz), f.ground, f.keys & Fighter.ZOOM != 0, f.heat, f.crouch)
	if g.kind == Rules.LOB:
		events.append({e = "shot", i = f.id, w = g.num, p = []})
		_launch(f, g, f.aim_yaw + rng.randf_range(-wide, wide), f.aim_pitch + rng.randf_range(-wide, wide))
		return
	if g.kind == Rules.HONK:
		_honk(f, g)
		return
	var power := g.dmg * _force(f)
	var dealt := {}
	## Place, end and side of what stopped it, for every stretch of every bullet
	var lines: Array[Vector3] = []
	for n in g.pellets:
		var a := rng.randf() * TAU
		var r := sqrt(rng.randf()) * wide
		var d := dir(f.aim_yaw + cos(a) * r, f.aim_pitch + sin(a) * r)
		var o := f.eye()
		var rest := g.reach
		var force := 1.0
		# Goes round again only for wood that lets the bullet through
		for hole in 4:
			var solid := valley.raycast(o.x, o.y, o.z, d.x, d.y, d.z, rest)
			var far := valley.hit_t if solid else rest
			var side := valley.hit_n if solid else Vector3.ZERO
			var post := _sentry_hit(f, o, d, far)
			if post:
				far = _hit_t
				side = Vector3.ZERO
			var hit: Fighter = null
			if g.pierce:
				# Keeps going: hurts everyone on the line
				var seen := {}
				while true:
					var q := _strike(f, o, d, far, seen)
					if not q:
						break
					seen[q.id] = true
					_deal(dealt, q, power * force, o + d * _hit_t)
			else:
				hit = _strike(f, o, d, far, {})
			var t := _hit_t if hit else far
			lines.append(o)
			lines.append(o + d * t)
			lines.append(Vector3.ZERO if hit else side)
			if hit:
				_deal(dealt, hit, power * force * maxf(0.55, 1.0 - maxf(0.0, g.reach - rest + t - g.reach * 0.35) / g.reach), o + d * t)
				break
			if post:
				_wear(post, power * force * g.wreck, f)
				break
			if not solid:
				break
			var prop := valley.prop_hit(o, d, t)
			if prop < 0:
				break
			# Wood takes some of the force and lets the rest through. Everything else stops the bullet
			var soft := valley.props[prop].left
			var end := valley.through(prop, o, d, t) + 0.02
			chip(prop, power * force * g.wreck, f)
			if soft == 0.0 or hole == 3 or end >= rest:
				break
			if not g.punch:
				force *= soft
			rest -= end
			o += d * end
	events.append({e = "shot", i = f.id, w = g.num, p = lines})
	for q: Fighter in dealt:
		var o: Damage = dealt[q]
		hurt(q, f, o.d, o.head, o.at, g.num, Vector3(f.x, 0, f.z))
		if g.slow and not q.guarded():
			q.slow = g.slow
		if g.mark:
			q.marked = g.mark
		elif f.kind.num == SNIPER:
			q.marked = maxf(q.marked, 2.5)
		if g.rush:
			f.rush = maxf(f.rush, g.rush)
		if g.heal and f.alive:
			f.hp = minf(f.kind.hp, f.hp + o.d * g.heal)


## Collects what one shot does to somebody.
func _deal(dealt: Dictionary, q: Fighter, dmg: float, at: Vector3) -> void:
	var o: Damage = dealt.get(q)
	if not o:
		o = Damage.new()
		o.at = at
		dealt[q] = o
	o.d += dmg * (1.8 if _hit_head else 1.0)
	o.head = o.head or _hit_head


func _honk(f: Fighter, g: Rules.Gun) -> void:
	events.append({e = "honk", i = f.id, w = g.num, yaw = f.aim_yaw, pitch = f.aim_pitch})
	var d := dir(f.aim_yaw, f.aim_pitch)
	for n in range((1 - f.squad) * SQUAD, (2 - f.squad) * SQUAD):
		var o := fighters[n]
		var to := Vector3(o.x - f.x, o.y - f.y, o.z - f.z)
		var far := maxf(0.01, to.length())
		if not o.alive or far > g.reach:
			continue
		to /= far
		if to.dot(d) < 0.85 or valley.raycast(f.x, f.y + 1.5, f.z, to.x, to.y, to.z, far):
			continue
		var k := 1.0 - far / g.reach * 0.6
		if not o.guarded():
			o.vx += to.x * 19.0 * k
			o.vz += to.z * 19.0 * k
			o.vy = 5.0
			o.ground = false
			o.vault = 0.0
		hurt(o, f, g.dmg * _force(f) * k, false, Vector3(o.x, o.y + 1.0, o.z), g.num, Vector3(f.x, 0, f.z))


## The first enemy on a line, or null.
func _strike(by: Fighter, o: Vector3, d: Vector3, far: float, skip: Dictionary) -> Fighter:
	var best: Fighter = null
	_hit_t = far
	var a := d.x * d.x + d.z * d.z
	for n in range((1 - by.squad) * SQUAD, (2 - by.squad) * SQUAD):
		var f := fighters[n]
		if not f.alive:
			continue
		var lx := f.x - o.x
		var lz := f.z - o.z
		var flat := lx * lx + lz * lz
		var b := lx * d.x + lz * d.z
		# Far off the line
		if b < -1.0 or flat * a - b * b > 0.3 * a or skip.has(f.id):
			continue
		var low := f.low()
		var ly := f.y + HEAD_Y - low - o.y
		var m := b + ly * d.y
		var off := flat + ly * ly - m * m
		if m > 0.0 and off < HEAD_R * HEAD_R:
			var t := m - sqrt(HEAD_R * HEAD_R - off)
			if t < _hit_t:
				best = f
				_hit_t = maxf(0.0, t)
				_hit_head = true
		var q := b * b - a * (flat - Fighter.RADIUS * Fighter.RADIUS)
		if a > 1e-6 and q > 0.0:
			var t := (b - sqrt(q)) / a
			var y := o.y + d.y * t
			if t > 0.0 and t < _hit_t and y > f.y and y < f.y + BODY_TOP - low:
				best = f
				_hit_t = t
				_hit_head = false
	return best


## `w` is what did it, and `from` where it came from.
func hurt(to: Fighter, by: Fighter, dmg: float, head: bool, at: Vector3, w: int, from: Vector3) -> void:
	if not to.alive or to.safe > 0.0 or phase != "live" or to.uses("blitz"):
		return
	var lucky := by != to and rng.randf() < 0.08
	# The open back of a heavy class
	var way := Vector2(from.x - to.x, from.z - to.z)
	var back := to.kind.heavy and way.length() > 0.2 and absf(angle_difference(to.yaw, atan2(-way.x, -way.y))) > 1.75
	var guard := not back and to.guarded()
	head = head or back
	var d := maxf(1.0, roundf(dmg * (2.0 if lucky else 1.0) * (0.4 if guard else 1.0) * (1.6 if back else 1.0)))
	var soak := 0.0 if back else minf(to.armor, roundf(d * to.kind.soak))
	_uncloak(to)
	to.armor -= soak
	to.hp -= d - soak
	to.hurt = 0.0
	events.append({e = "hit", by = by.id, to = to.id, w = w, d = d, a = soak, g = guard, l = lucky, h = head, at = at})
	if by != to:
		to.brain.on_hurt(by)
		if by.squad != to.squad:
			to.hit_by[by.id] = time
	if to.hp > 0.0:
		return
	to.hp = 0.0
	to.alive = false
	to.deaths += 1
	to.down = 0.0
	to.ready = false
	to.at = -1
	if by != to:
		by.kills += 1
		score[by.squad] += 1
	events.append({e = "ko", by = by.id, to = to.id, h = head, w = w, l = lucky})
	if by != to:
		_credit(by, to)


## Points for a knockout, for a quick row of them and for whoever helped.
func _credit(by: Fighter, to: Fighter) -> void:
	by.chain = by.chain + 1 if by.chain_t > 0.0 else 1
	by.chain_t = 6.0
	# A knockout at a point pays more: it is what the match is about
	var at := valley.point_at(to.x, to.z) >= 0 or valley.point_at(by.x, by.z) >= 0
	_earn(by, 100 + (50 if at else 0) + mini(3, by.chain - 1) * 50)
	if by.chain > 1:
		events.append({e = "chain", i = by.id, n = by.chain})
	for id: int in to.hit_by:
		var o := fighters[id]
		if o != by and time - float(to.hit_by[id]) < 8.0 and o.squad == by.squad:
			o.assists += 1
			_earn(o, 50)
			events.append({e = "assist", i = id, to = to.id})


# --- Skills ---


func _uncloak(f: Fighter) -> void:
	if f.uses("cloak"):
		f.act = 0.0


## Everything but dashes and the jetpack, which are part of the movement.
func _skill(f: Fighter) -> void:
	var s := f.kind.skill
	if s.dash or s.jet:
		return
	f.cool = s.cool
	f.act = s.time
	var e := {e = "skill", i = f.id, k = s.num}
	if s.id == "heal":
		_zone("care", f.id, Vector3(f.x, valley.floor_at(f.x, f.z), f.z), 3.4, s.time)
	elif s.id == "sentry":
		# In front of the feet, or right there when something is in the way
		var d := dir(f.yaw, 0.0)
		var far := maxf(0.0, valley.hit_t - 0.5) if valley.raycast(f.x, f.y + 0.4, f.z, d.x, 0.0, d.z, 2.4) else 1.8
		var at := Vector3(f.x + d.x * far, 0, f.z + d.z * far)
		var c := valley.cell_at(at.x, at.z)
		if c < 0 or absf(valley.heights[c] - f.y) >= 0.6:
			at = Vector3(f.x, 0, f.z)
			c = valley.cell_at(f.x, f.z)
		at.y = maxf(0.0, valley.heights[c])
		for k in range(sentries.size() - 1, -1, -1):
			if sentries[k].by == f.id:
				sentries.remove_at(k)
		var q := Sentry.new()
		q.id = _id()
		q.by = f.id
		q.at = at
		q.yaw = f.yaw
		q.t = s.time
		sentries.append(q)
	elif s.id == "scan":
		var hit := []
		for o in fighters:
			if o.alive and o.squad != f.squad and Vector2(o.x - f.x, o.z - f.z).length() < 30.0:
				o.marked = maxf(o.marked, s.time)
				hit.append(o.id)
		e.hit = hit
	events.append(e)


func _guard() -> void:
	for k in range(sentries.size() - 1, -1, -1):
		var s := sentries[k]
		s.t -= TICK
		s.fire -= TICK
		if s.t <= 0.0:
			sentries.remove_at(k)
			continue
		var by := fighters[s.by]
		var foe: Fighter = null
		var near := SENTRY_REACH
		var eye := s.at + Vector3(0, SENTRY_EYE, 0)
		for n in range((1 - by.squad) * SQUAD, (2 - by.squad) * SQUAD):
			var o := fighters[n]
			var d := Vector2(o.x - s.at.x, o.z - s.at.z).length()
			if o.alive and d < near and not o.unseen(s.at.x, s.at.z):
				var to := Vector3(o.x, o.y + 1.0 - o.low(), o.z)
				if valley.can_see(eye, to) and not veiled(eye, to):
					near = d
					foe = o
		if not foe:
			continue
		var off := angle_difference(s.yaw, atan2(-(foe.x - s.at.x), -(foe.z - s.at.z)))
		s.yaw += clampf(off, -4.5 * TICK, 4.5 * TICK)
		if absf(off) > 0.2 or s.fire > 0.0:
			continue
		s.fire = 0.2
		# Close targets are hit most of the time, far and fast ones less often
		var hit := rng.randf() < 0.85 - near / SENTRY_REACH * 0.3 - minf(0.25, Vector2(foe.vx, foe.vz).length() * 0.03)
		var to := Vector3(foe.x, foe.y + 1.0 - foe.low(), foe.z)
		var end := to if hit else to + Vector3(rng.randf() - 0.5, rng.randf() - 0.5, rng.randf() - 0.5) * 1.6
		events.append({e = "sentry", i = s.id, a = eye, b = end})
		if hit:
			hurt(foe, by, 7.0, false, to, BY_SENTRY, s.at)


## The first sentry gun of the other side on a line. Leaves the distance in `_hit_t`.
func _sentry_hit(by: Fighter, o: Vector3, d: Vector3, far: float) -> Sentry:
	var best: Sentry = null
	_hit_t = far
	for s in sentries:
		if fighters[s.by].squad == by.squad:
			continue
		var lx := s.at.x - o.x
		var lz := s.at.z - o.z
		var a := d.x * d.x + d.z * d.z
		var b := lx * d.x + lz * d.z
		var q := b * b - a * (lx * lx + lz * lz - SENTRY_R * SENTRY_R)
		if a < 1e-6 or q < 0.0:
			continue
		var t := (b - sqrt(q)) / a
		var y := o.y + d.y * t
		if t > 0.0 and t < _hit_t and y > s.at.y and y < s.at.y + SENTRY_TALL:
			best = s
			_hit_t = t
	return best


func _wear(s: Sentry, dmg: float, by: Fighter) -> void:
	if s.hp <= 0.0:
		return
	var d := roundf(dmg)
	s.hp -= d
	var at := s.at + Vector3(0, 0.6, 0)
	events.append({e = "clank", by = by.id, i = s.id, d = d, at = at})
	if s.hp > 0.0:
		return
	sentries.erase(s)
	events.append({e = "scrap", by = by.id, of = s.by, at = at})
	_earn(by, 50)


# --- Crates ---


func _drop_crate() -> void:
	var free: Array[Vector2] = []
	for q in valley.crate_spots:
		var taken := not valley.is_open(valley.cell_at(q.x, q.y))
		for c in crates:
			if c.x == q.x and c.z == q.y:
				taken = true
		if not taken:
			free.append(q)
	if free.is_empty():
		return
	var at := free[rng.randi() % free.size()]
	var c := Crate.new()
	c.id = _id()
	c.x = at.x
	c.z = at.y
	crates.append(c)


func _drop() -> void:
	_crate_t -= TICK
	if _crate_t <= 0.0:
		_crate_t = 12.0
		if crates.size() < valley.crate_spots.size() * 0.7:
			_drop_crate()
	for k in range(crates.size() - 1, -1, -1):
		var c := crates[k]
		c.y = maxf(0.0, c.y - 7.0 * TICK)
		if c.y >= 0.5 or (tick + k) % 3:
			continue
		for f in fighters:
			if f.alive and absf(f.x - c.x) < 1.25 and Vector2(f.x - c.x, f.z - c.z).length() < 1.25 and absf(f.y - valley.floor_at(c.x, c.z)) < 1.2:
				crates.remove_at(k)
				_open(f, c)
				break


func _open(f: Fighter, c: Crate) -> void:
	var loot: String = LOOT[rng.randi() % LOOT.size()]
	# The side that is behind gets a second try after the two bad results
	if loot in ["dud", "spring"] and score[f.squad] < score[1 - f.squad]:
		loot = LOOT[rng.randi() % LOOT.size()]
	# The weapon stays. It only gets better, for as long as this life lasts
	if loot == "golden":
		_arm(f, f.packs[0].w.num, true)
	else:
		refill(f)
	match loot:
		"heal":
			f.hp = minf(f.kind.hp, f.hp + 50.0)
		"armor":
			f.armor = minf(maxf(100.0, f.kind.armor), f.armor + 50.0)
		"reveal":
			reveal[f.squad] = 7.0
		"rush":
			f.rush = 9.0
		"jars":
			if f.kind.price == 0:
				for n in 4:
					f.nades[n] += 1
		"spring":
			f.vy = 13.0
			f.ground = false
			f.jumps = 9
	events.append({e = "crate", i = f.id, loot = loot, at = Vector3(c.x, valley.floor_at(c.x, c.z), c.z)})
