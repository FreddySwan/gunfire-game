class_name Menu extends Control
## The pause and the end of a match: how it went, the settings and the measured frame rate.

var game: Game
var _box := Ui.column(12)


func _init(g: Game) -> void:
	game = g
	visible = false


func _ready() -> void:
	Ui.full(self)
	var back := ColorRect.new()
	back.color = Color(0.075, 0.086, 0.06, 0.62)
	add_child(Ui.full(back))
	var middle := MarginContainer.new()
	add_child(Ui.full(middle))
	var side := roundi(maxf(24.0, (get_viewport_rect().size.x - 880.0) / 2.0))
	for k: String in ["left", "right"]:
		middle.add_theme_constant_override("margin_" + k, side)
	for k: String in ["top", "bottom"]:
		middle.add_theme_constant_override("margin_" + k, 12)
	middle.add_child(Ui.panel(Ui.scroll(_box), 16))


func open(title: String, sub: String, over: bool, prize: Control = null) -> void:
	for q in _box.get_children():
		_box.remove_child(q)
		q.queue_free()
	_box.add_child(Ui.head(title, 32))
	_box.add_child(Ui.label(sub, 17, Color(Ui.PAPER, 0.85)))
	var row := Ui.row(12)
	row.add_child(_wide(Ui.button(tr("Leave game" if game.net else "Main menu"), func() -> void: game.left.emit())))
	if not game.net:
		row.add_child(_wide(Ui.button(tr("New match"), game.restart, over)))
	elif over:
		var again := _wide(Ui.button(tr("Play again" if game.net.hosting() else "Waiting for the host"), func() -> void: game.net.say({t = "again"}), true))
		again.disabled = not game.net.hosting()
		row.add_child(again)
	if not over:
		row.add_child(_wide(Ui.button(tr("Resume"), func() -> void: game.pause(false), true)))
	_box.add_child(row)
	if prize:
		_box.add_child(prize)
	if over:
		_box.add_child(_board())
	else:
		_box.add_child(Settings.new(game.meter))
	_box.add_child(_rate())
	visible = true


static func _wide(b: Button) -> Button:
	b.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	return b


func _rate() -> Label:
	var q := game.meter.summary()
	if q.is_empty():
		return Ui.note("")
	var size := get_window().size
	var l := Ui.note("%s. %s\n%s, %d×%d, %d%%, CPU %.1f + %.1f ms" % [tr("On average {a} frames a second, {b} in the hardest moments").format({a = roundi(q.average), b = roundi(q.low)}), tr("40 and more: {n}% of the time").format({n = roundi(q.good * 100)}),
		RenderingServer.get_video_adapter_name(), size.x, size.y, roundi(game.meter.scale() * 100), game.meter.mine, game.meter.draw], 14)
	l.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	return l


## Both teams with knockouts and points.
func _board() -> Control:
	var row := Ui.row(16)
	var best: Fighter = null
	for f in game.fight.fighters:
		if not best or f.points > best.points:
			best = f
	for side in 2:
		var list := Ui.column(0)
		list.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		list.add_child(_line(36, func(c: Control) -> void:
			c.draw_rect(Rect2(Vector2.ZERO, c.size), [Color("bb622c"), Color("3f6f94")][side])
			Ui.words(c, tr("Raiders" if side == 0 else "Wardens"), Rect2(10, 8, c.size.x * 0.5, 24), 19, Color.WHITE, true, HORIZONTAL_ALIGNMENT_LEFT)
			Ui.words(c, str(game.fight.score[side]), Rect2(c.size.x - 90, 8, 80, 24), 20, Color.WHITE, true, HORIZONTAL_ALIGNMENT_RIGHT)))
		list.add_child(_line(24, func(c: Control) -> void:
			for q: Array in [["KO", 126], ["Out", 76], ["Points", 26]]:
				Ui.words(c, tr(q[0]), Rect2(c.size.x - q[1] - 25, 6, 50, 14), 12, Color(Ui.PAPER, 0.8))))
		for f: Fighter in Hud.table(game.fight, side):
			list.add_child(_line(30, func(c: Control) -> void:
				var ink := Ui.AMBER if f == game.me else Ui.PAPER
				if f == game.me:
					c.draw_rect(Rect2(Vector2.ZERO, c.size), Color(Ui.AMBER, 0.13))
				c.draw_rect(Rect2(0, 0, c.size.x, 1), Color(1, 1, 1, 0.16))
				Ui.sign(c, "class%d" % f.kind.num, Vector2(17, 15), 19, Color(ink, 0.85))
				Ui.words(c, f.name, Rect2(34, 7, c.size.x - 210, 20), 16, ink, false, HORIZONTAL_ALIGNMENT_LEFT)
				if f == best and f.points:
					Ui.star(c, Vector2(c.size.x - 166, 15), 17, Ui.AMBER)
				for q: Array in [[f.kills, 126], [f.deaths, 76], [f.points, 26]]:
					Ui.words(c, str(q[0]), Rect2(c.size.x - q[1] - 25, 7, 50, 20), 16, ink)))
		row.add_child(list)
	return row


static func _line(tall: float, how: Callable) -> Control:
	return Ui.drawn(Vector2(0, tall), how)


static func _sign(id: String, size: int) -> TextureRect:
	var t := TextureRect.new()
	t.texture = Ui.icon(id)
	t.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
	t.stretch_mode = TextureRect.STRETCH_KEEP_ASPECT_CENTERED
	t.custom_minimum_size = Vector2(size, size)
	t.mouse_filter = Control.MOUSE_FILTER_IGNORE
	return t
