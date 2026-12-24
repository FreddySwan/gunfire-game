class_name Hud extends Control
## Everything flat: score, map, health, weapons, buttons, names, crosshair. This part is drawn every frame, the panels below it a few times a second.

const INK := Color(0.078, 0.094, 0.066, 0.72)
const PAPER := Color("f2ecd9")
const AMBER := Color("e9a92c")
const GREEN := Color("8fd45a")
const SIDES: Array[Color] = [Color("d0682f"), Color("4d8fc6")]
const LETTERS := "ABCDE"

var game: Game
var rubik: FontFile
var russo: FontFile
## White, a disc and two rings in one picture. Shapes that share a picture are drawn with one call.
var _shapes: ImageTexture
var _words: Array = []
var _panels := Control.new()
var _wait := 0.0
var _map: ImageTexture
var _feed: Array = []
var _banner := ""
var _sub := ""
var _banner_t := 0.0
var _toast := ""
var _toast_t := 0.0
var _mark_t := 0.0
var _mark_head := false
var _mark_ko := false
var _hurt := 0.0
var _from: Array = []
var _numbers: Array = []
var _gap := 10.0
## Places to come back to, as they lie on the screen: rectangle and point.
var places: Array = []


func _init(g: Game) -> void:
	game = g
	rubik = _font("rubik")
	russo = _font("russo")
	_panels.draw.connect(_draw_panels)


static func _font(name: String) -> FontFile:
	var f: FontFile = load("res://baked/%s_latin.woff2" % name)
	f.fallbacks = [load("res://baked/%s_cyrillic.woff2" % name)]
	return f


func _ready() -> void:
	set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	mouse_filter = Control.MOUSE_FILTER_IGNORE
	_panels.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	_panels.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_panels.show_behind_parent = true
	add_child(_panels)
	var v := game.valley
	var i := Image.create_empty(v.w, v.h, false, Image.FORMAT_RGB8)
	for c in v.w * v.h:
		var top := v.heights[c]
		var floor_y := v.floors[c]
		var col := Color("a99d7c") if floor_y < 0.1 else Color("bdb08c")
		if top == Valley.WALL:
			col = Color("474d49")
		elif top != floor_y:
			col = Color("6d6a50")
		i.set_pixel(c % v.w, c / v.w, col)
	_map = ImageTexture.create_from_image(i)
	_shapes = _shape_sheet()


func banner(text: String, sub := "", time := 1.8) -> void:
	_banner = text
	_sub = sub
	_banner_t = time


func toast(text: String) -> void:
	_toast = text
	_toast_t = 2.2


func feed(by: Fighter, to: Fighter, w: int, head: bool) -> void:
	_feed.append([by, to, w, head, 6.0])
	if _feed.size() > 4:
		_feed.pop_front()


func mark(head: bool, ko: bool) -> void:
	_mark_t = 0.35 if ko else 0.2
	_mark_head = head
	_mark_ko = ko


func number(at: Vector3, d: float, head: bool) -> void:
	_numbers.append([at, str(roundi(d)), head, 0.8])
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
	_hurt = 0.0


func update(dt: float) -> void:
	_banner_t -= dt
	_toast_t -= dt
	_mark_t -= dt
	_hurt = maxf(0.0, _hurt - dt * 1.2)
	for list: Array in [_feed, _numbers, _from]:
		for k in range(list.size() - 1, -1, -1):
			list[k][-1] -= dt
			if list[k][-1] <= 0.0:
				list.remove_at(k)
	queue_redraw()
	_wait -= dt
	if _wait <= 0.0:
		_wait = 0.1
		_panels.queue_redraw()


func _shape_sheet() -> ImageTexture:
	var i := Image.create_empty(512, 128, false, Image.FORMAT_LA8)
	for y in 128:
		for x in 128:
			var r := Vector2(x - 63.5, y - 63.5).length()
			i.set_pixel(x, y, Color.WHITE)
			i.set_pixel(x + 128, y, Color(1, 1, 1, clampf(62.0 - r, 0.0, 1.0)))
			i.set_pixel(x + 256, y, Color(1, 1, 1, clampf(minf(62.0 - r, r - 56.0), 0.0, 1.0)))
			i.set_pixel(x + 384, y, Color(1, 1, 1, clampf(minf(62.0 - r, r - 50.0), 0.0, 1.0)))
	i.generate_mipmaps()
	return ImageTexture.create_from_image(i)


func _box(on: Control, at: Rect2, color: Color) -> void:
	on.draw_texture_rect_region(_shapes, at, Rect2(32, 32, 64, 64), color)


## Words wait until all shapes are there, because changing between the two costs a call each time.
func _say(on: Control) -> void:
	_words.sort_custom(func(a: Array, b: Array) -> bool: return a[3] * 2 + int(a[0] == russo) < b[3] * 2 + int(b[0] == russo))
	for q: Array in _words:
		if q[5]:
			on.draw_string(q[0], q[1] + Vector2(0, 2), q[2], HORIZONTAL_ALIGNMENT_LEFT, -1, q[3], Color(0, 0, 0, 0.55 * q[4].a))
		on.draw_string(q[0], q[1], q[2], HORIZONTAL_ALIGNMENT_LEFT, -1, q[3], q[4])
	_words.clear()


func _text(_on: Control, font: Font, at: Vector2, text: String, size: int, color: Color, side := HORIZONTAL_ALIGNMENT_LEFT, shade := true) -> void:
	if side != HORIZONTAL_ALIGNMENT_LEFT:
		var wide := font.get_string_size(text, HORIZONTAL_ALIGNMENT_LEFT, -1, size).x
		at.x -= wide if side == HORIZONTAL_ALIGNMENT_RIGHT else wide / 2.0
	_words.append([font, at, text, size, color, shade])


func _circle(on: Control, at: Vector2, r: float, fill: Color, edge: Color, wide := 2.5) -> void:
	var half := Vector2(r, r) * 64.0 / 62.0
	on.draw_texture_rect_region(_shapes, Rect2(at - half, half * 2.0), Rect2(128, 0, 128, 128), fill)
	if edge.a > 0.0:
		on.draw_texture_rect_region(_shapes, Rect2(at - half, half * 2.0), Rect2(384 if wide / r > 0.13 else 256, 0, 128, 128), edge)


## A straight line along one side of the screen.
func _bar(on: Control, a: Vector2, b: Vector2, wide: float, color: Color) -> void:
	_box(on, Rect2(a.min(b), (b - a).abs()).grow_individual(0 if a.y == b.y else wide / 2, 0 if a.x == b.x else wide / 2, 0 if a.y == b.y else wide / 2, 0 if a.x == b.x else wide / 2), color)


func _color(owner: int) -> Color:
	return Color("6b6a5e") if owner < 0 else SIDES[owner]


# --- Panels, a few times a second -----------------------------------------------------------------

func _draw_panels() -> void:
	var on := _panels
	var m := game.fight
	var me := game.me
	var s := size
	var mid := s.x / 2.0
	const L := HORIZONTAL_ALIGNMENT_LEFT
	const R := HORIZONTAL_ALIGNMENT_RIGHT
	const C := HORIZONTAL_ALIGNMENT_CENTER

	# Score, clock and points
	for side in 2:
		var x := mid - 330.0 if side == 0 else mid + 124.0
		_box(on, Rect2(x, 14, 206, 68), INK)
		_text(on, russo, Vector2(x + 192 if side == 0 else x + 14, 50), str(m.score[side]), 34, AMBER if side == me.squad else PAPER, R if side == 0 else L)
		_box(on, Rect2(x + 14, 62, 178, 9), Color(1, 1, 1, 0.16))
		var full := 178.0 * m.score[side] / Match.GOAL
		_box(on, Rect2(x + 192 - full if side == 0 else x + 14, 62, full, 9), SIDES[side])
	_box(on, Rect2(mid - 118, 14, 236, 92), INK)
	var left := maxi(0, ceili(m.left))
	_text(on, russo, Vector2(mid, 48), "%d:%02d" % [left / 60, left % 60], 32, PAPER, C)
	for k in m.flags.size():
		var at := Vector2(mid + (k - 2) * 43.0, 80)
		_circle(on, at, 17, _color(m.flags[k].owner), Color(1, 1, 1, 0.35), 1.5)
		if absf(m.flags[k].lean) < 1.0 and m.flags[k].lean:
			on.draw_arc(at, 19, -PI / 2, -PI / 2 + TAU * absf(m.flags[k].lean), 24, SIDES[0 if m.flags[k].lean < 0.0 else 1], 4.0, true)
		_text(on, rubik, at + Vector2(0, 6), LETTERS[k], 17, PAPER, C, false)

	# Map around the player, north is up
	var frame := Rect2(14, 14, 176, 176)
	var cells := 46.0
	var here := Vector2(game.focus.x, game.focus.z) / Valley.CELL
	var corner := (here - Vector2(cells, cells) / 2.0).clamp(Vector2.ZERO, Vector2(game.valley.w - cells, game.valley.h - cells))
	_box(on, frame.grow(3), INK)
	on.draw_texture_rect_region(_map, frame, Rect2(corner, Vector2(cells, cells)))
	var k_map := frame.size.x / cells / Valley.CELL
	for k in m.flags.size():
		var p: Valley.Spot = game.valley.points[k]
		var at := (Vector2(p.x, p.z) - corner * Valley.CELL) * k_map
		at = frame.position + at.clamp(Vector2(11, 11), frame.size - Vector2(11, 11))
		_circle(on, at, 11, _color(m.flags[k].owner), Color(0, 0, 0, 0.4), 1.5)
		_text(on, rubik, at + Vector2(0, 4), LETTERS[k], 12, PAPER, C, false)
	for f in m.fighters:
		if not f.alive or f == me or (f.squad != me.squad and not game.spotted.has(f.id)):
			continue
		var at := frame.position + (Vector2(f.x, f.z) - corner * Valley.CELL) * k_map
		if frame.has_point(at):
			_circle(on, at, 4, GREEN if f.squad == me.squad else Color("ff4a33"), Color(0, 0, 0, 0.6), 1.0)
	var spot := frame.position + (Vector2(game.focus.x, game.focus.z) - corner * Valley.CELL) * k_map
	var dir := Vector2(-sin(game.yaw), -cos(game.yaw))
	var arrow := PackedVector2Array([spot + dir * 9, spot - dir * 6 + dir.orthogonal() * 6, spot - dir * 3, spot - dir * 6 - dir.orthogonal() * 6])
	on.draw_colored_polygon(arrow, Color.WHITE)

	# Frames a second, the reason for this whole trial
	var meter := game.meter
	var good := meter.fps >= 40
	_box(on, Rect2(11, 200, 182, 62), INK)
	_text(on, russo, Vector2(22, 232), str(meter.fps), 32, GREEN if good else AMBER if meter.fps >= 30 else Color("ff6a4d"))
	_text(on, rubik, Vector2(82, 230), "кадрів/с", 17, PAPER)
	_text(on, rubik, Vector2(22, 253), "%.0f мс проц. · чіткість %d%%" % [meter.mine + meter.draw, roundi(meter.scale() * 100)], 12, Color(PAPER, 0.8), L, false)

	# Who knocked out whom
	var y := 92.0
	for q: Array in _feed:
		var by: Fighter = q[0]
		var to: Fighter = q[1]
		var how := "граната" if q[2] < 0 else "влучно" if q[3] else "×"
		var a := rubik.get_string_size(by.name, L, -1, 17).x if by != to else 0.0
		var b := rubik.get_string_size(to.name, L, -1, 17).x
		var h := rubik.get_string_size(how, L, -1, 14).x
		var wide := a + b + h + 44.0
		_box(on, Rect2(s.x - 14 - wide, y, wide, 30), INK if by != me else Color(0.35, 0.25, 0.05, 0.8))
		_text(on, rubik, Vector2(s.x - 24, y + 21), to.name, 17, SIDES[to.squad].lightened(0.35), R, false)
		_text(on, rubik, Vector2(s.x - 36 - b, y + 20), how, 14, AMBER, R, false)
		if by != to:
			_text(on, rubik, Vector2(s.x - 14 - wide + 10, y + 21), by.name, 17, SIDES[by.squad].lightened(0.35), L, false)
		y += 35.0

	if me.alive:
		# Health
		_box(on, Rect2(14, s.y - 74, 300, 58), INK)
		var low := me.hp < 35.0
		_text(on, russo, Vector2(28, s.y - 32), str(ceili(me.hp)), 38, Color("ff6a4d") if low else PAPER)
		for k in 10:
			_box(on, Rect2(124 + k * 18, s.y - 57, 15, 24), (Color("ff6a4d") if low else GREEN) if me.hp > k * 10.0 else Color(1, 1, 1, 0.13))
		_box(on, Rect2(14, s.y - 108, 124, 28), INK)
		_text(on, rubik, Vector2(26, s.y - 88), "Штурмовик", 16, PAPER, L, false)
		if me.safe > 0.0:
			_box(on, Rect2(144, s.y - 108, 136, 28), INK)
			_text(on, rubik, Vector2(154, s.y - 88), "Під захистом", 16, Color("8fd0ff"), L, false)
		# Weapon
		var g := m.gun(me)
		_box(on, Rect2(mid - 104, s.y - 98, 208, 82), INK)
		_text(on, rubik, Vector2(mid + 92, s.y - 76), "Вістря" if me.slot == 0 else "Гадюка", 16, PAPER, R, false)
		_text(on, russo, Vector2(mid + 14, s.y - 40), str(me.ammo[me.slot]), 36, PAPER if me.ammo[me.slot] > g.mag * 0.25 else Color("ff6a4d"), R)
		_text(on, rubik, Vector2(mid + 24, s.y - 41), "/ %d" % me.spare[me.slot], 20, PAPER)
		_box(on, Rect2(mid - 92, s.y - 31, 184, 7), Color(1, 1, 1, 0.14))
		_box(on, Rect2(mid - 92, s.y - 31, 184.0 * me.ammo[me.slot] / g.mag, 7), AMBER)
	if game.controls.touch and me.alive:
		_buttons(on)
	var menu: Array = game.controls.buttons.menu
	_box(on, Rect2(menu[0] - Vector2(30, 28), Vector2(60, 56)), INK)
	for k in 3:
		_box(on, Rect2(menu[0] + Vector2(-16, -12 + k * 10), Vector2(32, 4)), PAPER)
	places.clear()
	if not me.alive and m.phase == "live":
		_return(on, s)
	_say(on)


func _buttons(on: Control) -> void:
	var c := game.controls
	var me := game.me
	const LINE := 3.0
	for name: String in c.buttons:
		if name == "menu":
			continue
		var at: Vector2 = c.buttons[name][0]
		var r: float = c.buttons[name][1]
		var held: bool = c.down.get(name, false) or (name == "zoom" and c.zoom) or (name == "slide" and c.down.crouch)
		var off: bool = (name == "frag" and me.frags <= 0) or (name == "skill" and me.cool > 0.0)
		var fill := Color(0.82, 0.36, 0.12, 0.72) if name == "fire" else Color(0.078, 0.094, 0.066, 0.5)
		if held:
			fill = fill.lightened(0.25)
		_circle(on, at, r, fill, AMBER if held else Color(0.95, 0.92, 0.85, 0.2 if off else 0.55))
		var ink := Color(PAPER, 0.35 if off else 1.0)
		match name:
			"fire":
				_circle(on, at, 15, Color.TRANSPARENT, ink, 3.0)
				for d: Vector2 in [Vector2.UP, Vector2.DOWN, Vector2.LEFT, Vector2.RIGHT]:
					_bar(on, at + d * 9, at + d * 24, LINE, ink)
			"jump":
				for k in 2:
					on.draw_polyline([at + Vector2(-15, 4 + k * 13 - 6), at + Vector2(0, -10 + k * 13 - 6), at + Vector2(15, 4 + k * 13 - 6)], ink, 4.0, true)
			"zoom":
				_circle(on, at, 14, Color.TRANSPARENT, ink, 3.0)
				_bar(on, at + Vector2(-7, 0), at + Vector2(7, 0), LINE, ink)
				_bar(on, at + Vector2(0, -7), at + Vector2(0, 7), LINE, ink)
			"slide":
				_circle(on, at + Vector2(-12, -9), 5, ink, Color.TRANSPARENT)
				on.draw_polyline([at + Vector2(-9, 0), at + Vector2(2, 7), at + Vector2(17, 7)], ink, 4.0, true)
				_bar(on, at + Vector2(-17, 15), at + Vector2(18, 15), LINE, ink)
			"reload":
				on.draw_arc(at, 14, -0.6, 4.4, 28, ink, LINE + 0.5, true)
				on.draw_colored_polygon([at + Vector2(6, -18), at + Vector2(19, -11), at + Vector2(7, -3)], ink)
			"swap":
				_text(on, rubik, at + Vector2(0, 1), "Гадюка" if me.slot == 0 else "Вістря", 14, ink, HORIZONTAL_ALIGNMENT_CENTER, false)
				_text(on, rubik, at + Vector2(0, 19), str(me.ammo[1 - me.slot]), 15, Color(AMBER, ink.a), HORIZONTAL_ALIGNMENT_CENTER, false)
			"skill":
				for k in 2:
					on.draw_polyline([at + Vector2(-13 + k * 13, -13), at + Vector2(k * 13, 0), at + Vector2(-13 + k * 13, 13)], Color(AMBER, ink.a), 5.0, true)
				if me.cool > 0.0:
					on.draw_arc(at, r, -PI / 2, -PI / 2 + TAU * (1.0 - me.cool / Fighter.DASH_COOL), 40, AMBER, 4.0, true)
			"frag":
				_circle(on, at + Vector2(0, 4), 13, Color("6f7a3a", ink.a), Color.TRANSPARENT)
				_box(on, Rect2(at + Vector2(-5, -15), Vector2(10, 8)), ink)
				on.draw_line(at + Vector2(5, -14), at + Vector2(13, -4), ink, LINE, true)


## Where to come back after a knockout.
func _return(on: Control, s: Vector2) -> void:
	var me := game.me
	var m := game.fight
	var wait := maxf(0.0, Match.RESPAWN - me.down)
	var y := s.y - 214.0
	_box(on, Rect2(s.x / 2 - 300, y - 58, 600, 160), INK)
	_text(on, rubik, Vector2(s.x / 2, y - 24), "Повернення через %d" % ceili(wait) if wait > 0.0 else "Повертаємось", 24, PAPER, HORIZONTAL_ALIGNMENT_CENTER)
	for k in range(-1, 5):
		var box := Rect2(s.x / 2 - 282 + (k + 1) * 95, y, 88, 80)
		var open := m.can_spawn(me.squad, k)
		var on_it := game.return_at == k and open
		_box(on, box, Color(AMBER, 0.85) if on_it else Color(1, 1, 1, 0.12 if open else 0.04))
		_text(on, rubik, box.get_center() + Vector2(0, 8), "База" if k < 0 else LETTERS[k], 22, INK if on_it else Color(PAPER, 1.0 if open else 0.3), HORIZONTAL_ALIGNMENT_CENTER, false)
		if open:
			places.append([box, k])


# --- Every frame ------------------------------------------------------------------------------------

func _draw() -> void:
	var s := size
	var mid := s / 2.0
	var m := game.fight
	var me := game.me
	var cam := game.camera
	const C := HORIZONTAL_ALIGNMENT_CENTER
	if _hurt > 0.0 or (me.alive and me.hp < 35.0):
		var a := maxf(_hurt * 0.5, 0.25 if me.alive and me.hp < 35.0 else 0.0)
		var full := Color(0.75, 0.06, 0.03, a)
		var none := Color(full, 0.0)
		for x: float in [0.0, s.x]:
			var to := 130.0 if x == 0.0 else s.x - 130.0
			draw_polygon([Vector2(x, 0), Vector2(to, 0), Vector2(to, s.y), Vector2(x, s.y)], [full, none, none, full])

	# Points as signs that show through walls
	for k in m.flags.size():
		var p: Valley.Spot = game.valley.points[k]
		var at := Vector3(p.x, game.valley.floor_at(p.x, p.z) + 7.4, p.z)
		var far := Vector2(p.x - game.focus.x, p.z - game.focus.z).length()
		if cam.is_position_behind(at) or far < 5.0:
			continue
		var q := cam.unproject_position(at)
		if q.x < 0 or q.x > s.x:
			continue
		q.y = clampf(q.y, 150, s.y - 260)
		var goal := k == game.goal
		var a := 1.0 if goal else 0.62
		_circle(self, q, 20 if goal else 16, Color(_color(m.flags[k].owner), a), Color(0, 0, 0, 0.45 * a), 2.5)
		_text(self, rubik, q + Vector2(0, 7), LETTERS[k], 20 if goal else 16, Color(PAPER, a), C, false)
		_text(self, rubik, q + Vector2(0, 38), "%d м" % roundi(far), 14, Color(PAPER, a), C)
		if goal and me.alive and _banner_t <= 0.0:
			_text(self, rubik, q + Vector2(0, -28), "Захопи точку %s" % LETTERS[k] if m.flags[k].owner != me.squad else "Утримуй точку %s" % LETTERS[k], 17, PAPER, C)
	for f in m.fighters:
		if f == me or not f.alive or f.squad != me.squad:
			continue
		var at := Vector3(f.x, f.y + 2.05, f.z)
		if at.distance_squared_to(cam.position) > 900.0 or cam.is_position_behind(at) or not game.town.in_sight(f.x, f.z):
			continue
		_text(self, rubik, cam.unproject_position(at), f.name, 13, Color("b9ffd0", 0.85), C)
	for q: Array in _numbers:
		if not cam.is_position_behind(q[0]):
			var t: float = 0.8 - q[3]
			_text(self, russo, cam.unproject_position(q[0]) + Vector2(26, -30 - t * 50), q[1], 26 if q[2] else 21, Color(AMBER if q[2] else PAPER, minf(1.0, q[3] * 3.0)), C)

	if me.alive:
		# The gap is the real spread of the shots
		var c := Color("ff5a3c") if game.on_foe >= 0 else Color.WHITE
		var wide := Match.spread_of(m.gun(me), Vector2(me.vx, me.vz).length(), me.ground, game.controls.zoom, me.heat, me.crouch)
		_gap += (4.0 + tan(wide) / tan(deg_to_rad(cam.fov) / 2.0) * mid.y - _gap) * 0.3
		for d: Vector2 in [Vector2.UP, Vector2.DOWN, Vector2.LEFT, Vector2.RIGHT]:
			_bar(self, mid + d * _gap, mid + d * (_gap + 11), 4.5, Color(0, 0, 0, 0.5))
			_bar(self, mid + d * _gap, mid + d * (_gap + 11), 2.5, c)
		_box(self, Rect2(mid - Vector2(1.5, 1.5), Vector2(3, 3)), c)
		if me.reload > 0.0:
			draw_arc(mid, 34, -PI / 2, -PI / 2 + TAU * (1.0 - me.reload / m.gun(me).reload), 40, AMBER, 4.0, true)
	if _mark_t > 0.0:
		var c := Color("ff5a3c") if _mark_ko else AMBER if _mark_head else Color.WHITE
		for d: Vector2 in [Vector2(1, 1), Vector2(-1, 1), Vector2(1, -1), Vector2(-1, -1)]:
			draw_line(mid + d * 9, mid + d * 18, c, 3.5, true)
	for q: Array in _from:
		var to: Vector3 = q[0]
		var a := angle_difference(game.yaw, atan2(-(to.x - me.x), -(to.z - me.z)))
		draw_arc(mid, 120, -PI / 2 - a - 0.28, -PI / 2 - a + 0.28, 14, Color(1, 0.25, 0.12, minf(0.9, q[1])), 9.0, true)
	if game.controls.stick_on:
		_circle(self, game.controls.stick, Controls.STICK + 10, Color(0, 0, 0, 0.2), Color(1, 1, 1, 0.35), 2.0)
		_circle(self, game.controls.stick + game.controls.knob * 52.0, 27, Color(1, 1, 1, 0.45), Color(1, 1, 1, 0.8), 2.0)
	if _banner_t > 0.0:
		var a := minf(1.0, _banner_t * 3.0)
		_text(self, russo, Vector2(mid.x, s.y * 0.29), _banner, 40, Color(PAPER, a), C)
		_text(self, rubik, Vector2(mid.x, s.y * 0.29 + 30), _sub, 19, Color(AMBER, a), C)
	if m.phase == "ready":
		_text(self, russo, Vector2(mid.x, s.y * 0.38), str(ceili(m.left)), 80, PAPER, C)
	if _toast_t > 0.0:
		_text(self, rubik, Vector2(mid.x, s.y * 0.68), _toast, 19, Color(PAPER, minf(1.0, _toast_t * 3.0)), C)
	_say(self)
