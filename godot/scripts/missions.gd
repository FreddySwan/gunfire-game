class_name Missions extends Control
## Notes at the left edge during a match, whenever one of the three missions of the day came closer.
## Follows `did` in src/client/progress.ts of the browser game.

const SHOWN := 2.6
const SIZE := Vector2(224, 60)

var game: Game
## How far each of the missions was at the last look.
var _told := [0, 0, 0]
var _q := {}
var _now := 0
var _was := 0
var _t := SHOWN


func _init(g: Game) -> void:
	game = g
	mouse_filter = MOUSE_FILTER_IGNORE


func _ready() -> void:
	Ui.full(self)
	set_process(false)


func start() -> void:
	_t = SHOWN
	hide()
	if game.bag:
		_told = range(3).map(func(n: int) -> int: return game.bag.done(n))


## `tally` is what the player did in this match so far.
func look(tally: Dictionary) -> void:
	if not game.bag or game.bag.p.is_empty():
		return
	var list := Bag.missions(game.bag.day)
	var found := false
	for n in 3:
		var q: Dictionary = list[n]
		var had := game.bag.done(n)
		var now := had
		match q.goal:
			"streak": now = maxi(had, tally.ko)
			"ko", "goals", "mins": now += int(tally[q.goal])
			"class": now += int(tally.cls[int(q.cls)][0])
		now = mini(now, int(q.need))
		if now <= _told[n]:
			continue
		var done := now >= int(q.need)
		if done or not found:
			_q = q
			_now = now
			_was = _told[n]
			_t = 0.0
			found = true
		if done:
			game.sounds.own("coin")
		_told[n] = now
	if found:
		show()
		set_process(true)


func _process(dt: float) -> void:
	_t += dt
	if _t > SHOWN:
		hide()
		set_process(false)
	queue_redraw()


func _draw() -> void:
	if not _q:
		return
	var k := smoothstep(0.0, 0.25, _t) * smoothstep(SHOWN, SHOWN - 0.25, _t)
	var at := Vector2(16.0 + Ui.inset(get_viewport()) - 24.0 * (1.0 - k), size.y * 0.42)
	modulate.a = k
	var done := _now >= int(_q.need)
	draw_rect(Rect2(at, SIZE), Ui.PANEL)
	draw_rect(Rect2(at, Vector2(4, SIZE.y)), Ui.AMBER)
	var text := Vault.mission_text(_q, game.rules)
	if done:
		Ui.words(self, "✓ " + tr("Mission complete"), Rect2(at + Vector2(13, 7), Vector2(SIZE.x - 22, 18)), 16, Ui.AMBER, false, HORIZONTAL_ALIGNMENT_LEFT)
		Ui.words(self, text, Rect2(at + Vector2(13, 27), Vector2(SIZE.x - 22, 16)), 14, Ui.PAPER, false, HORIZONTAL_ALIGNMENT_LEFT)
	else:
		Ui.words(self, "%d/%d" % [_now, _q.need], Rect2(at + Vector2(13, 14), Vector2(44, 20)), 18, Ui.AMBER, true, HORIZONTAL_ALIGNMENT_LEFT)
		Ui.words(self, text, Rect2(at + Vector2(62, 16), Vector2(SIZE.x - 72, 16)), 14, Ui.PAPER, false, HORIZONTAL_ALIGNMENT_LEFT)
	var bar := Rect2(at + Vector2(13, SIZE.y - 13), Vector2(SIZE.x - 24, 5))
	draw_rect(bar, Color(1, 1, 1, 0.16))
	bar.size.x *= lerpf(_was, _now, smoothstep(0.2, 0.9, _t)) / float(_q.need)
	draw_rect(bar, Ui.AMBER)
