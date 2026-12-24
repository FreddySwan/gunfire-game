class_name Sounds extends Node3D
## Plays the sounds of the browser game. Loudness by distance is worked out here, the engine only adds left and right.

## How loud a sound is, and how far it carries.
const LOUD := {
	s16 = [0.5, 15.0], s14 = [0.42, 15.0], f1 = [0.5, 15.0], f0 = [0.42, 15.0], boom = [0.9, 26.0], step = [0.16, 9.0], hit = [0.4, 9.0], head = [0.55, 9.0],
	hurt = [0.45, 9.0], kill = [0.5, 9.0], ko = [0.35, 9.0], ammo = [0.5, 9.0], dash = [0.45, 9.0], slide = [0.4, 9.0], jump = [0.3, 9.0], toss = [0.35, 9.0],
	empty = [0.4, 9.0], live = [0.6, 9.0], win = [0.6, 9.0], lose = [0.6, 9.0], click = [0.35, 9.0], tick = [0.35, 9.0],
}
const VOICES := 20

var _clips := {}
var _voices: Array[AudioStreamPlayer3D] = []
var _flat: Array[AudioStreamPlayer] = []
var _next := 0
var _flat_next := 0
var on := true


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
	for k in 8:
		var p := AudioStreamPlayer.new()
		add_child(p)
		_flat.append(p)


## Something of the player's own, or that has no place.
func own(name: String, loud := 1.0) -> void:
	if not on:
		return
	var p := _flat[_flat_next]
	_flat_next = (_flat_next + 1) % _flat.size()
	var clips: Array = _clips[name]
	p.stream = clips[randi() % clips.size()]
	p.volume_db = linear_to_db(LOUD.get(name, [0.4])[0] * loud)
	p.pitch_scale = randf_range(0.97, 1.03)
	p.play()


func at(name: String, place: Vector3, ear: Vector3, loud := 1.0) -> void:
	if not on:
		return
	var how: Array = LOUD.get(name, [0.4, 9.0])
	var v: float = how[0] * loud / (1.0 + pow(place.distance_to(ear) / how[1], 1.6))
	if v < 0.012:
		return
	var p := _voices[_next]
	_next = (_next + 1) % VOICES
	var clips: Array = _clips[name]
	p.stream = clips[randi() % clips.size()]
	p.volume_db = linear_to_db(v)
	p.pitch_scale = randf_range(0.96, 1.04)
	p.position = place
	p.play()


## A shot sounds sharp close by and dull from afar.
func shot(slot: int, place: Vector3, ear: Vector3) -> void:
	var far := clampf((place.distance_to(ear) - 16.0) / 34.0, 0.0, 1.0)
	at("s16" if slot == 0 else "s14", place, ear, sqrt(1.0 - far))
	if far > 0.05:
		at("f1" if slot == 0 else "f0", place, ear, sqrt(far))
