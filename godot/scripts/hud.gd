class_name Hud extends Control
## Everything flat during a fight: score, map, health, weapons, buttons, names, crosshair. This part is drawn every frame,
## messages twenty times a second, and the panels a few times.

const INK := Ui.INK
const PAPER := Ui.PAPER
const AMBER := Ui.AMBER
const GREEN := Ui.GREEN
const RED := Ui.RED
const SIDES := Ui.SIDES
const L := HORIZONTAL_ALIGNMENT_LEFT
const R := HORIZONTAL_ALIGNMENT_RIGHT
const C := HORIZONTAL_ALIGNMENT_CENTER
const NADES: Array[Color] = [Color("a8b86a"), Color("d5d8d6"), Color("fff0b0"), Color("ff8a3c")]

var game: Game
var rubik: FontFile
var russo: FontFile
var _words: Array = []
var _panels := Control.new()
var _wait := 0.0
var _messages := Control.new()
var _turn := 0.0
var _map: ImageTexture
var _feed: Array = []
var _banner := ""
var _sub := ""
var _banner_t := 0.0
var _toast := ""
var _toast_t := 0.0
var _gain := 0
var _gain_t := 0.0
var _mark_t := 0.0
var _mark_head := false
var _mark_ko := false
var _hurt := 0.0
var _from: Array = []
var _numbers: Array = []
var _gap := 10.0
var _hp := 100.0
var _edge := 0.0


func _init(g: Game) -> void:
	game = g
	rubik = Ui.rubik
	russo = Ui.russo
	_panels.draw.connect(_draw_panels)
	_messages.draw.connect(_draw_messages)


func _ready() -> void:
	set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	mouse_filter = Control.MOUSE_FILTER_IGNORE
	for q: Control in [_messages, _panels]:
		q.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
		q.mouse_filter = Control.MOUSE_FILTER_IGNORE
		q.show_behind_parent = true
		add_child(q)
	_map = plan(game.valley)


## The map from above, one point for each square.
static func plan(v: Valley) -> ImageTexture:
	var i := Image.create_empty(v.w, v.h, false, Image.FORMAT_RGB8)
	for c in v.w * v.h:
		var top := v.heights[c]
		var floor_y := v.floors[c]
		var col := Color("a99d7c") if floor_y < 0.1 else Color("bdb08c")
		if v.kinds[c] == 1 and top == floor_y:
			col = Color("8fc4d6")
		if top == Valley.WALL:
			col = Color("474d49")
		elif top != floor_y:
			col = Color("6d6a50")
		i.set_pixel(c % v.w, c / v.w, col)
	return ImageTexture.create_from_image(i)


func banner(text: String, sub := "", time := 1.8) -> void:
	_banner = text
	_sub = sub
	_banner_t = time if text else 0.0


func toast(text: String) -> void:
	_toast = text
	_toast_t = 2.4


## Points for something the player did.
func gain(n: int) -> void:
	_gain = _gain + n if _gain_t > 0.0 else n
	_gain_t = 1.6


func feed(by: Fighter, to: Fighter, w: int, head: bool) -> void:
	_feed.append([by, to, w, head, 6.0])
	if _feed.size() > 4:
		_feed.pop_front()


func mark(head: bool, ko: bool) -> void:
	_mark_t = 0.35 if ko else 0.2
	_mark_head = head
	_mark_ko = ko


func number(at: Vector3, d: float, color := PAPER, big := false) -> void:
	_numbers.append([at, str(roundi(d)), color, big, 0.8])
	if _numbers.size() > 8:
		_numbers.pop_front()


func hurt(d: float, from: Vector3) -> void:
	_hurt = minf(1.0, _hurt + 0.15 + d / 90.0)
	_from.append([from, 1.2])
	if _from.size() > 4:
		_from.pop_front()


func reset() -> void:
	_feed.clear()
	_numbers.clear()
	_from.clear()
	_banner_t = 0.0
	_toast_t = 0.0
	_gain_t = 0.0
	_hurt = 0.0


func update(dt: float) -> void:
	_banner_t -= dt
	_toast_t -= dt
	_gain_t -= dt
	_mark_t -= dt
	_hurt = maxf(0.0, _hurt - dt * 1.2)
	var hp := game.me.hp
	_hp = hp if hp >= _hp else maxf(hp, _hp - dt * 55.0)
	for list: Array in [_feed, _numbers, _from]:
		for k in range(list.size() - 1, -1, -1):
			list[k][-1] -= dt
			if list[k][-1] <= 0.0:
				list.remove_at(k)
	queue_redraw()
	_turn -= dt
	if _turn <= 0.0:
		_turn = 0.05
		_messages.queue_redraw()
	_wait -= dt
	if _wait <= 0.0:
		_wait = 0.1
		_edge = Ui.inset(get_viewport())
		_panels.queue_redraw()


## Words wait until all shapes are there, because changing between the two costs a call each time.
func _say(on: Control) -> void:
	_words.sort_custom(func(a: Array, b: Array) -> bool: return a[3] * 2 + int(a[0] == russo) < b[3] * 2 + int(b[0] == russo))
	for q: Array in _words:
		if q[5]:
			on.draw_string(q[0], q[1] + Vector2(0, 2), q[2], L, -1, q[3], Color(0, 0, 0, 0.55 * q[4].a))
		on.draw_string(q[0], q[1], q[2], L, -1, q[3], q[4])
	_words.clear()


func _text(font: Font, at: Vector2, text: String, size: int, color: Color, side := L, shade := true) -> void:
	if side != L:
		var wide := font.get_string_size(text, L, -1, size).x
		at.x -= wide if side == R else wide / 2.0
	_words.append([font, at, text, size, color, shade])


## Text that becomes smaller instead of leaving its place.
func _fit(font: Font, at: Vector2, text: String, size: int, wide: float, color: Color, side := L) -> void:
	var long := font.get_string_size(text, L, -1, size).x
	_text(font, at, text, size if long <= wide else maxi(9, floori(size * wide / long)), color, side, false)


## A straight line along one side of the screen.
func _bar(on: Control, a: Vector2, b: Vector2, wide: float, color: Color) -> void:
	Ui.box(on, Rect2(a.min(b), (b - a).abs()).grow_individual(0 if a.y == b.y else wide / 2, 0 if a.x == b.x else wide / 2, 0 if a.y == b.y else wide / 2, 0 if a.x == b.x else wide / 2), color)


static func color_of(owner: int) -> Color:
	return Color("6b6a5e") if owner < 0 else SIDES[owner]


func _cause(w: int) -> String:
	if w == Match.BY_SENTRY:
		return tr("sentry")
	return tr(game.rules.nades[w - Match.BY_NADE].name) if w >= Match.BY_NADE else ""


# --- Panels, a few times a second -----------------------------------------------------------------

func _draw_panels() -> void:
	var on := _panels
	var m := game.fight
	var me := game.me
	var s := size
	var mid := s.x / 2.0
	var x0 := 14.0 + _edge
	var x1 := s.x - 14.0 - _edge

	_score(on, mid)
	_plan(on, Vector2(x0, 14))

	# Frames a second
	var meter := game.meter
	if Prefs.rate:
		Ui.box(on, Rect2(x0 - 3, 200, 182, 44), INK)
		_text(russo, Vector2(x0 + 8, 231), str(meter.fps), 28, GREEN if meter.fps >= 40 else AMBER if meter.fps >= 30 else RED)
		_text(rubik, Vector2(x0 + 56, 230), "%s · %d%%" % [tr("fps"), roundi(meter.scale() * 100)], 14, Color(PAPER, 0.85), L, false)

	# Who knocked out whom
	var y := 92.0
	for q: Array in _feed:
		var by: Fighter = q[0] if q[0] else q[1]
		var to: Fighter = q[1]
		var how := _cause(q[2])
		var a := rubik.get_string_size(by.name, L, -1, 16).x if by != to else 0.0
		var b := rubik.get_string_size(to.name, L, -1, 16).x
		var h := 62.0 if how == "" else rubik.get_string_size(how, L, -1, 14).x
		var skull := 22.0 if q[3] else 0.0
		var wide := a + b + h + skull + 40.0
		Ui.box(on, Rect2(x1 - wide, y, wide, 30), INK if by != me else Color(0.35, 0.25, 0.05, 0.85))
		_text(rubik, Vector2(x1 - 10, y + 21), to.name, 16, SIDES[to.squad].lightened(0.35), R, false)
		if q[3]:
			Ui.sign(on, "head", Vector2(x1 - 30 - b, y + 15), 18, RED)
		if how:
			_text(rubik, Vector2(x1 - 20 - b - skull, y + 20), how, 14, AMBER, R, false)
		else:
			Ui.gun(on, q[2], Rect2(x1 - 20 - b - skull - h, y + 2, h, 26))
		if by != to:
			_text(rubik, Vector2(x1 - wide + 10, y + 21), by.name, 16, SIDES[by.squad].lightened(0.35), L, false)
		y += 35.0

	game.controls.chips.clear()
	if me.alive:
		_life(on, Vector2(x0, s.y))
		_weapon(on, mid, s.y)
	if game.controls.touch and me.alive:
		_buttons(on)
	if game.controls.touch:
		for q: Array in [["menu", "list"], ["view", "view"], ["board", "badge_trophy"]]:
			var b: Array = game.controls.buttons[q[0]]
			Ui.box(on, Rect2(b[0] - Vector2(30, 28), Vector2(60, 56)), Color(AMBER, 0.5) if q[0] == "view" and Prefs.first else INK)
			Ui.sign(on, q[1], b[0], 30, PAPER)
	if game.controls.down.board:
		_board(on, s)
	_say(on)


## Score, clock and points.
func _score(on: Control, mid: float) -> void:
	var m := game.fight
	for side in 2:
		var x := mid - 300.0 if side == 0 else mid + 124.0
		Ui.box(on, Rect2(x, 14, 176, 60), INK)
		_text(russo, Vector2(x + 164 if side == 0 else x + 12, 47), str(m.score[side]), 32, AMBER if side == game.me.squad else PAPER, R if side == 0 else L)
		_fit(rubik, Vector2(x + 12 if side == 0 else x + 164, 44), tr("Raiders" if side == 0 else "Wardens"), 15, 82, Color(PAPER, 0.75), L if side == 0 else R)
		Ui.box(on, Rect2(x + 12, 56, 152, 8), Color(1, 1, 1, 0.16))
		var full := 152.0 * minf(1.0, float(m.score[side]) / Match.GOAL)
		Ui.box(on, Rect2(x + 164 - full if side == 0 else x + 12, 56, full, 8), SIDES[side])
	Ui.box(on, Rect2(mid - 118, 14, 236, 88), INK)
	var left := maxi(0, ceili(m.left))
	_text(russo, Vector2(mid, 46), "%d:%02d" % [left / 60, left % 60], 30, RED if m.phase == "live" and left <= 60 else PAPER, C)
	for k in m.flags.size():
		var at := Vector2(mid + (k - (m.flags.size() - 1) / 2.0) * 43.0, 77)
		var q := m.flags[k]
		Ui.circle(on, at, 17, color_of(q.owner), Color(1, 1, 1, 0.35), 1.5)
		if absf(q.lean) < 1.0 and q.lean:
			on.draw_arc(at, 19, -PI / 2, -PI / 2 + TAU * absf(q.lean), 24, SIDES[0 if q.lean < 0.0 else 1], 4.0, true)
		_text(rubik, at + Vector2(0, 6), game.valley.points[k].name, 17, PAPER, C, false)


## Map around the player, north is up.
func _plan(on: Control, corner_at: Vector2) -> void:
	var m := game.fight
	var me := game.me
	var frame := Rect2(corner_at, Vector2(176, 176))
	var cells := 46.0
	var here := Vector2(game.focus.x, game.focus.z) / Valley.CELL
	var corner := (here - Vector2(cells, cells) / 2.0).clamp(Vector2.ZERO, Vector2(game.valley.w - cells, game.valley.h - cells))
	Ui.box(on, frame.grow(3), INK)
	on.draw_texture_rect_region(_map, frame, Rect2(corner, Vector2(cells, cells)))
	var k_map := frame.size.x / cells / Valley.CELL
	var put := func(x: float, z: float) -> Vector2: return frame.position + (Vector2(x, z) - corner * Valley.CELL) * k_map
	for c in m.crates:
		var at: Vector2 = put.call(c.x, c.z)
		if frame.grow(-5).has_point(at):
			Ui.box(on, Rect2(at - Vector2(5, 5), Vector2(10, 10)), Color.BLACK)
			Ui.box(on, Rect2(at - Vector2(4, 4), Vector2(8, 8)), AMBER)
	for q in m.sentries:
		var at: Vector2 = put.call(q.at.x, q.at.z)
		if frame.has_point(at) and m.fighters[q.by].squad == me.squad:
			Ui.box(on, Rect2(at - Vector2(4, 4), Vector2(8, 8)), GREEN)
	for k in m.flags.size():
		var p: Valley.Spot = game.valley.points[k]
		var at: Vector2 = put.call(p.x, p.z).clamp(frame.position + Vector2(11, 11), frame.end - Vector2(11, 11))
		Ui.circle(on, at, 11, color_of(m.flags[k].owner), Color(0, 0, 0, 0.4), 1.5)
		_text(rubik, at + Vector2(0, 4), p.name, 12, PAPER, C, false)
	for f in m.fighters:
		if not f.alive or f == me or (f.squad != me.squad and not game.spotted.has(f.id)):
			continue
		var at: Vector2 = put.call(f.x, f.z)
		if frame.has_point(at):
			Ui.circle(on, at, 4, GREEN if f.squad == me.squad else Color("ff4a33"), Color(0, 0, 0, 0.6), 1.0)
	var spot: Vector2 = put.call(game.focus.x, game.focus.z)
	var dir := Vector2(-sin(game.yaw), -cos(game.yaw))
	on.draw_colored_polygon(PackedVector2Array([spot + dir * 9, spot - dir * 6 + dir.orthogonal() * 6, spot - dir * 3, spot - dir * 6 - dir.orthogonal() * 6]), Color.WHITE)


## Health, armour, class and points. `at` is the corner on the lower left.
func _life(on: Control, at: Vector2) -> void:
	var me := game.me
	var full := me.kind.hp
	var low := me.hp < full * 0.35
	var y := at.y - 74.0
	Ui.box(on, Rect2(at.x, y, 280, 58), INK)
	_text(russo, Vector2(at.x + 12, y + 41), str(ceili(me.hp)), 34, RED if low else PAPER)
	var bar := Rect2(at.x + 96, y + 13, 172, 18 if me.armor > 0.0 else 32)
	Ui.box(on, bar, Color(1, 1, 1, 0.14))
	Ui.box(on, Rect2(bar.position, Vector2(bar.size.x * clampf(_hp / full, 0.0, 1.0), bar.size.y)), Color(1, 1, 1, 0.45))
	Ui.box(on, Rect2(bar.position, Vector2(bar.size.x * clampf(me.hp / full, 0.0, 1.0), bar.size.y)), RED if low else GREEN)
	if me.armor > 0.0:
		Ui.box(on, Rect2(bar.position.x, y + 36, 172, 9), Color(1, 1, 1, 0.14))
		Ui.box(on, Rect2(bar.position.x, y + 36, 172.0 * minf(1.0, me.armor / maxf(100.0, me.kind.armor)), 9), Color("7fb8e0"))
	var x := at.x
	var state := tr("Protected") if me.safe > 0.0 else tr("Soaked!") if me.slow > 0.0 else ""
	for q: Array in [["class%d" % me.kind.num, tr(me.kind.name), PAPER], ["badge_gem", str(me.points), AMBER], ["", state, Color("8fd0ff")]]:
		if q[1] == "":
			continue
		var wide := rubik.get_string_size(q[1], L, -1, 16).x + (40.0 if q[0] else 20.0)
		Ui.box(on, Rect2(x, y - 34, wide, 28), INK)
		if q[0]:
			Ui.sign(on, q[0], Vector2(x + 17, y - 20), 20, q[2])
		_text(rubik, Vector2(x + (31 if q[0] else 10), y - 14), q[1], 16, q[2], L, false)
		x += wide + 6.0


## The weapon in the hands, the others next to it, and grenades. A tap takes one of them.
func _weapon(on: Control, mid: float, bottom: float) -> void:
	var me := game.me
	var c := game.controls
	var y := bottom - 84.0
	var x := mid - 170.0
	var arm := me.hand
	var blade := arm.w.kind == Rules.MELEE
	Ui.box(on, Rect2(x, y, 236, 70), INK)
	Ui.gun(on, arm.w.num, Rect2(x + 6, y + 4, 106, 48), Color("ffd977") if arm.gold else Color.WHITE)
	_fit(rubik, Vector2(x + 10, y + 63), tr("Golden {w}").format({w = tr(arm.w.name)}) if arm.gold else tr(arm.w.name), 13, 112, Color(PAPER, 0.85))
	if blade:
		Ui.sign(on, "inf", Vector2(x + 176, y + 34), 44, PAPER)
	else:
		var few := arm.ammo <= arm.mag() * 0.25
		_text(russo, Vector2(x + 180, y + 40), str(arm.ammo), 34, RED if few else PAPER, R)
		_text(rubik, Vector2(x + 188, y + 39), "/%d" % arm.spare, 18, RED if arm.spare <= 0 else PAPER)
		Ui.box(on, Rect2(x + 130, y + 52, 96, 7), Color(1, 1, 1, 0.14))
		Ui.box(on, Rect2(x + 130, y + 52, 96.0 * arm.ammo / maxf(1.0, arm.mag()), 7), AMBER)
	# Weapons on the back
	for k in me.packs.size():
		var q := me.packs[k]
		var at := Rect2(x + k * 80, y - 48, 76, 42)
		var none := q.ammo + q.spare <= 0
		Ui.box(on, at, Color(AMBER, 0.42) if k == me.slot else INK)
		Ui.gun(on, q.w.num, at.grow_individual(-4, -3, -4, -12), Color(1, 1, 1, 0.35 if none else 1.0))
		if q.w.kind == Rules.MELEE:
			Ui.sign(on, "inf", at.position + Vector2(64, 34), 15, PAPER)
		else:
			_text(rubik, at.position + Vector2(71, 38), str(q.ammo), 12, RED if none else PAPER, R, false)
		c.chips.append([at, "slot%d" % k])
	# Grenades, two by two
	for k in me.nades.size():
		var at := Rect2(x + 244 + (k % 2) * 48, y - 48 + (k / 2) * 60, 44, 56)
		var some := me.nades[k] > 0
		Ui.box(on, at, Color(AMBER, 0.42) if k == c.kind else INK)
		Ui.sign(on, "nade%d" % k, at.position + Vector2(22, 21), 28, Color(NADES[k], 1.0 if some else 0.3))
		_text(rubik, at.position + Vector2(22, 50), str(me.nades[k]), 14, Color(PAPER, 1.0 if some else 0.4), C, false)
		c.chips.append([at, "kind%d" % k])


func _buttons(on: Control) -> void:
	var c := game.controls
	var me := game.me
	var blade := me.hand.w.kind == Rules.MELEE
	c.hidden = {reload = blade, zoom = blade, swap = me.packs.size() < 2, view = false}
	var skill := me.kind.skill
	for name: String in c.buttons:
		if name in ["menu", "view", "board"] or c.hidden.get(name, false):
			continue
		var at: Vector2 = c.buttons[name][0]
		var r: float = c.buttons[name][1]
		var held: bool = c.down.get(name, false) or (name == "zoom" and c.zoom) or (name == "slide" and c.down.crouch) or (name == "skill" and me.act > 0.0)
		var off: bool = (name == "nade" and me.nades[c.kind] <= 0) or (name == "skill" and me.cool > 0.0 and me.act <= 0.0)
		var fill := Color(0.82, 0.36, 0.12, 0.72) if name == "fire" else Color(0.078, 0.094, 0.066, 0.5)
		if held:
			fill = fill.lightened(0.25)
		Ui.circle(on, at, r, fill, AMBER if held else Color(0.95, 0.92, 0.85, 0.2 if off else 0.55))
		var ink := Color(PAPER, 0.35 if off else 1.0)
		match name:
			"swap":
				var n := game._next_slot()
				Ui.gun(on, me.packs[n - 1 if n else me.slot].w.num, Rect2(at - Vector2(34, 22), Vector2(68, 44)), ink)
			"skill":
				Ui.sign(on, skill.id, at, r * 1.05, Color(AMBER, ink.a))
				if off:
					_text(russo, at + Vector2(0, 9), str(ceili(me.cool)), 26, PAPER, C)
					on.draw_arc(at, r, -PI / 2, -PI / 2 + TAU * (1.0 - me.cool / maxf(0.1, skill.cool)), 40, AMBER, 4.0, true)
			"nade":
				Ui.sign(on, "nade%d" % c.kind, at, r * 1.05, Color(NADES[c.kind], ink.a))
			_:
				Ui.sign(on, name, at, r * (1.1 if name == "fire" else 1.0), ink)


## Everybody's knockouts and points.
func _board(on: Control, s: Vector2) -> void:
	var wide := minf(960.0, s.x - 40.0)
	var x := (s.x - wide) / 2.0
	Ui.box(on, Rect2(x, 108, wide, 340), Ui.DEEP)
	for side in 2:
		var q := table(game.fight, side)
		var at := Vector2(x + 16 + side * (wide / 2.0), 138)
		var col := wide / 2.0 - 32.0
		_text(rubik, at, tr("Raiders" if side == 0 else "Wardens"), 20, SIDES[side].lightened(0.3), L, false)
		for k in 3:
			_text(rubik, at + Vector2(col - (2 - k) * 62, 0), tr(["Knockouts", "Knocked out", "Points"][k]).left(9), 11, Color(PAPER, 0.6), R, false)
		for n in q.size():
			var f: Fighter = q[n]
			var y := at.y + 32.0 + n * 34.0
			if f == game.me:
				Ui.box(on, Rect2(at.x - 8, y - 22, col + 16, 31), Color(AMBER, 0.25))
			Ui.sign(on, "class%d" % f.kind.num, Vector2(at.x + 10, y - 6), 19, PAPER)
			_fit(rubik, Vector2(at.x + 28, y), f.name, 17, col - 220.0, Color(PAPER, 1.0 if f.alive else 0.5))
			for k in 3:
				_text(rubik, Vector2(at.x + col - (2 - k) * 62, y), str([f.kills, f.deaths, f.points][k]), 17, PAPER, R, false)


static func table(m: Match, side: int) -> Array:
	var all := m.fighters.filter(func(f: Fighter) -> bool: return f.squad == side)
	all.sort_custom(func(a: Fighter, b: Fighter) -> bool: return a.kills * 100 - a.deaths + a.assists * 30 > b.kills * 100 - b.deaths + b.assists * 30)
	return all


# --- Messages, twenty times a second ----------------------------------------------------------------

func _draw_messages() -> void:
	if game.deploy.visible:
		return
	var on := _messages
	var s := size
	var mid := s / 2.0
	var me := game.me
	_task(on, mid)
	if _banner_t > 0.0:
		var a := minf(1.0, _banner_t * 3.0)
		_text(russo, Vector2(mid.x, s.y * 0.29), _banner, 38, Color(PAPER, a), C)
		_text(rubik, Vector2(mid.x, s.y * 0.29 + 30), _sub, 19, Color(AMBER, a), C)
	if _toast_t > 0.0:
		_text(rubik, Vector2(mid.x, s.y * 0.66), _toast, 19, Color(PAPER, minf(1.0, _toast_t * 3.0)), C)
	if _gain_t > 0.0:
		_text(russo, Vector2(mid.x + 60, mid.y + 44), "+%d" % _gain, 22, Color(AMBER, minf(1.0, _gain_t * 3.0)))
	if not me.alive and game.focus != me and game.fight.phase == "live":
		_text(rubik, Vector2(mid.x, s.y - 40), tr("Watching {n}").format({n = game.focus.name}), 19, PAPER, C)
	_say(on)


# --- Every frame ------------------------------------------------------------------------------------

func _draw() -> void:
	var s := size
	var mid := s / 2.0
	var m := game.fight
	var me := game.me
	var cam := game.camera
	if me.alive and me.blind > 0.0:
		draw_rect(Rect2(Vector2.ZERO, s), Color(1, 1, 0.96, minf(1.0, me.blind / 0.8)))
	var low := me.alive and me.hp < me.kind.hp * 0.35
	if _hurt > 0.0 or low:
		var full := Color(0.75, 0.06, 0.03, maxf(_hurt * 0.5, 0.25 if low else 0.0))
		var none := Color(full, 0.0)
		for x: float in [0.0, s.x]:
			var to := 130.0 if x == 0.0 else s.x - 130.0
			draw_polygon([Vector2(x, 0), Vector2(to, 0), Vector2(to, s.y), Vector2(x, s.y)], [full, none, none, full])
	if not game.deploy.visible:
		_signs(s)
	for q: Array in _numbers:
		if not cam.is_position_behind(q[0]):
			var t: float = 0.8 - q[4]
			_text(russo, cam.unproject_position(q[0]) + Vector2(26, -30 - t * 50), q[1], 27 if q[3] else 21, Color(q[2], minf(1.0, q[4] * 3.0)), C)
	if me.alive:
		_cross(mid)
	if _mark_t > 0.0:
		var c := RED if _mark_ko else AMBER if _mark_head else Color.WHITE
		for d: Vector2 in [Vector2(1, 1), Vector2(-1, 1), Vector2(1, -1), Vector2(-1, -1)]:
			draw_line(mid + d * 9, mid + d * 18, c, 3.5, true)
	for q: Array in _from:
		var to: Vector3 = q[0]
		var a := angle_difference(game.yaw, atan2(-(to.x - me.x), -(to.z - me.z)))
		draw_arc(mid, 120, -PI / 2 - a - 0.28, -PI / 2 - a + 0.28, 14, Color(1, 0.25, 0.12, minf(0.9, q[1])), 9.0, true)
	if game.controls.stick_on:
		Ui.circle(self, game.controls.stick, Controls.STICK + 10, Color(0, 0, 0, 0.2), Color(1, 1, 1, 0.35), 2.0)
		Ui.circle(self, game.controls.stick + game.controls.knob * 52.0, 27, Color(1, 1, 1, 0.45), Color(1, 1, 1, 0.8), 2.0)
	_say(self)


## Points as signs that show through walls, and names of the team.
func _signs(s: Vector2) -> void:
	var m := game.fight
	var me := game.me
	var cam := game.camera
	for k in m.flags.size():
		var p: Valley.Spot = game.valley.points[k]
		var at := Vector3(p.x, game.valley.floor_at(p.x, p.z) + 7.4, p.z)
		var far := Vector2(p.x - game.focus.x, p.z - game.focus.z).length()
		if cam.is_position_behind(at) or far < 5.0:
			continue
		var q := cam.unproject_position(at)
		if q.x < 0 or q.x > s.x:
			continue
		q.y = clampf(q.y, 150, s.y * 0.6)
		var goal := k == game.goal
		var a := 1.0 if goal else 0.62
		Ui.circle(self, q, 20 if goal else 16, Color(color_of(m.flags[k].owner), a), Color(0, 0, 0, 0.45 * a), 2.5)
		_text(rubik, q + Vector2(0, 7), p.name, 20 if goal else 16, Color(PAPER, a), C, false)
		_text(rubik, q + Vector2(0, 38), "%d %s" % [roundi(far), tr("m")], 14, Color(PAPER, a), C)
	for f in m.fighters:
		if f == me or f == game.focus or not f.alive or f.squad != me.squad:
			continue
		var at := Vector3(f.x, f.y + 2.05, f.z)
		if at.distance_squared_to(cam.position) > 900.0 or cam.is_position_behind(at) or not game.town.in_sight(f.x, f.z):
			continue
		_text(rubik, cam.unproject_position(at), f.name, 13, Color("b9ffd0", 0.95), C, false)


## The gap is the real spread of the shots.
func _cross(mid: Vector2) -> void:
	var me := game.me
	var w := me.hand.w
	var zoom := game.zoomed()
	var c := Color("ff5a3c") if game.on_foe >= 0 else Color.WHITE
	var scale := mid.y / tan(deg_to_rad(game.camera.fov) / 2.0)
	if w.kind == Rules.MELEE:
		_gap += (8.0 - _gap) * 0.3
	else:
		_gap += (4.0 + tan(Match.spread_of(w, Vector2(me.vx, me.vz).length(), me.ground, zoom, me.heat, me.crouch)) * scale - _gap) * 0.3
	if not (zoom and game._eyes):
		for d: Vector2 in [Vector2.UP, Vector2.DOWN, Vector2.LEFT, Vector2.RIGHT]:
			_bar(self, mid + d * _gap, mid + d * (_gap + 11), 4.5, Color(0, 0, 0, 0.5))
			_bar(self, mid + d * _gap, mid + d * (_gap + 11), 2.5, c)
	Ui.box(self, Rect2(mid - Vector2(1.5, 1.5), Vector2(3, 3)), c)
	if me.reload > 0.0:
		draw_arc(mid, 34, -PI / 2, -PI / 2 + TAU * (1.0 - me.reload / (w.reload * me.kind.load)), 40, AMBER, 4.0, true)


## What to do next, and how far somebody is with taking the point they stand on.
func _task(on: Control, mid: Vector2) -> void:
	var m := game.fight
	var me := game.me
	if m.phase != "live" or not me.alive or _banner_t > 0.0:
		return
	var k := game.valley.point_at(me.x, me.z)
	var text := ""
	var hot := false
	if me.packs[0].ammo + me.packs[0].spare <= 0 and me.packs[0].w.kind != Rules.MELEE:
		text = tr("No ammo! Find a green box")
		hot = true
	elif k >= 0:
		var q := m.flags[k]
		var lean := q.lean * (1.0 if me.squad else -1.0)
		var name: String = game.valley.points[k].name
		var held := q.owner == me.squad and lean >= 1.0
		var foes := q.n[1 - me.squad]
		if foes:
			text = tr("{s} is contested. Push them out!").format({s = name})
			hot = true
		elif held:
			text = tr("Point {s} is yours").format({s = name})
		if not held and foes != q.n[me.squad]:
			var freeing := q.owner == 1 - me.squad
			var part := clampf(1.0 + lean if freeing else lean, 0.0, 1.0)
			Ui.box(on, Rect2(mid.x - 122, 142, 244, 26), INK)
			Ui.box(on, Rect2(mid.x - 119, 145, 238.0 * part, 20), SIDES[me.squad])
			_text(rubik, Vector2(mid.x, 161), tr("Losing {s}" if foes > q.n[me.squad] else "Clearing {s}" if freeing else "Taking {s}").format({s = name}), 15, PAPER, C)
	elif m.flags[game.goal].owner == me.squad:
		text = tr("Hold all points")
	else:
		text = tr("Take point {s}").format({s = game.valley.points[game.goal].name})
	_text(rubik, Vector2(mid.x, 128), text, 18, AMBER if hot else PAPER, C)
