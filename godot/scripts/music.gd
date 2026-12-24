class_name Music extends Node
## Music in layers that run together and are mixed by what happens. Follows src/client/music.ts of the browser game.

const LAYERS := ["menu", "base", "drums", "hook"]
const MIX := {
	off = [0.0, 0.0, 0.0, 0.0], menu = [1.35, 0.0, 0.0, 0.0], draw = [0.0, 0.72, 0.64, 0.64], live = [0.0, 0.42, 0.1, 0.0], hot = [0.0, 0.5, 0.45, 0.32], over = [0.0, 0.35, 0.0, 0.14],
}
const ALL := 0.55

var mood := "off"
var _tracks: Array[AudioStreamPlayer] = []
var _loud := [0.0, 0.0, 0.0, 0.0]
var _short := AudioStreamPlayer.new()
var _duck := 1.0


func _ready() -> void:
	for k in LAYERS:
		var p := AudioStreamPlayer.new()
		p.stream = load("res://baked/music_%s.ogg" % k)
		p.volume_db = -80.0
		add_child(p)
		_tracks.append(p)
	add_child(_short)


func turn(to: String) -> void:
	if to == mood:
		return
	mood = to
	# Both pieces start from their first bar, and all layers of the match start together
	var fight := to != "menu" and to != "off"
	if to == "menu" and not _tracks[0].playing:
		_tracks[0].play()
	if fight and not _tracks[1].playing:
		for k in range(1, 4):
			_tracks[k].play()


## A short piece. The rest is turned down for as long as it lasts.
func sting(name: String) -> void:
	_short.stream = load("res://baked/sting_%s.ogg" % name)
	_short.volume_db = linear_to_db(maxf(0.0001, Prefs.music * ALL))
	_short.play()
	if name != "go":
		_duck = 0.12


func _process(dt: float) -> void:
	if not _short.playing or _short.get_playback_position() > _short.stream.get_length() - 3.0:
		_duck = move_toward(_duck, 1.0, dt * 0.8)
	for k in 4:
		var p := _tracks[k]
		_loud[k] += (MIX[mood][k] - _loud[k]) * (1.0 - exp(-dt / 0.5))
		if not p.playing:
			continue
		if _loud[k] < 0.004 and MIX[mood][k] == 0.0 and (k == 0 or mood == "menu" or mood == "off"):
			p.stop()
			continue
		p.volume_db = linear_to_db(maxf(0.0001, _loud[k] * _duck * Prefs.music * ALL))
