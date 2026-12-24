class_name Valley extends RefCounted
## The map as numbers: heights, fences, capture points and the ways between them. Collision, bullets and bots all read it.
## Follows src/sim/map.ts of the browser game.

const CELL := 2.0
const WALL := 4.0
## Highest step anybody walks up without jumping.
const STEP := 0.35
const FENCE := 1.05
const POINT_R := 8.0
const FAR := 65535

var w: int
var h: int
## Top of whatever stands in a cell, and the floor alone.
var heights: PackedFloat32Array
var floors: PackedFloat32Array
## West and north edge of every cell: 0 free, 1 rails, 2 a barrier.
var edges: PackedByteArray
## Number of the capture point that a cell belongs to, plus one.
var inside: PackedByteArray
## Cells on even floor with nothing around that could be touched.
var easy: PackedByteArray
## 1 is ice, 2 a bounce pad.
var kinds: PackedByteArray
## Everything that stands on the map: what it is, its cell, height of its foot, top, and what it withstands.
var props: Array[Prop] = []
## Number of the prop in a cell, or -1.
var prop_in: PackedInt32Array
var crate_spots: PackedVector2Array
var id := ""
var name := ""
var points: Array = []
## By side: x, z and yaw of eight places.
var spawns: Array = []
var ammo_spots: PackedVector2Array
## Steps from every cell to each goal. Goals are the points, then the ammo boxes, then the two bases.
var routes: PackedInt32Array
var goals: PackedInt32Array
var _size: int

## What the last raycast met.
var hit_t := 0.0
var hit_n := Vector3.ZERO
## What the last fence_near found.
var fence_at := Vector2.ZERO
var fence_top := 0.0
var fence_d := 0.0
var fence_x := false


class Prop:
	var what := ""
	var cell := 0
	var x := 0.0
	var z := 0.0
	var base := 0.0
	var top := 0.0
	var tough := 0.0
	var whole := 0.0
	## The share of a bullet's force that is left behind it.
	var left := 0.0


class Spot:
	var name: String
	var x: float
	var z: float
	var cell: int
	## Floor inside the circle that can be reached straight from its middle.
	var cells: PackedInt32Array
	## Floor a little further out, where somebody can come back.
	var landing: PackedInt32Array


func _init(p: Pack) -> void:
	var d := p.head
	w = d.w
	h = d.h
	_size = w * h
	heights = p.floats(d.heights)
	floors = p.floats(d.floor)
	edges = p.bytes(d.edges)
	inside = p.bytes(d.inside)
	easy = p.bytes(d.easy)
	kinds = p.bytes(d.kinds)
	id = d.id
	name = d.name
	for q in d.crateSpots:
		crate_spots.append(Vector2(q[0], q[1]))
	prop_in.resize(_size)
	prop_in.fill(-1)
	for q: Array in d.props:
		var o := Prop.new()
		o.what = q[0]
		o.cell = int(q[2]) * w + int(q[1])
		o.x = (q[1] + 0.5) * CELL
		o.z = (q[2] + 0.5) * CELL
		o.base = q[3]
		o.top = heights[o.cell]
		o.tough = q[4]
		o.whole = o.tough
		o.left = {crate = 0.55, tall = 0.45}.get(o.what, 0.0)
		prop_in[o.cell] = props.size()
		props.append(o)
	routes = p.ints(d.routes)
	goals = PackedInt32Array(d.goals)
	spawns = d.spawns
	for q in d.ammoSpots:
		ammo_spots.append(Vector2(q[0], q[1]))
	for q in d.points:
		var s := Spot.new()
		s.name = q.name
		s.x = q.x
		s.z = q.z
		s.cell = q.cell
		var k := points.size()
		for c: int in q.cells:
			var at := center(c)
			if clear_walk(s.x, s.z, at.x, at.y):
				s.cells.append(c)
		for c in _size:
			var far := routes[k * _size + c]
			if far > 4 and far < 12 and is_open(c):
				s.landing.append(c)
		points.append(s)


## Takes a prop away, or puts it back.
func break_prop(n: int, gone: bool) -> void:
	var o := props[n]
	heights[o.cell] = floors[o.cell] if gone else o.top
	o.tough = 0.0 if gone else o.whole


func mend_all() -> void:
	for n in props.size():
		break_prop(n, false)


## The breakable prop a ray runs into at distance `t`, or -1.
func prop_hit(a: Vector3, d: Vector3, t: float) -> int:
	var q := a + d * (t + 0.01)
	var c := cell_at(q.x, q.z)
	var n := prop_in[c] if c >= 0 else -1
	return n if n >= 0 and props[n].tough > 0.0 and q.y > props[n].base else -1


## How far a ray that enters a prop at `t` travels until it comes out again.
func through(n: int, a: Vector3, d: Vector3, t: float) -> float:
	var o := props[n]
	var low := Vector3(o.x - 1.0, o.base, o.z - 1.0)
	var high := Vector3(o.x + 1.0, o.top, o.z + 1.0)
	var out := INF
	for k in 3:
		if absf(d[k]) > 1e-9:
			out = minf(out, ((high[k] if d[k] > 0.0 else low[k]) - a[k]) / d[k])
	return maxf(t, out)


func cell_at(x: float, z: float) -> int:
	var i := floori(x / CELL)
	var j := floori(z / CELL)
	return -1 if i < 0 or j < 0 or i >= w or j >= h else j * w + i


func center(c: int) -> Vector2:
	return Vector2((c % w + 0.5) * CELL, (c / w + 0.5) * CELL)


func is_open(c: int) -> bool:
	return c >= 0 and heights[c] == floors[c]


func floor_at(x: float, z: float) -> float:
	var c := cell_at(x, z)
	return 0.0 if c < 0 else floors[c]


## Top of whatever is under somebody: a prop they stand on, or the floor.
func ground_below(x: float, y: float, z: float) -> float:
	var c := cell_at(x, z)
	if c < 0:
		return 0.0
	return heights[c] if heights[c] <= y + 0.3 else floors[c]


## The capture point whose circle covers a place, or -1.
func point_at(x: float, z: float) -> int:
	var c := cell_at(x, z)
	if c < 0 or inside[c] == 0:
		return -1
	var n := inside[c] - 1
	var s: Spot = points[n]
	return n if (s.x - x) * (s.x - x) + (s.z - z) * (s.z - z) < POINT_R * POINT_R else -1


func distance(goal: int, c: int) -> int:
	return routes[goal * _size + c] if c >= 0 else FAR


## The closest fence within `r`.
func fence_near(x: float, z: float, r: float) -> bool:
	var i0 := maxi(0, floori((x - r) / CELL))
	var i1 := mini(w - 1, floori((x + r) / CELL) + 1)
	var j0 := maxi(0, floori((z - r) / CELL))
	var j1 := mini(h - 1, floori((z + r) / CELL) + 1)
	var best := r
	var found := false
	for j in range(j0, j1 + 1):
		for i in range(i0, i1 + 1):
			var c := j * w + i
			for n in 2:
				if edges[c * 2 + n] == 0:
					continue
				var px := clampf(x, i * CELL, (i + 1) * CELL) if n else i * CELL
				var pz := j * CELL if n else clampf(z, j * CELL, (j + 1) * CELL)
				var d := sqrt((px - x) * (px - x) + (pz - z) * (pz - z))
				if d < best:
					best = d
					found = true
					fence_at = Vector2(px, pz)
					fence_top = maxf(floors[c], floors[c - (w if n else 1)]) + FENCE
					fence_d = d
					fence_x = n == 1
	return found


## Marches a ray through the grid. True when something solid is within `far`; hit_t and hit_n say where.
func raycast(ox: float, oy: float, oz: float, dx: float, dy: float, dz: float, far: float) -> bool:
	var i := floori(ox / CELL)
	var j := floori(oz / CELL)
	var si := 1 if dx > 0.0 else -1
	var sj := 1 if dz > 0.0 else -1
	var tdx := absf(CELL / dx) if dx else INF
	var tdz := absf(CELL / dz) if dz else INF
	var tx := (((i + 1) * CELL if dx > 0.0 else i * CELL) - ox) / dx if dx else INF
	var tz := (((j + 1) * CELL if dz > 0.0 else j * CELL) - oz) / dz if dz else INF
	var t0 := 0.0
	var nx := 0
	var nz := 0
	for n in 200:
		var t1 := minf(minf(tx, tz), far)
		var here := i >= 0 and j >= 0 and i < w and j < h
		var c := j * w + i
		if here:
			var top := heights[c]
			if oy + dy * t0 < top - 1e-6:
				hit_t = t0
				hit_n = Vector3(nx, 0 if nx or nz else 1, nz)
				return true
			if dy < 0.0:
				var tt := (top - oy) / dy
				if tt >= t0 and tt <= t1:
					hit_t = tt
					hit_n = Vector3.UP
					return true
		if t1 >= far:
			return false
		t0 = t1
		var across := tx < tz
		if here:
			# A barrier on the edge that the ray crosses now
			var to := c + si if across else c + sj * w
			var e := maxi(c, to) * 2 + (0 if across else 1)
			if to >= 0 and e < edges.size() and edges[e] == 2 and oy + dy * t0 < maxf(floors[c], floors[mini(to, _size - 1)]) + FENCE:
				hit_t = t0
				hit_n = Vector3(-si, 0, 0) if across else Vector3(0, 0, -sj)
				return true
		if across:
			i += si
			tx += tdx
			nx = -si
			nz = 0
		else:
			j += sj
			tz += tdz
			nz = -sj
			nx = 0
	return false


func can_see(a: Vector3, b: Vector3) -> bool:
	var d := b - a
	var long := maxf(d.length(), 0.001)
	d /= long
	return not raycast(a.x, a.y, a.z, d.x, d.y, d.z, long - 0.05)


## True when a body can walk straight between two points on the floor.
func clear_walk(ax: float, az: float, bx: float, bz: float, r := 0.5) -> bool:
	var n := maxi(1, ceili(Vector2(bx - ax, bz - az).length() / 0.5))
	var was := floor_at(ax, az)
	for k in range(1, n + 1):
		var x := ax + (bx - ax) * k / n
		var z := az + (bz - az) * k / n
		var c := cell_at(x, z)
		if c < 0:
			return false
		if easy[c]:
			was = floors[c]
			continue
		for q in 4:
			var e := cell_at(x + r if q & 1 else x - r, z + r if q & 2 else z - r)
			if e < 0 or heights[e] != floors[e] or floors[e] - was > STEP:
				return false
		if fence_near(x, z, r * 0.9):
			return false
		was = floors[c]
	return true


## Next place to walk to on the way to a goal.
func next_step(x: float, z: float, goal: int) -> Vector2:
	var at := goal * _size
	var c := cell_at(x, z)
	if c < 0:
		return center(goals[goal])
	var ways: Array[int] = [-1, 1, -w, w]
	if routes[at + c] == FAR:
		# Standing on a crate or a ledge: step to the closest reachable neighbour
		var best := c
		var low := FAR
		for d: int in [-1, 1, -w, w, -w - 1, -w + 1, w - 1, w + 1]:
			var e := c + d
			if e >= 0 and e < _size and routes[at + e] < low:
				low = routes[at + e]
				best = e
		return center(best)
	var out := center(c)
	var first := true
	for n in 7:
		var left := routes[at + c]
		if left <= 0:
			break
		for d in ways:
			var e := c + d
			if e < 0 or e >= _size:
				continue
			var a := maxi(c, e) * 2 + (1 if absi(d) == w else 0)
			if routes[at + e] == left - (4 if edges[a] else 1) and floors[e] - floors[c] <= STEP:
				c = e
				break
		var p := center(c)
		if not first and not clear_walk(x, z, p.x, p.y):
			break
		out = p
		first = false
	return out
