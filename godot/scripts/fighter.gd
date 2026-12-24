class_name Fighter extends RefCounted
## One person in the match, moved by a player or a bot. Follows src/sim/move.ts of the browser game.

const FIRE := 1
const JUMP := 2
const RELOAD := 4
const TOSS := 16
const ZOOM := 32
const SLIDE := 64
const SKILL := 2048
const CROUCH := 4096
## Which weapon to take out, 1 to 3, and which grenade, travel in the bits above, as in the messages to the server.
const NADE_BITS := 7
const SLOT_BITS := 9

const RADIUS := 0.45
const EYE := 1.5
const WALK := 5.4
const GRAVITY := 18.0
## How far away a jump turns into a vault, where it ends behind the fence, and how long it takes.
const REACH := 1.35
const PAST := 0.8
const VAULT := 0.6
## Jetpack: how high it lifts the feet, how fast it climbs, and how much faster it is than walking.
const JET_HIGH := 3.3
const JET_CLIMB := 4.6
const JET_SPEED := 1.5


## A weapon somebody carries.
class Arm:
	var w: Rules.Gun
	var gold := false
	var ammo := 0
	var spare := 0

	func mag() -> int:
		return roundi(w.mag * 1.5) if gold else w.mag

## What somebody wants to do in one step.
var mx := 0.0
var mz := 0.0
var keys := 0
var aim_yaw := 0.0
var aim_pitch := 0.0

var id := 0
var squad := 0
var name := ""
var human := false
var brain: Brain

var x := 0.0
var y := 0.0
var z := 0.0
var vx := 0.0
var vy := 0.0
var vz := 0.0
var yaw := 0.0
var pitch := 0.0
## Where it was one step ago, for drawing between two steps.
var was := Vector3.ZERO
var was_yaw := 0.0
var was_pitch := 0.0
var ground := true
var jumps := 0
## A jetpack is lifting right now.
var lift := false
var held := false
var slide := 0.0
var run := 0.0
var crouch := 0.0
var vault := 0.0
var cool := 0.0
var dash := 0.0

var hp := 100.0
var armor := 0.0
var alive := true
## Main weapon, second weapon and melee weapon, and which one is in the hands.
var packs: Array[Arm] = []
var slot := 0
var hand: Arm
## The last weapon ran dry and this one came out by itself.
var forced := false
var kind: Rules.Kind
var arm := 0
## Choice for the next life, and the last free one.
var next_kind: Rules.Kind
var next_arm := 0
var base_kind: Rules.Kind
var base_arm := 0
var reload := 0.0
var fire := 0.0
var heat := 0.0
var rush := 0.0
var slow := 0.0
var marked := 0.0
var blind := 0.0
## Seconds that the skill of the class still works.
var act := 0.0
var points := 0
var assists := 0
var chain := 0
var chain_t := 0.0
## Who hurt them, and when.
var hit_by := {}
var safe := 0.0
var hurt := 9.0
var down := 0.0
var ready := false
var at := -1
## Grenades left of each kind.
var nades := PackedInt32Array([1, 1, 1, 1])
var toss := 0.0
var kills := 0
var deaths := 0

var _ledge := 0.0


func low() -> float:
	return maxf(0.55 if slide > 0.0 else 0.0, crouch * 0.55)


## Whether a skill works right now.
func uses(id: String) -> bool:
	return act > 0.0 and alive and kind.skill.id == id


func guarded() -> bool:
	return act > 0.0 and alive and (kind.skill.id == "guard" or kind.skill.id == "siege")


## Whether somebody at a place cannot make out this fighter.
func unseen(px: float, pz: float) -> bool:
	return act > 0.0 and marked <= 0.0 and uses("cloak") and Vector2(px - x, pz - z).length() > 7.0


func eye() -> Vector3:
	return Vector3(x, y + EYE - low(), z)


func sprint() -> float:
	return clampf((run - 0.5) / 0.35, 0.0, 1.0)


## Height of the floor under a body, or -1 when something is in the way.
func _under(v: Valley, px: float, pz: float, feet: float) -> float:
	_ledge = 0.0
	var c := v.cell_at(px, pz)
	if c >= 0 and v.easy[c]:
		return v.floors[c]
	var top := 0.0
	var blocked := false
	for j in range(floori((pz - RADIUS) / 2.0), floori((pz + RADIUS) / 2.0) + 1):
		for i in range(floori((px - RADIUS) / 2.0), floori((px + RADIUS) / 2.0) + 1):
			var high := Valley.WALL if i < 0 or j < 0 or i >= v.w or j >= v.h else v.heights[j * v.w + i]
			if high == 0.0:
				continue
			var dx := clampf(px, i * 2.0, i * 2.0 + 2.0) - px
			var dz := clampf(pz, j * 2.0, j * 2.0 + 2.0) - pz
			if dx * dx + dz * dz >= RADIUS * RADIUS:
				continue
			if high == Valley.WALL or high > feet + Valley.STEP:
				blocked = true
				_ledge = maxf(_ledge, high)
			else:
				top = maxf(top, high)
	return -1.0 if blocked else top


## Whether a step runs into a fence. Moving away from one is always possible.
func _fenced(v: Valley, nx: float, nz: float) -> bool:
	var c := v.cell_at(nx, nz)
	if c >= 0 and v.easy[c]:
		return false
	if not v.fence_near(nx, nz, 0.36) or y >= v.fence_top:
		return false
	return v.fence_d < Vector2(v.fence_at.x - x, v.fence_at.y - z).length() - 1e-6


## Starts a vault when there is a fence ahead with room behind it.
func _over(v: Valley, dx: float, dz: float) -> bool:
	for k in 2:
		if not v.fence_near(x + dx * 0.8 * k, z + dz * 0.8 * k, REACH):
			continue
		var along := v.fence_x
		var top := v.fence_top
		var way := v.fence_at.y - z if along else v.fence_at.x - x
		var d := absf(way)
		var nx := 0.0 if along else signf(way)
		var nz := signf(way) if along else 0.0
		if d > REACH or d < 0.05 or dx * nx + dz * nz < 0.45 or top - y > 1.2 or top - y < 0.2:
			continue
		if not v.fence_near(x + nx * d, z + nz * d, 0.3) or v.fence_x != along:
			continue
		var far := d + PAST
		var tx := x + nx * far
		var tz := z + nz * far
		if absf(v.floor_at(tx, tz) - v.floor_at(x, z)) > Valley.STEP:
			continue
		if _under(v, x + nx * d, z + nz * d, y) < 0.0 or _under(v, tx, tz, y) < 0.0 or v.fence_near(tx, tz, 0.36):
			continue
		vault = VAULT
		vx = nx * far / VAULT
		vz = nz * far / VAULT
		vy = 0.0
		ground = false
		jumps = 1
		run = 0.0
		crouch = 0.0
		slide = minf(0.0, slide)
		dash = 0.0
		return true
	return false


static func _arc(k: float) -> float:
	return 0.62 * sin(PI * clampf(k, 0.0, 1.0))


func move(v: Valley, speed: float, frozen: bool, dt: float) -> void:
	var ix := 0.0 if frozen else mx
	var iz := 0.0 if frozen else mz
	var m := sqrt(ix * ix + iz * iz)
	if m > 1.0:
		ix /= m
		iz /= m
	var s := sin(yaw)
	var k := cos(yaw)

	if vault > 0.0:
		cool = maxf(0.0, cool - dt)
		held = keys & JUMP != 0
		var ax := x + vx * dt
		var az := z + vz * dt
		var from := 1.0 - vault / VAULT
		vault -= dt
		if vault < 1e-6:
			vault = 0.0
		if _under(v, ax, az, y) < 0.0:
			vault = 0.0
			vx = 0.0
			vz = 0.0
			return
		x = ax
		z = az
		y = maxf(v.floor_at(ax, az), y + _arc(1.0 - vault / VAULT) - _arc(from))
		return

	# Running straight ahead without shooting turns into a sprint
	var straight := m > 0.9 and iz > 0.6 and keys & (FIRE | ZOOM | CROUCH) == 0 and not frozen and not kind.heavy
	run = minf(0.85, run + dt) if straight else 0.0
	crouch = clampf(crouch + (dt if keys & CROUCH and ground else -dt) / 0.16, 0.0, 1.0)
	# The tank of a jetpack is `cool`: 0 is full. It only fills up on the ground.
	var skill := kind.skill
	lift = skill.jet and not frozen and cool < skill.cool and (keys & SKILL != 0 or (keys & JUMP != 0 and not ground))
	var pace := WALK * speed * (JET_SPEED if lift else 1.0) * (1.0 + sprint() * 0.25) * (1.0 - 0.52 * crouch)
	var tx := (ix * k - iz * s) * pace
	var tz := (-ix * s - iz * k) * pace
	var want := sqrt(tx * tx + tz * tz)

	if slide > 0.0:
		slide -= dt
		if slide <= 0.0 or frozen or not ground:
			slide = -1.1
	elif slide < 0.0:
		slide = minf(0.0, slide + dt)
	var fast := sqrt(vx * vx + vz * vz)
	if keys & SLIDE and not kind.heavy and slide == 0.0 and ground and not frozen and fast > 3.6:
		var go := 9.4 * clampf(speed, 0.8, 1.25)
		slide = 0.65
		vx = (tx / want if want > 1.0 else vx / fast) * go
		vz = (tz / want if want > 1.0 else vz / fast) * go

	if not skill.jet or ground:
		cool = maxf(0.0, cool - dt)
	if dash > 0.0:
		dash -= dt
		if dash <= 1e-6 or frozen:
			dash = 0.0
			vx *= 0.4
			vz *= 0.4
	if skill.dash and keys & SKILL and cool <= 0.0 and not frozen:
		vx = (tx / want if want > 1.0 else -s) * 17.0
		vz = (tz / want if want > 1.0 else -k) * 17.0
		dash = 0.2
		cool = skill.cool
		slide = minf(0.0, slide)

	var floor_here := v.floor_at(x, z)
	# 1 is ice, 2 a bounce pad
	var under := v.kinds[maxi(0, v.cell_at(x, z))] if ground and y < floor_here + 0.1 else 0
	var a := 0.0 if dash > 0.0 else minf(1.0, dt * (1.5 if slide > 0.0 else 2.6 if under == 1 else 14.0 if ground else 6.0 if lift else 3.5))
	vx += (tx - vx) * a
	vz += (tz - vz) * a

	var jump := not frozen and keys & JUMP != 0
	var stood := ground
	if jump and (not held or not ground) and _over(v, tx / want if want > 0.5 else -s, tz / want if want > 0.5 else -k):
		held = true
		return
	if jump and not held and not kind.heavy and (ground or jumps < kind.jumps):
		vy = 6.9
		jumps = 1 if ground else jumps + 1
		ground = false
	held = jump
	if lift:
		cool = minf(skill.cool, cool + dt * skill.cool / skill.time)
		vy = minf(JET_CLIMB, vy + (GRAVITY + 16.0) * dt)
		ground = false
		var top := maxf(JET_HIGH, floor_here + 2.0)
		if y > top - 1.0:
			vy = minf(vy, (top - y) * 4.0 + GRAVITY * dt)
	if under == 2 and not frozen:
		vy = 10.5
		jumps = 1
		ground = false

	var wall := 0.0
	var nx := x + vx * dt
	if _under(v, nx, z, y) >= 0.0 and not _fenced(v, nx, z):
		x = nx
	else:
		if absf(tx) > 1.0:
			wall = maxf(wall, _ledge)
		vx = 0.0
	var nz := z + vz * dt
	if _under(v, x, nz, y) >= 0.0 and not _fenced(v, x, nz):
		z = nz
	else:
		if absf(tz) > 1.0:
			wall = maxf(wall, _ledge)
		vz = 0.0
	# Pull up onto a ledge when jumping against it
	var rise := wall - y
	if not ground and vy < 3.2 and wall > 0.0 and wall - floor_here <= 2.21 and wall < 3.7 and rise > Valley.STEP and rise <= 1.35:
		vy = sqrt(2.0 * GRAVITY * (rise + 0.12))

	if dash > 0.0 and vy <= 0.0:
		vy = 0.0
	else:
		vy -= GRAVITY * dt
	y += vy * dt
	var f := maxf(0.0, _under(v, x, z, y - vy * dt))
	if vy <= 0.0 and (y <= f or (stood and ground and y - f <= Valley.STEP)):
		y = f
		vy = 0.0
		ground = true
		jumps = 0
	else:
		ground = false
