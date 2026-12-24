class_name Brain extends RefCounted
## Decisions of a bot. It fills in the same wishes that a player's screen and keys do. Follows src/sim/bots.ts of the browser game.

const SKILLS := [[0.75, 0.085, 4.5, 0.45], [0.45, 0.05, 6.5, 0.6], [0.26, 0.028, 10.0, 0.8]]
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
var _dash_t := 0.0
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
	_dash_t = 2.0 + m.rng.randf() * 6.0
	_wait = m.rng.randf() * (0.4 if m.phase == "live" else 1.5)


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
	if foe:
		_seen_t += dt
	_frag_t -= dt
	_dash_t -= dt
	_alarm_t -= dt
	_side_t -= dt

	var sk: Array = SKILLS[m.level]
	var g := m.gun(f)
	var want_yaw := _yaw
	var want_pitch := 0.0
	if foe:
		_moving = false
		var dx := foe.x - f.x
		var dz := foe.z - f.z
		var d := sqrt(dx * dx + dz * dz)
		_err_t -= dt
		if _err_t <= 0.0:
			_err_t = 0.25 + rng.randf() * 0.3
			var calm := 0.7 if Vector2(f.vx, f.vz).length() < 1.5 else 1.0
			var quick := 1.0 + maxf(0.0, Vector2(foe.vx, foe.vz).length() - 6.0) * 0.35
			var e: float = sk[1] * calm * quick * (1.0 + 1.0 / (0.6 + _seen_t))
			_ex = (rng.randf() - 0.5) * 2.0 * e
			_ey = (rng.randf() - 0.5) * e
		want_yaw = atan2(-dx, -dz) + _ex
		want_pitch = atan2(foe.y + 1.0 - foe.low() * 0.6 - f.y - Fighter.EYE + f.low(), d) + _ey
		if _seen_t > sk[0] and absf(angle_difference(_yaw, want_yaw)) < 0.12 and d < g.reach and rng.randf() < sk[3]:
			f.keys |= Fighter.FIRE
		_strafe_t -= dt
		if _strafe_t <= 0.0:
			_strafe_t = 0.5 + rng.randf() * 0.9
			_strafe = _side(m)
			var r := rng.randf()
			if r < 0.08:
				f.keys |= Fighter.JUMP
			elif r < 0.2 and d > 5.0:
				f.keys |= Fighter.SLIDE
			_duck = r > 0.7 and d > 9.0 and v.can_see(Vector3(f.x, f.y + 0.95, f.z), Vector3(foe.x, foe.y + 1.1, foe.z))
		if _duck:
			f.keys |= Fighter.CROUCH
		f.mx = _strafe * 0.75
		f.mz = 0.7 if d > 15.0 else -0.6 if d < 8.0 else 0.0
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
		if f.ammo[f.slot] < g.mag * 0.4:
			f.keys |= Fighter.RELOAD

	var most: float = sk[2] * dt
	_yaw += clampf(angle_difference(_yaw, want_yaw) * minf(1.0, dt * 12.0), -most, most)
	_pitch += (want_pitch - _pitch) * minf(1.0, dt * 10.0)
	f.yaw = _yaw
	f.pitch = _pitch
	f.aim_yaw = _yaw
	f.aim_pitch = _pitch

	_grenade(m, f, foe)
	if f.cool <= 0.0 and _dash_t <= 0.0:
		_dash_t = 0.4 + rng.randf() * 0.6
		if foe and (f.hurt < 1.0 or rng.randf() < 0.25):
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
		# Spread out from team-mates walking the same line
		for k in range(f.squad * Match.SQUAD, f.id):
			var o := m.fighters[k]
			if o.alive and absf(o.x - f.x) < 1.2 and absf(o.z - f.z) < 1.2:
				f.mx *= 0.5
				f.mz *= 0.5
				break


func _side(m: Match) -> float:
	return -1.0 if m.rng.randf() < 0.5 else 1.0


## Nearest enemy in sight. Keeps a target for a moment after losing it.
func _look(m: Match, f: Fighter, dt: float) -> void:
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
		if d >= near:
			continue
		if d > 3.0 and absf(angle_difference(_yaw, atan2(-dx, -dz))) > (2.0 if o.id == _foe else 1.05):
			continue
		if not m.valley.can_see(from, Vector3(o.x, o.y + 1.2 - o.low(), o.z)):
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


func _grenade(m: Match, f: Fighter, foe: Fighter) -> void:
	if _frag_t > 0.0 or f.frags <= 0:
		return
	_frag_t = 0.5
	var at := Vector2.ZERO
	var y := 0.0
	if foe and m.rng.randf() < 0.3:
		at = Vector2(foe.x, foe.z)
		y = foe.y
	elif not foe and _foe >= 0 and _lost_t < 1.5 and _alarm_t > 0.0 and m.rng.randf() < 0.4:
		at = _alarm
		y = m.valley.floor_at(at.x, at.y)
	else:
		return
	var d := Vector2(at.x - f.x, at.y - f.z).length()
	if d < 6.5 or d > 20.0:
		return
	var arc := 0.5 * asin(minf(1.0, 16.0 * d * 0.8 / (Match.FRAG_SPEED * Match.FRAG_SPEED)))
	f.aim_yaw = atan2(-(at.x - f.x), -(at.y - f.z)) + (m.rng.randf() - 0.5) * 0.12
	f.aim_pitch = maxf(-0.2, arc - 0.2 + (y - f.y) / d)
	f.keys = f.keys & ~Fighter.FIRE | Fighter.TOSS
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
	# Nearly out: fetch an ammo box
	if f.slot > 0 or f.ammo[0] + f.spare[0] < m.guns[0].mag:
		if _box < 0 or m.boxes[_box] > 0.0:
			_box = -1
			var near := 40
			for k in m.boxes.size():
				var d := v.distance(5 + k, here)
				if m.boxes[k] <= 0.0 and d < near:
					near = d
					_box = k
		if _box >= 0:
			_walk(v, f, 5 + _box, v.goals[5 + _box])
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
