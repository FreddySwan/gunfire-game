class_name Sounds extends Node3D
## Plays the sounds of the browser game. Loudness by distance is worked out here, the engine only adds left and right.
## In a browser the page plays them itself, see web/shell.html.
## Follows src/client/audio.ts.

## Sounds that are heard from further away than nine metres.
const CARRY := {boom = 26.0, finale = 60.0, glitter = 20.0, scrap = 16.0, smash = 13.0, sentry = 13.0}
## How each weapon sounds from far away: 0 pistols and submachine guns, 1 rifles, 2 heavy rifles, 3 shotguns, -1 for quiet ones.
const KIND := [0, 0, 1, 3, 2, 3, -1, 0, 2, 1, -1, -1, 2, 3, 0, -1, 1, 0, 3, -1, 1, -1, 3, 2, 3, -1]
## Which set of loading sounds a weapon has. None for the shovel.
const LOADS := [0, 1, 1, 3, 2, 3, 4, 4, 2, 1, 4, 1, 4, 4, 0, -1, 1, 1, 1, 2, 4, 0, 3, 3, 3, -1]
const MELEE := 15
const VOICES := 22
## So many sounds of others start with one picture.
const MOST := 4
const NEAR := 9.0
const ALL := 0.8
## Air swallows the high part of a sound first: from how far away, and what still comes through.
const AIR := [[26.0, 8000.0], [48.0, 4000.0], [80.0, 2200.0]]

## What the floor of the map sounds like: "", "snow" or "sand".
var ground := ""

var _clips := {}
var _voices: Array[AudioStreamPlayer3D] = []
var _flat: Array[AudioStreamPlayer] = []
var _next := 0
var _flat_next := 0
var _hit_at := 0
## Sounds of others since the last picture: how loud, which clip, where.
var _wish: Array = []
## Which take of a sound was heard last.
var _last := {}
## What is on the right of the listener.
var right := Vector3.RIGHT
var _page: JavaScriptObject


func _init() -> void:
	if OS.has_feature("web"):
		_page = JavaScriptBridge.get_interface("gunfireSound")
	var table: Dictionary = JSON.parse_string(FileAccess.get_file_as_string("res://baked/sounds.json"))
	for name: String in table:
		var all := []
		for n in int(table[name]):
			var clip := "%s_%d" % [name, n]
			all.append(clip if _page else load("res://baked/sound/%s.wav" % clip))
		_clips[name] = all
	if _page:
		return
	_buses()
	for k in VOICES:
		var p := AudioStreamPlayer3D.new()
		p.attenuation_model = AudioStreamPlayer3D.ATTENUATION_DISABLED
		p.attenuation_filter_db = 0.0
		p.panning_strength = 0.8
		add_child(p)
		_voices.append(p)
	for k in 10:
		var p := AudioStreamPlayer.new()
		p.bus = "Effects"
		add_child(p)
		_flat.append(p)


## The ways to the speakers. The first holds back only the loudest moments, so that a blast does not flatten everything else.
static func _buses() -> void:
	if AudioServer.get_bus_index("Effects") >= 0:
		return
	AudioServer.add_bus()
	AudioServer.set_bus_name(AudioServer.bus_count - 1, "Effects")
	var press := AudioEffectCompressor.new()
	press.threshold = -10.0
	press.ratio = 8.0
	press.attack_us = 2000.0
	press.release_ms = 160.0
	AudioServer.add_bus_effect(AudioServer.bus_count - 1, press)
	for k in AIR.size():
		AudioServer.add_bus()
		var n := AudioServer.bus_count - 1
		AudioServer.set_bus_name(n, "Air%d" % k)
		AudioServer.set_bus_send(n, "Effects")
		var air := AudioEffectLowPassFilter.new()
		air.cutoff_hz = AIR[k][1]
		AudioServer.add_bus_effect(n, air)


static func _bus(far: float) -> String:
	var name := "Effects"
	for k in AIR.size():
		if far > AIR[k][0]:
			name = "Air%d" % k
	return name



## The clip, or its name when the page plays it. Never the same take twice in a row.
func _any(name: String) -> Variant:
	var clips: Array = _clips.get(name, [])
	if clips.size() < 2:
		return clips[0] if clips else null
	var old: int = _last.get(name, -1)
	var n := randi() % (clips.size() - (0 if old < 0 else 1))
	if old >= 0 and n >= old:
		n += 1
	_last[name] = n
	return clips[n]


## A burst of hits does not add up to one loud noise.
func _burst(name: String) -> bool:
	if not name in ["hit", "armor", "metal", "guard"]:
		return false
	var now := Time.get_ticks_msec()
	if now - _hit_at < 35:
		return true
	_hit_at = now
	return false


## Something of the player's own, or that has no place.
func own(name: String, loud := 0.9) -> void:
	var vary := 0.03
	if name == "step":
		name += ground
		loud *= 0.39
		vary = 0.07
	var clip: Variant = _any(name)
	if Prefs.effects <= 0.0 or not clip or _burst(name):
		return
	if _page:
		_page.play(clip, loud * Prefs.effects * ALL, 0.0, randf_range(1.0 - vary, 1.0 + vary), 0.0)
		return
	var p := _flat[_flat_next]
	_flat_next = (_flat_next + 1) % _flat.size()
	p.stream = clip
	p.volume_db = linear_to_db(loud * Prefs.effects * ALL)
	p.pitch_scale = randf_range(1.0 - vary, 1.0 + vary)
	p.play()


func at(name: String, place: Vector3, ear: Vector3, loud := 0.9, carry := 0.0) -> void:
	if carry <= 0.0:
		carry = CARRY.get(name, NEAR)
	var vary := 0.03
	if name == "step":
		name += ground
		vary = 0.07
	var v := loud / (1.0 + pow(place.distance_to(ear) / carry, 1.6))
	if v < 0.02 or Prefs.effects <= 0.0 or _burst(name):
		return
	var clip: Variant = _any(name)
	if not clip:
		return
	_wish.append([v, clip, place, randf_range(1.0 - vary, 1.0 + vary)])


## Starts the loudest sounds of the last moment. In a large fight nobody hears the others anyway.
func update(ear: Vector3) -> void:
	if _wish.size() > MOST:
		_wish.sort_custom(func(a: Array, b: Array) -> bool: return a[0] > b[0])
	for k in mini(MOST, _wish.size()):
		var far := ear.distance_to(_wish[k][2])
		if _page:
			_page.play(_wish[k][1], _wish[k][0] * Prefs.effects * ALL, (_wish[k][2] - ear).normalized().dot(right) * 0.8 if far > 1.0 else 0.0, _wish[k][3], maxf(900.0, 16000.0 / (1.0 + pow((far - 12.0) / 22.0, 1.3))) if far > 12.0 else 0.0)
			continue
		var p := _voices[_next]
		_next = (_next + 1) % VOICES
		p.stream = _wish[k][1]
		p.volume_db = linear_to_db(_wish[k][0] * Prefs.effects * ALL)
		p.pitch_scale = _wish[k][3]
		p.bus = _bus(far)
		p.position = _wish[k][2]
		p.play()
	_wish.clear()


## A shot sounds sharp close by and dull from afar.
func shot(w: Rules.Gun, place: Vector3, ear: Vector3) -> void:
	var kind: int = KIND[w.num]
	var far := clampf((place.distance_to(ear) - 16.0) / 34.0, 0.0, 1.0) if kind >= 0 else 0.0
	var carry := 15.0 if kind >= 0 else 8.0
	at(_name(w), place, ear, 0.8 * sqrt(1.0 - far), carry)
	if far > 0.05:
		at("f%d" % kind, place, ear, 0.95 * sqrt(far), carry)


func shot_own(w: Rules.Gun) -> void:
	own(_name(w), 0.75)


func _name(w: Rules.Gun) -> String:
	return "s%d" % (MELEE if w.kind == Rules.MELEE else w.num)


## The magazine leaves, the new one goes in, the action closes: `step` is out, in or act.
func reload(step: String, w: Rules.Gun) -> void:
	if LOADS[w.num] >= 0:
		own("%s%d" % [step, LOADS[w.num]], 0.8)
