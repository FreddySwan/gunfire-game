class_name LevelUp extends Control
## Fills the screen when a new level is reached: rays, sparks, the badge, the number that counts up and what came with it.

const INKS: Array[Color] = [Color("e9a92c"), Color("c8743a"), Color("59633f"), Color("b9a27a"), Color("e6e1d0"), Color("8f9a62"), Color("5f9cc8")]

var from := 1
var to := 2
var gifts := []
var badge := ["star", Color.WHITE]
var face: Texture2D
var _t := 0.0
var _bits := []
var _shown := 0
var _hit := 0.0


## `r` is what the server said about the match.
static func show_on(on: Node, r: Dictionary, bag: Bag, look: Texture2D, music: Music) -> void:
	var was := Bag.level_of(r.from)
	if int(r.level) <= was:
		return
	var q := new()
	q.from = was
	q.to = int(r.level)
	q._shown = was
	q.face = look
	var mine := bag.badge()
	q.badge = [Bag.rules.icons[mine[0]].id, Color(Bag.rules.colors[mine[1]])]
	for c in r.get("bonus", []):
		q.gifts.append(["crate", int(c), TranslationServer.translate(Bag.rules.cases[int(c)].name)])
	q.gifts.append(["coin", 0, TranslationServer.translate("{n} coins").format({n = 100 * r.get("bonus", [0]).size()})])
	for i in Bag.rules.icons:
		if i.level > was and i.level <= q.to:
			q.gifts.append(["badge", i.id, TranslationServer.translate("New badge")])
	on.add_child(q)
	music.sting("levelup")


func _ready() -> void:
	Ui.full(self)
	mouse_filter = MOUSE_FILTER_STOP
	for k in 110:
		var a := randf() * TAU
		var d := 130.0 + randf() * 330.0
		_bits.append({burst = k < 60, at = (0.42 if k < 30 else 1.5) if k < 60 else 0.6 + randf() * 3.2, by = Vector2(cos(a) * d, sin(a) * d - 80.0) if k < 60 else Vector2(randf_range(-60, 60), 0), x = randf(), turn = randf_range(-9.0, 9.0), ink = INKS[k % 7]})
	var go := Ui.button(tr("Great!"), queue_free, true, 58)
	go.custom_minimum_size.x = 200
	add_child(go)
	go.set_anchors_and_offsets_preset(Control.PRESET_CENTER_BOTTOM, Control.PRESET_MODE_MINSIZE, 20)


func _process(dt: float) -> void:
	_t += dt
	_hit = maxf(0.0, _hit - dt * 2.0)
	if _shown < to and _t > 1.2 + (_shown - from) * 0.18:
		_shown += 1
		_hit = 1.0
	queue_redraw()


## From nothing past the full size and back to it.
static func _pop(t: float, time := 0.5) -> float:
	var k := clampf(t / time, 0.0, 1.0) - 1.0
	return 1.0 + 2.7 * k * k * k + 1.7 * k * k


func _draw() -> void:
	var mid := Vector2(size.x / 2.0, size.y * 0.36)
	draw_rect(Rect2(Vector2.ZERO, size), Color(0.05, 0.06, 0.04, 0.95 * minf(1.0, _t / 0.3)))
	for k in 15:
		var a := _t * 0.24 + k * TAU / 15.0
		var far := size.y * 0.62
		draw_polygon(PackedVector2Array([mid, mid + Vector2.from_angle(a) * far, mid + Vector2.from_angle(a + 0.17) * far]), PackedColorArray([Color(Ui.AMBER, 0.5), Color(Ui.AMBER, 0.0), Color(Ui.AMBER, 0.0)]))
	for q: Dictionary in _bits:
		var t: float = _t - q.at
		if t < 0.0:
			continue
		var at: Vector2
		var see := 1.0
		if q.burst:
			var k := clampf(t / 1.7, 0.0, 1.0)
			at = mid + q.by * (1.0 - pow(1.0 - k, 3.0)) + Vector2(0, 130.0 * k * k)
			see = clampf((1.0 - k) * 2.5, 0.0, 1.0)
		else:
			at = Vector2(q.x * size.x + q.by.x * t, -24.0 + t / 3.4 * size.y * 1.12)
		draw_set_transform(at, q.turn * t)
		Ui.box(self, Rect2(-5, -7, 10, 14), Color(q.ink, see))
	draw_set_transform(Vector2.ZERO)
	var u := minf(1.0, size.y / 700.0)
	Ui.words(self, tr("New level!"), Rect2(0, 24 * u, size.x, 60), int(46 * u), Ui.AMBER, true)
	var big := 150.0 * u * _pop(_t - 0.1, 0.75)
	if _t > 0.1 and big > 1.0:
		Ui.badge(self, Rect2(Vector2(size.x / 2.0, 96 * u + 75 * u) - Vector2(big, big) / 2.0, Vector2(big, big)), badge[0], badge[1], Bag.place_of(to), 0, face)
	Ui.words(self, str(_shown), Rect2(0, 262 * u, size.x, 90), int(82 * u * (1.0 + _hit * _hit * 0.9)), Color("fff2b0").lerp(Ui.PAPER, 1.0 - _hit), true)
	var now := Bag.title_of(to)
	Ui.words(self, tr("New title: {n}").format({n = tr(now)}) if now != Bag.title_of(from) else tr(now), Rect2(0, 368 * u, size.x, 30), int(22 * u), Ui.TITLES[Bag.place_of(to)])
	var wide := 132.0 * u
	for k in gifts.size():
		var see := _pop(_t - 1.0 - k * 0.16)
		if _t < 1.0 + k * 0.16:
			continue
		var q: Array = gifts[k]
		var at := Rect2(size.x / 2.0 + (k - gifts.size() / 2.0) * (wide + 10) + 5, 412 * u, wide, 118 * u)
		Ui.box(self, at, Color(0, 0, 0, 0.35))
		var spot := at.position + Vector2(wide / 2.0, 42 * u)
		if q[0] == "crate":
			Thumbs.crate(self, q[1], Rect2(spot - Vector2(60, 38) * u * see, Vector2(120, 76) * u * see))
		elif q[0] == "coin":
			Ui.coin(self, spot, 52 * u * see)
		else:
			Ui.badge(self, Rect2(spot - Vector2(27, 27) * u * see, Vector2(54, 54) * u * see), q[1], badge[1])
		Ui.words(self, q[2], Rect2(at.position + Vector2(6, 86 * u), Vector2(wide - 12, 20)), int(16 * u))
