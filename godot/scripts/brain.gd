class_name Brain extends RefCounted
## Decisions of a bot. It fills in the same wishes that a player's screen and keys do. Follows src/sim/bots.ts of the browser game.

const HOW := [[0.75, 0.085, 4.5, 0.45], [0.45, 0.05, 6.5, 0.6], [0.26, 0.028, 10.0, 0.8]]
## Bots look around and check their way this often, in steps, and take turns with it.
const LOOK := 4
const PATH := 6

var aim := -1
var _yaw := 0.0
var _pitch := 0.0
var _foe := -1
var _seen: Fighter = null
var _seen_t := 0.0
var _lost_t := 9.0
var _look_t := 0.0
var _cell := -1
var _stay_cell := 0.0
var _aim_t := 0.0
var _stay_t := 0.0
var _box := -1
var _strafe := 1.0
var _strafe_t := 0.0
var _duck := false
var _ex := 0.0
var _ey := 0.0
var _err_t := 0.0
var _stuck_t := 0.0
var _px := 0.0
var _pz := 0.0
var _side_t := 0.0
var _wait := 0.0
var _alarm := Vector2.ZERO
var _alarm_t := 0.0
var _frag_t := 0.0
var _skill_t := 0.0
var _flying := false
var _way := Vector2.ZERO
var _moving := false
var _fence := false


## Starts a new life.
func wake(m: Match, f: Fighter) -> void:
	_yaw = f.yaw
	_pitch = 0.0
	_foe = -1
	_seen = null
	aim = -1
	_cell = -1
	_box = -1
	_stay_t = 0.0
	_alarm_t = 0.0
	_seen_t = 0.0
	_lost_t = 9.0
	_moving = false
	_way = Vector2(f.x, f.z)
	_frag_t = 3.0 + m.rng.randf() * 5.0
	_skill_t = 2.0 + m.rng.randf() * 6.0
	_wait = m.rng.randf() * (0.4 if m.phase == "live" else 1.5)


## Chooses a class for the next life. Usually takes the best one it can pay for, sometimes saves.
func dress(m: Match, f: Fighter) -> void:
	var rich: Array[int] = []
	for c in m.rules.classes:
		if c.price and c.price <= f.points:
			rich.append(c.num)
	var n := rich[m.rng.randi() % rich.size()] if rich and m.rng.randf() < 0.4 else m.rng.randi() % m.rules.basic
	m.choose(f, n, m.rng.randi() % m.rules.classes[n].arms.size())


func replan() -> void:
	_aim_t = minf(_aim_t, 0.5)


func on_hurt(by: Fighter) -> void:
	_alarm = Vector2(by.x, by.z)
	_alarm_t = 1.5


func think(m: Match, f: Fighter, dt: float) -> void:
	f.keys = 0
	f.mx = 0.0
	f.mz = 0.0
	if m.phase != "live":
		return
	var v := m.valley
	var rng := m.rng
	if not f.alive:
		if not f.ready:
			dress(m, f)
			m.deploy(f, _landing(m, f))
		return
	_wait -= dt
	if _wait > 0.0:
		return
	var turn := m.tick + f.id
	if turn % LOOK == 0:
		_look(m, f, dt * LOOK)
	var foe := _seen
	if foe and not foe.alive:
		foe = null
		_seen = null
	# A blade is no use against somebody far away or behind something
	if foe and f.hand.w.kind == Rules.MELEE and turn % LOOK == 0:
		var off := Vector2(foe.x - f.x, foe.z - f.z)
		var turned := absf(angle_difference(foe.yaw, atan2(off.x, off.y))) > 1.0
		if off.length() > (18.0 if turned else 12.0) or not v.clear_walk(f.x, f.z, foe.x, foe.z):
			foe = null
			_seen = null
	var post: Match.Sentry = null if foe or m.sentries.is_empty() else _post(m, f)
	if foe or post:
		_seen_t += dt
	_frag_t -= dt
	_skill_t -= dt
	_alarm_t -= dt
	_side_t -= dt

	var sk: Array = HOW[m.level]
	var g := f.hand.w
	var close := g.kind == Rules.MELEE
	var want_yaw := _yaw
	var want_pitch := 0.0
	if foe or post:
		_moving = false
		var there := Vector3(foe.x, foe.y, foe.z) if foe else post.at - Vector3(0, 0.45, 0)
		var speed := Vector2(foe.vx, foe.vz).length() if foe else 0.0
		var low := foe.low() if foe else 0.0
		var dx := there.x - f.x
		var dz := there.z - f.z
		var d := sqrt(dx * dx + dz * dz)
		_err_t -= dt
		if _err_t <= 0.0:
			_err_t = 0.25 + rng.randf() * 0.3
			var calm := 0.7 if Vector2(f.vx, f.vz).length() < 1.5 else 1.0
			var quick := 1.0 + maxf(0.0, speed - 6.0) * 0.35
			var e: float = sk[1] * calm * quick * (0.4 if g.mag == 1 and g.zoom > 2.0 else 1.0) * (1.0 + 1.0 / (0.6 + _seen_t))
			_ex = (rng.randf() - 0.5) * 2.0 * e
			_ey = (rng.randf() - 0.5) * e
		want_yaw = atan2(-dx, -dz) + _ex
		var drop := d * 0.004 - 0.05 if g.shell else d * 0.012 if g.kind == Rules.LOB else 0.0
		# Rockets go for the ground at somebody's feet
		want_pitch = atan2(there.y + (0.2 if g.shell and g.dmg > 100.0 and f.y > there.y + 0.5 else 1.0) - low * 0.6 - f.y - Fighter.EYE + f.low(), d) + _ey + drop
		var reach := g.reach * (0.88 if close else 0.8 if g.kind == Rules.HONK else 1.0)
		if _seen_t > sk[0] and absf(angle_difference(_yaw, want_yaw)) < (0.45 if close else 0.12) and d < reach and (close or rng.randf() < sk[3]):
			f.keys |= Fighter.FIRE
		var like := 4.0 if g.kind == Rules.HONK else 6.0 if g.reach < 20.0 else 5.0 if g.pellets > 1 else 24.0 if g.zoom > 2.0 else 12.0
		_strafe_t -= dt
		if _strafe_t <= 0.0:
			_strafe_t = 0.5 + rng.randf() * 0.9
			_strafe = _side(m)
			var r := rng.randf()
			if r < 0.08:
				f.keys |= Fighter.JUMP
			elif r < 0.2 and d > 5.0:
				f.keys |= Fighter.SLIDE
			_duck = r > 0.7 and d > 9.0 and not close and v.can_see(Vector3(f.x, f.y + 0.95, f.z), there + Vector3(0, 1.1, 0))
		if _duck:
			f.keys |= Fighter.CROUCH
		if close:
			# There is one way to win: run up to them
			f.mx = _strafe * 0.35 if d > 4.0 else 0.0
			f.mz = 1.0 if d > 1.4 else 0.0
		else:
			f.mx = _strafe * 0.75
			f.mz = 0.7 if d > like + 3.0 else -0.6 if d < like - 4.0 else 0.0
	else:
		if turn % PATH == 0 or (_moving and Vector2(_way.x - f.x, _way.y - f.z).length() < 0.6):
			_go(m, f, dt * PATH)
		if _alarm_t > 0.0:
			want_yaw = atan2(-(_alarm.x - f.x), -(_alarm.y - f.z))
		elif _moving:
			want_yaw = atan2(-(_way.x - f.x), -(_way.y - f.z))
		else:
			_look_t -= dt
			if _look_t <= 0.0:
				# Holding: watch the way the other side comes from
				_look_t = 1.2 + rng.randf() * 1.8
				var n := v.next_step(f.x, f.z, v.goals.size() - 1 - f.squad)
				_ex = atan2(-(n.x - f.x), -(n.y - f.z)) + (rng.randf() - 0.5) * 1.6
			want_yaw = _ex
		if f.hand.ammo < f.hand.mag() * 0.4:
			f.keys |= Fighter.RELOAD

	# In the air as long as there is something to shoot at, then down to fill the tank
	var skill := f.kind.skill
	if skill.jet:
		_flying = (foe or post) and f.cool < skill.cool * (0.97 if _flying else 0.25)
		if _flying:
			f.keys = (f.keys | Fighter.SKILL) & ~(Fighter.CROUCH | Fighter.SLIDE)

	var most: float = sk[2] * dt
	_yaw += clampf(angle_difference(_yaw, want_yaw) * minf(1.0, dt * 12.0), -most, most)
	_pitch += (want_pitch - _pitch) * minf(1.0, dt * 10.0)
	f.yaw = _yaw
	f.pitch = _pitch
	f.aim_yaw = _yaw
	f.aim_pitch = _pitch

	_grenade(m, f, foe)
	if not skill.jet and f.cool <= 0.0 and _skill_t <= 0.0:
		_skill_t = 0.1 if skill.id == "blitz" else 0.4 + rng.randf() * 0.6
		if _wants(m, f, foe):
			f.keys |= Fighter.SKILL

	if _moving:
		if _fence:
			f.keys |= Fighter.JUMP
		var a := angle_difference(_yaw, atan2(-(_way.x - f.x), -(_way.y - f.z)))
		f.mz = cos(a)
		f.mx = -sin(a)
		_stuck_t += dt
		if _stuck_t > 0.8:
			if Vector2(f.x - _px, f.z - _pz).length() < 0.5:
				_side_t = 0.4
				_strafe = _side(m)
				f.keys |= Fighter.JUMP
			_stuck_t = 0.0
			_px = f.x
			_pz = f.z
		if _side_t > 0.0:
			f.mx = _strafe
		# Wait for fire on the way to die down instead of walking into it
		if not m.zones.is_empty():
			var ahead := Vector2(f.x, f.z) + Vector2(_way.x - f.x, _way.y - f.z).normalized() * 1.6
			if _burns(m, f, ahead) and not _burns(m, f, Vector2(f.x, f.z)):
				f.mx = 0.0
				f.mz = 0.0
		# Spread out from team-mates walking the same line
		for k in range(f.squad * Match.SQUAD, f.id):
			var o := m.fighters[k]
			if o.alive and absf(o.x - f.x) < 1.2 and absf(o.z - f.z) < 1.2:
				f.mx *= 0.5
				f.mz *= 0.5
				break


func _burns(m: Match, f: Fighter, at: Vector2) -> bool:
	for z in m.zones:
		if z.kind == "sauce" and m.fighters[z.by].squad != f.squad and Vector2(z.at.x - at.x, z.at.z - at.y).length() < z.r + 0.4:
			return true
	return false


## A sentry gun of the other side that can be shot at.
func _post(m: Match, f: Fighter) -> Match.Sentry:
	for s in m.sentries:
		if m.fighters[s.by].squad != f.squad and Vector2(s.at.x - f.x, s.at.z - f.z).length() < Match.SENTRY_REACH + 4.0 and m.valley.can_see(f.eye(), s.at + Vector3(0, Match.SENTRY_EYE, 0)):
			return s
	return null


## Whether this is a good moment for the skill of the class.
func _wants(m: Match, f: Fighter, foe: Fighter) -> bool:
	match f.kind.skill.id:
		"dash":
			return foe and (f.hurt < 1.0 or m.rng.randf() < 0.25)
		"blitz":
			return Vector2(foe.x - f.x, foe.z - f.z).length() > 3.0 if foe else f.hurt < 0.5
		"cloak":
			return f.reload > 0.0 or f.hurt < 1.0 if foe else _moving and m.rng.randf() < 0.35
		"siege":
			return foe and _seen_t > 0.6 and f.hurt < 1.5
		"heal", "scan":
			for o in m.fighters:
				var d := Vector2(o.x - f.x, o.z - f.z).length()
				if o.alive and ((o.squad == f.squad and o.hp < 60.0 and d < 3.5) if f.kind.skill.id == "heal" else (not foe and o.squad != f.squad and d < 26.0)):
					return true
			return false
		"sentry":
			return _seen_t > 0.3 and m.rng.randf() < 0.5 if foe else not _moving and m.rng.randf() < 0.4
	return foe and f.hurt < 1.0


func _side(m: Match) -> float:
	return -1.0 if m.rng.randf() < 0.5 else 1.0


## Nearest enemy in sight. Keeps a target for a moment after losing it.
func _look(m: Match, f: Fighter, dt: float) -> void:
	if f.blind > 0.3:
		_seen_t = 0.0
		_seen = null
		return
	var best: Fighter = null
	var near := 60.0
	var from := f.eye()
	for k in range((1 - f.squad) * Match.SQUAD, (2 - f.squad) * Match.SQUAD):
		var o := m.fighters[k]
		if not o.alive:
			continue
		var dx := o.x - f.x
		var dz := o.z - f.z
		var d := sqrt(dx * dx + dz * dz)
		if d >= near or o.unseen(f.x, f.z):
			continue
		if d > 3.0 and absf(angle_difference(_yaw, atan2(-dx, -dz))) > (2.0 if o.id == _foe else 1.05):
			continue
		var to := Vector3(o.x, o.y + 1.2 - o.low(), o.z)
		if not m.valley.can_see(from, to) or (m.clouds and m.veiled(from, to)):
			continue
		best = o
		near = d
	_seen = best
	if best:
		if best.id != _foe:
			_foe = best.id
			_seen_t = 0.0
		_lost_t = 0.0
		return
	_lost_t += dt
	if _foe >= 0 and _lost_t < 1.2:
		var o := m.fighters[_foe]
		if o.alive:
			_alarm = Vector2(o.x, o.z)
			_alarm_t = 1.0
	if _lost_t > 2.0:
		_foe = -1
		_seen_t = 0.0


## Throws whatever fits the moment: something that hurts at a known enemy, cover or a flash before entering a point.
func _grenade(m: Match, f: Fighter, foe: Fighter) -> void:
	if _frag_t > 0.0 or f.kind.price:
		return
	_frag_t = 0.5
	var at := Vector3.ZERO
	var kinds: Array[int] = []
	if foe:
		if m.rng.randf() < 0.3:
			at = Vector3(foe.x, foe.y, foe.z)
			kinds = [0, 3, 2]
	elif _foe >= 0 and _lost_t < 1.5 and _alarm_t > 0.0:
		# Somebody just went behind a corner
		if m.rng.randf() < 0.4:
			at = Vector3(_alarm.x, m.valley.floor_at(_alarm.x, _alarm.y), _alarm.y)
			kinds = [0, 3]
	elif aim >= 0 and m.flags[aim].owner == 1 - f.squad and m.rng.randf() < 0.4:
		var p: Valley.Spot = m.valley.points[aim]
		at = Vector3(p.x, m.valley.floor_at(p.x, p.z), p.z)
		kinds = [1, 2]
	var have := kinds.filter(func(k: int) -> bool: return f.nades[k] > 0)
	var d := Vector2(at.x - f.x, at.z - f.z).length()
	if have.is_empty() or d < 6.5 or d > 20.0:
		return
	var k: int = have[m.rng.randi() % have.size()]
	var v := m.rules.nades[k].speed
	var arc := 0.5 * asin(minf(1.0, 16.0 * d * 0.8 / (v * v)))
	f.aim_yaw = atan2(-(at.x - f.x), -(at.z - f.z)) + (m.rng.randf() - 0.5) * 0.12
	f.aim_pitch = maxf(-0.2, arc - 0.2 + (at.y - f.y) / d)
	f.keys = f.keys & ~Fighter.FIRE | Fighter.TOSS | (k << Fighter.NADE_BITS)
	_frag_t = 6.0 + m.rng.randf() * 9.0


## Near points that are not theirs, or that somebody is taking from them, and not all the same one.
func _plan(m: Match, f: Fighter, from: PackedInt32Array) -> int:
	var best := 0
	var low := INF
	for k in m.flags.size():
		var q := m.flags[k]
		var mates := 0
		for n in range(f.squad * Match.SQUAD, (f.squad + 1) * Match.SQUAD):
			var o := m.fighters[n]
			if o != f and not o.human and o.alive and o.brain.aim == k:
				mates += 1
		var ours := q.owner == f.squad
		var cost := from[k] + mates * (22.0 if ours else 11.0) + (55.0 if ours and q.n[1 - f.squad] == 0 else 0.0) - (8.0 if aim == k else 0.0) + m.rng.randf() * 14.0
		if cost < low:
			low = cost
			best = k
	return best


## Where to come back: the point of ours that is closest to where it is needed, or the base.
func _landing(m: Match, f: Fighter) -> int:
	var v := m.valley
	var ways: Array[int] = [-1]
	for k in m.flags.size():
		if m.can_spawn(f.squad, k):
			ways.append(k)
	var base: Array = v.spawns[f.squad][0]
	var home := v.cell_at(base[0], base[1])
	var from := PackedInt32Array()
	for k in m.flags.size():
		var low := Valley.FAR
		for q in ways:
			low = mini(low, v.distance(k, home if q < 0 else v.points[q].cell))
		from.append(low)
	var goal := _plan(m, f, from)
	var best := -1
	var near := v.distance(goal, home)
	for q in ways:
		if q >= 0 and v.distance(goal, v.points[q].cell) < near:
			near = v.distance(goal, v.points[q].cell)
			best = q
	return best


## Decides where to walk and finds the next corner on the way.
func _go(m: Match, f: Fighter, dt: float) -> void:
	var v := m.valley
	var here := v.cell_at(f.x, f.z)
	_aim_t -= dt
	_stay_t -= dt
	_stay_cell -= dt
	# Detour for a crate that is close by
	for c in m.crates:
		if c.y < 3.0 and (c.id + f.id) % 2 == 0 and Vector2(c.x - f.x, c.z - f.z).length() < 14.0 and v.clear_walk(f.x, f.z, c.x, c.z):
			_moving = true
			_fence = false
			_way = Vector2(c.x, c.z)
			return
	# Nearly out: fetch an ammo box
	var points := m.flags.size()
	if f.hand.w.kind != Rules.MELEE and (f.slot > 0 or f.hand.ammo + f.hand.spare < f.hand.mag()):
		if _box < 0 or m.boxes[_box] > 0.0:
			_box = -1
			var near := 40
			for k in m.boxes.size():
				var d := v.distance(points + k, here)
				if m.boxes[k] <= 0.0 and d < near:
					near = d
					_box = k
		if _box >= 0:
			_walk(v, f, points + _box, v.goals[points + _box])
			return
	else:
		_box = -1

	# Somebody who is taking a point sees it through, and one in four stays a while to guard it
	var at := v.point_at(f.x, f.z)
	var stay := false
	if at >= 0 and at == aim:
		var q := m.flags[at]
		stay = q.owner != f.squad or q.n[1 - f.squad] > 0
		if not stay and _stay_t < -30.0:
			_stay_t = 14.0 + m.rng.randf() * 14.0 if f.id % 4 == 3 else 0.0
		stay = stay or _stay_t > 0.0
	if not stay and (_aim_t <= 0.0 or aim < 0):
		_aim_t = 6.0 + m.rng.randf() * 6.0
		var from := PackedInt32Array()
		for k in m.flags.size():
			from.append(v.distance(k, here))
		var old := aim
		aim = _plan(m, f, from)
		if aim != old:
			_cell = -1
			_stay_t = -99.0
	# Walk to a cell, stay a few seconds, then choose another
	if _cell < 0 or (here == _cell and _stay_cell <= 0.0):
		var cells: PackedInt32Array = v.points[aim].cells
		_cell = cells[m.rng.randi() % cells.size()]
		_stay_cell = 1e9
	if here == _cell and _stay_cell > 1e6:
		_stay_cell = 2.0 + m.rng.randf() * 4.0
	_walk(v, f, aim, _cell)


func _walk(v: Valley, f: Fighter, goal: int, cell: int) -> void:
	_fence = false
	_moving = v.cell_at(f.x, f.z) != cell
	if not _moving:
		return
	var to := v.center(cell)
	if to.distance_squared_to(Vector2(f.x, f.z)) < 144.0 and v.clear_walk(f.x, f.z, to.x, to.y):
		_way = to
		return
	_way = v.next_step(f.x, f.z, goal)
	var d := _way - Vector2(f.x, f.z)
	var long := maxf(0.01, d.length())
	if v.cell_at(f.x, f.z) == v.goals[goal] and long < 0.7:
		_way = to
		d = _way - Vector2(f.x, f.z)
		long = maxf(0.01, d.length())
	d /= long
	_fence = v.fence_near(f.x + d.x * 0.5, f.z + d.y * 0.5, 0.5)
