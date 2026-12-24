class_name Meter extends RefCounted
## Counts frames, and lowers the sharpness of the picture when a device cannot keep up.

## What the picture is measured against: this many frames a second.
const GOAL := 40.0
const STEPS := [1.0, 0.85, 0.75, 0.65, 0.55, 0.5]

var fps := 0
## Milliseconds of a frame that the processor needs: for the game, for the match alone, and for handing everything to the graphics chip.
var mine := 0.0
var sim := 0.0
var draw := 0.0
var worst := 0.0
var step := 0
## Chosen by hand, or -1 to let the meter decide.
var fixed := -1
var frames := 0

var _port: Viewport
var _list := PackedFloat32Array()
var _t := 0.0
var _n := 0
var _long := 0.0
var _mine := 0.0
var _draw := 0.0
var _sim := 0.0
var _slow := 0
var _fast := 0
var _failed := {}
## Step and rate before the picture was made coarser.
var _from := -1
var _had := 0
## The device never shows more than 30, for example an iPhone that saves its battery. A coarser picture does not help then.
var capped := false
var _clock := 0.0
var _rest := 0.0


func _init(port: Viewport, mobile: bool) -> void:
	_port = port
	# Asking a browser's graphics chip for the time makes everything wait for its answer
	RenderingServer.viewport_set_measure_render_time(port.get_viewport_rid(), not OS.has_feature("web"))
	step = 1 if mobile else 0
	_apply()


func scale() -> float:
	return STEPS[step]


func choose(n: int) -> void:
	fixed = n
	if n >= 0:
		step = n
	_apply()


func _apply() -> void:
	_port.scaling_3d_scale = STEPS[step]
	# The picture is built anew, so the next moment does not count
	_rest = 0.5


func clear() -> void:
	_list.clear()
	frames = 0


## `script_ms` and `match_ms` are milliseconds spent in scripts.
func frame(dt: float, script_ms: float, match_ms: float, counts: bool) -> void:
	_clock += dt
	_rest -= dt
	if counts and _rest <= 0.0 and dt < 1.0:
		_list.append(dt)
		frames += 1
	_t += dt
	_n += 1
	_long = maxf(_long, dt)
	_mine += script_ms
	_draw += RenderingServer.viewport_get_measured_render_time_cpu(_port.get_viewport_rid())
	_sim += match_ms
	if _t < 1.0:
		return
	fps = roundi(_n / _t)
	mine = _mine / _n
	draw = _draw / _n
	sim = _sim / _n
	worst = _long * 1000.0
	if counts and fixed < 0 and _rest <= 0.0:
		_decide()
	if fps > 33:
		_from = -1
	_t = 0.0
	_n = 0
	_long = 0.0
	_mine = 0.0
	_draw = 0.0
	_sim = 0.0


func _decide() -> void:
	# Fewer points on the screen do not help when it is the processor that is late
	var busy := mine * fps / 1000.0 > 0.8
	if capped and fps > 33:
		capped = false
	_slow = _slow + 1 if fps < (27.0 if capped else GOAL + 6) and not busy else 0
	if _from >= 0 and step - _from >= 2 and _slow >= 2 and _had >= 28 and _had <= 31 and absi(fps - _had) <= 1:
		capped = true
		step = _from
		_from = -1
		_slow = 0
		_apply()
		return
	_fast = _fast + 1 if fps >= GOAL + 16 else 0
	if _slow >= 2 and step < STEPS.size() - 1:
		_failed[step] = _clock
		if _from < 0:
			_from = step
			_had = fps
		step += 1 if fps > 33 else 2
		step = mini(step, STEPS.size() - 1)
		_slow = 0
		_apply()
	elif _fast >= 6 and step > 0 and _clock - _failed.get(step - 1, -999.0) > 60.0:
		step -= 1
		_fast = 0
		_apply()


## Average rate, rate of the slowest hundredth of all frames, and the share of time with at least 40.
func summary() -> Dictionary:
	if _list.size() < 30:
		return {}
	var all := _list.duplicate()
	all.sort()
	var sum := 0.0
	for v in all:
		sum += v
	var last := maxi(1, all.size() / 100)
	var tail := 0.0
	for k in last:
		tail += all[all.size() - 1 - k]
	# Seconds, not frames: a slow second counts as much as a fast one
	var good := 0.0
	var part := 0.0
	var n := 0
	var seconds := 0
	for v in _list:
		part += v
		n += 1
		if part >= 1.0:
			seconds += 1
			good += 1.0 if n / part >= GOAL else 0.0
			part = 0.0
			n = 0
	return {average = all.size() / sum, low = last / tail, good = good / maxi(1, seconds), time = sum}
