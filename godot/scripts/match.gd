class_name Match extends RefCounted
## The match itself: lives, shots, capture points and the score. Follows src/sim/world.ts of the browser game, with one class.
## It draws nothing. What happened during a step is left in `events`.

const TICK := 1.0 / 30.0
const SQUAD := 8
const READY := 5.0
const LONG := 600.0
const GOAL := 250
const HOLD := 10.0
const RESPAWN := 5.0
const AUTO := 20.0

const HEAD_Y := 1.57
const HEAD_R := 0.28
const BODY_TOP := 1.36
const FRAG_SPEED := 16.0
const FRAG_R := 4.2


class Gun:
	var name := ""
	var dmg := 0.0
	var rate := 0.0
	var mag := 0
	var reload := 0.0
	var spread := 0.0
	var run := 0.0
	var bloom := 0.0
	var kick := 0.0
	var sway := 0.0
	var reach := 0.0
	var speed := 0.0
	var zoom := 0.0
	var spare := 0
	var rush := 0.0


class Flag:
	var owner := -1
	## From -1 for all Raiders to 1 for all Wardens.
	var lean := 0.0
	var n := PackedInt32Array([0, 0])


class Frag:
	var id := 0
	var by := 0
	var at := Vector3.ZERO
	var was := Vector3.ZERO
	var v := Vector3.ZERO
	var fuse := 1.6


var valley: Valley
var guns: Array[Gun] = []
var fighters: Array[Fighter] = []
var flags: Array[Flag] = []
var frags: Array[Frag] = []
var boxes := PackedFloat32Array()
var phase := "ready"
var left := READY
var time := 0.0
var score := PackedInt32Array([0, 0])
var winner := -1
var tick := 0
var events: Array[Dictionary] = []
var rng := RandomNumberGenerator.new()
## 0 easy, 1 normal, 2 hard.
var level := 1
var _held := [0.0, 0.0]
var _next := 1
## What the last _strike found.
var _hit_t := 0.0
var _hit_head := false


func _init(v: Valley, weapons: Array, names: Array, seed: int = 0) -> void:
	valley = v
	if seed:
		rng.seed = seed
	for w: Dictionary in weapons:
		var g := Gun.new()
		g.name = w.name
		g.dmg = w.dmg
		g.rate = w.rate
		g.mag = int(w.mag)
		# The Assault class loads faster
		g.reload = w.reload * 0.75
		g.spread = w.spread
		g.run = w.run
		g.bloom = w.bloom
		g.kick = w.kick
		g.sway = w.sway
		g.reach = w.range
		g.speed = w.speed
		g.zoom = w.zoom
		g.spare = int(w.spare)
		g.rush = w.get("rush", 0.0)
		guns.append(g)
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
		fighters.append(f)
	for f in fighters:
		f.alive = false
	for f in fighters:
		spawn(f)


func gun(f: Fighter) -> Gun:
	return guns[f.slot]


static func dir(yaw: float, pitch: float) -> Vector3:
	var c := cos(pitch)
	return Vector3(-sin(yaw) * c, sin(pitch), -cos(yaw) * c)


func can_spawn(squad: int, at: int) -> bool:
	return at < 0 or (flags[at].owner == squad and flags[at].n[1 - squad] == 0)


func deploy(f: Fighter, at: int) -> void:
	f.at = at
	f.ready = true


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
	f.slide = 0.0
	f.run = 0.0
	f.crouch = 0.0
	f.vault = 0.0
	f.cool = 0.0
	f.dash = 0.0
	f.alive = true
	f.hp = 100.0
	f.slot = 0
	for k in 2:
		f.ammo[k] = guns[k].mag
		f.spare[k] = guns[k].mag * guns[k].spare
	f.reload = 0.0
	f.fire = 0.25
	f.heat = 0.0
	f.rush = 0.0
	f.hurt = 9.0
	f.down = 0.0
	f.ready = false
	f.at = -1
	f.frags = 1
	f.toss = 0.0
	f.safe = 2.5 if phase == "live" else 0.0
	f.was = Vector3(f.x, f.y, f.z)
	f.was_yaw = f.yaw
	f.was_pitch = 0.0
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


func step() -> void:
	events.clear()
	tick += 1
	time += TICK
	left -= TICK
	if phase == "ready" and left <= 0.0:
		phase = "live"
		left = LONG
		events.append({e = "live"})
	var live := phase == "live"
	for f in fighters:
		f.was = Vector3(f.x, f.y, f.z)
		f.was_yaw = f.yaw
		f.was_pitch = f.pitch
		if not f.human:
			f.brain.think(self, f, TICK)
		if f.alive:
			_apply(f)
			f.rush = maxf(0.0, f.rush - TICK)
			f.hurt += TICK
			f.safe = maxf(0.0, f.safe - TICK)
			if live and f.hurt > 5.0 and f.hp < 60.0:
				f.hp = minf(60.0, f.hp + 8.0 * TICK)
		elif live:
			f.down += TICK
			if f.down >= RESPAWN and (f.ready or f.down >= AUTO):
				spawn(f)
	_fly()
	if live:
		_hold()
		_stock()
		var ahead := score[0] - score[1]
		if ahead and (maxi(score[0], score[1]) >= GOAL or left <= 0.0):
			phase = "done"
			winner = 0 if ahead > 0 else 1
			events.append({e = "done", squad = winner})


func _hold() -> void:
	for q in flags:
		q.n[0] = 0
		q.n[1] = 0
	for f in fighters:
		if f.alive and f.y - valley.floor_at(f.x, f.z) < 2.4:
			var k := valley.point_at(f.x, f.z)
			if k >= 0:
				flags[k].n[f.squad] += 1
	for k in flags.size():
		var q := flags[k]
		var more := q.n[1] - q.n[0]
		var owner := q.owner
		if more:
			var side := 1 if more > 0 else 0
			var rate := (1.0 + (mini(3, absi(more)) - 1) / 2.0) / 8.0 * TICK
			q.lean = clampf(q.lean + (rate if side else -rate), -1.0, 1.0)
			if owner == 1 - side and (q.lean >= 0.0 if side else q.lean <= 0.0):
				q.owner = -1
				q.lean = 0.0
				events.append({e = "free", k = k, squad = side})
				_replan()
			elif owner != side and absf(q.lean) == 1.0:
				q.owner = side
				events.append({e = "take", k = k, squad = side})
				_replan()
		elif q.n[0] == 0:
			q.lean = move_toward(q.lean, 0.0 if owner < 0 else owner * 2.0 - 1.0, TICK / 16.0)
		if q.owner >= 0:
			_held[q.owner] += TICK
			if _held[q.owner] >= HOLD:
				_held[q.owner] -= HOLD
				score[q.owner] += 1


func _replan() -> void:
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
			var any := false
			for n in 2:
				var most := int(guns[n].mag * maxi(2, guns[n].spare) * 1.5)
				if f.spare[n] < most:
					f.spare[n] = mini(most, f.spare[n] + maxi(guns[n].mag, ceili(most / 6.0)))
					any = true
			if any:
				boxes[k] = 18.0
				events.append({e = "ammo", i = f.id})
				if f.slot == 1 and f.ammo[0] == 0:
					swap(f)


func swap(f: Fighter) -> void:
	var to := 1 - f.slot
	if f.ammo[to] + f.spare[to] <= 0:
		return
	f.slot = to
	f.reload = 0.0
	f.heat = 0.0
	f.fire = 0.35
	events.append({e = "swap", i = f.id})


static func spread_of(g: Gun, v: float, ground: bool, zoom: bool, heat: float, crouch: float) -> float:
	var running := clampf((v - 0.8) / 4.0, 0.0, 1.0)
	return (g.spread * (1.0 + (g.run - 1.0) * running) * (1.0 + g.bloom * heat) + (0.0 if ground else 0.03)) * (0.55 if zoom else 1.0) * (1.0 - 0.3 * crouch)


func _apply(f: Fighter) -> void:
	if f.vault > 0.0:
		f.keys &= ~(Fighter.FIRE | Fighter.TOSS | Fighter.SKILL)
	f.toss = maxf(0.0, f.toss - TICK)
	f.fire = maxf(0.0, f.fire - TICK)
	var g := guns[f.slot]
	var dash := f.dash
	var slide := f.slide
	var up := f.ground
	f.move(valley, g.speed * (1.35 if f.rush > 0.0 else 1.0), phase != "live", TICK)
	if f.dash > dash:
		events.append({e = "dash", i = f.id})
	if f.slide > 0.0 and slide <= 0.0:
		events.append({e = "slide", i = f.id})
	if up and not f.ground and (f.vy > 2.0 or f.vault > 0.0):
		events.append({e = "jump", i = f.id})
	if phase != "live":
		return
	if f.keys & (Fighter.FIRE | Fighter.TOSS | Fighter.SKILL):
		f.safe = 0.0
	if f.keys & Fighter.SWAP:
		swap(f)
	elif f.ammo[f.slot] + f.spare[f.slot] <= 0 and f.fire <= 0.0:
		swap(f)
	g = guns[f.slot]
	var s := f.slot
	var fire := f.keys & Fighter.FIRE != 0
	if f.reload > 0.0:
		f.reload -= TICK
		if f.reload <= 0.0:
			f.reload = 0.0
			var n := mini(g.mag - f.ammo[s], f.spare[s])
			f.ammo[s] += n
			f.spare[s] -= n
	elif f.spare[s] > 0 and (f.ammo[s] <= 0 or (f.keys & Fighter.RELOAD and f.ammo[s] < g.mag)):
		f.reload = g.reload
		events.append({e = "reload", i = f.id})
	elif fire and f.fire <= 0.0 and f.ammo[s] > 0:
		f.fire = 1.0 / g.rate
		f.ammo[s] -= 1
		_shoot(f, g)
	f.heat = clampf(f.heat + (TICK / 1.6 if fire and f.ammo[s] > 0 and f.reload <= 0.0 else -TICK * 1.5), 0.0, 1.0)
	if f.keys & Fighter.TOSS and f.frags > 0 and f.toss <= 0.0:
		f.frags -= 1
		f.toss = 0.8
		var q := Frag.new()
		q.id = _next
		_next += 1
		q.by = f.id
		toss_from(f, q)
		frags.append(q)
		events.append({e = "toss", i = f.id})


## Where a grenade leaves the hand and how fast. The aiming line uses this too.
static func toss_from(f: Fighter, q: Frag) -> void:
	var d := dir(f.aim_yaw, minf(1.4, f.aim_pitch + 0.12))
	q.at = Vector3(f.x + d.x * 0.5, f.y + 1.5 - f.low() + d.y * 0.3, f.z + d.z * 0.5)
	q.was = q.at
	q.v = Vector3(d.x * FRAG_SPEED + f.vx * 0.4, d.y * FRAG_SPEED + 1.5, d.z * FRAG_SPEED + f.vz * 0.4)


## Moves a grenade by one step and bounces it.
func drift(q: Frag, dt: float) -> void:
	q.v.y -= 16.0 * dt
	var long := q.v.length()
	var d := q.v / long
	if valley.raycast(q.at.x, q.at.y, q.at.z, d.x, d.y, d.z, long * dt):
		q.at += d * maxf(0.0, valley.hit_t - 0.02)
		if valley.hit_n.x:
			q.v.x *= -0.5
		elif valley.hit_n.z:
			q.v.z *= -0.5
		else:
			q.v = Vector3(q.v.x * 0.7, q.v.y * -0.45, q.v.z * 0.7)
	else:
		q.at += q.v * dt


func _fly() -> void:
	for k in range(frags.size() - 1, -1, -1):
		var q := frags[k]
		q.was = q.at
		q.fuse -= TICK
		drift(q, TICK)
		if q.fuse <= 0.0:
			frags.remove_at(k)
			_explode(q.at + Vector3(0, 0.1, 0), fighters[q.by])


func _explode(at: Vector3, by: Fighter) -> void:
	events.append({e = "boom", at = at})
	for f in fighters:
		if not f.alive or (f.squad == by.squad and f != by):
			continue
		var d := Vector3(f.x, f.y + 0.8, f.z) - at
		var far := maxf(0.1, d.length())
		if far > FRAG_R:
			continue
		d /= far
		if far > 0.6 and valley.raycast(at.x, at.y + 0.2, at.z, d.x, d.y, d.z, far - 0.3):
			continue
		var k := 1.0 - far / FRAG_R * 0.75
		f.vx += d.x * 8.0 * k
		f.vz += d.z * 8.0 * k
		f.vy = maxf(f.vy, 4.0 * k)
		f.ground = false
		_hurt(f, by, 60.0 * k * (0.5 if f == by else 1.0), false, Vector3(f.x, f.y + 1.0, f.z), -1)


func _shoot(f: Fighter, g: Gun) -> void:
	var wide := spread_of(g, sqrt(f.vx * f.vx + f.vz * f.vz), f.ground, f.keys & Fighter.ZOOM != 0, f.heat, f.crouch)
	var a := rng.randf() * TAU
	var r := sqrt(rng.randf()) * wide
	var d := dir(f.aim_yaw + cos(a) * r, f.aim_pitch + sin(a) * r)
	var o := f.eye()
	var far := g.reach
	var solid := valley.raycast(o.x, o.y, o.z, d.x, d.y, d.z, far)
	var n := valley.hit_n
	if solid:
		far = valley.hit_t
	var hit := _strike(f, o, d, far)
	var t := _hit_t if hit else far
	var head := _hit_head
	var end := o + d * t
	events.append({e = "shot", i = f.id, w = f.slot, a = o, b = end, n = n if solid and not hit else Vector3.ZERO})
	if hit:
		var fall := maxf(0.55, 1.0 - maxf(0.0, t - g.reach * 0.35) / g.reach)
		_hurt(hit, f, g.dmg * fall * (1.8 if head else 1.0), head, end, f.slot)
		if g.rush:
			f.rush = maxf(f.rush, g.rush)


## The first enemy on a line, or null.
func _strike(by: Fighter, o: Vector3, d: Vector3, far: float) -> Fighter:
	var best: Fighter = null
	_hit_t = far
	var a := d.x * d.x + d.z * d.z
	for f in fighters:
		if not f.alive or f.squad == by.squad:
			continue
		var lx := f.x - o.x
		var lz := f.z - o.z
		var flat := lx * lx + lz * lz
		var b := lx * d.x + lz * d.z
		# Far off the line
		if b < -1.0 or flat * a - b * b > 0.3 * a:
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


func _hurt(to: Fighter, by: Fighter, dmg: float, head: bool, at: Vector3, w: int) -> void:
	if to.safe > 0.0 or phase != "live":
		return
	var d := roundf(dmg)
	to.hp -= d
	to.hurt = 0.0
	events.append({e = "hit", by = by.id, to = to.id, d = d, h = head, at = at})
	if by != to:
		to.brain.on_hurt(by)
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
	events.append({e = "ko", by = by.id, to = to.id, h = head, w = w})
