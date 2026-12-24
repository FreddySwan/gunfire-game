class_name Rig extends RefCounted
## The camera behind the shoulder. Follows src/client/rig.ts of the browser game.

var place := Vector3.ZERO
var back := 3.1
var _side := 0.72
var _y := 0.0
var _low := 0.0
var _at := Vector2.INF
var _to := Vector2.ZERO


static func ease_by(rate: float, dt: float) -> float:
	return 1.0 - exp(-rate * dt)


func reset(y: float) -> void:
	_at = Vector2.INF
	_y = y
	back = 3.1
	_side = 0.72


static func _free(v: Valley, o: Vector3, d: Vector3, far: float, gap: float) -> float:
	return maxf(0.0, v.hit_t - gap) if v.raycast(o.x, o.y, o.z, d.x, d.y, d.z, far + gap) else far


func third(v: Valley, at: Vector3, low: float, yaw: float, pitch: float, zoomed: bool, dt: float) -> void:
	_low += (low - _low) * ease_by(12.0, dt)
	var to := Vector2(at.x, at.z)
	if not (_at.is_finite() and to.distance_to(_at) < 3.0):
		_at = to
		_to = to
	if dt > 0.0:
		var lag := (to - _to) / (dt * 20.0)
		_at = to - lag + (_at - _to + lag) * exp(-20.0 * dt)
	_to = to
	_y = clampf(_y + (at.y - _y) * ease_by(14.0, dt), at.y - 0.45, at.y + 0.45)
	var o := Vector3(_at.x, _y + 1.72 - _low, _at.y)
	var s := sin(yaw)
	var c := cos(yaw)
	var right := Vector3(c, 0, -s)
	var wide := 0.62 if zoomed else 0.72
	var hard_side := _free(v, o, right, wide, 0.2)
	var beside := _side
	_side += (minf(wide, _free(v, o, right, wide, 0.45)) - _side) * ease_by(10.0, dt)
	_side = maxf(minf(_side, hard_side), beside - 9.0 * dt)
	var from := o + right * _side
	var far := 1.9 if zoomed else 3.1
	var d := Vector3(s * cos(pitch), -sin(pitch), c * cos(pitch))
	var hard := _free(v, from, d, far, 0.15)
	var soft := hard
	for q: float in [-0.9, 0.9]:
		# Fan out from the shoulder, so nearby corners count before they block
		var a := atan2(q, far)
		soft = minf(soft, maxf(0.5, _free(v, from, Vector3(d.x * cos(a) + d.z * sin(a), d.y, d.z * cos(a) - d.x * sin(a)), far, 0.25)))
	var was := back
	back += (soft - back) * ease_by(14.0 if soft < back else 4.0, dt)
	back = maxf(minf(back, hard), was - 14.0 * dt)
	place = from + d * back
	place.y = maxf(0.25, place.y)
