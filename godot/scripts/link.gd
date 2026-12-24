class_name Link extends Match
## A match that runs on the server. It looks like any other match from outside, but only guesses the player's own
## movement and shots at once. Everybody else is shown a moment late, between two updates, so that they walk evenly.

## Bits of what the server says about somebody.
enum { ALIVE = 1, GROUND = 2, SAFE = 4, LOADS = 8, GOLD = 16, RUSH = 64, SLOW = 128, MARKED = 256, SLIDES = 512, SPRINTS = 1024, BLIND = 2048, GUARDS = 4096, DASHES = 8192, CROUCHES = 16384, VAULTS = 32768, LIFTS = 65536, CLOAKS = 131072 }

const KINDS := ["flour", "sauce", "care"]
## Seconds that everybody keeps walking when an update is late.
const AHEAD := 0.1

var net: Net
var you := 0
## Somebody took a seat, left it or changed clothes.
var recast := true
var _snaps: Array[Dictionary] = []
var _now := {}
var _offset := -INF
var _late := 0.02
var _clock := 0.0
var _seq := 0
var _sent: Array[Dictionary] = []
var _broken := ""
var _chose := -9.0
var _said := {}


func _init(v: Valley, r: Rules, n: Net) -> void:
	super()
	net = n
	valley = v
	rules = r
	v.mend_all()
	for p in v.points:
		flags.append(Flag.new())
	boxes.resize(v.ammo_spots.size())
	for i in SQUAD * 2:
		var f := Fighter.new()
		f.id = i
		f.squad = 0 if i < SQUAD else 1
		f.kind = r.classes[0]
		f.next_kind = f.kind
		f.base_kind = f.kind
		f.hand = _arm_of(f.kind.arms[0])
		f.packs = [f.hand]
		fighters.append(f)
	seats()
	net.started.connect(seats)
	# What happened while the map was loading is over
	for q in net.fresh:
		q.s.ev = []
	_read()
	if not _now.is_empty():
		_clock = _now.t
		_others()
		var row: Array = _now.f[you]
		fighters[you].yaw = row[4]
		for f in fighters:
			f.was = Vector3(f.x, f.y, f.z)


## Who sits where. The server says it again whenever that changes.
func seats() -> void:
	if net.go.is_empty():
		return
	you = int(net.go.you)
	for i in fighters.size():
		fighters[i].name = net.go.names[i]
		fighters[i].human = i == you
	recast = true


func wears(i: int) -> Array:
	return net.go.gear[i] if net.go.has("gear") else []


func choose(f: Fighter, n: int, arm: int) -> void:
	if rules.classes[n].price > f.points:
		return
	f.next_kind = rules.classes[n]
	f.next_arm = clampi(arm, 0, f.next_kind.arms.size() - 1)
	_chose = Net.now()
	net.say({t = "class", i = n, arm = f.next_arm})


func deploy(f: Fighter, at: int) -> void:
	f.at = at
	f.ready = true
	net.say({t = "deploy", at = at})


func step() -> void:
	events.clear()
	tick += 1
	for f in fighters:
		f.was = Vector3(f.x, f.y, f.z)
		f.was_yaw = f.yaw
		f.was_pitch = f.pitch
	_read()
	if _now.is_empty():
		return
	# The clock runs evenly and is only nudged towards the server's
	var seen := _clock
	var want := Net.now() + _offset - TICK - clampf(_late * 1.3 + 0.01, 0.02, 0.16)
	_clock += TICK
	_clock = want if absf(want - _clock) > 0.25 else lerpf(_clock, want, 1.0 - exp(-2.5 * TICK))
	_others()
	_own(seen)


# --- Updates from the server ---


func _read() -> void:
	for q in net.fresh:
		var s: Dictionary = q.s
		var o: float = s.t - q.at
		_offset = o if o > _offset else _offset + (o - _offset) * 0.03
		# How late updates tend to be. Rises fast after a bad moment and falls slowly
		var slip := minf(0.25, _offset - o)
		_late += (slip - _late) * (0.2 if slip > _late else 0.012)
		_snaps.append(s)
		if _snaps.size() > 30:
			_snaps.pop_front()
		_now = s
		_mend_all(s.bk)
		for e: Dictionary in s.ev:
			_told(e)
	if net.fresh.is_empty():
		return
	net.fresh.clear()
	_state(_now)
	_me(_now)


## Everything that is not a fighter.
func _state(s: Dictionary) -> void:
	time = s.t
	phase = s.ph
	left = s.pt
	score = PackedInt32Array([int(s.sc[0]), int(s.sc[1])])
	reveal = PackedFloat32Array(s.rv)
	if phase == "done" and winner < 0:
		winner = 0 if score[0] > score[1] else 1
	for k in flags.size():
		var p: Array = s.p[k]
		flags[k].owner = int(p[0])
		flags[k].lean = p[1]
		flags[k].n = PackedInt32Array([int(p[2]), int(p[3])])
	for k in boxes.size():
		boxes[k] = 0.0 if s.bx[k] else 1.0
	zones.clear()
	clouds.clear()
	for q: Array in s.z:
		var z := Zone.new()
		z.id = int(q[0])
		z.kind = KINDS[int(q[1])]
		z.at = Vector3(q[2], q[3], q[4])
		z.r = q[5]
		z.t = q[6]
		z.by = int(q[7])
		zones.append(z)
		if z.kind == "flour" and z.t > 0.8:
			clouds.append(Vector4(z.at.x, z.at.y, z.at.z, z.r))
	crates.clear()
	for q: Array in s.c:
		var c := Crate.new()
		c.id = int(q[0])
		c.x = q[1]
		c.z = q[2]
		c.y = q[3]
		crates.append(c)
	sentries.clear()
	for q: Array in s.tu:
		var t := Sentry.new()
		t.id = int(q[0])
		t.by = int(q[1])
		t.at = Vector3(q[2], q[3], q[4])
		t.yaw = q[5]
		t.hp = q[6]
		sentries.append(t)


func _standing(mask: String, n: int) -> bool:
	return n >> 2 >= mask.length() or not (mask.substr(n >> 2, 1).hex_to_int() >> (n & 3)) & 1


## Cover that broke or came back. Falling apart has an event of its own, which is missing for whoever joins later.
func _mend_all(mask: String) -> void:
	if mask == _broken:
		return
	for n in valley.props.size():
		var up := _standing(mask, n)
		if up != _standing(_broken, n):
			valley.break_prop(n, not up)
			events.append({e = "mend" if up else "gone", n = n})
	_broken = mask


func _arm_of(w: int, old: Fighter.Arm = null) -> Fighter.Arm:
	if old and old.w.num == w:
		return old
	var a := Fighter.Arm.new()
	a.w = rules.guns[w]
	return a


## What the server knows about the player: takes it over, then repeats the steps that it has not seen yet.
func _me(s: Dictionary) -> void:
	var f := fighters[you]
	var m: Dictionary = s.me
	var row: Array = s.f[you]
	var bits := int(row[8])
	f.alive = bits & ALIVE != 0
	f.hp = row[6]
	f.armor = row[7]
	f.kills = int(row[10])
	f.deaths = int(row[11])
	f.assists = int(row[12])
	f.safe = 1.0 if bits & SAFE else 0.0
	f.rush = 1.0 if bits & RUSH else 0.0
	f.slow = 1.0 if bits & SLOW else 0.0
	f.marked = 1.0 if bits & MARKED else 0.0
	f.kind = rules.classes[int(m.cls)]
	f.arm = int(m.arm)
	f.points = int(m.pts)
	if Net.now() - _chose > 0.6:
		f.next_kind = rules.classes[int(m.next)]
		f.next_arm = int(m.narm)
	f.nades = PackedInt32Array(m.nades)
	f.blind = m.blind
	f.act = m.act
	f.down = 0.0 if f.alive else AUTO - float(m.auto)
	f.ready = m.ready
	f.reload = m.reload
	var packs: Array[Fighter.Arm] = []
	for k in m.slots.size():
		var q: Array = m.slots[k]
		var a := _arm_of(int(q[0]), f.packs[k] if k < f.packs.size() else null)
		a.ammo = maxi(1, int(q[1])) if a.w.kind == Rules.MELEE else int(q[1])
		a.spare = int(q[2])
		a.gold = k == 0 and bits & GOLD != 0
		packs.append(a)
	f.packs = packs
	if f.slot != int(m.slot):
		f.fire = 0.25
		f.heat = 0.0
	f.slot = int(m.slot)
	f.hand = packs[f.slot]

	f.x = m.x
	f.y = m.y
	f.z = m.z
	f.vx = m.vx
	f.vy = m.vy
	f.vz = m.vz
	f.ground = m.ground
	f.jumps = int(m.jumps)
	f.held = m.held
	f.slide = m.slide
	f.run = m.run
	f.crouch = m.crouch
	f.vault = m.vault
	f.cool = m.cool
	f.dash = m.dash
	while not _sent.is_empty() and _sent[0].seq <= m.ack:
		_sent.pop_front()
	if not f.alive:
		_sent.clear()
	var wish := [f.mx, f.mz, f.yaw, f.pitch, f.keys]
	for c in _sent:
		_walk(f, c)
		if c.has("shot") and f.hand.w.kind != Rules.MELEE:
			f.hand.ammo = maxi(0, f.hand.ammo - 1)
	f.mx = wish[0]
	f.mz = wish[1]
	f.yaw = wish[2]
	f.pitch = wish[3]
	f.keys = wish[4]


func _walk(f: Fighter, c: Dictionary) -> void:
	f.mx = c.mx
	f.mz = c.mz
	f.yaw = c.yaw
	f.pitch = c.pitch
	f.keys = c.b
	f.move(valley, _now.me.speed, _now.me.frozen, TICK)


## Everybody else and everything that flies, at the time that is shown.
func _others() -> void:
	var a := _snaps[-1]
	var b := a
	for i in range(_snaps.size() - 1, 0, -1):
		if _snaps[i - 1].t <= _clock:
			a = _snaps[i - 1]
			b = _snaps[i]
			break
	var gap: float = b.t - a.t
	var raw := maxf(0.0, (_clock - a.t) / gap) if gap > 0.0 else 1.0
	var k := minf(1.0, raw)
	var on := minf(raw, 1.0 + AHEAD / gap) if gap > 0.0 else 1.0
	for i in fighters.size():
		if i != you:
			_other(fighters[i], a.f[i], b.f[i], k, on, gap)
	shells.clear()
	for q: Array in b.j:
		var s := Shell.new()
		s.id = int(q[0])
		s.kind = int(q[4])
		s.at = Vector3(q[1], q[2], q[3])
		for p: Array in a.j:
			if p[0] == q[0]:
				s.at = Vector3(p[1], p[2], p[3]).lerp(s.at, k)
		s.was = _said.get(s.id, s.at)
		shells.append(s)
	_said.clear()
	for s in shells:
		_said[s.id] = s.at


func _other(f: Fighter, p: Array, q: Array, k: float, on: float, gap: float) -> void:
	var bits := int(q[8])
	var alive := bits & ALIVE != 0
	var far := Vector2(q[1] - p[1], q[3] - p[3])
	var go := on if alive and far.length() < 2.0 else k
	f.x = p[1] + (q[1] - p[1]) * go
	f.y = p[2] + (q[2] - p[2]) * k
	f.z = p[3] + (q[3] - p[3]) * go
	f.yaw = lerp_angle(p[4], q[4], k)
	f.pitch = lerpf(p[5], q[5], k)
	f.vx = far.x / gap if gap > 0.0 and far.length() < 2.0 else 0.0
	f.vz = far.y / gap if gap > 0.0 and far.length() < 2.0 else 0.0
	f.hp = q[6]
	f.armor = q[7]
	var ground := bits & GROUND != 0
	if f.alive and alive and f.ground and not ground and q[2] > p[2]:
		events.append({e = "jump", i = f.id})
	f.ground = ground
	f.alive = alive
	f.safe = 1.0 if bits & SAFE else 0.0
	f.rush = 1.0 if bits & RUSH else 0.0
	f.slow = 1.0 if bits & SLOW else 0.0
	f.marked = 1.0 if bits & MARKED else 0.0
	f.blind = 1.0 if bits & BLIND else 0.0
	f.lift = bits & LIFTS != 0
	f.dash = 0.1 if bits & DASHES else 0.0
	f.run = 0.85 if bits & SPRINTS else 0.0
	f.crouch = move_toward(f.crouch, 1.0 if bits & CROUCHES else 0.0, TICK / 0.16)
	if bits & SLIDES:
		if f.slide <= 0.0:
			events.append({e = "slide", i = f.id})
		f.slide = 0.3
	else:
		f.slide = 0.0
	f.vault = (maxf(0.02, f.vault - TICK) if f.vault > 0.0 else Fighter.VAULT) if bits & VAULTS else 0.0
	f.kind = rules.classes[int(q[14])]
	f.hand = _arm_of(int(q[9]), f.hand)
	f.hand.gold = bits & GOLD != 0
	f.hand.ammo = ceili(q[13] * f.hand.mag() / 10.0)
	var long := f.hand.w.reload * f.kind.load
	f.reload = (maxf(0.02, f.reload - TICK) if f.reload > 0.0 else long) if bits & LOADS else 0.0
	f.act = 1.0 if bits & (GUARDS | CLOAKS) else 0.0
	f.kills = int(q[10])
	f.deaths = int(q[11])
	f.assists = int(q[12])


## Events come with plain numbers. Some have been shown already, when the player pressed the button.
func _told(e: Dictionary) -> void:
	for k: String in ["i", "by", "to", "of", "w", "k", "n", "d", "a", "r", "squad", "at"]:
		if e.get(k) is float and (k != "r" and k != "d" and k != "a"):
			e[k] = int(e[k])
	var mine: bool = e.get("i", -1) == you and not e.e in ["sentry", "clank"]
	match e.e:
		"shot":
			var lines := []
			for n in range(0, e.p.size(), 6):
				var from := Vector3(e.p[n], e.p[n + 1], e.p[n + 2])
				var to := Vector3(e.p[n + 3], e.p[n + 4], e.p[n + 5])
				var d := (to - from).normalized()
				var side := Vector3.ZERO
				if d and valley.raycast(to.x - d.x * 0.1, to.y - d.y * 0.1, to.z - d.z * 0.1, d.x, d.y, d.z, 0.2):
					side = valley.hit_n
				lines.append_array([from, to, side])
			e.p = lines
			e.late = mine
		"honk", "bonk":
			if mine:
				return
		"throw":
			# The shells of launchers say it too, but those are heard as shots
			if mine or not e.has("k"):
				return
			e.e = "toss"
		"skill":
			if mine and rules.skills[e.k].dash:
				return
		"hit", "boom", "pop", "clank", "scrap":
			e.at = Vector3(e.x, e.y, e.z)
		"crate":
			e.at = Vector3(e.x, valley.floor_at(e.x, e.z), e.z)
		"sentry":
			e.a = Vector3(e.p[0], e.p[1], e.p[2])
			e.b = Vector3(e.p[3], e.p[4], e.p[5])
		"take":
			e.who = e.who.map(func(n: float) -> int: return int(n))
		"points":
			if not mine:
				fighters[e.i].points += e.n
		"spawn":
			if mine:
				_sent.clear()
				fighters[you].yaw = _now.f[you][4]
		"done":
			winner = e.squad
	if e.has("hit"):
		e.hit = e.hit.map(func(n: float) -> int: return int(n))
	events.append(e)


# --- The player ---


func _own(seen: float) -> void:
	var f := fighters[you]
	_seq += 1
	var c := {seq = _seq, mx = snappedf(f.mx, 0.01), mz = snappedf(f.mz, 0.01), yaw = snappedf(f.yaw, 0.0001), pitch = snappedf(f.pitch, 0.0001), ay = snappedf(f.aim_yaw, 0.0001), ap = snappedf(f.aim_pitch, 0.0001), b = f.keys, rt = snappedf(seen, 0.001)}
	net.say({t = "cmd", c = [c]})
	if not f.alive:
		return
	var busy := f.vault > 0.0
	var dash := f.dash
	var slide := f.slide
	var up := f.ground
	_walk(f, c)
	_sent.append(c)
	if _sent.size() > 60:
		_sent.pop_front()
	if f.dash > dash:
		events.append({e = "skill", i = you, k = f.kind.skill.num})
	if f.slide > 0.0 and slide <= 0.0:
		events.append({e = "slide", i = you})
	if up and not f.ground and (f.vy > 2.0 or f.vault > 0.0) and not f.lift:
		events.append({e = "jump", i = you})
	f.fire = maxf(0.0, f.fire - TICK)
	f.toss = maxf(0.0, f.toss - TICK)
	if phase != "live" or busy:
		return
	var p := f.hand
	var g := p.w
	var fire := f.keys & Fighter.FIRE != 0
	if fire and f.fire <= 0.0 and f.reload <= 0.0 and p.ammo > 0:
		# Own shots are seen and heard at once. The server decides what they hit
		f.fire = 1.0 / (g.rate * (0.7 + f.heat * 1.3 if g.ramp else 1.0))
		c.shot = true
		if g.kind == Rules.MELEE:
			events.append({e = "bonk", i = you})
		else:
			p.ammo -= 1
			events.append({e = "honk" if g.kind == Rules.HONK else "shot", i = you, w = g.num, p = [], yaw = f.aim_yaw, pitch = f.aim_pitch})
	f.heat = clampf(f.heat + (TICK / 1.6 if fire and p.ammo > 0 and f.reload <= 0.0 else -TICK * 1.5), 0.0, 1.0)
	var kind := (f.keys >> Fighter.NADE_BITS) & 3
	if f.keys & Fighter.TOSS and f.nades[kind] > 0 and f.toss <= 0.0:
		f.toss = 0.8
		events.append({e = "toss", i = you, k = kind})
