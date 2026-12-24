class_name Sounds extends Node3D
## Plays the sounds of the browser game. Loudness by distance is worked out here, the engine only adds left and right.
## Follows src/client/audio.ts.

## Sounds that are heard from further away than nine metres.
const CARRY := {boom = 26.0, finale = 60.0, glitter = 20.0, scrap = 16.0, smash = 13.0, sentry = 13.0}
## How each weapon sounds from far away: 0 pistols and submachine guns, 1 rifles, 2 heavy rifles, 3 shotguns, -1 for quiet ones.
const KIND := [0, 0, 1, 3, 2, 3, -1, 0, 2, 1, -1, -1, 2, 3, 0, -1, 1, 0, 3, -1, 1, -1, 3, 2, 3, -1]
## Which set of loading sounds a weapon has. None for the shovel.
const LOADS := [0, 1, 1, 3, 2, 3, 4, 4, 2, 1, 4, 1, 4, 4, 0, -1, 1, 1, 1, 2, 4, 0, 3, 3, 3, -1]
const MELEE := 15
const VOICES := 22
const NEAR := 9.0
## The engine plays the clips a little louder than a browser does.
const ALL := 0.62

## What the floor of the map sounds like: "", "snow" or "sand".
var ground := ""

var _clips := {}
var _voices: Array[AudioStreamPlayer3D] = []
var _flat: Array[AudioStreamPlayer] = []
var _next := 0
var _flat_next := 0
var _hit_at := 0


func _init() -> void:
	var table: Dictionary = JSON.parse_string(FileAccess.get_file_as_string("res://baked/sounds.json"))
	for name: String in table:
		var all := []
		for n in int(table[name]):
			all.append(load("res://baked/sound/%s_%d.wav" % [name, n]))
		_clips[name] = all
	for k in VOICES:
		var p := AudioStreamPlayer3D.new()
		p.attenuation_model = AudioStreamPlayer3D.ATTENUATION_DISABLED
		p.attenuation_filter_db = 0.0
		p.panning_strength = 0.8
		add_child(p)
		_voices.append(p)
	for k in 10:
		var p := AudioStreamPlayer.new()
		add_child(p)
		_flat.append(p)


func _any(name: String) -> AudioStream:
	var clips: Array = _clips.get(name, [])
	return clips[randi() % clips.size()] if clips else null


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
	if name == "step":
		name += ground
		loud *= 0.38
	var clip := _any(name)
	if Prefs.effects <= 0.0 or not clip or _burst(name):
		return
	var p := _flat[_flat_next]
	_flat_next = (_flat_next + 1) % _flat.size()
	p.stream = clip
	p.volume_db = linear_to_db(loud * Prefs.effects * ALL)
	p.pitch_scale = randf_range(0.97, 1.03)
	p.play()


func at(name: String, place: Vector3, ear: Vector3, loud := 0.9, carry := 0.0) -> void:
	if carry <= 0.0:
		carry = CARRY.get(name, NEAR)
	if name == "step":
		name += ground
	var v := loud / (1.0 + pow(place.distance_to(ear) / carry, 1.6))
	if v < 0.02 or Prefs.effects <= 0.0 or _burst(name):
		return
	var clip := _any(name)
	if not clip:
		return
	var p := _voices[_next]
	_next = (_next + 1) % VOICES
	p.stream = clip
	p.volume_db = linear_to_db(v * Prefs.effects * ALL)
	p.pitch_scale = randf_range(0.96, 1.04)
	p.position = place
	p.play()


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
