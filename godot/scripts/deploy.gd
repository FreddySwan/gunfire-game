class_name Deploy extends Control
## The screen before the match and after a knockout: class, main weapon and the place to come back to.
## Follows src/client/deploy.ts of the browser game.

## Seconds that a knockout stays in view before the screen opens.
const LOOK_BACK := 1.3

var game: Game
## Who knocked the player out.
var by := ""
var _at := -1
var _chosen := false
var _sec := -1
var _went := false
var _shown := ""
var _title := Ui.label("", 26, Ui.PAPER, true)
var _sub := Ui.label("", 16, Color(Ui.PAPER, 0.8))
var _count := Ui.label("", 34, Ui.AMBER, true)
var _have := Ui.label("", 20, Ui.AMBER)
var _cards := GridContainer.new()
var _about := RichTextLabel.new()
var _arms := HBoxContainer.new()
var _plan := Control.new()
var _where := Ui.label("", 16)
var _go: Button
var _spots: Array = []


func _init(g: Game) -> void:
	game = g
	visible = false


func _ready() -> void:
	Ui.full(self)
	var back := ColorRect.new()
	back.color = Color(0.05, 0.06, 0.04, 0.88)
	add_child(Ui.full(back))
	var room := MarginContainer.new()
	add_child(Ui.full(room))
	var side := roundi(18 + Ui.inset(get_viewport()))
	for k: String in ["left", "right"]:
		room.add_theme_constant_override("margin_" + k, side)
	for k: String in ["top", "bottom"]:
		room.add_theme_constant_override("margin_" + k, 12)
	var all := Ui.column(8)
	room.add_child(all)

	var top := Ui.row(16)
	_count.custom_minimum_size.x = 54
	_count.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	top.add_child(_count)
	var head := Ui.column(0)
	head.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	head.add_child(_title)
	head.add_child(_sub)
	top.add_child(head)
	top.add_child(_have)
	all.add_child(top)

	var main := Ui.row(18)
	main.size_flags_vertical = Control.SIZE_EXPAND_FILL
	all.add_child(main)
	var left := Ui.column(8)
	left.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	left.size_flags_stretch_ratio = 1.7
	main.add_child(left)
	_cards.columns = 3
	_cards.add_theme_constant_override("h_separation", 8)
	_cards.add_theme_constant_override("v_separation", 8)
	left.add_child(_cards)
	_about.bbcode_enabled = true
	_about.fit_content = true
	_about.scroll_active = false
	_about.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_about.add_theme_font_override("normal_font", Ui.rubik)
	_about.add_theme_font_size_override("normal_font_size", 16)
	_about.add_theme_color_override("default_color", Ui.PAPER)
	left.add_child(_about)
	_arms.add_theme_constant_override("separation", 8)
	left.add_child(_arms)

	var right := Ui.column(6)
	right.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	main.add_child(right)
	_plan.size_flags_vertical = Control.SIZE_EXPAND_FILL
	_plan.draw.connect(_draw_plan)
	_plan.gui_input.connect(_tap)
	right.add_child(_plan)
	_where.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	right.add_child(_where)
	_go = Ui.button("", _press, true, 56)
	right.add_child(_go)


func close() -> void:
	visible = false


func _free(k: int) -> bool:
	return game.fight.can_spawn(game.me.squad, k)


func _press() -> void:
	_went = true
	game.fight.deploy(game.me, _at)


func update(_dt: float) -> void:
	var m := game.fight
	var me := game.me
	var ready := m.phase == "ready"
	var on := me.human and (ready or (m.phase == "live" and not me.alive and me.down > LOOK_BACK))
	if on != visible:
		visible = on
		game.controls.clear()
		game.controls.active = not on
		if on:
			_went = false
			_chosen = false
			_shown = ""
			Input.mouse_mode = Input.MOUSE_MODE_VISIBLE
	if not on:
		return
	if not _chosen or not _free(_at):
		_chosen = false
		var best := _front()
		if best != _at:
			_at = best
			if _went and not ready:
				m.deploy(me, best)
	var key := "%d,%d,%s,%d,%s" % [me.next_kind.num, me.next_arm, ready, _at, game.rules.classes.map(func(c: Rules.Kind) -> bool: return c.price > me.points)]
	if key != _shown:
		_shown = key
		_fill(ready)
	_plan.queue_redraw()
	var wait := maxf(0.0, Match.RESPAWN - me.down)
	var left := m.left if ready else wait if wait > 0.0 else Match.AUTO - me.down
	var sec := maxi(0, ceili(left))
	if sec != _sec:
		_sec = sec
		_count.text = str(sec)
		if wait <= 0.0 and sec in [1, 2, 3]:
			game.sounds.own("tick")
	_title.text = tr("Choose your class" if ready else "Back into the fight")
	_sub.text = tr("Take the points and hold them. The first side with {n} wins.").format({n = Match.GOAL}) if ready else tr("Knocked out by {n}").format({n = by}) if by else tr("Knocked out")
	_have.text = tr("{n} points").format({n = me.points})
	_go.disabled = _went
	_go.text = tr("Ready. Waiting for the others" if ready else "Coming back") if _went else tr("Ready" if ready else "Deploy")
	_where.text = tr(game.valley.name) if ready else tr("You come back here: {s}").format({s = tr("Base") if _at < 0 else tr("Point {s}").format({s = game.valley.points[_at].name})})


## The parts that a tap can hit are only built anew when something about them changed.
func _fill(ready: bool) -> void:
	var me := game.me
	for box: Container in [_cards, _arms]:
		for q in box.get_children():
			box.remove_child(q)
			q.queue_free()
	for c in game.rules.classes:
		var b := card(c, c == me.next_kind)
		b.disabled = c.price > me.points
		b.pressed.connect(func() -> void: _pick(c.num, 0))
		_cards.add_child(b)
	var k := me.next_kind
	_about.text = "[color=#e9a92c]%s.[/color] %s: %s.%s" % [tr(k.blurb), tr(k.skill.name), tr(k.skill.blurb), " [color=#ff9a80]%s: %s.[/color]" % [tr("Weakness"), tr(k.flaw)] if k.flaw else ""]
	for n in k.arms.size():
		var b := arm(game.rules.guns[k.arms[n]], n == me.next_arm)
		b.pressed.connect(func() -> void: _pick(k.num, n))
		_arms.add_child(b)
	_plan.queue_redraw()


func _pick(n: int, a: int) -> void:
	game.fight.choose(game.me, n, a)
	if game.rules.classes[n].price == 0:
		Prefs.kind = n
		Prefs.arm = a
		Prefs.save()


## A button with the icon and the name of a class, and what it costs.
static func card(c: Rules.Kind, on: bool) -> Button:
	var b := Ui.button(TranslationServer.translate(c.name), func() -> void: pass, on, 52)
	b.icon = Ui.icon("class%d" % c.num)
	b.expand_icon = true
	b.add_theme_constant_override("icon_max_width", 28)
	b.add_theme_font_size_override("font_size", 17)
	b.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	b.alignment = HORIZONTAL_ALIGNMENT_LEFT
	b.clip_text = true
	if c.price:
		b.text += "  %d" % c.price
		if not on:
			Ui.tint(b, Color(0.27, 0.22, 0.1, 0.95), Ui.PAPER)
	return b


static func arm(w: Rules.Gun, on: bool) -> Button:
	var b := Ui.button("", func() -> void: pass, false, 92)
	Ui.tint(b, Color(0.36, 0.28, 0.1, 0.95) if on else Ui.PLATE, Ui.PAPER, Ui.AMBER if on else Color.TRANSPARENT)
	b.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	b.tooltip_text = TranslationServer.translate(w.blurb)
	b.draw.connect(func() -> void:
		Ui.gun(b, w.num, Rect2(6, 4, b.size.x - 12, b.size.y - 34))
		var name := TranslationServer.translate(w.name)
		var long := Ui.rubik.get_string_size(name, HORIZONTAL_ALIGNMENT_LEFT, -1, 16).x
		b.draw_string(Ui.rubik, Vector2(maxf(4.0, (b.size.x - long) / 2.0), b.size.y - 12), name, HORIZONTAL_ALIGNMENT_LEFT, b.size.x - 8, 16, Ui.PAPER))
	return b


## The free place that is closest to a point somebody still has to take.
func _front() -> int:
	var all := game.valley.points
	var best := -1
	var near := INF
	for i in all.size():
		if not _free(i):
			continue
		for k in all.size():
			if game.fight.flags[k].owner != game.me.squad:
				var d := Vector2(all[k].x - all[i].x, all[k].z - all[i].z).length()
				if d < near:
					near = d
					best = i
	return best


func _draw_plan() -> void:
	var v := game.valley
	var room := _plan.size
	var k := minf(room.x / v.w, room.y / v.h)
	var frame := Rect2((room - Vector2(v.w, v.h) * k) / 2.0, Vector2(v.w, v.h) * k)
	Ui.box(_plan, frame.grow(3), Ui.INK)
	_plan.draw_texture_rect(game.hud._map, frame, false)
	_spots.clear()
	var home := Vector2.ZERO
	for q: Array in v.spawns[game.me.squad]:
		home += Vector2(q[0], q[1]) / v.spawns[game.me.squad].size()
	for n in range(-1, v.points.size()):
		var at := home if n < 0 else Vector2(v.points[n].x, v.points[n].z)
		at = (frame.position + at / Valley.CELL * k).clamp(frame.position + Vector2(18, 18), frame.end - Vector2(18, 18))
		var open := _free(n)
		var on := n == _at
		Ui.circle(_plan, at, 22 if on else 18, Hud.color_of(game.me.squad if n < 0 else game.fight.flags[n].owner), Ui.AMBER if on else Color(0, 0, 0, 0.5), 3.5 if on else 2.0)
		if n < 0:
			Ui.sign(_plan, "base", at, 24, Ui.PAPER)
		else:
			_plan.draw_string(Ui.rubik, at + Vector2(-6, 7), v.points[n].name, HORIZONTAL_ALIGNMENT_LEFT, -1, 19, Color(Ui.PAPER, 1.0 if open else 0.6))
		if open:
			_spots.append([at, n])


func _tap(e: InputEvent) -> void:
	if not (e is InputEventMouseButton and e.pressed):
		return
	for q: Array in _spots:
		if e.position.distance_to(q[0]) < 30.0:
			_at = q[1]
			_chosen = true
			game.sounds.own("click")
			if _went and game.fight.phase == "live":
				game.fight.deploy(game.me, _at)
